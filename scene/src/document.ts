import {DEFAULT_DOC,normalizeDoc} from './base/types'
import {makeId,useEditor} from './base/store'
import {cellAt,snapPoint} from './base/lib/grid'
import {pier,heightAt} from './quay'
import {mothers,sci,main,keyMap,keyURL,styles} from './library'

export const round=(x:number,n=5)=>+Number(x).toFixed(n)
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const freshId=()=>makeId('part')
export const degrees=(x)=>round((x%360+540)%360-180,4)
export const meshKey=t=>keyMap[t.m3.asset]||t.m3.asset
export const visible=(d,t)=>t.m3&&!t.m3.hidden&&d.layers[t.layer||'props']?.visible!==false
export const locked=(d,t)=>d.layers[t.layer]?.locked||t.m3?.lock
export function readPose(d,t){
 const g=d.grid.size,m=t.m3||{},x=t.x+t.width/2,z=t.y+t.height/2
 return {x:round((x-d.width/2)/g),z:round((z-d.height/2)/g),y:m.y??heightAt(d,x,z),w:m.w??Math.max(t.width,t.height)/g,yaw:m.yaw??t.rotation??0,tilt:m.tilt||0,roll:m.roll||0,sx:m.sx||1,sy:m.sy||1,sz:m.sz||1}
}
export function setPose(d,t,patch){
 const {x,y,z,w,yaw,tilt,roll,sx,sy,sz}={...readPose(d,t),...patch},g=d.grid.size
 const scale=t.m3?.legacy?w/t.m3.w:0
 const width=round(scale?t.width*scale:w*sx*g),height=round(scale?t.height*scale:w*sz*g)
 return {...t,x:round(x*g+d.width/2-width/2),y:round(z*g+d.height/2-height/2),width,height,rotation:degrees(yaw),
   m3:{...t.m3,y:round(y),w:round(w),yaw:degrees(yaw),tilt:degrees(tilt),roll:degrees(roll),sx:round(sx),sy:round(sy),sz:round(sz)}}
}
export function decal(item){
 if(item.product&&typeof item.photo==='string'&&/^data:image\/webp;base64,/.test(item.photo))return item.photo
 if(item.family==='main'||item.family==='piece'||item.family==='group')return keyURL(item.key,'thumb')
 if(item.family==='kit')return '/kit/'+item.id+'.png'
 return '/brand.svg'
}
export function createTile(d,item,{x=0,y,z=0,w,yaw=0,name,...m}={}){
 const n:any={id:freshId(),assetId:item.key,name:name||item.name,url:decal(item),width:1,height:1,x:0,y:0,layer:'props',opacity:1,m3:{asset:item.key,...(item.solid?{section:item.solid}:{}),...m}}
 return setPose(d,n,{x,z,y:y??heightAt(d,x*d.grid.size+d.width/2,z*d.grid.size+d.height/2),w:w||item.w,yaw,...m})
}
export function snapAt(d,x,z,step){
 if(step==='cell'){
  const g=d.grid.size,c=cellAt(x*g+d.width/2,z*g+d.height/2,d.grid)
  return [(c.centerX-d.width/2)/g,(c.centerY-d.height/2)/g]
 }
 const v=Number(step)
 return v>0?[round(Math.round(x/v)*v),round(Math.round(z/v)*v)]:[round(x),round(z)]
}
export const studioDefaults={edition:1,stage:'slab',style:'harbor',azimuth:-36,power:1,finish:true,camera:null,shots:[],grid:true,mode:'clay',cast:true}
export function createMap(name='新建场景',width=20,height=14,stage='slab',unit=80){
 const d:any=DEFAULT_DOC()
 return {...d,name,width:unit*width,height:unit*height,background:null,grid:{...d.grid,size:unit,color:'rgba(165,198,221,0.22)'},bench:{...studioDefaults,id:makeId('scene'),stage}}
}
export function sample(code,library){
 if(code==='empty')return createMap()
 const dock=code==='quay',one=code==='single',d:any=dock?createMap('示例栈桥',26,16,'quay',100):one?createMap('装载台 · 分件检修',10,8,'void'):createMap('潮汐站 · 07 号泊位',16,11,'port')
 function part(k,x,z,w,yaw=0,y=0,role='auto',name='',other={}){
  const item=library.get(k)
  if(!item)return
  const t=createTile(d,item,{x,z,w,yaw,y,role,name,...other})
  d.tiles.push(t)
 }
 if(one){
  d.bench.style='bone'
  part(mothers.X,0,0,6.35,-10)
  d.bench.camera={pos:[4.3,4.7,9.6],target:[0,1.1,0],fov:35,type:'perspective',span:7}
 }else if(dock){
  d.background='/api/quay.png';d.pier3d=pier()
  d.bench.camera={pos:[10.5,17.5,29.6],target:[0,.25,0],fov:37,type:'perspective',span:20}
  part(mothers.T,-9.1,-2.15,5.35,21)
  part(mothers.X,.8,.03,3.6,-54)
  part(mothers.E,9.35,-2.4,1.35,-15)
  part('k:rail',-4.1,-1.94,3.26)
  part('k:rail',4.1,-1.94,3.26)
  part('k:beacon',-6,2.1,.47)
  part('k:beacon',6,2.1,.47)
  part('k:bridge',-.34,5.32,4.6,90,-.41,'auto','浮桥')
 }else{
  d.bench.camera={pos:[11.8,11.85,19.8],target:[0,1.22,0],fov:36.75,type:'perspective',span:15.1}
  d.bench.style='rescue';d.bench.grid=false
  part(mothers.X,-.54,1.26,5.48,-12)
  part(mothers.T,-5.43,-2.62,2.35,32)
  part('k:portal',2.97,-4.31,5.36,0,0,'auto','七号密封闸')
  part('k:wall',-1.33,-4.55,3.34)
  part('k:wall',6.59,-4.55,1.8,0,0,'auto','舱壁板 · 右',{sy:1.57})
  part('k:beacon',.02,-3.45,.53)
  part('k:beacon',5.95,-3.45,.53)
  part('k:mast',-3.83,-4.03,1.305,0,0,'auto','吊索锚塔')
  part('k:cable',-1.68,-3.96,4.53,2,3.22)
  part('k:cable',-1.75,-3.95,4.4,2,3.47,'auto','第二道吊索',{sy:.68})
  part(sci('robotic-arm'),6.25,-1.38,2.27,-52,0,'oxide','卸货机械臂',{bands:'loader'})
  part(sci('armored-trooper'),3.95,1.29,.94,121,0,'base','泊位守卫',{bands:'sentry'})
  part(sci('cargo-crate'),-5.89,1.22,2.06,14,0,'rail','密封货箱',{bands:'brace'})
  part(sci('cargo-crate'),-4.88,3.2,1.83,-7,0,'oxide','标记货箱',{bands:'brace'})
  part(sci('fuel-barrel'),-6.73,2.94,.8,15,0,'oxide','燃料桶',{bands:'fuel'})
  part(sci('fuel-barrel'),-6.46,3.91,.78,24,0,'rail','燃料桶',{bands:'fuel'})
  part('k:crate',5.82,3.57,1.74,-8)
  part('k:drum',6.56,2.01,.87,4)
  part('k:drum',5.65,2.13,.77,35)
  part('k:rail',-7.52,-.63,3,90)
  part('k:rail',7.55,1.21,3.33,90)
  part('k:rail',-5.37,5.13,3.26)
  part('k:rail',5.37,5.13,3.26)
 }
 return d
}
export function snapshot(doc,cam,mode,grid,cast){
 return {...doc,bench:{...doc.bench,camera:cam,mode,grid,cast}}
}
export const newHistory=d=>{
 useEditor.setState({doc:d,selectedId:null,tool:'select',pan:{x:0,y:0},zoom:1,activeAsset:null,past:[],future:[]})
 useEditor.getState().requestFit()
}
export async function api(url,body?:any){
 const res=await fetch('/api/'+url,body===undefined?{}:{method:'POST',headers:{'X-Studio':'battlemap-3d'},body:body instanceof Blob||body instanceof File||body instanceof ArrayBuffer?body:JSON.stringify(body)})
 const data=await res.json()
 if(!res.ok)throw Object.assign(Error(data.error||'本机服务无法完成操作'),{conflict:data.conflict,code:res.status})
 return data
}
export async function importAsset(file,refresh){
 const item=await api('import?name='+encodeURIComponent(file.name),file)
 await refresh()
 return item
}
function validNum(v,a=-100000,b=100000){return typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b}
export function validCam(c){
 return c&&['perspective','ortho'].includes(c.type)&&[c.pos,c.target].every(p=>Array.isArray(p)&&p.length===3&&p.every(x=>validNum(x,-5000,5000)))&&validNum(c.span,.001,5000)&&validNum(c.fov,5,120)
}
function mapURL(s){
 if(!s)return s
 if(typeof s!=='string')throw Error('地图有无效的图像地址')
 if(/^data:image\/(?:png|webp|jpe?g|gif);base64,/i.test(s))return s
 if(/^\/api\/thumb\?key=/.test(s)||s==='/api/quay.png'||s==='/brand.svg')return s
 const str=s.replace(/^\.?\//,'')
 if(/^(assets\/library|demo|generated|kit)\/[^:?\\#]+?\.(png|webp|jpe?g|gif)$/i.test(str)&&!decodeURIComponent(str).includes('..'))return '/'+str
 throw Error('工程引用了工作台外的图片。请在原版内嵌底图后再打开。')
}
export async function restore(raw,uploaded,progress){
 if(!raw||raw.version!==1||!Array.isArray(raw.tiles)||!validNum(raw.width,1,35000)||!validNum(raw.height,1,35000)||!validNum(raw.grid?.size,2,2000)||raw.tiles.length>50000)throw Error('请选择有效的场景工坊 .battlemap.json 文件')
 if(Math.max(raw.width,raw.height)/raw.grid.size>600)throw Error('建议在原版中把地图缩到 600 格以内')
 const d:any=normalizeDoc(raw),urls=new Set<string>(),embedded=new Map(),ids=new Set()
 if(!Array.isArray(d.tokens)||!Array.isArray(d.walls))throw Error('地图几何信息不完整')
 if(raw.flat){
  const v=await api('flat/validate',{art:raw.flat})
  d.flat=raw.flat
  if(v.missing.length){
   d.flat.layers=d.flat.layers.map(l=>v.missing.includes(l.id)?{...l,print:undefined}:l)
   d.flat.lost=v.missing.length
  }
 }
 d.name=String(d.name||'新场景').slice(0,62)
 d.bench={...studioDefaults,id:makeId('scene'),...raw.bench}
 if(!Object.hasOwn(styles,d.bench.style)||d.bench.style==='clay')d.bench.style='harbor'
 if(!validCam(d.bench.camera))d.bench.camera=null
 d.bench.shots=Array.isArray(d.bench.shots)?d.bench.shots.filter(validCam).slice(0,15):[]
 if(raw.pier3d?.edition==='west-quay-1')d.pier3d={...pier(),active:raw.pier3d.active!==false}
 else delete d.pier3d
 function check(u){const val=mapURL(u);if(val&&!val.startsWith('data:')&&!val.startsWith('/api/thumb'))urls.add(val);return val}
 d.background=check(raw.background||null)
 for(const r of d.rooms)if(![r.x,r.y,r.width,r.height,r.rise||0].every(x=>validNum(x)))throw Error('房间标注有误')
 for(const r of d.walls)if(!Array.isArray(r.points)||r.points.length<4||r.points.length>50000||!r.points.every(x=>validNum(x)))throw Error('墙体标注有误')
 for(const t of d.tokens)t.image=check(t.image)
 for(const t of d.tiles){
  if(!t.id||ids.has(t.id)||![t.x,t.y,t.width,t.height].every(x=>validNum(x,-1e6,1e6)))throw Error('地图有重复编号或无效位置')
  ids.add(t.id);t.url=check(t.url);t.name=String(t.name||t.assetId||'物件')
  const m=t.m3
  if(!m)continue
  if(typeof m.asset!=='string'||!validNum(m.w,.0001,1500)||!validNum(m.y)||!validNum(m.yaw||0)||![m.sx??1,m.sy??1,m.sz??1].every(x=>validNum(x,.0001,1500)))throw Error('物件尺寸或高度无效 · '+t.name)
  if(m.source){
   const src=m.source.split(',').at(-1)
   if(!embedded.has(m.asset)){
    const b=Uint8Array.from(atob(src),c=>c.charCodeAt(0))
    embedded.set(m.asset,(await uploaded(new File([b],t.name+'.glb'))).key)
   }
   m.asset=embedded.get(m.asset);delete m.source
  }
  m.asset=meshKey(t)
  if(!raw.bench)m.y+=heightAt(d,t.x+t.width/2,t.y+t.height/2)
 }
 let bad=[]
 const all=Array.from(urls)
 for(let i=0;i<all.length;i+=6){
  progress?.('正在核对原图 '+i+' / '+all.length)
  await Promise.all(all.slice(i,i+6).map(async url=>{if(!(await fetch(url,{method:'HEAD'})).ok)bad.push(url)}))
 }
 if(bad.length)throw Error('原版缺 '+bad.length+' 张图片，首项为 '+bad[0].split('/').at(-1)+'。当前场景已保留。')
 return d
}
