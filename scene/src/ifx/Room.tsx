import React,{useState,useMemo,useEffect,useRef} from 'react'
import {register} from './shelf'
import {art,selectedZone,selectedBlock,chooseZone,changeZone,mark,ink,paint,useInk} from '../flat'
import {doc,note,warn,guarded} from '../control'
import {api} from '../document'
import {act,look,leave,surfaceChange} from '../flow'
import {names,codeOf,root,by} from '../flow-schema'
import {palettes,clamp,rnd} from '../block'
import {solve,pivot,pinNames} from '../joints'
import {records,usable,seriesNames,sourceColors,origins,sourceOf,trail,pageName,stepInfo} from './catalog'
import {freeCut,recut,detached,fitPlate} from './cut'
import {plateInput,renderPixels,canvasBytes} from './relief'
const css='ix',fmt=n=>Number(n.toFixed(2)),x2=v=>String(v).padStart(2,'0')
const arr=(v,f)=>v.map((a,i)=>f(a,i))
const dpath=(v,close=false)=>'M'+v.join(' ')+(close?'Z':'')
const pair=(v,c)=>v.map((a,i)=>fmt(c(a,i%2)))
const inkColor='#14282f',yellow='#ffbf67',blue='#64d6ed'
const memory=new Map()
const readNames={hub:'内心',plug:'插入轴',tip:'末端',n:'上缘',e:'右缘',s:'下缘',w:'左缘'}
const nick=k=>readNames[k]||k.replace('cut','切口 ')
const chip=(n,c)=><i style={{background:c}} title={n}/>
function Pic({u,alt=''}){return usable(u)?<img src={u} alt={alt} draggable={false}/>:null}
function go(p,k){let m=by(p,k);if(m)look(m.id)}
export function StepStrip({p,k}){
 const steps=trail.filter(tag=>by(p,tag)),idx=steps.indexOf(k)
 if(idx<0||!p.studio.sourceSteps)return null
 return <div className="ixJump">
  <button disabled={idx<1} title="上一步" onClick={()=>go(p,steps[idx-1])}>‹</button>
  <select aria-label="转到工序" value={k} onChange={e=>go(p,e.target.value)}>{steps.map((tag,i)=><option value={tag} key={tag}>{x2(i+1)}　{names[tag]}</option>)}</select>
  <button title="下一步" disabled={idx===steps.length-1} onClick={()=>go(p,steps[idx+1])}>›</button>
 </div>
}
function Folio({r}){
 const [w,h]=r.ref.size,[x,y,X,Y]=r.ref.box
 return <div className="ixPair">
  <svg viewBox={'0 0 '+w+' '+h} aria-label="原页与候选框">
   <image href={r.pics.page} width={w} height={h} preserveAspectRatio="none"/>
   <path d={'M0 0H'+w+'V'+h+'H0Z M'+x+' '+y+'H'+X+'V'+Y+'H'+x+'Z'} fillRule="evenodd" fill="#13212d88"/>
   {r.ref.altBoxes?.map(([a,b,c,d],i)=><rect key={i} x={a} y={b} width={c-a} height={d-b} stroke="#fff9" fill="none" strokeWidth={3} strokeDasharray="11 8"/>)}
   <rect x={x} y={y} width={X-x} height={Y-y} stroke="#f9a332" strokeWidth={7} fill="none"/>
  </svg>
  <figure><Pic u={r.pics.crop} alt="画页原框"/><figcaption>{r.ref.oid}　{r.ref.cropWH.join(' × ')}</figcaption></figure>
 </div>
}
function Isolate({r}){
 const [mask,choose]=useState(null),key=mask||r.mask
 const [a,set]=useState(.72)
 return <div className="ixMask">
  <div className="ixPair"><figure><Pic u={r.pics.crop}/><figcaption>纸面选框</figcaption></figure>
   <figure><div className="ixMaskStack"><Pic u={r.pics.crop}/><img src={r.pics[key]} style={{opacity:a}} alt="选中遮罩"/></div>
   <figcaption>{seriesNames[key]} · {key===r.mask?'本次采用':'对照候选'}</figcaption></figure>
  </div>
  <div className="ixMasks">{Object.entries(seriesNames).map(([m,label])=>
   <button key={m} className={key===m?'ixOn':''} onClick={()=>choose(m)}><Pic u={r.pics[m]}/>{label}{m===r.mask?' ✓':''}</button>)}
   <label>遮罩 {Math.round(a*100)}% <input type="range" aria-label="遮罩不透明度" min="0" max="1" step=".01" value={a} onChange={e=>set(+e.target.value)}/></label>
  </div>
 </div>
}
export function Slice({r,piece,pick,adjusted,shift}){
 const [w,h]=r.ref.cropWH,size=Math.max(w,h)
 const [exploded,gap]=useState(32),[ghost,see]=useState(false)
 let ex=shift?0:exploded
 return <div className="ixStack">
  <svg viewBox={[-w*.17,-h*.17,w*1.34,h*1.34].join(' ')} aria-label="提取件拆分">
   {ghost&&<image opacity={.64} href={r.pics.crop} width={w} height={h} preserveAspectRatio="none"/>}
   {r.pieces.slice(1).map((q,i)=>{
    let a=q.box,out=pair([a[0],a[1]],(z,j)=>((z+.5*a[j+2])/[w,h][j]-.5)*size*ex*.008)
    const map=v=>pair(v,(z,j)=>z*a[j+2]+a[j]+out[j])
    let on=piece===q
    return <g key={q.code} onClick={()=>pick(q.code)} className="ixPick" opacity={shift?.39:ghost?.68:1}>
     {q.pts.map((p,j)=><path key={j} d={dpath(map(p),true)} stroke={on?yellow:inkColor} fill={on?'#e4dbbf':sourceColors[i%sourceColors.length]} strokeWidth={size*(on?.007:.003)}/>)}
     {q.lines.slice(0,15).map((p,j)=><path d={dpath(map(p))} key={j} fill="none" stroke="#203138" strokeWidth={size*.0023}/>)}
     <title>{q.name} · {q.code}</title>
    </g>
   })}
   {shift&&adjusted?<g pointerEvents="none">
    {adjusted.pts.map((p,i)=><path key={i} d={dpath(pair(p,(v,k)=>adjusted.box[k]+v*adjusted.box[k+2]),true)} fill="#e4dbbf" stroke="#6c5a28" strokeWidth={size*.003}/>)}
    <path d={dpath(adjusted.cutByHand.hits.flat())} stroke={yellow} strokeWidth={size*.008}/>
   </g>:r.cuts.map((q,i)=><g key={i} pointerEvents="none">
    <path d={dpath(q.points)} fill="none" stroke={yellow} strokeDasharray={ex?'7 5':''} strokeWidth={size*.004}/>
    <circle cx={(q.points[0]+q.points[2])/2} cy={(q.points[1]+q.points[3])/2} r={size*.009} fill={yellow} stroke="#5d4531"/>
   </g>)}
  </svg>
  <div className="ixInline"><label>拉开分件 <input aria-label="拉开分件" type="range" disabled={!!shift} min="0" max="62" value={exploded} onChange={e=>gap(+e.target.value)}/></label>
   <button onClick={()=>see(!ghost)}>{ghost?'收起底图':'叠原图'}</button><button onClick={()=>gap(ex?0:32)}>{ex?'原位合拢':'拉开'}</button>
  </div>
 </div>
}
export function Plug({q,pin,pick}){
 const w=q.box[2],h=q.box[3],m=Math.max(w,h),map=p=>pair(p,(n,i)=>n*[w,h][i])
 const point=e=>{
  const el=e.currentTarget,ctm=el.getScreenCTM()
  if(!ctm)return
  let a=new DOMPoint(e.clientX,e.clientY).matrixTransform(ctm.inverse())
  pick([+clamp(a.x/w).toFixed(5),+clamp(a.y/h).toFixed(5)])
 }
 return <svg className="ixPin" viewBox={[-m*.13,-m*.13,w+.26*m,h+.26*m].join(' ')} aria-label="点取插入轴"
   onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);point(e)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))point(e)}}>
  {q.pts.map((p,i)=><path key={i} d={dpath(map(p),true)} fill="#cdd1c3" stroke="#172621" strokeWidth={.009*m}/>)}
  {q.lines.slice(0,15).map((p,i)=><path key={i} d={dpath(map(p))} fill="none" stroke="#2a464e" strokeWidth={.004*m}/>)}
  {Object.entries(q.ports).map(([k,v])=><circle key={k} cx={v[0]*w} cy={v[1]*h} r={.017*m} fill="#46716f" stroke="#e8eeee" strokeWidth={.004*m}><title>{nick(k)}</title></circle>)}
  <line x1={pin[0]*w} y1={pin[1]*h} x2={w*q.ports.tip[0]} y2={h*q.ports.tip[1]} strokeDasharray="6 3" stroke={blue} strokeWidth={m*.009}/>
  {[[pin,yellow],[q.ports.tip,blue]].map(([v,c],i)=><g key={i}><circle cx={v[0]*w} cy={v[1]*h} r={m*(i?.026:.045)} fill={c} stroke={inkColor} strokeWidth={m*.006}/><circle cx={v[0]*w} cy={v[1]*h} r={m*.009} fill={inkColor}/></g>)}
 </svg>
}


function RigView({o,highlight='',origin='',chosen='',onPick,trial=null,live=false}){
 const r=records(o),world=trial
 let gl=world?.shapes?.find(t=>t.id===highlight)
 return <svg aria-label={live?'接入预演':'来源分色'} className="ixRig" viewBox={[-5,-5,o.w+10,o.h+10].join(' ')}>
  <rect x=".5" y=".5" width={o.w-1} height={o.h-1} fill="#122229" stroke="#43585a" strokeDasharray="8 5"/>
  {o.layers.filter(l=>!l.hidden).map(l=><g key={l.id}>
   {(trial?.zone===l.id?trial.shapes:l.shapes).map(s=>{
    const selected=s.id===highlight,asset=s.source?.asset,i=r.findIndex(a=>a.ref.key===asset)
    const col=i<0?'#73858b':sourceColors[i%sourceColors.length],lin=q=>pair(q,(n,i)=>(n-.5)*(i?s.h:s.w))
    let match=!origin||origin===asset||origin==='links'&&i<0
    return <g key={s.id} onClick={()=>onPick(l,s)} transform={'translate('+s.cx+' '+s.cy+') rotate('+s.rot+')'} className="ixPick" data-shape={s.id}>
     {s.pts.map((p,j)=><path key={j} d={dpath(lin(p),true)} fill={s.cut?inkColor:selected?yellow:s.id===chosen?'#82dfda':live?'#84949b':match?col:'#32484e'} stroke={selected?'#ffe6b7':'#172831'} strokeWidth={selected?2.1:1} vectorEffect="non-scaling-stroke"/>)}
     {match&&s.lines?.slice(0,5).map((q,j)=><path key={'f'+j} d={dpath(lin(q))} fill="none" opacity=".48" pointerEvents="none" stroke={inkColor} strokeWidth=".67" vectorEffect="non-scaling-stroke"/>)}
     <title>{s.name} · {s.forge?.code||'补件'}</title>
    </g>
   })}
  </g>)}
  {gl?.joint&&<circle cx={pivot(gl,gl.joint.pin)[0]} cy={pivot(gl,gl.joint.pin)[1]} r={o.w*.012} fill={blue} stroke="#143342" strokeWidth={o.w*.004}/>}
 </svg>
}
function Lamp({o,p}){
 const [coat,choose]=useState(o.ifx?.finish||'hull'),[patina,wear]=useState(o.ifx?.weather??.74)
 const [deg,angle]=useState(o.angle),[style,color]=useState(o.style)
 const [pic,url]=useState(''),[status,set]=useState(''),[test,trial]=useState(''),g=useRef(0)
 const current=JSON.stringify([coat,deg,style,patina])
 const settings=()=>({ifx:{...o.ifx,finish:coat,weather:patina},angle:deg,style})
 const shadow=async(mode='beauty')=>{
  let key=++g.current
  try{
   set('试算中…')
   const a={...o,...settings()},m=Math.min(1,860/Math.max(o.w,o.h))
   const canvas=document.createElement('canvas');canvas.width=Math.round(o.w*m);canvas.height=Math.round(o.h*m)
   const ctx=canvas.getContext('2d')
   for(let layer of o.layers){
    if(layer.hidden||!layer.shapes.length)continue
    if(layer.lock&&!layer.print)throw Error('已锁定的灰稿需要在编辑器里查看。')
    if(layer.lock||!layer.shapes.some(v=>v.forge)){
     if(layer.print){
      const b=await createImageBitmap(await(await fetch('/api/flat/image?k='+encodeURIComponent(layer.print))).blob())
      ctx.globalAlpha=layer.opacity;ctx.drawImage(b,0,0,canvas.width,canvas.height);b.close()
     }else throw Error('请先在编辑器为普通分区上色。')
     continue
    }
    const inp=plateInput(a,layer,mode,m)
    const arr=await renderPixels(inp)
    if(key!==g.current)return
    ctx.globalAlpha=layer.opacity;ctx.drawImage(canvasBytes(inp.width,inp.height,arr),0,0)
   }
   if(key!==g.current)return
   url(canvas.toDataURL('image/webp',.96));trial(current);set(mode==='tone'?'无材质试光 · 未写入':'着色预演 · 未写入')
  }catch(e){if(g.current===key)set(e.message)}
 }
 useEffect(()=>()=>{++g.current},[])
 const commit=()=>act('写入统一表面',async()=>{
  if(art()!==o)throw Error('画面已经改变，请再看一次预览')
  if(!o.layers.some(l=>l.shapes.length&&!l.hidden&&!l.lock))throw Error('没有可重绘的分区')
  surfaceChange(settings())
  const r=await paint(null);url('');set('')
  return (coat==='hull'?'舱内旧漆':'冷光釉面')+' · '+r.proof.length+' 区 · '+deg+'° · '+r.elapsed+' 秒'
 },true,true)
 return <>
  <section className="ixMain"><div className="ixTop"><b>{p.title||o.ifx.title}</b><span>{status||(o.layers.some(l=>l.print)?'当前工程底片':'当前灰形')}</span></div>
   <section className="ixView ixFinish"><Pic u={pic||p.studio.shots?.assembly}/></section>
   <div className="ixInline"><button onClick={()=>{url(p.studio.shots.concept);trial('');set('原灰形')}}>灰形</button>
    <button disabled={status==='试算中…'} onClick={()=>shadow('tone')}>只看明暗</button><button disabled={status==='试算中…'} className="ixOn" onClick={()=>shadow()}>试算新表面</button>
    <button onClick={()=>{url('');set('')}}>已存结果</button>
   </div>
  </section>
  <aside className="nodeTasks ixTools">
   <h4>分区统一着色</h4><p>{stepInfo.finish}</p>
   <label>表面<select value={coat} aria-label="表面" onChange={e=>choose(e.target.value)}><option value="hull">舱内旧漆</option><option value="clean">冷光釉面</option></select></label>
   <label>材料色组<select value={style} aria-label="表面色组" onChange={e=>color(e.target.value)}>{Object.entries(palettes).map(([k,c])=><option key={k} value={k}>{c}</option>)}</select></label>
   <label>主光　{deg}°<input type="range" aria-label="表面主光" min="-180" max="180" value={deg} onChange={e=>angle(+e.target.value)}/></label>
   <label>磨损　{Math.round(patina*100)}%<input disabled={coat!=='hull'} aria-label="磨损" type="range" min="0" max="1" step=".01" value={patina} onChange={e=>wear(+e.target.value)}/></label>
   {pic&&test&&test!==current&&<em>参数已改，请重新试算。</em>}
   <button className="ixApply" disabled={status==='试算中…'||!!(pic&&test&&test!==current)} onClick={commit}>写入未锁定区</button>
   <button onClick={()=>go(p,'compare')}>对照灰形和底片</button>
   <button onClick={()=>leave('','plates')}>进工作台框选重绘</button>
  </aside>
 </>
}


export function IFXRoom({p,k}){
 const o=art(),r=records(o),state=useInk()
 const id=p.studio.id
 const m=memory.get(id)||{}
 const shapeFrom=(key)=>o.layers.flatMap(l=>l.shapes).find(t=>t.id===key)
 let init=selectedBlock()||shapeFrom(o.ifx?.focus)
 let hint=init?.source?.asset||r[0]?.ref.key
 const [key,pick]=useState(m.key||hint),[code,select]=useState(m.code||init?.forge?.code)
 const [hand,custom]=useState(!!m.hand),[line,segment]=useState(m.line||null),[other,invert]=useState(!!m.other)
 const [shift,trim]=useState(m.shift||0),[handle,place]=useState(m.pin||null),[mirror,flip]=useState(m.mirror||false)
 const [site,target]=useState('hub'),[turn,rotate]=useState(0),[span,resize]=useState(19),[replace,swap]=useState(false)
 const [highlight,shine]=useState(init?.id||''),[solo,setSolo]=useState('')
 const rec=r.find(t=>t.ref.key===key)||r[0]
 const q=rec&&(rec.pieces.find(t=>t.code===code)||rec.pieces.find(t=>t.part===1)||rec.pieces[1])
 const qc=useMemo(()=>q&&(hand?freeCut(rec,q,line,other):recut(rec,q,shift)),[q,rec,shift,hand,line,other])
 const trace=v=>{segment(v);place(null)}
 const selectPart=code=>{select(code);trace(null);trim(0);custom(false);invert(false)}
 const setRecord=(t,match=null)=>{pick(t.ref.key);selectPart(match||t.pieces.find(q=>q.part===1)?.code||t.pieces[1]?.code)}
 const pin=handle||qc?.ports.plug
 const focus=shapeFrom(highlight)||init
 const zone=o.layers.find(l=>l.shapes.includes(focus))||selectedZone()
 const aim=focus||zone?.shapes[0]
 const push=(l,s)=>{
  if(s.cut)return
  shine(s.id);chooseZone(l.id,s.id);target('hub')
  if(k==='origins'){
   const r=sourceOf(o,s)
   setSolo(r?.ref.key||'links')
   if(r)setRecord(r,s.forge?.code)
  }
 }
 const active=!!(k==='socket'&&qc&&pin)
 const piece=useMemo(()=>active?detached(rec,qc,pin,mirror,Math.min(o.w,o.h)*span*.01):null,[active,qc,pin,mirror,span,o.w,o.h])
 const seats=aim?.ports||{hub:[.5,.5],n:[.5,0],e:[1,.5],s:[.5,1],w:[0,.5]}
 const at=seats[site]||seats.hub||[.5,.5]
 const trial=useMemo(()=>{
  if(!active||!aim||aim.graph||aim.cut)return null
  try{return {...fitPlate(zone,aim,piece,at,turn,replace),zone:zone.id}}catch{return null}
 },[piece,zone,aim,at,turn,replace])
 useEffect(()=>{
  if(rec)memory.set(id,{key:rec.ref.key,code:q.code,shift,pin:handle,mirror,hand,line,other})
  if(memory.size>24)memory.delete(memory.keys().next().value)
 },[id,key,q,shift,handle,mirror,hand,line,other])
 if(!rec)return <div className="ixMissing">没有随工程保存的取形记录。请从画册结构件打开。</div>
 if(k==='finish')return <Lamp o={o} p={p}/>
 const origin=origins(o,rec)
 const choose=(r)=>{setRecord(r);if(k==='origins'){setSolo(r.ref.key);shine(origins(o,r)[0]?.id||'')}}
 const insert=()=>act(replace?'替换构件':'插接构件',async()=>{
  if(!trial||art()!==o)throw Error('目标有变化，请重新试装')
  if(zone.lock||zone.hidden)throw Error('请选可见且未锁的区')
  const edit={...o,layers:o.layers.map(l=>l===zone?{...l,shapes:trial.shapes,print:undefined}:l)}
  await api('flat/validate',{art:edit})
  if(art()!==o)throw Error('画板已变化，请重新试装')
  changeZone({shapes:trial.shapes},zone,true)
  chooseZone(zone.id,trial.id);mark({tool:'hinge',mode:'gray'})
  shine(trial.id);go(p,'origins')
  return qc.code+' '+(replace?'替换 ':'接到 ')+aim.name+' · 仅更新当前分区，需重新着色'
 })
 const park=()=>guarded('登记取形件',async()=>{
  if(!qc)return
  const u=detached(rec,qc,pin,mirror,530)
  u.cx=325;u.cy=325
  const title='IFX '+q.code+' · '+q.name+(shift||hand?' 手裁':' 试件')
  await register(title,u,rec);note('取形件已入结构件库 · '+title)
 })
 const work=()=>leave('',aim?.joint?'joint':'concept')
 const changing=k==='splitter'||k==='socket'
 return <>
  <section className="ixMain">
   <div className="ixTop"><b>{rec.ref.book}　·　{rec.name}</b><span>{pageName(rec)}</span></div>
   <div className="ixView">
    {k==='folios'?<Folio r={rec}/>:k==='isolate'?<Isolate r={rec}/>:k==='splitter'?(hand?<ManualSlice r={rec} line={line} trace={trace} swap={other} invert={v=>{invert(v);place(null)}} adjusted={qc}/>:<Slice r={rec} piece={q} pick={selectPart} adjusted={qc} shift={shift}/>):k==='socket'?
     <div className="ixPair ixPrep"><figure>
      {qc?<Plug q={qc} pin={pin} pick={place}/>:<span>请先回切口检查</span>}
      <figcaption>点图选轴 · 金色插入，蓝色朝向</figcaption></figure>
      <figure><RigView o={o} highlight={trial?.id} onPick={(l,s)=>{if(s.id!==trial?.id||replace)push(l,s)}} trial={trial} live chosen={aim?.id}/>
      <figcaption>{trial?'金色试装件 · 尚未写入':'请选接收件'}</figcaption></figure></div>:
      <RigView o={o} highlight={focus?.id} origin={solo} onPick={push}/>}
   </div>
   <div className="ixBooks" aria-label="本工程来源">
    {r.map((t,i)=><button key={t.ref.key} className={t===rec?'ixOn':''} title={t.ref.book+' '+t.ref.oid} onClick={()=>choose(t)}>
     <Pic u={t.pics.crop}/><span>{chip(t.name,sourceColors[i%sourceColors.length])}{t.name}</span><small>{t.ref.key}</small></button>)}
   </div>
  </section>
  <aside className="nodeTasks ixTools">
   <h4>{names[k]}　{rec.ref.key}</h4><p>{stepInfo[k]}</p>
   {(k==='folios'||k==='isolate')&&<a className="ixEntry" href={'/?ifx=scan&book='+rec.ref.n+'&seq='+rec.ref.seq+'&oid='+encodeURIComponent(rec.ref.oid)} target="_blank" rel="noopener">重拆这页 ↗</a>}
   {k==='folios'&&<>
    <b>{rec.ref.oid}</b><p>{rec.ref.bookFile}</p><span>{pageName(rec)}</span>
    <p>琥珀框为实际选框。另有 {rec.ref.altBoxes.length} 个邻框，未用于本件。</p><span>选框坐标　{rec.ref.box.join(' / ')}</span>
    <p>按原文件主键读取。印刷页码可能与包内图序不同。</p>
    <button className="ixApply" onClick={()=>go(p,'isolate')}>查看遮罩</button>
   </>}
   {k==='isolate'&&<>
    <b>本次采用 · {seriesNames[rec.mask]}</b><p>{rec.note}</p>
    <span>遮罩占选框的面积</span>
    {Object.entries(seriesNames).map(([m,name])=><label className="ixBar" key={m}>{name}<meter min="0" max="1" value={rec.ref.methods[m][0]}/>{Math.round(rec.ref.methods[m][0]*100)}%</label>)}
    <p>切换候选只作对照。可以在新窗口重新拆这一页，改用另一种遮罩。原画不参与着色。</p>
    <button className="ixApply" onClick={()=>go(p,'splitter')}>查看实际切口</button>
   </>}
   {changing&&<>
    <label>取件<select value={q.code} aria-label="取形分件" onChange={e=>selectPart(e.target.value)}>{rec.pieces.map(t=><option value={t.code} key={t.code}>{t.code} · {t.part<0?'整件':t.name}</option>)}</select></label>
    {k==='splitter'?<>
     <span>{rec.cuts.length} 刀 · {rec.pieces.length-1} 个可取件 · {qc?.lines.length||0} 条内线候选</span>
     <div className="ixInline"><button className={!hand?'ixOn':''} onClick={()=>selectPart(q.code)}>自动切口</button>
      <button className={hand?'ixOn':''} onClick={()=>{trim(0);custom(true);place(null)}}>手画一刀</button></div>
     {hand&&<p>在原件上拖出一条穿过边缘两次的短线。米白色是要取出的部分，金点为新切口。手裁片另存，保留原始分件。</p>}
     {!hand&&q.part>0&&<><p>{rec.cuts[q.part-1].kind} · 接缝宽 {Math.round(rec.cuts[q.part-1].width)} px。重切从原外轮廓单独取一片。</p>
      <label>移动切线　{shift?shift+'%':'自动位置'}<input aria-label="移动切线" type="range" min="-15" max="15" step=".5" value={shift} onChange={e=>{trim(+e.target.value);place(null)}}/></label>
      {shift!==0&&<button onClick={()=>selectPart(q.code)}>恢复自动位置</button>}</>}
     {!qc&&(!hand||line)&&<em>这条线没有形成单一切口。请从轮廓外起笔，只穿过目标部位。</em>}
     <p>{rec.note}</p>
     <button className="ixApply" disabled={!qc} onClick={()=>go(p,'socket')}>用这块试装</button>
    </>:<>
     {(shift!==0||hand)&&<span>手裁片 · 改换取件会恢复自动切口</span>}
     <select value={aim?.id||''} aria-label="选择接收件" onChange={e=>{
      const t=shapeFrom(e.target.value);if(t)push(o.layers.find(l=>l.shapes.includes(t)),t)
     }}>{o.layers.flatMap(l=>l.shapes.filter(t=>!t.cut&&!t.graph).map(s=><option key={l.id+s.id} value={s.id}>{s.name}</option>))}</select>
     <div className="ixInline"><button className={!replace?'ixOn':''} onClick={()=>swap(false)}>接新件</button><button className={replace?'ixOn':''} onClick={()=>swap(true)}>替换所选</button></div>
     {!replace&&<label>装到哪里<select aria-label="接收件位置" value={site} onChange={e=>target(e.target.value)}>
      {Object.keys(seats).map(k=><option value={k} key={k}>{nick(k)}</option>)}</select></label>}
     <label>旋向　{turn}°<input aria-label="插接角度" type="range" min="-180" max="180" value={turn} onChange={e=>rotate(+e.target.value)}/></label>
     <label>尺寸　{span}%<input aria-label="插接比例" type="range" min="2" max="65" value={span} onChange={e=>resize(+e.target.value)}/></label>
     <div className="ixInline"><button className={mirror?'ixOn':''} onClick={()=>flip(!mirror)}>镜像</button>
      <button onClick={()=>place(null)}>重置插入轴</button></div>
     <p>{replace?'保留接收件原轴和子件位置。替换后请复查咬合。':'试装件的金点会落在选定位置。'}　写入将清除这一区的旧底片。</p>
     <button className="ixApply" disabled={!trial||zone?.lock||zone?.hidden} onClick={insert}>{replace?'应用替换':'确认插接'}</button>
    </>}
    <button disabled={!qc} onClick={park}>另存为独立结构件</button>
   </>}
   {k==='origins'&&<>
    <b>{focus?.name||'点选形体'}</b>
    <p>{focus?.source?(focus.forge?.code||focus.source.asset)+'　·　'+focus.source.source:'工坊规则补件 · '+(focus?.forge?.group||'连接结构')}</p>
    <span>{origin.length} 处引用 {rec.ref.key} · {o.layers.flatMap(l=>l.shapes).filter(a=>!a.source).length} 个补件</span>
    <div className="ixInline"><button className={!solo?'ixOn':''} onClick={()=>{setSolo('');shine('')}}>全部</button><button className={solo==='links'?'ixOn':''} onClick={()=>{setSolo('links');shine('')}}>只看补件</button></div>
    <button onClick={()=>go(p,'joint')} disabled={!by(p,'joint')||!focus?.joint}>试转已选关节</button>
    <button onClick={()=>go(p,'folios')}>查当前选框原页</button>
    <button className="ixApply" onClick={work}>在工作台调整</button>
   </>}
  </aside>
 </>
}


function ManualSlice({r,line,trace,swap,invert,adjusted}){
 const [w,h]=r.ref.cropWH,m=Math.max(w,h),base=r.pieces[0]
 const [below,set]=useState(true)
 const project=(q,path)=>pair(path,(n,j)=>n*q.box[j+2]+q.box[j])
 const point=e=>{
  let a=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM().inverse())
  return [fmt(a.x),fmt(a.y)]
 }
 const draw=e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)&&line)trace([line[0],point(e)])}
 return <div className="ixStack">
  <svg aria-label="手裁画板" viewBox={[-m*.08,-m*.08,w+m*.16,h+m*.16].join(' ')} style={{cursor:'crosshair',touchAction:'none'}}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);trace([point(e),point(e)])}}
    onPointerMove={draw} onPointerUp={draw}>
   {below&&<image opacity=".68" href={r.pics.crop} width={w} height={h} preserveAspectRatio="none"/>}
   <path d={dpath(project(base,base.pts[0]),true)} stroke="#bdddda" fill="#b7c8c6" fillOpacity={below?.24:.65} strokeWidth={.004*m}/>
   {base.lines.map((q,i)=><path d={dpath(project(base,q))} fill="none" stroke="#13272c" strokeWidth={.002*m} key={i}/>)}
   {adjusted&&<>
    <path d={dpath(project(adjusted,adjusted.pts[0]),true)} stroke={yellow} fill="#e9e1c5" fillOpacity=".92" strokeWidth={.005*m}/>
    {adjusted.lines.map((q,i)=><path key={i} d={dpath(project(adjusted,q))} stroke="#203139" fill="none" strokeWidth={m*.0028}/>)}
   </>}
   {line&&<path d={dpath(line.flat())} strokeWidth={.006*m} stroke={adjusted?yellow:'#fd7866'} strokeDasharray={m*.013+' '+m*.008}/>}
   {adjusted?.cutByHand.hits.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={m*.011} fill={yellow} stroke={inkColor} strokeWidth={m*.004}/>)}
  </svg>
  <div className="ixInline"><button onClick={()=>set(!below)}>{below?'收起底图':'叠原图'}</button>
   <button onClick={()=>invert(!swap)} disabled={!adjusted}>{swap?'改取小块':'改取另一侧'}</button>
   <button onClick={()=>trace(null)}>重画</button></div>
 </div>
}


function selectBadge(p,l,s,k){
 chooseZone(l.id,s.id)
 if(s.source){
  const m=memory.get(p.studio.id)||{}
  memory.set(p.studio.id,{...m,key:s.source.asset,code:s.forge?.code,hand:false,shift:0,pin:null,line:null})
 }
 if(k)go(p,k)
}
export function ComponentTray({p,list=false,full=false}){
 const o=art(),state=useInk(),[key,word]=useState(''),[region,group]=useState('')
 const groups=new Map(),parts=[]
 const q=key.trim().toLowerCase()
 for(let l of o.layers)for(let s of l.shapes){
  let name=s.forge?.group||l.name
  if(!groups.has(name))groups.set(name,[])
  groups.get(name).push({l,s})
  if((!region||name===region)&&(!q||[name,s.name,s.forge?.code,s.source?.origin].join(' ').toLowerCase().includes(q)))parts.push({l,s,name})
 }
 const all=Array.from(groups),piece=selectedBlock()
 if(!full)return <div className="studyRows nodrag nopan nowheel">{all.map(([name,slots],i)=>
   <div key={name} className={slots.find(t=>piece===t.s)?'on':''}>
    <button title={'定位 · '+name} onClick={()=>selectBadge(p,slots[0].l,slots[0].s,'')}><i>{x2(i+1)}</i><b>{name}</b><em>×{slots.length}</em></button>
   </div>)}</div>
 return <div className="ixTray nodrag nopan nowheel">
  <div className="ixInline">
   <input aria-label="检索形体" placeholder="名称、来源或编号" value={key} onChange={e=>word(e.target.value)}/>
   <select value={region} aria-label="选择构造部位" onChange={e=>group(e.target.value)}>
    <option value="">全部 {all.length} 组</option>
    {all.map(([n,slots])=><option value={n} key={n}>{n} · {slots.length}</option>)}</select>
   <span>{parts.length} 件</span>
   <button disabled={!piece} onClick={()=>go(p,'origins')}>在整身定位</button>
   <button disabled={!piece?.joint} onClick={()=>go(p,'joint')}>试转</button>
   <button disabled={!piece||piece.cut} onClick={()=>go(p,'socket')}>作为接收件</button>
  </div>
  <div className={list?'ixIndex':'ixGrid'}>
   {parts.map(({l,s,name})=>{
    const mx=Math.max(s.w,s.h),xy=q=>pair(q,(v,k)=>v*[s.w,s.h][k])
    return <button key={l.id+s.id} data-plate={s.id} aria-pressed={s===piece} onClick={()=>selectBadge(p,l,s,'')} onDoubleClick={()=>selectBadge(p,l,s,'origins')}
      title={s.name+' · '+name+'　双击查看来源'}>
     <svg viewBox={[-mx*.07,-mx*.07,s.w+.14*mx,s.h+.14*mx].join(' ')}>
      {s.pts.map((v,i)=><path key={i} d={dpath(xy(v),true)} fill={s.cut?'none':s.source?'#c7d8ce':'#83979e'} stroke="#496975" strokeWidth={.007*mx}/>)}
      {(s.lines||[]).slice(0,16).map((v,i)=><path key={i} d={dpath(xy(v))} stroke="#2b454b" fill="none" strokeWidth={.007*mx}/>)}
      {s.joint&&<circle cx={s.joint.pin[0]*s.w} cy={s.joint.pin[1]*s.h} r={mx*.033} fill="#ffc46d" stroke="#302319" strokeWidth={mx*.009}/>}
     </svg><b>{s.name}</b><small>{name}</small><span>{s.forge?.code||'规则补件'}</span>
    </button>
   })}
  </div>
 </div>
}
