// Unassociated RGBA. A browser canvas would premultiply transparent edges on a partial repaint.
// Keep the original pixel coverage of the host and register a fresh immutable layer with its ORA reader.
import {zipSync,unzlibSync,zlibSync,strToU8} from 'fflate'
import {renderPixels,plateInput} from './relief'
import {api} from '../document'
const header=[137,80,78,71,13,10,26,10]
const bytes=(n)=>new Uint8Array([n>>>24,n>>>16,n>>>8,n])
const join=(a)=>{const v=new Uint8Array(a.reduce((s,b)=>s+b.length,0));let t=0;for(const b of a){v.set(b,t);t+=b.length}return v}
const tab=Array.from({length:256},(_,i)=>{let k=i;for(let j=0;j<8;j++)k=(k>>>1)^((k&1)?0xedb88320:0);return k>>>0})
function chunk(k,b=new Uint8Array()){
 const v=join([strToU8(k),b])
 let c=-1
 for(let n=0;n<v.length;n++)c=(c>>>8)^tab[(c^v[n])&255]
 return join([bytes(b.length),v,bytes(~c)])
}
export function pngRGBA(a,w,h){
 const b=new Uint8Array(h*(w*4+1)),stride=w*4
 for(let y=0;y<h;y++){
  let k=y*(stride+1)
  b[k++]=1
  for(let j=0,i=y*stride;j<stride;j++)b[k++]=a[i+j]-(j<4?0:a[i+j-4])
 }
 return join([new Uint8Array(header),chunk('IHDR',join([bytes(w),bytes(h),new Uint8Array([8,6,0,0,0])])),chunk('IDAT',zlibSync(b,{level:2})),chunk('IEND')])
}
const paeth=(l,t,q)=>{const a=Math.abs(t-q),b=Math.abs(l-q),c=Math.abs(l+t-2*q);return a<=b&&a<=c?l:b<=c?t:q}
export function rgbaPNG(v,w,h){
 const d=new DataView(v.buffer,v.byteOffset,v.length)
 if(header.some((b,i)=>b!==v[i])||d.getUint32(16)!==w||d.getUint32(20)!==h||d.getUint16(24)!==2054||v[28])throw Error('底片需要同尺寸 RGBA8 PNG')
 let blocks=[]
 for(let i=8;i+12<=v.length;){
  const n=d.getUint32(i),kind=d.getUint32(i+4)
  if(n>v.length-i-12)throw Error('底片损坏')
  if(kind===0x49444154)blocks.push(v.subarray(i+8,i+8+n))
  i+=12+n
 }
 const stride=w*4,a=new Uint8Array(stride*h),raw=unzlibSync(join(blocks),{out:new Uint8Array((stride+1)*h+1)})
 if(raw.length!==(stride+1)*h)throw Error('底片长度不符')
 for(let i=0,k=0;i<a.length;){
  const op=raw[k++]
  if(op>4)throw Error('无法恢复底片滤波行')
  for(let u=0;u<stride;u++,i++){
   let l=u>=4?a[i-4]:0,t=i>=stride?a[i-stride]:0,q=i>=stride&&u>=4?a[i-stride-4]:0
   a[i]=raw[k++]+(op===1?l:op===2?t:op===3?(l+t)>>>1:op===4?paeth(l,t,q):0)
  }
 }
 return a
}
async function get(key,o){
 const r=await fetch('/api/flat/image?k='+encodeURIComponent(key))
 if(!r.ok)throw Error('底片读取失败。请重新载入工程')
 return rgbaPNG(new Uint8Array(await r.arrayBuffer()),o.w,o.h)
}
async function keyFor(v){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v))).slice(0,16).map(n=>n.toString(16).padStart(2,'0')).join('')
}
export const enabled=(o,l)=>!!(o&&((o.ifx?.finish!=='base'&&l.shapes.some(s=>s.forge))||l.shapes.some(s=>s.fit)))
export async function finish(doc,ids,region=null,overlay=null){
 const o=doc.flat
 if(!o.layers.some(l=>ids.includes(l.id)&&enabled(o,l)))return api('flat/render',{art:o,ids,region})
 const start=performance.now()
 // The native engine supplies the trusted coverage and the incoming pixels outside the crop.
 // A changed fitting may add coverage. Paint its fresh geometric mask and later splice
 // into the previous immutable print, checking outside coverage before accepting it.
 if(overlay&&(!region||ids.length!==1))throw Error('连接件局部着色需要一个分区和有效范围')
 const base=await api('flat/render',{art:o,ids,region:overlay?null:region})
 const {w,h}=o
 let printed={}
 for(let i=0;i<o.layers.length;i++){
  const l=o.layers[i],key=base.prints[l.id]
  if(!key||!enabled(o,l))continue
  const colors=await renderPixels(plateInput(o,l)),pixels=await get(key,o)
  const previous=overlay||l.print,old=previous?await get(previous,o):null
  let x=region?.x??0,y=region?.y??0,r=x+(region?.w??w),b=y+(region?.h??h),changed=0,oldAlpha=0
  if(overlay)for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){
   const j=(yy*w+xx)*4
   if(yy>=y&&yy<b&&xx>=x&&xx<r){
    if(old[j+3]!==pixels[j+3])oldAlpha++
    if(!pixels[j+3]&&old[j+3])changed++
   }else{
    if(old[j+3]!==pixels[j+3])throw Error('关节以外的轮廓有变化。请先在全区写入新底片')
    for(let k=0;k<4;k++)pixels[j+k]=old[j+k]
   }
  }
  for(let yy=y;yy<b;yy++){
   for(let xx=x;xx<r;xx++){
    const j=(yy*w+xx)*4
    if(!pixels[j+3])continue
    if(colors[j+3]){
     pixels[j]=colors[j];pixels[j+1]=colors[j+1];pixels[j+2]=colors[j+2]
    }
    if(!old||old[j]!==pixels[j]||old[j+1]!==pixels[j+1]||old[j+2]!==pixels[j+2]||old[j+3]!==pixels[j+3])changed++
    if(old&&!overlay&&old[j+3]!==pixels[j+3])oldAlpha++
   }
  }
  if(oldAlpha&&!overlay)throw Error('有遮罩变化，请撤去旧底片并重新渲染')
  let outside=0
  if(old&&region)for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){
   if(yy>=y&&yy<b&&xx>=x&&xx<r)continue
   const j=(yy*w+xx)*4
   if(old[j]!==pixels[j]||old[j+1]!==pixels[j+1]||old[j+2]!==pixels[j+2]||old[j+3]!==pixels[j+3])outside++
  }
  if(outside)throw Error('局部试绘超出选框，请重新选择区域')
  const png=pngRGBA(pixels,w,h),print=await keyFor(png)
  const pack={...doc,flat:{...o,layers:[{...l,print}]}}
  const files={'mimetype':strToU8('image/openraster'),'data/layer000.png':png,'scene/project.battlemap.json':strToU8(JSON.stringify(pack))}
  const response=await api('flat/recover',new Blob([zipSync(files,{level:0})],{type:'application/octet-stream'}))
  if(response?.flat?.layers[0]?.print!==print)throw Error('未收到上色底片回执')
  const proof=base.proof.find(d=>d.id===l.id)
  Object.assign(proof,{changed,outside,alpha:0,new:print,method:'relief',finish:o.ifx?.finish||'clean',coverage:key,measurement:old?'delta':'covered'})
  if(overlay){base.region=region;Object.assign(proof,{old:previous,method:'fitting',maskChanged:oldAlpha})}
  base.prints[l.id]=print
  printed[l.id]=true
 }
 base.elapsed=+(0.001*(performance.now()-start)).toFixed(2)
 return base
}
