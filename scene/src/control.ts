import {create} from 'zustand'
import * as T from 'three'
import {salvage} from './still/salvage'
import {useEditor,makeId} from './base/store'
import {createTile,createMap,readPose,setPose,meshKey,locked,visible,snapshot,api,sample,newHistory,importAsset,restore,round,clamp,snapAt,decal} from './document'
import {GeometryBank,originalFit,splitOptions,v3} from './geometry'
import {recipes,enrich,mothers,keyURL,styles,objectFor} from './library'
import {importUVTT} from './base/lib/uvtt'
import {Stage} from './stage'
import {heightAt} from './quay'
import {RAD} from './kit'

function saved(k,def){
 try{return JSON.parse(localStorage.getItem(k))??def}catch{return def}
}
function keep(k,data){try{localStorage.setItem(k,JSON.stringify(data))}catch{}}
export const useSession=create(()=>({
 phase:'正在连接数字博物馆',ready:false,loading:true,errors:[],amount:0,triangles:0,total:0,feedback:'',version:0,
 desk:'edit',lastDesk:'edit',planShelf:'model',mode:'clay',plan:false,tool:'select',snap:'.25',angle:15,local:false,surface:false,grid:false,cast:true,ids:[],room:null,
 query:'',tab:'all',cat:'',favs:saved('bm-favs',[]),recent:saved('bm-recent',[]),shelfSize:52,
 dialog:'',busy:'',item:null,inspect:'object',notice:'',dirty:false,backup:'',autoAt:'',offline:false,
 versions:[],jobs:[],health:{},catalog:{issues:[]},cam:{type:'perspective'},jobId:'',before:null,docKey:0,
 lastJob:null,collapseR:false,collapseL:false,confirm:'',lastSaved:null,
 pageOptions:{kind:'cycles',width:1600,height:1000,samples:12,clay:false,alpha:false,grid:true,ppg:100,ratio:'view'},
}))
export const ui=useSession.getState,set=useSession.setState,es=useEditor.getState,doc=()=>es().doc
export const getTiles=()=>doc().tiles.filter(t=>t.m3)
export const selection=()=>ui().ids.map(id=>doc().tiles.find(t=>t.id===id)).filter(t=>t?.m3)
export const lib=new Map()
export let stage,bank,db,planRef
export const attachPlan=t=>{planRef=t}
let noteTimer,autosaveTimer,watchTimer,loadSerial=0,revision=0,savedGeneration=0
let ignore=false,initializing=false,dragged=''
export function note(s,level=''){
 clearTimeout(noteTimer);set({notice:String(s),feedback:level})
 if(s)noteTimer=setTimeout(()=>set({notice:''}),level==='error'?7500:3600)
}
export function dialog(k,data={}){set({dialog:k,...data})}
export function close(){set({dialog:'',confirm:'',item:null})}
export const warn=e=>note(e?.message||String(e),'error')
export async function guarded(label,fn){
 if(ui().busy)return
 set({busy:label})
 try{return await fn()}catch(e){warn(e);return false}finally{set({busy:''})}
}
export const update=fn=>es().updateDoc(fn)
export const changeBench=(values)=>update(d=>({...d,bench:{...d.bench,...values}}))
export const patch=(id,fn)=>update(d=>({...d,tiles:d.tiles.map(t=>t.id===id?fn(t,d):t)}))
export const entry=t=>lib.get(t?.m3?meshKey(t):t)
export const urlFile=(j,k,download=false)=>'/api/out?id='+encodeURIComponent(j.id)+'&kind='+k+(download?'&download=1':'')
export const ago=stamp=>new Date(stamp).toLocaleString('zh-CN',{hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})
export function configure(p,record=false){
 set(p)
 stage?.configure(p)
 if(record)changed()
}
function recoveryDb(){
 if(!('indexedDB'in window))return Promise.reject()
 return new Promise((ok,no)=>{
  const req=indexedDB.open('battlemap-studio-3d',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('draft')
  req.onblocked=req.onerror=no
  req.onsuccess=()=>{db=req.result;ok(db)}
 })
}
const objDoc=/[?&](draw|unit|demo)=/.test(location.search)
const demoBay=new URLSearchParams(location.search).get('scene')==='salvage'
const draftKey=objDoc?'single-piece':demoBay?'salvage':'main'
function draft(value=null){
 return new Promise((ok,no)=>{
  if(!db)return no()
  const tx=db.transaction('draft',value?'readwrite':'readonly'),store=tx.objectStore('draft')
  const req=value?store.put(value,draftKey):store.get(draftKey)
  tx.oncomplete=()=>ok(req.result);tx.onerror=tx.onabort=no
 })
}
export const snapDoc=()=>{
 const d=snapshot(doc(),stage?.capture()||doc().bench.camera,ui().mode,ui().grid,ui().cast)
 d.bench.tab=(ui().desk==='flow'?ui().lastDesk:ui().desk)==='flat'&&d.flat?'flat':ui().plan?'plan':'3d'
 return d
}
export async function checkpoint(){
 if(!stage||!ui().ready||ignore)return
 clearTimeout(autosaveTimer)
 const saved=revision
 try{
  await draft({doc:snapDoc(),ts:Date.now(),dirty:ui().dirty})
  if(revision===saved)set({backup:'已自动暂存',autoAt:ago(Date.now())})
 }catch{set({backup:'暂存不可用，请存版本'})}
}
function changed(){
 if(ignore||!stage||!ui().ready)return
 revision++
 set({dirty:true,backup:'有改动'})
 clearTimeout(autosaveTimer);autosaveTimer=setTimeout(()=>checkpoint(),680)
}
export function useShelf(q){
 set({takeKey:null,...q,shelfSize:52})
}
export async function refreshLibrary(refresh=true){
 const c=await api(refresh?'refresh':'catalog',refresh?{}:undefined)
 lib.clear()
 for(const v of [...c.items,...recipes])lib.set(v.key,enrich(v))
 if(!bank)bank=new GeometryBank(lib,c.revision)
 else if(refresh){bank.revision=c.revision;bank.release(new Set(getTiles().map(meshKey)))}
 set({version:ui().version+1,catalog:{root:c.root,issues:c.issues,revision:c.revision,cab:c.cab},total:c.items.length})
 if(refresh&&stage){await stage.sync(doc());note(c.issues.length?c.issues.join(' '):'素材索引已刷新 · '+c.items.length.toLocaleString('en-US')+' 条')}
}
async function fetchState(){
 const [health,versions,jobs]=await Promise.all([api('health'),api('versions'),api('jobs')])
 const running=jobs.find(j=>j.state==='busy')
 set({health,versions,jobs,lastJob:running||jobs[0]||null,jobId:running?.id||jobs[0]?.id||'',offline:false})
 if(running)watch(running.id)
}
export const openList=async()=>{dialog('open');try{await fetchState()}catch(e){warn(e)}}
export async function start(host){
 if(initializing||stage)return
 initializing=true
 try{
  await Promise.all([refreshLibrary(false),fetchState(),recoveryDb().catch(()=>null)])
  const status=x=>{
   if(x.ready!=null){x={...x,loadedCount:x.ready};delete x.ready}
   set(x)
  }
  const events={
   status,note,pick,move,
   axes:axes=>{axes.forEach(([x,y,z],i)=>{
    const node=document.getElementById('axis'+i)
    if(!node)return
    const len=Math.max(0,Math.hypot(x,y)*27)
    node.style.setProperty('--x',(x*27).toFixed(2)+'px');node.style.setProperty('--y',(-y*27).toFixed(2)+'px')
    node.style.setProperty('--deg',Math.atan2(-y,x)+'rad');node.style.setProperty('--length',len+'px')
    node.style.zIndex=String(Math.round(4+z*3))
   })},
   cursor:q=>{const node=document.getElementById('cursor');if(node)node.textContent=['X','Y','Z'].map((k,i)=>k+' '+Number([q.x,q.y,q.z][i]||0).toFixed(2)).join('    ')},
   camera:c=>{set({cam:c});changed()}
  }
  stage=new Stage(host,bank,events)
  useEditor.subscribe((next,prev)=>{
   if(ignore)return
   if(next.doc!==prev.doc){
    const setIds=new Set(next.doc.tiles.map(t=>t.id))
    let ids=ui().ids.filter(id=>setIds.has(id))
    if(next.selectedId===null&&prev.selectedId)ids=[]
    configure({ids})
    if(next.doc.flat===prev.doc.flat||next.doc.tiles!==prev.doc.tiles||next.doc.bench!==prev.doc.bench)stage.sync(next.doc).catch(warn)
    if(ui().desk==='flat'&&!next.doc.flat)set({desk:'edit',lastDesk:'edit'})
    changed()
   }
   if(next.selectedId!==prev.selectedId){
    const t=next.doc.tiles.find(s=>s.id===next.selectedId)
    if(t?.m3&&!ui().ids.includes(t.id))configure({ids:[t.id],inspect:'object'})
    if(!t?.m3&&ui().ids.length)configure({ids:[]})
    if(t&&!t.m3&&ui().plan)set({inspect:'object'})
   }
  })
  const last=await draft().catch(()=>null)
  if(last?.doc){
   try{
    const d=await restore(last.doc,upload,phase=>set({phase}))
    await switchMap(d,false,last.dirty)
    note('已恢复 '+ago(last.ts)+' 的本机暂存')
   }catch(e){
    set({before:last})
    await switchMap(sample('port',lib),false)
    note('上次暂存无法恢复，暂存副本可在「打开」取回。'+e.message,'error')
   }
  }else if(demoBay)await switchMap(salvage(lib),false)
  else await switchMap(sample('port',lib),false)
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&ui().dirty)checkpoint()})
  window.addEventListener('pagehide',()=>{if(ui().dirty)checkpoint()})
  window.addEventListener('keydown',shortcuts,true)
  set({phase:'',ready:true})
 }catch(e){
  console.error(e)
  set({phase:'启动失败 · '+e.message,offline:true})
 }finally{initializing=false}
}
export async function save(show=true){
 const version=revision
 const savedCopy=snapDoc()
 const v=await api('save',savedCopy)
 ;(window as any).creationBridge?.mark('saved','工坊已存版本 '+v.id,savedCopy)
 set({versions:[v,...ui().versions.filter(x=>x.id!==v.id)],lastSaved:v})
 if(version===revision){set({dirty:false});savedGeneration=version}
 await checkpoint()
 if(show)note('已存为新版本 · '+v.id)
 return v
}
export function downloadBlob(b,name){
 const a=document.createElement('a'),url=URL.createObjectURL(b)
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),9000)
}
export function backup(doc0=snapDoc()){downloadBlob(new Blob([JSON.stringify(doc0)],{type:'application/json'}),doc0.name+'.battlemap.json');(window as any).creationBridge?.mark('exported','已发起工程下载。工坊版本需另存。',doc0)}
export async function switchMap(d,protect=true,resume=false){
 const serial=++loadSerial
 if(protect&&ui().dirty)await save(false)
 if(serial!==loadSerial)return
 clearTimeout(autosaveTimer);stage.abort()
 const prev=ui().ready?snapDoc():null
 ignore=true
 try{
  newHistory(d)
  const desk=d.flat&&d.bench.tab==='flat'?'flat':'edit'
  set({desk,lastDesk:desk,docKey:ui().docKey+1,loading:true,ids:[],plan:d.bench.tab==='plan',inspect:'object',mode:d.bench.mode==='paint'?'paint':'clay',tool:'select',cast:d.bench.cast!==false,grid:d.bench.grid!==false,dirty:!!resume,lastSaved:null,backup:resume?'已恢复暂存':'',autoAt:'',errors:[]})
  stage.configure(filterOptions(ui()))
  await stage.sync(d,true);set({cam:stage.capture()})
  stage.resize()
  ;(await import('./flat')).resetInk(d.flat)
  revision++
  close()
 }catch(e){
  if(prev){
   newHistory(prev)
   set({ids:[],mode:prev.bench.mode,grid:prev.bench.grid,cast:prev.bench.cast})
   stage.configure(filterOptions(ui()));await stage.sync(prev,true)
  }
  throw e
 }finally{ignore=false}
 if(protect)await checkpoint()
}
function filterOptions(o){return Object.fromEntries('mode tool ids snap grid cast angle local surface'.split(' ').map(k=>[k,o[k]]))}
export function loadProject(which,arg=null){
 return guarded('正在打开场景',async()=>{
  let d
  if(which==='new')d=createMap(arg.name,arg.w,arg.h,arg.stage,arg.unit)
  else if(['port','single','quay','empty'].includes(which)){

   d=sample(which,lib)
  }else{
   let raw
   if(which==='version')raw=await api('open?id='+encodeURIComponent(arg.id))
   else if(which==='output')raw=await (await fetch(urlFile(arg,'source'))).json()
   else if(which==='legacy')d=sample('port',lib)
   else if(which==='file'){
    if(/\.ora$/i.test(arg.name))raw=await api('flat/recover',arg)
    else if(arg.size>48*1024*1024)throw Error('工程超过 48 MB，请压缩合成底图')
    else raw=/\.(uvtt|dd2vtt)$/i.test(arg.name)?await importUVTT(await arg.text()):JSON.parse((await arg.text()).replace(/^\uFEFF/,''))
   }
   d=await restore(raw,upload,v=>set({busy:v}))
  }
  await switchMap(d)
  if(which==='legacy'||which==='file'&&/\.(uvtt|dd2vtt)$/i.test(arg?.name)||!d.flat&&d.tiles.some(t=>!t.m3)&&!d.tiles.some(t=>t.m3))plan(true)
  note('已打开 · '+d.name)
 })
}
export function plan(flag){
 stage.abort()
 set({desk:'edit',lastDesk:'edit',plan:flag})
 if(flag){useEditor.setState({tool:'select'});es().requestFit()}
 else{
  if(selection().length===0&&es().selectedId&&!doc().tiles.find(t=>t.id===es().selectedId&&t.m3))es().setSelected(null)
  requestAnimationFrame(()=>{stage.resize();stage.redraw(true);stage.compass()})
 }
}
export function pick(id,multi=false,independent=false){
 const chosen=ui().ids
 const t=doc().tiles.find(x=>x.id===id)
 const ids=independent||!t?.m3?.group?[id]:getTiles().filter(x=>x.m3.group===t.m3.group).map(x=>x.id)
 let next=[]
 if(t?.m3){
  if(multi)next=chosen.includes(id)?chosen.filter(x=>!ids.includes(x)):[...new Set([...chosen,...ids])]
  else if(chosen.includes(id)&&!independent&&chosen.length>1)next=chosen
  else next=ids
 }
 configure({ids:next,...(next.length?{inspect:'object'}:{})})
 es().setSelected(next.at(-1)||t?.id||null)
 return next
}
export function choose(ids){
 configure({ids,inspect:'object'})
 es().setSelected(ids.at(-1)||null)
}
export function move(changes){
 if(!Object.keys(changes).length)return
 update(d=>({...d,tiles:d.tiles.map(t=>changes[t.id]&&!locked(d,t)?setPose(d,t,changes[t.id]):t)}))
}
export function transform(patch){
 const list=selection().filter(t=>!locked(doc(),t))
 if(!list.length){note('物件已锁定');return}
 const d=doc(),edits={},q=list.map(t=>readPose(d,t)),lead=q.at(-1)
 const center=q.reduce((v,p)=>v.add(v3(p.x,p.y,p.z)),v3()).divideScalar(q.length)
 const rot=patch.yaw!=null||patch.tilt!=null||patch.roll!=null
 const delta=new T.Quaternion().setFromEuler(new T.Euler(((patch.tilt??lead.tilt)-lead.tilt)*RAD,-((patch.yaw??lead.yaw)-lead.yaw)*RAD,((patch.roll??lead.roll)-lead.roll)*RAD,'YXZ'))
 for(let i=0;i<list.length;i++){
  const p=q[i],ratio=patch.w?patch.w/lead.w:1
  const pos=v3(p.x,p.y,p.z).sub(center).multiplyScalar(ratio).applyQuaternion(delta).add(center)
  const next={...p,w:clamp(p.w*ratio,.001,600)}
  for(const a of ['x','y','z'])next[a]=pos[a]+((patch[a]??lead[a])-lead[a])
  if(rot){
   if(list.length===1)Object.assign(next,patch)
   else{
    const ori=new T.Quaternion().setFromEuler(new T.Euler(p.tilt*RAD,-p.yaw*RAD,p.roll*RAD,'YXZ'))
    const rr=new T.Euler().setFromQuaternion(ori.premultiply(delta),'YXZ')
    Object.assign(next,{tilt:rr.x/RAD,yaw:-rr.y/RAD,roll:rr.z/RAD})
   }
  }
  for(let a of ['sx','sy','sz'])if(patch[a]!=null)next[a]=clamp(p[a]*patch[a]/lead[a],.005,120)
  edits[list[i].id]=next
 }
 move(edits)
}

export function metadata(values,ids=ui().ids){
 const allow='lock'in values||'hidden'in values
 update(d=>({...d,tiles:d.tiles.map(t=>ids.includes(t.id)&&t.m3&&(allow||!locked(d,t))?{...t,m3:{...t.m3,...values}}:t)}))
}
export function remove(){
 const d=doc(),ids=selection().filter(t=>!locked(d,t)).map(t=>t.id)
 if(!ids.length)return note('没有可删除的未锁定件')
 const restores=new Map()
 for(const t of d.tiles)if(ids.includes(t.id)&&t.m3.joint&&!ids.includes(t.m3.joint.to)){
  const j=t.m3.joint
  if(locked(d,d.tiles.find(s=>s.id===j.to)||{}))return note('母件已锁定，先解除锁定再处理拆件')
  restores.set(j.to,[...(restores.get(j.to)||[]),...j.names])
 }
 const tiles=d.tiles.filter(t=>!ids.includes(t.id)).map(t=>{
  if(!t.m3)return t
  if(restores.has(t.id))return {...t,m3:{...t.m3,omit:(t.m3.omit||[]).filter(n=>!restores.get(t.id).includes(n))}}
  if(ids.includes(t.m3.joint?.to))return {...t,m3:{...t.m3,joint:undefined}}
  return t
 })
 update(()=>({...d,tiles}));pick(null)
 if(restores.size)note('已删除独立件并恢复母件。要保留缺口，请隐藏独立件。')
}
export function duplicate(){
 const d=doc(),active=selection(),n={},families={}
 if(!active.length)return
 const groupMap={},ids=[]
 for(const t of active)n[t.id]=makeId('part')
 const copies=active.map(t=>{
  const a=readPose(d,t),{m3:m}=t
  const group=m.group?(groupMap[m.group]??=makeId('grp')):null
  const joint=m.joint&&n[m.joint.to]?{...m.joint,to:n[m.joint.to]}:null
  const k=setPose(d,{...t,id:n[t.id],m3:{...m,group,joint,raised:undefined,hidden:false,lock:false},name:t.name.replace(/ · 副本$/,'')+' · 副本'},{x:a.x+.52,z:a.z+.52})
  ids.push(k.id);return k
 })
 update(d=>({...d,tiles:d.tiles.concat(copies)}));choose(ids)
}
export function join(){
 const sel=selection()
 if(sel.length<2)return note('按住 Shift 再选一件可以编组')
 if(sel.some(x=>locked(doc(),x)))return note('编组前请先解锁选中的物件')
 const g=sel[0].m3.group
 metadata({group:g&&sel.every(t=>t.m3.group===g)?null:makeId('grp')})
}
export function ground(mode='floor'){
 const d=doc(),edits={},list=selection()
 if(!list.length)return
 const support=list[0]
 for(const t of list){
  const p=readPose(d,t),b=stage.box(t.id)
  if(!b||b.isEmpty())continue
  const baseY=heightAt(d,p.x*d.grid.size+d.width/2,p.z*d.grid.size+d.height/2)
  if(mode==='stack'){
   if(t===support)continue
   const a=stage.box(support.id)
   if(!a||a.isEmpty())continue
   const ctr=a.getCenter(v3()),c=b.getCenter(v3())
   edits[t.id]={x:p.x+ctr.x-c.x,z:p.z+ctr.z-c.z,y:p.y+a.max.y-b.min.y}
  }else if(mode==='center'){
   const [x,z]=snapAt(d,p.x,p.z,'cell');edits[t.id]={x,z}
  }else edits[t.id]={y:p.y+baseY-b.min.y}
 }
 move(edits)
}
function remember(k){
 const recent=[k,...ui().recent.filter(s=>s!==k)].slice(0,36)
 set({recent});keep('bm-recent',recent)
}
export function star(k){
 const old=ui().favs,favs=old.includes(k)?old.filter(x=>x!==k):[k,...old]
 useShelf({favs});keep('bm-favs',favs)
}
export const beginDrag=k=>{dragged=k;if(k)bank.get(k).catch(()=>{})}
export const dragKey=()=>dragged
export function origin(){
 const c=stage.capture().target,x=c[0],z=c[2]
 const [a,b]=snapAt(doc(),x,z,ui().snap)
 return {x:a,z:b}
}
export function dropAt(e){
 if(!ui().plan)return stage.landing(e)
 const rect=planRef.container().getBoundingClientRect(),state=es(),d=doc()
 const [x,z]=snapAt(d,((e.clientX-rect.left-state.pan.x)/state.zoom-d.width/2)/d.grid.size,((e.clientY-rect.top-state.pan.y)/state.zoom-d.height/2)/d.grid.size,e.ctrlKey?'0':ui().snap)
 return {x,z}
}
export async function place(item,at=origin(),type='free'){
 const d=doc()
 if(!item)throw Error('找不到此藏品')
 if(!at)throw Error('当前视线与地面平行，请切到透视或顶视')
 if(!d.layers.props.visible||d.layers.props.locked)throw Error('请先在图层面板显示并解锁物件层')
 const reference=selection().at(-1)
 if(type==='dock'&&reference){
  const child=splitOptions(reference,lib).find(x=>x.key===item.key)
  if(child)return separate(reference,child)
 }
 const m=await bank.get(item.key)
 if(doc()!==d)throw Error('场景已更改，请重新放置')
 const over=t=>d.tiles.some(o=>o.m3&&Math.abs(o.x-t.x)<.0001&&Math.abs(o.y-t.y)<.0001&&o.m3.asset===t.m3.asset&&Math.abs(o.m3.y-t.m3.y)<.001)
 let t=createTile(d,item,type==='assist'?{x:at.x,z:at.z,y:at.y,w:at.w,yaw:at.yaw}:{x:at.x,z:at.z,y:at.y})
 if(type==='click'&&reference&&stage.box(reference.id)&&!stage.box(reference.id).isEmpty()){
  const pos=readPose(d,reference),span=stage.box(reference.id).getSize(v3()).x/2+item.w*.5+.15
  if(Math.abs(pos.x)+span<=d.width/d.grid.size*.5)t=createTile(d,item,{x:pos.x+span,z:pos.z})
  else t=createTile(d,item,{x:pos.x-span,z:pos.z})
 }
 if(type==='click')for(let i=0;i<12&&over(t);i++)t=setPose(d,t,{x:readPose(d,t).x+.45,z:readPose(d,t).z+.32})
 update(o=>({...o,tiles:[...o.tiles,t]}));choose([t.id]);remember(item.key)
 configure({tool:'select'})
 return t
}
export function add(item,where=origin(),kind='click'){return guarded('正在载入 '+item.name,async()=>{const t=await place(item,where,kind);close();return t})}
export async function upload(f){
 return importAsset(f,()=>refreshLibrary(false))
}
export function processFile(f,at=null){
 if(!f)return
 if(/\.(json|uvtt|dd2vtt|ora)$/i.test(f.name))return loadProject('file',f)
 if(/\.(jpe?g|webp|png)$/i.test(f.name)){
  return guarded('正在加载底图',async()=>{
   if(f.size>27*1024*1024)throw Error('建议底图小于 27 MB')
   const data=await new Promise<string>((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result));r.onerror=rej;r.readAsDataURL(f)})
   const im=new Image();im.src=data;await im.decode()
   if(!/^data:image\/(png|webp|jpeg);base64,/i.test(data))throw Error('仅支持 PNG、JPG 与 WebP')
   update(d=>({...d,background:data,backgroundOpacity:1}));plan(true);close()
  })
 }
 return guarded('正在导入本机几何',async()=>{
  const item=await upload(f)
  await place(lib.get(item.key),at||origin(),at?'free':'click')
  useShelf({tab:'own',query:'',cat:''});close()
 })
}
export async function separate(parent,item){
 if(!parent||!item||locked(doc(),parent))throw Error('先选中并解锁母件')
 const d=doc(),[base,part]=await Promise.all([bank.get(meshKey(parent)),bank.get(item.key)])
 if(doc()!==d)throw Error('场景已更改，请重新拆件')
 const omitted=new Set(parent.m3.omit||[])
 const ids=new Set(base.parts.map(p=>p.name))
 if(!item.children?.length||item.children.some(n=>omitted.has(n)||!ids.has(n))||base.parts.length-omitted.size<=item.children.length)throw Error('此部件已拆下或当前母件不完整')
 const pose=originalFit(d,parent,base,part)
 let t=createTile(d,item,{...pose,role:parent.m3.role||'auto',joint:{to:parent.id,names:item.children}})
 update(o=>({...o,tiles:[...o.tiles.map(x=>x===parent?{...x,m3:{...x.m3,omit:[...omitted,...item.children]}}:x),t]}))
 choose([t.id]);remember(item.key);close()
 note('原位拆出 · '+t.name+'。现在可独立移动、隐藏或改材质。')
 return t
}
export const split=item=>guarded('正在对齐原装坐标',()=>separate(selection().at(-1),item))
export function resetPart(t,combine=false){
 return guarded('正在恢复原位',async()=>{
  const j=t.m3.joint,parent=doc().tiles.find(x=>x.id===j?.to)
  if(!parent)throw Error('未找到原母件')
  if(locked(doc(),t)||locked(doc(),parent))throw Error('母件或分件已锁定')
  if(combine){
   if(t.m3.omit?.length)throw Error('请先把下一级独立件合回')
   update(d=>({...d,tiles:d.tiles.filter(x=>x.id!==t.id).map(x=>x===parent?{...x,m3:{...x.m3,omit:x.m3.omit.filter(k=>!j.names.includes(k))}}:x)}))
   choose([parent.id]);note('已合回母件，采用母件目前的材质')
  }else{
   const [p,c]=await Promise.all([bank.get(meshKey(parent)),bank.get(meshKey(t))])
   move({[t.id]:originalFit(doc(),parent,p,c)})
   note('分件已对齐当前母件')
  }
 })
}
export function acceptItem(t,link){
 const next=lib.get(link?.key)
 if(!next?.product||t.id!==link.actor||t.m3.asset!==link.origin||doc().bench.id!==link.sid)return
 return guarded('正在换入新姿态',async()=>{
  await replaceReady(next,t.id,link)
  set({incoming:null})
 })
}
export function replaceWith(item,targetId=es().selectedId){
 return guarded('正在替换为 '+item.name,()=>replaceReady(item,targetId))
}
export async function replaceReady(item,targetId=es().selectedId,link=null){
  const d=doc(),t=d.tiles.find(v=>v.id===targetId)
  if(!t||locked(d,t)||t.layer!=='props')throw Error('先选中一个未锁定的物件')
  if(t.m3?.omit?.length||t.m3?.joint)throw Error('请把拆件合回，再替换母件')
  const model=await bank.get(item.key),source=link?await bank.get(t.m3.asset):null
  if(doc()!==d)throw Error('当前工程已改变')
  const a=readPose(d,t)
  if(link){
   if(link.origin!==t.m3.asset)throw Error('原件已换，请重新选择要修改的实物')
   // The display pivot is the centre of each version's bottom face. A changed
   // envelope must not rescale or displace the stationary carrier.
   const k=a.w/source.width
   const shift=model.anchor.clone().sub(source.anchor)
    .multiply(v3(a.sx,a.sy,a.sz)).multiplyScalar(k)
    .applyEuler(new T.Euler(a.tilt*RAD,-a.yaw*RAD,a.roll*RAD,'YXZ'))
   a.x+=shift.x;a.y+=shift.y;a.z+=shift.z;a.w=k*model.width
  }
  const m=t.m3?{...t.m3,asset:item.key,linkedSource:link?.ref,raised:undefined,section:item.solid,bands:'none'}:{asset:item.key,y:a.y,w:a.w,legacy:{name:t.name,rotation:t.rotation||0}}
  let next={...t,m3:m,name:item.name,...(m.legacy?{}:{assetId:item.key,url:decal(item)})}
  next=setPose(d,next,a)
  patch(t.id,()=>next);choose([t.id]);remember(item.key);close()
  if(!t.m3){plan(false);requestAnimationFrame(()=>stage.view('focus'))}
  note(link?'已原位更新。沿用原装配坐标和比例，可撤销。':'位置和摆放尺寸已保留')
}
export function releaseLegacy(t){
 if(!t?.m3?.legacy||locked(doc(),t))return
 patch(t.id,s=>{const {m3,...tile}=s;return {...tile,name:m3.legacy.name,rotation:m3.legacy.rotation}})
 pick(null);plan(true)
}
export function shot(){
 const shots=doc().bench.shots
 if(shots.length>=15)return note('已保存 15 个机位，请移除一个后再试')
 changeBench({shots:shots.concat({...stage.capture(),id:makeId('shot'),name:'机位 '+String(shots.length+1).padStart(2,'0')})})
 note('当前机位已记入工程')
}
export function view(which){
 if(ui().plan)plan(false)
 requestAnimationFrame(()=>{stage.resize();if(which==='swap')stage.projectionSwap();else if(typeof which==='string')stage.view(which);else stage.apply(which)})
}
export function viewMode(mode){
 if(ui().plan)plan(false)
 configure({mode},true)
}
export function tool(v){if(ui().plan)plan(false);configure({tool:v})}

export function watch(id){
 clearTimeout(watchTimer)
 watchTimer=setTimeout(async()=>{
  try{
   const j=await api('job?id='+encodeURIComponent(id))
   const jobs=ui().jobs.map(v=>v.id===id?j:v)
   set({jobs,lastJob:j,offline:false})
   if(j.state==='busy')watch(id)
   else note(j.message+(j.state==='done'?' · '+j.name:''),j.state==='error'?'error':'')
  }catch(e){set({offline:true});watchTimer=setTimeout(()=>watch(id),4300)}
 },1500)
}
export function cancel(j){return guarded('正在停止本次出图',async()=>{await api('cancel?id='+encodeURIComponent(j.id),{});note('已请求停止，原工程和已生成的文件会保留')})}
export function results(id=ui().lastJob?.id){
 dialog('results',{jobId:id})
 fetchState().then(()=>{if(id)set({jobId:id})}).catch(warn)
}
export function outputDialog(kind='cycles'){
 if(ui().plan)plan(false)
 const options=ui().pageOptions
 dialog('export',{pageOptions:{...options,kind,clay:kind==='view'||kind==='glb'?ui().mode==='clay':false}})
}
export const dimensions=o=>{
 const d=doc(),ratio=o.ratio==='view'?stage.w/stage.h:Number(o.ratio)
 const width=o.kind==='top'?Math.round(d.width/d.grid.size*o.ppg):o.width
 const height=o.kind==='top'?Math.round(d.height/d.grid.size*o.ppg):Math.round(width/ratio)
 return {width,height}
}
export function publish(){
 return guarded('打包可见几何和机位',async()=>{
  const opts=ui().pageOptions,dims=dimensions(opts)
  const body=await stage.output({...opts,...dims})
  set({busy:'正在写入本机输出目录'})
  const j=await api('render',body)
  const jobs=[j,...ui().jobs].slice(0,50)
  set({jobs,jobId:j.id,lastJob:j.state==='busy'||ui().lastJob?.state!=='busy'?j:ui().lastJob})
  if(j.state==='busy')watch(j.id)
  dialog('results')
 })
}
export const UNDO=()=>{stage?.abort();es().undo();choose([])}
export const REDO=()=>{stage?.abort();es().redo();choose([])}
export const openInput=(id='inputFiles')=>document.getElementById(id)?.click()
function shortcuts(e){
 if(document.querySelector('.jgShade'))return
 if(!ui().ready||ui().busy)return
 const cmd=e.ctrlKey||e.metaKey,k=e.key.toLowerCase()
 const call=fn=>{e.preventDefault();e.stopImmediatePropagation();fn()}
 if(ui().dialog){if(k==='escape')call(close);return}
 if(ui().desk==='flow')return
 if(e.target.closest?.('input,select,textarea,[contenteditable]')){
  if(k==='escape')e.target.blur()
  if(cmd&&k==='s')call(()=>{e.target.blur();guarded('正在存版本',()=>save())})
  return
 }
 if(cmd){
  if(k==='s')return call(()=>guarded('正在存版本',()=>save()))
  if(k==='o')return call(openList)
  if(k==='z')return call(e.shiftKey?REDO:UNDO)
  if(k==='y')return call(REDO)
  if(ui().desk==='flat')return
  if(k==='d'&&ui().ids.length)return call(duplicate)
  if(k==='g')return call(join)
  if(k==='f')return call(()=>{set({collapseL:false});setTimeout(()=>document.getElementById('search')?.focus(),0)})
  return
 }
 if(ui().desk==='flat')return
 if((k==='delete'||k==='backspace')&&ui().ids.length)return call(remove)
 if(k==='escape'&&stage.drag)return call(()=>stage.abort())
 if(ui().plan)return
 if(k==='escape')return call(()=>{pick(null);tool('select')})
 if(k==='f')return call(()=>view('focus'))
 if(k==='home')return call(()=>view('frame'))
 if(k==='1')return call(()=>view('north'))
 if(k==='3')return call(()=>view('side'))
 if(k==='7')return call(()=>view('top'))
 if(k==='5')return call(()=>view('swap'))
 const active={q:'select',v:'select',w:'translate',e:'rotate',r:'scale',h:'orbit'}[k]
 if(active)return call(()=>tool(active))
 if(k==='g')return call(()=>configure({grid:!ui().grid},true))
 if(k==='m')return call(()=>viewMode(ui().mode==='paint'?'clay':'paint'))
 if(k==='/'||k==='?')return call(()=>dialog('keys'))
 if(!ui().ids.length)return
 const t=selection().at(-1)
 if(!t)return
 const p=readPose(doc(),t),inc=e.shiftKey?1:e.altKey?.025:Number(ui().snap)||.1
 const a={arrowup:{z:p.z-inc},arrowdown:{z:p.z+inc},arrowleft:{x:p.x-inc},arrowright:{x:p.x+inc},pageup:{y:p.y+inc},pagedown:{y:p.y-inc},'[':{yaw:p.yaw-(ui().angle||5)},']':{yaw:p.yaw+(ui().angle||5)}}[k]
 if(a)call(()=>transform(a))
}
