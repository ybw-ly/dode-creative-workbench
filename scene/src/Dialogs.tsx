import React,{useState,useMemo,useEffect} from 'react'
import {FolderOpen,FolderPlus,PackagePlus,Box,Boxes,Plus,FilePlus2,FileJson,LayoutGrid,Ship,Anchor,Scan,FolderClock,Blocks,History,ArrowRight,Archive,Download,Check,TriangleAlert,LoaderCircle,Save,Image as ImageIcon,Camera,PanelsTopLeft,SlidersHorizontal,Aperture,Monitor,Grid3X3,FileBox,CornerUpRight,Keyboard,Search,ChevronRight,ArrowRightLeft,OctagonX,PaintBucket,Palette,Info,FileInput,Expand,Star,CircleHelp} from 'lucide-react'
import {startArt} from './flat'
import {useEditor} from './base/store'
import {useSession,ui,set,doc,close,stage,bank,dialog,lib,guarded,save,backup,refreshLibrary,openInput,loadProject,replaceWith,dimensions,publish,results,cancel,urlFile,ago,note,viewMode,changeBench,plan,openList} from './control'
import {Btn,Cut,Row,Pill,Modal,Title,TextField,Select,Toggle,Num,StyleChoice,Pic,fmt,ErrorLine,sizeText,Swatch} from './common'
import {styles,shelf,familyName} from './library'
import {Shelf,Details,SplitDialog} from './Shelf'
import {LayersDialog} from './Inspector'
import {locked,visible,round} from './document'
const names={flat:'分层分区',cycles:'离线渲染',view:'视口快照',top:'战术俯视',glb:'几何导出'}
const links={light:'明暗 PNG',faces:'面块标定 PNG',draft:'透明线稿 PNG',coded:'分型图 PNG',pens:'线稿分层 ORA',lines:'结构灰稿 PNG',flat:'分区合成 PNG',gray:'分层灰形 PNG',zones:'分区色标 PNG',ora:'分层 ORA',svg:'灰形 SVG',png:'渲染 PNG',blend:'Blender 工程',glb:'场景 GLB',view:'视口 PNG',source:'可编辑工程',top:'战术 PNG',vtt:'UVTT 跑团地图',json:'制作清单'}
const templates=[
 ['port','潮汐站 · 07 号泊位','16 × 11 · 母舰遭遇战',Ship],
 ['quay','示例栈桥','26 × 16 · 高差与桥面',Anchor],
 ['single','装载台 · 分件检修','单件对接与涂装',Boxes],
 ['harbor','钟楼','二维灰形 · 分区渲染',LayersDialog],

]
function Open(){
 const s=useSession(),versions=s.versions
 return <Modal title="打开场景" icon={FolderOpen} cls="wide" subtitle={s.dirty?'切换前会先为当前工程存一个新版本。':undefined} footer={<>
  <Btn icon={Download} label="下载当前工程" cls="pale" onClick={()=>backup()}/>
  <div className="grow"/>
  <Btn label="从文件打开…" icon={FileInput} onClick={()=>openInput('inputFiles')}/>
  <Btn label="新建场景" icon={Plus} cls="prime" onClick={()=>dialog('new')}/>
 </>}>
  <Title>本机场景</Title>
  <div className="projects">{templates.map(([k,title,caption,I])=>
   <button key={k} data-example={k} onClick={()=>k==='harbor'?startArt('example'):loadProject(k)}>
    <div className={'projectPic '+k}><img src={'/kit/example-'+k+'.png'} alt=""/></div>
    <span>{title}</span><small>{caption}</small>
   </button>
  )}</div>
  <Title icon={History} action={<Pill>{versions.length} 个版本</Pill>}>本机存档</Title>
  {s.before&&<Row><ErrorLine>未能自动恢复上一次暂存。</ErrorLine><Btn icon={Download} label="取回备份" onClick={()=>backup(s.before.doc)}/></Row>}
  <div className="versions scroll">
   {!versions.length&&<div className="noVersion">点击「存版本」后，工程会出现在这里。</div>}
   {versions.map(v=><button key={v.id} className="record" onClick={()=>loadProject('version',v)} title={v.id}>
    <FileJson size={17}/><b>{v.name}</b><small>{sizeText(v.size)}</small><span>{ago(v.at*1000)}</span><ChevronRight size={14}/>
   </button>)}
  </div>
 </Modal>
}
function New(){
 const [name,setName]=useState('新建场景'),[w,setW]=useState(20),[h,setH]=useState(14),[unit,scale]=useState(80),[k,pick]=useState('slab')
 return <Modal title="新建场景" icon={FilePlus2} cls="narrow" footer={<>
  <Btn label="取消" onClick={close}/><Btn label="开始搭建" cls="prime" icon={Plus} onClick={()=>loadProject('new',{name:name.trim()||'新建场景',w,h,unit,stage:k})}/>
 </>}>
  <div className="form">
   <span>场景名</span><input autoFocus aria-label="场景名" maxLength={48} value={name} onChange={e=>setName(e.target.value)} onFocus={e=>e.target.select()}/>
   <span>底座</span><Select title="新建底座" choices={{slab:'平整地台',void:'无底座 · 单件装配',port:'07 号甲板 · 固定 16 × 11'}} value={k} on={t=>{pick(t);if(t==='port'){setW(16);setH(11)}}}/>
   <span>尺寸</span><Row><Num label="宽" title="横向格数" min={2} max={120} value={w} unit="格" step={1} change={v=>setW(Math.round(v))} disabled={k==='port'}/><Num label="深" title="纵向格数" min={2} max={120} value={h} unit="格" step={1} change={v=>setH(Math.round(v))} disabled={k==='port'}/></Row>
   <span>平面格尺</span><Select title="平面格尺" value={unit} choices={{50:'50 px / 格',64:'64 px / 格',70:'70 px / 格',80:'80 px / 格',100:'100 px / 格',140:'140 px / 格'}} on={v=>scale(+v)}/>
  </div>
  <p className="note">{w*unit} × {h*unit} px · 三维坐标原点在画布中心。{ui().dirty?'当前场景将自动存为新版本。':''}</p>
 </Modal>
}
function Swap(){
 const s=useSession(),t=s.item
 const [q,edit]=useState(''),[tab,filter]=useState('all')
 const list=useMemo(()=>shelf([...lib.values()],q,tab,'',s.favs).slice(0,90),[q,tab,s.version])
 return <Modal title={t.m3?'替换几何件':'把图标绑定到三维件'} icon={ArrowRightLeft} cls="partsModal" subtitle={'保留「'+t.name+'」的中心、朝向与摆放尺寸。'}>
  <Row cls="space splitFilter">
   <Select value={tab} title="替换来源" choices={{all:'全部',...familyName,star:'收藏'}} on={filter}/>
   <div className="finder"><Search size={15}/><input value={q} autoFocus onChange={e=>edit(e.target.value)} placeholder="搜名称或编号" aria-label="搜索替换件"/></div>
  </Row>
  <div className="partlist scroll">{list.map(x=>
   <button key={x.key} className="result" data-replace={x.key} onClick={()=>replaceWith(x,t.id)}><div><Pic item={x}/></div><span><b>{x.name}</b><small>{familyName[x.family]} · {x.no||x.kind}</small></span><ChevronRight size={15}/></button>
  )}
  {!list.length&&<div className="zero">没有找到对应物件</div>}</div>
 </Modal>
}
export function Export(){
 const s=useSession(),d=useEditor(x=>x.doc),o=s.pageOptions
 const [preview,image]=useState('')
 const cfg=q=>set({pageOptions:{...ui().pageOptions,...q}})
 const {width,height}=dimensions(o),top=o.kind==='top',cycle=o.kind==='cycles',mesh=o.kind==='glb'
 const running=s.jobs.find(j=>j.state==='busy'),unavailable=cycle&&(!s.health.blender||running)
 const invalid=!mesh&&(width>8192||height>8192||width*height>33000000||height<64||width<64)
 const show=top?d.grid.type==='square'?'PNG + UVTT':'PNG · 六角格':mesh?'GLB + 工程':cycle?'PNG + GLB + BLEND':'PNG + 工程'
 useEffect(()=>{
  if(!s.loading){
   const task=requestAnimationFrame(()=>{try{image(stage.thumbnail({...o,width,height}))}catch(e){console.warn(e.message)}})
   return ()=>cancelAnimationFrame(task)
  }
 },[o,stage?.w,stage?.h,s.loading,d.bench.style])
 return <Modal title="渲染与导出" icon={Aperture} cls="exportModal" footer={<>
  <Btn icon={History} label="查看输出" onClick={()=>results()}/>
  <div className="grow"/><span className="fine muted">{show}</span>
  <Btn cls="prime" icon={cycle?Aperture:Download} label={cycle?'开始离线渲染':'生成文件'} disabled={!!unavailable||invalid||s.loading} onClick={publish}/>
 </>}>
  <Row cls="seg exportTabs">{[['cycles','离线渲染',Aperture],['view','视口快照',ImageIcon],['top','战术俯视',Grid3X3],['glb','三维模型',FileBox]].map(([k,name,I])=>
   <Btn key={k} icon={I} active={o.kind===k} label={name} data-export={k} onClick={()=>cfg({kind:k,clay:['view','glb'].includes(k)?s.mode==='clay':false})}/>
  )}</Row>
  <div className="exportBody">
   <div className="take">
    <div className={'exportPic '+(o.alpha&&!mesh?'transparent':'')}>{preview?<img src={preview} alt="当前出图构图"/>:<LoaderCircle className="spin" size={24}/>}</div>
    <Row cls="space"><small>{mesh?'可见几何':width+' × '+height+' px'}</small><small>{s.amount} 件 · {fmt(s.triangles)} 面</small></Row>
    <p>{cycle?'取景预览。离线使用 Blender Cycles 重算光照与微表面。':top?'采用整张地图的正交范围。可见立体道具会写进图片。':mesh?'可见分件按原位写入 GLB，保留分件名称和统一用料。':'按当前机位输出，移除选框、视口网格与操控器。'}</p>
   </div>
   <div className="settings">
    <Row cls="line space"><span>外观</span><Select title="出图外观" value={o.clay?'clay':d.bench.style} choices={Object.fromEntries(Object.entries(styles).map(([k,v])=>[k,v.name]))}
     on={k=>{cfg({clay:k==='clay'});if(k!=='clay'&&d.bench.style!==k)changeBench({style:k})}}/></Row>
    <Swatch k={o.clay?'clay':d.bench.style}/>
    {top?<><Row cls="line space"><span>每格像素</span><Select value={o.ppg} title="每格像素" choices={{32:32,50:50,64:64,70:70,80:80,100:100,140:140,200:200}} on={k=>cfg({ppg:+k})}/></Row>
     <Toggle value={o.grid} label="画面叠加网格" on={grid=>cfg({grid})}/>
    </>:!mesh&&<>
     <Row cls="line space"><span>取景比例</span><Select value={o.ratio} title="取景比例" choices={{view:'与视口相同','1.77777777778':'16 ∶ 9','1.5':'3 ∶ 2','1.3333333333':'4 ∶ 3','1':'方形','0.8':'4 ∶ 5'}} on={ratio=>cfg({ratio})}/></Row>
     <Row cls="line space"><span>输出宽度</span><Select value={o.width} title="输出宽度" choices={Object.fromEntries([800,1280,1600,1920,2560,3200,3840].map(v=>[v,v+' px']))} on={v=>cfg({width:+v})}/></Row>
    </>}
    {cycle&&<>
     <Row cls="line space"><span>采样</span><Select title="采样" value={o.samples} choices={{6:'6 · 试光',12:'12 · 快速',24:'24 · 标准',48:'48 · 精细',64:'64 · 高'}} on={v=>cfg({samples:+v})}/></Row>
     {!o.clay&&<Toggle label="表面磨耗" value={d.bench.finish} on={finish=>changeBench({finish})}/>}
    </>}
    {!mesh&&<Toggle value={o.alpha} label="透明背景" on={alpha=>cfg({alpha})}/>}
    {invalid&&<ErrorLine>请调整输出尺寸</ErrorLine>}
    {unavailable&&<ErrorLine>{running?'已有任务在离线渲染':'找不到本机 Blender'}</ErrorLine>}
   </div>
  </div>
  <div className="pathLine">{s.health.output}</div>
 </Modal>
}


function Results(){
 const s=useSession(),[big,expand]=useState(false)
 const j=s.jobs.find(j=>j.id===s.jobId)||s.jobs[0],img=j&&j.files.find(k=>['flat','view','png','top'].includes(k))
 if(big&&img)return <div className="shade magnified" onClick={()=>expand(false)}><img src={urlFile(j,img)} alt="出图结果"/><Btn icon={Expand} label="返回" onClick={()=>expand(false)}/></div>
 return <Modal title="本机输出" icon={Archive} cls="resultsModal" footer={<>
  <span className="fine muted">保留最近 50 条目录入口</span><div className="grow"/>
  {j?.files.includes('source')&&<Btn icon={FolderOpen} label="从这次工程继续" cls="pale" onClick={()=>loadProject('output',j)}/>}
  <Btn label={j?.state==='busy'?'后台继续':'完成'} onClick={close} cls="prime"/>
 </>}>
 {j?<div className="historyGrid">
   <div className="joblist scroll">{s.jobs.map(v=><button className={v.id===j.id?'chosen':''} key={v.id} onClick={()=>set({jobId:v.id})}>
     <Row cls="space"><b>{v.name}</b>{v.state==='busy'?<LoaderCircle className="spin" size={14}/>:v.state==='done'?<Check size={14}/>:<TriangleAlert size={14}/>}</Row>
     <small>{names[v.kind]} · {ago(v.created)}</small>
    </button>)}</div>
   <div className="jobbody scroll">
    {img?<button className="jobPic transparent" onClick={()=>expand(true)} title="放大查看"><img src={urlFile(j,img)} alt="渲染结果"/><Expand size={16}/></button>:
     <div className="jobPic hold">{j.state==='busy'?<LoaderCircle className="spin" size={25}/>:j.state==='done'?<FileBox size={28}/>:<TriangleAlert size={28}/>}<b>{j.message}</b>
      {j.state==='busy'&&<Btn icon={OctagonX} label="停止此任务" cls="danger" onClick={()=>cancel(j)}/>}
     </div>}
    <Row cls="space"><b>{names[j.kind]} {j.kind!=='glb'&&j.width+' × '+j.height}</b><small>{styles[j.style]?.name} {j.kind==='cycles'&&' · '+j.samples+' 次采样'}</small></Row>
    <div className="pathLine">{j.path}</div>
    <div className="fileLinks">{[img,...j.files.filter(k=>k!==img)].filter(Boolean).map(k=><a key={k} href={urlFile(j,k,true)} download title="另存副本"><Download size={13}/>{links[k]}</a>)}</div>
   </div>
  </div>:<div className="zero"><Archive size={23}/>还没有输出记录</div>}
 </Modal>
}
function Keys(){
 return <Modal icon={Keyboard} title="视口快捷键" cls="shortcuts">
  <div className="shortGrid">{[
   ['拖入指定位置','拖动素材卡'],['平移 / 缩放','右键拖 / 滚轮'],['绕场观察','左键拖空白'],['选取 / 贴地拖动','Q'],['轴移 / 旋转 / 缩放','W  E  R'],['多选 / 组内单选','Shift / Alt 点层级'],['编组或解除编组','Ctrl G'],['复制 / 删除','Ctrl D / Del'],['水平移动 / 升降','方向键 / PgUp PgDn'],['转向','[  ]'],['对焦 / 全景','F / Home'],['正面 / 侧面 / 顶视','1  3  7'],['透视与正交切换','5'],['网格 / 材质切换','G / M'],['搜索 / 打开工程','Ctrl F / Ctrl O'],['暂时不吸附','拖动时按 Ctrl'],['切换落点方式','拖动时按 Alt'],['存新版本','Ctrl S'],['撤销 / 重做','Ctrl Z / Ctrl Y'],['取消拖动 / 取消选择','Esc']
  ].map(([label,key])=><Row cls="space" key={label}><span>{label}</span><kbd>{key}</kbd></Row>)}</div>
 </Modal>
}
function Problems(){
 const s=useSession()
 return <Modal icon={TriangleAlert} title="未载入的几何件" cls="narrow" footer={<Btn label="检查博物馆" icon={Search} onClick={()=>guarded('重新核对索引',async()=>{await refreshLibrary();if(!ui().errors.length)close()})}/>}>
  <p>物件仍留在工程里。补齐素材盘或隐藏缺件后再出图。</p>
  {s.errors.map(e=><ErrorLine key={e.id}>{e.name} · {e.message}</ErrorLine>)}
 </Modal>
}
export function Dialogs(){
 const s=useSession(),Component={details:Details,split:SplitDialog,new:New,open:Open,swap:Swap,layers:LayersDialog,export:Export,results:Results,keys:Keys,errors:Problems}[s.dialog]
 return <>
  {Component&&<Component/>}
  {s.busy&&<div className="busy"><div><LoaderCircle className="spin" size={19}/>{s.busy}</div></div>}
  {s.notice&&<div className={'notice '+s.feedback} role="status">{s.feedback==='error'?<TriangleAlert size={16}/>:<Check size={16}/>}<span>{s.notice}</span></div>}
 </>
}
