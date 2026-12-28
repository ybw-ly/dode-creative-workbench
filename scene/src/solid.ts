import * as T from 'three'
import {pack} from './kit'
import {makeGraph,moduleTypes,mesh,moduleBlock} from './structure'
import {mats,uid} from './block'
import {enrich} from './library'
// These are orthographic axes of the *specified* drawing. The unit is the full projected width.
// +X -> (u,p), -Z -> (1-u,-d) in screen coordinates. Y is up.
// p/u=tan(phi)*sin(theta) and d/(1-u)=cot(phi)*sin(theta).
export function dimensions(g){
 const u=g.seam,p=g.slope,d=g.depth,ratio=g.ratio
 const theta=Math.asin(Math.sqrt(p*d/(u*(1-u))))
 const phi=Math.atan(Math.sqrt(p*(1-u)/(u*d)))
 const w=u/Math.cos(phi),z=(1-u)/Math.sin(phi),ct=Math.cos(theta),h=ratio/ct
 const vx=Math.sin(phi)*ct,vy=Math.sin(theta),vz=Math.cos(phi)*ct
 const roof=g.kind==='roof',ax=g.inset||0
 const peakX=roof?w*ax/u:0
 const height=roof?(ratio+(p+d)*.5+p*ax/u)/ct:h
 return {w,z,h,height,peakX,phi,theta,axis:[vx,vy,vz],native:Math.max(w,z)}
}
const finite=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
export function cleanGraph(data){
 const kind=data?.kind
 if(!Object.hasOwn(moduleTypes,kind))throw Error('未知的结构件种类')
 const g=makeGraph(kind,'solid')
 for(let [k,a,b]of [['seam',.3,.85],['slope',.01,.25],['ratio',.15,1.6],['depth',.04,.32],['count',0,8],['open',.24,.91],['side',0,6],['sill',.015,.48],['inset',-.1,.1]]){
  if(!finite(data[k],a,b))throw Error('结构件参数超出允许范围 · '+k)
  g[k]=data[k]
 }
 for(let k of ['wall','panel','accent'])if(Object.hasOwn(mats,data[k]))g[k]=data[k]
 if(data.fill==='lit')g.fill=data.fill
 return g
}
export function sectionKey(r){
 const s=JSON.stringify(cleanGraph(r))
 let n=14659273,b=89321
 for(let i=0;i<s.length;i++){n=Math.imul(n^s.charCodeAt(i),16777619);b=(b*31+s.charCodeAt(i))|0}
 return 'section:'+(n>>>0).toString(36)+'_'+(b>>>0).toString(36)
}
function sampleImage(g){
 const s=moduleBlock(g.kind,0,0,224,g),canvas=document.createElement('canvas')
 canvas.width=250;canvas.height=230;const c=canvas.getContext('2d')
 let k=198/Math.max(s.w,s.h)
 c.translate((250-s.w*k)*.5,(230-s.h*k)*.5)
 const colors={front:'#afbdc2',top:'#dee7e7',right:'#6e848f',inset:'#3a5262',lit:'#ffe4a5',trim:'#d7b47f',base:'#313a42'}
 for(let f of s.facets){
  c.beginPath()
  for(let i=0;i<f.pts.length;i+=2){
   const x=f.pts[i]*s.w*k,y=f.pts[i+1]*s.h*k
   if(i)c.lineTo(x,y);else c.moveTo(x,y)
  }
  c.closePath();c.fillStyle=colors[f.role]||'#8a9ba6';c.fill();c.lineWidth=.95;c.strokeStyle='#17242b';c.stroke()
 }
 return canvas.toDataURL('image/webp',.92)
}
export function record(g){
 const v=cleanGraph(g),key=sectionKey(v)
 return enrich({key,family:'module',id:key,name:'共边 · '+moduleTypes[g.kind],cat:'共边构件',kind:'参数几何',license:'工坊自建',w:dimensions(v).native*3.5,desc:'由二维结构参数生成的可重建立体构件。',tags:['构件','墙','共边',moduleTypes[g.kind]],photo:sampleImage(v),solid:v})
}
export function ensureSections(tiles,lib){
 for(let t of tiles){
  if(!t.m3?.section||!t.m3.asset?.startsWith('section:')||lib.has(t.m3.asset))continue
  try{
   const v=record(t.m3.section)
   if(v.key===t.m3.asset)lib.set(v.key,v)
  }catch(e){/* kept as a missing component for repair */}
 }
}
function assignment(f){
 if(f.role==='lit')return 'light'
 if(f.role==='inset'&&f.mat!=='rust')return 'black'
 return ({stone:'stone',steel:'rail',wall:'base',brass:'trim',glass:'black',wood:'oxide',rust:'oxide',ink:'black',lamp:'light',roof:'base',rock:'stone'})[f.mat]||'base'
}
export function sectionGeometry(g){
 const {w,z,height:h,peakX,native}=dimensions(g),q=moduleBlock(g.kind,0,0,100,g),m=mesh(g),raw=[]
 const geo=(shape,role)=>{raw.push({geo:shape,role});return shape}
 const box=(a,b,c,x,y,z0,role)=>geo(new T.BoxGeometry(a,b,c).translate(x,y,z0),role)
 const V=(x,y,z)=>new T.Vector3(x,y,z),A=V(-w/2,0,z/2),B=V(w/2,0,z/2),C=V(w/2,0,-z/2),D=V(-w/2,0,-z/2)
 function beam(a,b,r,role){
  let diff=b.clone().sub(a),ctr=a.clone().lerp(b,.5)
  const rot=new T.Quaternion().setFromUnitVectors(V(0,1,0),diff.clone().normalize())
  geo(new T.CylinderGeometry(r,r,diff.length(),7).applyQuaternion(rot).translate(...ctr.toArray()),role)
 }
 function triangle(a,b,c,role){
  let shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute([...a.toArray(),...b.toArray(),...c.toArray()],3))
  shape.computeVertexNormals();geo(shape,role)
 }
 if(g.kind==='roof'){
  const E=V(peakX,h,0)
  for(let [a,b,r]of [[A,B,g.wall],[B,C,g.panel],[C,D,g.wall],[D,A,g.panel]]){
   const role=assignment({mat:r})
   triangle(a,b,E,role)
   let a1=E.clone().lerp(a,.19),b1=E.clone().lerp(b,.19)
   let n=b.clone().sub(a).cross(E.clone().sub(a)).normalize().multiplyScalar(.002)
   triangle(a1.add(n),b1.add(n),E.clone().add(n),assignment({mat:g.accent}))
   beam(a,E,.005,'trim')
   for(let i=1;i<=5;i++){
    const t=.15*i
    beam(E.clone().lerp(a,t),E.clone().lerp(b,t),.0021,'rail')
   }
   for(let i=1;i<=6;i++)beam(E,a.clone().lerp(b,i/7),.0015,'rail')
  }
  triangle(A,C,B,'rail');triangle(A,D,C,'rail')
 }else{
  const front=assignment({mat:g.wall}),right=assignment({mat:g.panel})
  box(w,h,z,0,h/2,0,front)
  const eps=.00027
  const level=f=>({'角柱':.013,'顶面':0,'窗台':.018,'檐口':.021,'檐下':.006,'基脚':.016,'窗框':.009,'舱板框':.008,'报时钟外圈':.016,'报时钟内圈':.017,'报时表盘':.018,'分针':.023,'时针':.024,'转轴':.027,'入口券':.012,'入口':.013,'窗':.010,'舱板':.010})[f.tag]??.003
  const face=(side=0,reverse=false)=>{
   let width=side?z:w,depth=side?w:z,angle=(side?Math.PI/2:0)+(reverse?Math.PI:0)
   const uv=(x,y)=>{
    let u=side?(x-g.seam)/(1-g.seam):x/g.seam
    let t=side?g.slope+g.depth*(1-u):g.depth+g.slope*u
    let v=(y*m.height-t)/g.ratio
    return [(u-.5)*width,Math.min(h,Math.max(0,(1-v)*h))]
   }
   function point(x,y,k){
    const [a,b]=uv(x,y)
    return V(a,b,depth*.5+k).applyAxisAngle(V(0,1,0),angle)
   }
   if(side&&right!==front)geo(new T.BoxGeometry(width,h,eps).translate(0,h/2,depth/2).rotateY(angle),right)
   let ix=0
   for(let f of q.facets){
    if(f.owner!==side||['正面','侧面','顶面'].includes(f.tag))continue
    const pts=f.pts,shape=new T.Shape(),k=level(f)+eps*(++ix)/64
    for(let i=0;i<pts.length;i+=2){
     const [a,b]=uv(pts[i],pts[i+1])
     if(!i)shape.moveTo(a,b);else shape.lineTo(a,b)
    }
    shape.closePath()
    const shape3d=new T.ExtrudeGeometry(shape,{depth:k+eps,bevelEnabled:false,steps:1})
    shape3d.translate(0,0,depth/2-eps).rotateY(angle)
    geo(shape3d,assignment(f))
   }
   for(let [i,a]of q.lines.entries()){
    const v=q.ribs[i]
    if(v.owner!==side)continue
    const tick=v.tag==='刻度',role=tick?'black':g.kind==='cargo'?'rail':'trim'
    let k=tick?.021:g.kind==='base'?.014:.0115
    for(let r=2;r<a.length;r+=2)beam(point(a[r-2],a[r-1],k),point(a[r],a[r+1],k),tick?.0024:.0019,role)
   }
  }
  for(let i of [0,1])for(let back of [false,true])face(i,back)
 }
 return {parts:pack(raw),native}
}
