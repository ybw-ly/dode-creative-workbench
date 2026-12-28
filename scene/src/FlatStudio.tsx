import React,{useState,useMemo,useEffect,useRef} from 'react'
import {Map as MapIcon,Box,Layers,PanelsTopLeft,PanelRight,PanelLeft,Blocks,ChevronUp,ChevronDown,Eye,EyeOff,Lock,LockOpen,Palette,Aperture,Sun,Paintbrush,MousePointer2,Scan,Plus,Settings2,Boxes,MoreHorizontal,Trash2,Copy,LayoutGrid,Image as ImageIcon,Upload,Search,PenLine,PenTool,RefreshCw,Check,CornerDownRight,SplitSquareHorizontal,FilePlus2,SquareDashed,ArrowRight,SlidersHorizontal,Table2,Undo,Download,Shapes,GitBranch,X,Maximize,CheckCircle2,ScanLine,Shield,MoveVertical,AlertTriangle,GripVertical,ArrowDownUp,Orbit,Group} from 'lucide-react'
import {useEditor} from './base/store'
import {useSession,ui,set,es,doc,note,guarded,close,dialog,plan,loadProject,openInput,warn} from './control'
import {Btn,Cut,Row,Pill,Modal,Title,TextField,Select,Toggle,Num,fmt,ErrorLine} from './common'
import {ink,useInk,mark,art,selectedZone,selectedBlock,chooseZone,loadParts,loadMaps,insert,startArt,changeZone,changeShape,changeArt,stepOrder,newZone,removeZone,duplicateZone,duplicateShape,removeShape,renderZone,exportFlat,transfer,showFlat} from './flat'
import {HingeControls} from './Hinges'
import {UnitShelf} from './UnitShelf'
import {ShapeTree} from './Relations'
import {ModuleControls} from './Module'
import {Drawing,dpath,zColor,flatDrag,linesOf} from './Drawing'
import {mats,clamp,rnd,palettes} from './block'
const levels=['精细','适中','简练','大形']
const stages=[['gray','灰形',Layers],['zones','分区',LayoutGrid],['paint','渲染',Sun],['split','对照',SplitSquareHorizontal]]
function ranges(n){return n.filter(Boolean).map(a=>a.join(' ')).join(' ')}
export function FlatNew(){
 const [dims,size]=useState([1600,900])
 const d=doc()
 return <Modal title="二维灰形分区" icon={Layers} cls="flatPrompt" subtitle="由后往前叠放形体。保留必要的结构线，定好明度，再决定哪些区上材质。" footer={<>
  <Btn label="返回" onClick={close}/><div className="grow"/>
  <Btn label="独立新工程" icon={FilePlus2} onClick={()=>startArt('empty',...dims)}/>
  {!d.flat&&<Btn label="在本场景建画板" cls="prime" icon={Plus} onClick={()=>startArt('blank',...dims)}/>}
 </>}>
  <button className="heroExample" data-example="harbor" onClick={()=>startArt('example')}>
   <img src="/kit/example-harbor.png" alt="钟楼 · 左灰形右成图"/>
   <div><b>钟楼</b><span>12 区 · 从结构灰稿开始</span><span>打开独立示例 <ArrowRight size={14}/></span></div>
  </button>
  <button className="towerExample" data-example="tower" onClick={()=>startArt('tower')}><img src="/kit/example-tower.png" alt=""/><div><b>结构习作 · 七号钟楼</b><span>改墙角、叠楼层、联动窗格 <ArrowRight size={14}/></span></div></button>
  <button className="towerExample" data-example="rig" onClick={()=>startArt('rig')}><img src="/kit/example-rig.png" alt="机械构造体"/><div><b>拾铃使 · 关节构造体</b><span>转肩轴，让整条前肢跟随</span></div></button>
  <Title>空白画板</Title>
  <Row cls="flatDims">
   <Num label="宽" value={dims[0]} change={x=>size([Math.min(Math.floor(5500000/dims[1]),Math.round(x)),dims[1]])} min={128} max={3200} unit="px"/>
   <Num label="高" value={dims[1]} change={y=>size([dims[0],Math.min(Math.floor(5500000/dims[0]),Math.round(y))])} min={128} max={2400} unit="px"/>
   <Select title="常用尺寸" value={dims.join('×')} choices={{'1600×900':'横景 16∶9','1600×1200':'场景 4∶3','1200×1200':'单件 1∶1','900×1440':'立绘 5∶8',[dims.join('×')]:dims.join(' × ')}} on={v=>size(v.split('×').map(Number))}/>
  </Row>
  {(d.tiles.length+d.rooms.length+d.walls.length+d.tokens.length)>0&&<div className="mapTrace">
   <Row cls="space"><b>从「{d.name}」取形</b><Btn label="按地图分层" cls="pale" icon={MapIcon} onClick={()=>startArt('trace')}/></Row>
   <p className="note">读取地图格位、道具、房间、墙与棋子。无透明图的三维件按占地矩形处理。{d.flat?'这会替换当前二维画板，可撤销。':'保留地图和三维摆放。'}</p>
  </div>}
 </Modal>
}
function Slider({val,min=0,max=1,step=.01,on,label,unit='%',off=false}){
 const [n,b]=useState(val)
 useEffect(()=>b(val),[val])
 const finish=e=>{const a=+e.currentTarget.value;if(a!==val)on(a)}
 return <label className="knob"><span>{label}</span><input type="range" aria-label={label} min={min} max={max} step={step} disabled={off} value={n}
  onChange={e=>b(+e.target.value)} onBlur={e=>{if(+e.target.value!==val)finish(e)}} onPointerUp={finish} onKeyUp={finish}/>
  <span>{unit==='%'?Math.round(n*100):+n.toFixed(2)}{unit}</span></label>
}
function Zones({l,c,o}){
 let i=o.layers.indexOf(l),off=l.lock
 return <div className="zoneBox">
  <div className="zoneHead">
   <Row><Layers size={16}/><h2>分区</h2><span className="count">{o.layers.length}</span></Row>
   <Row cls="tight">
    <Btn title="新建分区" icon={Plus} onClick={()=>newZone()}/>
    <Btn title="复制分区" icon={Copy} onClick={duplicateZone}/>
    <Btn title="分区向前" icon={ChevronUp} disabled={off||i===o.layers.length-1} onClick={()=>stepOrder(false,1)}/>
    <Btn title="分区向后" icon={ChevronDown} disabled={off||!i} onClick={()=>stepOrder(false,-1)}/>
    <Btn title="删除分区" icon={Trash2} cls="danger" disabled={off||o.layers.length===1} onClick={removeZone}/>
   </Row>
  </div>
  <div className="zonesList scroll">
   {o.layers.map((z,i)=><div key={z.id} className={'zrow '+(z===l?'sel ':'')+(z.hidden?'muted':'')} data-zone={z.id}>
    <Btn title={(z.hidden?'显示':'隐藏')+'分区 · '+z.name} size={14} icon={z.hidden?EyeOff:Eye} onClick={()=>changeZone({hidden:!z.hidden},z)}/>
    <button onClick={()=>chooseZone(z.id)} className="zoneName" title={z.name+' · '+z.shapes.length+' 块'+(z.print?z.stale?' · 参数有变化':z.partial?' · 局部底片':' · 已渲染':' · 灰形')}>
     <i style={{background:c.mode==='zones'?zColor(i):'rgb('+[z.gray,z.gray,z.gray].join(',')+')'}}/>
     <span>{z.name}</span><em className={z.print?z.stale?'obsolete':z.partial?'partial':'printed':''}>{z.shapes.length}</em>
    </button>
    <Btn title={(z.lock?'解锁':'锁定')+'分区 · '+z.name} size={13} active={z.lock} icon={z.lock?Lock:LockOpen} onClick={()=>changeZone({lock:!z.lock},z)}/>
   </div>).reverse()}
  </div>
 </div>
}
function Sources({l,c}){
 const input=useRef(null)
 useEffect(()=>{
  loadParts().catch(warn);loadMaps().catch(warn)
 },[])
 const tile=c.side==='map',inside=c.side==='list'
 const list=useMemo(()=>tile?(c.maps?.images||[]).map((r,i)=>({...r,key:'tile:'+i,index:i,cat:r.category})):c.pieces,[tile,c.maps,c.pieces])
 const cats=useMemo(()=>Object.fromEntries(Array.from(new Set(list.map(v=>v.cat))).map(v=>[v,v])),[list])
 const filtered=useMemo(()=>{
  const terms=c.query.trim().toLowerCase().split(/\s+/)
  return list.filter(it=>(!c.cat||it.cat===c.cat)&&terms.every(w=>[it.name,it.cat,it.source,it.group,it.id,(it.tags||[]).join(' ')].join(' ').toLowerCase().includes(w)))
 },[list,c.query,c.cat])
 function switchTo(side){mark({side,cat:'',query:'',n:54})}
 return <div className="inkSources">
  <Row cls="seg">
   <Btn label="画册" title="图片目录 灰形" active={c.side==='parts'} onClick={()=>switchTo('parts')}/>
   <Btn label="平面件" title="原工坊平面件" active={tile} onClick={()=>switchTo('map')}/>
   <Btn title="我的结构件" label="结构件" active={c.side==='units'} onClick={()=>switchTo('units')}/>
   <Btn title="本区形体" label="本区" active={inside} onClick={()=>switchTo('list')}/>
  </Row>
  {c.side==='units'?<UnitShelf c={c}/>:inside?<ShapeTree key={l.id} l={l} c={c}/>:<>
   <div className="srcSearch"><Search size={15}/><input title="搜索灰形" placeholder={tile?'搜索道具或英文名':'塔、冠、自定义…'} value={c.query} onChange={e=>mark({query:e.target.value,n:54})}/>
    {c.query&&<Btn icon={X} size={14} title="清空灰形搜索" onClick={()=>mark({query:'',n:54})}/>}
   </div>
   <Row cls="srcCats"><Select title="灰形分类" value={c.cat} choices={{'':'全部 · '+fmt(list.length),...cats}} on={cat=>mark({cat,n:54})}/>
    <Select title="入场轮廓精度" value={c.level} choices={Object.fromEntries(levels.map((v,i)=>[i,v]))} on={v=>mark({level:+v})}/></Row>
   <div className="scroll srcList" key={c.cat+c.side+c.query} onScroll={e=>{let n=e.currentTarget;if(n.scrollTop+n.clientHeight>n.scrollHeight-95&&filtered.length>c.n)mark({n:c.n+48})}}>
    {!filtered.length&&<p className="note">{list.length?'没有匹配的灰形':'正在提取轮廓…'}</p>}
    {filtered.slice(0,c.n).map(x=><button key={x.key} draggable onDragStart={e=>{e.dataTransfer.setData(flatDrag,x.key);e.dataTransfer.effectAllowed='copy'}}
     title={x.name+' · '+(tile?x.category:'画册 '+x.issue+' / P'+x.page)+' · 拖入或点击放置'} onClick={()=>insert(x)} data-src={x.key}>
     <div>{tile?<img loading="lazy" draggable={false} src={x.url}/>:<svg viewBox="-0.04 -0.04 1.08 1.08" style={{aspectRatio:x.width/x.height}} preserveAspectRatio="none"><path d={dpath(x.rings[c.level])} fill="#b7c3c7"/>
       <path d={x.lines.slice(0,15).map(p=>'M'+p.join(' ')).join(' ')} fill="none" stroke="#48555f" strokeWidth=".012"/></svg>}</div>
     <span>{x.name}</span>
    </button>)}
    {c.n<filtered.length&&<button className="moreTiles" onClick={()=>mark({n:c.n+54})}>更多 · {fmt(filtered.length)}</button>}
   </div>
  </>}
  <Row cls="importInk">
   <input hidden ref={input} type="file" accept=".png,.webp,.jpg,.jpeg" onChange={e=>{const f=e.target.files[0];e.target.value='';if(f)insert(f)}}/>
   <Btn icon={Upload} label="从图提形" title="从透明图或明度图提形" onClick={()=>input.current.click()}/>
   <Num label="阈值" title="轮廓阈值 · 80 为自动明度" value={c.threshold} min={0} max={254} step={1} change={v=>mark({threshold:Math.round(v)})}/>
  </Row>
 </div>
}


function Props({l,c,o,item}){
 const off=!!l.lock
 const ready=!off&&!l.hidden&&l.shapes.length>0
 const enabled=o.showLines,region=c.region
 function scene(p,repaint=true){
  changeArt({...p,...(repaint?{layers:o.layers.map(z=>z.print&&!z.lock?{...z,stale:true}:z)}:{})})
 }
 const cp=patch=>changeShape(patch,item,l),cz=patch=>changeZone(patch,l)
 let v=item?.variants,active=item&&linesOf(item,l,o)
 const info=o.proof,selectedInfo=info?.proof?.find(a=>a.id===l.id)
 const pos=item?l.shapes.indexOf(item):0
 return <aside className="right fProps">
  <div className="zTitle"><Row>{off?<Lock size={16}/>:<Layers size={16}/>}<TextField key={l.id} title="分区名称" value={l.name} max={32} disabled={off} change={name=>cz({name})}/>
  <Btn title="画板与示例" icon={FilePlus2} onClick={()=>dialog('flatNew')}/></Row></div>
  <div className="scroll fIns">
   {!!o.lost&&<ErrorLine>未找到 {o.lost} 个外部底片，已保留灰形。可重新渲染或打开原工坊 ORA。</ErrorLine>}
   {o.traced&&<p className="traceInfo">地图取形 · {o.traced.extracted} 件轮廓，{o.traced.fallback} 件按占地框</p>}
   {(!item||item.graph)&&<ModuleControls {...{l,c,o,item}}/>}
   {!item?.graph&&['faces','classified','mono'].includes(c.mode)&&<FacePanel {...{l,c,o,item}}/>}
   {item&&!item.graph&&!item.cut&&<HingeControls key={'joint_'+item.id} {...{l,c,item}}/>}
   {item&&!item.fit&&<section className="shapeProp" key={item.id}>
    <Row cls="space"><Title icon={Shapes}>形体</Title><Row cls="tight">
     <Btn active={c.tool==='points'} title="改点" icon={GitBranch} disabled={off||!!item.graph} onClick={()=>mark({tool:c.tool==='points'?'select':'points',mode:'gray'})}/>
     <Btn disabled={off||pos===l.shapes.length-1} title="形体向前" icon={ChevronUp} onClick={()=>stepOrder(true,1)}/>
     <Btn disabled={off||pos===0} title="形体向后" icon={ChevronDown} onClick={()=>stepOrder(true,-1)}/>
     <Btn disabled={off} title="复制形体" icon={Copy} onClick={duplicateShape}/>
     <Btn disabled={off} title="删除形体" cls="danger" icon={Trash2} onClick={removeShape}/>
     <Btn title="取消选择" icon={X} onClick={()=>mark({shape:'',tool:'select'})}/>
    </Row></Row>
    <Row><TextField title="形体名称" value={item.name} max={54} disabled={off} change={name=>cp({name})}/>
     <Select title="形体运算" value={item.cut?'cut':'add'} choices={{add:'相加',cut:'扣除'}} disabled={off||!!item.graph} on={v=>cp({cut:v==='cut'})}/></Row>
    <div className="fg2">
     {[['cx','中心 X',-20000,20000],['cy','中心 Y',-20000,20000],['w','宽',.2,15000],['h','高',.2,15000],['rot','转角',-360,360],['v','灰差',-255,255]].map(([key,name,min,max])=>
      <Num value={item[key]} label={name} key={key} title={'形体'+name} min={min} max={max} step={1} unit={key==='rot'?'°':''} disabled={off||key==='h'&&!!item.graph} change={x=>cp({[key]:x})}/>)}
    </div>
    <Row cls="fgrow">
     <Select title="形体材质" value={item.mat} choices={{inherit:'随分区',...mats}} disabled={off||item.cut} on={mat=>cp({mat})}/>
     <Select title="挪到其他分区" value="" choices={{'':'移到分区…',...Object.fromEntries(o.layers.filter(z=>z!==l&&!z.lock).map(z=>[z.id,z.name]))}} disabled={off} on={id=>id&&transfer(id)}/>
    </Row>
    {v&&<>
     <Row cls="space structLabel"><span>轮廓 · {fmt(item.pts.reduce((a,q)=>a+q.length/2,0))} 点{item.edited?' · 手修':''}</span><small>重选会复位</small></Row>
     <Row cls="seg level">{levels.map((label,i)=><Btn key={i} disabled={off} active={item.level===i&&!item.edited} label={label} onClick={()=>{cp({level:i,pts:v[i],edited:false});mark({mode:'gray'})}}/>)}</Row>
    </>}
    {!item.cut&&<>
     <Slider label="单件内线" val={item.line??l.line??o.lines??.5} on={line=>cp({line})} off={off}/>
     <Row cls="space">
      <small>保留 {active.length} 条 · 手补 {item.strokes?.length||0}</small>
      <Row cls="tight">
       <Btn title="补线" icon={PenLine} active={c.tool==='line'} disabled={off} onClick={()=>{mark({mode:'gray',tool:c.tool==='line'?'select':'line'});if(!enabled)scene({showLines:true},false)}}/>
       <Btn title="删最后一条手补线" icon={Undo} disabled={off||!item.strokes?.length} onClick={()=>cp({strokes:item.strokes.slice(0,-1)})}/>
       <Btn title="恢复分区线量" icon={RefreshCw} disabled={off||item.line==null} onClick={()=>cp({line:undefined})}/>
      </Row>
     </Row>
    </>}
    {!!item.source&&<div className="inkSrc" title={(item.source.origin||'')+'\n'+(item.source.rights||'')}>
     {item.source.issue?'图片目录 '+item.source.issue+' · P'+item.source.page+' · ':''}{item.source.source} {item.source.method}
    </div>}
   </section>}
   {!['faces','classified','mono'].includes(c.mode)&&item&&!item.graph&&<FacePanel {...{l,c,o,item}}/>}
   <section>
    <Title icon={SlidersHorizontal} action={l.print?<span className={l.stale?'warnTint':'okTint'}>{l.stale?'待重绘':l.partial?'局部底片':'底片已保留'}</span>:<small>灰形 · {l.shapes.length} 块</small>}>本区</Title>
    <Slider label="基础灰度" val={l.gray} min={0} max={255} step={1} unit="" off={off} on={gray=>cz({gray})}/>
    <Slider label="不透明度" val={l.opacity} off={off} on={opacity=>cz({opacity})}/>
    <Row cls="fgrow"><Select title="分区材质" value={l.mat} choices={mats} disabled={off} on={mat=>cz({mat})}/>
     <Select title="分区配色" value={l.style||''} choices={{'':'跟随全场',...palettes}} disabled={off} on={style=>cz({style})}/></Row>
    <Slider label="材质细节" val={l.detail} max={2} step={.05} off={off} on={detail=>cz({detail})}/>
    <Row cls="seedLine">
     <Num title="分区随机种子" label="种子" value={l.seed} min={0} max={1000000000} step={1} disabled={off} change={x=>cz({seed:Math.round(x)})}/>
     <Btn icon={RefreshCw} title="改变本区纹理排列" disabled={off} onClick={()=>cz({seed:(l.seed+1)%1000000000})}/>
     <Btn title="清除本区底片，保留灰形" label="退回灰形" disabled={off||!l.print} onClick={()=>cz({print:undefined,stale:false,partial:false})}/>
    </Row>
   </section>
   <section>
    <Title icon={PenLine} action={<Btn label={enabled?'已显示':'已隐藏'} active={enabled} icon={enabled?Eye:EyeOff} title="显示或隐藏结构线" onClick={()=>scene({showLines:!enabled},false)}/>}>结构线</Title>
    <Slider label="本区线量" val={l.line??o.lines??.5} on={line=>cz({line})} off={off}/>
    <Slider label="本区线深" val={l.ink??o.ink??.54} on={ink=>cz({ink})} off={off}/>
    <Slider label="全场线宽" val={o.weight??1.3} min={.5} max={4} step={.1} unit=" px" on={weight=>scene({weight})}/>
    <Row cls="space">
     <Toggle label="描外边" value={o.edges} on={v=>scene({edges:v},false)}/>
     <Toggle label="渲染留线" value={o.printLines} on={v=>scene({printLines:v})}/>
    </Row>
   </section>
   <section>
    <Title icon={Palette}>统一渲染</Title>
    <Row cls="scenePal">
     <Select title="全场配色" value={o.style} choices={palettes} on={style=>scene({style})}/>
     <Num title="光向" label="光向" value={o.angle} min={-360} max={360} step={5} unit="°" change={angle=>scene({angle})}/>
    </Row>
    <p className="note">全场共用光向和配色。单区可覆盖配色，锁定层保留底片。</p>
   </section>
  </div>
  <div className="paintPanel">
   {selectedInfo&&<div className="inkProof"><CheckCircle2 size={13}/>
    <span>{info.region?'框外 '+selectedInfo.outside+' 变动':'轮廓 '+selectedInfo.alpha+' 变动'} · 保留 {info.kept.length} 区 · {info.elapsed}s</span></div>}
   {region&&<Row cls="roiLine space"><span>重绘框　{region.x},{region.y} · {region.w} × {region.h}</span><Btn size={13} icon={X} title="清除选框" onClick={()=>mark({region:null,tool:'select'})}/></Row>}
   <Row cls="inkActions">
    <Btn label={region?'只绘框内':'渲染本区'} cls="prime" icon={region?ScanLine:Paintbrush} disabled={!ready} onClick={()=>renderZone(false,region)}/>
    <Btn label={region?'本区全幅':'框选重绘'} cls="pale" active={c.tool==='region'} icon={region?RefreshCw:SquareDashed} disabled={!ready} onClick={()=>region?renderZone(false):mark({tool:'region'})}/>
   </Row>
   <Btn label="渲染全部未锁区" cls="full" icon={Aperture} onClick={()=>renderZone(true)}/>
  </div>
 </aside>
}
export function FlatStudio(){
 const s=useSession(),o=useEditor(x=>x.doc.flat),c=useInk(),l=selectedZone(o,c),item=selectedBlock(o,c)
 if(!o||!l)return null
 return <>
  {!s.collapseL&&<aside className="left fLib"><Zones {...{l,o,c}}/><Sources {...{l,c}}/></aside>}
  <main className="workspace inkCenter">
   <div className="viewportTop">
    <Btn title="显示 / 隐藏分区和素材" icon={PanelLeft} onClick={()=>set({collapseL:!s.collapseL})}/>
    <Row cls="seg switcher">
     <Btn title="二维地图" label="地图" icon={MapIcon} onClick={()=>plan(true)}/>
     <Btn title="二维灰形分区" active label="灰形分区" icon={Layers}/>
     <Btn title="三维搭景" label="三维" icon={Box} onClick={()=>plan(false)}/>
    </Row>
    <Row cls="seg modes">{stages.map(([mode,name,I])=><Btn key={mode} label={name} title={'切换到'+name} icon={I} active={c.mode===mode} onClick={()=>mark({mode})}/>)}</Row>
    <Btn cls="end" title="显示 / 隐藏绘制参数" icon={PanelRight} onClick={()=>set({collapseR:!s.collapseR})}/>
   </div>
   <Drawing/>
  </main>
  {!s.collapseR&&<Props {...{l,o,c,item}}/>}
 </>
}

import {roles,roleColor,asRole,generatePass,tagged,confirmFace,setFaces} from './face'
const linemap={form:'结构',ornament:'细节',manual:'手补',omit:'忽略'}
function FacePanel({l,c,o,item:s}){
 const ready=s&&!s.cut&&!l.lock,role=c.role,mat=c.fmat
 const same=ready?l.shapes.filter(b=>!b.cut&&b.name===s.name).length:0
 const choose=(tool)=>mark({tool,mode:'faces',candidate:null})
 const update=(n,p)=>changeShape({facets:s.facets.map((f,i)=>i===n?{...f,...p}:f)},s,l)
 const lines=s?tagged(s,l,o):[]
 return <section className="facesPanel">
  <Title icon={Layers} action={<Btn size={14} label="面色" active={c.mode==='faces'} onClick={()=>mark({mode:c.mode==='faces'?'gray':'faces'})}/>}>面块标记</Title>
  {ready?<><Row cls="space"><span className="inkSrc">{s.name} · {roles[asRole(s,l)]}</span>
    <Select title="标面用料" choices={{inherit:'保留材质',...mats}} value={mat} on={fmat=>mark({fmat})}/>
   </Row>
   <div className="faceGrid">
    {Object.entries(roles).map(([k,name])=><button key={k} className={role===k?'sel':''} onClick={()=>mark({role:k})}><i style={{background:roleColor[k]}}/>{name}</button>)}
   </div>
   <Row cls="faceActions">
    <Btn label="整块" title="标记整块" cls="pale" onClick={()=>setFaces(s,l,role,mat)}/>
    <Btn label="点取面" title="沿线点取封闭面" active={c.tool==='sample'} onClick={()=>choose('sample')}/>
    <Btn label="圈面" title="手动圈定表面，回车确认" active={c.tool==='facet'} onClick={()=>choose('facet')}/>
    {same>1&&<Btn label={'同名 '+same} title="批量标记本区同名件" onClick={()=>setFaces(s,l,role,mat,true)}/>}
   </Row>
   {c.tool==='sample'&&<Slider label="封缝范围" val={c.gap} min={0} max={9} step={1} unit="" on={gap=>mark({gap})}/>}
   {c.candidate?.id===s.id&&<Row cls="space facePending">
    <small>覆盖 {Math.round(c.candidate.fraction*100)}%</small>
    <Btn label={'标为'+roles[c.role]} cls="prime" onClick={()=>confirmFace(c.candidate.pts)}/>
    <Btn title="放弃候选面" icon={X} onClick={()=>choose('select')}/>
   </Row>}
   {!!s.facets?.length&&<div className="scroll facelist">{s.facets.map((f,i)=><Row key={i}><span>{i+1}</span>
    <Select title={'面向 '+(i+1)} choices={roles} value={f.role} on={role=>update(i,{role})}/>
    <Select title={'局部用料 '+(i+1)} choices={{inherit:'随形体',...mats}} value={f.mat} on={mat=>update(i,{mat})}/>
    <Btn title={'删除标面 '+(i+1)} icon={X} onClick={()=>changeShape({facets:s.facets.filter((_,j)=>i!==j)})}/>
   </Row>)}</div>}
   {!!lines.length&&<details className="linetable"><summary>内线分型和纠正 · {lines.filter(a=>a.active).length} / {lines.length}</summary>
    <div className="scroll" onMouseLeave={()=>mark({markLine:''})}>
     {lines.map(a=><Row key={a.i} cls="space" onMouseEnter={()=>mark({markLine:s.id+':'+a.i})}>
      <span>{a.i+1}　{!a.active?'不显示':linemap[a.label]}</span>
      <Select title={'修改第 '+(a.i+1)+' 条线'} choices={{'':'自动',...linemap}} value={a.user||''} on={v=>{
       const edits={...s.edits};if(!v)delete edits[a.i];else edits[a.i]=v
       changeShape({edits});mark({mode:'gray'})
      }}/>
     </Row>)}
    </div>
   </details>}
  </>:<p className="note">选中未锁定的实心形体，可以标整块、取封闭面或圈出局部。</p>}
 </section>
}
export function PassTools({c,o}){
 const ready=c.passArt===o&&c.pass?.mono
 return <div className="passBar">
  <Btn title="独立渲染结构线" icon={PenTool} label="出线稿" active={c.mode==='mono'} onClick={()=>ready?mark({mode:'mono',solo:false}):generatePass('mono')}/>
  <Btn title="自动区分几何边和内线" label="线分型" active={c.mode==='classified'} onClick={()=>ready?mark({mode:'classified',solo:false}):generatePass()}/>
  <Btn title="无材质明暗稿" label="明暗" active={c.mode==='light'} onClick={()=>generatePass('light')}/>
  <Btn title="面块标记与材质" label="标面" active={c.mode==='faces'} onClick={()=>mark({mode:'faces'})}/>
 </div>
}
