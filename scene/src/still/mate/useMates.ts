import {useState,useMemo,useRef} from 'react'
import {Euler,Quaternion} from 'three'
import {copy,showPart,down} from '../assembly'
import {identify,modeFor,reinterpret} from './features'
import {defaults,ruleOf,allowed} from './solve'
import {proposal,lowestVertex} from './project'

// A fitting session is a transaction. Only accept() writes a new document.
// Preview, isolate, spin, re-pick and cancel never touch localStorage or history.
const stage=(from=null)=>({
 a:from?.a||null,b:from?.b||null,stop:from?.stop||null,rule:from?.rule||defaults('flush'),
 seed:from?.seed,slot:from?.b?'':'a',mode:'face',pending:[],only:'',note:'',problem:'',before:false,quiet:false,snap:false,
 edit:!!from?.seed
})
const slotData=(session,key)=>key==='stopA'?session.stop?.a:key==='stopB'?session.stop?.b:session[key]
function separated(doc,state){
 if(!state.edit||!state.seed||!state.b)return doc
 const seed=state.seed,q=new Quaternion().fromArray(seed.q).normalize()
 const e=new Euler().setFromQuaternion(q)
 return {...doc,parts:doc.parts.map(b=>b.id!==state.b.part?b:
  {...b,fit:undefined,touch:undefined,device:undefined,p:seed.p,rot:[e.x,e.y,e.z].map(v=>v*180/Math.PI)})}
}
export function useMates(doc,initial,ops){
 const [s,set]=useState(()=>initial?stage(copy(initial)):null)
 const prior=useRef(null)
 const base=useMemo(()=>s?separated(doc,s):doc,[doc,s?.edit,s?.seed,s?.b])
 const result=useMemo(()=>s&&s.a&&s.b?proposal(base,s):{},[base,s?.a,s?.b,s?.rule,s?.stop,s?.seed])
 const preview=!!(result.doc&&!s.slot&&!s.before)
 const alternative=useMemo(()=>{
  if(!s?.a||!s?.b||s.slot)return null
  const bothAxes=s.a.kind==='axis'&&s.b.kind==='axis'
  const kind=bothAxes?'face':'axis'
  const a=reinterpret(s.a,kind,ops.stock,doc),b=reinterpret(s.b,kind,ops.stock,doc)
  return a&&b?{a,b,type:bothAxes?'flush':'coax'}:null
 },[doc,s?.a,s?.b,s?.slot,ops.stock])
 const changes=(ed)=>set(v=>v&&({...v,note:'',problem:'',...ed}))
 const fail=message=>changes({problem:message})
 function open(source=null){
  if(doc.parts.filter(p=>showPart(doc.parts,p)).length<2){ops.say('先放入或显示两个实体，再选它们的面或轴。');return}
  prior.current=ops.enter()
  set(stage(source?.fit?copy(source.fit):null))
 }
 function cancel(){
  ops.leave(prior.current)
  set(null)
 }
 function accept(){
  if(!result.doc||s.slot||s.before)return
  ops.accept(result.doc,result.moving.id,s.rule)
  set(null)
 }
 function select(slot){
  const f=slotData(s,slot)
  const second=slot.startsWith('stop')
  const mode=second?(s.rule.type==='coax'?'face':'axis'):f?modeFor(f):s.mode
  const part=slot==='stopA'?s.a?.part:slot==='stopB'?s.b?.part:''
  ops.fit()
  changes({slot,mode,quiet:false,before:false,pending:[],only:part||''})
 }
 function setMode(k){changes({mode:k,pending:[]})}
 function stepBack(){
  if(s.pending.length)return changes({pending:s.pending.slice(0,-1)})
  if(s.slot==='b'&&s.a&&!s.b)return changes({slot:'a',a:null,only:''})
  if(s.slot==='stopB')return select('stopA')
  if(s.slot&&s.a&&s.b){ops.fit();return changes({slot:'',only:'',stop:s.stop?.b?s.stop:null})}
  cancel()
 }
 function swap(){
  if(!s.a||!s.b)return
  const p=doc.parts.find(t=>t.id===s.a.part)
  if(!p.parent&&p.kind==='fixed')return fail('A 已固定。要交换两件，请先取消操作并解除它的固定。')
  if(down(doc.parts,p.id).has(s.b.part))return fail('交换后会形成循环。请先解除原配合。')
  changes({a:s.b,b:s.a,seed:undefined,edit:false,slot:'',only:'',stop:null,pending:[],before:false,rule:defaults(s.rule.type)})
  ops.fit()
 }
 function pick(hit,shift=false){
  if(!s?.slot)return
  try{
   const id=hit.object.userData.id
   const ent=doc.parts.find(p=>p.id===id)
   if(!ent)return
   const side=s.slot
   const stop=side.startsWith('stop'),first=side==='a'||side==='stopA'
   if(stop&&id!==(first?s.a.part:s.b.part))throw Error('第二组基准要选在相同的两个零件上。')
   if(!stop&&s.edit&&id!==(first?s.a?.part:s.b?.part))throw Error('编辑时只能重选原来两件的基准。如需换件，请先解除配合。')
   if(!stop&&s[first?'b':'a']?.part===id)throw Error('A、B 要分属两个零件。可以在左栏单独显示另一件。')
   const item=identify(hit,s.mode,s.pending,shift||s.snap)
   if(item.pending)return changes({pending:item.pending})
   const f=item.ref
   if(stop){
    const next={...s.stop,point:undefined,[first?'a':'b']:f}
    if(!next.b){
     ops.fit()
     return changes({stop:next,slot:'stopB',pending:[],only:s.b.part})
    }
    ops.fit();return changes({stop:next,slot:'',only:'',pending:[],before:false})
   }
   if(first&&!s.b){
    if(s.only)ops.fit()
    changes({a:f,slot:'b',pending:[],only:'',before:false})
    return
   }
   let a=first?f:s.a,b=first?s.b:f,notice=''
   let fixed=doc.parts.find(t=>t.id===b.part)
   if(!fixed.parent&&fixed.kind==='fixed'){
    const x=doc.parts.find(t=>t.id===a.part)
    if(x.kind==='fixed'&&!x.parent)throw Error('这两件都已固定。先解除其中一件的固定。')
    ;[a,b]=[b,a]
    notice='已将固定件保留在 A，另一件作为 B。'
   }
   if(down(doc.parts,b.part).has(a.part))throw Error('不能把上级挂在自己的下级上。请换一个基件。')
   const same=s.b&&a.kind===s.a.kind&&b.kind===s.b.kind&&allowed(s.rule.type,a,b)
   const rule=same?s.rule:defaults(ruleOf(a,b))
   ops.fit()
   changes({a,b,rule,slot:'',pending:[],only:'',stop:null,before:false,note:notice,quiet:false})
  }catch(e){fail(e.message)}
 }
 const rule=props=>changes({rule:{...s.rule,...props}})
 const relation=type=>{
  if(!allowed(type,s.a,s.b)){
   if(alternative?.type!==type)return
   ops.fit()
   return changes({a:alternative.a,b:alternative.b,rule:defaults(type),stop:null,before:false,slot:'',only:'',pending:[],note:type==='coax'?'已从两处网格提取圆轴。':'已切换为这两个圆端面。'})
  }
  if(s.before||type!==s.rule.type)ops.fit()
  changes({rule:defaults(type),stop:null,before:false,slot:'',only:'',pending:[]})
 }
 function reset(){
  ops.fit()
  set(stage())
 }
 function second(){
  if(s.stop){changes({stop:null,slot:'',only:'',pending:[],before:false});ops.fit();return}
  const coax=s.rule.type==='coax'
  ops.fit()
  changes({slot:'stopA',mode:coax?'face':'axis',stop:{},pending:[],only:s.a.part,before:false,quiet:false,
   rule:{...s.rule,x:0,y:0}})
 }
 function pointContact(){
  try{
   const point=s.stop.point?undefined:lowestVertex(base,s,ops.stock)
   ops.fit()
   changes({stop:{...s.stop,point},quiet:false,before:false})
  }catch(e){fail(e.message)}
 }
 function isolate(id){
  if(!s.slot)return
  if(s.pending.length&&s.pending[0].part!==id&&id)return fail('先退回已选的点，再换零件。')
  ops.fit()
  changes({only:s.only===id?'':id})
 }
 function compare(){
  ops.fit()
  changes({before:!s.before})
 }
 return {s,open,accept,cancel,reset,rule,relation,second,select,swap,pick,stepBack,isolate,setMode,changes,
   view:preview?result.doc:base,preview,result,compare,alternative,pointContact}
}
