import {create} from 'zustand'
import {api,restore,clamp,round,readPose,setPose,createTile,locked} from './document'
import {ui,set,stage,es,selection,lib,doc,choose,note,warn,results,guarded,changeBench,configure,update,plan,upload,switchMap,snapDoc,watch,checkpoint,save,UNDO,REDO} from './control'
import {ink,mark,showFlat,art,selectedBlock,selectedZone,chooseZone,changeArt,changeZone,paint,deliverFlat,traceFile,loadParts} from './flat'
import {uid,palettes,fromSource,zone} from './block'
import {moduleBlock,editMesh,spawnAt} from './structure'
import {styles} from './library'
import {inventory,saveArrangement,thumbFile} from './studies'
import {flatP,piece,chosen,search,geometryStamp,rollup,describe,paints,parts,gallery,captureMap,collect,nativeCards,latest,getShot} from './proofs'
import {codeOf,names,explanations,makeId,signature,card,link,root,by,newProject,stamp,content,safe,checkpointHistory,upstream,textFor} from './flow-schema'
export const useFlow=create(()=>({
 p:null,rev:null,path:'',stamp:null,dirty:false,external:false,connected:false,items:[],msg:'',busy:'',focus:'',panel:'',nodeId:'',model:'',provider:'local',attach:false,models:[],codex:false,thread:'',job:null,proposal:null,input:'',search:'',preview:'',page:0,compact:false,running:null,viewport:null
}))
export const F=useFlow.getState,flow=useFlow.setState,P=()=>F().p
export const active=(p=P())=>root(p).cards.find(x=>x.id===(F().focus||p.studio.active))||root(p).cards[0]
export function focus(id){
 if(!id||F().focus===id)return
 flow({focus:id,page:0,preview:''})
}
export const overlay=(panel='',nodeId='')=>flow({panel,nodeId,preview:'',page:0})
export function look(id){focus(id);overlay('node',id)}
export const err=e=>{if(e?.conflict)flow({external:true});warn(e)}
export const run=(label,fn)=>guarded(label,async()=>{try{return await fn()}catch(e){err(e);return false}})
const check=()=>{if(F().external)throw Error('织中有新内容。请先接收，或将当前画布另存分支')}
const ctx=()=>F().job?.state==='busy'
const delay=ms=>new Promise(r=>setTimeout(r,ms))
export function copy(p=P()){
 const a={...p,assets:{...p.assets},boards:p.boards.map(b=>({...b,cards:b.cards.map(c=>({...c,flow:c.flow?{...c.flow}:undefined})),links:[...b.links]})),studio:{...p.studio}}
 const z=a.studio
 for(const k of ['transcript','receipts','refs','chosen','missing','versions'])z[k]=[...(z[k]||[])]
 for(const k of ['uploads','results','shots','camera'])z[k]={...(z[k]||{})}
 return a
}
export function revise(fn,from=''){
 const n=copy()
 fn(n,root(n))
 if(from)for(let c of upstream(n,from,true))if(c.id!==from&&c.flow)c.flow.recheck=true
 flow({p:n,dirty:true})
 return n
}
export function textEdit(id,text){
 revise((p,b)=>{const c=b.cards.find(c=>c.id===id);if(c)c.html=safe(text.slice(0,4000))},id)
}
export function addNote(kind='note'){
 const t=active(),a=card(kind,Math.max(-5000,t?.x-352||0),t?.y||0)
 revise((p,b)=>{b.cards.push(a);if(t)b.links.push(link(a.id,t.id,'补充'))},a.id)
 focus(a.id);return a
}
export function connect(from,to){
 if(from===to||root(P()).links.some(x=>x.from===from&&x.to===to))return
 if(upstream(P(),from).some(c=>c.id===to))return note('连线会形成循环。改稿可直接切回上游节点。','error')
 revise((p,b)=>{b.links.push(link(from,to))},from)
}
export function unlink(id){
 const t=root(P()).links.find(x=>x.id===id)?.to
 if(t)revise((p,b)=>{b.links=b.links.filter(x=>x.id!==id);const c=b.cards.find(q=>q.id===t);if(c?.flow)c.flow.recheck=true},t)
}
export function append(p,text,role='workshop',extra={}){
 const s=p.studio,msg={id:uid(),at:Date.now(),time:stamp(),role,text,kind:role==='workshop'?'event':'chat',node:F().focus,...extra}
 s.transcript.push(msg)
 if(msg.kind==='event')s.receipts.push(msg)
 checkpointHistory(p,msg)
 return msg
}
export function receipt(text,more={}){return revise(p=>append(p,text,'workshop',more))}
export function idOf(d=doc()){
 const tag=ui().desk==='flat'||(ui().desk==='flow'&&ui().lastDesk==='flat')?'flat':'model'
 return d.bench['workflow_'+tag]||'board_'+signature(d.bench.id)+'_'+tag
}
function fresh(p){
 if(!p||!['3d','flat'].includes(p.studio?.kind)||!root(p)?.cards?.length||root(p).cards.length>420||!Array.isArray(root(p).links))throw Error('请选择包含生产画布的工坊笔记')
 const z=p.studio
 for(let k of ['transcript','receipts','refs','chosen','missing','versions'])if(!Array.isArray(z[k]))z[k]=[]
 for(let k of ['uploads','results','shots','camera'])if(!z[k]||typeof z[k]!=='object')z[k]={}
 z.uploads=Object.fromEntries(Object.entries(z.uploads).filter(([k,v]:any)=>typeof v?.photo==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,/i.test(v.photo)).map(([k,v]:any)=>[k,{key:k,photo:v.photo,name:String(v.name).slice(0,100)}]))
 if(!root(p).cards.some(c=>c.id===z.active))z.active=root(p).cards[0].id
 return p
}
export async function listNotes(){
 const {items,connected}=await api('flow/list')
 flow({items,connected})
}
export async function channels(){
 const a=P()?.studio.id
 const [status,t]=await Promise.all([api('chat/status'),a&&F().rev?api('chat/binding?project='+encodeURIComponent(a)).catch(()=>({})):{}])
 if(P()?.studio.id!==a)return
 const all=status.local||[],choice=['qwen3:14b','qwen3-vl:8b-instruct','qwen3-vl:8b'].find(k=>all.includes(k))
 flow({models:all,model:all.includes(F().model)?F().model:choice||all[0]||'',codex:status.codex,thread:t.thread||''})
}
export async function probe(){
 const state=F()
 if(!state.p||state.busy||state.external||ui().busy||!state.rev)return
 const r=await api('flow/probe?id='+encodeURIComponent(state.p.studio.id))
 if(state.rev===F().rev&&!F().busy&&r.stamp!==F().stamp)flow({external:true})
}
let saving=Promise.resolve()
export function sync(){
 const key=P().studio.id
 const f=saving.catch(()=>{}).then(async()=>{
  if(P()?.studio.id!==key)throw Error('当前工程已切换')
  check()
  const {p,rev}=F(),base=doc(),n=copy(p),id=p.studio.id
  n.studio.active=F().focus||n.studio.active
  n.updatedAt=Date.now()
  n.studio.camera=F().viewport?{...n.studio.camera,viewport:F().viewport}:n.studio.camera
  if(n.studio.sceneId!==base.bench.id)throw Error('笔记绑定的场景已变化')
  const scene=snapDoc()
  flow({busy:'正在回写织'})
  try{
   await nativeCards(n)
   const r=await api('flow/save',{id,rev,project:n,scene})
   if(P()?.studio.id!==key)return
   n.studio.snapshot=r.snapshot
   const newer=p!==P()||base!==doc()
   const next=newer?{...P(),studio:{...P().studio,snapshot:r.snapshot}}:n
   flow({p:next,path:r.path,stamp:r.stamp,rev:r.rev,dirty:newer,connected:r.connected,msg:'保存于 '+stamp()})
   return r
  }catch(e){if(e.conflict)flow({external:true});throw e}
  finally{flow({busy:''})}
 })
 saving=f;return f
}
export const saveNote=()=>run('向织保存画布、工程和回执',async()=>{await sync();note('已写入本机画布笔记')})
export async function refresh(reason='',capture=false){
 if(!flatP(P())){
  if(!stage?.loaded||stage.doc!==doc())await stage.sync(doc())
  if(!stage.loaded)throw Error('请等三维场景刷新完成')
 }
 const before=P(),n=copy(before),d=doc()
 await collect(n)
 if(P()!==before||doc()!==d)throw Error('工程或画布在预览时被更改，请再刷新一次')
 const s=n.studio
 if(capture){
  s.versions.unshift({at:Date.now(),title:reason||'当前构图',photo:s.shots.assembly,gray:s.shots.concept,ref:s.fingerprint})
  s.versions=s.versions.slice(0,14)
 }
 if(reason)append(n,reason+' · '+describe(n))
 flow({p:n,dirty:true})
}
async function install(info,scene=false,initial=false,overview=false){
 const n=fresh(info.project),s=n.studio
 if(scene){
  if(!info.scene)throw Error('找不到与笔记对应的场景版本。当前工作台已保留')
  const d=await restore(info.scene,upload,v=>set({busy:v}))
  if(s.sceneId!==d.bench.id||flatP(n)&&!d.flat)throw Error('场景与画布编号不一致，保留了当前工程')
  await switchMap(d)
 }
 if(s.sceneId!==doc().bench.id)throw Error('工作台当前为另一份工程')
 const flat=flatP(n)
 if(flat)await loadParts()
 const actualMap=!flat&&!scene&&ui().desk==='edit'&&ui().plan&&captureMap(doc())
 const changed=s.fingerprint!==geometryStamp(n)||actualMap&&actualMap!==s.mapStamp
 flow({p:n,path:info.path,rev:info.rev,stamp:info.stamp,dirty:!info.rev,external:false,proposal:null,job:null,provider:'local',attach:false,thread:'',focus:overview&&s.sourceSteps?by(n,'folios')?.id||s.active:s.active,panel:'',nodeId:'',search:s.query||'',viewport:overview&&s.sourceSteps?null:s.camera?.viewport||null,input:'',preview:'',page:0})
 set({desk:'flow',lastDesk:flat?'flat':'edit',plan:flat?false:ui().plan})
 channels().catch(err);listNotes().catch(err)
 if(initial||changed||!s.shots?.assembly){
  await refresh(initial?'新建生产画布':'接收工作台更新',true)
  await sync();await listNotes()
 }

 const job=latest(n)
 if(job?.state==='busy')track(job.id,s.id)
}
export function openFlow(id='',kind='',overview=false){
 return run('准备生产画布和现场预览',async()=>{
  if(ctx())throw Error('请先等待项目会话返回，或停止本轮')
  if(P()&&F().dirty&&!F().external&&P().studio.sceneId===doc().bench.id)await sync()
  const k=id||idOf(),info=await api('flow/open?id='+encodeURIComponent(k)+(id?'':'&note=1'))
  if(!info.project){
   if(id)throw Error('没有这份工程笔记')
   const p=newProject(doc(),ui().desk==='flat'?'flat':'3d',k)
   await install({...info,project:p},false,true)
  }else await install(info,!!id,false,overview)
  if(kind&&id&&P()?.studio.id===id){
   const hit=root(P()).cards.find(t=>codeOf(t)===kind)
   if(hit)look(hit.id)
  }
 })
}
export async function receive(){
 if(ctx())throw Error('请先结束对话')
 const id=P().studio.id
 const info=await api('flow/open?id='+encodeURIComponent(id)+'&note=1')
 if(!info.project)throw Error('笔记已移动，请另存分支')
 await install(info)
 receipt('接收织的卡片与连线 · '+root(P()).cards.length+' 张卡片')
 note('保持工作台场景，接收了织的卡片和连线')
}
export function forkNote(){
 return run('保留现有笔记，另写分支',async()=>{
  if(ctx())throw Error('请先结束对话')
  const n=copy(),old=n.studio.id,id=makeId()
  n.studio.id=id;n.id='studio_'+id;n.name=n.name+' · 分支'
  n.studio.parent=old
  for(let b of n.boards)if(b.id==='log_'+old)b.id='log_'+id
  changeBench({['workflow_'+(flatP(n)?'flat':'model')]:id})
  append(n,'从当前版本分出独立画布')
  flow({p:n,rev:null,stamp:null,external:false,dirty:true,thread:'',provider:'local',panel:'',proposal:null})
  await sync();await listNotes();note('已另存分支')
 })
}
export function leave(target='',k=''){
 return run('交回编辑器',async()=>{
  if(ctx())throw Error('请先停止或等待当前对话')
  check()
  const f=flatP(P())
  if(F().dirty||F().focus!==P().studio.active)await sync()
  flow({panel:''})
  if(f){
   const mode=({concept:'gray',line:'gray',plates:'paint',assembly:'paint',module:'gray',compare:'split'}as any)[k]
   if(mode)mark({mode})
   if(k==='line'||k==='light'){
    const o=art(),pass=await api(k==='light'?'flat/lighting':'flat/linepass',{art:o})
    if(o===art())mark({mode:k==='light'?'light':'classified',pass,passArt:o})
   }
   if(k==='faces')mark({mode:'faces',tool:'select'})
   if(k==='joint'){
    const l=art().layers.find(t=>t.id===ink().zone&&t.shapes.some(s=>s.joint))||art().layers.find(t=>t.shapes.some(s=>s.joint))
    if(l){
     const item=l.shapes.find(a=>a.id===ink().shape&&a.joint)||l.shapes.find(a=>a.id===art().ifx?.focus)||l.shapes.find(a=>a.id==='rarm')||l.shapes.find(a=>a.joint)
     chooseZone(l.id,item.id);mark({mode:'gray',tool:'hinge'})
    }
   }
   if(k==='module'){
    const l=art().layers.find(l=>l.shapes.some(v=>v.graph))
    if(l)chooseZone(l.id,l.shapes.find(v=>v.id===ink().shape&&v.graph)?.id||l.shapes.find(v=>v.graph).id)
    mark({tool:'mesh'})
   }
   showFlat()
  }else plan(target==='map'||!target&&ui().plan)
  await checkpoint()
 })
}

export async function findRefs(query){
 const n=P(),word=query.trim().slice(0,120),list=search(n,word)
 const keys=[...new Set([...list.map(a=>a.key),...n.studio.chosen])].slice(0,56)
 const refs=copy(n);refs.studio.refs=keys;refs.studio.query=word
 const shot=await gallery(refs)
 revise(p=>{
  p.studio.refs=keys;p.studio.query=word;p.studio.shots.refs=shot;p.studio.shots.lookup=shot
  append(p,'检索「'+(word||'全部')+'」 · '+list.length+' 件候选')
 },by(n,'refs')?.id)
 flow({search:word})
 return list
}
export function toggleRef(key){
 const s=P().studio,a=s.chosen
 if(!a.includes(key)&&a.length>=9){note('一次可勾选 9 个参考','error');return}
 revise(p=>{p.studio.chosen=a.includes(key)?a.filter(x=>x!==key):[...a,key]},by(P(),'refs')?.id)
}
export async function ingest(file){
 if(!file)return
 if(/\.(glb|obj|vrm)$/i.test(file.name)&&!flatP(P())){
  const item=await upload(file)
  revise(p=>{p.studio.refs=[item.key,...p.studio.refs.filter(a=>a!==item.key)];append(p,'已导入 · '+item.name)})
  return
 }
 const photo=await thumbFile(file),key='ref_'+uid()
 revise(p=>{p.studio.uploads[key]={photo,key,name:file.name};p.studio.refs=[key,...p.studio.refs];append(p,'收到参考图 · '+file.name)},by(P(),'refs')?.id)
 toggleRef(key)
}
export async function insertChosen(keys=P().studio.chosen){
 const a=keys.map(k=>piece(P(),k)).filter(Boolean),d=doc()
 if(!a.length)throw Error('先在参考节点勾选想用的构件')
 if(flatP(P())){
  const o=d.flat,l=zone('参考拼接 '+(o.layers.length+1),151,'stone')
  if(o.layers.length>=64)throw Error('请先整理分区')
  let units=[]
  for(let item of a){
   if(item.rings)units.push(item)
   else if(item.photo){
    const data=await(await fetch(item.photo)).blob()
    units.push(await traceFile(new File([data],item.name,{type:data.type})))
   }
  }
  const cols=Math.min(4,units.length),rows=Math.ceil(units.length/cols),w=o.w*.79/cols,h=o.h*.64/rows
  l.shapes=units.map((v,i)=>fromSource(v,o.w/2+((i%cols)-(cols-1)/2)*w,o.h/2+(Math.floor(i/cols)-(rows-1)/2)*h,Math.min(w*.91,h*.94*v.width/v.height),ink().level))
  if(doc()!==d||!l.shapes.length)throw Error('未得到可用的剪影')
  changeArt({layers:[...o.layers,l],proof:undefined});chooseZone(l.id,l.shapes[0].id);mark({mode:'gray'})
  return l.shapes.length
 }
 if(!d.layers.props.visible||d.layers.props.locked)throw Error('请显示并解锁物件层')
 const list=a.filter(v=>!v.photo&&lib.has(v.key))
 if(!list.length)throw Error('照片可作参考。三维搭建请再选模型或导入自制件')
 let x=-list.reduce((sum,it)=>sum+it.w+.26,0)/2
 const more=list.map(it=>{const v=createTile(d,it,{x:x+it.w/2,z:0});x+=it.w+.26;return v})
 update(prev=>({...prev,tiles:[...prev.tiles,...more]}));choose(more.map(t=>t.id))
 await stage.sync(doc());stage.view('focus')
 return more.length
}
export function modules(d=doc()){
 const rows=d.flat.layers.flatMap(l=>l.shapes.filter(a=>a.graph).map(item=>({item,l})))
 return rows.map((r,i)=>({...r,index:'G'+(i+1)}))
}
export function currentModule(d=doc()){
 const a=modules(d)
 return a.find(t=>t.item.id===ink().shape)||a.find(t=>t.item.graph.kind==='story')||a[0]
}
export function moduleEdit(entry,values,add=false){
 const l=art().layers.find(z=>z.id===entry?.l?.id),s=l?.shapes.find(a=>a.id===entry.item.id)
 if(!s?.graph||l.lock||l.hidden)throw Error('请先选中可见且未锁的构件')
 const v=add?spawnAt(l.shapes,s,s.graph.kind,true):{unit:s,shapes:editMesh(l.shapes,s,values)}
 if(v.shapes.length>3000)throw Error('本区形体过多，请分开操作')
 changeZone({shapes:v.shapes},l,true);chooseZone(l.id,v.unit.id);mark({mode:'gray',tool:'mesh'})
 return v
}
export function seedModule(kind='story'){
 const o=art(),l=zone('结构构件 '+(o.layers.length+1),148,'stone')
 let a=moduleBlock(kind,o.w*.5,o.h*.72,Math.min(o.h*.28,o.w*.35))
 l.shapes=[a];changeArt({layers:[...o.layers,l],proof:undefined});chooseZone(l.id,a.id);mark({mode:'gray',tool:'mesh'})
}
export function surfaceChange(patch){
 if(!flatP(P())){
  changeBench(patch);configure({mode:'paint'},true)
 }else changeArt(o=>({...o,...patch,proof:undefined,layers:o.layers.map(l=>l.print&&!l.lock?{...l,stale:true}:l)}))
}
export async function paintReport(all=false,rect=null){
 const r=await paint(all?null:[selectedZone().id],rect)
 return r.proof.length+' 区已重绘，变更 '+r.proof.reduce((z,d)=>z+d.changed,0)+' 像素，保留 '+r.kept.length+' 区'+(rect?'，框外变化 0':'')
}
const tracking=new Set()
async function track(id,project){
 if(tracking.has(id))return
 tracking.add(id)
 try{
  for(;;){
   await delay(1900)
   if(P()?.studio.id!==project||latest(P())?.id!==id)return
   const j=await api('job?id='+encodeURIComponent(id))
   if(P()?.studio.id!==project)return
   if(j.state==='busy'||ui().busy||F().busy)continue
   revise(p=>{p.studio.results.job=j;append(p,'渲染反馈 · '+j.message+' · '+j.name)})
   if(ui().desk==='flow'&&!F().external)await sync()
   return
  }
 }catch(e){err(e)}finally{tracking.delete(id)}
}
export async function deliver(kind='view'){
 let j
 if(flatP(P()))j=await deliverFlat()
 else{
  if(!['view','top','glb','cycles'].includes(kind))throw Error('未知输出格式')
  if(!stage.loaded||stage.doc!==doc())await stage.sync(doc())
  const payload=await stage.output({kind,clay:false,grid:kind==='top',alpha:false,width:1600,height:1000,ppg:64,samples:24})
  j=await api('render',payload)
  set({jobs:[j,...ui().jobs].slice(0,50),jobId:j.id,lastJob:j.state==='busy'||ui().lastJob?.state!=='busy'?j:ui().lastJob})
  if(j.state==='busy')watch(j.id)
 }
 revise(p=>{p.studio.results.job=j;p.studio.results.ref=geometryStamp(p)})
 if(j.state==='busy')track(j.id,P().studio.id)
 return (j.state==='busy'?'提交渲染':'输出完成')+' · '+j.name+' · '+(j.files||[]).length+' 份文件'
}
export const act=(label,fn=null,refreshAll=true,keep=false)=>run(label,async()=>{
 check()
 const item=active(),from=item?.id
 const msg=fn?await fn():label
 const what=typeof msg==='string'&&msg?msg:label
 if(from)revise((p,b)=>{
  let c=b.cards.find(v=>v.id===from)
  if(c?.flow){
   c.flow.recheck=false;c.flow.at=Date.now();c.flow.log=[{time:stamp(),text:what},...(c.flow.log||[])].slice(0,34)
  }
 },refreshAll?from:'')
 if(refreshAll)await refresh(what,keep)
 else receipt(what)
 await sync()
 note(what)
 return true
})
export function confirmStep(){
 const c=active()
 return act('确认「'+names[codeOf(c)]+'」',()=>{
  revise((n,b)=>{
   const id=c.id
   const copy=b.cards.find(q=>q.id===id)
   if(copy?.flow){
    copy.flow.approved=Date.now()
    if(['note','brief'].includes(codeOf(copy)))copy.flow.previous=[{at:Date.now(),text:content(copy)},...(copy.flow.previous||[])].slice(0,20)
   }
  })
  return '已确认 · '+names[codeOf(c)]
 },false)
}
export function saveStudy(){
 return act('保留当前构图',null,true,true)
}
export function decideRefs(){
 return act('把勾选件加入场景',async()=>{
  const n=await insertChosen()
  return '加入 '+n+' 件 · '+chosen(P()).map(a=>a.name).join('、').slice(0,120)
 },true,true)
}
