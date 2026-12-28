import {openFit} from './fittings/dock'
import {isFit,freeze,mountOf} from './fittings/model'
import {uncover} from './fittings/assemble'
import React,{useState} from 'react'
import {Link2,Unlink2,Move,Copy,FlipHorizontal,Orbit,GitBranch,ChevronDown} from 'lucide-react'
import {Row,Btn,Select,Num} from './common'
import {mark,chooseZone,changeZone} from './flat'
import {note,warn} from './control'
import {attach,solve,pivot,pins,pinNames,editShapes,descendants,duplicateChain} from './joints'
export function HingeControls({l,item:s,c}){
 const [pick,select]=useState(''),[pin,point]=useState('centre'),[at,location]=useState('stay')
 const kids=descendants(l.shapes,s.id),locked=l.lock
 const rows=l.shapes.filter(v=>!kids.has(v.id)&&!v.graph&&!v.cut&&!isFit(v))
 const parent=rows.find(t=>t.id===(pick||s.joint?.to))||rows[0]
 const live=l.shapes.find(q=>q.id===s.joint?.to)
 function commit(list){
  if(locked)return
  try{changeZone({shapes:solve(list)},l,true);mark({mode:'gray',tool:'hinge'})}catch(e){warn(e)}
 }
 function dup(mirror){
  try{
   const a=duplicateChain(l.shapes,s,mirror)
   if(a.shapes.length>3000)throw Error('分区的形体过多')
   commit(a.shapes);chooseZone(l.id,a.id);mark({tool:'hinge'})
  }catch(e){warn(e)}
 }
 if(isFit(s))return <section className="hingeProps"><b>{s.name}</b>
  <button className="jgHook" onClick={()=>openFit(l,s)}>连接与蒙皮</button>
  <Row><button className="link" onClick={()=>chooseZone(l.id,live?.id)}>回到活动段</button>
   <button title="停止随两端变形，保留当前轮廓，可撤销" disabled={locked} onClick={()=>commit(l.shapes.map(v=>v===s?{...freeze(v),reclaim:undefined}:v))}>固定成普通形体</button>
  </Row></section>
 const cap=mountOf(l.shapes,s)
 return <section className="hingeProps">
  <Row cls="space">
   <b><GitBranch size={15}/>关节 · {kids.size} 件</b>
   <Btn title="显示连接轴和关节" active={c.tool==='hinge'} label="关节轴" icon={Orbit} onClick={()=>mark({tool:c.tool==='hinge'?'select':'hinge',mode:'gray'})}/>
  </Row>
  {live&&<><Row cls="space"><button className="link" title="选父件" onClick={()=>{chooseZone(l.id,live.id);mark({tool:'hinge'})}}>跟随 {live.name}</button>
    <Btn icon={Unlink2} label="脱开" title="断开当前关节" disabled={locked} onClick={()=>commit(uncover(l.shapes,cap).map(x=>x===s?{...x,joint:undefined}:x))}/></Row>
   <Num title="关节相对角度" value={s.joint.turn} label="相对转角" unit="°" step={5} min={-179.9} max={180} disabled={locked} change={turn=>commit(l.shapes.map(v=>v===s?{...s,joint:{...s.joint,turn}}:v))}/>
   <button className="jgHook" onClick={()=>openFit(l,s)}>连接与蒙皮{cap?' · 已装配':''}</button>
   <p className="draftHint">拖金点移动关节，拖蓝点转动子树。选父件可沿结构向上找。</p>
  </>}
  {kids.size>1&&<Row cls="hingeChildren">{l.shapes.filter(a=>a.joint?.to===s.id).map(a=><button key={a.id} title={'选取子件 '+a.name} onClick={()=>{chooseZone(l.id,a.id);mark({tool:'hinge'})}}>{a.name}</button>)}</Row>}
  <details><summary>接到另一个形体</summary>
   {rows.length?<><Select value={parent.id} title="关节父件" choices={Object.fromEntries(rows.map((a,i)=>[a.id,(i+1)+' · '+a.name]))} on={select}/>
   <Row><Select title="本件固定点" value={pin} choices={Object.fromEntries(Object.entries(pinNames).map(([k,v])=>[k,'本件'+v]))} on={point}/>
   <Select title="父件接点" value={at} choices={{stay:'原位绑定',...Object.fromEntries(Object.entries(pinNames).map(([k,v])=>[k,'父件'+v]))}} on={location}/></Row>
   <Btn icon={Link2} label="建立关节" title="按选中接点建立关节" disabled={locked} onClick={()=>commit(uncover(l.shapes,cap).map(v=>v===s?attach(s,parent,pins[pin],pins[at]):v))}/></>:<p className="draftHint">请在同一分区加入另一个实心形体。不能挂到自己的子件上。</p>}
  </details>
  <Row cls="fgrow"><Btn title="复制当前结构及子件" icon={Copy} label="复制支链" disabled={locked} onClick={()=>dup(false)}/>
  <Btn title="沿父件中心线镜像复制" icon={FlipHorizontal} label="镜像支链" disabled={locked} onClick={()=>dup(true)}/></Row>
 </section>
}
export function HingeOverlay({l,s,k,start}){
 const rows=l.shapes,link=t=>rows.find(a=>a.id===t.joint?.to)
 const group=descendants(rows,s.id)
 const pin=t=>t.joint?pivot(t,t.joint.pin):[t.cx,t.cy]
 let [x,y]=pin(s),a=s.rot*Math.PI/180,r=Math.max(34/k,Math.min(155/k,Math.max(s.w,s.h)*.57))
 let [xx,yy]=[x+Math.sin(a)*r,y-Math.cos(a)*r]
 return <g>
   <g pointerEvents="none" fill="none" strokeWidth={1.6/k}>
    {rows.filter(t=>t.joint&&link(t)).map(t=>{
     let [u,v]=pin(t),parent=link(t),[px,py]=pin(parent)
     return <g key={t.id} opacity={group.has(t.id)?1:.44}>
      <path d={'M'+px+' '+py+' L'+u+' '+v+' L'+t.cx+' '+t.cy} stroke="#76ebd4" strokeDasharray={5/k+' '+4/k}/>
      <circle cx={u} cy={v} r={3.9/k} stroke="#273c40" fill="#8de3cf"/>
     </g>
    })}
    <line x1={x} y1={y} x2={xx} y2={yy} stroke="#7edcf6" strokeWidth={2.8/k}/>
    <circle cx={x} cy={y} r={r} stroke="#8fdced" opacity=".65" strokeDasharray={2/k+' '+5/k}/>
   </g>
   <circle cx={x} cy={y} r={7/k} data-joint={s.id} stroke="#593d1c" fill="#ffbf71" strokeWidth={1.6/k} style={{cursor:'move'}} onPointerDown={e=>start(e,s.joint?'hinge':'move')}/>
   <circle cx={xx} cy={yy} r={8/k} data-swing={s.id} fill="#a5e7fb" stroke="#235769" strokeWidth={1.5/k} style={{cursor:'grab'}} onPointerDown={e=>start(e,'swing',{x,y})}/>
  </g>
}
