import React from 'react'
import {GitBranch,Layers,PanelTop,ArrowUp,CornerUpRight,Copy,Box,Shield,Check,Lock,Plus,Link2,Unlink2,ArrowDownToLine} from 'lucide-react'
import {Btn,Row,Num,Select,Title} from './common'
import {useEditor} from './base/store'
import {ink,art,useInk,mark,selectedZone,selectedBlock,chooseZone,changeZone,changeShape,addShape,noLock} from './flat'
import {jumpSolid,matching} from './Raise'
import {note} from './control'
import {mats,clamp,rnd,uid} from './block'
import {makeGraph,moduleTypes,mesh,compile,moduleBlock,stackLayout,editMesh,tied,spawnAt} from './structure'
export function commitMesh(l,shapes){
 if(!noLock(l))return
 changeZone({shapes},l,true)
 mark({mode:'gray'})
}
function spawn(kind,repeat=false){
 const l=selectedZone(),s=selectedBlock(),o=art()
 if(!noLock(l))return
 try{
  if(s?.graph){
   const {unit,shapes}=spawnAt(l.shapes,s,kind,repeat)
   commitMesh(l,shapes);chooseZone(l.id,unit.id);mark({tool:'mesh'});return
  }
  const w=Math.min(o.h*.24,o.w*.31)
  let a=moduleBlock(kind,o.w*.5,o.h*.68,w)
  addShape(a);mark({tool:'mesh'})
 }catch(e){note(e.message,'error')}
}
export function ModuleControls({l,c,o,item:s}){
 if(l.lock)return null
 const g=s?.graph,next=c.newModule||'story'
 const update=patch=>commitMesh(l,editMesh(l.shapes,s,patch))
 const n=g?l.shapes.filter(x=>x.graph?.family===g.family).length:0
 const stack=g?tied(l.shapes,s):[]
 return <section className="moduleBox">
  <Title icon={GitBranch} action={g?<Btn active={c.tool==='mesh'} title="拖动共用结构线" label="共边" icon={PanelTop} onClick={()=>mark({tool:c.tool==='mesh'?'select':'mesh',mode:'gray'})}/>:null}>{g?'构件 · '+moduleTypes[g.kind]:'结构构件'}</Title>
  {g&&<>
   <p className="draftHint">{stack.size} 件相接　·　同族 {n} 件　·　{mesh(g).edges.length} 条边</p>
   <div className="fg2">{[
    ['seam','墙角',.3,.85,.01],['ratio','层高',.15,1.6,.025],['slope','斜度',.01,.25,.01],['depth','进深',.04,.32,.01],
    ...(g.kind==='story'||g.kind==='cargo'?[['count','开间',0,8,1],['open','窗宽',.24,.91,.05]]:[]),
    ...(g.kind!=='roof'?[['side','侧窗',0,6,1],['sill','窗台',.04,.48,.05]]:[])
   ].map(([key,name,min,max,step])=><Num key={key} title={'构件'+name} label={name} value={g[key]} change={v=>update({[key]:step===1?Math.round(v):v})} min={min} max={max} step={step}/>)}</div>
   <Row cls="fgrow">
    <Select title="构件正面" value={g.wall} choices={mats} on={wall=>update({wall})}/>
    <Select title="构件侧面" value={g.panel} choices={mats} on={panel=>update({panel})}/>
    <Select title="构件收边" value={g.accent} choices={mats} on={accent=>update({accent})}/>
   </Row>
   <Row cls="moduleLinks">
    <Btn icon={Copy} label="同族叠层" title="同族叠层" disabled={g.kind==='roof'} onClick={()=>spawn(g.kind,true)}/>
    <Btn icon={Unlink2} label="分家" title="保留接口，解除同族参数联动" disabled={n<=1} onClick={()=>{
      commitMesh(l,l.shapes.map(a=>a===s?{...s,graph:{...g,family:uid()}}:a))
    }}/>
    <Btn icon={ArrowDownToLine} title="脱开下层接口" disabled={!s.mount} onClick={()=>commitMesh(l,l.shapes.map(b=>b===s?{...b,mount:undefined}:b))}/>
   </Row>
   <div className="draftHint">墙角、进深跟整列。开间、宽度跟同族。</div>
    <Row cls="fgrow">
     <Btn label={matching(l,s).current.length?'更新关联立体':'转成立体组'} title="按共边生成三维构件" icon={Box} cls="pale" onClick={()=>jumpSolid()}/>
     {matching(l,s).current.length>0&&<Btn title="独立立体副本" label="另建副本" icon={Copy} onClick={()=>jumpSolid(true)}/>}
    </Row>
    <div className="draftHint">只生成当前相接列的参数结构。窗门为浮雕，左侧与背面镜像补齐。</div>
  </>}
  <Row cls="fgrow addUnit"><Select title="构件种类" value={next} choices={moduleTypes} on={newModule=>mark({newModule})}/>
   <Btn cls="pale" label={g?'向上叠':'放置构件'} disabled={g?.kind==='roof'} icon={Plus} onClick={()=>spawn(next)}/>
  </Row>
  {g&&<button className="link bypass" title="转普通形体后可逐面修改" onClick={()=>{
    commitMesh(l,l.shapes.map(a=>a===s?{...a,graph:undefined,mount:undefined,ribs:undefined,topology:undefined,facets:a.facets.map(f=>({...f,generated:false}))}:a.mount===s.id?{...a,mount:undefined}:a))
    mark({tool:'select'})
  }}>转普通形体，逐面精修</button>}
 </section>
}
export function RailOverlay({s,k,start}){
 let m=mesh(s.graph),A=m.pts[1],B=m.pts[4]
 const uv=([x,y])=>[(x-.5)*s.w,y*s.w-s.h*.5]
 let [x1,y1]=uv(A),[x2,y2]=uv(B)
 if(s.graph.kind==='roof')return null
 return <g className="structRail" transform={'translate('+s.cx+' '+s.cy+') rotate('+s.rot+')'}>
  {m.edges.filter(e=>!e.faces.includes(2)).map(e=><line key={e.id} x1={uv(m.pts[e.fr])[0]} y1={uv(m.pts[e.fr])[1]} x2={uv(m.pts[e.to])[0]} y2={uv(m.pts[e.to])[1]} stroke="#9dd4c6" strokeWidth={1.55/k} pointerEvents="none"/>)}
  <line {...{x1,y1,x2,y2}} stroke="#ffc57c" strokeWidth={3/k} pointerEvents="none"/>
  <line {...{x1,y1,x2,y2}} stroke="transparent" data-seam="joint" strokeWidth={18/k} style={{cursor:'ew-resize'}} onPointerDown={e=>start(e,'seam',{})}/>
  {[A,B].map((pt,i)=><circle key={i} cx={uv(pt)[0]} cy={uv(pt)[1]} r={5/k} stroke="#443b2d" fill="#ffc57c" strokeWidth={1/k} style={{cursor:'ew-resize'}} onPointerDown={e=>start(e,'seam',{})}/>)}
 </g>
}
