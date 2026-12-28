import React,{useState,useEffect,useRef,useMemo,useCallback} from 'react'
import {ReactFlow,Background,BackgroundVariant,Controls,MiniMap,MarkerType,applyNodeChanges} from '@xyflow/react'
import {Activity,ArrowLeft,ArrowRight,ArrowUpRight,Book,Boxes,Check,ChevronDown,ChevronRight,CircleAlert,Clock,Cloud,Download,Expand,FilePlus2,Focus,FolderOpen,GitBranch,History,Image,Layers,LoaderCircle,Lock,Maximize2,MessageSquare,Minus,MousePointer2,PanelLeft,PanelLeftClose,Paperclip,Plus,RefreshCw,Redo2,RotateCcw,Save,Scan,Send,Settings2,Square,StickyNote,Trash2,Undo2,Waypoints,X} from 'lucide-react'
import {useEditor} from './base/store'
import {ui,doc,stage,note,useSession,choose,UNDO,REDO} from './control'
import {codeOf,names,tint,by,root,textFor,upstream,content} from './flow-schema'
import {useFlow,flow,F,P,active,overlay,focus,look,revise,append,receipt,sync,textEdit,leave,run,act,refresh,deliver,saveStudy,confirmStep,openFlow,saveNote,forkNote,receive,connect,unlink,err,channels,probe,listNotes,addNote,currentModule} from './flow'
import {flatP,getShot,describe,status,chosen} from './proofs'
import {applyProposal,rejectProposal,send,cancelChat,binding,opText} from './dialogue'
import {Action,ImageOK,NodeCard,FlowOverlay} from './FlowPane'
const nodeTypes={work:NodeCard}
const shortName=(a)=>a?.split(':')[0]?.replace('qwen','Qwen')
function openList(){
 listNotes().catch(err);overlay('notes')
}
export function FlowHeader(){
 const f=useFlow(),p=f.p
 const undo=useEditor(x=>x.past.length>0),redo=useEditor(x=>x.future.length>0),d=useEditor(x=>x.doc)
 if(!p)return null
 const flat=flatP(p)
 return <div className="bar workflowBar">
  <div className="brand"><img src="/brand.svg"/><b>编辑器-场景搭建</b></div>
  <Action title={flat?'返回灰形编辑':'返回搭景'} Icon={ArrowLeft} on={()=>leave()}/>
  <div className="drawingName"><b>{d.name}</b><small>{flat?'二维结构线':'三维装配'}　/　生产画布</small></div>
  <div className="flowTools">
   <button title="撤销工作台修改" disabled={!undo} onClick={()=>act('撤销工作台修改',UNDO)}><Undo2 size={16}/></button>
   <button title="重做工作台修改" disabled={!redo} onClick={()=>act('重做工作台修改',REDO)}><Redo2 size={16}/></button>
   <Action title="画布工程" Icon={FolderOpen} on={openList}/>
   <Action title="刷新预览" Icon={RefreshCw} on={()=>p.studio.sourceSteps?run('刷新节点预览',async()=>{if(F().external)throw Error('请先接收织中的新内容');await refresh('刷新节点预览');await sync()}):act('刷新节点预览')}/>
   <Action title={f.external?'处理织的更新':'保存到织'} Icon={f.external?CircleAlert:Save} mode={f.external?'amend':'strong'} on={f.external?openList:saveNote}/>
  </div>
 </div>
}
function Stream(){
 const f=useFlow(),p=f.p,c=active(),s=p.studio,k=codeOf(c),ref=useRef(null),busy=f.job?.state==='busy',proposal=f.proposal,cloud=f.provider==='codex',online=cloud?f.codex:!!f.model
 const rows=s.transcript,here=upstream(p,c.id)
 const rig=flatP(p)&&p.studio.shots?.joint,where=p.studio.sourceSteps?'当前选中关节':'右上臂'
 const placeholder=flatP(p)?(rig?'例　把'+where+'的相对角度调到 -40 度':currentModule()?'例　把选中的墙身改成五开间，主光调到 60°':'例　主光改成 60°，保留原来的分区。'):'例　从馆藏找密封舱门，或者把选中件抬高半格。'
 const select=e=>{if(e.target.value==='codex')flow({provider:'codex',attach:false});else flow({provider:'local',model:e.target.value,attach:false})}
 useEffect(()=>{let o=ref.current;if(o)o.scrollTop=o.scrollHeight},[rows.length,proposal,!!busy])
 if(f.compact)return null
 return <aside className="projectLink">
  <header>
   <MessageSquare size={17}/><b>项目对话</b>
   <button title="通道与会话设置" onClick={()=>overlay('channel')}><Settings2 size={17}/></button>
   <button title="收起对话" onClick={()=>flow({compact:true})}><PanelLeftClose size={17}/></button>
  </header>
  <div className="channelLine">
    <i className={online?'on':''}/>
    <select aria-label="项目通道" disabled={busy} value={cloud?'codex':f.model} onChange={select}>
     {!f.models.length&&<option value="">本机模型未连接</option>}
     {f.models.map(k=><option key={k} value={k}>本机 · {k}</option>)}
     <option value="codex" disabled={!f.codex}>Codex · {f.thread?'已绑定':'项目会话'}</option>
    </select>
    <button title="重新检测通道" onClick={()=>channels().catch(err)}><RefreshCw size={14}/></button>
  </div>
  <div className="conversation" ref={ref}>
   <div className="daymark"><span>{p.name}</span></div>
   {rows.map(m=>{
    const human=m.role==='user',event=m.kind==='event',n=root(p).cards.find(c=>c.id===m.node)
    return event?<div className="eventBubble" key={m.id}>
     <div><Activity size={14}/>工坊回执<i>{m.time}</i></div>
     <p>{m.text}</p>
    </div>:<div className={'chatBubble '+(human?'user':'')} key={m.id}>
      <div>{human?'我的要求':m.origin||m.model||'项目对话'}<i>{m.time}</i></div>
      <p>{m.text}</p>
      {n&&<button onClick={()=>look(n.id)}>{names[codeOf(n)]}{m.attached?' · 附图':''}<ArrowUpRight size={12}/></button>}
    </div>
   })}
   {rows.length<=1&&<div className="streamIntro">
    <strong>从一个构件开始</strong>
    <p>点画布上的节点，把调整要求发到这里。上游说明、勾选的参考名称和上次工坊回执会随任务送出。</p>
    {(flatP(p)?[rig?'把'+where+'的关节角度设为 -40 度。':currentModule()?'把当前墙身改为五开间，保留共边。':'查找钟楼参考。','把主光方向改为 60 度。']:['在馆藏里查找气闸舱门。','把整场换成深空蓝钢。']).map(a=><button key={a} onClick={()=>flow({input:a})}>{a}<ArrowUpRight size={13}/></button>)}
   </div>}
   {busy&&<div className="thinking"><LoaderCircle size={15} className="spin"/>{f.job.message}</div>}
   {!!proposal&&<div className="proposal">
    <b>待应用提案 · 工作台未变更</b>
    {proposal.after&&<div className="predict"><figure><ImageOK url={s.shots.light}/><figcaption>当前</figcaption></figure><figure><ImageOK url={proposal.after}/><figcaption>试算</figcaption></figure></div>}
    <p>{proposal.problem||proposal.summary}</p>
    <div className="flowTools">
     <Action title="退回" on={rejectProposal}/>
     <Action title="应用提案" mode="strong" Icon={Check} disabled={!!proposal.problem||f.external} on={applyProposal}/>
    </div>
   </div>}
  </div>
  <div className="promptArea">
   <button className="promptContext" title="查看发送内容" onClick={()=>overlay('channel')}>
     <ImageOK url={getShot(p,c)||s.shots.concept}/>
     <div><b>{names[k]}</b><small>{here.length-1} 上游 · {here.some(o=>codeOf(o)==='refs')?s.chosen.length:0} 参考 · {Math.min(3,s.receipts.length)} 回执</small></div>
     <ChevronRight size={14}/>
   </button>
   {cloud&&<p className="orange">将通过 Codex 账户发送，可能使用网络与额度。</p>}
   <div className="compose">
    <textarea aria-label="项目要求" maxLength={1800} rows={3} value={f.input} placeholder={placeholder} onChange={e=>flow({input:e.target.value})} onKeyDown={e=>{if(!e.nativeEvent.isComposing&&e.key==='Enter'&&e.ctrlKey&&!busy&&!proposal&&f.input.trim()){e.preventDefault();send()}}}/>
    <div>
     <button aria-pressed={f.attach} disabled={busy} className={f.attach?'selected':''} onClick={()=>{
      const vision=f.models.find(v=>/vl|vision|gemma|llava/i.test(v))
      if(!cloud&&!f.attach&&!/vl|vision|gemma|llava/i.test(f.model)){
       if(!vision)return note('请先挂载本机视觉模型','error')
       flow({model:vision,attach:true});note('附图已切换至 '+vision);return
      }
      flow({attach:!f.attach})
     }} title="附节点和勾选的上游参考图"><Paperclip size={14}/>{f.attach?'已附预览':'附预览'}</button>
     {busy?<Action title="停止本轮" Icon={Square} on={cancelChat}/>:<Action title={cloud?'发送到 Codex':'发给本机'} mode="strong" Icon={Send} disabled={!online||!f.input.trim()||proposal||f.external} on={send}/>}
    </div>
   </div>
  </div>
 </aside>
}
function linkEdge(l){
 return {id:l.id,source:l.from,target:l.to,...(l.axis?{
 sourceHandle:{left:'out-left',bottom:'out-bottom'}[l.fromAnchor?.side],targetHandle:{right:'in-right',top:'in-top'}[l.toAnchor?.side]}:{}),type:'default',label:l.label||'',animated:false,markerEnd:{type:MarkerType.ArrowClosed,width:16,height:16,color:l.dashed?'#cd945f':'#67948d'},labelStyle:{fontSize:11.5,fill:'#abbfbc'},labelBgStyle:{fill:'#171e22'},labelBgBorderRadius:5,style:{stroke:l.dashed?'#ab8354':'#567d79',strokeWidth:1.7,...l.dashed?{strokeDasharray:'6 5'}:{}}}
}
function asNodes(p){
 return root(p).cards.map((c,i)=>({id:c.id,type:'work',position:{x:c.x,y:c.y},width:Math.max(214,c.w||300),height:Math.max(164,c.h||262),data:{card:c,i},dragHandle:'.cardHeader'}))
}
export function FlowStudio(){
 const f=useFlow(),p=f.p,board=root(p),activeC=active(),key=codeOf(activeC),k=flatP(p),inst=useRef(null)
 const [edge,setEdge]=useState(''),[zoom,percent]=useState(.9)
 const [nodes,write]=useState(()=>asNodes(p))
 const edges=useMemo(()=>board.links.map(linkEdge),[board.links])
 const changed=useCallback(changes=>write(nodes=>applyNodeChanges(changes,nodes)),[])
 const onDrag=(e,node)=>revise((p,b)=>{let c=b.cards.find(q=>q.id===node.id);if(c){c.x=Math.round(node.position.x);c.y=Math.round(node.position.y)}})
 useEffect(()=>{write(asNodes(p))},[p])
 useEffect(()=>{
  let interval=setInterval(()=>probe().catch(()=>{}),2700)
  const down=e=>{
   if(document.querySelector('.jgShade'))return
   if(e.key==='Escape'){if(F().preview)flow({preview:''});else if(F().panel)overlay();else setEdge('')}
   if(e.ctrlKey&&e.key.toLowerCase()==='s'){e.preventDefault();saveNote()}
   if(!F().panel&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&e.key==='Delete'&&edge){unlink(edge);setEdge('')}
  }
  function protect(ev){if(F().dirty||F().job?.state==='busy'){ev.preventDefault();ev.returnValue=''}}
  window.addEventListener('keydown',down);window.addEventListener('beforeunload',protect)
  return ()=>{clearInterval(interval);window.removeEventListener('keydown',down);window.removeEventListener('beforeunload',protect)}
 },[edge])
 const show=(id)=>{
  const target=root(P()).cards.find(v=>v.id===id)
  if(!target)return
  focus(id);setEdge('')
  inst.current?.setCenter(target.x+target.w/2,target.y+target.h/2,{zoom:1.05,duration:290})
 }
 const isTower=flatP(p)&&!!currentModule()
 const start=f.viewport||{x:32,y:46,zoom:Math.min(1,Math.max(.55,(window.innerHeight-194)/730),Math.max(.51,(window.innerWidth-410)/1090))}
 return <section className={'flowStudio '+(f.compact?'short':'')}>
  <Stream/>
  <main className="productionBoard">
   <div className="flowBand">
    {f.compact&&<button title="展开对话" onClick={()=>flow({compact:false})}><PanelLeft size={16}/></button>}
    <span><Waypoints size={15}/>{board.cards.length} 节点</span>
    <select aria-label="定位节点" value={activeC.id} onChange={e=>show(e.target.value)}>
     {board.cards.map((c,i)=><option key={c.id} value={c.id}>{String(i+1).padStart(2,'0')}　{names[codeOf(c)]}</option>)}
    </select>
    <button title="放大当前节点" onClick={()=>look(activeC.id)}><Expand size={15}/>预览</button>
    <i/>
    <button title="添加说明卡并连到当前节点" onClick={()=>{let c=addNote();show(c.id)}}><StickyNote size={15}/>说明卡</button>
    {edge?<button title="删除已选连线" onClick={()=>{unlink(edge);setEdge('')}}><Trash2 size={14}/>断开</button>:<button title="定位当前卡片" onClick={()=>show(activeC.id)}><Focus size={15}/>聚焦</button>}
    <button title="完整工作流" onClick={()=>inst.current?.fitView({padding:.065,duration:320})}><Scan size={15}/>全览</button>
   </div>
   <div className="flowStage">
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={a=>{inst.current=a;percent(a.getZoom());if(p.studio.sourceSteps&&!f.viewport)requestAnimationFrame(()=>{if(inst.current===a)a.fitView({padding:.065})})}}
     onNodesChange={changed} onNodeDragStop={onDrag} defaultViewport={start} minZoom={.17} maxZoom={2.2} deleteKeyCode={null}
     onMoveEnd={(e,v)=>{percent(v.zoom);flow({viewport:v})}}
     onNodeClick={(e,n)=>{focus(n.id);setEdge('')}} onEdgeClick={(e,l)=>setEdge(l.id)} onPaneClick={()=>setEdge('')}
     onConnect={({source,target})=>connect(source,target)} colorMode="dark" elevateNodesOnSelect={false} zoomOnDoubleClick={false}
     panOnDrag={[0,1,2]} nodesFocusable={false} edgesFocusable={false} onlyRenderVisibleElements>
     <Background variant={BackgroundVariant.Dots} size={1.2} gap={20} color="#303c40"/>
     <MiniMap maskColor="rgba(14,17,21,.82)" style={{width:153,height:81}} nodeColor={n=>n.id===f.focus?'#ade8cf':tint[codeOf(n.data.card)]||'#668486'} nodeBorderRadius={8} pannable zoomable/>
    </ReactFlow>
    <div className="zoomTools">
     <button title="缩小画布" onClick={()=>inst.current.zoomOut()}><Minus size={15}/></button>
     <button title="恢复比例" onClick={()=>inst.current.zoomTo(1)}>{Math.round(zoom*100)}%</button>
     <button title="放大画布" onClick={()=>inst.current.zoomIn()}><Plus size={15}/></button>
    </div>
    {f.external&&<button className="remoteWarn" onClick={openList}><CircleAlert size={15}/>织里有新内容 · 接收或另存</button>}
   </div>
   <div className="flowInfo"><span>{f.busy|| (f.external?'笔记有新版本':f.dirty?'有待保存的卡片':f.connected?'织已连接':'文件同步')}</span>
    <small>拖标题移卡 · 接圆点传条件 · 双击放大</small>
    <span>{describe(p)}</span>
   </div>
  </main>
  <FlowOverlay/>
 </section>
}
