import React,{useState,useEffect} from 'react'
import {Check,ArrowLeftRight,X,RotateCcw,Crosshair,Box,ScanLine,MousePointer2,Eye,EyeOff,ChevronDown,Undo2,Move3d,Link2,LocateFixed,Axis3D,Layers,Plus,CornerDownRight} from 'lucide-react'
import {types,allowed} from './solve'
import {modeLabels,viaLabels} from './features'
import {showPart,matrices} from '../assembly'
import {Vector3} from 'three'
import {keyURL} from '../../library'

const num=v=>String(+v.toFixed(3))
const axial=f=>f?.kind==='axis'
const short=f=>f?viaLabels[f.via]:'待选'
const tips={
 face:'点击实体的平面。相连的共面片会一起高亮。',
 axis:'点圆柱侧壁、孔壁或圆盖。箭头显示中心线方向。',
 edge:'点击靠近轮廓的平面，取最近的一条直边。',
 two:'在同一件上依次点起点和终点。按住 Shift 可吸到顶点。',
 three:'在同一件上选三个不共线的点。顺序决定面朝向。'
}
const compact=(a,n=19)=>a?.length>n?a.slice(0,n-1)+'…':a
export function MateParts({m,doc,thumb}){
 const s=m.s,r=s.rule
 return <>
 <div className="sdStep"><em>01</em><h3>装配零件</h3><span className="sdGrow"/><span className="mtSmall">{doc.parts.length} 件</span></div>
 <div className="sdScroll mtList">
  <p>{s.slot?'点左侧的零件可单独显示，方便选择背面和内孔。':'A 保持原位，B 跟随配合。B 的下级一起移动。'}</p>
  {doc.parts.map(p=>{
    const role=s.a?.part===p.id?'a':s.b?.part===p.id?'b':''
    const img=p.source.startsWith('lib:')?keyURL(p.source.slice(4),'thumb'):thumb(p)
    return <button className={'mtPiece '+role} key={p.id} disabled={!showPart(doc.parts,p)||!s.slot}
       aria-label={'单独查看 '+p.name} title={p.name} aria-pressed={p.id===s.only} onClick={()=>m.isolate(p.id)}>
       <div>{img?<img alt="" src={img} onError={e=>e.target.hidden=true}/>:<Box size={20}/>}</div>
       <span><strong>{p.name}</strong><small>{role==='a'?'基件':role==='b'?'活动件':p.hide?'已隐藏':p.parent?'已有上级':p.kind==='fixed'?'固定':'自由'}</small></span>
       {role?<b>{role.toUpperCase()}</b>:s.slot?<Eye size={14}/>:null}
    </button>
  })}
  {s.slot&&<button className="sdWide" onClick={()=>m.isolate('')} disabled={!s.only}><Layers size={14}/> 同时看全部</button>}
 </div>
 <div className="mtCue">
  <h4>{s.slot?'怎么选':'如何调整'}</h4>
  {s.slot?<><p>{tips[s.mode]||'以所点位置为起点，沿零件自身的指定坐标轴。'}</p><p>拖空白处环绕，右键平移，滚轮放大。退格键退一步。</p></>:
  <><p>{r.type==='coax'?'同轴后沿轴调插入深度。要靠紧挡肩，可再选一对端面。':r.type==='flush'?'端面先贴合。用旋转和面内偏移对齐细节，或再选孔轴。':'单独调方向时，B 围绕所选基准转动。切换落点可以一起移动它。'}</p>
   <p>在下方点 A 或 B 重选。确认后保存配方，可以继续编辑。</p></>}
 </div></>
}
function Field({label,value,on,unit='mm',min=-10000,max=10000,step=1}){
 const [v,set]=useState(String(+value.toFixed(4)))
 useEffect(()=>set(String(+value.toFixed(4))),[value])
 return <label className="mtField"><span>{label}</span><span>
  <input type="number" value={v} aria-label={label} min={min} max={max} step={step} onFocus={e=>e.target.select()}
   onChange={e=>{const t=e.target.value;set(t);if(t.trim()!==''&&Number.isFinite(+t)&&+t>=min&&+t<=max)on(+t)}}
   onBlur={()=>{const t=Number(v);const n=v.trim()!==''&&isFinite(t)?Math.max(min,Math.min(max,t)):value;on(n);set(String(+n.toFixed(4)))}}
   onKeyDown={e=>{if(e.key==='Enter'){e.stopPropagation();e.currentTarget.blur()}}}/>
  <em>{unit}</em></span></label>
}
const rowHint=(s)=>{
 const r=s.rule
 if(r.type==='coax')return '两轴共享中心线，轴向位置可调。'
 if(r.type==='flush')return s.a.kind===s.b.kind?'两个平面共面，默认相向贴合。':'把所选直线放到另一件的平面内。'
 if(r.type==='parallel')return '两基准平行。可反向或保持选点原位。'
 if(r.type==='square')return '使两基准成直角。'
 return s.a.kind===s.b.kind?'按两条方向或面法线设置 0–180°。':'直线与平面的夹角为 0–90°。'
}
function Controls({m}){
 const {s,rule}=m,r=s.rule,kind=r.type
 const same=s.a.kind===s.b.kind
 const coax=kind==='coax',touch=kind==='flush',angle=kind==='angle'
 const orient=!touch&&!coax
 const choices=coax?[['near','近端'],['center','轴中'],['far','远端'],['stay','只对轴']]:
  touch?[['center','中心贴合'],['hit','点对点'],['stay','只共面']]:[['stay','只改方向'],['hit','点对点'],['center','中心对齐']]
 const input=(key,label,rest={})=><Field label={label} value={r[key]} on={n=>rule({[key]:n})} {...rest}/>
 const degrees={min:-180,max:180,unit:'°'}
 return <>
 <h4>配合关系</h4>
 <div className="mtRelations">{Object.entries(types).map(([k,label])=>{
  const enabled=allowed(k,s.a,s.b)||m.alternative?.type===k
  return <button key={k} aria-pressed={k===kind} disabled={!enabled} title={!enabled?k==='coax'?'请在两件上都选择轴':'两根轴请选同轴':label} onClick={()=>m.relation(k)}><span aria-hidden="true">{({flush:'≡',coax:'◎',parallel:'∥',square:'⊥',angle:'∠'})[k]}</span>{label}</button>
 })}</div>
 {!axial(s.a)||!axial(s.b)?<p className="mtMini">{rowHint(s)} {touch&&same?m.alternative?.type==='coax'?'点同轴可直接提取中心线。':'想同轴，请改选两根轴。':''}</p>:<p className="mtMini">{rowHint(s)}</p>}
 {angle&&<div className="mtDegrees">{input('angle','夹角',{min:0,max:same?180:90,unit:'°',step:.5})}
   <input aria-label="连续调整夹角" type="range" min={0} max={same?180:90} step={.5} value={r.angle} onChange={e=>rule({angle:+e.target.value})}/></div>}
 <div className="mtSwitch">
 <button aria-pressed={r.flip} onClick={()=>rule({flip:!r.flip})}><ArrowLeftRight size={14}/>{(angle||kind==='square')&&same?'翻到另一侧':'反向'}</button>
 <button onClick={()=>m.relation(kind)} title="恢复当前关系的默认参数"><RotateCcw size={14}/>重置参数</button>
 </div>
 {!s.stop&&<><h4>落点</h4>
 <div className="mtOptions">{choices.map(([k,label])=><button key={k} onClick={()=>rule({place:k,x:0,y:0})} aria-pressed={r.place===k} title={k==='hit'?'按你实际点击的位置定位':k==='near'?'两件靠拾取点较近的端部相接':label}>{label}</button>)}</div></>}
 {(!orient||r.place!=='stay')&&input('distance',coax?'沿轴偏移':touch?'面间偏移':'沿 A 偏移',{step:.5})}
 {input('roll','自转',degrees)}
 {(kind==='square'&&same||angle||!same&&['parallel','flush'].includes(kind))&&input('azimuth','绕 A 转向',degrees)}
 {!coax&&same&&r.place!=='stay'&&!s.stop&&<details><summary>面内微调</summary>{input('x','横移 U')}{input('y','纵移 V')}</details>}
 {(coax||touch&&same)&&<div className="mtSecond">
 {!s.stop?<button onClick={m.second}><Plus size={15}/>{coax?'再贴端面':'再对孔轴'}</button>:<>
  <b>{s.stop.point?'顶点与端面':coax?'端面定位':'孔轴定位'}</b>
  <button title="取消第二组配合" onClick={m.second}><X size={14}/>移除</button>
  <div><button onClick={()=>m.select('stopA')}>重选 A₂</button><button onClick={()=>m.select('stopB')}>重选 B₂</button></div>
  {coax&&s.stop.point&&<><p>已锁定 B 靠近 A₂ 的一个最低顶点。其余位置仍需检查。改过尺寸可重新取点。</p>
  <button className="sdWide" onClick={m.pointContact}>恢复端面贴合</button></>}
 </>}
 </div>}
 </>
}
export function Readout({m}){
 const {s,result}=m,d=result.delta
 if(!d||s.slot)return null
 const r=s.rule
 const label=r.type==='coax'?['轴线偏距',num(d.side)+' mm']:r.type==='flush'?['面间距',num(Math.abs(d.signed))+' mm']:['实际夹角',num(d.actual)+'°']
 return <div className="mtReading"><span>{label[0]} <b>{label[1]}</b></span>
 {d.second!==undefined?<span>{s.stop?.point?'点面距':r.type==='coax'?'端面距':'孔轴距'} <b>{num(Math.abs(d.second))} mm</b></span>:
 r.type==='coax'||r.type==='flush'?<span>{s.a.kind==='face'&&s.b.kind==='face'?'法线角':'方向角'} <b>{num(d.actual)}°</b></span>:null}
 </div>
}
export function MatePanel({m}){
 const {s,result}=m
 const second=s.slot.startsWith('stop')
 const slotName=s.slot==='a'?'A · 基件':s.slot==='b'?'B · 活动件':s.slot==='stopA'?'A₂ · 基件':'B₂ · 活动件'
 const available=Object.entries(modeLabels).filter(([k])=>!second||(s.rule.type==='coax'?['face','three'].includes(k):!['face','three'].includes(k)))
 const changed=result.moving?.parent&&!result.moving?.fit
 return <>
 <div className="sdStep"><em>03</em><h3>面轴配合</h3><span className="sdGrow"/><button className="sdIcon" title="清空本次选择" onClick={m.reset}><RotateCcw size={16}/></button></div>
 <div className="sdScroll mtInspector" key={s.slot||'edit'}>
 {s.slot?<><div className={'mtStep '+(s.slot.toLowerCase().endsWith('a')?'a':'b')}><small>{second?'附加配合':'选择基准'}</small>
 <h3>{slotName}</h3><p>{second?s.rule.type==='coax'?'选垂直于这根轴的端面。':'选垂直于贴合面的孔轴。':s.slot==='a'?'在视口点第一件。它将保持原位。':'在视口点另一件。它将移动到配合位置。'}</p></div>
 <h4>在模型上选什么</h4>
 <div className="mtModes">{available.filter(([k])=>!k.startsWith('local')).map(([k,v])=><button key={k} onClick={()=>m.setMode(k)} aria-pressed={s.mode===k}>{v}</button>)}</div>
 {available.some(([k])=>k==='localX')&&<details open={s.mode.startsWith('local')||undefined}><summary>沿零件本地轴取向</summary><div className="mtOptions">{['X','Y','Z'].map(k=><button key={k} aria-pressed={s.mode==='local'+k} onClick={()=>m.setMode('local'+k)}>{k} 轴</button>)}</div></details>}
 <label className="mtCheck"><input type="checkbox" checked={s.snap} onChange={e=>m.changes({snap:e.target.checked})}/>落点吸附到顶点 <kbd>Shift</kbd></label>
 {s.pending.length>0&&<p>已取 {s.pending.length} 点，继续点同一零件。</p>}
 <p className="mtMini">{tips[s.mode]||'所点位置决定轴的起点。'}</p>
 {(s.a||s.pending.length>0)&&<button className="sdWide" onClick={m.stepBack}><Undo2 size={14}/>退一步</button>}
 {second&&<button className="sdWide" onClick={m.second}>放弃第二组配合</button>}
 </>:<><Controls m={m}/>
 {changed&&<div className="mtWarn">应用后会替换 B 现有的跟随或运动配合，可以撤销。</div>}
 {(s.a.via==='facet'||s.b.via==='facet')&&<div className="mtWarn">已选单片网格。若在曲面上，建议改用三点面。</div>}
 </>}
 </div>
 <div className="mtFoot">
 {(s.problem||(!s.slot&&result.error)||s.note)&&<div role="status" className={s.note?'mtNote':'mtWarn'}>{s.problem||result.error||s.note}</div>}
 {!s.slot&&s.rule.type==='coax'&&s.stop?.b&&!s.stop.point&&result.error?.startsWith('B₂')&&<>
 <button className="sdWide mtPointContact" onClick={m.pointContact}>改用最低点接触</button>
 <p className="mtMini">保持同轴，只把 B 最低的一个顶点落在 A₂ 面上。</p></>}
 {!s.slot&&s.before?<button className="sdWide sdAction" onClick={m.compare}>返回试装预览</button>:<Readout m={m}/>}
 <div className="mtButtons"><button onClick={m.cancel}>取消</button><button className="sdAction" disabled={!m.preview} onClick={m.accept}><Check size={15}/>应用配合</button></div>
 </div>
 </>
}
function radiusLabel(f,world){
 const matrix=world.get(f.part)
 if(!matrix)return ''
 const u=new Vector3(...f.u),v=new Vector3(...f.n).cross(u)
 const origin=new Vector3().setFromMatrixPosition(matrix)
 const len=n=>n.applyMatrix4(matrix).sub(origin).length()*f.radius*1000
 const x=len(u),y=len(v)
 return Math.abs(x-y)<.002?' · R '+num(x)+' mm':' · 非等比'
}
export function PickStrip({m,parts,doc}){
 const {s}=m,world=matrices(doc.parts)
 return <div className="mtStrip"><div className="mtCards">
 {['a','b'].map((k,i)=>{
  const ref=s[k],name=parts.get(ref?.part)?.name,active=s.slot===k,locked=k==='b'&&!s.a
  return <React.Fragment key={k}>{i===1&&<button className="sdIcon" title="交换 A、B" onClick={m.swap} disabled={!s.a||!s.b||!!s.slot}><ArrowLeftRight size={16}/></button>}
  <button className={'mtRef '+k} aria-label={i?'重选 B':'重选 A'} disabled={locked} aria-pressed={active} onClick={()=>m.select(k)}>
    <b>{k.toUpperCase()}</b>
    <span><strong>{name?compact(name,17):i?'选择活动件':'选择基件'}</strong>
    <small>{ref?short(ref)+(ref.radius?radiusLabel(ref,world):ref.kind==='face'&&ref.via!=='three'?' · '+ref.count+' 片':''):active?'点模型上的'+modeLabels[s.mode]:'等待选择'}</small></span>
    <Crosshair size={15}/>
  </button></React.Fragment>
 })}
 </div></div>
}
export function MateBar({m}){
 const {s}=m
 return <div className="sdSplit mtBar">
 {s.slot?<><span>{s.slot==='a'?'基件 A':s.slot==='b'?'活动件 B':s.slot==='stopA'?'第二基准 A₂':'第二基准 B₂'}　·　{modeLabels[s.mode]}</span><span className="sdGrow"/>
  {s.only&&<button onClick={()=>m.isolate('')}>显示全部</button>}
  <small>按 Esc 取消</small></>:<>
  <span>{s.before?'选取位置':m.preview?'试装预览':'待调整'} · {types[s.rule.type]}</span><span className="sdGrow"/>
  <button aria-pressed={s.before} onClick={m.compare}>{s.before?'看试装':'看原位'}</button>
  <button aria-pressed={!s.quiet} onClick={()=>m.changes({quiet:!s.quiet})}>{s.quiet?<EyeOff size={13}/>:<Eye size={13}/>} 基准标记</button>
 </>}
 </div>
}
