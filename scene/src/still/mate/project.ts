import {Vector3} from 'three'
import {solve,measure,checkFit,startingPose,worldFeature} from './solve'
import {ensure,matrices,down,decompose,sizes} from '../assembly'
// A deliberately chosen vertex / plane contact. Save the vertex, not an
// arbitrary tolerance or a relaxed face constraint. Do not snap descendants.
export function lowestVertex(doc,draft,stock){
 const partial=proposal(doc,{...draft,stop:null})
 if(!partial.doc)throw Error(partial.error)
 const {moving,base,world}=partial
 const ref=worldFeature(draft.stop.a,world.get(base.id))
 const matrix=world.get(moving.id)
 const dir=ref.n
 let answer=null,low=Infinity
 const v=new Vector3(),p=new Vector3()
 stock.get(moving).list.forEach((part,mesh)=>{
  if(part.ink)return
  const pos=part.geo.getAttribute('position')
  for(let i=0;i<pos.count;i++){
   v.fromBufferAttribute(pos,i)
   const t=p.copy(v).applyMatrix4(matrix).sub(ref.p).dot(dir)
   if(t<low){low=t;answer={p:v.toArray(),mesh,vertex:i}}
  }
 })
 if(!answer)throw Error('当前零件没有可用顶点。')
 return answer
}
// Evaluating the panel must never mutate a saved pose, a source mesh or undo.
export function proposal(doc,draft){
 if(!draft?.a||!draft.b)return {}
 try{
  const base=doc.parts.find(x=>x.id===draft.a.part)
  const moving=doc.parts.find(x=>x.id===draft.b.part)
  if(!base||!moving)throw Error('请选择两个可见零件。')
  if(base===moving)throw Error('请在另一个零件上选 B。')
  if(down(doc.parts,moving.id).has(base.id))throw Error('基件在活动件的下级，会形成循环。请交换 A、B。')
  const world=matrices(doc.parts)
  const parent=world.get(base.id),original=world.get(moving.id)
  const initial=startingPose(parent,original)
  const seed=draft.seed||initial.seed
  const fit={v:1,a:draft.a,b:draft.b,rule:draft.rule,seed}
  if(draft.stop?.a&&draft.stop?.b)fit.stop=draft.stop
  const next={...moving,parent:base.id,kind:'fixed',axis:'Y',min:-90,max:90,value:0,origin:[0,0,0],
   atScale:sizes(parent).toArray(),touch:undefined,device:undefined,fit}
  checkFit(next)
  const result=solve(parent,initial.scale,fit)
  const {p,rot}=decompose(result.local)
  Object.assign(next,{p,rot,s:initial.scale.map(x=>+x.toFixed(10))})
  const made={...doc,pos:'',parts:doc.parts.map(x=>x.id===moving.id?next:x),
   poses:doc.poses.filter(x=>x.drive!==moving.id)}
  ensure(made)
  const ms=matrices(made.parts),after=ms.get(moving.id)
  const delta=measure(ms.get(base.id),after,fit)
  return {doc:made,base,moving,next,delta,world:ms}
 }catch(e){return {error:e.message}}
}
