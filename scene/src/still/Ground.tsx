import React,{useEffect,useMemo,useRef,useState} from 'react'
import {X,ArrowRight,Undo2,Redo2,Layers,Grid3x3,RotateCcw,Box,Check} from 'lucide-react'
import {surface,releaseObject,makeMaterials} from '../geometry'
import {terrain} from '../surfaces'
import {heightAt} from '../quay'
import {readPose,locked,createMap,round} from '../document'
import {doc,stage as actual,ui,plan,set,useSession,close,dialog,update,configure,guarded,switchMap,note,useShelf} from '../control'
import {dims,unpack,stamp,makeDeck,pattern,isDeck,finishes} from './deck'
import {viewport} from './view'
import {clip} from './assembly'
import {groundTypes,crossing,bridge,overlaps,river,quayCopy} from './landscape'
export function openDeck(fresh=false,custom=false,terrainTools=false){
 if(ui().busy||!ui().ready)return
 actual?.abort()
 dialog(fresh?'newDeck':'layDeck',{customFloor:custom,terrainTools})
}
function Preview({d}){
 const el=useRef(null),view=useRef(null),[mode,color]=useState(true),[err,error]=useState(''),[count,reset]=useState(0)
 useEffect(()=>{
  try{view.current=viewport(el.current,{item:false})}
  catch(e){error('该设备不能打开三维预览。可继续在左侧铺设。')}
  return ()=>view.current?.close()
 },[])
 useEffect(()=>{
  const a=view.current;if(!a||!d)return
  const palette=makeMaterials(mode?d.bench.style:'clay')
  let mesh
  try{
   mesh=surface(terrain(d),palette,d.deckImages,()=>a.draw());a.model.add(mesh);a.model.updateMatrixWorld(true)
   a.focus([.56,.91,1]);a.draw()
  }catch(e){error(e.message)}
  return ()=>{
   if(mesh)releaseObject(mesh,true);for(const m of new Set(Object.values(palette)))m.dispose()
  }
 },[mode,d,count])
 return <div className="gdShow"><div className="gdMini" ref={el}/>{err&&<span className="gdErr">{err}</span>}
 <div className="gdFilm"><div className="sdSegments"><button onClick={()=>color(false)} aria-pressed={!mode}>灰模</button><button onClick={()=>color(true)} aria-pressed={mode}>材质</button></div><button title="重置预览" onClick={()=>reset(i=>i+1)}><RotateCcw size={14}/></button></div>
 </div>
}
function DeckMap({d,cells,draw,brush,turn,free,widthB,radius}){
 const stroke=useRef([]),[marks,trace]=useState([])
 function track(pt){
  if(!origin.current||!free)return
  const last=stroke.current.at(-1)||pt,dx=pt[0]-last[0],dy=pt[1]-last[1],n=Math.max(1,Math.abs(dx),Math.abs(dy))
  for(let j=1;j<=n;j++){
   const prev=stroke.current.at(-1),x=Math.round(last[0]+dx*j/n),y=Math.round(last[1]+dy*j/n)
   if(prev&&prev[0]===x&&prev[1]===y)continue
   if(prev&&prev[0]!==x&&prev[1]!==y)stroke.current.push([x,prev[1]])
   stroke.current.push([x,y])
  }
  trace(stroke.current.slice())
 }
 const [hover,mark]=useState(null),ref=useRef(null),origin=useRef(null)
 const [w,h]=dims(d),g=d.grid.size
 const [zoom,scale]=useState(1)
 const hit=e=>{
  const svg=ref.current
  const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
  return [clip(Math.floor(v.x),0,w-1),clip(Math.floor(v.y),0,h-1)]
 }
 const line=(a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),1+Math.abs(b[0]-a[0]),1+Math.abs(b[1]-a[1])]
 const hoverBox=hover?(brush==='span'?crossing(...(origin.current||hover),...hover,widthB,turn,w,h):free?[hover[0]-Math.floor(radius/2),hover[1]-Math.floor(radius/2),radius,radius]:line(origin.current||hover,hover)):null
 const regions=useMemo(()=>d.rooms.filter(isDeck).map(a=>[a.x/g,a.y/g,a.width/g,a.height/g,a.deck.type,a.deck.dir,a.rise,a.fill,a.deck]),[d])
 const icon=(type,k,tag)=> type==='water'?<path d="M.1 .32h.31M.58 .68h.26" stroke="#83ccdb" strokeWidth=".044"/>:type==='span'?<path d="M.25 0v1M.5 0v1M.75 0v1M0 .08h1M0 .92h1" stroke="#563517" strokeWidth=".048"/>:type==='guide'?<path d="M.04 .5H.96" stroke="#baffdd" strokeWidth=".1"/>:type==='grate'?<path d="M.2 .12v.76M.4 .12v.76M.6 .12v.76M.8 .12v.76" stroke="#8da7ac" strokeWidth=".073"/>:type==='safety'?<path d="M-.1 .85L.23 .15M.24 .85L.57 .15M.59 .85L.92 .15" stroke="#3d3531" strokeWidth=".135"/>:type==='plate'?<rect x=".12" y=".12" rx=".045" width=".76" height=".76" stroke="#8ca1a5" strokeWidth=".029" fill="none"/>:type==='wood'?<path d="M0 .33H1M0 .67H1" stroke="#534838" strokeWidth=".04"/>:null
 return <><div className="gdMapBar"><b>俯视铺设　{w} × {h} 格</b><span>{hoverBox?'第 '+(hover[0]+1)+' 列 · '+(hover[1]+1)+' 行　'+hoverBox[2]+' × '+hoverBox[3]:brush==='span'?'点击水面，或拖出桥长':free?'按住拖动画地形':'点一格，或拖出矩形'}</span><span className="sdGrow"/><button title="缩小铺设图" onClick={()=>scale(Math.max(1,zoom/1.65))}>−</button><button title="重置缩放" onClick={()=>scale(1)}>{Math.round(zoom*100)}%</button><button title="放大铺设图" onClick={()=>scale(Math.min(18,zoom*1.65))}>＋</button></div>
 <div className="gdSheet"><svg ref={ref} style={{width:zoom*100+'%',height:zoom*100+'%'}} aria-label="拖出铺设范围" viewBox={[-.05,-.05,w+.1,h+.1].join(' ')}
   onPointerDown={e=>{if(e.button===0){origin.current=hit(e);stroke.current=[];track(origin.current);e.currentTarget.setPointerCapture(e.pointerId);mark(origin.current)}}}
   onPointerMove={e=>{const p=hit(e);track(p);mark(p)}}
   onPointerLeave={()=>{if(!origin.current)mark(null)}}
   onPointerCancel={()=>{origin.current=null;mark(null);trace([])}}
   onPointerUp={e=>{if(!origin.current)return
    const a=origin.current,t=hit(e);track(t);origin.current=null;mark(null);trace([]);if(widthB)draw(...a,...t,stroke.current);else draw(...a,...t)
   }}>
  <defs>
   <pattern id="gdGrid" patternUnits="userSpaceOnUse" width="1" height="1"><path d="M0 1V0H1" fill="none" stroke="#08191f" strokeWidth=".054"/></pattern>
   {Object.keys(finishes).flatMap(k=>[0,1].map(n=><pattern key={k+n} id={'gd'+k+n} width="1" height="1" patternUnits="userSpaceOnUse" patternTransform={n?'rotate(90)':''}><rect width="1" height="1" fill={finishes[k][1]}/>{icon(k,n)}</pattern>))}
   {regions.map((q,i)=>{
     const deck=q[8],url=d.deckImages?.[deck.image]
     if(deck.type!=='custom'||!/^data:image\/(webp|png|jpeg);base64,/.test(url||''))return null
     const a=deck.size||w,b=deck.size||h
     return <pattern key={i} id={'gdImg'+i} patternUnits="userSpaceOnUse" width={a} height={b}>
      <image href={url} width={deck.dir?b:a} height={deck.dir?a:b} transform={deck.dir?'translate('+a+' 0) rotate(90)':undefined} preserveAspectRatio="none"/></pattern>
   })}
  </defs>
  <rect width={w} height={h} fill={d.bench.stage==='void'?'#11232b':'#334950'}/>
  {regions.map(([x,y,a,b,k,t,rise,fill,deck],i)=><g key={i}><rect x={x} y={y} width={a} height={b} fill={k==='span'&&deck.stone?'#999c9b':k==='custom'?(deck.image?'url(#gdImg'+i+')':fill):'url(#gd'+k+(t?1:0)+')'}/>{(rise>=.2||rise<0)&&a>=2&&b>=1&&<text x={x+.18} y={y+.525} fontSize=".359" fontWeight="bold" fill="#f9ddae" stroke="#1b3039" strokeWidth=".086" paintOrder="stroke">{(rise>0?'+':'')+rise}</text>}</g>)}
  <rect width={w} height={h} fill="url(#gdGrid)" stroke="#749194" strokeWidth=".062"/>
  {d.rooms.filter(r=>!isDeck(r)).map(r=><rect key={r.id} x={r.x/g} y={r.y/g} width={r.width/g} height={r.height/g} stroke="#fed185" fill="#eec67e27" strokeDasharray=".16 .09" strokeWidth=".034"/>)}
  {d.walls.map(l=><polyline key={l.id} points={l.points.map(n=>n/g).join(' ')} stroke="#e7dcbf" strokeWidth=".084" fill="none"/>)}
  {d.tiles.filter(t=>t.m3&&!t.m3.hidden).slice(0,500).map(t=><circle key={t.id} cx={(t.x+t.width/2)/g} cy={(t.y+t.height/2)/g} r={.18} stroke="#304449" strokeWidth=".056" fill="#fed185"/>)}
  {free&&marks.length>0&&<path fill="#8bffe067" d={marks.map(([x,y])=>'M'+(x-Math.floor(radius/2))+' '+(y-Math.floor(radius/2))+'h'+radius+'v'+radius+'h-'+radius+'Z').join(' ')}/>}
  {hoverBox&&<rect x={hoverBox[0]} y={hoverBox[1]} width={hoverBox[2]} height={hoverBox[3]} fill={brush==='erase'?'#ff756163':'#8bffe054'} stroke={brush==='erase'?'#ff996e':'#affee7'} strokeWidth=".087"/>}
 </svg></div></>
}
const labels={hall:'舱内通道',step:'高台踏步',dock:'装卸栈台'}
function stick(old,d){
 const g=old.grid.size
 let n=0
 const tiles=d.tiles.map(t=>{
  if(!t.m3||locked(old,t)||t.m3.group||t.m3.joint||t.m3.hidden)return t
  const p=readPose(old,t),x=p.x*g+old.width/2,y=p.z*g+old.height/2
  const delta=heightAt(d,x,y)-heightAt(old,x,y)
  if(!delta)return t
  const box=actual?.box(t.id)
  if(Math.abs((box&&!box.isEmpty()?box.min.y:p.y)-heightAt(old,x,y))>.03)return t
  n++
  return {...t,m3:{...t.m3,y:round(p.y+delta)}}
 })
 return [{...d,tiles},n]
}


export function Ground({fresh}){
 const start=useRef(doc()).current,version=useRef(ui().docKey).current
 const footprint=doc=>JSON.stringify([doc.width,doc.height,doc.grid.size,doc.layers.terrain.locked,doc.bench.stage,doc.pier3d?.active,doc.rooms.filter(isDeck)])
 const initialTerrain=!!ui().terrainTools||(!fresh&&!ui().customFloor&&(start.pier3d?.active||start.rooms.some(r=>groundTypes[r.deck?.type])))
 const [land,landMode]=useState(initialTerrain),[tool,choose]=useState('water'),[shape,shapeTo]=useState('矩形'),[radius,radiusTo]=useState(1)
 const [level,setLevel]=useState(0),[water,setWater]=useState(-.55),[widthB,setWidthB]=useState(2),[rail,guard]=useState(true),[stone,masonry]=useState(false),[lift,liftTo]=useState(0)
 const [spans,bridges]=useState(()=>fresh?[]:start.rooms.filter(r=>r.deck?.type==='span'))
 const terrainFresh=fresh&&initialTerrain
 const [newTitle,title]=useState(terrainFresh?'河谷 · 新场景':'母舰 · 新场景'),[w,width]=useState(18),[h,depth]=useState(12)
 const [template,select]=useState(fresh&&!terrainFresh?'hall':''),[brush,mat]=useState(!fresh&&(ui().customFloor||start.rooms.some(r=>r.deck?.type==='custom'))?'custom':'plate'),[height,rise]=useState(.08),[turn,dir]=useState(0)
 const raw=useMemo(()=>fresh?createMap(newTitle||'新场景',w,h,'slab',80):start,[w,h,fresh])
 const [active,stageType]=useState(terrainFresh?'void':fresh?'slab':start.pier3d?.active?'quay':start.bench.stage)
 const [cells,load]=useState(()=>terrainFresh?stamp(raw,new Map(),0,0,w-1,h-1,'meadow',0):fresh?pattern(raw,'hall'):unpack(raw))
 const initial=raw.rooms.find(r=>r.deck?.type==='custom'&&r.deck.image)||raw.rooms.find(r=>r.deck?.type==='custom')
 const [tint,paint]=useState(initial?.fill||'#ac8661'),[images,pictures]=useState(raw.deckImages||{})
 const [pic,photo]=useState(initial?.deck.image||''),[repeat,scale]=useState(initial?.deck.size??2),[reading,read]=useState(false)
 const file=useRef(null)
 async function upload(e){
  const f=e.target.files?.[0];e.target.value='';if(!f)return
  read(true);warning('')
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>24*1024*1024)throw Error('请选择 24 MB 以内的 PNG、JPG 或 WebP。')
   const im=await createImageBitmap(f),s=Math.min(1,2048/Math.max(im.width,im.height))
   const can=document.createElement('canvas');can.width=Math.max(1,Math.round(im.width*s));can.height=Math.max(1,Math.round(im.height*s))
   const ctx=can.getContext('2d');ctx.fillStyle=tint;ctx.fillRect(0,0,can.width,can.height);ctx.drawImage(im,0,0,can.width,can.height);im.close()
   const id=crypto.randomUUID(),data=can.toDataURL('image/webp',.91)
   pictures(prev=>({...prev,[id]:data}));photo(id);mat('custom')
  }catch(e){warning('导入失败 · '+e.message)}finally{read(false)}
 }
 const prev=useRef([]),next=useRef([])
 const [stay,stickTo]=useState(true),[err,warning]=useState(''),[unlock,allow]=useState(false)
 const before=raw.layers.terrain
 const [cols,rows]=dims(raw)
 const larger=cols*rows>2000
 const block=before.locked&&!unlock
 const made=useMemo(()=>{try{return {d:makeDeck({...raw,deckImages:images},cells,active,unlock,spans)}}catch(e){return {error:e.message}}},[raw,cells,active,unlock,images,spans])
 const d=made.d
 function replace(c,k='',s=spans){
  prev.current.push({cells,template,active,spans});if(prev.current.length>30)prev.current.shift();next.current=[]
  load(c);bridges(s);select(k);warning('')
 }
 function resize(x,y){
  if(!fresh)return
  const a=clip(Math.round(x),5,96),b=clip(Math.round(y),5,96)
  if(a===w&&b===h)return
  const freshDoc=createMap(newTitle,a,b,'slab',80)
  let m=new Map()
  if(template)m=pattern(freshDoc,template)
  else for(const [key,v] of cells){const u=key%w,z=Math.floor(key/w);if(u<a&&z<b)m.set(u+z*a,v)}
  bridges(spans.filter(r=>r.x+r.width<=a*raw.grid.size&&r.y+r.height<=b*raw.grid.size));prev.current=[];next.current=[];width(a);depth(b);load(m)
 }
 function move(redo){
  const a=redo?next.current:prev.current,b=redo?prev.current:next.current
  if(!a.length)return
  const o=a.pop();b.push({cells,template,active,spans});bridges(o.spans);load(o.cells);select(o.template);stageType(o.active)
 }
 function setup(k){
  if(block)return
  if(k==='quay'){const [m,s]=quayCopy(raw);for(const [i,v]of cells)m.set(i,v);replace(m,'',s);stageType('void');return}
  if(k==='river'){const [m,s]=river(cols,rows,raw.grid.size);replace(m,'',s)}
  else replace(k==='clear'?new Map():stamp(raw,new Map(),0,0,cols-1,rows-1,k,k==='water'?water:level),'',[])
  stageType('void')
 }
 function terrainDraw(x,y,X,Y,trail){
  if(block){warning('请先解锁场地图层。');return}
  if(active==='quay'||active==='port'){warning('先转换样例或选择起始地形，再编辑地块。');return}
  const g=raw.grid.size
  const key=(a,b)=>a+b*cols
  let m=new Map(cells)
  if(active==='slab'){
   for(let i=0;i<cols*rows;i++)if(!m.has(i))m.set(i,['rock',0,0])
  }
  if(tool==='demolish'){
   const s=spans.filter(r=>!overlaps(r,{x:Math.min(x,X)*g,y:Math.min(y,Y)*g,width:(Math.abs(X-x)+1)*g,height:(Math.abs(Y-y)+1)*g}))
   if(s.length===spans.length){warning('此处没有桥。');return}
   replace(cells,'',s);return
  }
  if(tool==='span'){
   let dirAxis=turn;const wet=(a,b)=>m.get(key(a,b))?.[0]==='water'
   if(x===X&&y===Y&&wet(x,y)){
    let l=x,r=x,t=y,b=y
    while(l>0&&wet(l-1,y))l--;while(r<cols-1&&wet(r+1,y))r++
    while(t>0&&wet(x,t-1))t--;while(b<rows-1&&wet(x,b+1))b++
    const across=l>0&&r<cols-1&&m.has(key(l-1,y))&&m.has(key(r+1,y))
    const down=t>0&&b<rows-1&&m.has(key(x,t-1))&&m.has(key(x,b+1))
    if(!across&&!down){warning('没有找到两岸。可沿需要的桥长直接拖动架设栈桥。');return}
    if(down&&(turn||!across)){y=t;Y=b;dirAxis=1}
    else{x=l;X=r;dirAxis=0}
   }
   let [u,v,a,b,dir]=crossing(x,y,X,Y,widthB,dirAxis,cols,rows)
   let top=0
   for(let i=u-(dir?0:1);i<u+a+(dir?0:1);i++)for(let j=v-(dir?1:0);j<v+b+(dir?1:0);j++){
    if(i<0||j<0||i>=cols||j>=rows)continue
    const cell=m.get(key(i,j))
    if(cell)top=Math.max(top,cell[1]+(cell[0]==='water'?.14:0))
   }
   const bridgeObj=bridge([u,v,a,b,dir],g,Math.round((top+lift)*100)/100,rail,stone)
   const others=spans.filter(r=>!overlaps(r,bridgeObj))
   if(others.length!==spans.length&&!confirm('新桥与原桥重叠，替换相交的桥？桥下地形保留。'))return
   replace(m,'',[...others,bridgeObj]);stageType('void');return
  }
  const visited=new Set()
  const paintCell=(i,j)=>{
   if(i<0||j<0||i>=cols||j>=rows)return
   const index=key(i,j);if(visited.has(index))return
   visited.add(index)
   if(tool==='erase')m.delete(index)
   else if(tool==='up'||tool==='down'){
    const o=m.get(index)||['meadow',0,0]
    if(!groundTypes[o[0]]){const z=clip(Math.round((o[1]+(tool==='up'?.25:-.25))*100)/100,0,4);m.set(index,[o[0],z,...o.slice(2)]);return}
    m.set(index,[o[0],clip(Math.round((o[1]+(tool==='up'?.25:-.25))*100)/100,o[0]==='water'?-3:-2,o[0]==='water'?0:4),0])
   }else m.set(index,[tool,tool==='water'?water:level,0])
  }
  if(shape==='画笔'&&trail){
   for(const [i,j]of trail)for(let a=0;a<radius;a++)for(let b=0;b<radius;b++)paintCell(i+a-Math.floor(radius/2),j+b-Math.floor(radius/2))
  }else if(shape==='填充'){
   const match=String(m.get(key(x,y))),todo=[[x,y]]
   while(todo.length){
    const [i,j]=todo.pop(),k=key(i,j)
    if(i<0||j<0||i>=cols||j>=rows||visited.has(k)||String(m.get(k))!==match)continue
    paintCell(i,j);todo.push([i+1,j],[i-1,j],[i,j+1],[i,j-1])
   }
  }else for(let i=Math.min(x,X);i<=Math.max(x,X);i++)for(let j=Math.min(y,Y);j<=Math.max(y,Y);j++)paintCell(i,j)
  replace(m);stageType('void')
 }
 function draw(...args){
  if(block){warning('场地图层已锁定。请先解锁。');return}
  replace(stamp(raw,cells,...args,brush,height,turn,brush==='custom'?[tint,pic,repeat]:[]))
 }
 useEffect(()=>{
  const keys=e=>{if(e.target.tagName==='INPUT')return
   if(e.ctrlKey&&['z','y'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();move(e.key==='y'||e.shiftKey)}
  }
  window.addEventListener('keydown',keys,true)
  return ()=>window.removeEventListener('keydown',keys,true)
 })
 const proceed=(p2=false)=>guarded('生成场景底座',async()=>{
  try{
   if(!d||block)return
   const live=doc()
   if(ui().docKey!==version||!fresh&&footprint(live)!==footprint(start))throw Error('原场景已经更新，请退出重开「铺底座」。')
   if(fresh){
    await switchMap({...d,name:newTitle.trim()||'新场景',bench:{...d.bench,mode:'paint',tab:p2?'plan':'3d'}})
    set({collapseL:false,planShelf:'model'})
    useShelf({tab:'product',query:'',cat:''})
   }else{
    const edited=makeDeck({...live,deckImages:images},cells,active,unlock,spans)
    const [saved,count]=stay?stick(live,edited):[edited,0]
    update(()=>saved)
    if(!p2&&(land||saved.rooms.some(r=>r.deck?.type==='custom')))configure({mode:'paint'},true)
    close()
   }
   plan(p2)
   note((fresh?'新场景已准备。':'底座已更新，可撤销。')+(p2?'在地形层继续铺图。':'左侧成品架可取件。'))
  }catch(e){warning(e.message)}
 })
 return <div className="sd gdBg" role="dialog" aria-label="铺底座">
 <section className="gdDesk">
 <header><Layers size={20}/><b>{fresh?'新建场景':'场景搭建'}　/　{land?'地块编辑':'铺底座'}</b><span className="sdGrow"/>{!fresh&&<span>{d?.name}</span>}
 <button className="sdIcon" title="撤销上一笔" disabled={!prev.current.length} onClick={()=>move(false)}><Undo2/></button>
 <button className="sdIcon" title="重做上一笔" disabled={!next.current.length} onClick={()=>move(true)}><Redo2/></button>
 <button className="sdIcon" title="取消铺设" onClick={close}><X/></button></header>
 <aside className="gdTools sdScroll">
 <div className="landTabs"><button aria-pressed={land} onClick={()=>landMode(true)}>地形与桥</button><button aria-pressed={!land} onClick={()=>landMode(false)}>地板铺块</button></div>
 <div className="sdStep"><em>01</em><h3>{land?'地图范围':'底座范围'}</h3></div>
 {fresh&&<><input aria-label="新场景名称" className="gdName" value={newTitle} maxLength={48} onChange={e=>title(e.target.value)}/>
 <div className="sdField"><span>宽 × 深</span>{[w,h].map((n,i)=><React.Fragment key={i}>{!!i&&'×'}<input type="number" key={n} min="5" max="96" defaultValue={n} aria-label={i?'场景深度':'场景宽度'} onBlur={e=>{const v=+e.target.value||n;e.target.value=String(clip(v,5,96));resize(i?w:v,i?v:h)}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></React.Fragment>)}格</div></>}
 {land?<div className="landPanel">
 <h4>起始地形 · 替换当前地块与桥</h4>
 <div className="landSetup">{[['meadow','整片陆地'],['water','整片水域'],['river','河谷与桥'],['clear','空白']].map(([k,n])=><button disabled={block} key={k} onClick={()=>setup(k)}>{n}</button>)}</div>
 {active==='quay'&&<><button className="gdAll" onClick={()=>setup('quay')}>转为可编辑的岸线和栈桥</button><p className="sdDim">按格重建水陆和桥。独立物件保留，样例自带的箱子和桩不转换。</p></>}
 {active==='port'&&<p className="sdDim">请选择起始地形替换固定甲板。独立物件保留。</p>}
 <div className="sdStep"><em>02</em><h3>画地块</h3></div>
 <div className="landBrush">{Object.entries(groundTypes).filter(([k])=>k!=='span').map(([k,v])=><button key={k} aria-pressed={tool===k} onClick={()=>choose(k)}><i style={{background:v[1]}}/>{v[0]}</button>)}
 {['抬高','降低','擦除'].map((n,i)=>{const k=['up','down','erase'][i];return <button key={k} aria-pressed={tool===k} onClick={()=>choose(k)}>{n}</button>})}</div>
 <div className="gdPatterns">{['矩形','画笔','填充'].map(k=><button key={k} aria-pressed={shape===k} onClick={()=>{shapeTo(k);if(['span','demolish'].includes(tool))choose('water')}}>{k}</button>)}</div>
 {shape==='画笔'&&<label className="sdField">笔宽 · {radius} 格<input type="range" aria-label="地形笔宽" min="1" max="7" step="2" value={radius} onChange={e=>radiusTo(+e.target.value)}/></label>}
 {tool==='water'?<><div className="sdField">水面高度 <output>{water} 格</output></div><input aria-label="水面高度" type="range" min="-3" max="0" step=".05" value={water} onChange={e=>setWater(+e.target.value)}/></>:['up','down','erase'].includes(tool)?<p className="sdDim">{tool==='erase'?'擦除下层地形，桥单独拆除。':'每笔改变自然地块高度 0.25 格。'}</p>:!['span','demolish'].includes(tool)&&<><div className="sdField">地面高度 <output>{level} 格</output></div><input aria-label="地面高度" type="range" min="-2" max="4" step=".05" value={level} onChange={e=>setLevel(+e.target.value)}/></>}
 <div className="sdStep"><em>03</em><h3>桥梁 · {spans.length} 座</h3></div>
 <div className="gdPatterns"><button aria-pressed={tool==='span'} onClick={()=>choose('span')}>架桥</button><button aria-pressed={tool==='demolish'} onClick={()=>choose('demolish')}>拆桥</button></div>
 {tool==='span'&&<><div className="sdField">桥宽 · {widthB} 格<select aria-label="桥宽" value={widthB} onChange={e=>setWidthB(+e.target.value)}>{[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></div>
 <div className="sdPair"><button aria-pressed={!stone} onClick={()=>masonry(false)}>木桥</button><button aria-pressed={stone} onClick={()=>masonry(true)}>石桥</button><button aria-pressed={!turn} onClick={()=>dir(0)}>横跨</button><button aria-pressed={!!turn} onClick={()=>dir(1)}>纵跨</button></div>
 <label className="sdField"><input type="checkbox" checked={rail} onChange={e=>guard(e.target.checked)}/>两侧护栏</label>
 <div className="sdField">高出岸面 <output>{lift} 格</output></div><input aria-label="高出岸面" type="range" min="0" max="3" step=".05" value={lift} onChange={e=>liftTo(+e.target.value)}/></>}
 </div>:<>
 <label className="sdField">下层底板<select aria-label="下层底板" value={active} onChange={e=>stageType(e.target.value)}><option value="slab" disabled={[...cells.values()].some(v=>v[1]<0)}>平整地台</option><option value="void">留空，只铺所选区域</option>{(raw.bench.stage==='port'||cols===16&&rows===11)&&<option value="port" disabled={[...cells.values()].some(v=>v[1]<0)}>07 号甲板</option>}{raw.pier3d&&<option value="quay">第七栈</option>}</select></label>
 <h4>快速布局</h4><div className="gdPatterns">{Object.entries(labels).map(([k,v])=><button key={k} aria-pressed={template===k} disabled={block} onClick={()=>replace(pattern(raw,k),k)}>{v}</button>)}</div>
 <button className="gdBlank" disabled={block} onClick={()=>{replace(new Map());stageType('void')}}>从空白开始 · 去掉下层底板</button>
 <p className="sdDim">布局会替换当前铺块。墙和已有房间保留。{fresh?'改尺寸会裁去越界铺块。':''}</p>
 <div className="sdStep"><em>02</em><h3>选择铺块</h3></div>
 <div className="gdBrushes">{Object.entries(finishes).filter(([k])=>!groundTypes[k]).map(([k,v])=><button key={k} aria-pressed={brush===k} onClick={()=>mat(k)}><i className={'gdSwatch '+k} style={k==='custom'?{backgroundColor:tint,backgroundImage:pic?'url('+images[pic]+')':undefined,backgroundSize:'cover'}:{backgroundColor:v[1]}}/>{v[0]}</button>)}</div>
 {brush==='custom'&&<div className="gdCustom">
 <div className="sdField"><label>纯色 <input type="color" aria-label="自定义地板颜色" value={tint} onChange={e=>{paint(e.target.value);photo('')}}/></label>
 <button onClick={()=>file.current.click()} disabled={reading}>{reading?'读取中…':'导入贴图'}</button>
 <input hidden ref={file} type="file" accept="image/png,image/jpeg,image/webp" onChange={upload}/></div>
 <div className="gdSamples">{['#c7b792','#7a9161','#a35243','#647689','#343539','#f2f0e9'].map(c=><button key={c} style={{background:c}} title={c} onClick={()=>{photo('');paint(c)}}/>)}
 {Object.entries(images).map(([id,url])=><button key={id} aria-pressed={id===pic} title="使用贴图" style={{backgroundImage:'url('+url+')'}} onClick={()=>photo(id)}/>)}</div>
 {pic?<label className="sdField">贴图范围<select aria-label="贴图范围" value={repeat} onChange={e=>scale(+e.target.value)}>{[0,.5,1,2,3,4,6,8,12,16].map(n=><option key={n} value={n}>{n?n+' 格重复':'整张场景拉伸'}</option>)}</select></label>:<code>{tint}</code>}
 <button className="gdAll" disabled={block||reading} onClick={()=>draw(0,0,cols-1,rows-1)}>铺满整张地板</button>
 <button className="gdAll" disabled={block||reading||!cells.size} onClick={()=>replace(new Map([...cells].map(([key,value])=>[key,value[0]==='water'?value:['custom',Math.max(0,value[1]),turn,tint,pic,repeat]])))}>只换已有铺块 · 保留高度</button>
 <small>也可拖选局部。铺完再确认，图片随工程保存。</small>
 </div>}
 <div className="sdField"><span>顶面高度</span><output>{height} 格</output></div>
 <input type="range" min="0" max="2" step=".02" value={height} aria-label="铺块高度" onChange={e=>rise(+e.target.value)}/>
 <div className="sdPair"><button onClick={()=>dir(0)} aria-pressed={!turn}>横向</button><button onClick={()=>dir(1)} aria-pressed={!!turn}>纵向</button>
 <button onClick={()=>draw(0,0,cols-1,rows-1)} disabled={block||brush==='erase'}>铺满</button><button disabled={block} onClick={()=>replace(new Map())}>清空铺块</button></div>
 </>}
 {before.locked&&<label className="sdField"><input type="checkbox" checked={unlock} onChange={e=>allow(e.target.checked)}/>解锁场地图层</label>}
 </aside>
 <div className="gdPlan">
  <DeckMap {...{d:d||raw,cells,draw:land?terrainDraw:draw,brush:land?tool:brush,turn,free:land&&shape==='画笔'&&!['span','demolish'].includes(tool),widthB:land?widthB:0,radius}}/>
  <p className="sdDim">{land?(tool==='span'?'点水面自动跨到两岸，或沿桥长拖动。桥面按两端较高处对齐。':tool==='demolish'?'点击桥面拆除，保留下层地形。':shape==='画笔'?'按住拖动绘制连续地块，松开完成一笔。':shape==='填充'?'点选一个地块，替换相连的同类同高度区域。':'按住拖出矩形。水域低于地面，桥可单独架设和拆除。'):<>浅色数字是高度。黄点是场景物件，虚线框是原有房间。{larger?'大范围自动简化微小接缝。':'点格替换，拖矩形批量铺。'}</>}</p>
 </div>
 <aside className="gdPreview">
 <div className="sdStep"><em>{land?'04':'03'}</em><h3>三维地形预览</h3></div>
 <Preview d={d}/>
 <b>{cells.size.toLocaleString()} 格铺块　·　{d?.rooms.filter(isDeck).length||0} 个合并区域</b>
 <p className="sdDim">拖动预览可换角度。这里只显示地形和墙。铺好后去左侧成品架取实物，放到凸台上会按高度落地。</p>
 {!fresh&&<label className="gdCheck"><input type="checkbox" checked={stay} onChange={e=>stickTo(e.target.checked)}/>让原来贴地的独立物件跟随高度</label>}
 {!fresh&&<p className="sdDim">组合、关节件、锁定和悬空的物件保持原位。{!before.visible?'应用后地形层将显示。':''}</p>}
 </aside>
 <footer><span role="status">{err||made.error||(block?'场地已锁定':fresh?'确认后才新建。当前未存的场景会先存为独立版本。':'应用后整次铺设可用 Ctrl Z 撤销。')}</span><span className="sdGrow"/><button onClick={close}>取消</button>
 <button onClick={()=>proceed(true)} disabled={block||!d}><Grid3x3 size={15}/>应用到二维地图</button>
 <button className="sdAction" onClick={()=>proceed(false)} disabled={block||!d}>{fresh?'铺好，开始摆件':'应用到三维场景'}<ArrowRight size={16}/></button></footer>
 </section></div>
}
