import React,{useState,useRef,useEffect} from 'react'
import {Plus,Download,Upload,Shapes,Search,RefreshCw,Save,FolderPlus,LibraryBig} from 'lucide-react'
import {api} from './document'
import {warn,note,downloadBlob,doc,guarded} from './control'
import {Select,Btn,Row} from './common'
import {uid,blankFlat,rnd} from './block'
import {inherit} from './ifx/catalog'
import {solve,family,descendants,attach,local,pins,pinNames} from './joints'
import {tied,stackLayout,compile} from './structure'
import {cleanGraph} from './solid'
import {art,ink,mark,selectedBlock,selectedZone,changeArt,chooseZone} from './flat'
export const unitDrag='application/x-scene-unit'
// A slow first read must not replace a newer list returned after importing a part.
let shelfRead=0
export async function readUnits(){
 const request=++shelfRead
 try{
  const units=await api('units')
  if(request===shelfRead)mark({units})
 }catch(error){
  if(request===shelfRead)throw error
 }
}
function extents(items){
 const p=[Infinity,Infinity,-Infinity,-Infinity]
 for(const t of items){
  const a=t.rot*Math.PI/180,w=Math.abs(t.w*Math.cos(a))+Math.abs(t.h*Math.sin(a)),h=Math.abs(t.w*Math.sin(a))+Math.abs(t.h*Math.cos(a))
  p[0]=Math.min(p[0],t.cx-w/2);p[1]=Math.min(p[1],t.cy-h/2);p[2]=Math.max(p[2],t.cx+w/2);p[3]=Math.max(p[3],t.cy+h/2)
 }
 return {x:(p[0]+p[2])/2,y:(p[1]+p[3])/2,w:p[2]-p[0],h:p[3]-p[1]}
}
export function template(scope='connected',name=''){
 const o=art(),l=selectedZone(),s=selectedBlock()
 if(!s&&['single','connected','branch'].includes(scope))throw Error('请先选中一个形体或构件')
 let layers=scope==='scene'?o.layers.filter(v=>v.shapes.length&&!v.hidden):[l]
 if(!layers.length)throw Error('当前没有可入库的分区')
 if(['single','connected','branch'].includes(scope)){
  const ids=scope==='single'?new Set([s.id]):scope==='connected'?family(l.shapes,s):descendants(l.shapes,s.id)
  if(scope==='branch'&&s.graph){
   for(let n=0;n<l.shapes.length;n++){
    const size=ids.size
    for(const a of l.shapes)if(ids.has(a.mount))ids.add(a.id)
    if(size===ids.size)break
   }
  }
  layers=[{...l,shapes:l.shapes.filter(a=>ids.has(a.id)).map(a=>({...a,mount:ids.has(a.mount)?a.mount:undefined,joint:ids.has(a.joint?.to)?a.joint:undefined,socket:a.joint&&!ids.has(a.joint.to)?a.joint.pin:a.socket}))}]
 }
 const items=layers.flatMap(l=>l.shapes)
 if(!items.length)throw Error('该分区没有形体')
 const e=extents(items),k=Math.min(1.6,1450/e.w,1450/e.h)
 const v=blankFlat(Math.max(128,Math.ceil(e.w*k)+24),Math.max(128,Math.ceil(e.h*k)+24))
 v.layers=layers.map(z=>({...z,lock:false,hidden:false,print:undefined,stale:undefined,partial:undefined,shapes:z.shapes.map(t=>({...t,cx:rnd((t.cx-e.x)*k+v.w/2),cy:rnd((t.cy-e.y)*k+v.h/2),w:rnd(t.w*k),h:rnd(t.h*k)}))}))
 v.scale=k;v.weight=o.weight;v.lines=o.lines;v.ink=o.ink
 return {format:'studio.shape/1',name:name.trim()||(scope==='scene'?doc().name:scope==='zone'||!s?l.name:s.name+(items.length>1?' · '+items.length+'件':'')),art:inherit(v,o)}
}
export function insertUnit(key,center=null){
 return guarded('读取结构件与共边关系',async()=>{
  const o=art(),t=await api('units?key='+encodeURIComponent(key))
  if(t.format!=='studio.shape/1'||o!==art())throw Error('当前画板已经改变，请重试')
  const a=t.art,e=extents(a.layers.flatMap(l=>l.shapes))
  const factor=ink().unitScale||'fit'
  const k=factor==='fit'?Math.min(1/a.scale,o.w*.58/e.w,o.h*.84/e.h):+factor/a.scale
  if(!Number.isFinite(k)||k<=0)throw Error('无效的结构件尺度')
  const layers=a.layers.map((l,i)=>{
   const ids=new Map(l.shapes.map(s=>[s.id,uid()])),groups=new Map()
   for(let q of l.shapes)if(q.graph)groups.set(q.graph.family,uid())
   const shapes=stackLayout(l.shapes.map(s=>{
    const x=(s.cx-e.x)*k+(center?.x??o.w/2),y=(s.cy-e.y)*k+(center?.y??o.h/2)
    const v={...s,cx:rnd(x),cy:rnd(y),w:rnd(s.w*k),h:rnd(s.h*k),id:ids.get(s.id),mount:ids.get(s.mount),joint:s.joint?{...s.joint,to:ids.get(s.joint.to)}:undefined}
    if(s.graph){cleanGraph(s.graph);v.graph={...s.graph,family:groups.get(s.graph.family)}}
    return v.graph?compile(v):v
   }))
   return {...l,id:uid(),name:t.name+(a.layers.length>1?' · '+l.name:''),shapes:solve(shapes),lock:false,hidden:false,print:undefined,libraryKey:key}
  })
  if(o.layers.length+layers.length>64)throw Error('超过 64 分区，请分批使用')
  const mode=ink().unitMode,zone=selectedZone(),aim=selectedBlock()
  let next={...o,layers:[...o.layers,...layers],proof:undefined}
  let l=layers.find(l=>l.shapes.some(s=>s.graph))||layers.at(-1)
  let s=l.shapes.find(q=>q.graph?.kind==='story')||l.shapes.find(q=>!q.joint&&!q.mount)||l.shapes[0]
  if(mode==='zone'||mode==='snap'){
   if(layers.length!==1)throw Error('多区结构请用「新建分区」以保留各区关系')
   if(!zone||zone.hidden||zone.lock)throw Error('请选中可见且未锁定的分区')
   const chunk=l.shapes.map(t=>({...t,libraryKey:key}))
   let host=zone.shapes
   if(mode==='snap'){
    if(!aim||aim.cut)throw Error('请先选择一个实心接收件')
    const roots=chunk.filter(t=>!t.joint&&!t.mount)
    if(roots.length!==1||roots[0].cut)throw Error('请选择只有一个根的构件，或改成放入当前区')
    const base=roots[0]
    s=base
    if(base.graph||aim.graph){
     if(!base.graph||!aim.graph)throw Error('建筑只能接建筑，关节件要接普通形体')
     if(aim.graph.kind==='roof')throw Error('尖顶不能承重，请选中它下方的墙身')
     const top=chunk.filter(q=>!chunk.some(v=>v.mount===q.id))
     if(top.length!==1)throw Error('只支持一列连续的共边件')
     const above=host.find(q=>q.mount===aim.id)
     if(above&&top[0].graph.kind==='roof')throw Error('已有上层。请先移除上层或选用不带尖顶的墙身')
     if(above)host=host.map(t=>t===above?{...t,mount:top[0].id}:t)
     base.mount=aim.id
     const ix=host.findIndex(t=>t.id===aim.id)+1
     host=[...host.slice(0,ix),...chunk,...host.slice(ix)]
    }else{
     const socket=base.socket||pins.centre
     if(!Array.isArray(socket)||socket.length!==2||!socket.every(Number.isFinite))throw Error('没有有效关节接点')
     const at=center?local(aim,[center.x,center.y]):pins[ink().unitSite||'east']
     const joint=attach(base,aim,socket,at)
     host=[...host,...chunk.map(v=>v===base?joint:v)]
    }
   }else host=[...host,...chunk]
   l={...zone,shapes:solve(stackLayout(host)),print:undefined,stale:false,partial:false}
   next={...o,layers:o.layers.map(t=>t===zone?l:t),proof:undefined}
  }
  next=inherit(next,a)
  await api('flat/validate',{art:next})
  if(o!==art())throw Error('画布已改变，未添加')
  changeArt(next)
  chooseZone(l.id,s?.id);mark({mode:'gray',tool:s?.graph?'mesh':mode==='snap'||l.shapes.some(t=>t.joint?.to===s?.id)?'hinge':'select'})
  note(mode==='snap'?'已接到 '+aim.name+' · 可一次撤销':mode==='zone'?'已加入当前区 · 保留内部连接':'已加入独立副本 · '+layers.length+' 区 · 新编号独立联动')
 })
}
export function UnitShelf({c}){
 const [name,setName]=useState(''),[range,which]=useState(''),[q,filter]=useState(''),file=useRef(null)
 const s=selectedBlock(),l=selectedZone(),scope=range||(s?'connected':'zone')
 useEffect(()=>{readUnits().catch(warn)},[])
 const entries=(c.units||[]).filter(u=>u.name.toLowerCase().includes(q.toLowerCase()))
 const keep=(file=null)=>guarded('保存结构件，不带渲染底片',async()=>{
  if(file?.size>18*1024*1024)throw Error('结构件文件过大')
  const data=file?JSON.parse((await file.text()).replace(/^\uFEFF/,'')):template(scope,name)
  if(!data?.art?.scale||data.format!=='studio.shape/1'||!Number.isFinite(data.art.scale)||data.art.scale<=0)throw Error('请选择工坊导出的 .shape.json 文件')
  const val=await api('units',data)
  await readUnits();filter('');setName('');note('结构件已保存 · '+val.name+' · '+val.parts+' 形体')
 })
 const get=key=>guarded('准备结构件文件',async()=>{
  const r=await api('units?key='+encodeURIComponent(key))
  downloadBlob(new Blob([JSON.stringify(r)],{type:'application/json'}),r.name+'.shape.json')
 })
 return <div className="unitShelf">
  <Row><Select value={scope} title="结构件入库范围" choices={{connected:'所选与相接件',branch:'本件和子件',single:'仅所选形体',zone:'所选分区',scene:'全画板可见区'}} on={which}/>
   <input value={name} maxLength={45} aria-label="结构件名称" placeholder={scope==='scene'?doc().name:scope==='zone'?l.name:s?.name||'结构件名'} onChange={e=>setName(e.target.value)}/></Row>
  <Row><Btn label="存结构件" title="保存为独立结构件" icon={FolderPlus} cls="pale" onClick={()=>keep()}/><Btn label="导入" title="导入结构件文件" icon={Upload} onClick={()=>file.current?.click()}/><input ref={file} hidden type="file" accept=".json" onChange={e=>{const v=e.target.files[0];e.target.value='';if(v)keep(v)}}/>
  <Btn title="重读结构件库" icon={RefreshCw} onClick={()=>readUnits().catch(warn)}/></Row>
  <Row><input placeholder="搜我的结构件…" aria-label="结构件检索" value={q} onChange={e=>filter(e.target.value)}/>
   <Select title="放置比例" choices={{fit:'适应画板','1':'原尺寸','.5':'半尺寸','2':'两倍'}} value={c.unitScale||'fit'} on={unitScale=>mark({unitScale})}/></Row>
  <Row cls="fgrow">
   <Select title="结构件放置方式" value={c.unitMode||'loose'} choices={{loose:'新建分区',zone:'放入当前区',snap:'接到选中件'}} on={unitMode=>mark({unitMode})}/>
   {c.unitMode==='snap'&&(!s?<small>请先选接收件</small>:s.graph?<small>上方插入 · 共边</small>:<Select title="点击放置的接点" choices={Object.fromEntries(Object.entries(pinNames).map(([a,b])=>[a,'接到'+b]))} value={c.unitSite||'east'} on={unitSite=>mark({unitSite})}/>)}
  </Row>
  {c.unitMode==='snap'&&s&&!s.graph&&<small className="draftHint">单击用指定接点，拖入用落点。父件为「{s.name}」</small>}
  <div className="scroll localUnits">
   {entries.length?entries.map(a=><div key={a.key}>
    <button draggable title={'拖放结构件 · '+a.name} onClick={()=>insertUnit(a.key)} onDragStart={e=>{e.dataTransfer.setData(unitDrag,a.key);e.dataTransfer.effectAllowed='copy'}}>
     <img draggable={false} loading="lazy" src={a.photo} alt=""/>
     <div><b>{a.name}</b><small>{a.zones} 区 · {a.parts} 形 · {a.modules} 构件</small></div>
    </button>
    <Btn title={'下载结构件 · '+a.name} icon={Download} onClick={()=>get(a.key)}/>
   </div>):<p>先在右侧制作构件，选好入库范围，存下无贴图的形体、结构线、面向和连接关系。换工程后可以拖出一套独立副本。</p>}
  </div>
 </div>
}
