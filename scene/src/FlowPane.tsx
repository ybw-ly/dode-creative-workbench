import {openFit} from './fittings/dock'
import {isFit} from './fittings/model'
import {IFXRoom,StepStrip,ComponentTray} from './ifx/Room'
import {ixNames,hasBook} from './ifx/catalog'
import React,{useState,useEffect,useRef,useMemo} from 'react'
import {Aperture,ArrowRight,ArrowUpRight,BookOpen,Box,Boxes,Brush,Camera,Check,ChevronDown,ChevronRight,ChevronsRight,CircleAlert,CircleDashed,CircleCheck,Clock,Copy,Cuboid,DoorOpen,Download,Expand,Eye,EyeOff,File,FolderOpen,Frame,GitBranch,GitMerge,Grid3x3,History,Image,Layers,Link2,LoaderCircle,Lock,LockOpen,Maximize2,Minus,Move3d,Orbit as OrbitLucide,Palette,PanelLeft,Paperclip,Pencil,Plus,RefreshCw,RotateCcw,Save,Scan,Search,Send,Share2,Sparkles,Square,Sun,Trash2,TriangleAlert,Unlink,Upload,X} from 'lucide-react'
import {Handle,Position} from '@xyflow/react'
import {useEditor} from './base/store'
import {doc,set,stage,ui,lib,useSession,selection,choose,note,plan,warn,results,replaceReady,separate,urlFile} from './control'
import {api} from './document'
import {ink,mark,selectedZone,chooseZone,art,useInk,changeZone,changeShape,selectedBlock} from './flat'
import {roles,roleColor} from './face'
import {descendants,solve} from './joints'
import {moduleTypes} from './structure'
import {LinkPreview} from './Relations'
import {palettes,mats} from './block'
import {styles} from './library'
import {inventory,picOf,saveArrangement,viewer} from './studies'
import {by,root,card,codeOf,names,tint,content,explanations,textFor,upstream} from './flow-schema'
import {piece,flatP,chosen,getShot,paints,parts,rollup,latest,describe,status} from './proofs'
import {useFlow,F,P,flow,active,overlay,focus,look,revise,append,receipt,sync,textEdit,leave,run,act,ingest,toggleRef,findRefs,decideRefs,currentModule,modules,seedModule,moduleEdit,deliver,saveStudy,paintReport,surfaceChange,confirmStep,openFlow,saveNote,forkNote,receive,connect,unlink,err,channels} from './flow'
import {binding,dataFor} from './dialogue'
export function Action({title,Icon=null,on,mode='',disabled=false,children=null}){
 return <button type="button" title={title} className={'flowAction nodrag nopan '+mode} onClick={e=>{e.stopPropagation();on?.(e)}} disabled={disabled}>{Icon&&<Icon size={15}/>}{children||title}</button>
}
const nop='nodrag nopan nowheel'
export const ImageOK=({url,...props})=>url&&/^(data:image\/(png|webp|jpeg|gif);base64,|\/kit\/[a-z0-9_-]+\.png$|\/api\/(thumb|flat\/image|out)\?)/i.test(url)?<img {...props} src={url} alt={props.alt||''} draggable={false} loading="lazy"/>:<div className="flowEmpty"><Image size={22}/>等待画面</div>
function Orbit({mode,small=false}){
 const ref=useRef(null),p=useFlow(x=>x.p),[lost,loss]=useState(false)
 useEffect(()=>{
  let ctl=null
  try{ctl=viewer(ref.current,mode);loss(!ctl)}catch(e){loss(true)}
  return ()=>ctl?.finish()
 },[mode,p.studio.proofDate])
 return <div className={'studyOrbit '+nop+(small?' mini':'')} ref={ref}>{lost&&<ImageOK url={p.studio.shots[mode]}/>}<span><OrbitIcon/>拖动环绕 · 滚轮缩放</span></div>
}
const OrbitIcon=()=> <OrbitLucide size={13}/>
function Wipe({before,after}){
 const [v,move]=useState(48)
 return <div className={'studyWipe '+nop}>
  <div><ImageOK url={after}/><ImageOK url={before} style={{clipPath:'inset(0 '+(100-v)+'% 0 0)'}}/><i style={{left:v+'%'}}/><span>结构灰稿</span><span>当前合成</span></div>
  <input aria-label="对照分界" type="range" min="0" max="100" value={v} onChange={e=>move(+e.target.value)}/>
 </div>
}
function RefPicker({p,full}){
 const f=useFlow(),s=p.studio,all=chosen(p,true),refs=full?all:all.slice(0,6),input=useRef(null)
 const trigger=()=>run('检索本地素材',async()=>{await findRefs(f.search);await sync()})
 return <div className={'flowRefs '+nop+(full?' extensive':'')}>
   {full&&<div className="flowTools">
    <input type="search" aria-label="搜索画布参考" value={f.search} placeholder={flatP(p)?'按元素、册号、页码搜索':'查舱门、构件、散件编号…'} onKeyDown={e=>{if(e.key==='Enter')trigger()}} onChange={e=>flow({search:e.target.value})}/>
    <Action Icon={Search} title="查本机" on={trigger}/>
    <input ref={input} hidden type="file" accept={flatP(p)?'.png,.jpg,.jpeg,.webp':'.png,.jpg,.jpeg,.webp,.glb,.obj,.vrm'} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)run('读取参考',async()=>{await ingest(file);await sync()})}}/>
    <Action Icon={Upload} title={flatP(p)?'加入图片':'加入图片或模型'} on={()=>input.current.click()}/>
   </div>}
   <div className="refGrid">{refs.length?refs.map((a,i)=><button key={a.key} title={(s.chosen.includes(a.key)?'取消':'选为参考')+' · '+a.name} className={s.chosen.includes(a.key)?'chosen':''} onClick={()=>toggleRef(a.key)}>
    <ImageOK url={picOf(a)} alt={a.name}/>
    {s.chosen.includes(a.key)&&<b><Check size={14}/></b>}
    <span>{a.name}</span>{full&&<small>{a.rings?'第 '+a.issue+' 册 · p.'+a.page:a.cat||'项目参考'}</small>}
   </button>):<div className="flowEmpty">没有匹配结果，换关键词或记作缺件</div>}</div>
   {full&&<div className="flowTools">
    <small>已选 {s.chosen.length} / 9</small>
    <Action title="清空选择" on={()=>revise(n=>{n.studio.chosen=[]},by(p,'refs')?.id)}/>
    <Action title="带入构图" Icon={Boxes} on={decideRefs} disabled={!s.chosen.length} mode="strong"/>
   </div>}
  </div>
}
function Rows({p,full,k}){
 const f=flatP(p),d=doc(),rows=inventory(d,f),z=useInk(x=>x.zone),ids=useSession(x=>x.ids)
 if(!rows.length)return <div className="flowEmpty">还没有构件</div>
 return <div className={'studyRows '+nop}>
  {rows.map(r=>{
   const row=f?d.flat.layers.find(l=>l.id===r.key):null,chosen=f?row.id===z:ids.includes(r.target)
   return <div key={r.key} className={chosen?'on':''}>
    <button title={'定位 · '+r.name} onClick={()=>f?chooseZone(r.target):choose([r.target])}><i>{r.index}</i><b>{r.name}</b>{full&&<small>{r.desc} · {mats[r.source]||r.source}</small>}<em>×{r.n}</em></button>
    {row&&k==='layers'&&<><button title={(row.hidden?'显示':'隐藏')+r.name} onClick={()=>act('切换 '+r.name+' 显示',()=>changeZone({hidden:!row.hidden},row))}>{row.hidden?<EyeOff size={14}/>:<Eye size={14}/>}</button><button title={(row.lock?'解锁':'锁定')+r.name} onClick={()=>act('切换 '+r.name+' 锁定',()=>changeZone({lock:!row.lock},row))}>{row.lock?<Lock size={13}/>:<LockOpen size={13}/>}</button></>}
   </div>
  })}
 </div>
}
function MeshPlate({p,full}){
 const d=doc(),c=useInk(),m=currentModule(d),[knob,drag]=useState(null)
 const q=p.studio.shots||{},s=m?.item,g=s?.graph
 return <div className={'meshPlate '+nop}>
  {full&&s?<LinkPreview l={m.l} t={s} seam={knob} choose={t=>{drag(null);chooseZone(m.l.id,t.id)}}/>:<ImageOK url={q.pencil||q.concept}/>}
  {m?<div className="graphSliders">
   <select aria-label="当前结构件" value={s.id} onChange={e=>{const q=modules().find(v=>v.item.id===e.target.value);if(q){drag(null);chooseZone(q.l.id,q.item.id)}}}>
    {modules().map(r=><option key={r.item.id} value={r.item.id}>{r.index} · {r.item.name}</option>)}
   </select>
   <span>共边 {Math.round((knob??g.seam)*100)}%</span>
   <input title="调共边 · 松开执行" aria-label="共边位置" type="range" disabled={m.l.lock} min=".3" max=".85" step=".01" value={knob??g.seam} onChange={e=>drag(+e.target.value)} onPointerUp={e=>{let seam=+e.currentTarget.value;drag(null);if(g.seam!==seam)act('共边移至 '+Math.round(seam*100)+'%',()=>moduleEdit(m,{seam}))}} onKeyUp={e=>{if(knob!==null){act('修改共边',()=>moduleEdit(m,{seam:knob}));drag(null)}}}/>
   {['story','cargo'].includes(g.kind)&&<div className="flowTools">
    <button title="少一开间" disabled={g.count<=0||m.l.lock} onClick={()=>act('减少开间',()=>moduleEdit(m,{count:g.count-1}))}><Minus size={14}/></button>
    <span>{g.count} 开间</span>
    <button title="多一开间" disabled={g.count>=8||m.l.lock} onClick={()=>act('增加开间',()=>moduleEdit(m,{count:g.count+1}))}><Plus size={14}/></button>
   </div>}
   {full&&<><small>{s.topology?.edges?.length} 边 · {s.topology?.faces?.length} 面 · 同族 {m.l.shapes.filter(a=>a.graph?.family===g.family).length} 件</small>
   <Action Icon={Layers} title="向上叠一层" on={()=>act('加一层 · 共用族参数',()=>moduleEdit(m,{},true))} disabled={g.kind==='roof'||m.l.lock}/>
   </>}
  </div>:<div className="graphSliders"><Action title="加一段墙" Icon={Plus} on={()=>act('新建共边墙身',()=>seedModule())}/><Action title="加舱段" on={()=>act('新建舱段',()=>seedModule('cargo'))}/></div>}
 </div>
}
function JointPlate({p,full}){
 const state=useInk(),list=art().layers.flatMap(l=>l.shapes.filter(t=>t.joint&&!isFit(t)).map(t=>({l,t})))
 const active=list.find(a=>a.t.id===state.shape)||list.find(a=>a.t.id===art().ifx?.focus)||list.find(a=>a.t.id==='rarm')||list[0]
 const [turn,change]=useState(null)
 if(!active)return <div className="flowEmpty">需要已绑定的形体</div>
 const {l,t}=active,j=t.joint
 const adjust=v=>{
  if(v==null||v===j.turn)return
  act('关节 · '+t.name+' 转到 '+v+'°',()=>{
   const shapes=solve(l.shapes.map(q=>q!==t?q:{...t,joint:{...j,turn:v}}))
   changeZone({shapes},l,true);chooseZone(l.id,t.id);mark({tool:'hinge'})
   change(null)
  })
 }
 return <div className={'meshPlate '+nop}>
  {full?<LinkPreview l={l} t={t} turn={turn} choose={a=>{change(null);chooseZone(l.id,a.id)}}/>:<ImageOK url={p.studio.shots.joint}/>}
  <div className="graphSliders">
   <select aria-label="操作关节" value={t.id} onChange={e=>{const v=list.find(a=>a.t.id===e.target.value);chooseZone(v.l.id,v.t.id);change(null)}}>
    {list.map((a,i)=><option key={a.t.id} value={a.t.id}>J{i+1} · {a.t.name}</option>)}
   </select>
   <span>相对 {turn??j.turn}°</span>
   <input type="range" aria-label="画布关节角度" min="-180" max="180" step="1" disabled={l.lock||l.hidden} value={turn??j.turn} onChange={e=>change(+e.target.value)} onPointerUp={e=>adjust(+e.currentTarget.value)} onKeyUp={()=>adjust(turn)}/>
   <small>联动 {descendants(l.shapes,t.id).size} 件</small>
   {full&&<Action title="连接与蒙皮" mode="strong" on={()=>openFit(l,t)}/>}
   {full&&<Action title="回到关节轴" on={()=>leave('edit','joint')}/>}
  </div>
 </div>
}
function Materials({p,full}){
 const f=flatP(p),id=f?art().style:doc().bench.style
 const options=f?Object.entries(palettes):Object.entries(styles).filter(([k])=>k!=='clay').map(([k,s])=>[k,s.name])
 const options2={tide:['#1e3940','#275652','#bd9b62','#ec9d67','#ffe2ac'],night:['#13212f','#263861','#6097bd','#c3caee','#efc779'],oxide:['#2c282b','#663e37','#b16640','#de9759','#ffda95'],jade:['#172e2b','#2b6963','#617f72','#c19661','#cfdab9'],paper:['#3a3129','#66564d','#957958','#c5ab87','#e2d5ae']}
 return <div className={'schemeList '+nop}>
   {full&&<ImageOK url={p.studio.shots.assembly}/>}
   <div>{options.map(([k,name])=><button className={id===k?'sel':''} key={k} title={'换为'+name} onClick={()=>act('配色 · '+name,()=>surfaceChange({style:k}))}>
    <span>{name}</span><i>{(f?options2[k]:styles[k].colors.slice(0,6)).map((x,i)=><b key={i} style={{background:x}}/>)}</i>{id===k&&<Check size={13}/>}
   </button>)}</div>
 </div>
}
function PartTray({p}){
 const flat=flatP(p),pieces=flat?p.studio.zonePhotos||[]:parts(p)
 return <div className={'partTray '+nop}>{pieces.map((v,i)=><button key={i} title={flat?'选择区 '+v.name:v.parent?'从'+v.group+'原位拆出 '+v.name:'选入参考 '+v.name} onClick={()=>{
  if(flat)return chooseZone(v.id)
  if(v.parent)return act('原位拆下 '+v.name,()=>separate(doc().tiles.find(t=>t.id===v.parent),v))
  if(!p.studio.refs.includes(v.key))revise(p=>p.studio.refs.unshift(v.key));toggleRef(v.key)
 }}>
  <ImageOK url={flat?v.url:picOf(v)}/><span>{v.name}</span><small>{flat?'选择分区':v.parent?'原位拆出':'切换参考'}</small>
 </button>)}</div>
}
export function Study({p,c,full=false}){
 const k=codeOf(c),s=p.studio,q=s.shots||{},f=flatP(p),item=getShot(p,c),j=latest(p),[page,flip]=useState(0)
 if(k==='refs'||k==='lookup')return <RefPicker p={p} full={full}/>
 if(k==='note'||k==='brief')return <textarea aria-label={'编辑'+names[k]} className={'briefText '+nop} maxLength={4000} value={contentRaw(c)} placeholder="写下体量、构造、尺度和用料要求…" onChange={e=>textEdit(c.id,e.target.value)}/>
 if(k==='events')return <div className={'eventRows '+nop}>{s.receipts.slice(full?-200:-14).reverse().map(m=><p key={m.id}><i>{m.time}</i>{m.text}</p>)}</div>
 if(f&&hasBook(art())&&(k==='list'||k==='parts'&&full))return <ComponentTray p={p} full={full} list={k==='list'}/>
 if(k==='list'||k==='layers')return <Rows k={k} p={p} full={full}/>
 if(k==='views'){
  const views=Object.entries(s.views||{})
  return <div className={'tripleViews '+nop}>
   <ImageOK url={views[page]?.[1]||item}/>
   <div>{views.map(([name,url],i)=><button title={'查看'+name} key={name} className={i===page?'sel':''} onClick={()=>flip(i)}>{name}</button>)}</div>
  </div>
 }
 if(k==='joint')return <JointPlate p={p} full={full}/>
 if(k==='module')return <MeshPlate p={p} full={full}/>
 if(k==='parts'&&full)return <PartTray p={p}/>
 if(k==='compare')return <Wipe before={q.concept} after={q.assembly}/>
 if(k==='materials')return <Materials p={p} full={full}/>
 if(k==='assembly'&&!f||k==='array')return <Orbit mode={k} small={!full}/>
 if(f&&(k==='faces'&&q.marks||k==='light'&&q.faceBase))return <div className={'tripleViews '+nop}>
  <ImageOK url={page===0?item:k==='faces'?q.marks:q.faceBase}/>
  <div><button className={page===0?'sel':''} onClick={()=>flip(0)}>{k==='faces'?'按体积推测':'立体试光'}</button><button className={page===1?'sel':''} onClick={()=>flip(1)}>{k==='faces'?'已标面':'按面试光'}</button></div>
 </div>
 if(k==='line')return <div className={'tripleViews '+nop}>
   <ImageOK url={page===0?item:q.pencil}/>
   <div><button className={page===0?'sel':''} onClick={()=>flip(0)}>分型</button><button className={page===1?'sel':''} onClick={()=>flip(1)}>黑白线稿</button></div>
  </div>
 if(k==='plates'&&full)return <PartTray p={p}/>
 if(k==='output'&&j)return <div className={'outputShot '+nop}><ImageOK url={item}/><button onClick={()=>results(j.id)}>{j.state==='busy'?<LoaderCircle className="spin" size={14}/>:<FolderOpen size={14}/>}{j.files?.length||0} 份文件 · {j.message}</button></div>
 return <ImageOK url={item} alt={names[k]}/>
}
function contentRaw(c){
 if(!c?.html)return ''
 return content({...c,html:'«'+c.html+'»'},4002).slice(1,-1)
}
export function NodeCard({id,data}){
 const p=useFlow(s=>s.p),chosen=useFlow(s=>s.focus===id),c=data.card,k=codeOf(c),shade=tint[k]||'#93abb6',i=data.i
 const text=status(p,k)
 return <article className={'nodeSheet '+(chosen?'focus':'')} style={{'--tone':shade}} data-kind={k} onPointerDownCapture={()=>focus(id)} onDoubleClick={e=>{if(!(e.target as Element).closest('button,input,textarea,select'))look(id)}}>
  <Handle type="target" position={Position.Left}/>
  <div className="cardHeader">
    <em>{String(i+1).padStart(2,'0')}</em>
    <b>{names[k]}</b>
    {c.flow?.recheck?<i title="上游已修改，需复核" className="flag"><CircleDashed size={13}/></i>:c.flow?.approved?<CircleCheck size={13}/>:null}
    <button title={'预览'+names[k]} className="nodrag" onClick={()=>look(id)}><Expand size={14}/></button>
  </div>
  <div className="cardFrame"><Study c={c} p={p}/></div>
  <div className="cardFoot"><span title={text}>{text||'当前节点'}</span><button className="nodrag" onClick={()=>look(id)} title={'进入'+names[k]}>打开<ChevronRight size={13}/></button></div>
  <Handle type="source" position={Position.Right}/>
  {p.studio.sourceSteps&&<>
   <Handle id="out-left" type="source" className="ixExtra" isConnectable={false} position={Position.Left}/>
   <Handle id="in-right" type="target" className="ixExtra" isConnectable={false} position={Position.Right}/>
   <Handle id="out-bottom" type="source" className="ixExtra" isConnectable={false} position={Position.Bottom}/>
   <Handle id="in-top" type="target" className="ixExtra" isConnectable={false} position={Position.Top}/>
  </>}
 </article>
}

const routes={joint:'编辑关节轴',refs:'选择参考',module:'编辑共边和叠层',concept:'继续搭建',map:'编辑二维地图',layers:'调整分区',faces:'标面与手动圈面',line:'调整结构线',light:'调整光向',plates:'框选重绘',clay:'查看几何',assembly:'返回编辑',materials:'分件指定用料',compare:'编辑分界',parts:'分件编辑',list:'回工作台定位'}
const sendOut=(v)=>act('输出到本机',()=>deliver(v),false)
function Tasks({p,c}){
 const k=codeOf(c),s=p.studio,q=s.shots||{},f=flatP(p),d=doc(),j=latest(p)
 const z=useInk(),zone=selectedZone(),[word,type]=useState(''),[angle,adjust]=useState(null)
 const inputs=root(p).links.filter(n=>n.to===c.id)
 const prior=s.transcript.find(m=>m.id===c.flow?.comment)
 const shots=s.versions
 const before=textFor(p,c.id)
 return <aside className="nodeTasks">
  <h4>节点操作</h4>
  <p>{explanations[k]}</p>
  {k==='refs'&&<p>{f?'图片作灰形使用时，会按透明度或明度提取轮廓。':'图片留在参考板，模型可直接加入场景。'}</p>}
  {k==='concept'&&<>
   <Action title={'加入勾选构件（'+s.chosen.length+'）'} Icon={Boxes} disabled={!s.chosen.length} on={decideRefs}/>
   <Action title="保留当前构图" Icon={Camera} on={saveStudy}/>
   {!!shots.length&&<div className="iterationList">{shots.map((a,i)=><button key={a.at} onClick={()=>flow({preview:a.photo})}><ImageOK url={a.photo}/><small>v{shots.length-i} · {a.title}</small></button>)}</div>}
   <small>保留最近 14 次构图图像。载入工程请从版本记录打开。</small>
  </>}
  {k==='lookup'&&<>
   <Action title="用首件替换选中的模型" disabled={!ui().ids.length||!chosen(p)[0]||!!chosen(p)[0]?.photo} on={()=>act('替换选定构件',()=>replaceReady(chosen(p)[0],ui().ids.at(-1)))}/>
   <div className="flowTools"><input aria-label="所缺构件" value={word} placeholder="写下缺件" onChange={e=>type(e.target.value)}/><Action title="记下" on={()=>{if(word.trim()){revise(n=>n.studio.missing.push(word.trim().slice(0,60)));type('')}}}/></div>
   {s.missing.map((m,i)=><button className="flowAction" key={i} title="标记已解决" onClick={()=>revise(n=>n.studio.missing.splice(i,1))}>{m}<Check size={15}/></button>)}
  </>}
  {k==='light'&&<>
   <label>主光方向　{angle??d.flat.angle}°</label>
   <input type="range" aria-label="节点光向" min="-180" max="180" value={angle??d.flat.angle} onChange={e=>adjust(+e.target.value)}/>
   <Action title="只重算明暗稿" Icon={Sun} on={()=>act('重算光向 '+(angle??d.flat.angle)+'°',()=>surfaceChange({angle:angle??d.flat.angle}))}/>
   <small>原底片保留。光向满意后再重绘需要更新的区。</small>
  </>}
  {k==='faces'&&f&&q.marks&&<MarkPanel key={z.shape+'_'+z.zone}/>}
  {k==='faces'&&<div className="roleLegend">{Object.entries(roles).map(([id,name])=><span key={id}><i style={{background:roleColor[id]}}/>{name}</span>)}</div>}
  {k==='line'&&<div className="roleLegend">{(Array.isArray(s.counts)?s.counts:[]).map(r=><span key={r.id} title={r.pixels+' 个线条像素'}><i style={{background:'rgb('+r.rgb.join(',')+')'}}/>{r.name}</span>)}</div>}
  {k==='array'&&<Action title="下载独立阵列 GLB" Icon={Download} on={()=>act('导出同尺寸模块阵列',saveArrangement,false)}/>}
  {k==='assembly'&&!f&&<><Action title="统一材质快照" Icon={Camera} on={()=>sendOut('view')}/><Action title="交给 Blender" Icon={Sun} on={()=>sendOut('cycles')}/></>}
  {f&&['layers','plates','assembly','materials','faces','light','parts'].includes(k)&&<>
   <select aria-label="目标分区" value={zone?.id||''} onChange={e=>chooseZone(e.target.value)}>
    {d.flat.layers.map(l=><option key={l.id} value={l.id}>{l.name}{l.lock?' · 锁定':l.hidden?' · 隐藏':''}</option>)}
   </select>
   <Action title="渲染选中区" Icon={Brush} on={()=>act('渲染选中区',()=>paintReport())} disabled={!zone||zone.hidden||zone.lock}/>
   <Action title="渲染全部可改区" Icon={Aperture} on={()=>act('渲染全部可改区',()=>paintReport(true),true,true)}/>
   {z.region&&<Action title="只重绘当前框" Icon={Scan} on={()=>act('重绘当前框',()=>paintReport(false,z.region))}/>}
  </>}
  {k==='output'&&<>
   {f?<Action title="输出分层包" Icon={Download} on={()=>sendOut('flat')}/>:Object.entries({view:'1600 像素快照',top:'带格俯视图',glb:'整景 GLB',cycles:'Blender + 离线渲染'}).map(([key,name])=><Action key={key} title={name} Icon={Download} on={()=>sendOut(key)}/>)}
   {j&&<><Action title="查看输出记录" on={()=>results(j.id)} Icon={FolderOpen}/><p className="pathText">{j.path}</p><div className="flowTools">{(j.files||[]).map(key=><a key={key} href={urlFile(j,encodeURIComponent(key),true)} download>{({flat:'透明成图',gray:'分层灰形',draft:'结构线稿',light:'明暗',faces:'面块',coded:'线型',pens:'分层线稿',lines:'结构灰稿',zones:'分区色标',ora:'分层 ORA',svg:'矢量 SVG',json:'制作单',source:'可编辑工程'})[key]||key}</a>)}</div></>}
  </>}
  {k==='events'&&<Action title="接收最新工作台预览" Icon={RefreshCw} on={()=>act('刷新工坊反馈')}/>}
  {routes[k]&&k!=='refs'&&<Action title={routes[k]} Icon={ArrowUpRight} on={()=>leave(k==='map'?'map':'edit',k)}/>}
  {(k==='note'||k==='brief')&&c.flow?.previous?.map((o,i)=><details key={o.at}><summary>已确认版本 · {new Date(o.at).toLocaleTimeString()}</summary><p>{o.text}</p><button onClick={()=>textEdit(c.id,o.text)}>恢复文字</button></details>)}
  {prior&&<><h4>最近的会话意见</h4><p>{prior.text}</p></>}
  {inputs.length>0&&<><h4>上游输入</h4><div className="flowTools">{inputs.map(e=>{
   const from=root(p).cards.find(r=>r.id===e.from)
   return from?<button key={e.id} className="flowAction" onClick={()=>look(e.from)}>{names[codeOf(from)]}</button>:null
  })}</div></>}
  {before&&k!=='brief'&&k!=='note'&&<p>{before}</p>}
  {!!c.flow?.log?.length&&<><h4>执行记录</h4>{c.flow.log.slice(0,7).map((a,i)=><p key={i}>{a.time}　{a.text}</p>)}</>}
 </aside>
}
function Connections({p}){
 const f=useFlow(),[thread,change]=useState('')
 return <div className="chanSettings">
  <h3>本地对话</h3>
  <p>由本机 Ollama 生成提案。工作台只接收规定的数值和动作，应用前会复查场景版本。断开外网也可以使用已装好的模型。</p>
  <Action Icon={RefreshCw} title="重新检测" on={()=>channels().catch(err)}/><p>{f.models.join(' · ')||'没有检测到本机对话模型'}</p>
  <h3>Codex 项目会话</h3>
  <p>通过已安装的 Codex 客户端连接。只有切到该通道并按发送后，设计要求、上游说明、结构清单、最近对话与回执才会交给该账户使用的模型。附图需另勾选。按账户设置可能使用网络与额度。</p>
  <div className="flowTools"><input aria-label="绑定目标会话" placeholder="输入本机已有会话 UUID" value={thread} onChange={e=>change(e.target.value)}/><Action Icon={Link2} title="核对并绑定" disabled={!f.codex||!thread} on={()=>binding('bind',thread)}/></div>
  {f.thread?<><p className="pathText">当前绑定　{f.thread}</p><div className="flowTools">
   <Action Icon={ArrowUpRight} title="打开项目对话 · Codex 终端" on={()=>binding('console')}/>
   <Action Icon={Copy} title="复制会话编号" on={()=>navigator.clipboard.writeText(f.thread).then(()=>note('已复制会话编号')).catch(err)}/>
   <Action Icon={Download} title="回读最近正文到织" on={()=>binding('import')}/>
   <Action Icon={Unlink} title="解绑并准备新对话" on={()=>binding('new')}/>
  </div><p>回读会将所选会话最近 20 轮中的至多 32 条用户与助手正文加入当前画布。工具结果和图片不会导入。</p></>:<p>{f.codex?'尚未绑定。切换到 Codex 后首次明确发送时，为本工程单独开一条会话。':'当前未检测到客户端。'}</p>}
  <h3>本轮会交给模型的内容</h3>
  <p>项目近期 6 条对话，每条至多 260 字。{f.attach?'包含当前节点与勾选的上游参考图。':'不附图。'}</p>
  <pre>{JSON.stringify(dataFor(f.input).context,null,2)}</pre>
 </div>
}
export function FlowOverlay(){
 const f=useFlow(),{p,panel,nodeId,preview}=f
 if(!p||!panel)return null
 const c=root(p).cards.find(x=>x.id===nodeId)||active(),k=codeOf(c),node=panel==='node'
 const heading=node?names[k]:panel==='notes'?'画布工程与版本':panel==='channel'?'项目对话设置':panel==='conflict'?'发现织的外部修改':'节点任务'
 return <div className="flowShade" onPointerDown={e=>{if(e.target===e.currentTarget)overlay()}}>
  <div className={'flowDialog '+(node?'nodeDialog':'')} role="dialog" aria-label={heading}>
   <header><b>{heading}</b>{node&&<small>{status(p,k)}</small>}{node&&<StepStrip p={p} k={k}/>}<button title="关闭节点窗口" onClick={()=>overlay()}><X size={19}/></button></header>
   {node?<div className="nodeRoom" key={c.id}>
    {ixNames(k)?<IFXRoom p={p} k={k}/>:<>
    <div className="bigStudy">{preview?<><ImageOK url={preview}/><Action title="回到当前构图" on={()=>flow({preview:''})}/></>:<Study p={p} c={c} full/>}</div>
    <Tasks p={p} c={c}/></>}
   </div>:panel==='channel'?<Connections p={p}/>:<div className="chanSettings">
    <h3>{f.connected?'织 · 本机笔记服务已连接':'本机 .weave.json 文件模式'}</h3>
    <p className="pathText">{f.path}</p>
    {f.external&&<p className="orange">织中已更新。接收会替换当前画布里的未保存卡片与连线，保留工作台里的搭建。若两边都要留，请先另存分支。</p>}
    <div className="flowTools"><Action title="另存当前分支" Icon={GitBranch} on={forkNote}/><Action Icon={RefreshCw} title="接收织的卡片与连线" on={()=>run('正在接收画布',receive)}/></div>
    <h3>已登记的生产画布</h3>
    {f.items.map(a=><button key={a.id} className="flowItem" title={a.path} disabled={f.external} onClick={()=>openFlow(a.id)}><File size={16}/><b>{a.name}</b><small>{new Date(a.time*1000).toLocaleString()}</small><ChevronRight size={14}/></button>)}
   </div>}
   <footer>
    {node&&<><Action title="把意见交给项目会话" Icon={Send} on={()=>{overlay();flow({compact:false});setTimeout(()=>document.querySelector('.compose textarea')?.focus(),70)}}/>
    <Action title="确认此步" Icon={Check} on={confirmStep}/></>}
    <Action title="保存到织" Icon={Save} mode="strong" disabled={f.external} on={saveNote}/>
   </footer>
  </div>
 </div>
}

function MarkPanel(){
 const z=useInk(),o=art(),l=selectedZone()
 const s=selectedBlock()||l?.shapes?.find(t=>t.id===o.ifx?.focus)||l?.shapes?.find(t=>!t.cut)
 const [role,choose]=useState(s?.face||'auto')
 return <>
  <small>体积推测只显示高度变化和用料提示，不会改面。切到「已标面」查看实际分配。初始蓝色表示按正面起稿。</small>
  <select aria-label="选取标面形体" value={s?l.id+'|'+s.id:''} onChange={e=>{
   const [id,key]=e.target.value.split('|')
   chooseZone(id,key)
  }}>{o.layers.flatMap(group=>group.shapes.filter(t=>!t.cut).map(t=><option key={group.id+t.id} value={group.id+'|'+t.id}>{t.name}</option>))}</select>
  <select aria-label="指定整个形体朝向" value={role} onChange={e=>choose(e.target.value)}>{Object.entries(roles).map(([id,v])=><option key={id} value={id}>{v}</option>)}</select>
  <Action title="写入这件的面向" disabled={!s||s.cut||l.lock||l.hidden||s.face===role} on={()=>act('改变形体面向',()=>{
   if(art()!==o)throw Error('板面已经改变，请重新选面')
   changeShape({face:role},s,l)
   return s.name+' · '+roles[role]+'，重绘后写入成图'
  })}/>
  <small>另画局部小面，请点「标面与手动圈面」。形体面向和子面影响下一次着色。</small>
 </>
}
