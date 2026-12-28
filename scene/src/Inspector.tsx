import {openDeck} from './still/Ground'
import React,{useState,useRef,useEffect,useMemo} from 'react'
import {ListTree,Group,Ungroup,Layers,Focus,Lock,LockOpen,Trash2,Eye,EyeOff,CopyPlus,ChevronDown,ChevronRight,Box,Search,X,Minus,Plus,ArrowDownToLine,RotateCcw,Unplug,Link2,ArrowRightLeft,MousePointer2,Info,Blocks,Grid3X3,Map as MapIcon,Lightbulb,Palette,Sun,GalleryVerticalEnd,SlidersHorizontal,Camera,Image as ImageIcon,Square,Triangle,Star,Check,Undo2,PackageOpen,Aperture,Move3d,Combine,Component,ScanLine,Anchor} from 'lucide-react'
import {useEditor} from './base/store'
import {reworkLink} from './still/handoff'
import {acceptItem,ui,set,lib,es,doc,stage,bank,useSession,entry,pick,choose,view,viewMode,update,patch,metadata,ground,dialog,selection,getTiles,duplicate,remove,transform,changeBench,configure,shot,join,resetPart,releaseLegacy,openInput,plan,note,guarded} from './control'
import {Btn,Pic,Title,Row,Pill,TextField,Toggle,Select,Num,StyleChoice,Cut,fmt,Modal,ErrorLine} from './common'
import {locked,visible,readPose,meshKey,round,clamp} from './document'
import {roleLabels,familyName,styles,objectFor} from './library'
import {splitOptions} from './geometry'
import {bandLabels} from './bands'
const layerNames={terrain:'地形与房间',props:'场景物件',walls:'墙体与门',tokens:'棋子',fog:'二维迷雾'}
export function LayersDialog(){
 const d=useEditor(s=>s.doc)
 function change(k,q){update(d=>({...d,layers:{...d.layers,[k]:{...d.layers[k],...q}}}))}
 return <Modal title="地图图层" icon={Layers} cls="narrow" subtitle="地形、物件、墙体和棋子的可见性在两个视图之间共用。">
  {Object.entries(layerNames).map(([k,v])=><Row key={k} cls="layerItem space"><b>{v}</b><div className="grow"/>
   <Btn icon={d.layers[k].locked?Lock:LockOpen} title={d.layers[k].locked?'解锁图层':'锁定图层'} active={d.layers[k].locked} onClick={()=>change(k,{locked:!d.layers[k].locked})}/>
   <Btn icon={d.layers[k].visible?Eye:EyeOff} title={d.layers[k].visible?'隐藏图层':'显示图层'} onClick={()=>change(k,{visible:!d.layers[k].visible})}/>
  </Row>)}
 </Modal>
}
function SceneTree(){
 const {ids,errors,plan}=useSession(),d=useEditor(s=>s.doc)
 const [q,search]=useState(''),[filter,show]=useState(false)
 const target=useRef(null)
 const list=d.tiles.filter(t=>t.m3),current=ids.at(-1)
 const shown=list.filter(t=>!q||[t.name,t.id,meshKey(t),entry(t)?.name].join(' ').toLowerCase().includes(q.toLowerCase()))
 useEffect(()=>{target.current?.scrollIntoView({block:'nearest'})},[current,filter])
 const multi=selection(),group=multi.length>1&&!!multi[0].m3.group&&multi.every(t=>t.m3.group===multi[0].m3.group)
 return <section className="treePanel">
  <div className="treeHeading">
   <h2><ListTree size={17}/>场景层级 <span className="count">{list.length}</span></h2>
   <Row cls="tight">
    {multi.length>1&&<Btn icon={group?Ungroup:Group} title={group?'解除编组 · Ctrl G':'编组 · Ctrl G'} onClick={join}/>}
    <Btn icon={filter?X:Search} size={14} title="查找场景物件" active={filter} onClick={()=>{search('');show(!filter)}}/>
    <Btn icon={Layers} size={15} title="图层管理" onClick={()=>dialog('layers')}/>
   </Row>
  </div>
  {filter&&<div className="treeFilter"><div className="finder"><Search size={14}/><input value={q} autoFocus onChange={e=>search(e.target.value)} placeholder="在场景内查找"/></div></div>}
  <div className="tree scroll">
   {!q&&<div className={'treeRow foundation '+(!current?'treeRoot':'')}>
    <button title="场地设置" className="rowName" onClick={()=>{pick(null);set({inspect:'object'})}}><MapIcon size={15}/><span>{d.pier3d?.active?'第七栈地形':d.bench.stage==='port'?'07 号甲板':d.bench.stage==='void'?'空场地':'基础地台'}</span><small className="dim">场地</small></button>
    <Btn icon={d.layers.terrain.visible?Eye:EyeOff} title="显示或隐藏场地" onClick={()=>update(a=>({...a,layers:{...a.layers,terrain:{...a.layers.terrain,visible:!a.layers.terrain.visible}}}))}/>
   </div>}
   {shown.map(t=>{
    const on=ids.includes(t.id),missing=errors.find(x=>x.id===t.id),I=t.m3.group?Group:t.m3.joint?Unplug:entry(t)?.family==='kit'?Blocks:Box
    return <div data-row={t.id} key={t.id} ref={current===t.id?target:null} className={'treeRow '+(on?'picked ':'')+(!visible(d,t)?'faded ':'')+(missing?'unavailable':'')}>
     <button type="button" className="rowName" onClick={e=>pick(t.id,e.shiftKey||e.ctrlKey,e.altKey)} onDoubleClick={()=>view('focus')}
      title={missing?missing.message:t.name+' · Shift 多选，Alt 单选组内件，双击对焦'}><I size={15}/><span>{t.name}</span></button>
     <Btn icon={locked(d,t)?Lock:LockOpen} title={(locked(d,t)?'解锁 ':'锁定 ')+t.name} cls={locked(d,t)?'':'hover'} disabled={!!d.layers[t.layer].locked} onClick={()=>metadata({lock:!t.m3.lock},[t.id])}/>
     <Btn icon={t.m3.hidden?EyeOff:Eye} title={(t.m3.hidden?'显示 ':'隐藏 ')+t.name} onClick={()=>metadata({hidden:!t.m3.hidden},[t.id])}/>
    </div>
   })}
   {!shown.length&&<div className="treeEmpty">{q?'未找到场景物件':'拖入一个模型开始搭建'}</div>}
  </div>
 </section>
}
const axisLabels={x:'左右 X',y:'高度 Y',z:'前后 Z',yaw:'朝向',tilt:'俯仰',roll:'侧倾',sx:'缩放 X',sy:'缩放 Y',sz:'缩放 Z'}
function Coordinates({t,disabled}){
 const a=selection(),last=a.filter(v=>!locked(doc(),v)).at(-1)||t
 const p=readPose(doc(),last)
 function row(arr,lo,hi,step,angle=false){
  return <div className="vector">{arr.map((k,i)=>
    <Num key={k} title={axisLabels[k]} value={p[k]} min={lo} max={hi} step={step} label={angle?['向','俯','侧'][i]:['X','Y','Z'][i]} unit={angle?'°':''}
      disabled={disabled} cls={angle?'':'xyz'+i} change={v=>transform({[k]:v})}/>
  )}</div>
 }
 return <div className="coords">
  <div className="cap"><span>位置</span><small>格 · Y 向上</small></div>
  {row(['x','y','z'],-1800,1800,.1)}
  <div className="cap"><span>旋转</span><button title="重置旋转" disabled={disabled} onClick={()=>transform({yaw:0,tilt:0,roll:0})}><RotateCcw size={12}/></button></div>
  {row(['yaw','tilt','roll'],-3600,3600,5,true)}
  <div className="cap"><span>沿轴缩放</span><button title="重置为原比例" disabled={disabled} onClick={()=>transform({sx:1,sy:1,sz:1})}><RotateCcw size={12}/></button></div>
  {row(['sx','sy','sz'],.005,100,.05)}
  <Row cls="sizeSetting"><span>等比尺寸</span><Num title="等比尺寸" value={p.w} min={.001} max={600} step={.1} unit="格" disabled={disabled} change={v=>transform({w:v})}/>
   <Btn icon={Minus} title="整体缩小 10%" disabled={disabled} onClick={()=>transform({w:p.w/1.1})}/>
   <Btn icon={Plus} title="整体放大 10%" disabled={disabled} onClick={()=>transform({w:p.w*1.1})}/>
  </Row>
 </div>
}
function ObjectPanel({t}){
 const incoming=useSession(s=>s.incoming)
 const active=selection(),m=t.m3,multi=active.length>1,material=entry(t),disabled=active.every(x=>locked(doc(),x))
 const [allLocked,member]=[disabled,!!m.group]
 const grouped=multi&&m.group&&active.every(t=>t.m3.group===m.group)
 const available=useMemo(()=>!multi&&objectFor(meshKey(t))?splitOptions(t,lib):[],[t,multi])
 return <>
  <Row cls="focusItem">
   {material?<button className="miniPic" onClick={()=>dialog('details',{item:material})} title="查看来源"><Pic item={material} key={material.key}/></button>:<Box size={18}/>}
   <div className="grow">
    {multi?<b>选中 {active.length} 件{grouped?' · 已编组':''}</b>:<TextField cls="rename" title="物件名称" value={t.name} disabled={disabled} change={v=>patch(t.id,s=>({...s,name:v}))}/>}
    <small>{multi?'以最后选中件显示数值':m.joint?'独立拆件 · 保留原位':material?familyName[material.family]+' · '+material.kind:'来源失联'}</small>
   </div>
   <Btn icon={Focus} size={16} title="对焦 · F" onClick={()=>view('focus')}/>
  </Row>
  {!multi&&material?.product&&<div className="sdReturn">
   <a href={reworkLink(t,doc().bench.id)} target="_blank" rel="noopener"><PackageOpen size={15}/>在实物台改装副本 ↗</a>
   {incoming?.actor===t.id&&incoming?.origin===m.asset&&incoming?.sid===doc().bench.id&&<button disabled={disabled} title="沿用原装配坐标和比例，可撤销" onClick={()=>acceptItem(t,incoming)}>换入新姿态</button>}
  </div>}
  <Row cls="toolsInsp">
   <Btn icon={CopyPlus} label="复制" title="复制所选 · Ctrl D" onClick={duplicate}/>
   <Btn icon={allLocked?Lock:LockOpen} label={allLocked?'解锁':'锁定'} onClick={()=>metadata({lock:!allLocked})}/>
   <Btn icon={m.hidden?EyeOff:Eye} title="显示 / 隐藏" onClick={()=>metadata({hidden:!m.hidden})}/>
   <Btn icon={Trash2} title="删除所选 · Delete" cls="danger" onClick={remove} disabled={disabled}/>
  </Row>
  {active.some(v=>locked(doc(),v))&&<p className="warningText">锁定件不会跟随编辑。</p>}
  <Coordinates key={t.id} t={t} disabled={disabled}/>
  <div className="toolsGrid">
   <Btn icon={ArrowDownToLine} label="落地" title="将最低点对齐脚下地形" disabled={disabled} onClick={()=>ground()}/>
   <Btn icon={Grid3X3} label="对格心" title="对齐原版地图格心" disabled={disabled} onClick={()=>ground('center')}/>
   {multi&&<>
    <Btn icon={grouped?Ungroup:Group} label={grouped?'解组':'编组'} onClick={join}/>
    <Btn icon={GalleryVerticalEnd} label="叠放" title="其他件落在首选件顶面中央" onClick={()=>ground('stack')}/>
   </>}
   {!multi&&<>
    {available.length>0&&<Btn cls="pale" icon={Unplug} label="原位拆件" disabled={disabled} onClick={()=>dialog('split')}/>}
    {m.joint&&<>
     <Btn icon={Anchor} label="回原位" onClick={()=>resetPart(t)}/>
     <Btn icon={Combine} label="合回母件" onClick={()=>resetPart(t,true)}/>
    </>}
    {!m.joint&&!m.omit?.length&&<Btn icon={ArrowRightLeft} label="替换…" disabled={disabled} onClick={()=>dialog('swap',{item:t})}/>}
    {m.legacy&&<Btn icon={Unplug} label="还原图标" onClick={()=>releaseLegacy(t)}/>}
    {material&&<Btn icon={Info} label="查原件" onClick={()=>dialog('details',{item:material})}/>}
   </>}
  </div>
  {t.m3.omit?.length>0&&!multi&&<div className="note">已从此件取出 {t.m3.omit.length} 个网格。</div>}
 </>
}
function MapPanel({selected}){
 const d=doc(),id=selected,object=d.tiles.find(t=>t.id===id&&!t.m3),room=d.rooms.find(x=>x.id===id),wall=d.walls.find(x=>x.id===id),token=d.tokens.find(x=>x.id===id)
 const one=(kind,p)=>update(d=>({...d,[kind]:d[kind].map(s=>s.id===id?{...s,...p}:s)}))
 if(object)return <>
  <Title icon={ImageIcon}>平面图标</Title>
  <div className="legacy"><img src={object.url} alt=""/><div>{object.name}<small>{object.assetId}</small></div></div>
  {object.layer==='props'?<Btn cls="prime full" icon={Link2} label="绑定三维件" onClick={()=>dialog('swap',{item:object})}/>:<div className="note">地形贴图只用作平面参考。</div>}
  <p className="note">保留原画布上的图标和坐标，三维中按图标占地放置模型。</p>
 </>
 if(room)return <>
  <Title icon={Square}>房间与高台</Title><Row cls="line space"><span>台面标高</span><Num title="房间标高" min={0} max={50} unit="格" value={room.rise??0} change={v=>one('rooms',{rise:v})}/></Row>
  <TextField title="房间标记" value={room.label||''} placeholder="房间标记" change={v=>one('rooms',{label:v})}/>
 </>
 if(wall)return <>
  <Title>墙与门</Title><Select title="种类" value={wall.kind} choices={{wall:'墙体',door:'门'}} on={kind=>one('walls',{kind})}/>
  {wall.kind!=='door'?<Row cls="line space"><span>墙体高度</span><Num title="墙体高度" min={.04} max={60} unit="格" value={wall.rise||1.5} change={v=>one('walls',{rise:v})}/></Row>:<Toggle label="关门" on={v=>one('walls',{closed:v,blocksSight:v,blocksMovement:v})} value={wall.closed}/>}
 </>
 if(token)return <>
  <Title>棋子</Title>
  <TextField title="棋子标记" value={token.label||''} change={label=>one('tokens',{label})}/>
  <Row cls="line space"><span>半径</span><Num title="棋子半径" min={.05} max={12} value={token.radius/d.grid.size} unit="格" change={v=>one('tokens',{radius:v*d.grid.size})}/></Row>
 </>
 return <>
  <Title icon={MapIcon}>地图画布</Title>
  <div className="note">{d.width} × {d.height} px · {d.grid.size} px / 格</div>
  <Toggle label="显示网格" value={d.grid.visible} on={v=>update(q=>({...q,grid:{...q.grid,visible:v}}))}/>
  <Toggle label="显示二维迷雾" value={d.fog.enabled} on={v=>update(q=>({...q,fog:{...q.fog,enabled:v}}))}/>
  <Row cls="line space"><span>底图透明度</span><Num value={d.backgroundOpacity*100} min={0} max={100} unit="%" title="底图透明度" change={v=>update(q=>({...q,backgroundOpacity:v/100}))}/></Row>
  <Btn icon={ImageIcon} cls="full" label="选择平面底图…" onClick={()=>openInput('imageFiles')}/>
  <p className="note">点平面道具绑定三维件。框选房间后可调标高，画墙时按 Enter 结束。</p>
 </>
}


function ScenePanel(){
 const s=useSession(),d=doc(),b=d.bench
 return <>
  <Title icon={MapIcon} action={<Btn icon={Layers} title="图层管理" onClick={()=>dialog('layers')}/>}>场地设置</Title>
  <Row cls="line space"><span>地图范围</span><b>{round(d.width/d.grid.size,2)} × {round(d.height/d.grid.size,2)} 格</b></Row>
  <Row cls="line space"><span>底座</span><Select title="场地底座" value={d.pier3d?.active?'quay':b.stage} choices={{...((b.stage==='port'||d.width/d.grid.size===16&&d.height/d.grid.size===11)?{port:'07 号甲板'}:{}),...(d.pier3d?{quay:'第七栈'}:{}),slab:'平整地台',void:'无底座'}}
    on={k=>update(q=>({...q,bench:{...q.bench,stage:k},pier3d:q.pier3d?{...q.pier3d,active:k==='quay'}:undefined}))}/></Row>
  <button className="gdAlways" style={{width:'100%',margin:'5px 0',justifyContent:'center'}} onClick={()=>openDeck(false,false,true)}><Layers size={15}/>编辑地块 · 水域与桥</button>
  <button className="gdAlways"  style={{width:'100%',margin:'5px 0',justifyContent:'center'}} onClick={()=>openDeck(false,true)}><Palette size={15}/>自定义地板 · 颜色与贴图</button>
  <Toggle label="辅助网格"  value={s.grid} on={v=>configure({grid:v},true)}/>
  <Toggle label="实时投影" value={s.cast} on={v=>configure({cast:v},true)}/>
  <div className="sectionLine"/>
  <Title icon={Palette} action={<button className="link" onClick={()=>set({inspect:'style'})}>调光</button>}>统一材质</Title>
  <StyleChoice compact/>
  <div className="sectionLine"/>
  <Btn icon={Camera} label="保存当前机位" cls="full" onClick={shot}/>
  {b.shots.length>0&&<button className="link smallAction" onClick={()=>set({inspect:'camera'})}>查看工程机位 · {b.shots.length}</button>}
 </>
}
function Colors({t}){
 const s=useSession(),d=doc(),b=d.bench,m=t?.m3,model=t&&bank?.loaded.get(meshKey(t))
 const off=selection().every(x=>locked(d,x))
 const supports=model?.parts?.length===1&&model.tris<220000
 const onPatch=q=>{metadata(q);viewMode('paint')}
 return <>
  {m&&<>
   <Title icon={Box}>{selection().length>1?'选中物件 · '+selection().length:t.name}</Title>
   <Row cls="line space"><span>用料</span><Select title="物件材质" disabled={off} value={m.role||'auto'} choices={roleLabels} on={role=>onPatch({role})}/></Row>
   {supports&&selection().length===1&&<>
    <Row cls="line space"><span>几何分区</span><Select title="按高度分区涂装" disabled={off} value={m.bands||'none'} choices={bandLabels} on={bands=>onPatch({bands})}/></Row>
    {m.bands&&m.bands!=='none'&&<>
     <Row cls="line space"><span>色带材质</span><Select title="色带材质" disabled={off} value={m.accent||'trim'} choices={{trim:'包边',oxide:'涂装',base:'主体',black:'暗部',rail:'钢架',light:'灯光'}} on={accent=>onPatch({accent})}/></Row>
     {m.bands==='line'&&<Row cls="line space">
      <Num label="高" title="色带中心高度" min={0} max={100} unit="%" value={(m.bandPos??.5)*100} change={v=>onPatch({bandPos:v/100})}/>
      <Num label="宽" title="色带宽度" min={.5} max={100} unit="%" value={(m.bandWidth??.12)*100} change={v=>onPatch({bandWidth:v/100})}/>
     </Row>}
    </>}
   </>}
   <div className="sectionLine"/>
  </>}
  <Title icon={Palette}>全场材质</Title>
  <StyleChoice compact/>
  <div className="sectionLine"/>
  <Title icon={Sun}>全场光照</Title>
  <Row cls="line space"><span>主光方位</span><Num value={b.azimuth} min={-180} max={180} step={5} unit="°" title="主光方位" change={v=>changeBench({azimuth:v})}/></Row>
  <input type="range" aria-label="主光方位滑块" min="-180" max="180" defaultValue={b.azimuth} key={b.azimuth}
    onInput={e=>{const q={...d,bench:{...b,azimuth:+e.currentTarget.value}};stage.illum.adjust(q,stage.style,s.cast);stage.redraw(true)}}
    onKeyUp={e=>changeBench({azimuth:+e.currentTarget.value})} onPointerUp={e=>changeBench({azimuth:+e.currentTarget.value})}/>
  <Row cls="line space"><span>光照强度</span><Num title="光照强度" min={.2} max={4} step={.1} value={b.power} unit="×" change={v=>changeBench({power:v})}/></Row>
  <Toggle label="实时投影" value={s.cast} on={v=>configure({cast:v},true)}/>
  <Toggle label="离线渲染表面磨耗" value={b.finish} on={finish=>changeBench({finish})}/>
  <p className="note">材质与灯光全场共用。磨耗按世界坐标计算，离线图中可见。</p>
 </>
}
function Shots(){
 const s=useSession(),d=doc(),b=d.bench,shots=b.shots
 return <>
  <Title icon={Aperture}>相机</Title>
  <Row cls="line space"><span>投影</span><Select title="相机投影" value={s.cam.type} choices={{perspective:'透视',ortho:'正交'}} on={()=>view('swap')}/></Row>
  {s.cam.type==='perspective'&&<Row cls="line space"><span>纵向视角</span><Num value={s.cam.fov||34} title="纵向视角" min={8} max={96} step={1} unit="°" change={fov=>stage.apply({...stage.capture(),fov})}/></Row>}
  <div className="toolsGrid">{Object.entries({home:'初始',iso:'等距',top:'顶视',north:'正面',side:'侧面',frame:'全景'}).map(([cmd,name])=><Btn label={name} key={cmd} onClick={()=>view(cmd)}/>)}</div>
  <div className="sectionLine"/>
  <Title icon={Camera} action={<small>{shots.length} / 15</small>}>工程机位</Title>
  <Btn cls="prime full" icon={Plus} label="保存当前机位" onClick={shot} disabled={shots.length>=15}/>
  <div className="shotlist">{shots.map((q,i)=><Row key={q.id||i} cls="shot">
   <Btn icon={Camera} title={'恢复 '+q.name} onClick={()=>view(q)}/>
   <TextField value={q.name} title="机位名称" change={name=>changeBench({shots:shots.map(a=>a===q?{...q,name}:a)})}/>
   <Btn icon={Trash2} title="移除机位" onClick={()=>changeBench({shots:shots.filter(a=>a!==q)})}/>
  </Row>)}</div>
 </>
}
export function Inspector(){
 const d=useEditor(s=>s.doc),selected=useEditor(s=>s.selectedId)
 const s=useSession(),t=selection().at(-1)
 const body=useRef(null)
 useEffect(()=>{if(body.current)body.current.scrollTop=0},[t?.id,s.inspect,s.plan])
 return <aside className="right">
  <SceneTree/>
  <div className="propertyTabs">
   {[['object',t?'物件':s.plan?'地图':'场地',SlidersHorizontal],['style','材质',Palette],['camera','机位',Camera]].map(([k,label,I])=>
    <button key={k} className={s.inspect===k?'selected':''} onClick={()=>{if(k!=='object'&&s.plan)plan(false);set({inspect:k})}}><I size={14}/>{label}</button>
   )}
  </div>
  <section className="inspector scroll" ref={body}>
   {s.inspect==='camera'?<Shots/>:s.inspect==='style'?<Colors t={t}/>:t?<ObjectPanel t={t}/>:s.plan?<MapPanel selected={selected}/>:<ScenePanel/>}
  </section>
 </aside>
}
