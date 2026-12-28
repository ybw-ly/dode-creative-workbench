// Isolated test entry point. Never imported in the workshop bundle.
import {target,addFitting,fitsInRect} from './assemble'
import {choices} from './profiles'
import {cleanFit,propose,findSeat,hingePoint,globalPoint,drawBox,contact,isFit,ringPath,mirrorFit} from './model'
import {solve,duplicateChain,descendants} from '../joints'
import {plateInput,renderPixels,canvasBytes} from '../ifx/relief'
import {enlarge} from './preview'
import {finish,pngRGBA} from '../ifx/finish'
const api=window as any
api.demo=async(o,id,kind,off=0,extra={})=>{
 const old=o.layers[0],ss=solve(old.shapes)
 const {s,p}=target(ss,id)
 const base=propose(ss,s,p,kind)
 const opt={model:{...base,...extra},id:'fit_demo_'+id,turn:s.joint.turn+off}
 const result=addFitting(ss,id,opt),l={...old,shapes:result.shapes,print:undefined,stale:false}
 const box=drawBox(p,result.s,result.m.fit,1.01)
 const view=async(mode)=> (await enlarge(o,l,box,mode,624)).toDataURL('image/png')
 const seat=findSeat(p,s)
 const point=hingePoint(result.s)
 const g=o.layers[0]
 const fixed={...o,layers:[l],proof:undefined}
 return {o:fixed,angle:opt.turn,box,base,seat,contact:result.contact,p:p.name,s:s.name,
   gray:await view('gray'),paint:await view('beauty'),delta:Math.hypot(result.m.cx-point[0],result.m.cy-point[1])}
}
api.invariants=(o,id,kind)=>{
 const ss=solve(o.layers[0].shapes)
 const {s,p}=target(ss,id)
 const v=addFitting(ss,id,{model:propose(ss,s,p,kind)}),g=v.shapes,cap=v.m
 const moved=solve(g.map(x=>x.id!==id?x:{...x,joint:{...x.joint,turn:x.joint.turn-40}}))
 const q=target(moved,id)
 const m=duplicateChain(g,v.s,true)
 const twin=target(m.shapes,m.id)
 const zero=addFitting(g,id,{remove:true}).shapes
 const same=JSON.stringify(ss)===JSON.stringify(zero)
 const changes=JSON.stringify(q.m.pts)!==JSON.stringify(cap.pts)
 const offset=(s,t)=>Math.hypot(...hingePoint(s).map((a,i)=>a-[t.cx,t.cy][i]))
 const pivot=globalPoint(q.p,q.s.joint.at)
 const err=Math.max(offset(q.s,q.m),offset(twin.s,twin.m),Math.hypot(pivot[0]-q.m.cx,pivot[1]-q.m.cy))
 const changed=addFitting(g,id,{model:{...cap.fit,type:kind==='sinew'?'bearing':'sinew'}})
 return {same,changes,err,mount:twin.m?.fit.type,unique:changed.shapes.filter(v=>isFit(v)&&v.joint?.to===id).length===1&&changed.m.id===cap.id,cc:contact(p,s),c:cap.facets.length}
}
api.paint=async(doc,id,opts={})=>{
 const old=doc.flat,ol=old.layers[0],ss=ol.shapes,t=target(ss,id)
 const v=addFitting(ss,id,{model:{...propose(ss,t.s,t.p,opts.type),...opts},turn:t.s.joint.turn+(opts.off||0),id:'fit_test_'+id})
 const layer={...ol,shapes:v.shapes,print:undefined,stale:false}
 const o={...old,layers:[layer]},w=fitsInRect(old,ss,v.shapes,id)
 const r=await finish({...doc,flat:o},[ol.id],ol.print?w:null,ol.print)
 return {w,r,layer:{...layer,print:r.prints[ol.id]}}
}
api.raw=async(doc)=>await finish(doc,[doc.flat.layers[0].id])
api.full=async(o,mode='beauty',width=1236)=>{
 const arg=plateInput(o,o.layers[0],mode,width/o.w),d=await renderPixels(arg)
 return canvasBytes(arg.width,arg.height,d).toDataURL('image/png')
}
api.ready=true


import {endpoints,checkEnds} from './tissue'
api.soft=async(o,id,kind,settings={})=>{
 const l=o.layers[0],ss=solve(l.shapes)
 const {s,p}=target(ss,id)
 const f={...propose(ss,s,p,kind),...settings}
 f.ends=endpoints(p,s,f,{},true,ss)
 const snapshots=[],r=[]
 const base=addFitting(ss,id,{model:f,id:'m_'+id})
 const inverse=addFitting(base.shapes,id,{remove:true})
 const old=ss.map(s=>s.id),diff=inverse.shapes.filter((s,i)=>JSON.stringify(s)!==JSON.stringify(ss[i])).map(s=>s.name)
 const m=base.m,b=drawBox(p,s,f,.96)
 for(const [i,offset]of [0,-35,27].entries()){
  const t=addFitting(ss,id,{model:f,id:m.id,turn:s.joint.turn+offset})
  const n=t.m,w=n.web
  const pos=pt=>globalPoint(n,pt)
  const ends=checkEnds(t.p,t.s,n.fit)
  const dev=w.anchors.map((a,i)=>Math.hypot(...pos(a).map((v,j)=>v-ends[i].point[j])))
  const view=async(shapes,mode)=> (await enlarge(o,{...l,shapes},b,mode,476)).toDataURL('image/png')
  const under=addFitting(ss,id,{model:{...f,peel:true},turn:s.joint.turn+offset})
  if(i===0)snapshots.push(await view(under.shapes,'beauty'),await view(t.shapes,'gray'))
  snapshots.push(await view(t.shapes,'beauty'))
  r.push({offset,dev,depth:ends.map(x=>x.depth),n:w.fibres.length,fold:w.folded,delta:w.bend,st:w.strain,cap:n.reclaim?.map(x=>x.shape.name)||[]})
 }
 return {snapshots,r,diff,ends:f.ends,web:m.web.grid.length}
}


import {glb} from './anatomy'
api.binaryRig=async(o,id,kind,opt,turn)=>{
 const ss=solve(o.layers[0].shapes),{s,p}=target(ss,id)
 const state=addFitting(ss,id,{model:{...propose(ss,s,p,kind),...opt},turn:s.joint.turn+turn,id:'span_'+id})
 const blob=new Blob([await glb(state.m)],{type:'model/gltf-binary'})
 const uri=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(blob)})
 return {uri,fold:state.m.web.folded,anchors:checkEnds(p,state.s,state.m.fit)}
}
