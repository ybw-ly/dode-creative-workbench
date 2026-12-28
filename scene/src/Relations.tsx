import React,{useState,useRef,useMemo,useEffect} from 'react'
import {GitBranch,Layers,Network} from 'lucide-react'
import {chooseZone,mark} from './flat'
import {descendants,pivot,solve} from './joints'
import {editMesh,tied} from './structure'
import {mats} from './block'
const getParent=t=>t.mount||t.joint?.to
function trace(paths,t,close=true){
 return (paths||[]).map(p=>{
  let d=''
  for(let j=0;j<p.length;j+=2)d+=(j?'L':'M')+((p[j]-.5)*t.w)+' '+((p[j+1]-.5)*t.h)
  return d+(close?'Z':'')
 }).join('')
}
const xform=s=>'translate('+s.cx+' '+s.cy+') rotate('+s.rot+')'
function index(shapes){
 const ref=new Map(shapes.map((a,i)=>[a.id,{a,i,children:[]}]))
 const roots=[]
 for(const r of ref.values()){
  const parent=ref.get(getParent(r.a))
  if(parent)parent.children.push(r)
  else roots.push(r)
 }
 const rows=[],seen=new Set()
 function visit(r,depth=0){
  if(!r||depth>64||seen.has(r.i))return 0
  seen.add(r.i)
  rows.push({...r,depth})
  let n=1
  for(let v of r.children)n+=visit(v,depth+1)
  r.count=n;return n
 }
 for(const r of roots)visit(r)
 return {rows,ref,roots}
}
export function ShapeTree({l,c}){
 const [mode,setView]=useState('auto'),[term,filter]=useState('')
 const {rows,ref,roots}=useMemo(()=>index(l.shapes),[l.shapes])
 const item=ref.get(c.shape)?.a,attached=l.shapes.length-roots.length
 const tree=mode==='tree'||mode==='auto'&&attached>0
 const list=useRef(null)
 const related=useMemo(()=>item?item.graph?tied(l.shapes,item):descendants(l.shapes,item.id):new Set(),[l.shapes,item])
 useEffect(()=>{if(tree){const box=list.current,el=box?.querySelector('.sel');if(el)box.scrollTop+=el.getBoundingClientRect().top-box.getBoundingClientRect().top-Math.max(8,box.clientHeight*.22)}},[tree,c.shape,l.id])
 const shown=tree?rows:Array.from(ref.values()).reverse()
 function pick(t){
  chooseZone(l.id,t.id)
  if(!l.lock&&tree)mark({tool:t.graph?'mesh':t.joint||ref.get(t.id).children.length?'hinge':'select',mode:'gray'})
 }
 return <>
  <div className="branchTools">
   <button aria-pressed={tree} title="按接口看结构树" onClick={()=>setView('tree')}><GitBranch size={14}/>结构树</button>
   <button aria-pressed={!tree} title="按遮挡看层序" onClick={()=>setView('order')}><Layers size={14}/>层序</button>
   <input type="search" aria-label="过滤形体名称" placeholder="找形体" value={term} onChange={e=>filter(e.target.value)}/>
  </div>
  {tree&&<div className="branchMeter"><Network size={14}/>{roots.length} 根 · {attached} 接口 <span>{item?(item.graph?'共边 ':'联动 ')+related.size+' 件':'选件查看联动'}</span></div>}
  <div ref={list} className={'shapeList scroll'+(tree?' treeRows':'')}>
   {!l.shapes.length&&<p className="note">先画一个形体，或把素材拖到画布上。</p>}
   {shown.filter(r=>!term.trim()||r.a.name.toLowerCase().includes(term.trim().toLowerCase())).map(r=>{
    const t=r.a,parent=ref.get(getParent(t))?.a,depth=r.depth||0
    const within=related.has(t.id),same=t.graph&&item?.graph&&item.graph.family===t.graph.family
    const info=t.joint?Math.round(t.joint.turn)+'°':t.graph?({story:t.graph.count+' 开间',roof:'塔尖',cargo:'舱段',base:'底座',clock:'钟盘',step:'台阶'})[t.graph.kind]:r.children.length?'根件':''
    return <button type="button" key={t.id} data-shape={t.id} title={(parent?parent.name+' → ':'')+t.name+' · 第 '+(r.i+1)+' 件'} style={tree?{paddingLeft:5+Math.min(depth,5)*13}:undefined} className={c.shape===t.id?'sel':tree&&same?'treeSame':tree&&within?'treeKin':''} onClick={()=>pick(t)}>
    {tree?<><i className={depth?'hasLink':''}/><svg width="25" height="25" viewBox={[-t.w/2,-t.h/2,t.w,t.h].join(' ')}><path d={trace(t.pts,t)} fillRule="evenodd" fill={t.cut?'none':'currentColor'} stroke="currentColor" vectorEffect="non-scaling-stroke" strokeWidth=".85"/></svg><b>{t.cut?'− ':''}{t.name}</b><small>{info||mats[t.mat]||'跟随区'}</small></>:<><span className="count">{r.i+1}</span><span>{t.cut?'− ':''}{t.name}</span><small>{mats[t.mat]||'跟随区'}</small></>}
    </button>
   })}
  </div>
 </>
}
// Closed geometry is produced from the same points used by the editor. No screenshot matching.
export function LinkPreview({l,t,turn=null,seam=null,choose}){
 const graph=!!t.graph
 const rows=useMemo(()=>{
  try{
   if(graph&&seam!=null)return editMesh(l.shapes,t,{seam})
   if(!graph&&turn!=null)return solve(l.shapes.map(s=>s!==t?s:{...s,joint:{...s.joint,turn}}))
  }catch{}
  return l.shapes
 },[l.shapes,t,turn,seam])
 const group=graph?tied(rows,t):descendants(rows,t.id)
 const byId=new Map(rows.map(s=>[s.id,s]))
 const all=rows.filter(v=>graph?!!v.graph:v.joint||rows.some(x=>x.joint?.to===v.id))
 const bounds=all.flatMap(a=>[[0,0],[0,1],[1,0],[1,1]].map(pos=>pivot(a,pos)))
 const us=bounds.map(p=>p[0]),vs=bounds.map(p=>p[1])
 const x=Math.min(...us),y=Math.min(...vs),w=Math.max(...us)-x,h=Math.max(...vs)-y,m=.052*Math.max(w,h)
 const colors={top:'#b9c8ca',bottom:'#576570',left:'#8b999e',right:'#76848c',inset:'#3b4752',light:'#f6eccd',front:'#abb7bb'}
 const local=byId.get(t.id)
 return <div className="linkView">
  <svg viewBox={[x-m,y-m,w+2*m,h+2*m].join(' ')} role="group" aria-label={graph?'逐件共边预览':'逐件关节预览'}>
   {all.map(s=>{
    const pick=s.id===t.id,enabled=graph||s.joint
    return <g key={s.id} transform={xform(s)} data-piece={s.id} role={enabled?'button':undefined} aria-label={enabled?'查看结构 · '+s.name:undefined} tabIndex={enabled?0:undefined} className={enabled?'linkHit':''} onClick={()=>enabled&&choose(s)} onKeyDown={e=>{if(enabled&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();choose(s)}}}>
     <title>{s.name}</title>
     <path d={trace(s.pts,s)} fillRule="evenodd" fill="#98a5a9" stroke="#19232e" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
     {s.facets?.map((f,i)=><path key={i} d={trace([f.pts],s)} fill={colors[f.role]||'#8b949c'} stroke="#35434c" strokeWidth=".5" vectorEffect="non-scaling-stroke"/>)}
     <path d={trace(s.lines,s,false)} fill="none" stroke="#303c45" strokeWidth=".85" vectorEffect="non-scaling-stroke"/>
     <path className="hitFace" d={trace(s.pts,s)} fillRule="evenodd" fill={pick?'#f6b456':group.has(s.id)?'#58dfc1':'#162330'} fillOpacity={pick?.39:group.has(s.id)?.19:.16} stroke={pick?'#ffce7d':group.has(s.id)?'#a1f0de':'#42515f'} strokeWidth={pick?2:1} vectorEffect="non-scaling-stroke"/>
    </g>
   })}
   {graph?all.filter(a=>a.graph?.kind!=='roof'&&group.has(a.id)).map(a=>{
     const u=a.graph.seam,py=-a.h*.5+(a.graph.depth+a.graph.slope)*a.w,px=(u-.5)*a.w
     return <line key={a.id} transform={xform(a)} x1={px} y1={py} x2={px} y2={py+a.graph.ratio*a.w} stroke="#ffcf81" strokeWidth="2" pointerEvents="none" vectorEffect="non-scaling-stroke"/>
   }):all.map(a=>{
     if(!a.joint)return null
     const parent=byId.get(a.joint.to)
     if(!parent)return null
     const [ax,ay]=pivot(parent,parent.joint?.pin||[.5,.5]),[bx,by]=pivot(a,a.joint.pin)
     return <g key={a.id}>
      <path d={'M'+ax+' '+ay+'L'+bx+' '+by+'L'+a.cx+' '+a.cy} fill="none" pointerEvents="none" stroke={group.has(a.id)?'#efb46d':'#99dbd1'} strokeWidth={group.has(a.id)?2.3:1} vectorEffect="non-scaling-stroke"/>
      <circle className="pivotHit" cx={bx} cy={by} r={m*(a.id===t.id?.17:.112)} fill={group.has(a.id)?'#ffcf81':'#a4e6d7'} stroke="#25394a" strokeWidth="1.5" vectorEffect="non-scaling-stroke" onClick={()=>choose(a)}><title>{a.name}</title></circle>
     </g>
   })}
  </svg>
  <div><i/>{local.name} <i/>{graph?'共边 '+group.size+' 件':'另有 '+Math.max(0,group.size-1)+' 件跟随'}<span>点选构件</span></div>
 </div>
}
