import React,{useState,useRef,useEffect} from 'react'
import {api} from '../document'
import {Slice,Plug} from './Room'
import {seriesNames,records} from './catalog'
const qr=new URLSearchParams(location.search)
const pad=n=>String(n).padStart(2,'0')
const shelf=(query)=>api('ifx',query)
const link=(p,node='')=>p.flow?'/?flow='+p.flow+'&overview=1'+(node?'&node='+node:''):'/?unit='+p.key
function Gallery(){
 const [items,set]=useState([]),[stage,mount]=useState('gray'),[error,warn]=useState('')
 useEffect(()=>{shelf({op:'samples'}).then(t=>set(t.items)).catch(e=>warn(e.message))},[])
 return <section className="ixGallery">
  <div className="ixHeadline">
   <div><small>图形拆分</small><h1>从图片拆出可编辑的部件</h1>
    <p>把有权使用的 PNG 或 JPEG 图片放入 scene/data/pages 后刷新。示例页由程序绘制。</p></div>
   <div className="ixModes" aria-label="预览阶段">
    <button aria-pressed={stage==='gray'} onClick={()=>mount('gray')}>01　结构灰形</button>
    <button aria-pressed={stage==='beauty'} onClick={()=>mount('beauty')}>02　统一渲染</button>
   </div></div>
  {error&&<p role="alert">{error}</p>}
  <div className="ixTrio">{items.map((p,i)=><article key={p.code}>
   <a className="ixSpec" href={link(p,stage==='gray'?'concept':'compare')} title={'放大查看'+p.name}>
    <img alt={p.name+(stage==='gray'?'结构灰形':'统一渲染')} src={p[stage]}/>
   </a>
   <div className="ixMeta"><span>0{i+1}　/　{p.total} 形体 · {p.total-1} 关节</span>
    <h2>{p.name}</h2><p>{p.story.trigger}</p></div>
   <div className="ixActions">
    {p.flow&&<><a className="ixPrime" href={link(p)}>工作流画布 ↗</a>
     <a href={link(p,'splitter')}>切口</a><a href={link(p,'socket')}>试装</a><a href={link(p,'finish')}>着色</a></>}
    <a href={'/?unit='+p.key}>灰稿副本</a>
    <a className="jgShortcut" href={'/?unit='+p.key+'&fit='+(i===2?'symbiote':i===0?'arthrodial':'sinew')} title="用灰稿副本试装，不修改正式工程">连接与蒙皮</a>
   </div>
  </article>)}</div>
  <div className="ixByline"><p>在正式画布上操作会写回工程。想自由试装，先开灰稿副本，再点「工作流」。</p>
   <a href="/?ifx=scan">从另一页拆一件 →</a></div>
 </section>
}
function PageBox({page,oid,choose,manual,change,draw,toggle,busy}){
 const [w,h]=page.size
 const drag=useRef(null)
 const at=e=>{
  let p=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse())
  return [Math.min(1,Math.max(0,p.x/w)),Math.min(1,Math.max(0,p.y/h))]
 }
 const move=e=>{
  if(!drag.current||!draw||busy)return
  let [x,y]=drag.current,[a,b]=at(e)
  change([Math.min(x,a),Math.min(y,b),Math.max(x,a),Math.max(y,b)].map(v=>+v.toFixed(6)))
 }
 const box=(v,hot,id,click=null)=>{
  let [x,y,r,b]=v
  return <g key={id} onClick={click} style={{cursor:draw?'crosshair':'pointer'}}>
   <rect x={x} y={y} width={r-x} height={b-y} fill={hot?'#f4b86622':'transparent'} stroke={hot?'#ff932d':'#183638'} strokeWidth={hot?3:1.5} vectorEffect="non-scaling-stroke" strokeDasharray={hot?'':'6 3'}/>
   <rect x={x} y={y} width={w*.063} height={w*.042} fill={hot?'#e98d34':'#113a41'}/>
   <text x={x+w*.009} y={y+w*.032} fill={hot?'#131d1a':'white'} fontSize={w*.031} fontWeight="bold">{id}</text>
  </g>
 }
 return <div className="ixPage">
  <svg viewBox={'0 0 '+w+' '+h} aria-label="原页与自动候选" style={{cursor:draw?'crosshair':'default'}}
   onPointerDown={e=>{if(draw&&!busy){e.currentTarget.setPointerCapture(e.pointerId);drag.current=at(e);move(e)}}}
   onPointerMove={move} onPointerUp={e=>{move(e);drag.current=null}} onPointerCancel={()=>drag.current=null}>
   <image href={page.pic} width={w} height={h} preserveAspectRatio="none"/>
   {!draw?page.items.map((p,i)=>box(p.box,p.oid===oid,pad(i+1),()=>!busy&&choose(p.oid))):manual&&box(manual.map((x,i)=>x*[w,h][i%2]),true,'M')}
  </svg>
  <div className="ixInline"><span>{page.fmt}　{page.member||('第 '+page.seq+' 页')}</span>
   <button disabled={busy} aria-pressed={draw} onClick={toggle}>{draw?'回到自动框':'手动拉框'}</button></div>
 </div>
}
function saveFile(unit){
 const link=document.createElement('a')
 const url=URL.createObjectURL(new Blob([JSON.stringify(unit)],{type:'application/json'}))
 link.href=url;link.download=unit.art.ifx.records[0].ref.key+'.shape.json';link.click()
 window.setTimeout(()=>URL.revokeObjectURL(url),2500)
}
function Pieces({unit,commit,saved,busy}){
 const r=records(unit.art)[0]
 const [code,choose]=useState(r.pieces[2]?.code||r.pieces[1].code)
 const q=r.pieces.find(s=>s.code===code)
 const [ports,show]=useState(false),[pin,axis]=useState(null)
 const pick=k=>{axis(null);choose(k)}
 return <div className="ixOutputs">
  <div className="ixInline"><strong>{seriesNames[r.mask]} · {r.cuts.length} 刀 / {r.pieces.length-1} 件</strong>
   <button aria-pressed={ports} onClick={()=>show(!ports)}>{ports?'看拆分':'看接口'}</button></div>
  <div className="ixResult">
   {ports?<Plug q={q} pin={pin||q.ports.plug} pick={axis}/>:<Slice r={r} piece={q} pick={pick} adjusted={null} shift={0}/>}
  </div>
  <select value={code} aria-label="查看零件" onChange={e=>pick(e.target.value)}>
   {r.pieces.slice(1).map(v=><option key={v.code} value={v.code}>{v.code}　{v.name}</option>)}</select>
  <p>{ports?'金色插入，蓝色朝向。点图试轴只作预览，在「插接试装」里可正式改轴。':r.cuts.length?'核对切口和细线。保存后，在「工作流」里可以改刀、取单件、接到别的形体。':'没有找到可信的窄口，保留整件。可另选遮罩或用手动框。'}</p>
  <div className="ixActions">
   {saved?<a className="ixPrime" href={'/?unit='+saved.key}>打开灰形副本 →</a>:<button className="ixPrime" disabled={busy} onClick={commit}>存入结构件库</button>}
   <button disabled={busy} onClick={()=>saveFile(unit)}>下载结构文件</button></div>
 </div>
}
const presets=[[1,1,"示例页"]]
function Picker(){
 const [books,load]=useState([]),[model,available]=useState(true)
 const [n,book]=useState(Number(qr.get('book'))||1),[seq,turn]=useState(qr.get('seq')||'1')
 const [page,read]=useState(null),[oid,select]=useState(null)
 const [draw,drawing]=useState(false),[manual,change]=useState(null)
 const [mask,method]=useState('auto'),[unit,show]=useState(null),[saved,save]=useState(null)
 const [busy,wait]=useState(''),[error,warn]=useState('')
 const entry=books.find(b=>b.n===n)
 const reset=()=>{save(null);show(null);warn('')}
 const choose=k=>{select(k);reset()}
 const clear=()=>{read(null);select(null);drawing(false);change(null);reset()}
 const job=async(label,run)=>{
  if(busy)return
  wait(label);warn('')
  try{await run()}catch(e){warn(e.message)}finally{wait('')}
 }
 const view=(id,s,box='')=>job('查找原页和候选框',async()=>{
  book(id);turn(String(s));clear()
  const result=await shelf({op:'page',book:id,seq:Number(s)})
  read(result);choose(result.items.find(u=>u.oid===box)?.oid||result.items[0]?.oid)
  if(!result.items.length)drawing(true)
 })
 const extract=()=>job('分离纸面，找切口与接口',async()=>{
  reset()
  show(await shelf({op:'split',book:page.book,seq:page.seq,source:page.source,mask,...(draw?{manual}:{oid})}))
 })
 const commit=()=>job('保存到本机结构件库',async()=>save(await api('units',unit)))
 useEffect(()=>{shelf({op:'list'}).then(a=>{
  load(a.books);available(a.masks)
  const b=a.books.find(x=>x.n===n)
  if(!b){book(a.books[0].n);turn('1')}
  else if(b.present)view(n,seq,qr.get('oid'))
 }).catch(e=>warn(e.message))},[])
 const ready=page&&(draw?manual&&manual[2]>manual[0]&&manual[3]>manual[1]:!!oid)
 const preview=page?.items.find(q=>q.oid===oid)
 return <section className="ixPicker">
  <div className="ixBookRow">
   <label>画册　{books.filter(b=>b.present).length} / {books.length}
    <select aria-label="选择画册" disabled={!!busy} value={n} onChange={e=>{book(+e.target.value);turn('1');clear()}}>
     {books.map(b=><option key={b.n} value={b.n} disabled={!b.present}>{pad(b.n)}　{b.title} · {b.kind}{b.present?'':'　离线'}</option>)}</select></label>
   <label>{entry?.kind==='PDF'?'文件页':'包内图序'}　/ {entry?.size||'—'}
    <input aria-label="画页序号" type="number" step="1" min="1" disabled={!!busy} max={entry?.size} value={seq}
     onChange={e=>{turn(e.target.value);clear()}} onKeyDown={e=>{if(e.key==='Enter')view(n,seq)}}/></label>
   <button className="ixPrime" onClick={()=>view(n,seq)} disabled={!!busy||!entry?.present||!seq}>读这一页</button>
   <div className="ixQuick"><span>定位</span>{presets.map(([a,b,v])=><button key={v} disabled={!!busy}
    aria-pressed={n===a&&Number(seq)===b} onClick={()=>view(a,b)}>{v}</button>)}</div>
  </div>
  <div role="status" className={'ixStatus'+(error?' bad':'')}>{error||busy&&busy+'…'||(!model?'图片目录尚未就绪。':draw?'在左边的原页拖出一个矩形，四周留少许余量。':'点选原页虚框或中间缩图，再选遮罩。图序含书内插图，可能与印刷页码不同。')}</div>
  <div className="ixColumns">
   <section><h3>01　原页</h3>{page?<PageBox {...{page,oid,choose,manual,change,draw,busy:!!busy}} toggle={()=>{drawing(!draw);change(null);reset()}}/>:<p>选择画册，读取本机文件。</p>}</section>
   <section><h3>02　取形范围　{page?.items?.length??'—'} 候选</h3>
    <div className="ixCandidates">{page?.items.map((r,i)=><button key={r.oid} disabled={!!busy} aria-pressed={!draw&&r.oid===oid}
     onClick={()=>{drawing(false);choose(r.oid)}} title={r.oid}><img src={r.url} alt={'候选 '+(i+1)}/><span>{pad(i+1)}</span></button>)}
     {page&&!page.items.length&&<p>这一页没有自动候选，可以手动拉框。</p>}</div>
    <div className="ixSubmit"><span>{draw?'手动选框':preview?.oid||'未选框'}</span>
    <select value={mask} aria-label="取形遮罩" disabled={!!busy} onChange={e=>{method(e.target.value);reset()}}>
     <option value="auto">自动选择遮罩</option>
     {Object.entries(seriesNames).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select>
    <button className="ixPrime" disabled={!!busy||!ready||!model} onClick={extract}>自动拆件 →</button></div>
   </section>
   <section><h3>03　结构线与接口</h3>
    {unit?<Pieces unit={unit} key={unit.name} saved={saved} busy={!!busy} commit={commit}/>:<div className="ixEmpty">
     {!draw&&preview&&<img src={preview.url} alt="待取形"/>}
     <p>{busy||'在这里检查去掉纸色、纹理和光影之后的结构，确认后再保存。'}</p></div>}
   </section>
  </div>
 </section>
}
export function IfxDesk(){
 const scan=qr.get('ifx')!=='gallery'
 return <main className="ixDesk"><nav>
  <a className="ixHome" href="/"><img src="/brand.svg" alt=""/>编辑器-场景搭建</a><i>/</i><b>图片目录</b>
  <a aria-current={!scan?'page':undefined} href="/?ifx=gallery">使用说明</a>
  <a aria-current={scan?'page':undefined} href="/?ifx=scan">新拆一页</a><span>本机　·　二维结构件</span>
 </nav>{scan?<Picker/>:<Gallery/>}</main>
}
