import {solve,descendants} from '../joints'
import {build,cleanFit,bindAt,contact,propose,mountOf,isFit,hingePoint,bounds,ringPath,wrapDeg} from './model'
import {uid} from '../block'
import {organic,endpoints,validEnds} from './tissue'
function recover(ss,m){
 if(!m)return ss
 const arr=ss.filter(v=>v!==m)
 for(const save of (Array.isArray(m.reclaim)?m.reclaim:[])){
  const t=save?.shape
  if(!t?.joint||!Array.isArray(t.pts)||!['bearing','bladder','live'].includes(t.forge?.kind)||!Number.isInteger(save.slot))continue
  const restored={...t,joint:{...t.joint,to:m.joint.to}}
  if(arr.some(v=>v.id===restored.id))restored.id=uid()
  arr.splice(Math.min(arr.length,Math.max(0,save.slot)),0,restored)
 }
 if(!m.reclaim?.length)return arr
 const ok=new Set(ss.filter(x=>x!==m).map(v=>v.id))
 const aligned=solve(arr)
 return arr.map((q,i)=>ok.has(q.id)?q:aligned[i])
}
export const uncover=recover
function retract(ss,arm,point,fit){
 if(!organic(fit.fit.type))return ss
 const restore=[]
 const visible=ss.filter((v,i)=>{
  if(v.joint?.to!==arm.id||!['bearing','bladder','live'].includes(v.forge?.kind)||v.source||ss.some(e=>e.joint?.to===v.id))return true
  if(Math.hypot(v.cx-point[0],v.cy-point[1])>Math.max(4,.22*Math.max(v.w,v.h)))return true
  restore.push({slot:i,shape:v});return false
 })
 if(restore.length)fit.reclaim=restore
 return visible
}
export function target(ss,id){
 const selected=ss.find(x=>x.id===id),s=isFit(selected)?ss.find(x=>x.id===selected.joint?.to):selected
 if(!s||s.graph||s.cut||!s.joint||isFit(s))return null
 const p=ss.find(x=>x.id===s.joint.to)
 if(!p||p.cut||p.graph||isFit(p))return null
 return {s,p,m:mountOf(ss,s)}
}
export function addFitting(shapes,id,options={}){
 const hit=target(shapes,id)
 if(!hit)throw Error('请选择有接收件的实心子件。')
 const {s,p,m}=hit
 const {point,turn,remove=false,model=null}=options
 if(m&&shapes.some(x=>x.joint?.to===m.id))throw Error('连接件上另挂了子件。先将子件接回活动件再换型。')
 if(remove)return {shapes:recover(shapes,m),s,p,m:null}
 const changeAxis=point&&Math.hypot(...point.map((v,i)=>v-hingePoint(s)[i]))>.002
 let arm=changeAxis?bindAt(s,p,point):s
 const f=cleanFit(model||m?.fit||propose(shapes,arm,p))
 if(organic(f.type)&&!validEnds(f.ends))f.ends=endpoints(p,arm,f,{},true,shapes)
 const move=Number.isFinite(turn)&&Math.abs(wrapDeg(turn-s.joint.turn))>.003
 if(move)arm={...arm,joint:{...arm.joint,turn:wrapDeg(turn)}}
 let out=recover(shapes,m).map(v=>v===s?arm:v)
 if(move||changeAxis){
  const chain=descendants(out,s.id)
  const solved=solve(out)
  out=out.map((v,i)=>chain.has(v.id)&&move||v.id===s.id?solved[i]:v)
  arm=out.find(v=>v.id===s.id)
 }
 const k=build(arm,p,f,m?.id||options.id||uid())
 if(m?.strokes&&m.fit.type===f.type)k.strokes=m.strokes
 out=retract(out,arm,hingePoint(arm),k)
 const i=f.under&&!organic(f.type)?Math.max(out.indexOf(arm),out.indexOf(p)):out.length
 out.splice(i,0,k)
 if(out.length>3000)throw Error('形体数量已达上限，请先拆分分区')
 return {shapes:out,s:arm,p,m:k,contact:contact(p,arm)}
}
export function fitsInRect(o,old,next,id){
 const before=target(old,id),after=target(next,id)
 const parts=[before?.m,after?.m,...(before?.m?.reclaim||[]).map(v=>v.shape),...(after?.m?.reclaim||[]).map(v=>v.shape)].filter(Boolean)
 if(before&&after&&Math.abs(wrapDeg(before.s.joint.turn-after.s.joint.turn))>.003){
  const set=descendants(next,id)
  parts.push(...old.filter(q=>set.has(q.id)),...next.filter(q=>set.has(q.id)))
 }
 if(!parts.length)throw Error('所选轴没有构件')
 const box=bounds(parts.flatMap(ringPath))
 // Include the full support of the glow kernel, ambient contact and antialiasing.
 const m=Math.ceil(77*Math.max(.45,Math.sqrt(o.w*o.h)/1600))+9
 const x=Math.max(0,Math.floor(box.x)-m),y=Math.max(0,Math.floor(box.y)-m)
 const w=Math.min(o.w,Math.ceil(box.u)+m)-x,h=Math.min(o.h,Math.ceil(box.v)+m)-y
 if(w<1||h<1)throw Error('关节在画板外，请移动后再上色')
 return {x,y,w,h}
}
