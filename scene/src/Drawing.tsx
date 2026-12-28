import React,{useState,useMemo,useEffect,useRef,useLayoutEffect} from 'react'
import {MousePointer2,PenTool,Hand,Circle,Square,Scan,ScanLine,BoxSelect,Focus,ZoomIn,ZoomOut,MinusSquare,PlusSquare,PenLine,Triangle,GitBranch,Move,PanelTopOpen,Eye,EyeOff} from 'lucide-react'
import {useEditor} from './base/store'
import {note,useSession,ui,doc,es} from './control'
import {Row,Btn,Cut,Select,Pill} from './common'
import {useInk,ink,mark,art,selectedZone,selectedBlock,chooseZone,plate,changeArt,changeZone,changeShape,addShape,duplicateShape,removeShape,insert,noLock,stepOrder} from './flat'
import {unitDrag,insertUnit} from './UnitShelf'
import {editMesh} from './structure'
import {moveHinge,editShapes} from './joints'
import {HingeOverlay} from './Hinges'
import {RailOverlay,commitMesh} from './Module'
import {PassTools} from './FlatStudio'
import {tagged,candidate,confirmFace,grayOf,roleColor,asRole} from './face'
import {uid,block,clamp,rnd,bounds,rectPts,ovalPts} from './block'
const tools=[['select','选择 / 移动 · V',MousePointer2],['points','修改轮廓点 · A',GitBranch],['pan','平移 · H / 空格',Hand],null,['rect','矩形 · R',Square],['ellipse','椭圆 · O',Circle],['poly','多边形 · P',PenTool],['line','在所选形体内补线 · L',PenLine],null,['region','框选重绘范围 · B',ScanLine]]
export const flatDrag='application/x-scene-stencil'
export const dpath=pts=>pts.map(p=>'M'+p.join(' ')+'Z').join(' ')
export const zColor=i=>'hsl('+((.02+i*.618034)%1*360)+' 81% 64%)'
const xform=s=>'translate('+s.cx+' '+s.cy+') rotate('+s.rot+')'
const rel=(s,p)=>{
 const a=-s.rot*Math.PI/180,x=p.x-s.cx,y=p.y-s.cy
 return [rnd6((x*Math.cos(a)-y*Math.sin(a))/s.w+.5),rnd6((x*Math.sin(a)+y*Math.cos(a))/s.h+.5)]
}
const rnd6=x=>Math.round(clamp(x,-10,10)*100000)/100000
const toLocal=(q,s)=>q.map((u,i)=>rnd((u-.5)*(i%2?s.h:s.w)))
const path=s=>dpath(s.pts.map(p=>toLocal(p,s)))
const viewName={gray:'灰形',zones:'分区',paint:'渲染',split:'对照'}
export function linesOf(s,l,o){
 return tagged(s,l,o).filter(r=>r.active).map(r=>r.pts)
}
function GrayPiece({s,l,o,i,color,prefix}){
 const p=path(s),a=o.showLines&&(!color||color==='faces')?linesOf(s,l,o):[],clip=prefix+'-c'+i,fill=role=>color==='faces'?roleColor[role]:color||grayOf(s,l,o,role)
 const edge=!color&&o.showLines&&o.edges&&Math.min(s.w,s.h)>11&&s.w<o.w*.99
 return <g transform={xform(s)}>
  <path d={p} fillRule={s.fit?'nonzero':'evenodd'} fill={fill(asRole(s,l))} stroke={edge?'rgba(0,0,0,'+((l.ink??o.ink??.5)*.47)+')':'none'} strokeWidth={o.weight||1} strokeLinejoin="round"/>
  {(a.length>0||s.facets?.length>0)&&<>
   <defs><clipPath id={clip}><path d={p} clipRule={s.fit?'nonzero':'evenodd'}/></clipPath></defs>
   <g clipPath={'url(#'+clip+')'}>{s.facets?.map((f,j)=><path key={j} d={dpath([toLocal(f.pts,s)])} fill={f.value&&!color?grayOf({...s,v:s.v+f.value},l,o,f.role):fill(f.role)} stroke={o.showLines&&!color?'#0007':'none'} strokeWidth={o.weight||1.2}/>)}</g>
   <g clipPath={'url(#'+clip+')'} stroke="#000" strokeWidth={o.weight||1.2} opacity={l.ink??o.ink??.5} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={a.map(q=>'M'+toLocal(q,s).join(' ')).join(' ')}/>
   </g>
  </>}
 </g>
}
function GrayZone({l,index,o,mode,prefix}){
 if(mode==='paint'&&l.print)return <image href={plate(l.print)} x="0" y="0" width={o.w} height={o.h} preserveAspectRatio="none"/>
 let pieces=[]
 l.shapes.forEach((s,i)=>{
  if(s.cut){
   let id=prefix+'-m'+i
   pieces=[<g key={id}><defs><mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={o.w} height={o.h}>
    <rect width={o.w} height={o.h} fill="white"/><path d={path(s)} transform={xform(s)} fill="black"/>
   </mask></defs><g mask={'url(#'+id+')'}>{pieces}</g></g>]
  }else pieces.push(<GrayPiece key={s.id} {...{l,o,s,i,prefix}} color={mode==='zones'?zColor(index):mode==='faces'?'faces':null}/>)
 })
 return <>{pieces}</>
}
export function Layers({o,mode,solo='',prefix='d'}){
 return <>{o.layers.map((l,i)=>l.hidden||solo&&solo!==l.id?null:<g key={l.id} opacity={mode==='zones'?1:l.opacity}><GrayZone {...{l,index:i,o,mode,prefix:prefix+'-'+i}}/></g>)}</>
}
export function GrayView({o,mode='gray',prefix='v'}){
 return <svg xmlns="http://www.w3.org/2000/svg" viewBox={'0 0 '+o.w+' '+o.h} width={o.w} height={o.h}><Layers {...{o,mode,prefix}}/></svg>
}
const localize=(point,canvas,box,k)=>{
 const b=canvas.getBoundingClientRect()
 return {x:(point.clientX-b.left)/k,y:(point.clientY-b.top)/k}
}
const getRect=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)})
const frame=({x,y,w,h})=>({x,y,width:w,height:h})
function ControlHandles({s,k,tool,start,erase,addPoint}){
 const r=4.35/k
 return <g transform={xform(s)} className="shapeHandles">
  <path d={path(s)} stroke="#ffbf6b" strokeWidth={1.55/k} pointerEvents="none" fill="#eebd6312"/>
  {tool==='points'?s.pts.map((p,i)=>{
    const pts=toLocal(p,s)
    return <g key={i}>
     <path d={dpath([pts])} stroke="transparent" fill="none" strokeWidth={10/k} style={{cursor:'copy'}} onPointerDown={e=>addPoint(e,i)}/>
     {pts.map((x,j)=>!(j%2)?<circle key={j} cx={x} cy={pts[j+1]} r={r} stroke="#473321" strokeWidth={1.1/k} fill={j?'#ffce82':'white'} style={{cursor:'move'}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();erase(i,j)}} onPointerDown={e=>start(e,'point',{i,j})}/>:null)}
    </g>
  }):tool==='select'?<>
   <rect x={-s.w/2} y={-s.h/2} width={s.w} height={s.h} fill="none" stroke="#f6c374" strokeWidth={1/k} strokeDasharray={4/k+' '+3/k} pointerEvents="none"/>
   <path stroke="#ffbd67" strokeWidth={1/k} d={'M0 '+(-s.h/2)+' v'+(-23/k)}/>
   <circle cx={0} cy={-s.h/2-23/k} r={5/k} fill="#ffc578" style={{cursor:'grab'}} onPointerDown={e=>start(e,'rotate',{})}/>
   {[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b],i)=><rect key={i} x={a*s.w*.5-r} y={b*s.h*.5-r} width={2*r} height={2*r} stroke="#473321" strokeWidth={1.2/k} fill="#ffcf85" style={{cursor:i%2?'nesw-resize':'nwse-resize'}} onPointerDown={e=>start(e,'scale',{a,b})}/>)}
  </>:null}
 </g>
}
export function Drawing(){
 const s=useSession(),c=useInk(),o=useEditor(x=>x.doc.flat)
 const l=selectedZone(o,c),item=selectedBlock(o,c),host=useRef(null),svg=useRef(null),drag=useRef(null),space=useRef(false)
 const [size,resize]=useState([1,1]),[temp,change]=useState(null),[poly,setPoly]=useState([]),[follow,show]=useState(null)
 const {x,y,k:mag}=c.view,fit=Math.max(.02,Math.min((size[0]-62)/o.w,(size[1]-54)/o.h)),k=fit*mag
 const solo=c.solo?l.id:'',has=!!l&&!l.hidden&&!l.lock
 const [left,top]=[(size[0]-o.w*k)/2+x,(size[1]-o.h*k)/2+y]
 const zoom=(ratio,ax=0,ay=0)=>{
  const m=clamp(mag*ratio,.2,24),p=m/mag
  mark({view:{x:ax+(x-ax)*p,y:ay+(y-ay)*p,k:m}})
 }
 useLayoutEffect(()=>{
  const n=host.current,r=new ResizeObserver(()=>resize([n.clientWidth,n.clientHeight]))
  r.observe(n);return ()=>r.disconnect()
 },[])
 useEffect(()=>{
  const n=host.current,f=e=>{
   e.preventDefault();const b=n.getBoundingClientRect()
   zoom(Math.exp(-clamp(e.deltaY,-180,180)*.0016),e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2)
  }
  n.addEventListener('wheel',f,{passive:false});return ()=>n.removeEventListener('wheel',f)
 },[c.view])
 const pixel=(e,snap=true)=>{
  const q=localize(e,svg.current,null,k),g=snap&&!e.ctrlKey&&c.tool!=='line'?Number(c.snap)||.01:.01
  return {x:rnd(Math.round(q.x/g)*g),y:rnd(Math.round(q.y/g)*g)}
 }
 const within=p=>({x:clamp(Math.round(p.x),0,o.w),y:clamp(Math.round(p.y),0,o.h)})
 function start(e,type,props={}){
  if(e.button===2)return
  e.stopPropagation();e.preventDefault()
  host.current.setPointerCapture(e.pointerId)
  drag.current={type,s:item,l,point:pixel(e),sx:e.clientX,sy:e.clientY,view:c.view,previous:o,...props}
 }
 function addPoint(e,i){
  e.preventDefault();e.stopPropagation()
  const v=pixel(e,false),p=item.pts[i],a=rel(item,v),q=toLocal(p,item)
  let best=Infinity,index=0,x=(a[0]-.5)*item.w,y=(a[1]-.5)*item.h
  for(let j=0;j<q.length;j+=2){
   const b=(j+2)%q.length,dx=q[b]-q[j],dy=q[b+1]-q[j+1]
   const t=clamp(((x-q[j])*dx+(y-q[j+1])*dy)/(dx*dx+dy*dy||1)),dist=Math.hypot(q[j]+dx*t-x,q[j+1]+dy*t-y)
   if(dist<best){best=dist;index=j+2}
  }
  const pts=item.pts.map((q,n)=>n===i?[...p.slice(0,index),...a,...p.slice(index)]:q)
  changeShape({pts,edited:true})
 }
 function erase(i,j){
  if(item.pts[i].length<=6)return note('一条轮廓至少要留三个点')
  changeShape({pts:item.pts.map((p,n)=>n===i?p.slice(0,j).concat(p.slice(j+2)):p),edited:true})
 }
 function finishPoly(){
  if(poly.length>=6&&noLock(l)){
   if(c.tool==='facet'&&item){
    let pts=[];for(let i=0;i<poly.length;i+=2)pts.push(...rel(item,{x:poly[i],y:poly[i+1]}));confirmFace(pts);setPoly([]);show(null);return
   }
   let b=bounds(poly)
   addShape({...block('多边形',0,0,1,1),...b,cut:c.cut})
  }
  setPoly([]);show(null)
 }
 function press(e){
  if(s.dialog||s.busy||e.button===2)return
  if(e.button===1||space.current||c.tool==='pan')return start(e,'pan')
  let t=c.tool,p=pixel(e)
  if((t==='rect'||t==='poly'||t==='ellipse'||t==='line'||t==='region')&&!has)return note('请先显示并解锁当前分区')
  if(t==='sample'&&item)return candidate(rel(item,p))
  if(t==='line'){
   if(!item)return note('先点选一个形体，按 L 后在形体内补线')
   return start(e,'line',{points:[...rel(item,p)]})
  }
  if(t==='rect'||t==='ellipse'||t==='region')return start(e,t)
  if(t==='poly'||t==='facet'){
   if(poly.length>=6&&(Math.hypot(p.x-poly[0],p.y-poly[1])*k<10||e.detail>1))return finishPoly()
   setPoly(q=>[...q,p.x,p.y]);return
  }
  let hit=e.target.closest?.('[data-block]'),z=hit?o.layers.find(a=>a.id===hit.dataset.layer):null
  if(!hit||!z){mark({shape:'',tool:'select'});return}
  const block=z.shapes.find(a=>a.id===hit.dataset.block)
  if(!block)return
  chooseZone(z.id,block.id)
  if(!z.lock&&t==='select')start(e,'move',{l:z,s:block})
  if(t==='hinge'&&!block.graph)mark({tool:'hinge'})
 }
 function move(e){
  const d=drag.current,p=pixel(e)
  if(!d){
   if(poly.length)show(p)
   const n=document.getElementById('pos2d');if(n)n.textContent='X '+p.x+'   Y '+p.y
   return
  }
  if(d.type==='pan')return mark({view:{...d.view,x:d.view.x+e.clientX-d.sx,y:d.view.y+e.clientY-d.sy}})
  if(d.type==='split')return mark({split:clamp(pixel(e,false).x/o.w,.02,.98)})
  if(d.previous!==o)return
  if(d.type==='region'){
   const r=getRect(within(d.point),within(p));mark({region:r.w&&r.h?r:null});return
  }
  if(d.type==='rect'||d.type==='ellipse'){
   const r=getRect(d.point,p)
   if(e.shiftKey)r.h=r.w
   d.b={...block(d.type==='rect'?'矩形':'椭圆',r.x+r.w/2,r.y+r.h/2,r.w,r.h,d.type==='rect'?rectPts:ovalPts),cut:c.cut}
   change({layer:l.id,b:d.b,fresh:true});return
  }
  const s=d.s
  if(!s)return
  let b={...s}
  if(d.type==='seam'){
   d.shapes=editMesh(d.l.shapes,s,{seam:rnd(clamp(rel(s,pixel(e,false))[0],.3,.85))})
   change({layer:d.l.id,shapes:d.shapes,b:d.shapes.find(x=>x.id===s.id)})
   return
  }
  if(d.type==='rotate'){
   let a=Math.atan2(p.y-s.cy,p.x-s.cx)*180/Math.PI+90
   b.rot=e.shiftKey?Math.round(a/15)*15:rnd(a)
  }else if(d.type==='point'){
   const a=rel(s,pixel(e,false))
   b.pts=s.pts.map((u,i)=>i!==d.i?u:[...u.slice(0,d.j),...a,...u.slice(d.j+2)]);b.edited=true
  }else if(d.type==='move'){
   b.cx=clamp(rnd(s.cx+p.x-d.point.x),-20000,20000);b.cy=clamp(rnd(s.cy+p.y-d.point.y),-20000,20000)
  }else if(d.type==='scale'){
   const [u,v]=rel(s,p)
   b.w=rnd(clamp(Math.abs((u-.5)*2*s.w),1,15000));b.h=rnd(clamp(Math.abs((v-.5)*2*s.h),1,15000))
   if(e.shiftKey)b.h=rnd(clamp(s.h*b.w/s.w,1,15000))
  }else if(d.type==='line'){
   const a=rel(s,pixel(e,false)),q=d.points
   if(q.length<1800&&Math.hypot((a[0]-q.at(-2))*s.w,(a[1]-q.at(-1))*s.h)*k>2)q.push(...a)
   if(q.length<4)return
   b.strokes=[...(s.strokes||[]),q.slice()];b.line=s.line||l.line||o.lines||.5
  }
  if(['rotate','move','scale','hinge','swing'].includes(d.type)&&(s.graph||d.l.shapes.some(v=>v.joint)||d.type==='swing')){
   const alpha=Math.atan2(p.y-d.y,p.x-d.x)*180/Math.PI+90
   const patch=d.type==='swing'?{rot:rnd(e.shiftKey?Math.round(alpha/15)*15:alpha)}:d.type==='rotate'?{rot:b.rot}:d.type==='scale'?s.graph?{w:b.w}:{w:b.w,h:b.h}:{cx:b.cx,cy:b.cy}
   try{d.shapes=d.type==='hinge'?moveHinge(d.l.shapes,s,[p.x,p.y]):editShapes(d.l.shapes,s,patch)}
   catch(err){note(err.message,'error');return}
   change({layer:d.l.id,shapes:d.shapes,b:d.shapes.find(x=>x.id===s.id)})
   return
  }
  d.b=b
  change({layer:d.l.id,b,manual:d.type==='line'})
 }
 function finish(e){
  const d=drag.current
  drag.current=null;change(null)
  if(!d||d.previous!==o)return
  if(d.shapes)return commitMesh(d.l,d.shapes)
  if(!d.b)return
  if(['rect','ellipse'].includes(d.type)){
   if(d.b.w>=1&&d.b.h>=1)addShape(d.b,d.l)
  }else if(d.type==='line')changeShape({strokes:d.b.strokes,line:d.b.line},d.s,d.l)
  else if(JSON.stringify(d.b)!==JSON.stringify(d.s))changeShape(d.b,d.s,d.l)
 }
 function reset(){drag.current=null;change(null);setPoly([]);show(null)}
 useEffect(()=>{reset()},[c.tool])
 useEffect(()=>{
  function down(e){
   if(document.querySelector('.jgShade'))return
   if(ui().busy||ui().dialog||ui().desk!=='flat'||e.target.closest?.('input,textarea,select,[contenteditable]'))return
   const cmd=e.ctrlKey||e.metaKey,key=e.key.toLowerCase()
   const run=fn=>{e.preventDefault();fn()}
   if(key===' ')return run(()=>space.current=true)
   if(key==='escape')return run(()=>{reset();mark({shape:'',tool:'select',region:null})})
   if(key==='enter'&&['poly','facet'].includes(c.tool))return run(finishPoly)
   if(key==='home')return run(()=>mark({view:{x:0,y:0,k:1}}))
   if(cmd&&key==='d')return run(duplicateShape)
   if(cmd)return
   if(key==='delete'||key==='backspace'){
    if(poly.length)return run(()=>setPoly(p=>p.slice(0,-2)))
    return run(removeShape)
   }
   if(item&&has&&key.startsWith('arrow')){
    let d=e.shiftKey?10:1
    return run(()=>changeShape({cx:item.cx+(key==='arrowleft'?-d:key==='arrowright'?d:0),cy:item.cy+(key==='arrowup'?-d:key==='arrowdown'?d:0)}))
   }
   if(key==='['||key===']')return run(()=>stepOrder(!!item,key==='['?-1:1))
   const tool={v:'select',a:'points',l:'line',h:'pan',b:'region',p:'poly',o:'ellipse',r:'rect'}[key]
   if(tool)run(()=>mark({tool:item?.graph&&tool==='points'?'mesh':tool}))
  }
  function up(){space.current=false}
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',up)
  return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',up)}
 })


 const showO=useMemo(()=>temp?{...o,layers:o.layers.map(z=>z.id!==temp.layer?z:{...z,print:null,shapes:temp.shapes||(temp.fresh?z.shapes.concat(temp.b):z.shapes.map(q=>q.id===temp.b.id?temp.b:q))})}:o,[temp,o])
 const hits=useMemo(()=>o.layers.map(z=>z.hidden||z.lock||solo&&z.id!==solo?null:<g key={z.id}>{z.shapes.map(q=><path key={q.id} data-block={q.id} data-layer={z.id} fill="transparent" d={path(q)} transform={xform(q)}/>)}</g>),[o,solo])
 const content=useMemo(()=>['classified','mono','light'].includes(c.mode)&&c.pass&&c.passArt===o?<>{c.mode!=='light'&&<rect width={o.w} height={o.h} fill="#f1efe7"/>}<image href={plate(c.pass[c.mode])} width={o.w} height={o.h}/></>:c.mode==='split'?<>
  <defs><clipPath id="leftGray"><rect x={0} y={0} width={o.w*c.split} height={o.h}/></clipPath><clipPath id="rightPaint"><rect x={o.w*c.split} y={0} width={o.w*(1-c.split)} height={o.h}/></clipPath></defs>
  <g clipPath="url(#leftGray)"><Layers o={showO} mode="gray" solo={solo} prefix="ag"/></g>
  <g clipPath="url(#rightPaint)"><Layers o={showO} mode="paint" solo={solo} prefix="ap"/></g>
 </>:<Layers o={showO} mode={c.mode} solo={solo}/>,[showO,c.mode,solo,c.split,c.pass])
 const sizeK=1/k,handle=temp?.b||item
 const hint=c.tool==='hinge'?'金点挪接点 · 蓝点转整支 · Shift 每次 15°':c.tool==='mesh'?'拖金色共边 · 整列联动':c.tool==='facet'?'圈选要标的面 · 回车确认':c.tool==='sample'?'点选形体内的封闭面':c.tool==='poly'?'点击加点 · 回车或点首点闭合':c.tool==='points'?'拖点 · 点边加点 · 右键删点':c.tool==='line'?'在选中形体内按住拖画':c.tool==='region'?'拖出矩形 · 只重绘当前分区':c.tool==='select'?'拖动形体 · 拉角缩放 · Shift 保持比例':undefined
 return <>
  <div className="inkTools">
   {tools.map((r,i)=>r?<Btn key={i} title={r[1]} icon={r[2]} size={17} active={c.tool===r[0]} onClick={()=>mark({tool:r[0]==='points'&&item?.graph?'mesh':r[0],...(['points','line'].includes(r[0])?{mode:'gray'}:{})})}/>:<Cut key={i}/>)}
   <Cut/>
   <Btn label={c.cut?'减形':'加形'} title="新建形体默认相加或从当前区扣除" active={c.cut} icon={c.cut?MinusSquare:PlusSquare} onClick={()=>mark({cut:!c.cut})}/>
   <div className="grow"/>
   <PassTools {...{c,o}}/><Cut/>
   <Btn title="仅看本区" label="独显" icon={c.solo?Eye:EyeOff} active={c.solo} onClick={()=>mark({solo:!c.solo})}/>
   <Btn title="适应画面 · Home" icon={Scan} onClick={()=>mark({view:{x:0,y:0,k:1}})}/>
  </div>
  <div ref={host} className={'view inkView tool-'+c.tool} data-tool={c.tool} onPointerDown={press} onPointerMove={move} onPointerUp={finish} onPointerCancel={reset} onContextMenu={e=>e.preventDefault()}
   onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'}} onDrop={e=>{
    e.preventDefault()
    let id=e.dataTransfer.getData(flatDrag),p=pixel(e)
    let piece=e.dataTransfer.getData(unitDrag);if(piece)return insertUnit(piece,within(p))
    const it=e.dataTransfer.files[0]||(id.startsWith('tile:')?{...c.maps.images[+id.slice(5)],index:+id.slice(5)}:c.pieces.find(v=>v.key===id))
    if(it)insert(it,within(p))
   }}>
   <svg className="artSheet" ref={svg} style={{left,top,width:o.w*k,height:o.h*k}} viewBox={'0 0 '+o.w+' '+o.h}>
    <g pointerEvents="none">{content}</g>
    {hits}
    {c.mode==='split'&&<g transform={'translate('+o.w*c.split+',0)'}>
     <path stroke="#fff2cf" strokeWidth={2/k} d={'M0 0V'+o.h} />
     <circle cx={0} cy={o.h/2} r={11/k} fill="#ece2cc"/>
     <path stroke="#253238" strokeWidth={1.5/k} d={'M'+(-2/k)+' '+(o.h/2-4/k)+'v'+(8/k)+'m'+(4/k)+' 0v'+(-8/k)}/>
     <path stroke="transparent" strokeWidth={23/k} d={'M0 0V'+o.h} style={{cursor:'ew-resize'}} onPointerDown={e=>start(e,'split')}/>
    </g>}
    {item&&c.candidate?.id===item.id&&<g transform={xform(item)} pointerEvents="none"><path d={dpath([toLocal(c.candidate.pts,item)])} fill="#ffb760a0" stroke="#ffdfb1" strokeWidth={1.5/k}/></g>}
    {item&&c.markLine&&<g transform={xform(item)} pointerEvents="none">{tagged(item,l,o).map(({pts,i})=>c.markLine===item.id+':'+i?<path key={i} d={'M'+toLocal(pts,item).join(' ')} stroke="#ff5312" strokeWidth={3/k} fill="none"/>:null)}</g>}
    {handle?.graph&&has&&c.tool==='mesh'&&<RailOverlay s={handle} k={k} start={start}/>}
    {handle&&!handle.graph&&has&&c.tool==='hinge'&&<HingeOverlay l={showO.layers.find(v=>v.id===l.id)} s={handle} k={k} start={start}/>}
    {handle&&has&&c.tool!=='hinge'&&!c.hideSel&&!(handle.graph&&c.tool==='points')&&<ControlHandles {...{s:handle,k,tool:c.tool,start,erase,addPoint}}/>}
    {poly.length>0&&<g pointerEvents="none"><polyline fill="#eeba6335" stroke="#ffd089" strokeWidth={1.5/k} points={[...poly,...(follow?[follow.x,follow.y]:[])].join(' ')}/><circle cx={poly[0]} cy={poly[1]} fill="white" r={5/k}/></g>}
    {c.region&&<g pointerEvents="none"><rect {...frame(c.region)} fill="#f7c86a18" stroke="#231a13" strokeWidth={2/k}/><rect {...frame(c.region)} fill="none" stroke="#ffd894" strokeWidth={1.7/k} strokeDasharray={6/k+' '+4/k}/></g>}
   </svg>
   <div className="inkOverlay"><span>{c.solo?'仅看 · ':''}{l.name}</span><i/>{hint||'滚轮缩放 · 按空格平移'}</div>
   {c.mode==='classified'&&c.passArt===o&&<div className="classHint">{c.pass.counts.filter(q=>q.pixels).map(q=><span key={q.id}><i style={{background:'rgb('+q.rgb.join(',')+')'}}/>{q.name}</span>)}</div>}
   {c.mode==='split'&&<div className="compareTag">结构灰稿　↔　分区渲染</div>}
  </div>
  <Row cls="floorbar">
   <Btn title="缩小" icon={ZoomOut} onClick={()=>zoom(.8)}/><span>{Math.round(k*100)}%</span><Btn title="放大" icon={ZoomIn} onClick={()=>zoom(1.25)}/>
   <Cut/><Select title="灰形吸附间距" value={c.snap} choices={{'0':'自由','1':'像素','5':'5 px','10':'10 px','20':'20 px'}} on={v=>mark({snap:+v})}/>
   <span id="pos2d" className="cursor">X 0　Y 0</span>
   <div className="grow"/>
   <small>{o.w} × {o.h}</small><Cut/><small>{o.layers.filter(z=>z.print&&!z.hidden).length} / {o.layers.filter(z=>!z.hidden).length} 区有底片</small>
  </Row>
 </>
}
