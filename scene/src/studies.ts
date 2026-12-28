import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {stage,doc,ui,lib,selection,getTiles,downloadBlob} from './control'
import {visible,readPose,meshKey,clamp,round,api} from './document'
import {makeMaterials,applyPaint,splitOptions} from './geometry'
import {quick,keyURL,styles,familyName} from './library'
import {roleColor} from './face'
import {plate} from './flat'
import {palettes} from './block'
import {codeOf,content,names,tint} from './flow-schema'
export const makeSheet=(w,h)=>{
 const node=document.createElement('canvas');node.width=w;node.height=h
 const c=node.getContext('2d',{alpha:true})
 c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high'
 return c
}
export const intoURI=(ctx,quality=.88)=>ctx.canvas.toDataURL('image/webp',quality)
export function readPhoto(url):Promise<HTMLImageElement>{
 return new Promise((ok,bad)=>{
  if(!url||!/^((data:image\/(png|jpeg|webp|gif);base64,)|blob:|\/(api\/(thumb|out|flat\/image)|kit\/|assets\/library\/|generated\/)|data:image\/svg\+xml)/i.test(url))return bad(Error('未找到节点预览'))
  const im=new Image()
  im.onload=()=>ok(im);im.onerror=()=>bad(Error('无法打开图像'));im.src=url
 })
}
export async function smallURL(url,w=680,h=490){
 const im=await readPhoto(url)
 const k=Math.min(1,w/im.width,h/im.height)
 const ctx=makeSheet(Math.max(1,Math.round(im.width*k)),Math.max(1,Math.round(im.height*k)))
 ctx.drawImage(im,0,0,ctx.canvas.width,ctx.canvas.height);return intoURI(ctx,.91)
}
export async function thumbFile(file){
 if(!file||!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)||file.size>24*1048576)throw Error('请选一张 24 MB 以内的 PNG、JPG、WebP 或 GIF')
 const u=URL.createObjectURL(file)
 try{return await smallURL(u,1200,1000)}finally{URL.revokeObjectURL(u)}
}
export function picOf(a){
 if(!a)return ''
 if(a.photo)return a.photo
 if(a.rings){
  const w=166,h=163,k=144/Math.max(a.width,a.height)
  const g=makeSheet(w,h)
  g.fillStyle='#bdc8c8';g.lineJoin='round';g.strokeStyle='#536567';g.lineWidth=1.2
  function traced(row){
   g.beginPath()
   for(let i=0;i<row.length;i+=2){
    let x=w/2+(row[i]-.5)*a.width*k,y=h/2+(row[i+1]-.5)*a.height*k
    if(!i)g.moveTo(x,y);else g.lineTo(x,y)
   }
  }
  for(let r of a.rings[1]||[]){traced(r);g.closePath();g.fill()}
  for(let row of (a.lines||[]).slice(0,22)){traced(row);g.stroke()}
  return intoURI(g)
 }
 const n=quick.indexOf(a.key)
 return a.family==='kit'?'/kit/'+a.id+'.png':n>=0?'/kit/s_'+n+'.png':keyURL(a.key,'thumb',ui().catalog?.revision)
}
export const objList=(d=doc())=>d.tiles.filter(t=>visible(d,t))
export const uniqueObjects=(d=doc())=>{
 const groups=new Map()
 for(let t of objList(d)){
  const key=[meshKey(t),JSON.stringify(t.m3.omit||[]),t.m3.role,t.m3.bands].join('|')
  if(!groups.has(key))groups.set(key,{t,key,n:0})
  groups.get(key).n++
 }
 return [...groups.values()]
}
export function inventory(d,flat){
 if(flat)return d.flat.layers.map((z,i)=>({key:z.id,index:'Z'+(i+1),name:z.name,desc:z.hidden?'隐藏':z.lock?'锁定':z.print?'已有底片':'灰形',n:z.shapes.length,source:z.mat,target:z.id}))
 return uniqueObjects(d).map(({t,n,key},i)=>{
  let it=lib.get(meshKey(t))
  return {key,index:'M'+(i+1),name:t.name,desc:familyName[it?.family]||'缺件',n,source:it?.license||'许可需核对',target:t.id,item:it}
 })
}
export function arranged(d=doc(),mode='array'){
 const group=new T.Group(),array=mode==='array'
 const list=array?uniqueObjects(d).map(v=>v.t):objList(d)
 if(!array)group.add(stage.base.clone(true))
 const all=[]
 for(let t of list){
  const src=stage.instances.get(t.id)
  if(!src)continue
  const copy=src.clone(true)
  if(array)copy.rotation.set(0,0,0)
  group.add(copy);copy.updateMatrixWorld(true)
  const b=new T.Box3().setFromObject(copy)
  if(b.isEmpty())continue
  all.push({copy,b,t,span:b.getSize(new T.Vector3())})
 }
 if(array&&all.length){
  all.sort((a,b)=>b.span.z-a.span.z)
  const area=all.reduce((n,a)=>n+(a.span.x+.4)*(a.span.z+.55),0)
  const width=Math.max(...all.map(a=>a.span.x+.4),Math.sqrt(area*1.65))
  let x=0,z=0,row=0
  for(let {copy,b,t,span}of all){
   if(x&&x+span.x>width*1.04){x=0;z+=row+.55;row=0}
   copy.position.add(new T.Vector3(x-b.min.x,-b.min.y,z-b.min.z))
   copy.name=t.name;copy.updateMatrixWorld(true)
   row=Math.max(row,span.z);x+=span.x+.4
  }
  let c=new T.Box3().setFromObject(group).getCenter(new T.Vector3());group.position.set(-c.x,0,-c.z)
 }
 group.updateMatrixWorld(true)
 return group
}
export async function saveArrangement(){
 const group=arranged(doc(),'array')
 if(!group.children.length)throw Error('当前场景没有独立三维模块')
 const materials=makeMaterials(doc().bench.style)
 for(let child of group.children)applyPaint(child,materials,doc().tiles.find(t=>t.id===child.userData.id)?.m3?.role)
 try{
  const file=await new GLTFExporter().parseAsync(group,{binary:true,onlyVisible:true,trs:true})
  downloadBlob(new Blob([file],{type:'model/gltf-binary'}),doc().name+'_模块阵列.glb')
 }finally{Object.values(materials).forEach(m=>m.dispose())}
}
export function viewer(node,mode='assembly',clay=false,interactive=true){
 if(!stage?.loaded)return
 const d=doc(),g=arranged(d,mode),w=Math.max(200,node.clientWidth||542),h=Math.max(120,node.clientHeight||342)
 const scene=new T.Scene(),palette=makeMaterials(clay?'clay':d.bench.style)
 for(let child of g.children)applyPaint(child,palette,d.tiles.find(t=>t.id===child.userData?.id)?.m3.role)
 scene.add(g)
 const b=new T.Box3().setFromObject(g)
 if(b.isEmpty())b.set(new T.Vector3(-4,0,-4),new T.Vector3(4,2,4))
 const target=b.getCenter(new T.Vector3()),size=b.getSize(new T.Vector3()),radius=Math.max(.35,size.length()*.53)
 const camera=new T.PerspectiveCamera(36,w/h,Math.max(.001,radius*.0008),Math.max(1500,radius*150))
 const gl=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power',preserveDrawingBuffer:true})
 gl.setPixelRatio(interactive?Math.min(window.devicePixelRatio,1.7):1);gl.setSize(w,h)
 gl.setClearColor(0x192229,1);gl.outputColorSpace=T.SRGBColorSpace
 const hemi=new T.HemisphereLight(0xfff7eb,0xa5bdd8,1.34),key=new T.DirectionalLight(0xffeccf,2.7),rim=new T.DirectionalLight(0xb3ecff,1.32)
 key.position.set(3,7,4);rim.position.set(-4,2,-5)
 scene.add(hemi,key,rim)
 if(mode==='array'){
  let grid=new T.GridHelper(radius*3.1,Math.min(160,Math.max(10,Math.floor(radius*3.1))),0x45626a,0x2f3c43)
  grid.position.y=-.01;scene.add(grid);grid.userData.disposeLocal=true
 }
 const dir=new T.Vector3(...(mode==='array'?[.18,1.16,1]:[.62,.72,1])).normalize()
 camera.position.copy(target).addScaledVector(dir,radius*2.70/Math.min(1,w/h));camera.lookAt(target)
 const render=()=>gl.render(scene,camera)
 let ctl,obs
 node.appendChild(gl.domElement);render()
 if(interactive){
  ctl=new OrbitControls(camera,gl.domElement)
  ctl.target.copy(target);ctl.minDistance=radius*.08;ctl.maxDistance=radius*19;ctl.update();ctl.addEventListener('change',render)
  obs=new ResizeObserver(()=>{
   const w=node.clientWidth,h=node.clientHeight
   if(w<5||h<5)return
   gl.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();render()
  });obs.observe(node)
 }
 return {data:()=>gl.domElement.toDataURL('image/webp',.91),finish:()=>{
   obs?.disconnect();ctl?.dispose();gl.domElement.remove()
   for(let child of scene.children)if(child.userData.disposeLocal){child.geometry.dispose();child.material.dispose()}
   Object.values(palette).forEach(v=>v.dispose())
   gl.dispose();gl.forceContextLoss()
 }}
}
export function mosaic(items,w=720,h=430,cols=3){
 const c=makeSheet(w,h)
 const cw=w/cols,ch=h/Math.ceil(Math.max(1,items.length)/cols)
 c.fillStyle='#1e292e';c.fillRect(0,0,w,h)
 return Promise.all(items.map(async(v,i)=>{
  let x=(i%cols)*cw,y=Math.floor(i/cols)*ch
  const image=await readPhoto(v.url).catch(()=>null)
  if(image){
   const k=Math.min((cw-7)/image.width,(ch-29)/image.height)
   let tw=image.width*k,th=image.height*k
   c.drawImage(image,x+(cw-tw)/2,y+3+(ch-26-th)/2,tw,th)
  }
  c.fillStyle='#cbd2d5';c.font='15px Microsoft YaHei UI';c.textAlign='center'
  c.fillText(v.name,x+cw/2,y+ch-9,cw-6)
 })).then(()=>intoURI(c))
}
export function views(){
 const orig=stage.capture()
 let list={}
 try{
  for(let [name,dir]of Object.entries({正面:'north',侧面:'side',俯视:'top'})){
   stage.view(dir,1.54,false)
   list[name]=stage.thumbnail({width:960,height:624,clay:true,kind:'view',grid:false})
  }
 }finally{stage.apply(orig,false);stage.redraw(true)}
 return list
}
export async function cameraStill(clay=false,kind='view'){
 if(!stage?.loaded)return ''
 let q=stage.thumbnail({width:1050,height:660,clay,grid:kind==='top',kind})
 return q?await smallURL(q,750,470):''
}
