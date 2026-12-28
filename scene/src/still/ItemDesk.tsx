import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Box,Boxes,Layers,MousePointer2,Move3d,Rotate3d,Scale3d,Focus,Eye,EyeOff,Trash2,Copy,RotateCcw,Undo2,Redo2,Download,Plus,Check,Search,ChevronDown,Grid3x3,X,Package,Save,Camera,Anchor,Unlink,ArrowUpRight,Home,Maximize2} from 'lucide-react'
import {kits,paints} from './catalog'
import {Stock,encodeItem,reopen} from './stock'
import {blank,ensure,copy,own,clip,vc,vec,trunc,down,rebase,matrices,frame,piece,id,applyState,align,start,kitParts,modes,primitiveNames,safePaint} from './assembly'
import {viewport} from './view'
import {postItem} from './handoff'
import {motions,mechanism} from './motions'
import {gearTriangles} from './hardware'
import {api} from '../document'
import {keyURL} from '../library'
import {crafted,itemName,template} from './finish'
import {pictures} from './pics'
import {examples} from './examples'
import {samples} from './mate/samples'
import {useMates} from './mate/useMates'
import {types as fitTypes} from './mate/solve'
import {MateBar,MateParts,MatePanel,PickStrip} from './mate/MatePanel'
const param=new URLSearchParams(location.search)
const stash='scene.still.drafts.1'
function drafts(){
 try{return JSON.parse(localStorage.getItem(stash)||'[]').filter(e=>e?.doc?.format==='scene.item/1')}catch{return []}
}
function keep(doc){
 try{
  const a=[{date:Date.now(),doc},...drafts().filter(x=>x.doc.uid!==doc.uid)]
  localStorage.setItem(stash,JSON.stringify(a.slice(0,24)));return true
 }catch{return false}
}
function link(q){return '/?item='+encodeURIComponent(q)}
function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),12000)
}
const fmt=n=>+n.toFixed(2)
const ary=['X','Y','Z']
const partsOf=d=>d.parts.reduce((r,p)=>r.set(p.id,p),new Map())
function Num({v,on,min=-2000,max=2000,step=.5,label}){
 const [text,set]=useState(String(fmt(v)))
 useEffect(()=>set(String(fmt(v))),[v])
 return <input type="number" aria-label={label} title={label} value={text} min={min} max={max} step={step}
  onClick={e=>e.currentTarget.select()} onChange={e=>set(e.currentTarget.value)}
  onFocus={e=>e.currentTarget.select()} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
  onBlur={()=>{let x=text.trim()!==''&&isFinite(+text)?clip(+text,min,max):v;set(String(fmt(x)));if(Math.abs(x-v)>.00001)on(x)}}/>
}
function XYZ({label,values,on,k=1,min,max,step=.5}){
 return <div className="sdXYZ"><small>{label}</small><div>{ary.map((t,i)=><label key={t}>{t}<Num label={label+' '+t} min={min} max={max} step={step} v={values[i]*k} on={x=>on(values.map((a,j)=>i===j?trunc(x/k):a))}/></label>)}</div></div>
}
function Card({data,name,ico=Box}){
 const Icon=ico
 return data?<img draggable={false} src={data} alt=""/>:<span className="sdDefault"><Icon size={19}/></span>
}
function storedPic(key){
 try{const s=localStorage.getItem('scene.poster.'+key);if(/^data:image\/webp;base64,/.test(s))return s}catch{}
}
const Thumb=p=>p.source?.startsWith('lib:')?(p.source.startsWith('lib:own:')?storedPic(p.source.slice(4)):keyURL(p.source.slice(4),'thumb')):pictures[[p.source,p.sec,p.sub].join('/')]||kits[p.source]?.art
const no=()=>{}
export function ItemStart(){
 const [saved,setSaved]=useState([]),[err,error]=useState('')
 const old=drafts()
 useEffect(()=>{api('catalog').then(r=>setSaved(r.items.filter(x=>crafted(x)&&!template(x.key)))).catch(e=>error(e.message))},[])
 return <div className="sd sdHome">
 <nav><a href="/"><Home size={16}/> 选择工作台</a><strong>实物创作</strong><a href="/?scene=1">去场景搭建 <ArrowUpRight size={15}/></a></nav>
 <main><div className="sdEyebrow">01　／　独立装配</div><h1>从哪里开始做这一件？</h1>
 <p>从 <a href="/?item=blank&source=lib">博物馆取两件 ↗</a>，用「面轴配合」拼到一起。也可以 <a href="/?item=mate&look=paint">试装两个基本体 ↗</a></p>
 <div className="sdChoice">
 <a href={link('blank')} className="sdNew"><div className="sdCover"><div><Plus size={44} strokeWidth={1.2}/></div></div><b>从空台开始</b><span>选基本体、现成部件或博物馆藏品</span><em>新建实物 ↗</em></a>
 {Object.values(kits).map((a,i)=><a href={link(a.id)} key={a.id}><div className="sdCover"><img src={a.art}/></div><b>{a.name}</b><span>{['提盖与取样','快拆与卸下瓶组','天线收放与面板检修'][i]}</span><em>拿副本试装 ↗</em></a>)}
 </div>
 <div className="sdEntry"><h3>装好后试动作 <small>六种可调整的运动预设</small></h3>
 <div className="sdDemos">{Object.entries(examples).map(([k,obj])=><a key={k} href={link('try-'+k)}><img src={obj.poses[1].pic}/><span>{motions[k].name}</span></a>)}</div>
 <h3>用面和轴定位 <small>选两个基准，试装后再确认</small></h3><div className="sdFlex mtStart"><a href="/?item=blank&source=lib">从博物馆拖两件 ↗</a><a href="/?item=mate&look=paint">重合 · 方块</a><a href="/?item=mate-axis&look=paint">同轴 · 圆筒</a><a href="/?item=mate-angle&look=paint">夹角 · 支臂</a></div>
  <h3>继续做手上的实物</h3><div className="sdFlex">
 <a href={link('import')}>从配方文件打开</a>
 {old.slice(0,6).map(r=><a key={r.doc.uid} href={link('draft-'+r.doc.uid)}>{r.doc.name} <span>暂存</span></a>)}
 {saved.slice(0,8).map(r=><a key={r.key} href={link(r.key)}>{itemName(r.name)} <span>成品</span></a>)}</div>
 {err&&<p>{err}</p>}
 <h3>二维单件</h3><div className="sdFlex"><a href="/?draw=empty">空白灰形画板</a><a href="/?ifx=scan">从画册拆件</a><a href="/?ifx=1">生物与关节</a><a href="/?demo=rig">试二维绑定</a></div></div>
 </main></div>
}
function Sources({catalog,add}){
 const [family,set]=useState(param.get('source')==='lib'?'lib':'base'),[term,search]=useState('')
 const q=term.trim().toLowerCase()
 const list=useMemo(()=>{
  let rows=[]
  if(family==='base')rows=Object.entries(primitiveNames).map(([k,name])=>({p:piece(k,k,name),note:'基本几何'}))
  else if(family==='parts')for(const k of Object.keys(kits))rows.push(...kitParts(k).filter(a=>!a.sub).map(p=>({p,note:kits[k].name})))
  else rows=catalog.filter(a=>family==='mine'?crafted(a):!crafted(a)).filter(a=>!q||[a.name,a.cat,a.en,a.tags,a.key,a.id,a.no,a.group].join(' ').toLowerCase().includes(q)).slice(0,64).map(a=>({p:piece(a.key,'lib:'+a.key,itemName(a.name)),note:a.family==='piece'?(a.series||'散件')+' · '+a.no:a.family==='group'?'装配组 · '+a.object:a.cat||'馆藏',img:template(a.key)?.art||(a.family==='own'?storedPic(a.key):keyURL(a.key,'thumb'))}))
  return rows.filter(a=>['base','parts'].includes(family)?[a.p.name,a.note].join(' ').includes(q):true)
 },[catalog,family,q])
 return <><div className="sdSub">{Object.entries({base:'基本体',parts:'拆件',lib:'博物馆',mine:'成品'}).map(([k,v])=><button key={k} aria-pressed={family===k} onClick={()=>{set(k);search('')}}>{v}</button>)}</div>
 <label className="sdSearch"><Search size={15}/><input aria-label="搜部件" value={term} placeholder={family==='lib'?'按名称或标签找藏品':'搜索部件'} onChange={e=>search(e.target.value)}/></label>
 <div className="sdTiles">{list.map(({p,note,img})=><button className="sdPart" key={p.id+p.source} draggable onDragStart={e=>{e.dataTransfer.setData('application/x-item-part',JSON.stringify(p));e.dataTransfer.effectAllowed='copy'}} title={'装入 '+p.name} data-lib-key={family==='lib'?p.source.slice(4):undefined} onClick={()=>add(p)}>
 <Card data={img||Thumb(p)}/><b>{p.name}</b><small>{note}</small></button>)}</div>
 {!list.length&&<p>这里还没有相符的件。</p>}</>
}
function Tree({d,selection,select,change,lone,isolate}){
 const [term,search]=useState('')
 const render=(node='',level=0)=>d.parts.filter(p=>p.parent===node).map(p=><React.Fragment key={p.id}>
 {(!term||p.name.includes(term))&&<div className={'sdLayer '+(p.id===selection?'on':'')} style={{paddingLeft:Math.min(level*12,38)+5}}>
  <button onClick={()=>select(p.id)} aria-label={'选择 '+p.name}><Card data={Thumb(p)}/><span><b>{p.name}</b><small>{(p.fit?'配合 · '+fitTypes[p.fit.rule.type]:p.kind==='fixed'&&!p.parent?'固定基件':modes[p.kind])}{p.kind==='hinge'?' · '+p.value+'°':p.kind==='slide'?' · '+p.value+' cm':''}</small></span></button>
  <button className="sdIcon" title={p.hide?'显示 '+p.name:'隐藏 '+p.name} onClick={()=>change(p.id,{hide:!p.hide})}>{p.hide?<EyeOff/>:<Eye/>}</button>
 </div>}
 {render(p.id,level+1)}</React.Fragment>)
 return <><label className="sdSearch"><Search size={15}/><input value={term} onChange={e=>search(e.target.value)} placeholder="按零件名称查找" aria-label="搜索装配树"/></label>
 <div className="sdTreeTitle"><small>{d.parts.length} 个装配节点</small><button disabled={!selection} aria-pressed={!!lone} onClick={isolate}>{lone?'看全部':'只看所选'}</button></div>
 <div className="sdTree">{render()}</div>
 {!d.parts.length&&<p>先到「加零件」选择基件。</p>}</>
}


function Properties({d,q,quick,fitting,modify,setPart,parts,tool,setTool,lib,setEdge,armed,remove,duplicate,message}){
 const [tab,choose]=useState('配合')
 const choices=d.parts.filter(v=>!down(d.parts,q.id).has(v.id))
 const [ref,target]=useState(q.parent||choices[0]?.id||''),[gap,space]=useState(0)
 const holder=choices.find(p=>p.id===ref)||choices[0]
 const [expanded,expand]=useState(q.kind==='free')
 useEffect(()=>{if(q.parent)target(q.parent)},[q.parent])
 const mate=kind=>{
  const parent=kind==='free'?'':holder?.id||''
  let m=rebase(d.parts,q,parent,kind)
  const box=lib.get(q)?.box;if(box)m.origin=vc(box.getCenter(vec([0,0,0])).multiply(vec(m.s)))
  modify(m);setTool('orbit')
 }
 const stick=where=>{
  if(!holder||!lib.get(q)||!lib.get(holder))return
  try{
   const a=align(d.parts,q,holder,where,lib.get(q).box,lib.get(holder).box,gap)
   modify(a);setTool('orbit');message('已对齐并挂到 '+holder.name+'，移动基件会一起走。')
  }catch(e){message(e.message)}
 }
 const active=['hinge','slide'].includes(q.kind),degree=q.kind==='hinge'
 const slots=[...new Set([...(lib.get(q)?.slots||[]),...(q.device&&!q.device.off?['iron','steel','brass']:[])])]
 const shape=lib.get(q)?.box
 const size=shape?vc(shape.getSize(vec([0,0,0])).multiply(vec(q.s))).map(e=>fmt(e*100)):[]
 return <><div className="sdPropTitle"><Card data={Thumb(q)}/><label><input aria-label="部件名称" value={q.name} maxLength={36} onChange={e=>modify({name:e.target.value})}/><small>{size.join(' × ')} cm</small></label>
 <button title="复制部件" className="sdIcon" onClick={duplicate}><Copy/></button><button className="sdIcon" title="移除部件" onClick={remove}><Trash2/></button></div>
 <div className="sdTabs">{['配合','位置','材质'].map(k=><button key={k} aria-pressed={tab===k} onClick={()=>choose(k)}>{k}</button>)}</div>
 {tab==='配合'&&<>
 {choices.length>0&&<div className="mtLaunch">
 <button onClick={()=>fitting(q.fit?q:null)}><Focus size={15}/>{q.fit?'编辑面轴配合':'选面或轴拼合'} <span aria-hidden="true">↗</span></button>
 <p>{q.fit?fitTypes[q.fit.rule.type]+' · '+parts.get(q.parent)?.name+(q.fit.stop?' · 两组基准':''):'在视口分别点两件，选择重合、同轴或夹角。'}</p>
 </div>}
 <div className="sdGroup"><label className="sdField">基件<select aria-label="配合基件" value={holder?.id||''} disabled={!holder} onChange={e=>target(e.target.value)}>{!holder&&<option value="">世界坐标</option>}{choices.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
 <p className="sdDim">{q.parent?'当前跟随 '+parts.get(q.parent)?.name:q.kind==='fixed'?'这是基件，位置已固定。':'当前没有上级基件。'} 选择基件后，点下方一种配合。</p>
 {holder&&<div className="sdQuick"><button className="sdQuickToggle" aria-expanded={expanded} onClick={()=>expand(!expanded)}><Boxes size={15}/>一键配合与姿态 <ChevronDown size={15}/></button>
 {expanded&&<><div className="sdPair">{Object.entries(motions).map(([key,m])=><button disabled={!shape||!lib.get(holder)} key={key} title={m.hint} onClick={()=>quick(holder,key,gap)}>{m.name}</button>)}</div>
 <p className="sdDim">{holder.source==='sleeve'&&q.source==='tray'?'选「前向抽拉」将托盘收进机匣，过大的尺寸会自动缩小，预留滑道间隙。可撤销。':'按外框重新贴合当前件，设轴、限位和三个姿态。可撤销。间隙在下方调整。'}</p></>}</div>}
 <div className="sdPair">{Object.entries(modes).map(([k,v])=><button key={k} onClick={()=>mate(k)} aria-pressed={q.kind===k}>{k==='fixed'&& !holder?'固定基件':v}</button>)}</div>
 {q.kind!=='free'&&<button onClick={()=>{modify(rebase(d.parts,q));setTool('translate')}} className="sdSmall"><Unlink size={14}/>解除配合，保留当前位置</button>}
 {q.kind==='free'&&<button onClick={()=>{modify({...rebase(d.parts,q,'','fixed')});setTool('orbit')}} className="sdSmall"><Anchor size={14}/>固定在当前位置</button>}</div>
 {active&&q.device&&<div className="sdGroup">
 <label className="gdCheck"><input type="checkbox" checked={!q.device.off} onChange={e=>modify({device:{...q.device,off:!e.target.checked}})}/>{degree?'加装轴销与铰链座':q.device.pocket?'加装滑座、前板和拉手':'加装滑杆与导套'}</label>
 {!q.device.off&&<><label className="sdField">连接件粗细<Num label="连接件粗细" v={q.device.gauge} step={.05} min={.45} max={1.7} on={v=>modify({device:{...q.device,gauge:v}})}/> 倍</label>
 <p className="sdDim">{q.device.pocket?'拉手粗细可调。抽屉前板与托盘一起滑动。调整箱体尺寸后，可点前向抽拉重新适配。':'随姿态导出，在拆分预览时隐去。材质可换。'}</p></>}</div>}
 {active&&<div className="sdGroup">
 <div className="sdField">轴向 <div className="sdSegments">{ary.map(k=><button key={k} aria-pressed={q.axis===k} onClick={()=>{if(k!==q.axis)modify({axis:k,device:undefined})}}>{k}</button>)}</div></div>
 <label className="sdField">{degree?'角度 °':'行程 cm'}<Num label={degree?'配合角度':'滑移距离'} v={q.value} step={degree?1:.5} min={q.min} max={q.max} on={v=>modify({value:v})}/></label>
 <input className="sdRange" aria-label="驱动配合" type="range" min={q.min} max={q.max} value={q.value} step={degree?1:.1} onChange={e=>modify({value:+e.target.value},'drive')}/>
 <div className="sdField">限位<Num label="行程下限" v={q.min} max={q.max} min={degree?-360:-500} on={v=>modify({min:v,value:Math.max(q.value,v)})}/>至<Num label="行程上限" v={q.max} min={q.min} max={degree?360:500} on={v=>modify({max:v,value:Math.min(q.value,v)})}/></div>
 {degree&&<><button className="sdWide" aria-pressed={armed} onClick={setEdge}><Focus size={14}/>{armed?'点模型表面指定轴心':'在模型上点轴心'}</button>
 <details><summary>轴心坐标</summary><XYZ label="局部轴心 cm" values={q.origin} k={100} on={v=>modify({origin:v})}/></details></>}
 </div>}
 <div className="sdGroup"><h4>按基件对齐</h4>
 <p className="sdDim">{holder?'按两件局部包围盒定位后保持跟随。同轴按基件的 Y 轴滑移。':'再加一个零件，就可用一键对齐。'}</p>
 <div className="sdTriple">{Object.entries({above:'贴上面',below:'贴下面',left:'靠左',right:'靠右',front:'贴前面',back:'贴后面',center:'居中',axis:'同轴滑移'}).map(([k,v])=><button key={k} disabled={!holder} onClick={()=>stick(k)}>{v}</button>)}</div>
 <label className="sdField">间隙 cm<Num label="对齐间隙" v={gap} on={space} step={.1} min={-200} max={200}/></label></div></>}
 {tab==='位置'&&<><div className="sdGroup"><h4>局部变换</h4>
 <p className="sdDim">零件沿本地坐标变换。修改基件会带动下级。想直接拖动时先解除配合。</p>
 {q.fit?<button className="sdWide" onClick={()=>fitting(q)}>编辑定位、角度和偏移</button>:<><XYZ label="平移 cm" values={q.p} k={100} on={p=>modify({p})}/><XYZ label="旋转 °" values={q.rot} step={1} on={rot=>modify({rot})}/></>}
  <XYZ label="比例 %" values={q.s} min={1} max={5000} step={1} k={100} on={s=>modify({s})}/>
 {!q.fit&&<button className="sdWide" onClick={()=>modify({p:[0,0,0],rot:[0,0,0],s:[1,1,1],value:clip(0,q.min,q.max)})}>恢复装配原位</button>}
 </div></>}
 {tab==='材质'&&<div className="sdGroup">
 <h4>按材料槽替换</h4><p className="sdDim">点选用料后会切到统一材质。只改这一组，位置预设不改变选材。</p>
 {slots.map(s=><div className="sdMaterial" key={s}><span><i style={{background:paints[s].hex}}/>{paints[s].name}</span>
 <select aria-label={'替换 '+paints[s].name} value={q.palette[s]||s} onChange={e=>setPart(s,e.target.value)}>{Object.entries(paints).map(([k,p])=><option value={k} key={k}>{p.name}</option>)}</select></div>)}
 <button className="sdWide" onClick={()=>modify({palette:{}})}>还原本组用料</button>
 </div>}
 </>
}


const initPick={jar:'head',air:'lockA',beacon:'armL'}
function readInitial(k){
 if(own(samples,k)){
  const {name,parts}=samples[k]
  return {...blank(),name,parts:copy(parts)}
 }
 if(k.startsWith('draft-')){
  const u=drafts().find(a=>a.doc.uid===k.slice(6))?.doc
  if(u)try{return ensure(u)}catch{}
 }
 const preset=k.startsWith('try-')?k.slice(4):''
 const d=own(examples,preset)?{...copy(examples[preset]),uid:id()}:start(k)
 const index=Number(param.get('pose'))-1
 return Number.isInteger(index)&&d.poses[index]?applyState(d,d.poses[index]):d
}
export function ItemDesk({route}){
 const [d,setD]=useState(()=>readInitial(route)),current=useRef(d),[catalog,entries]=useState([])
 const [selection,select]=useState(initPick[d.kit]||(d.starter&&d.parts.find(v=>v.id==='active')?.id)||d.parts[0]?.id||''),[page,library]=useState(d.parts.length?'tree':'add')
 const [mode,viewMode]=useState(['paint','lines'].includes(param.get('look'))?param.get('look'):'clay'),[explode,split]=useState(0),[grid,lines]=useState(false),[lone,isolate]=useState(''),[box,focusBox]=useState(false)
 const [axis,setAxis]=useState(false),[armed,aim]=useState(false),[snap,magnet]=useState(true),[tool,setTool]=useState('orbit')
 const [skin,film]=useState(false),[fault,fail]=useState(''),[msg,notice]=useState(''),[working,busy]=useState(''),[stamp,recalc]=useState(0)
 const [pose,setPose]=useState(''),[savePose,form]=useState(false),[done,receipt]=useState(''),[tick,pulse]=useState(0)
 const [ready,loaded]=useState(false),[openImport,importing]=useState(route==='import')
 const actions=useRef({}),renderer=useRef(null),host=useRef(null),picker=useRef(null),serial=useRef(0)
 const stack=useRef({past:[],next:[],last:'',t:0}),status=useRef(null),fit=useRef(true),bounds=useRef(0)
 const ref=useRef(null)
 if(!ref.current)ref.current=new Stock()
 const stock=ref.current
 const parts=partsOf(d),q=parts.get(selection)
 const message=t=>{clearTimeout(status.current);notice(t);status.current=setTimeout(()=>notice(''),4300)}
 const issue=e=>fail(String(e?.message||e))
 const mate=useMates(d,own(samples,route)?(param.get('pick')==='1'?{}:samples[route].selection):null,{
  stock,say:message,fit:()=>{fit.current='pose'},
  enter:()=>{
   const prior={tool,explode,lone,page}
   if(lone||explode)fit.current='pose'
   aim(false);setTool('orbit');split(0);isolate('');form(false);notice('');fail('')
   return prior
  },
  leave:saved=>{
   fit.current='pose'
   if(saved){setTool(saved.tool);split(saved.explode);isolate(saved.lone);library(saved.page)}
   else if(d.parts.length)library('tree')
   message('已取消试装，保留原来的装配。')
  },
  accept:(next,id,rule)=>{
   update(next);select(id);setTool('orbit');library('tree');split(0);isolate('');aim(false)
   message(fitTypes[rule.type]+'配合已应用。可以编辑基准、解除或撤销。')
  }
 })
 const mating=!!mate.s
 function update(next,batch='',remember=true){
  try{ensure(next)}catch(e){issue(e);return}
  const h=stack.current,t=Date.now()
  if(remember){
   if(!batch||h.last!==batch||t-h.t>600)h.past.push(current.current)
   if(h.past.length>64)h.past.shift()
   h.next=[];h.t=t;h.last=batch
  }
  current.current=next;setD(next);fail('');receipt('')
  if(!keep(next))message('浏览器暂存已满，请导出配方文件')
 }
 function change(key,ed,batch=''){
  const a=current.current
  update({...a,pos:Object.keys(ed).every(k=>['palette','name'].includes(k))?a.pos:'',parts:a.parts.map(p=>p.id===key?{...p,...ed}:p)},batch)
 }
 function bring(item){
  ensure(item)
  const nd={...item,uid:id()};fit.current=true
  update(nd);select(initPick[nd.kit]||(nd.starter&&nd.parts.find(v=>v.id==='active')?.id)||nd.parts[0]?.id||'');library(nd.parts.length?'tree':'add')
  split(0);isolate('');importing(false)
 }
 function move(dir){
  const a=stack.current,f=dir?a.next:a.past,t=dir?a.past:a.next
  if(!f.length)return
  const next=f.pop();t.push(current.current);a.last='';update(next,'',false)
  if(!next.parts.some(p=>p.id===selection))select(next.parts[0]?.id||'')
  aim(false);isolate('');split(0);pulse(v=>v+1)
 }
 function pickKey(key){select(key);if(key){library('tree');if(lone)isolate(key)}aim(false)}
 async function add(v,point=null){
  if(working)return
  busy('准备部件');fail('')
  try{
   const parts=current.current.parts
   const p=piece(id(),v.source,v.name,v.sec,v.sub)
   const info=await stock.load(p)
   const pivot=info.box.getCenter(vec([0,0,0]));p.p=[-pivot.x,-info.box.min.y,-pivot.z].map(trunc)
   let more=[]
   if(own(kits,p.source)&&!p.sub){
    more=kitParts(p.source).filter(t=>t.sub&&t.parent===p.sec).map(t=>({...t,id:id(),parent:p.id}))
   }
   if(!parts.length){p.kind='fixed';setTool('orbit')}
   else{
    setTool('translate')
    const reference=parts.find(a=>a.id===selection)||parts[0]
    if(reference&&stock.get(reference)){
     const hit=stock.get(reference).box.clone().applyMatrix4(matrices(parts).get(reference.id))
     p.p[0]+=hit.max.x+.034+info.box.getSize(vec([0,0,0])).x*.5
    }
   }
   if(point){p.p[0]=trunc(point.x-pivot.x);p.p[1]=trunc(point.y-info.box.min.y);p.p[2]=trunc(point.z-pivot.z)}
   const ps=[...parts,p,...more];await stock.loadSet(ps)
   fit.current=true;update({...current.current,parts:ps,pos:''})
   if(p.source.startsWith('lib:')){select(p.id);aim(false)}else pickKey(p.id)
   isolate('');split(0)
   message(parts.length?'刚放入 '+p.name+'。点「面轴配合」在两件上选面或轴。':'第一件已固定为基件。点「加零件」继续。')
  }catch(e){issue(e)}finally{busy('')}
 }
 function duplicate(){
  const a=stock.get(q);if(!a)return
  const v=rebase(d.parts,q),w=a.box.getSize(vec([0,0,0])).x*q.s[0]
  const p={...v,id:id(),name:q.name.slice(0,22)+' 副本',p:[v.p[0]+w+.025,...v.p.slice(1)]}
  fit.current=true;update({...d,pos:'',parts:[...d.parts,p]});select(p.id);setTool('translate');isolate('');split(0)
 }
 function remove(){
  if(!q)return
  const ps=d.parts.filter(a=>a!==q).map(p=>p.parent===q.id?rebase(d.parts,p):p)
  update({...d,pos:'',parts:ps,poses:d.poses.filter(f=>f.drive!==q.id)});select(ps[0]?.id||'');isolate('');if(!ps.length)library('add')
 }
 function preset(f){
  const skipped=d.parts.filter(q=>f.values[q.id]&&(f.values[q.id].parent!==q.parent||f.values[q.id].kind!==q.kind))
  const next=applyState(d,f)
  const prior=d.poses.find(p=>p.name===d.pos)
  const sameGroup=prior&&(f.drive?f.drive===prior.drive:f.motion&&prior.motion)
  fit.current=sameGroup&&!lone&&!explode?false:'pose'
  update(next);isolate('');split(0);aim(false);setTool('orbit')
  if(skipped.length)message('已跳过更换配合的 '+skipped.length+' 个部件')
 }
 function quick(holder,key,gap){
  if(working||!q)return
  try{
   const {doc,add}=mechanism(d,q,holder,stock,key,gap)
   const pics=renderer.current.cards(add.map(p=>applyState(doc,p)),stock)
   add.forEach((v,i)=>{v.pic=pics[i]})
   fit.current=true;split(0);isolate('');aim(false);setAxis(true);setTool('orbit')
   update(doc);message((doc.parts.find(v=>v.id===q.id)?.device?.pocket?'托盘已适配内腔':motions[key].name)+' · 已在底部加入 '+add.map(p=>p.name).join('、'))
   requestAnimationFrame(()=>{const b=host.current?.closest('.sdRoot')?.querySelector('.sdPoseList');if(b)b.scrollLeft=b.scrollWidth})
  }catch(e){issue(e)}
 }
 function storePosition(){
  const name=pose.trim().slice(0,24)
  if(!name||d.poses.some(f=>f.name===name))return message('请输入不重复的姿态名称')
  const pic=renderer.current?.cards([d],stock)[0]
  update({...d,poses:[...d.poses,{name,values:frame(d.parts),custom:true,pic}],pos:name});form(false);setPose('');message('已记录姿态「'+name+'」')
 }
 function backup(){
  download(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}),(d.name||'实物')+'.item.json')
 }
 async function deliver(type){
  if(working)return
  busy('正在组装网格');fail('')
  try{
   const stem=(d.name.trim()||'自建实物').slice(0,33)
   const raw=await encodeItem(d,stock,type==='clay')
   if(type==='save'){
    const before=current.current
    const result=await api('import?name='+encodeURIComponent('实物 · '+stem+'.glb'),raw)
    if(before===current.current)receipt(result.key)
    try{
     const photo=renderer.current.cards([d],stock)[0]
     if(photo){
      const recent=Object.keys(localStorage).filter(k=>k.startsWith('scene.poster.own:'))
      for(const k of recent.slice(0,Math.max(0,recent.length-39)))localStorage.removeItem(k)
      localStorage.setItem('scene.poster.'+result.key,photo)
     }
    }catch{}
    keep(before);postItem(result.key);message('已入成品架，可从场景搭建取用。')
   }else download(new Blob([raw],{type:'model/gltf-binary'}),stem+(type==='clay'?' · 灰形':'')+'.glb')
  }catch(e){issue(e)}finally{busy('')}
 }
 actions.current={
  pick:pickKey,move,mate,
  commit:(key,v)=>{if(v.s.some(n=>n<.001||n>100)){message('尺寸超出范围');pulse(n=>n+1);return}change(key,v)},
  pivot:(key,p)=>{change(key,{origin:p});aim(false);setAxis(true);message('轴心已落在所点表面。可拖动角度试转。')},backup
 }
 useEffect(()=>{
  let view
  try{
   view=viewport(host.current,{pick:k=>actions.current.pick(k),commit:(...a)=>actions.current.commit(...a),pivot:(...a)=>actions.current.pivot(...a),feature:(...a)=>actions.current.mate.pick(...a)})
   renderer.current=view
  }catch(e){issue('无法启动三维预览。'+e.message);return}
  let running=true
  api('catalog').then(c=>{if(running){stock.register(c.items);entries(c.items)}}).catch(issue)
  if(route.startsWith('own:')){
   busy('正在打开馆藏配方')
   reopen(route).then(a=>{if(running)bring(a)}).catch(issue).finally(()=>busy(''))
  }
  function keys(e){
   const session=actions.current.mate
   if(session.s){
    if(e.key==='Escape'){e.preventDefault();session.cancel();return}
    const field=['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName)
    if(!field&&e.key==='Backspace'){e.preventDefault();session.stepBack()}
    if(!field&&e.key.toLowerCase()==='f')view.focus()
    if(!field&&(e.ctrlKey||e.metaKey)&&['s','z','y'].includes(e.key.toLowerCase()))e.preventDefault()
    return
   }
   if(e.key==='Escape'){aim(false);isolate('');form(false);importing(false);setTool('orbit')}
   if(['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName))return
   if(e.ctrlKey||e.metaKey){
    const k=e.key.toLowerCase()
    if(k==='z'||k==='y'){e.preventDefault();actions.current.move(k==='y'||e.shiftKey)}
    else if(k==='s'){e.preventDefault();actions.current.backup()}
   }
   else if(e.key.toLowerCase()==='f')view.focus(null,true)
  }
  document.addEventListener('keydown',keys)
  return ()=>{running=false;clearTimeout(status.current);serial.current++;view.close();stock.dispose();document.removeEventListener('keydown',keys)}
 },[])
 useEffect(()=>{
  const view=renderer.current,rev=++serial.current;if(!view)return
  const wait=d.parts.some(a=>!stock.get(a));if(wait)loaded(false)
  stock.loadSet(d.parts).then(()=>{
   if(rev!==serial.current)return
   view.show(mate.view,stock,{selected:selection,mode,explode:mating?0:explode,grid,lone:mate.s?.only||(!mating?lone:''),box,axis:axis||armed,pivot:armed,snap,tool:mating?'orbit':tool,skin,fit:fit.current,mating:mating?{...mate.s,lib:stock,preview:mate.preview}:null})
   fit.current=false;loaded(true)
   if(wait)recalc(n=>n+1)
  }).catch(e=>{if(rev===serial.current){loaded(true);issue(e)}})
 },[d,selection,mode,explode,grid,lone,box,axis,armed,snap,tool,skin,tick,mate.s])
 const updateQ=(patch,batch='')=>change(selection,patch,batch)
 const path=parts.get(q?.parent)
 const tally=d.parts.reduce((n,p)=>n+(stock.get(p)?.faces||0),0)+(d.parts.some(p=>p.device)?gearTriangles(d,stock,matrices(d.parts)):0)
 const setPart=(key,v)=>{updateQ({palette:{...q.palette,[key]:v}});viewMode('paint')}
 const spot=()=>{if(armed)aim(false);else{split(0);aim(true);updateQ({value:clip(0,q.min,q.max)});setTool('orbit');setAxis(true)}}
 const file=async e=>{
  const f=e.target.files?.[0];if(!f)return;e.target.value=''
  try{if(f.size>2e6)throw Error('配方文件不能超过 2 MB');const a=ensure(JSON.parse((await f.text()).replace(/^\uFEFF/,'')));await stock.loadSet(a.parts);bring(a)}
  catch(e){issue(e)}
 }
 const place=e=>{
  e.preventDefault()
  if(mating){mate.changes({problem:'先应用配合或取消试装，再添加零件。'});return}
  const arg=e.dataTransfer.getData('application/x-item-part')
  if(!arg)return
  try{
   const p=JSON.parse(arg)
   if(!p.source||(!own(kits,p.source)&&!own(primitiveNames,p.source)&&!stock.library.has(p.source.slice(4))))throw Error('请从零件栏拖入')
   add(p,renderer.current.land?.(e))
  }catch(e){issue(e)}
 }


 return <div className={'sd sdRoot'+(mating?' mtActive':'')}>
 <header>
 <a className="sdBack" href={link('1')}><Boxes size={20}/> 实物创作</a>
 <a className="sdPick" href={link('1')}>换样件</a>
 <input disabled={mating} className="sdName" value={d.name} aria-label="实物名称" onChange={e=>update({...d,name:e.target.value},'name')} maxLength={33}/>
 <button className="sdIcon" onClick={()=>move(false)} disabled={mating||!stack.current.past.length} title="撤销"><Undo2/></button>
 <button className="sdIcon" onClick={()=>move(true)} disabled={mating||!stack.current.next.length} title="重做"><Redo2/></button>
 <span className="sdGrow"/>
 <input ref={picker} type="file" hidden accept=".item.json,.json" onChange={file}/>
 <button disabled={mating} onClick={()=>picker.current.click()} title="打开本机实物配方">打开配方</button>
 <button disabled={mating} onClick={backup}><Save size={15}/>存配方</button>
 <button disabled={mating||!d.parts.length||!!working} onClick={()=>deliver(mode==='paint'?'glb':'clay')} title={mode==='paint'?'下载已着色 GLB':'下载去材质和标记的灰模 GLB'}><Download size={15}/>{mode==='paint'?'材质':'灰模'} GLB</button>
 <button className="sdAction" disabled={mating||!d.parts.length||!!working} onClick={()=>deliver('save')} title="保存当前装配和完整材质，不带预览拆分位移"><Package size={16}/> 存入成品架</button>
 <a className="sdJump" href={'/?scene=1'+(done?'&take='+encodeURIComponent(done):'')} target="_blank" rel="noopener">场景搭建 ↗</a>
 </header>
 <aside className="sdLeft">
  {mating?<MateParts m={mate} doc={d} thumb={Thumb}/>:<>
  <div className="sdStep"><em>01</em><h3>装配实物</h3></div>
 <div className="sdTabs"><button onClick={()=>library('tree')} aria-pressed={page==='tree'}>装配树</button><button onClick={()=>library('add')} aria-pressed={page==='add'}><Plus size={15}/>加零件</button></div>
 <div className="sdScroll">{page==='tree'?<Tree d={d} selection={selection} select={pickKey} change={change} lone={lone} isolate={()=>{fit.current=true;isolate(lone?'':selection)}}/>:<Sources add={add} catalog={catalog}/>}</div>
 <div className="sdShelfNote">{page==='tree'?'缩进表示跟随关系。隐藏基件时，下级也会隐藏。':'点击添加，或拖到视口。空台上的第一件自动固定。'}</div></>}
 </aside>
 <section className="sdCenter">
  <div className="sdToolbar">
   <div className="sdSegments">{Object.entries({clay:'灰模',lines:'结构线',paint:'统一材质'}).map(([k,v])=><button key={k} aria-pressed={mode===k} onClick={()=>viewMode(k)}>{v}</button>)}</div>
   <span className="sdGrow"/>
   {!mating&&<button className="mtEnter" disabled={d.parts.length<2||!ready||!!working} onClick={()=>mate.open()} title={d.parts.length<2?'先放入两件':'在两件上拾取几何基准'}><Focus size={15}/>面轴配合</button>}
   {!mating&&[[MousePointer2,'orbit','选取与环绕'],[Move3d,'translate','平移'],[Rotate3d,'rotate','旋转'],[Scale3d,'scale','缩放']].map(([Icon,k,v])=><button className="sdIcon" key={k} title={v} disabled={k!=='orbit'&&(!q||q.kind!=='free'||explode>0)} aria-pressed={tool===k} onClick={()=>setTool(k)}><Icon/></button>)}
   <button className="sdIcon" title="显示网格" aria-pressed={grid} onClick={()=>lines(!grid)}><Grid3x3/></button>
   <button className="sdIcon" title="适合视口" onClick={()=>renderer.current.focus()}><Maximize2/></button>
  </div>
  <div className="sdViewport" onDragOver={e=>e.preventDefault()} onDrop={place}>
   <div className={'sdGL'+(armed||mate.s?.slot?' armed':'')} ref={host}/>
   <div className="sdOverlayTitle">{mating?<><small>{mate.s.slot?'正在拾取':mate.s.before?'配合前':'配合预览'}</small><span>{mate.s.slot?mate.s.only?parts.get(mate.s.only)?.name:'在模型上点选':fitTypes[mate.s.rule.type]}</span></>:d.parts.length?<><small>{d.pos||'自定姿态'}</small><span>{lone?'仅看所选':explode?'拆分预览':q?.name||'总装'}</span></>:null}</div>
   {ready&&!d.parts.length&&<div className="sdBlank"><b>先放一个基件</b><p>从左栏放两件，点上方「面轴配合」。<br/>也可以 <a href="/?item=mate&look=paint">拿灯室与覆顶试装 ↗</a></p><button onClick={()=>add(piece('base','block','圆角箱体'))}>放入圆角箱体</button></div>}
   {openImport&&<div className="sdBlank"><b>从实物配方继续</b><p>选择由这里保存的 .item.json 文件。</p><button onClick={()=>picker.current.click()}>选择配方</button><button onClick={()=>importing(false)}>取消</button></div>}
   {(!ready||working)&&!fault&&<div className="sdLoad">{working||'正在准备装配…'}</div>}
   {(fault||!mating&&(done||armed||msg))&&<div className={'sdToast'+(fault?' bad':'')} role="status">{fault|| (done?<><Check size={16}/>{param.has('actor')?'已存为副本，回原场景点「换入新姿态」。':<>已入库 <a href={'/?scene=1&take='+encodeURIComponent(done)} target="_blank" rel="noopener">去场景取这件 ↗</a></>}</>:armed?'在实物表面点一下放置轴心，按 Esc 取消':msg)}
    <button className="sdIcon" onClick={()=>{fail('');receipt('');notice('');aim(false)}}><X/></button></div>}
   <div className="sdCompass">{[ ['正',[0,0,1]],...(mating?[['背',[0,0,-1]],['左',[-1,0,0]]]:[]),['侧',[1,0,0]],['顶',[0,1,.00001]],...(mating?[['底',[0,-1,.00001]]]:[]),['斜',[.48,.337,1]] ].map(([tag,axis])=><button key={tag} title={tag+'视图'} onClick={()=>renderer.current.focus(axis)}>{tag}</button>)}</div>
  </div>
  {mating?<><MateBar m={mate}/><PickStrip m={mate} parts={parts} doc={d}/></>:<>
  <div className="sdSplit"><span>拆分预览</span><input type="range" aria-label="拆分预览" min="0" max="120" step="1" value={Math.round(explode*100)} onChange={e=>{fit.current=true;split(+e.target.value/100);aim(false)}}/><output>{Math.round(explode*100)}%</output>
  <button onClick={()=>{fit.current=true;split(explode?0:.82);aim(false)}}>{explode?'合拢':'看拆分'}</button>
  {mode!=='paint'&&d.parts.some(p=>p.source==='jar')&&<button aria-pressed={skin} onClick={()=>film(!skin)}>罩体</button>}
  <button aria-pressed={box} onClick={()=>focusBox(!box)}>外框</button><button aria-pressed={snap} onClick={()=>magnet(!snap)}>吸附</button></div>
  <div className="sdPoses"><div className="sdStep"><em>02</em><h3>组合姿态</h3><small>预设会改实物，拆分只供查看</small><span className="sdGrow"/><button disabled={!d.parts.length||!!explode||!!lone} title="合拢并显示全部部件后记录姿态" onClick={()=>{form(!savePose);setPose('')}}><Plus size={14}/>存为姿态</button></div>
  {savePose?<form onSubmit={e=>{e.preventDefault();storePosition()}}><input value={pose} maxLength={24} autoFocus aria-label="新姿态名称" placeholder="给当前姿态取个名字" onChange={e=>setPose(e.target.value)}/><button className="sdAction" type="submit">记住位置</button><button type="button" onClick={()=>form(false)}>取消</button></form>:
  <div className="sdPoseList">{d.poses.map((a,i)=><div key={a.name} className="sdPreset"><button key={a.name} title={(a.drive?parts.get(a.drive)?.name+' · ':'')+a.name} onClick={()=>preset(a)} aria-pressed={d.pos===a.name}><Card data={a.custom&&/^data:image\/webp;base64,/.test(a.pic)?a.pic:pictures[d.kit+'@'+i]} ico={Camera}/><span>{a.name}</span></button>{a.custom&&<button className="sdIcon sdRemove" title={'移除姿态 '+a.name} onClick={()=>update({...d,pos:d.pos===a.name?'':d.pos,poses:d.poses.filter(o=>o!==a)})}><X/></button>}</div>)}
  {!d.poses.length&&<p>摆好或调整配合后点「存为姿态」。同一件可以保存多个位置。</p>}</div>}
  </div>
  </>}
 </section>
 <aside className="sdRight">
  {mating?<MatePanel m={mate}/>:<>
  <div className="sdStep"><em>03</em><h3>配合与用料</h3><span className="sdGrow"/><button className="sdIcon" title="定位所选 · F" disabled={!q} onClick={()=>renderer.current.focus(null,true)}><Focus/></button></div>
  <div className="sdScroll">{q?<Properties key={q.id} quick={quick} fitting={mate.open} d={d} q={q} parts={parts} modify={updateQ} setPart={setPart} tool={tool} setTool={setTool} lib={stock} armed={armed} setEdge={spot} remove={remove} duplicate={duplicate} message={message}/>:<div className="sdHelp">
  <h3>开始装配</h3><b>1　放基件</b><p>选一件硬壳、支架或简单几何体，作为其他部件的支点。</p>
  <b>2　加活动件</b><p>点「加零件」，选第二件。点「面轴配合」分别选两件的面或轴。要做掀盖、开门和伸缩，选「一键配合与姿态」。</p>
  <b>3　试一组姿态</b><p>拖动配合滑条，记录收纳、展开或检修姿态。最后点「统一材质」检查用料。</p>
  <b>4　放进场景</b><p>存入成品架，在场景里按名称取用。</p></div>}</div>
  </>}
 </aside>
 <footer><span>{d.parts.length} 个节点 · {tally.toLocaleString()} 个三角面</span><span>{mating?'面轴配合':q?path?'跟随 '+path.name+'　/　'+modes[q.kind]:modes[q.kind]:'点选零件'}　·　左键环绕　右键平移　滚轮缩放</span><span>{mating?'应用前不写入配方':'独立实物配方　/　不改场景'}</span></footer>
 </div>
}
