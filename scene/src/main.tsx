import {Pilot} from '../Pilot'
import './creation-host.js'
import React,{useState,useEffect,useMemo,useRef} from 'react'
import {Ground,openDeck} from './still/Ground'
import {Lobby} from './still/Lobby'
import {useShelf as setSource,refreshLibrary as reloadStock} from './control'
import {listenForItem} from './still/handoff'
import {ItemStart,ItemDesk} from './still/ItemDesk'
import {FittingDesk} from './fittings/FittingDesk'
import {IfxDesk} from './ifx/Desk'
import {createRoot} from 'react-dom/client'
import {Activity,Aperture,Archive,Box,Boxes,Camera,ChevronDown,ChevronUp,ChevronLeft,ChevronRight,CircleDot,CircleHelp,Clock3,CloudOff,Crosshair,Cuboid,Database,DoorOpen,Expand,Eye,FilePlus2,FileJson,Focus,FolderOpen,FolderClock,Frame,Grid3x3,Hand,History,Home,Image as ImageIcon,Keyboard,Layers,LoaderCircle,Magnet,Map as MapIcon,Maximize2,MousePointer2,Move3d,Move,Orbit,PanelLeft,PanelRight,PanelsTopLeft,Plus,Redo2,Rotate3d,Route,Ruler,Save,Scan,Scale3d,Settings2,Shapes,SlidersHorizontal,Square,ScanLine,Sun,TriangleAlert,Undo2,Upload,UnfoldVertical,Users,View,Waypoints,X} from 'lucide-react'
import {useEditor} from './base/store'
import {useSession,ui,lib,stage,bank,set,es,doc,start,note,dialog,close,guarded,save,backup,openList,view,outputDialog,results,viewMode,tool,plan,attachPlan,configure,update,add,dropAt,dragKey,beginDrag,processFile,selection,UNDO,REDO,openInput} from './control'
import {Btn,Cut,TextField,Select,Row,fmt,Pill} from './common'
import {Shelf} from './Shelf'
import {FlowHeader,FlowStudio} from './FlowStudio'
import {openFlow} from './flow'
import {FlatStudio,FlatNew} from './FlatStudio'
import {showFlat,startArt,exportFlat,openUnit} from './flat'
import {Inspector} from './Inspector'
import {Dialogs} from './Dialogs'
import PlanStage from './PlanStage'
import {dataType,styles} from './library'
import {round} from './document'
import {RAD} from './kit'
function Header(){
 const s=useSession(),d=useEditor(x=>x.doc),undo=useEditor(x=>x.past.length>0),redo=useEditor(x=>x.future.length>0)
 if(s.desk==='flow')return <FlowHeader/>
 return <div className="bar">
  <a className="brand brandHome" href="/" title="返回两个工作台"><img src="/brand.svg"/><b>编辑器-场景搭建</b></a>
  <Cut/>
  <Row cls="tight files">
   <Btn title="新建场景" label="新建" icon={FilePlus2} onClick={()=>dialog('new')}/>
   <Btn label="打开" title="打开场景 · Ctrl O" icon={FolderOpen} onClick={openList}/>
   <Btn title="存为新版本 · Ctrl S" label="存版本" icon={Save} onClick={()=>guarded('正在保存工程',()=>save())}/>
  </Row>
  <Cut/>
  <Row cls="tight">
   <Btn icon={Undo2} disabled={!undo} title="撤销 · Ctrl Z" onClick={UNDO}/>
   <Btn icon={Redo2} disabled={!redo} title="重做 · Ctrl Y" onClick={REDO}/>
  </Row>
  <div className="project">
   <TextField value={d.name} cls="name" title="场景名称" max={48} change={v=>update(x=>({...x,name:v}))}/>
   <i title={s.dirty?'尚未存版本':'工程已载入'} className={s.dirty?'dot':''}/>
  </div>
  <Row cls="end">
   <a className="ixEntry sdEnter" href="/?item=1" target="_blank" rel="noopener" title="实物创作 · 独立装配与组合姿态">实物创作</a>
   <a className="ixEntry" href="/?ifx=1" target="_blank" rel="noopener" title="从自备图片提取形状">画册拆件</a>
   <Btn title="工作流画布与项目对话" label="工作流" cls="flowEnter" icon={Waypoints} disabled={!s.ready} onClick={()=>openFlow()}/>
   <Btn title="快捷键 · ?" icon={Keyboard} onClick={()=>dialog('keys')}/>
   <Btn title="输出记录" icon={s.lastJob?.state==='busy'?LoaderCircle:Archive} label="输出记录" cls={s.lastJob?.state==='busy'?'rendering':''} onClick={()=>results()}/>
   <Cut/>
   {s.desk==='flat'?<Btn title="导出分层包" icon={Aperture} label="导出分层" cls="renderBtn" size={18} onClick={exportFlat}/>:<Btn title="渲染与导出" icon={Aperture} label="渲染出图" cls="renderBtn" size={18} onClick={()=>outputDialog()}/>}
  </Row>
 </div>
}
const toolset=[['select',MousePointer2,'选择与拖动 · Q'],['translate',Move3d,'轴向移动 · W'],['rotate',Rotate3d,'旋转 · E'],['scale',Scale3d,'缩放 · R'],null,['orbit',Orbit,'绕场观察 · H']]
const planTools=[['select',MousePointer2,'选择与拖动 · V'],['pan',Hand,'平移画布 · H'],null,['room',Square,'矩形房间 · R'],['wall',Route,'墙体 · W，回车结束'],['door',DoorOpen,'门 · D'],['token',CircleDot,'棋子 · T'],['measure',Ruler,'量距 · M']]
function SideTools(){
 const s=useSession(),current=useEditor(x=>x.tool)
 return <div className="rail">
  {(s.plan?planTools:toolset).map((row,i)=>row?
   <Btn key={row[0]} icon={row[1]} size={18} title={row[2]} active={s.plan?current===row[0]:s.tool===row[0]}
    data-tool={row[0]} onClick={()=>s.plan?es().setTool(row[0]):tool(row[0])}/>:<Cut key={'divider'+i}/>)}
  <Cut/>
  {!s.plan&&<Btn title="对焦所选 · F" icon={Focus} size={18} onClick={()=>view('focus')}/>}
  <Btn title="适应画面 · Home" icon={Scan} size={18} onClick={()=>s.plan?es().requestFit():view('frame')}/>
 </div>
}
function Axis(){
 return <div className="axes"><div className="axiscenter"/>{['X','Y','Z'].map((k,i)=><div id={'axis'+i} key={k} className={'axis c'+i}>
   <div/><button aria-label={['侧面','顶视','正面'][i]} title={['侧面 · 3','顶视 · 7','正面 · 1'][i]} onClick={()=>view(['side','top','north'][i])}>{k}</button>
 </div>)}</div>
}
function CameraMenu(){
 const [open,toggle]=useState(false),s=useSession()
 const shots=useEditor(x=>x.doc.bench?.shots)||[]
 return <div className="cameraPick">
  <button className="camSelect" onClick={()=>toggle(!open)}><Cuboid size={15}/>{s.cam.type==='ortho'?'正交':'透视'}<ChevronDown size={13}/></button>
  {open&&<><div className="dismiss" onClick={()=>toggle(false)}/><div className="menu">
   {[['home','初始视角',''],['frame','全景','Home'],['iso','等距',''],['top','顶视','7'],['north','正面','1'],['side','侧面','3'],['swap','正交 / 透视','5'],...shots.map((x,i)=>[x,x.name,''])].map(([k,n,code],i)=>
    <button key={i} onClick={()=>{toggle(false);view(k)}}><span>{n}</span><small>{code}</small></button>)}
  </div></>}
 </div>
}
function Bar3D(){
 const s=useSession(),d=useEditor(x=>x.doc)
 return <div className="viewportTop">
  <Btn icon={PanelLeft} title="显示 / 隐藏素材架" onClick={()=>set({collapseL:!s.collapseL})}/>
  <Row cls="seg switcher">
   <Btn icon={MapIcon} label="二维地图" title="二维地图" active={s.plan} onClick={()=>plan(true)}/>
   <Btn icon={Layers} label="灰形分区" title="二维灰形分区" onClick={showFlat}/>
   <Btn icon={Box} label="三维" title="三维搭景" active={!s.plan} onClick={()=>plan(false)}/>
  </Row>
  <button className="gdAlways" title="铺底座 · 拖出区域并设置高度" disabled={!s.ready} onClick={()=>openDeck(false)}><Layers size={15}/>地块与铺底</button>
  {!s.plan?<Row cls="seg modes">
    <Btn icon={Boxes} label="几何白模" title="白模搭建 · M" active={s.mode==='clay'} onClick={()=>viewMode('clay')}/>
    <Btn icon={Sun} label="统一材质" title="预览全场材质 · M" active={s.mode==='paint'} onClick={()=>viewMode('paint')}/>
   </Row>:<Row cls="seg modes">
    <Btn icon={Grid3x3} label="网格" active={d.grid.visible} onClick={()=>update(q=>({...q,grid:{...q.grid,visible:!q.grid.visible}}))}/>
    <Btn icon={ImageIcon} label="换底图" onClick={()=>openInput('imageFiles')}/>
   </Row>}
  <Row cls="tight end">
   {!s.plan&&<>
    <Btn icon={Grid3x3} title="辅助网格 · G" active={s.grid} onClick={()=>configure({grid:!s.grid},true)}/>
    <Btn icon={Camera} title="机位" active={s.inspect==='camera'} onClick={()=>set({inspect:s.inspect==='camera'?'object':'camera',collapseR:false})}/>
   </>}
   <Btn icon={PanelRight} title="显示 / 隐藏属性栏" onClick={()=>set({collapseR:!s.collapseR})}/>
  </Row>
 </div>
}
function LowerTools(){
 const s=useSession(),zoom=useEditor(t=>t.zoom),d=useEditor(t=>t.doc)
 if(s.plan)return <Row cls="floorbar"><span>二维画布 · {d.width} × {d.height} px</span><Cut/><span>{Math.round(zoom*100)}%</span><div className="grow"/><Btn icon={Box} label="返回三维" onClick={()=>plan(false)}/></Row>
 return <Row cls="floorbar">
   <Btn icon={Magnet} title="开关吸附" active={s.snap!=='0'} onClick={()=>configure({snap:s.snap==='0'?'.25':'0'})}/>
   <Select title="移动吸附" value={s.snap} choices={{'0':'自由移动','.05':'0.05 格','.1':'0.1 格','.25':'0.25 格','.5':'0.5 格','1':'整格','cell':'格心'}} on={snap=>configure({snap})}/>
   <Cut/>
   <Row cls="tight"><Rotate3d size={14}/><Select title="旋转吸附" value={s.angle} choices={{0:'自由',5:'5°',15:'15°',30:'30°',45:'45°',90:'90°'}} on={v=>configure({angle:+v})}/></Row>
   <Cut/>
   <Btn icon={Layers} label={s.surface?'贴表面':'落地面'} title="切换落点，拖动时按 Alt 可临时切换" active={s.surface} onClick={()=>configure({surface:!s.surface})}/>
   <Btn icon={Move3d} label={s.local?'局部':'世界'} title="操控轴方向" active={s.local} onClick={()=>configure({local:!s.local})}/>
   <span id="cursor" className="cursor">X 0.00    Y 0.00    Z 0.00</span>
  </Row>
}
function Workspace(){
 const s=useSession(),host=useRef(null),ref=useRef(null),holder=useRef(null)
 useEffect(()=>{if(window.innerWidth<1040)set({collapseR:true});start(host.current)},[])
 useEffect(()=>{attachPlan(ref.current)},[s.plan,s.ready,s.desk])
 const background=useEditor(x=>x.doc.background)
 function drag(e){
  const external=e.dataTransfer.types.includes('Files')
  if(!external&&!e.dataTransfer.types.includes(dataType))return
  e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy'
  holder.current.classList.add('dropactive')
  if(!s.plan)stage?.preview(lib.get(dragKey()),e)
 }
 function clear(){
  holder.current?.classList.remove('dropactive');stage?.clearDrop()
 }
 function drop(e){
  if(e.dataTransfer.types.includes('application/x-battlemap-asset'))return
  e.preventDefault();e.stopPropagation();clear()
  if(!s.ready||s.busy)return
  const key=e.dataTransfer.getData(dataType)||dragKey()
  const where=dropAt(e);beginDrag('')
  if(e.dataTransfer.files.length)return processFile(e.dataTransfer.files[0],where)
  if(lib.has(key)&&where)add(lib.get(key),where,'free')
  else note('请切到俯视或透视角度后拖放','error')
 }
 return <main className={'workspace '+(s.desk==='edit'?'':'folded')} aria-hidden={s.desk!=='edit'}>
  <Bar3D/>
  <div className="view" ref={holder} onDragOverCapture={drag} onDragLeave={e=>{if(!holder.current?.contains(e.relatedTarget))clear()}} onDropCapture={drop}>
   <div ref={host} className={'world '+(s.plan?'conceal':'')}/>
   {s.ready&&s.plan&&s.desk==='edit'&&<PlanStage stageRef={ref}/>}
   <SideTools/>
   {!s.plan&&<><Axis/><CameraMenu/></>}
   {!s.plan&&<div className="viewLabel">
    <span className="tinyDot"/>{s.mode==='clay'?'几何白模':styles[doc().bench?.style]?.name}
    {s.tool!=='select'&&<span className="toolNow">{toolset.find(x=>x?.[0]===s.tool)?.[2]}</span>}
   </div>}
   {s.loading&&s.ready&&<div className="loading"><LoaderCircle size={15} className="spin"/>几何载入中 {s.loadedCount||0} / {s.all??'…'}</div>}
   {s.ready&&s.errors.length>0&&<button className="errors" onClick={()=>dialog('errors')}><TriangleAlert size={15}/> {s.errors.length} 件未载入 · 查看</button>}
   <div className="dropzone"><Plus size={14}/>松开放置</div>
  </div>
  <LowerTools/>
 </main>
}
function Bottom(){
 const s=useSession(),d=useEditor(x=>x.doc),active=s.lastJob
 return <footer className="status">
  <Row cls={'service '+(s.offline?'err':'')}><i className="tinyDot"/>{s.offline?'服务连接中断':'本机运行'}<Cut/><Database size={12}/>{fmt(s.total)} 条馆藏</Row>
  {s.desk==='flat'?<Row><span>{d.flat?.layers.length} 个分区</span><Cut/><span>{d.flat?.layers.reduce((v,z)=>v+z.shapes.length,0)} 个形体</span></Row>:<Row className="dims"><span>{round(d.width/d.grid.size,2)} × {round(d.height/d.grid.size,2)} 格</span><Cut/><span>{s.amount} 件可见</span><Cut/><span>{fmt(s.triangles)} 三角面</span></Row>}
  <div className="grow"/>
  {active?.state==='busy'?<button className="live" onClick={()=>results(active.id)}><LoaderCircle className="spin" size={13}/> {active.message}</button>:<span className="instructions">{s.desk==='flow'?'双击节点预览 · Ctrl S 写回织 · Ctrl Enter 发送':s.desk==='flat'?'选中后按 A 改点 · L 补线 · B 框选':s.plan?'滚轮缩放 · 空格平移':'拖空白环绕 · 右键平移 · 滚轮缩放 · Shift 多选'}</span>}
  <Cut/><Row cls="stamp" title={s.lastSaved?.id||s.autoAt}><Save size={12}/>{s.backup||'本机工程'}</Row>
 </footer>
}
function App(){
 const s=useSession()
 useEffect(()=>{
  if(!s.ready)return
  let live=true
  const end=listenForItem(async data=>{
   try{
    await reloadStock(false)
    if(!live||!lib.get(data.key)?.product)return
    const target=doc().tiles.find(t=>t.id===data.actor&&t.m3&&(t.m3.asset===data.origin||t.m3.linkedSource===data.origin))
    if(target&&data.sid===doc().bench.id){
     set({incoming:{...data,ref:data.origin,origin:target.m3.asset}})
     note('已收到实物副本。选中原件后点「换入新姿态」。')
    }else if(ui().tab==='product'){
     set({takeKey:data.key})
    }
   }catch{if(live)note('另一个窗口保存了实物，可在成品架刷新查找。')}
  })
  return ()=>{live=false;end?.()}
 },[s.ready])
 const files=type=>e=>{const f=e.target.files?.[0];e.target.value='';if(f)processFile(f)}
 useEffect(()=>{if(!s.ready)return;let query=new URLSearchParams(location.search);if(query.has('demo')||query.has('unit')||query.has('flow'))history.replaceState(null,'',location.pathname);if(query.get('demo')==='harbor')startArt('example');else if(['tower','rig'].includes(query.get('demo')))startArt(query.get('demo'));else if(query.has('unit'))openUnit(query.get('unit'),query.get('fit'));else if(query.has('flow'))openFlow(query.get('flow'),query.get('node')||'',query.get('overview')==='1')},[s.ready])
 useEffect(()=>{
  if(!s.ready)return
  if(query.has('scene')||query.has('ground')){
   const mode=query.get('scene')
   if(query.has('scene'))plan(mode==='2')
   if(mode==='salvage'){setSource({tab:'product',query:'',cat:''});note('回收区样例单独暂存，选中实物可去改装。')}
   const key=query.get('take')
   if(key&&lib.get(key)){
    set({collapseL:false,planShelf:'model'});setSource({tab:'product',query:'',cat:'',takeKey:key})
    note('已在成品架找到 '+lib.get(key).name+'，拖到需要的位置。')
   }
   if(query.has('ground'))openDeck(['new','terrain'].includes(query.get('ground')),false,query.get('ground')==='terrain')
  }else if(query.get('draw')==='empty')startArt('empty',1440,1440)
  else if(query.has('flows'))openFlow()
  else if(query.has('open'))openList()
 },[s.ready])
 useEffect(()=>{document.title=(doc().name||'三维搭景')+' · 编辑器-场景搭建'},[s.docKey,s.dirty])
 return <div className={'app '+(s.collapseL?'noLeft ':'')+(s.collapseR?'noRight':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>e.preventDefault()}>
  <Header/>
  <div className="layout">
   {s.desk==='edit'&&!s.collapseL&&(location.search.includes('pilot=1')?<Pilot><Shelf/></Pilot>:<Shelf/>)}
   <Workspace/>
   {s.desk==='edit'&&!s.collapseR&&s.ready&&<Inspector/>}
   {s.ready&&s.desk==='flow'&&<FlowStudio/>}
   {s.ready&&s.desk==='flat'&&<FlatStudio key={s.docKey}/>}
  </div>
  <Bottom/>
  <input type="file" hidden id="inputFiles" accept=".ora,.json,.dd2vtt,.uvtt,.png,.webp,.jpg,.jpeg,.glb,.obj,.vrm" onChange={files('all')}/>
  <input type="file" hidden id="modelFiles" accept=".glb,.obj,.vrm" onChange={files('mesh')}/>
  <input type="file" hidden id="imageFiles" accept=".png,.webp,.jpg,.jpeg" onChange={files('img')}/>
  {!s.ready&&<div className="splash"><img src="/brand.svg"/><h1>编辑器-场景搭建</h1><Row>{!s.offline&&<LoaderCircle size={16} className="spin"/>}{s.phase}</Row>{s.offline&&<Btn label="重试" onClick={()=>location.reload()}/>}</div>}
  {s.dialog==='flatNew'&&<FlatNew/>}
  {(s.dialog==='layDeck'||s.dialog==='newDeck')&&<Ground fresh={s.dialog==='newDeck'}/>}
  <Dialogs/>
   {s.ready&&<FittingDesk/>}
 </div>
}
const query=new URLSearchParams(location.search),route=query.get('item')
createRoot(document.getElementById('root')).render(query.has('ifx')?<IfxDesk/>:route?route==='1'?<ItemStart/>:<ItemDesk route={route}/>:query.size||location.hash?<App/>:<Lobby/>)
