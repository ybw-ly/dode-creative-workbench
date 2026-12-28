import {api,createTile,locked,meshKey,setPose,readPose,freshId,round} from './document'
import {uid,palettes} from './block'
import {solve,descendants} from './joints'
import {spawnAt,editMesh} from './structure'
import {ink,selectedZone,chooseZone,mark} from './flat'
import {doc,ui,stage,choose,configure,update,lib,bank,selection,note,guarded,warn} from './control'
import {originalFit,splitOptions} from './geometry'
import {roleLabels,styles} from './library'
import {codeOf,names,content,root,by,textFor,upstream,signature} from './flow-schema'
import {describe,flatP,piece,chosen,search,geometryStamp,paints,getShot} from './proofs'
import {smallURL,readPhoto,picOf,makeSheet,mosaic} from './studies'
import {flow,F,P,active,err,run,revise,append,receipt,sync,refresh,findRefs,modules,currentModule,deliver,paintReport,channels} from './flow'

const vec=(s,n)=>{const a=s.trim().split(/\s+/).map(Number);if(a.length!==n||!s.trim()||a.some(z=>!Number.isFinite(z)||Math.abs(z)>4000))throw Error('无效数值，需 '+n+' 个数字');return a}
function number(x,min,max,whole=false){
 const [v]=vec(x,1)
 if(v<min||v>max||(whole&&!Number.isInteger(v)))throw Error('超出允许范围 '+min+' 至 '+max)
 return v
}
function ensure(test,msg='这项操作在当前画布不可用'){if(!test)throw Error(msg)}
function findParts(p,t){
 const f=flatP(p),s=p.studio
 if(f)return []
 const a=selection().at(-1)
 return a?splitOptions(a,lib).slice(0,6):[]
}
const poseText=x=>[x.x,x.y,x.z].map(q=>round(q,2)).join(' ')
const canon=t=>t.toUpperCase().trim()
const currentBase=(p,id)=>signature([geometryStamp(p),textFor(p,id),upstream(p,id).map(v=>v.id),p.studio.chosen,flatP(p)?[ink().shape,ink().zone]:ui().ids])
export function dataFor(text){
 const p=P(),c=active(p),d=doc(),f=flatP(p),s=p.studio,prev=upstream(p,c.id)
 const brief=textFor(p,c.id),here=prev.some(c=>codeOf(c)==='refs')
 const refs=here?chosen(p):[],raw=here?chosen(p,true):[]
 const filtered=text.replace(/[，。！？\s]/g,' ').split(' ').filter(v=>v.length>1&&v.length<16&&/[\u4e00-\u9fa5a-z]/i.test(v))
 let auto=f?[]:filtered.flatMap(token=>search(p,token).slice(0,3)).slice(0,6)
 const opts=[...new Set([...refs,...findParts(p,c),...auto,...(f?[]:raw)].filter(a=>!a.photo))].slice(0,16)
 const targets=new Map()
 let objects=[],index=0
 if(f){
  const g=modules(d),z=d.flat.layers
  for(const [i,l]of z.entries()){
   const key='Z'+(i+1);targets.set(key,{zone:l.id})
   if(l.id===selectedZone()?.id)targets.set('SELECTED',{zone:l.id})
   objects.push([key,l.name,l.lock?'锁定':'',l.hidden?'隐藏':'',l.print?'已渲染':'灰形','灰'+l.gray].filter(Boolean).join(' '))
  }
  let j=0
  for(let layer of z)for(let shape of layer.shapes){
   if(!shape.joint)continue
   const key='J'+(++j),a={zone:layer.id,shape:shape.id},sel=ink().shape===shape.id
   targets.set(key,a)
   if(sel)targets.set('SELECTED',a)
   const label=key+' '+shape.name+' 相对角'+shape.joint.turn+(sel?' 选中':'')+(layer.lock?' 锁定':'')
   if(sel)objects.unshift(label);else objects.push(label)
  }
  for(let {item,l,index:k}of g){
   const a=item.graph,selected=ink().shape===item.id
   targets.set(k,{zone:l.id,shape:item.id})
   if(selected)targets.set('SELECTED',{zone:l.id,shape:item.id})
   objects.unshift([k,item.name,'墙角'+a.seam,['story','cargo'].includes(a.kind)?'窗数'+a.count:'固定窗','同族'+g.filter(s=>s.l===l&&s.item.graph.family===a.family).map(s=>s.index).join('、'),l.lock?'锁定':'',selected?'选中':''].filter(Boolean).join(' '))
  }
 }else{
  let items=d.tiles.filter(t=>t.m3).sort((a,b)=>+ui().ids.includes(b.id)-+ui().ids.includes(a.id))
  for(let t of items.slice(0,42)){
   const k='S'+(++index),a=readPose(d,t),v=ui().ids.includes(t.id)
   targets.set(k,{tile:t.id})
   if(v&&!targets.has('SELECTED'))targets.set('SELECTED',{tile:t.id})
   objects.push([k,t.name.slice(0,25),v?'选中':'',poseText(a),'宽'+round(a.w,2),'转'+a.yaw,locked(d,t)?'已锁':'',t.m3.hidden?'隐藏':''].filter(Boolean).join(' '))
  }
 }
 let matches=opts.map((v,i)=>{
  targets.set('A'+(i+1),{key:v.key})
  return ['A'+(i+1),v.name,refs.includes(v)?'参考已选':'',v.w?'宽'+v.w:''].filter(Boolean).join(' ')
 })
 const context={node:c.id,intent:brief,pieces:objects.join('\n').slice(0,2590),matches:matches.join('\n'),feedback:s.receipts.slice(-3).map(r=>r.text).join('；').slice(-520),
  summary:[f?'二维灰形 画面 '+d.flat.w+'×'+d.flat.h+' 主光'+d.flat.angle+'°':'三维工作台 格数 '+round(d.width/d.grid.size,1)+'×'+round(d.height/d.grid.size,1)+' 坐标原点为中心',d.name,names[codeOf(c)],describe(p),paints(p),'参考 '+refs.map(a=>a.name).join('、'),'缺件 '+s.missing.join('、')].join(' · ')}
 const base=currentBase(p,c.id)
 return {context,targets,base,photo:getShot(p,c)||s.shots?.concept,photos:[...prev.filter(x=>codeOf(x)==='image').map(x=>({url:p.assets[x.assetId],name:'图片卡'})),...refs.map(a=>({url:picOf(a),name:a.name}))],node:c.id}
}
export async function attachImage(ctx){
 const urls=[{name:'当前节点',url:ctx.photo},...ctx.photos.slice(0,5)].filter(a=>a.url)
 if(!urls.length)throw Error('还没有可以附上的预览')
 const img=await readPhoto(urls.length===1?urls[0].url:await mosaic(urls,1080,680,urls.length<=2?2:3))
 const k=Math.min(1,950/img.width,700/img.height)
 const g=makeSheet(Math.round(img.width*k),Math.round(img.height*k))
 g.fillStyle='#232c32';g.fillRect(0,0,g.canvas.width,g.canvas.height);g.drawImage(img,0,0,g.canvas.width,g.canvas.height)
 return g.canvas.toDataURL('image/jpeg',.89)
}
export const opNames={bend:'关节转角',add:'加入',select:'选中',move:'移到',offset:'偏移',yaw:'旋向',width:'尺寸',height:'标高',hide:'隐藏',show:'显示',duplicate:'复制',split:'拆出',role:'用料',bands:'涂装',style:'全场风格',camera:'相机',find:'找件',building:'建楼',render:'输出',seam:'共边',windows:'每排窗数',stack:'同族叠一层',light:'主光',zone:'分区灰度',palette:'调色',print:'分区渲染'}
export function opText(a){return [(opNames[a.op]||a.op),a.target,styles[a.value]?.name||palettes[a.value]||roleLabels[a.value]||a.value].filter(Boolean).join('　')}
function stories(d,n){
 const group='house_'+uid(),set=[]
 function put(key,data){set.push(createTile(d,lib.get('k:'+key),{...data,group}))}
 for(let i=0;i<n;i++){
  const y=i*3.54
  put('plate',{x:0,y,z:0,w:4.5})
  for(const [x,z,yaw]of [[0,-1.8,180],[1.8,0,90],[-1.8,0,-90]])put('wall',{x,z,y:y+.57,w:3.86,yaw})
  if(i)put('wall',{x:0,y:y+.57,z:1.8,w:3.86})
  else put('portal',{x:0,y:y+.57,z:1.8,w:3.8})
 }
 put('plate',{x:0,y:n*3.54,z:0,w:4.5});put('beacon',{x:1.7,y:n*3.54+.575,z:1.7,w:.46})
 return set
}
// Build against an immutable snapshot, validate the complete list, then make one undoable change.
export async function evaluate(proposal){
 const {job,ctx}=proposal
 ensure(!F().external,'织有新版本，请先处理')
 const p=P(),f=flatP(p),base=currentBase(p,ctx.node)
 ensure(job.state==='done'&&job.project===p.studio.id&&job.base===ctx.base&&base===ctx.base,'工程、选择或上游条件已改变，请重新提案')
 const d=doc(),v={...d,tiles:[...d.tiles],bench:{...d.bench}},last=[],notes=[],follow=[]
 let o=f?{...d.flat,layers:[...d.flat.layers]}:null
 const changes=new Set(),targets=new Map(ctx.targets)
 let pointed=null,camera='',paint=false,mutated=false
 for(let a of job.actions){
  let {op,target,value}=a,r=targets.get(canon(target))
  if(op==='find'){ensure(value&&value.length<70,'缺少检索词');follow.push(a);continue}
  if(f){
   let z=o.layers.find(l=>l.id===r?.zone),item=z?.shapes.find(g=>g.id===r?.shape)
   if(op==='print'){
    ensure(target.toLowerCase()==='all'||z&&!z.lock&&!z.hidden,'分区不可用或已锁定')
    follow.push({...a,zone:z?.id});continue
   }
   if(op==='light'||op==='palette'){
    if(op==='light')o.angle=number(value,-180,180)
    else{ensure(Object.hasOwn(palettes,value),'无此调色方案');o.style=value}
    o.layers=o.layers.map(l=>l.print&&!l.lock?{...l,stale:true}:l)
    notes.push(op==='light'?'主光 '+o.angle+'°':'配色 '+palettes[o.style])
    mutated=true;continue
   }
   ensure(z,'无法定位分区或构件 '+target)
   pointed={zone:z.id,shape:item?.id}
   if(op==='select'){notes.push('选中 '+(item?.name||z.name));continue}
   ensure(!z.lock&&!z.hidden,'请先显示并解锁 '+z.name)
   let layer={...z}
   if(op==='zone'){layer.gray=number(value,0,255,true);layer.stale=!!layer.print;notes.push(z.name+' 灰度 '+layer.gray)}
   else if(op==='bend'){
    ensure(item?.joint,'请选择有接点的普通形体')
    const turn=number(value,-180,180)
    layer.shapes=solve(z.shapes.map(t=>t!==item?t:{...item,joint:{...t.joint,turn}}))
    layer.print=undefined;layer.stale=false;layer.partial=false
    notes.push(item.name+' 相对角 '+turn+'°，联动 '+descendants(layer.shapes,item.id).size+' 件')
   }else{
    ensure(item?.graph&&['seam','windows','stack'].includes(op),'请指定可编辑的共边构件')
    if(op==='windows')ensure(['story','cargo'].includes(item.graph.kind),'这类构件的窗数固定')
    if(op==='stack'){
     const r=spawnAt(z.shapes,item,item.graph.kind,true);layer.shapes=r.shapes;pointed.shape=r.unit.id
    }else layer.shapes=editMesh(z.shapes,item,op==='windows'?{count:number(value,1,8,true)}:{seam:number(value,.3,.85)})
    layer.print=undefined;layer.partial=false;layer.stale=false
    const affected=layer.shapes.filter(g=>g.graph&&g.graph.family===item.graph.family)
    const selected=affected.find(v=>v.id===item.id)
    notes.push(target+' '+item.name+' '+(op==='stack'?'同族 '+affected.length+' 层':op==='windows'?'每排 '+selected.graph.count+' 扇窗，同族 '+affected.length+' 件':'共边 '+selected.graph.seam))
   }
   o.layers=o.layers.map(l=>l===z?layer:l)
   mutated=true;continue
  }
  const more=x=>{v.tiles.push(x);last.push(x.id);targets.set('LAST',{tile:x.id});mutated=true}
  if(op==='camera'){ensure(['top','north','side','iso','frame','focus','home'].includes(value));camera=value;notes.push('机位 '+camera);continue}
  if(op==='render'){ensure(['view','top','glb','cycles'].includes(value));follow.push(a);continue}
  if(op==='style'){
   ensure(Object.hasOwn(styles,value)&&value!=='clay','全场配色无效')
   v.bench.style=value;mutated=paint=true;notes.push('配色 '+styles[value].name);continue
  }
  if(op==='building'||op==='add'){
   ensure(d.layers.props.visible&&!d.layers.props.locked,'请显示且解锁物件层')
   if(op==='building'){
    const tower=stories(v,number(value,1,6,true))
    for(let t of tower)more(t)
    notes.push('楼体 '+value+' 层，'+tower.length+' 件');continue
   }
   const x=lib.get(r?.key)
   ensure(x,'素材编号未提供')
   const [xx,y,z,w,yaw]=value?vec(value,5):[0,undefined,0,x.w,0]
   ensure(w>=.005&&w<=270&&Math.max(Math.abs(xx),Math.abs(z),Math.abs(y||0))<=600,'超出场景范围')
   await bank.get(x.key);more(createTile(v,x,{x:xx,y,z,w,yaw}));notes.push('加入 '+x.name);continue
  }
  const idx=v.tiles.findIndex(t=>t.id===r?.tile),t=v.tiles[idx]
  ensure(t?.m3,'未定位三维构件 '+target)
  if(op==='select'){last.push(t.id);notes.push('选中 '+t.name);continue}
  ensure(!locked(d,t),t.name+' 已锁定')
  const q=readPose(v,t)
  let changed=t
  if(op==='offset'||op==='move'){
   let [x,y,z]=vec(value,3)
   if(op==='offset'){x+=q.x;y+=q.y;z+=q.z}
   ensure(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<=600,'超过 600 格')
   changed=setPose(v,t,{x,y,z})
   notes.push(t.name+' '+poseText(q)+' → '+poseText(readPose(v,changed)))
  }else if(['width','height','yaw'].includes(op)){
   const fld=({width:'w',height:'y',yaw:'yaw'})[op]
   changed=setPose(v,t,{[fld]:number(value,op==='width'?.005:-600,op==='yaw'?360:600)})
   notes.push(t.name+' '+opNames[op]+' '+readPose(v,changed)[fld])
  }else if(op==='duplicate'){
   more(setPose(v,{...t,name:t.name+' · 副本',id:freshId(),m3:{...t.m3,joint:null,group:null,hidden:false}},{x:q.x+.5,z:q.z+.5}));notes.push('复制 '+t.name)
  }else if(op==='split'){
   const key=targets.get(canon(value))?.key,opts=splitOptions(t,lib),x=opts.find(a=>a.key===key||a.no&&String(a.no)===value)
   ensure(x?.children?.length,'该件不属于指定装配组，或已经拆出')
   const parent=await bank.get(meshKey(t)),part=await bank.get(x.key),omit=new Set(t.m3.omit||[])
   ensure(x.children.every(a=>parent.parts.some(b=>b.name===a)&&!omit.has(a))&&parent.parts.length-omit.size>x.children.length)
   changed={...t,m3:{...t.m3,omit:[...omit,...x.children]}}
   more(createTile(v,x,{...originalFit(v,t,parent,part),role:t.m3.role||'auto',joint:{to:t.id,names:x.children}}))
   notes.push(t.name+' 拆出 '+x.name)
  }else{
   ensure(op==='role'&&Object.hasOwn(roleLabels,value)||op==='bands'&&['none','brace','fuel','loader','sentry','line','duo'].includes(value)||['hide','show'].includes(op),'无效参数 · '+op+' '+value)
   const hidden=op==='hide'||op==='show'
   changed={...t,m3:{...t.m3,[hidden?'hidden':op]:hidden?op==='hide':value}}
   if(!hidden)paint=true
   notes.push(opText(a)+' '+t.name)
  }
  v.tiles[idx]=changed;mutated=true
  if(op!=='hide'&&!['duplicate','split'].includes(op))last.push(t.id)
 }
 ensure(follow.length<=2,'请一次最多请求两项检索或输出')
 ensure(d===doc()&&base===currentBase(P(),ctx.node),'工程已改变，请重新提案')
 if(f&&mutated){
  v.flat={...o,proof:undefined}
  await api('flat/validate',{art:v.flat})
 }
 return {source:d,v,notes,pointed,last,mutated,paint,camera,follow}
}

export const applyProposal=()=>run('应用经过校验的项目提案',async()=>{
 const proposal=F().proposal
 ensure(proposal,'没有待应用的提案')
 const {source,v,notes,pointed,last,mutated,paint,camera,follow}=await evaluate(proposal)
 ensure(source===doc()&&F().proposal===proposal,'画布已变化，请重新提案')
 flow({proposal:null})
 if(mutated)update(()=>v)
 if(pointed)chooseZone(pointed.zone,pointed.shape)
 if(flatP(P())&&mutated)mark({mode:'gray'})
 if(!flatP(P())){
  if(last.length)choose(Array.from(new Set(last)))
  if(paint)configure({mode:'paint'},true)
  if(mutated)await stage.sync(doc())
  if(camera)stage.view(camera)
 }
 for(let task of follow){
  try{
   if(task.op==='find')notes.push('馆藏命中 '+(await findRefs(task.value)).length+' 件')
   if(task.op==='print'){if(task.zone)chooseZone(task.zone);notes.push(await paintReport(!task.zone))}
   if(task.op==='render')notes.push(await deliver(task.value))
  }catch(e){notes.push('附加任务失败 · '+e.message)}
 }
 const msg='已执行 · '+notes.join('，')
 if(mutated||camera||follow.some(a=>a.op==='print'))await refresh(msg,true)
 else receipt(msg)
 await sync();note(msg.slice(0,104))
})
export const rejectProposal=()=>run('保留原工程',async()=>{flow({proposal:null});receipt('本轮提案已退回，工作台未变');await sync()})
export function cancelChat(){
 const j=F().job
 if(j?.state==='busy')api('chat/cancel?id='+encodeURIComponent(j.id),{}).catch(err)
}
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function listen(job,ctx){
 let tries=0
 try{
  while(job.state==='busy'){
   await delay(950)
   if(F().job?.id!==job.id||P()?.studio.id!==job.project)return
   try{job=await api('chat/job?id='+encodeURIComponent(job.id));tries=0}catch(e){if(++tries<=4)continue;throw e}
   if(job.state==='busy')flow({job})
  }
  while(ui().busy||F().busy)await delay(110)
  if(F().job?.id!==job.id||P()?.studio.id!==job.project)return
  const ok=job.state==='done',id=job.node
  revise((p,b)=>{
   if(ok){
    const message=job.actions.length?'建议 · '+job.reply.replace(/^已(将|把|调整|设置|修改|完成)/,'拟$1'):job.reply
    const details=job.actions.length?'\n'+job.actions.map(opText).join('\n'):''
    const msg=append(p,message+details,'assistant',{node:id,model:job.provider==='codex'?'Codex':job.model,plan:job.actions.length>0})
    const c=b.cards.find(c=>c.id===id)
    if(c?.flow)c.flow.comment=msg.id
   }else append(p,job.message)
  })
  const proposal=ok&&job.actions?.length?{job,ctx}:null
  if(proposal){
   try{
    let draft=await evaluate(proposal)
    proposal.summary=[...draft.notes,...draft.follow.map(opText)].join(' · ')
    if(flatP(P())&&draft.mutated&&draft.source===doc()){
     const thumbnails=await api('flat/previews',{art:draft.v.flat})
     proposal.after=thumbnails.light
    }
   }catch(e){proposal.problem=e.message}
  }
  flow({job,proposal})
  if(job.provider==='codex')channels().catch(err)
  if(!F().external)await sync()
 }catch(e){flow({job:null});err(e)}
}
export function send(){
 return run('封装节点、设计要求与工坊反馈',async()=>{
  const {provider,model,attach,job,proposal}=F(),text=F().input.trim()
  ensure(job?.state!=='busy'&&text,'先输入一条要求')
  ensure(!proposal,'先应用或退回上一条提案')
  ensure(!F().external,'请先处理画布冲突')
  ensure(provider==='codex'||model,'请选择可用的本机模型')
  const p=P(),ctx=dataFor(text)
  const history=p.studio.transcript.filter(m=>m.kind==='chat').slice(-6).map(m=>({role:m.role,text:m.text}))
  const image=attach?await attachImage(ctx):undefined
  revise(n=>{append(n,text,'user',{node:ctx.node,attached:!!image,provider,context:{...ctx.context,base:ctx.base}})})
  await sync()
  try{
   const now=await api('chat/start',{project:p.studio.id,provider,model,text,explicit:provider==='codex',base:ctx.base,history,...ctx.context,image})
   flow({job:now,input:'',proposal:null})
   listen(now,ctx)
  }catch(e){receipt('未发送 · '+e.message);throw e}
 })
}
export function binding(action,thread=''){
 return run('核对项目会话',async()=>{
  ensure(F().job?.state!=='busy','请先等项目会话结束')
  ensure(!F().external,'请先处理画布变更')
  if(!F().rev)await sync()
  const v=await api('chat/binding',{project:P().studio.id,thread,action,explicit:true})
  flow({thread:v.thread})
  if(action==='import'){
   const seen=new Set(P().studio.transcript.map(m=>m.role+'|'+m.text))
   const rows=v.messages.filter(m=>!seen.has(m.role+'|'+m.text))
   revise(p=>{
    for(let m of rows)append(p,m.text,m.role,{origin:'Codex · 会话回读',imported:true})
    append(p,'从所选会话回读 '+rows.length+' 条正文，不含工具记录')
   })
   await sync()
   note('已回读 '+rows.length+' 条')
  }else if(action==='console')note('已请求打开此项目的 Codex 交互会话')
  else note(v.thread?'已绑定本机 Codex 会话。下一轮需手动发送':'已解绑。下次发送会新建会话')
 })
}
