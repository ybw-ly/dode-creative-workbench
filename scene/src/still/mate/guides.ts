import * as T from 'three'
import {worldFeature} from './solve'
import {identify,pointOf,subFaces,patchMesh,freeFeatures,viaLabels} from './features'

const colors={a:0x59eed0,b:0xffbb66,next:0xb3e6ff,stopA:0x91ceff,stopB:0xff98b7}
const v=a=>new T.Vector3().fromArray(a)
const fmt=x=>Number(x.toFixed(2))
const tag=k=>({a:'A',b:'B',stopA:'A₂',stopB:'B₂',next:'+'})[k]
export function guides(el,stage,cam,draw){
 const pinned=new T.Group(),hover=new T.Group()
 stage.add(pinned,hover)
 let ctx=null,groups,positions,doc
 const label=document.createElement('div');label.className='mtTip';label.hidden=true;el.appendChild(label)
 const pins=[]
 function clear(group){
  group.traverse(a=>{if(a.geometry)a.geometry.dispose();if(a.material)a.material.dispose()})
  group.clear()
 }
 function mark(text,point,k){
  const a=document.createElement('span');a.className='mtPin '+k;a.innerText=text
  el.appendChild(a);pins.push({a,point,k})
 }
 function layout(){
  for(const {a,point,k} of pins){
   const pt=point.clone().project(cam)
   a.hidden=!stage.visible||pt.z<-1||pt.z>1||Math.abs(pt.x)>.99||Math.abs(pt.y)>.99
   if(!a.hidden){a.style.left=(50+50*pt.x)+'%';a.style.top=(50-50*pt.y)+'%'}
  }
 }
 const line=(root,points,color,opacity=1,inside=false)=>{
  const g=new T.BufferGeometry().setFromPoints(points)
  const m=new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,depthTest:inside,toneMapped:false})
  const l=new T.Line(g,m);l.renderOrder=706;root.add(l)
 }
 const mesh=(root,geometry,color,p,opacity=1)=>{
  const m=new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true,opacity,side:T.DoubleSide,toneMapped:false})
  const o=new T.Mesh(geometry,m)
  if(p)o.position.copy(p)
  o.renderOrder=708;root.add(o);return o
 }
 const ball=(root,p,r,color)=>mesh(root,new T.SphereGeometry(r,14,10),color,p)
 function unitLen(part){
  const q=doc.parts.find(a=>a.id===part)
  if(!q||!positions.has(part))return .1
  const size=ctx.lib.get(q).box.getSize(new T.Vector3()).multiply(new T.Vector3().setFromMatrixScale(positions.get(part)))
  return Math.max(.001,Math.min(size.length(),1.8))
 }
 function markFeature(root,ref,k,custom){
  const m=positions.get(ref.part),owner=groups.get(ref.part)
  if(!m||!owner?.visible)return
  const color=colors[k],pre=k==='next'
  const choice=pre?'hit':ctx?.rule?.place||'center'
  const F=worldFeature(ref,m,choice)
  const geo=owner.children[ref.mesh]?.geometry
  const shape=patchMesh(geo,custom||subFaces(ref,geo))
  const size=unitLen(ref.part),L=size*.19
  if(shape){
   const obj=mesh(root,shape,color,null,pre?.40:ref.kind==='face'?.34:.20)
   obj.matrixAutoUpdate=false;obj.matrix.copy(m);obj.matrixWorldNeedsUpdate=true
   obj.renderOrder=pre?704:702
   if(shape.attributes.position.count<26000){
    const edge=new T.LineSegments(new T.EdgesGeometry(shape,38),new T.LineBasicMaterial({color,transparent:true,opacity:.94,depthTest:false,depthWrite:false,toneMapped:false}))
    edge.renderOrder=705;obj.add(edge)
   }
  }
  const pos=F.p
  const tip=pos.clone().addScaledVector(F.n,L)
  if(ref.kind==='axis'){
   const start=ref.near?v(ref.near).applyMatrix4(m):pos.clone()
   const end=ref.far?v(ref.far).applyMatrix4(m):pos.clone()
   const high=start.clone().sub(end).dot(F.n)<0?end:start,low=high===end?start:end
   tip.copy(high).addScaledVector(F.n,L*.85)
   line(root,[low.clone().addScaledVector(F.n,-L*.85),tip],color)
   if(ref.radius){
    const n=v(ref.n),u=v(ref.u),w=n.clone().cross(u)
    for(const o of ref.via==='wall'?[ref.near,ref.far]:[ref.o]){
     const ring=Array.from({length:65},(_,i)=>v(o).addScaledVector(u,ref.radius*Math.cos(Math.PI*i/32)).addScaledVector(w,ref.radius*Math.sin(Math.PI*i/32)).applyMatrix4(m))
     line(root,ring,color)
    }
   }
  }else line(root,[pos,tip],color)
  if(ref.points){
   const points=ref.points.map(p=>v(p).applyMatrix4(m))
   for(const p of points)ball(root,p,L*.042,color)
   if(points.length===3){
    line(root,[...points,points[0]],color)
    mesh(root,new T.BufferGeometry().setFromPoints(points),color,null,.28)
   }else line(root,points,color)
  }
  const cap=mesh(root,new T.ConeGeometry(L*.052,L*.16,12),color,tip)
  cap.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),F.n)
  ball(root,pos,L*.052,color)
  if(!pre)mark(tag(k),pos,k)
 }
 // Draw a true angular arc between world-space references at a shared tail.
 // The moving pick stays fixed for direction-only mates.
 function angleArc(){
  if(!ctx.preview||!['angle','square','parallel'].includes(ctx.rule.type))return
  const a=ctx.a,b=ctx.b,F=worldFeature(a,positions.get(a.part),ctx.rule.place),G=worldFeature(b,positions.get(b.part),ctx.rule.place)
  const center=G.p
  let u=F.n.clone(),w=G.n.clone()
  if(a.kind!==b.kind){
   const n=a.kind==='face'?F.n:G.n,axis=a.kind==='axis'?F.n:G.n
   u=axis.clone().projectOnPlane(n)
   if(u.lengthSq()<1e-10)u.copy(a.kind==='face'?F.u:G.u)
   u.normalize();w=axis.clone()
  }
  const alpha=u.angleTo(w)
  if(alpha<.007)return
  const R=Math.min(unitLen(a.part),unitLen(b.part))*.245
  const t=w.clone().projectOnPlane(u)
  if(t.lengthSq()<1e-9)t.copy(F.u)
  t.normalize()
  const pt=(d,k=1)=>center.clone().addScaledVector(u,R*Math.cos(d)*k).addScaledVector(t,R*Math.sin(d)*k)
  line(pinned,[pt(0,1.08),center,pt(alpha,1.08)],0xfff6cf,.77)
  line(pinned,Array.from({length:41},(_,i)=>pt(alpha*i/40)),0xffdc9b)
  mark(fmt(alpha*180/Math.PI)+'°',pt(alpha*.5,1.24),'angle')
 }
 function noHover(paint=true){
  if(!hover.children.length&&label.hidden)return
  clear(hover);label.hidden=true
  if(paint)draw()
 }
 function set(context,all,ms,assembly){
  if(!ctx&&!context)return
  ctx=context;groups=all;positions=ms;doc=assembly
  clear(pinned);noHover(false);pins.splice(0).forEach(x=>x.a.remove())
  if(!ctx||ctx.quiet)return
  for(const [k,f] of [['a',ctx.a],['b',ctx.b],['stopA',ctx.stop?.a],['stopB',ctx.stop?.b]]){
   if(f&&k==='stopB'&&ctx.stop?.point){
    const p=v(ctx.stop.point.p).applyMatrix4(ms.get(f.part))
    ball(pinned,p,unitLen(f.part)*.018,colors.stopB)
    mark('B₂',p,k)
   }else if(f)markFeature(pinned,f,k,null)
  }
  angleArc()
  const pts=[]
  for(const entry of ctx.pending||[]){
   const m=ms.get(entry.part);if(!m)continue
   const p=v(entry.p).applyMatrix4(m)
   pts.push(p);ball(pinned,p,unitLen(entry.part)*.011,colors[ctx.slot])
   mark(String(pts.length),p,ctx.slot)
  }
  if(pts.length>1)line(pinned,pts,colors[ctx.slot])
 }
 function hint(hit,shift){
  noHover(false)
  if(!hit||!ctx?.slot||!hit.object.userData.a){draw();return}
  const id=hit.object.userData.id,name=doc.parts.find(p=>p.id===id)?.name
  const g=hit.object.geometry
  const snap=ctx.snap||shift
  label.hidden=false;label.className='mtTip'
  try{
   if(ctx.mode==='two'||ctx.mode==='three'||(g.index?.count||g.attributes.position.count)>270000){
    const p=pointOf(hit,snap).applyMatrix4(hit.object.matrixWorld)
    ball(hover,p,unitLen(id)*.011,colors.next)
    label.textContent=name+' · '+(snap?'顶点':'表面')+(ctx.mode==='two'||ctx.mode==='three'?'　点 '+(ctx.pending.length+1):'　点击计算特征')
   }else{
    const {ref,faces}=identify(hit,ctx.mode,ctx.pending,snap)
    markFeature(hover,ref,'next',faces)
    const raw=ref.radius?(' · 局部半径 '+fmt(ref.radius*1000)+' mm'):ref.kind==='face'?(' · '+ref.count+' 片'):''
    label.textContent=name+'　'+viaLabels[ref.via]+raw
   }
  }catch(e){label.className='mtTip warn';label.textContent=e.message}
  draw()
 }
 function close(){
  clear(hover);clear(pinned);label.remove();pins.splice(0).forEach(x=>x.a.remove())
  stage.remove(pinned,hover);freeFeatures()
 }
 return {set,layout,hint,noHover,close}
}
