import React,{useMemo,useEffect,useRef,useState} from 'react'
import {X,RotateCcw,ChevronDown,Scan,Box,Layers,Download,Focus,ArrowRight,Move,Unlink,Check} from 'lucide-react'
import {useFitting,closeFit} from './dock'
import {enlarge} from './preview'
import {organic,endpoints,checkEnds} from './tissue'
import {globalPoint,propose,recommend,cleanFit,hingePoint,wrapDeg,findSeat,bindAt,contact,ringPath,drawBox,isFit} from './model'
import {addFitting,target} from './assemble'
import {choices,titleOf,thumb} from './profiles'
import {prepare} from './paint'
import {glb} from './anatomy'
import {Volume} from './Volume'
import {art,changeArt,chooseZone,mark,selectedZone} from '../flat'
import {useSession,ui,doc,snapDoc,note,guarded,downloadBlob} from '../control'
import {act,F} from '../flow'
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
const fmt=n=>Math.round(n*10)/10
const cell=(label,v,max,vary,fn,min=0,step=1)=><label className="jgRange"><span>{label}</span><output>{vary}</output>
 <input aria-label={label} value={v} min={min} max={max} step={step} type="range" onChange={e=>fn(+e.currentTarget.value)}/></label>
function TypeThumbnail({type}){
 if(type==='arthrodial')return <svg viewBox="0 0 100 56" aria-hidden="true">
   <path d="M22 14 Q48 22 78 13 L75 44 Q51 34 22 46Z" fill="#437d7a" stroke="#7ebab0" strokeWidth="2"/>
   {[34,43,52,61,70].map(x=><path key={x} d={'M'+x+' 17 q-6 12 -1 24'} fill="none" strokeWidth="3.5" stroke="#b0d2b9"/>)}
   <path fill="#d9bf8d" stroke="#5c473b" strokeWidth="2" d="M6 11 L28 5 L34 12 L30 46 L26 51 L6 44Z M94 12 L77 6 L70 10 L66 45 L71 52 L94 43Z"/>
   <path stroke="#a84a2e" strokeWidth="4" d="M25 8 L21 49 M80 9 L76 48"/>
  </svg>
 if(organic(type)){
  const alien=type==='symbiote'
  return <svg viewBox="0 0 100 54" aria-hidden="true">
   <path fill="#26393e" stroke="#6aa495" d="M9 37 C26 47 52 2 81 8 L94 23 C78 42 65 36 47 44 S21 48 9 37"/>
   {[0,1,2,3].map(i=><path key={i} d={'M9 '+(34+3*i)+' C32 '+(45+2*i)+' 53 '+(2+10*i)+' 88 '+(11+4*i)} stroke={alien?'#82cdbc':i%2?'#edbb97':'#cc765e'} strokeWidth="3.9" strokeLinecap="round" fill="none"/>)}
   {alien&&[0,1,2].map(i=><circle key={i} cx={35+15*i} cy={36-6*i} r="3.2" fill="#ffc86a" stroke="#57423a"/>)}
  </svg>
 }
 let q=thumb(type),point=p=>p.map((v,i)=>v*1.16-.08+(i%2?-.21:0)).join(' ')
 return <svg viewBox="0 0 1 .58" aria-hidden="true">{q.facets.map((v,i)=><polygon key={i} points={point(v.pts)} fill={{wall:'#d6d2b7',steel:'#659296',glass:'#32545a',ink:'#162225',rust:'#a76445',brass:'#d49952'}[v.mat]} stroke="#101719" strokeWidth=".009"/>)}</svg>
}
function Outline({l,box,who}){
 const el=useRef(null)
 useEffect(()=>{
  const cvs=el.current;if(!cvs)return
  const c=cvs.getContext('2d')
  c.clearRect(0,0,200,160);c.save()
  const full=l.shapes.flatMap(ringPath)
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity
  for(let t of full)for(let i=0;i<t.length;i+=2){x=Math.min(x,t[i]);y=Math.min(y,t[i+1]);r=Math.max(r,t[i]);b=Math.max(b,t[i+1])}
  const k=Math.min(180/(r-x||1),134/(b-y||1))
  c.translate(100,80);c.scale(k,k);c.translate(-(r+x)*.5,-(b+y)*.5)
  for(let s of l.shapes){
   c.fillStyle=isFit(s)?'#ffc486':s.id===who?'#92dccc':'#81989b'
   for(let t of ringPath(s)){
    c.beginPath();for(let i=0;i<t.length;i+=2)c.lineTo(t[i],t[i+1]);c.closePath();c.fill()
   }
  }
  c.strokeStyle='#f5bf7c';c.lineWidth=2.7/k;c.strokeRect(box.x,box.y,box.size,box.size)
  c.restore()
 },[l,box,who])
 return <canvas className="jgOverview" width="200" height="160" ref={el}/>
}
function Plane({o,l,trial,box,mode,where,place,guide,marks,ghost}){
 const el=useRef(null),cvs=useRef(null),[msg,message]=useState('')
 const k=box.size/620,u=trial.m,t=trial.s
 useEffect(()=>{
  const abort=new AbortController()
  const timer=setTimeout(async()=>{
   try{
    message('试算中')
    const b=await enlarge(o,ghost?l:{...l,shapes:trial.shapes},box,mode,720,abort.signal)
    if(abort.signal.aborted||!cvs.current)return
    const c=cvs.current.getContext('2d')
    c.clearRect(0,0,720,720);c.drawImage(b,0,0)
    message('')
   }catch(e){if(!abort.signal.aborted)message(e.message)}
  },mode==='gray'?10:88)
  return ()=>{abort.abort();clearTimeout(timer)}
 },[o,l,trial,box,mode,ghost])
 const uv=p=>globalPoint(u,p)
 const wc=(a)=>Array.from({length:a.length/2},(_,i)=>uv([a[2*i],a[2*i+1]]))
 const draw=(q,clr,a=1,alpha=.8)=> <polyline points={q.map(v=>v.join(',')).join(' ')} stroke={clr} strokeWidth={a*k} opacity={alpha} fill="none"/>
 const single=(p,label,c)=><g transform={'translate('+p[0]+' '+p[1]+')'}><circle r={k*8.5} fill="#162127" stroke={c} strokeWidth={k*2.4}/>
  <circle r={k*2.55} fill={c}/><text stroke="#102029" fill={c} strokeWidth={k*4.4} paintOrder="stroke" fontSize={k*15} x={13*k} y={-10*k} fontWeight="700">{label}</text></g>
 const at=hingePoint(t)
 const grid=u?.web?.grid
 return <div className={'jgPlane'+(where?' arming':'')} ref={el}>
  <canvas ref={cvs} width="720" height="720" aria-label="关节局部实景"/>
  <svg viewBox={[box.x,box.y,box.size,box.size].join(' ')} aria-label="关节附着画板" onPointerDown={e=>{
    if(where){let b=e.currentTarget.getBoundingClientRect();place([box.x+box.size*(e.clientX-b.left)/b.width,box.y+box.size*(e.clientY-b.top)/b.height])}
   }}>
   {!ghost&&guide&&grid&&<>
    {grid.map((a,i)=>i%2===0?<g key={i}>{draw(wc(a),'#b7ecdb',1.2,.86)}</g>:null)}
    {Array.from({length:grid[0].length/2},(_,i)=><g key={i}>{draw(grid.map(a=>uv([a[i*2],a[i*2+1]])),'#9ee8d6',1.1,.80)}</g>)}
   </>}
   {!ghost&&(marks||where)&&<>
    {where&&ringPath(where==='root'?trial.p:t).map((p,i)=><g key={i}>{draw(Array.from({length:p.length/2+1},(_,j)=>[p[2*j%p.length],p[(2*j+1)%p.length]]),'#8ee3d0',2)}</g>)}
    {u.web&&<>{draw([uv(u.web.root),at,uv(u.web.tip)],'#fae7c2',1.3,.81)}
      {single(uv(u.web.root),'A · 固定','#8df1d4')}{single(uv(u.web.tip),'B · 活动','#9bc8ff')}</>}
    {single(at,'转轴','#ffbf77')}
   </>}
  </svg>
  {msg&&<span className="jgCalc">{msg}</span>}
 </div>
}
function Editor({o,l,selection,choose,items,initial}){
 const {s,p,m}=selection,items0=l.shapes
 const best=recommend(s,p),seed=useMemo(()=>propose(items0,s,p),[s,p,items0])
 const defaults=()=>cleanFit({...seed,...m?.fit,...(choices.some(q=>q.key===initial)?{type:initial}:{}) ,peel:false})
 const [spec,setSpec]=useState(defaults),[turn,setTurn]=useState(0),[point,anchor]=useState(null)
 const [where,pick]=useState(''),[mode,show]=useState('gray'),[err,warn]=useState(''),[zoom,mag]=useState(1)
 const [guide,grid]=useState(false),[marks,labels]=useState(true),[ghost,before]=useState(false)
 const [dimension,setDim]=useState(false),[layer,cut]=useState('window'),[plain,clay]=useState(false)
 const [pending,load]=useState(false)
 const biological=organic(spec.type),ring=spec.type==='arthrodial'
 const update=q=>{setSpec(v=>cleanFit({...v,...q}));warn('');before(false)}
 const fresh=()=>{setSpec(defaults());setTurn(0);anchor(null);pick('');warn('');before(false);mag(1);grid(false)}
 const setup=useMemo(()=>{
  try{
   const arm=point?bindAt(s,p,point):s
   const e=biological&&!spec.ends?endpoints(p,arm,spec,{},true,items0):spec.ends
   const model={...spec,ends:e}
   return {trial:addFitting(items0,s.id,{point,turn:turn+s.joint.turn,model,id:'trial_'+s.id.slice(0,64)})}
  }catch(e){return {problem:e.message}}
 },[s,p,point,spec,turn,items0])
 const t=setup.trial,web=t?.m?.web
 const box=useMemo(()=>drawBox(p,point?bindAt(s,p,point):s,{...spec,scale:1},zoom),[point,p,s,spec.ratio,zoom])
 const seat=useMemo(()=>findSeat(p,s),[p,s])
 const shown=items.findIndex(z=>z.l===l&&z.s===s)
 const rollback=()=>{update({ends:undefined,direction:0,reach:1});anchor(null);pick('')}
 const chooseType=k=>{update({type:k,peel:false,ends:undefined,under:false});pick('');grid(false);if(!organic(k))setDim(false)}
 const position=v=>{
  try{
   if(where==='joint'){
    const xy=contact(p,s,v)
    if(xy.both<0)throw Error('这个点不在两段的重叠区。请点两件重合处。')
    anchor(v);update({ends:undefined})
   }else{
    const pin=point?bindAt(s,p,point):s
    const e=t.m.fit.ends
    const part=where==='root'?p:s
    let a=v
    if(where==='tip'){
     const u=hingePoint(t.s),ang=-turn*Math.PI/180,dx=v[0]-u[0],dy=v[1]-u[1]
     a=[u[0]+dx*Math.cos(ang)-dy*Math.sin(ang),u[1]+dx*Math.sin(ang)+dy*Math.cos(ang)]
    }
    const roots={root:globalPoint(p,e.root),tip:globalPoint(s,e.tip),[where]:a}
    update({ends:endpoints(p,pin,spec,roots,true,items0)})
   }
   pick('')
  }catch(e){warn(e.message)}
 }
 const pickMode=k=>{if(dimension)setDim(false);before(false);pick(k===where?'':k);labels(true);warn('')}
 const busy=pending||!!ui().busy
 const locked=l.lock||l.hidden
 const status=web?.folded?'转角过大，外皮发生翻折。缩小角度或厚度。':t?.contact?.both<0?'转轴离开了两件的实体重叠区。先校正转轴。':''
 const submit=async(paint=false,remove=false)=>{
  if(locked||busy)return
  if(!remove&&(status||!t))return
  load(true);warn('')
  const caption=remove?'拆除关节构件':titleOf(spec.type)+' / '+s.name
  const main=async()=>{
   try{
    if(o!==art())throw Error('工程已变动。请取消并重新打开关节。')
    const next=addFitting(items0,s.id,remove?{remove:true}:{point,turn:s.joint.turn+turn,model:{...t.m.fit,peel:false}})
    const made=await prepare(snapDoc(),o,l,next.shapes,s.id,paint,remove)
    if(o!==art())throw Error('绘制过程中分区已变化，未覆盖原工程')
    changeArt(made.next);chooseZone(l.id,s.id);mark({mode:paint?'paint':'gray',tool:'hinge'})
    closeFit()
    const message=caption+' · '+made.action
    if(ui().desk!=='flow')note(message)
    return message
   }catch(e){warn(e.message);throw e}
  }
  if(ui().desk==='flow')await act(caption,main)
  else await guarded(caption,main)
  load(false)
 }
 const exportRig=async()=>{
  if(!web||busy)return
  try{load(true);const data=await glb(t.m);downloadBlob(new Blob([data],{type:'model/gltf-binary'}),s.name+'-'+titleOf(spec.type)+'.glb')}
  catch(e){warn(e.message)}finally{load(false)}
 }
 const direct=type=>{setDim(false);show(type);before(false);if(type!=='gray'){labels(false);grid(false)}}
 const rerange=(v)=>{setTurn(v);before(false);warn('')}
 const instruction=where==='joint'?'点两段重合处重放转轴':where==='root'?'在青色轮廓内点 A 端附着处':where==='tip'?'在青色轮廓内点 B 端附着处':''
 return <div className="jgModal" role="dialog" aria-modal="true" aria-label="连接与蒙皮">
  <header><span className="jgIcon"><Layers size={17}/></span><h2>连接与蒙皮</h2><span className="jgCrumb">{l.name}　/　{p.name}　→　{s.name}</span>
   <div className="jgSpacer"/><span className="jgDraft">{ui().desk==='flow'?'提交后写回织':'独立试装'}</span>
   <button title="取消试装" disabled={busy} onClick={closeFit}><X size={19}/></button></header>
  <div className="jgMain">
   <aside className="jgLibrary">
    <h3><small>01</small>选择关节</h3>
    <select aria-label="试装的关节" value={shown} onChange={e=>choose(items[+e.target.value])} disabled={busy}>
     {items.map((q,i)=><option key={q.l.id+'-'+q.s.id} value={i}>{q.m?'◆ ':''}{q.s.name}　/　{q.p.name}</option>)}
    </select>
    <h3><small>02</small>连接方式</h3>
    <div className="jgTypes">{choices.map(v=><button key={v.key} aria-pressed={spec.type===v.key} title={v.label} onClick={()=>chooseType(v.key)}>
     <TypeThumbnail type={v.key}/><span><b>{v.label}</b><small>{v.tag}</small></span>{best===v.key?<em>建议</em>:null}
    </button>)}</div>
    <p className="jgNote">{biological&&!ring?'前后两端各自固定。先检查筋束附着，再合上外皮看屈伸。':choices.find(v=>v.key===spec.type)?.hint}</p>
    {m&&<button disabled={locked||busy} className="jgDetach" onClick={()=>submit(false,true)}><Unlink size={14}/>拆除并还原轴件</button>}
   </aside>
   <section className="jgFocus">
    <nav>
     {[['gray','灰形'],['tone','明暗'],['beauty','着色']].map(([k,name])=><button key={k} onClick={()=>direct(k)} aria-pressed={!dimension&&k===mode&&!ghost}>{name}</button>)}
     {biological&&<button aria-pressed={dimension} onClick={()=>{setDim(!dimension);pick('');before(false)}}><Box size={14}/>立体剖面</button>}
     <div className="jgSpacer"/>
     {!dimension&&<button title="对照打开时的原件" onClick={()=>{before(!ghost);pick('')}} aria-pressed={ghost}>原件</button>}
    </nav>
    <section className="jgCanvas">
     {t&&(!dimension?<><Plane {...{o,l,trial:t,box,mode,where,place:position,guide,marks,ghost}}/>
     <Outline l={l} box={box} who={s.id}/></>:web&&<Volume shape={t.m} mode={layer} gray={plain} angle={o.angle}/>)}
     {!t&&<div className="jgProblem">{setup.problem}</div>}
     {instruction&&<span className="jgInstruct">{instruction}</span>}
     {ghost&&<span className="jgInstruct">打开时的原件</span>}
    </section>
    <div className="jgBar">
    {dimension?<>{[['skin',ring?'完整环膜':'完整外皮'],['window',ring?'纵剖环膜':'切开外皮'],['core',ring?'内部牵拉束':'内部筋束']].map(([k,v])=><button key={k} onClick={()=>cut(k)} aria-pressed={layer===k}>{v}</button>)}
     <div className="jgSpacer"/><button aria-pressed={plain} onClick={()=>clay(!plain)}>无材质</button></>:
     <>{biological&&<><button aria-pressed={!!spec.peel} onClick={()=>update({peel:!spec.peel})}>{ring?(spec.peel?'合上甲膜':'剥开甲膜'):(spec.peel?'合上外皮':'剥开外皮')}</button>
      <button aria-pressed={guide} onClick={()=>grid(!guide)}>蒙皮网格</button></>}
     <button aria-pressed={marks} onClick={()=>labels(!marks)}>轴点</button>
     <div className="jgSpacer"/>
     <button aria-label="缩小局部" onClick={()=>mag(clamp(zoom-.25,.5,2.25))}>−</button><button onClick={()=>mag(1)}>{Math.round(zoom*100)}%</button>
     <button aria-label="放大局部" onClick={()=>mag(clamp(zoom+.25,.5,2.25))}>＋</button></>}
    </div>
    <div className="jgMotion">
     <button onClick={()=>rerange(-28)}>−28°</button><button onClick={()=>rerange(0)}>原姿</button><button onClick={()=>rerange(28)}>+28°</button>
     <label>试转</label><input aria-label="试转活动段" type="range" min="-85" max="85" value={turn} onChange={e=>rerange(+e.target.value)}/><output>{turn>0?'+':''}{turn}°</output>
    </div>
   </section>
   <aside className="jgParams">
    <div className="jgHeader"><h3><small>03</small>{biological?'双端附着':'轴位与叠放'}</h3><button title="恢复试装参数" onClick={fresh}><RotateCcw size={15}/></button></div>
    <div className="jgEnds">
     {biological&&<><button onClick={()=>pickMode('root')} aria-pressed={where==='root'}><b>A</b><span>{p.name}</span>改起点</button>
     <button onClick={()=>pickMode('tip')} aria-pressed={where==='tip'}><b>B</b><span>{s.name}</span>改止点</button></>}
     <button onClick={()=>pickMode('joint')} aria-pressed={where==='joint'}><Focus size={15}/><span>转轴</span>手动改轴</button>
    </div>
    <div className="jgLine"><button title="将转轴移入两件的重合部分，原姿保持不动" disabled={!seat} onClick={()=>{anchor(seat.point);pick('');update({ends:undefined});labels(true);setDim(false)}}>自动校轴</button>
     <button onClick={rollback}>恢复接点</button></div>
    <div className="jgHeader"><h3><small>04</small>{ring?'甲缘与节间膜':biological?'包裹与张力':'装配尺寸'}</h3></div>
    {ring&&cell('膜带占比',Math.round(spec.gap*100),78,Math.round(spec.gap*100)+'%',v=>update({gap:v/100}),34)}
    {cell(ring?'关节粗细':biological?'软组织厚度':'轴套尺寸',Math.round(spec.scale*100),175,Math.round(spec.scale*100)+'%',v=>update({scale:v/100}),46)}
    {cell(biological?'自动附着距离':'接臂长度',Math.round(spec.reach*100),124,Math.round(spec.reach*100)+'%',v=>update({reach:v/100,ends:undefined}),68)}
    {biological?cell('弯曲张力',Math.round(spec.tension*100),100,Math.round(spec.tension*100)+'%',v=>update({tension:v/100})):
     cell('活动侧偏角',spec.direction,130,spec.direction+'°',v=>update({direction:v}),-130)}
    {cell(ring?'环褶数量':biological?'筋束数量':'线条密度',spec.detail,2,ring?(3+spec.detail)+' 道':biological?(web?.count||'—')+' 束':['疏','中','密'][spec.detail],v=>update({detail:v}))}
    {!biological&&<div className="jgLine"><button aria-pressed={!spec.under} onClick={()=>update({under:false})}>最上层</button>
     <button aria-pressed={spec.under} onClick={()=>update({under:true})}>夹在两件间</button></div>}
    {web?<><div className={'jgData'+(web.folded?' alert':'')}><b>{web.grid.length} 排蒙皮　·　{web.count} 条{ring?'内牵拉束':'贯通筋束'}</b>
     <span>两侧弧长 / 参考长　{Math.round(web.strain[0]*100)}%　{Math.round(web.strain[1]*100)}%</span>
     <span>{web.folded?'翻折 '+web.folded+' 格':'网格未翻折'}　·　{t.m.reclaim?.length?'收起 '+t.m.reclaim.map(a=>a.shape.name).join('、'):'两端已绑定'}</span></div>
     <button className="jgExport" disabled={!!status||busy} onClick={exportRig}><Download size={14}/>导出关节蒙皮 GLB</button>
     <p className="jgFine">{ring?'甲缘是硬段，环膜沿两缘连续闭合。剖面为示意，导出完整关节。':dimension?'拖动环绕，滚轮缩放。骨端按附着截面示意，仅导出该关节及双骨权重。':'剥开和网格仅预览。写入保留完整外皮及可再打开的筋束。'}</p></>:
     t&&<div className="jgData"><b>实体搭接　{fmt(t.contact.both)} px</b><span>共用光向 {o.angle}°　·　{t.m.facets.length} 个局部面</span></div>}
   </aside>
  </div>
  <footer>
   <div className={'jgHint'+(err||status?' alert':'')} role="status">{pending?'计算并核对分区…':err||status||setup.problem||(locked?'该分区锁定或隐藏，当前只读。':l.print&&!l.stale?'已有底片。局部上色保留框外，写入灰形撤去本区旧底片。':'当前试装未写入。首次上色会计算当前整区。')}</div>
   <button disabled={busy} onClick={closeFit}>取消</button>
   <button disabled={busy||blocked()} onClick={()=>submit()}>写入灰形</button>
   <button disabled={busy||blocked()} className="jgApply" onClick={()=>submit(true)}><Check size={16}/>{l.print&&!l.stale?'装配并局部上色':'装配并上色'}</button>
  </footer>
 </div>
 function blocked(){return locked||!!status||!t}
}
export function FittingDesk(){
 const {opened}=useFitting(),session=useSession()
 const [targetId,select]=useState(null)
 useEffect(()=>{select(null)},[opened])
 useEffect(()=>{
  if(!opened)return
  const key=e=>{
   if(e.key==='Escape'&&!ui().busy){e.preventDefault();closeFit()}
   if(e.key==='Escape'||(e.ctrlKey||e.metaKey)&&['s','z','y'].includes(e.key.toLowerCase()))e.preventDefault()
   if(e.key!=='Tab'&&e.key!=='Enter'&&e.key!==' ')e.stopPropagation()
  }
  window.addEventListener('keydown',key,true)
  return ()=>window.removeEventListener('keydown',key,true)
 },[opened])
 if(!opened||!art())return null
 const o=art(),selected=targetId||opened
 const items=o.layers.flatMap(l=>l.shapes.filter(t=>t.joint&&!isFit(t)&&!t.cut).map(s=>({l,...target(l.shapes,s.id)})).filter(a=>a.s))
 const l=o.layers.find(x=>x.id===selected.zone),hit=l&&target(l.shapes,selected.shape)
 const choice=hit?{...hit,l}:items[0]
 return <div className="jgShade" onKeyDown={e=>e.stopPropagation()}>
  {choice?<Editor key={choice.l.id+':'+choice.s.id} o={o} l={choice.l} selection={choice} items={items} initial={targetId?'':opened.type}
   choose={x=>select({zone:x.l.id,shape:x.s.id})}/>:
   <section className="jgModal jgMissing"><p>先给实心形体建立关节，再选择连接构件。</p><button onClick={closeFit}>返回</button></section>}
 </div>
}
