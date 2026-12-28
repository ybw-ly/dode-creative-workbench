import {isFit,refit,mirrorFit} from './fittings/model'
import {uid,rnd,clamp} from './block'
import {stackLayout,compile,tied} from './structure'
const rad=Math.PI/180
const f6=x=>+x.toFixed(7)
const wrap=r=>rnd(((r%360)+540)%360-180)
export const pins={centre:[.5,.5],north:[.5,0],south:[.5,1],east:[1,.5],west:[0,.5],ne:[1,0],nw:[0,0],se:[1,1],sw:[0,1]}
export const pinNames={centre:'中心',north:'顶边',south:'底边',east:'右缘',west:'左缘',ne:'右上',nw:'左上',se:'右下',sw:'左下'}
export function pivot(s,q){
 let a=s.rot*rad,c=Math.cos(a),b=Math.sin(a),x=(q[0]-.5)*s.w,y=(q[1]-.5)*s.h
 return [s.cx+c*x-b*y,s.cy+b*x+c*y]
}
export function local(s,p){
 let a=-s.rot*rad,c=Math.cos(a),b=Math.sin(a),x=p[0]-s.cx,y=p[1]-s.cy
 return [f6(.5+(x*c-y*b)/s.w),f6(.5+(x*b+y*c)/s.h)]
}
export function attach(child,parent,pin=pins.centre,at=null){
 if(isFit(parent))throw Error('接到活动的肢段上即可，连接构件不能当作父件')
 if(child===parent||child.graph||parent.graph)throw Error('关节用于普通形体，结构建筑请用共边')
 const contact=at||local(parent,pivot(child,pin))
 const joint={to:parent.id,at:contact,pin,turn:wrap(child.rot-parent.rot),rw:f6(child.w/parent.w),rh:f6(child.h/parent.h)}
 return {...child,joint}
}
export function solve(shapes){
 if(!shapes.some(t=>t.joint))return shapes.some(isFit)?refit(shapes):shapes
 const map=new Map(shapes.map(r=>[r.id,r])),done=new Map(),ongoing=new Set()
 function resolve(t){
  if(done.has(t.id))return done.get(t.id)
  if(ongoing.has(t.id)||ongoing.size>64)throw Error('关节出现回环，不能挂回自身或子件')
  ongoing.add(t.id)
  let n=t
  if(t.joint){
   const j=t.joint,ref=map.get(j.to)
   if(!ref)throw Error('关节缺少父件，请先解除关联')
   if(ref.graph||t.graph)throw Error('关节与竖向共边请分开建立')
   const parent=resolve(ref)
   const [x,y]=pivot(parent,j.at)
   n={...t,w:rnd(parent.w*j.rw),h:rnd(parent.h*j.rh),rot:wrap(parent.rot+j.turn),cx:0,cy:0}
   let [dx,dy]=pivot(n,j.pin)
   n.cx=rnd(x-dx);n.cy=rnd(y-dy)
   if(![n.cx,n.cy,n.rot,n.w,n.h].every(Number.isFinite)||n.w<.02||n.h<.02||n.w>15000||n.h>15000||Math.max(Math.abs(n.cx),Math.abs(n.cy))>20000)throw Error('关节尺寸或位置超出当前画板的编辑范围')
  }
  ongoing.delete(t.id);done.set(t.id,n);return n
 }
 return refit(shapes.map(resolve))
}
export function descendants(shapes,id){
 const ids=new Set([id])
 for(let j=0;j<shapes.length;j++){
  let size=ids.size
  for(let a of shapes)if(ids.has(a.joint?.to))ids.add(a.id)
  if(size===ids.size)break
 }
 return ids
}
export function family(shapes,t){
 if(t.graph)return tied(shapes,t)
 let m=t,seen=new Set()
 const map=new Map(shapes.map(s=>[s.id,s]))
 while(m.joint&&map.has(m.joint.to)&&!seen.has(m.id)){seen.add(m.id);m=map.get(m.joint.to)}
 return descendants(shapes,m.id)
}
export function editShapes(shapes,s,patch){
 if(s.graph){
  const group=tied(shapes,s),root=shapes.find(q=>group.has(q.id)&&!q.mount)||s
  let ch={}
  for(let k of ['cx','cy','w','rot'])if(k in patch)ch[k]=(k==='cx'||k==='cy')?rnd(root[k]+patch[k]-s[k]):patch[k]
  return stackLayout(shapes.map(t=>t===root?compile({...t,...ch}):t))
 }
 let target={...s,...patch}
 if(s.joint){
  const parent=shapes.find(v=>v.id===s.joint.to)
  if(!parent)throw Error('父件不存在')
  let j={...s.joint}
  if('rot'in patch)j.turn=wrap(target.rot-parent.rot)
  if('w'in patch)j.rw=f6(target.w/parent.w)
  if('h'in patch)j.rh=f6(target.h/parent.h)
  if('cx'in patch||'cy'in patch)j.at=local(parent,pivot(target,j.pin))
  target.joint=j
 }
 return solve(shapes.map(t=>t===s?target:t))
}
export function moveHinge(shapes,t,p){
 const head=shapes.find(u=>u.id===t.joint.to)
 return solve(shapes.map(s=>s===t?{...s,joint:{...s.joint,at:local(head,p)}}:s))
}
export function duplicateChain(shapes,t,mirror=false){
 const ids=descendants(shapes,t.id),names=new Map(Array.from(ids).map(id=>[id,uid()]))
 const p=t.joint?shapes.find(a=>a.id===t.joint.to):null
 const axis=p?p.cx:t.cx+t.w*.6
 const all=shapes.filter(a=>ids.has(a.id))
 const rev=q=>q.map((v,i)=>i%2?v:f6(1-v))
 let result=all.map(s=>{
  const a={...s,id:names.get(s.id),name:s.name+(mirror?' · 镜像':' · 副本')}
  if(mirror){
   a.cx=rnd(2*axis-s.cx);a.rot=-s.rot;a.pts=s.pts.map(rev)
   if(s.ports)a.ports=Object.fromEntries(Object.entries(s.ports).map(([k,v])=>[k,rev(v)]))
   if(s.socket)a.socket=rev(s.socket)
   if(isFit(s))a.fit=mirrorFit(s.fit)
   if(s.forge?.code)a.forge={...s.forge,flip:!s.forge.flip}
   if(s.variants)a.variants=s.variants.map(row=>row.map(rev))
   if(s.lines)a.lines=s.lines.map(rev)
   if(s.strokes)a.strokes=s.strokes.map(rev)
   if(s.facets)a.facets=s.facets.map(f=>({...f,role:f.role==='right'?'left':f.role==='left'?'right':f.role,pts:rev(f.pts)}))
  }else{a.cx+=24;a.cy+=24}
  return a
 })
 let next=[...shapes,...result]
 for(const [i,s]of all.entries())if(s.joint){
  let parent=next.find(v=>v.id===(names.get(s.joint.to)||s.joint.to))
  const v=attach(result[i],parent,mirror?rev(s.joint.pin):s.joint.pin)
  next[next.indexOf(result[i])]=v
 }
 return {shapes:solve(next),id:names.get(t.id)}
}
