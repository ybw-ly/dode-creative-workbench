// Explicit assembly tree. A mate lives in its carrier's local frame.
// Positive Z points to the viewer. Distances in recipes are metres.
import * as T from 'three'
import {kits,paints} from './catalog'
import {solve,checkFit} from './mate/solve'
export const modes={free:'自由放置',fixed:'固定跟随',hinge:'铰链转动',slide:'直线滑移'}
export const primitiveNames={block:'圆角箱体',tube:'圆柱',ball:'球体',torus:'圆环',disc:'圆盘',beam:'方梁',rod:'弯管',chest:'上开口箱',sleeve:'前开机匣',tray:'浅托盘'}
export const empty=()=>[0,0,0]
export const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k)
export const safePaint=k=>typeof k==='string'&&own(paints,k)?k:'slate'
export const copy=a=>JSON.parse(JSON.stringify(a))
export const clip=(x,a,b)=>Math.max(a,Math.min(b,x))
export const trunc=n=>+n.toFixed(6)
export const vc=v=>v.toArray().map(trunc)
const D=Math.PI/180
export const vec=a=>new T.Vector3(...a)
export const unit=(axis)=>vec(axis==='X'?[1,0,0]:axis==='Y'?[0,1,0]:[0,0,1])
export const id=()=>('u'+Date.now().toString(36)+Math.random().toString(36).slice(2,7))
export function piece(key,source,name,sec='',sub=''){
 return {id:key,source,name,sec,sub,parent:'',kind:'free',axis:'Y',min:-90,max:90,value:0,origin:empty(),p:empty(),rot:empty(),s:[1,1,1],palette:{},hide:false,spread:empty()}
}
export const blank=()=>({format:'scene.item/1',name:'未命名实物',parts:[],poses:[],kit:'',pos:'',uid:id()})
const bind=(v,parent,kind='fixed',axis='Y',min=-95,max=95,origin=[0,0,0])=>Object.assign(v,{parent,kind,axis,min,max,origin})
export function kitParts(k){
 const kit=kits[k],ps=[]
 const map=new Map()
 for(const [sec,name,[x,y,z]]of kit.groups){
  const q=piece(sec,k,name,sec)
  q.spread=[x*.1,z*.1,-y*.1];ps.push(q);map.set(sec,q)
  if(sec===kit.groups[0][0])q.kind='fixed'
  else bind(q,kit.groups[0][0])
 }
 const g=j=>map.get(j)
 if(k==='jar'){
  bind(g('head'),'base','slide','Y',0,25)
  bind(g('loop'),'head');bind(g('vial'),'base','slide','Y',0,46)
  bind(g('coil'),'base','slide','Y',0,39)
  bind(g('line'),'base','slide','X',0,24)
 }
 if(k==='air'){
  bind(g('rail'),'rack','slide','Z',0,29)
  for(const h of ['tankL','tankR','hose','breath','valve'])bind(g(h),'rail')
  for(let i=0;i<2;i++){
   const m=i?'lockB':'lockA',q=piece(m,k,i?'下快拆扳扣':'上快拆扳扣','rail',m)
   bind(q,'rail','hinge','X',-103,0,[0,i?.1626:.3359,.0878]);ps.push(q)
  }
 }
 if(k==='beacon'){
  bind(g('coil'),'frame','slide','Z',0,31)
  bind(g('face'),'frame','slide','Z',0,16)
  bind(g('input'),'frame','slide','Z',0,16)
  for(let i=0;i<2;i++){
   const m=i?'armR':'armL',q=piece(m,k,i?'右天线':'左天线','antenna',m)
   bind(q,'antenna','hinge','Z',i?0:-108,i?101:0,i?[.1479,.305,-.0135]:[-.162,.305,.032])
   ps.push(q)
  }
 }
 return ps
}
export const presets={
 jar:[['密封',{}],['开盖',{head:13}],['取样',{head:25,coil:22}],['抽出内胆',{head:25,coil:12,vial:19}]],
 air:[['锁定',{}],['解开上扣',{lockA:-90}],['双扣打开',{lockA:-98,lockB:-98}],['卸下瓶组',{lockA:-98,lockB:-98,rail:23}]],
 beacon:[['发报',{}],['半收天线',{armL:-54,armR:52}],['收纳',{armL:-108,armR:101}],['面板检修',{armL:-108,armR:101,face:12,input:7,coil:16}]]
}
export function frame(parts){
 return Object.fromEntries(parts.map(v=>[v.id,{value:v.value,p:v.p.slice(),rot:v.rot.slice(),s:v.s.slice(),hide:v.hide,parent:v.parent,kind:v.kind,...(v.fit?{fit:v.fit}:{})}]))
}
export function start(k){
 if(!own(kits,k))return blank()
 const parts=kitParts(k),poses=presets[k].map(([name,values])=>({name,motion:true,values:frame(parts.map(p=>({...p,value:values[p.id]??0})))}))
 return {...blank(),kit:k,name:kits[k].code+' '+kits[k].name,parts,poses,pos:poses[0].name}
}
export function applyState(d,f){
 return {...d,pos:f.name,parts:d.parts.map(a=>{
  const row=f.values[a.id]
  if(!row||row.parent!==a.parent||a.kind!==row.kind)return a
  if(f.drive||f.motion)return {...a,value:clip(row.value,a.min,a.max)}
  if(a.fit||row.fit){
   if(!a.fit||!row.fit)return a
   return {...a,p:row.p.slice(),rot:row.rot.slice(),s:row.s.slice(),hide:row.hide,fit:row.fit}
  }
  return {...a,p:row.p.slice(),rot:row.rot.slice(),s:row.s.slice(),hide:row.hide,value:clip(row.value,a.min,a.max)}
 })}
}
export const local=p=>{
 const q=new T.Quaternion().setFromEuler(new T.Euler(...p.rot.map(x=>x*D)))
 const m=new T.Matrix4().compose(vec(p.p),q,vec([1,1,1]))
 if(p.kind==='slide')m.multiply(new T.Matrix4().makeTranslation(...unit(p.axis).multiplyScalar(p.value/100).toArray()))
 if(p.kind==='hinge'){
  const c=vec(p.origin)
  m.multiply(new T.Matrix4().makeTranslation(...c.toArray()))
   .multiply(new T.Matrix4().makeRotationAxis(unit(p.axis),p.value*D))
   .multiply(new T.Matrix4().makeTranslation(...c.negate().toArray()))
 }
 return m.scale(vec(p.s))
}
// A mate has an orthonormal frame. Stretching the carrier changes the
// location of its contact point, never the shape of a moving part or the
// distance of a commanded slide. Unversioned nodes retain their saved frame.
export const sizes=m=>new T.Vector3().setFromMatrixScale(m)
export function rigidFrame(m){
 const pos=new T.Vector3(),scale=new T.Vector3(),rot=new T.Quaternion()
 m.decompose(pos,rot,scale)
 return new T.Matrix4().compose(pos,rot.normalize(),vec([1,1,1]))
}
export function carrierFrame(m,q){
 if(!q.atScale)return m.clone()
 const w=rigidFrame(m)
 if(q.touch){
  const diff=sizes(m).divide(vec(q.atScale)).subScalar(1).multiply(vec(q.touch))
  w.multiply(new T.Matrix4().makeTranslation(...diff.toArray()))
 }
 return w
}
export const scaledBox=(b,s)=>b.clone().applyMatrix4(new T.Matrix4().makeScale(...s))
export function matrices(parts,explode=0){
 const m=new Map(),seen=new Set(),a=new Map(parts.map(p=>[p.id,p]))
 const pick=q=>{
  if(m.has(q.id))return m.get(q.id)
  if(seen.has(q.id))throw Error('配合不能首尾成环')
  seen.add(q.id)
  const parent=a.get(q.parent)
  if(q.fit&&parent){
   const {base,local:relative}=solve(pick(parent),q.s,q.fit)
   const result=base.multiply(relative)
   m.set(q.id,result)
   return result
  }
  const m0=parent?carrierFrame(pick(parent),q):new T.Matrix4()
  m0.multiply(local(q));m.set(q.id,m0)
  return m0
 }
 parts.forEach(pick)
 if(explode>0)for(const q of parts){
  let delta=vec(q.spread)
  if(!delta.lengthSq()&&q.sub)delta=vec(a.get(q.parent)?.spread||empty())
  if(!delta.lengthSq()&&!q.sec){const i=parts.indexOf(q);delta.set(.15*Math.cos(2.4*i),.06*(i%3),.15*Math.sin(2.4*i))}
  const t=m.get(q.id)
  t.setPosition(new T.Vector3().setFromMatrixPosition(t).addScaledVector(delta,explode))
 }
 return m
}
export function decompose(m){
 const p=new T.Vector3(),s=p.clone(),q=new T.Quaternion()
 m.decompose(p,q,s);const e=new T.Euler().setFromQuaternion(q)
 return {p:vc(p),s:vc(s),rot:[e.x,e.y,e.z].map(n=>trunc(n/D))}
}
export function down(parts,id){
 const result=new Set([id])
 for(let i=0;i<parts.length;i++)for(const p of parts)if(p.parent&&result.has(p.parent))result.add(p.id)
 return result
}
export function showPart(parts,q,lone=''){
 if(lone)return q.id===lone
 for(let i=0;q&&i<=parts.length;i++){
  if(q.hide)return false
  q=q.parent&&parts.find(p=>p.id===q.parent)
 }
 return true
}
export function rebase(parts,q,parent='',kind='free'){
 if(down(parts,q.id).has(parent))throw Error('请选择子树以外的基件')
 const m=matrices(parts)
 const t=parent?rigidFrame(m.get(parent)).invert():new T.Matrix4()
 const atScale=parent?sizes(m.get(parent)).toArray():undefined
 return {...q,...decompose(t.multiply(m.get(q.id))),kind,parent,atScale,touch:undefined,device:undefined,fit:undefined,value:0,origin:empty(),min:kind==='slide'?0:-90,max:kind==='slide'?35:90}
}
export function align(parts,subject,base,slot,srcBox,hostBox,gap=0){
 if(!base||subject.id===base.id||down(parts,subject.id).has(base.id))throw Error('需要独立基件')
 const q=rebase(parts,subject,base.id,'fixed')
 q.rot=empty()
 const src=scaledBox(srcBox,q.s)
 hostBox=scaledBox(hostBox,q.atScale)
 const touch=hostBox.getCenter(new T.Vector3())
 const p=touch.clone().sub(src.getCenter(new T.Vector3()))
 const side={above:['y',1],below:['y',-1],right:['x',1],left:['x',-1],front:['z',1],back:['z',-1]}[slot]
 if(side){let [k,sign]=side;touch[k]=sign>0?hostBox.max[k]:hostBox.min[k];p[k]=(sign>0?hostBox.max[k]-src.min[k]:hostBox.min[k]-src.max[k])+sign*gap*.01}
 if(slot==='axis'){
  touch.y=hostBox.max.y
  p.y=hostBox.max.y-src.min.y+gap*.01
  q.kind='slide';q.min=-25;q.max=35;q.axis='Y'
 }
 q.touch=vc(touch)
 q.p=vc(p);q.origin=vc(src.getCenter(new T.Vector3()))
 return q
}
const str=k=>typeof k==='string'&&k.length<=128
const number=n=>Number.isFinite(n)&&Math.abs(n)<=10000
const arr=a=>Array.isArray(a)&&a.length===3&&a.every(number)
const tf=q=>q&&arr(q.p)&&arr(q.rot)&&arr(q.s)&&q.s.every(v=>v>0&&v<=100)&&number(q.value)&&typeof q.hide==='boolean'
export function ensure(d){
 if(d?.format!=='scene.item/1'||!Array.isArray(d.parts)||d.parts.length>150||!str(d.name)||!Array.isArray(d.poses)||d.poses.length>60)throw Error('请选择有效的实物配方')
 const ids=new Set()
 for(const p of d.parts){
  if(!tf(p)||!arr(p.origin)||!arr(p.spread)||!str(p.name)||!str(p.id)||!/^[a-zA-Z0-9_-]{1,80}$/.test(p.id)||own(Object.prototype,p.id)||ids.has(p.id)||!own(modes,p.kind)||!['X','Y','Z'].includes(p.axis)||!number(p.min)||!number(p.max)||p.max<p.min||p.min>p.value||p.max<p.value)throw Error('零件位置或配合无效')
  if(!str(p.source)||!str(p.sec)||!str(p.sub)||!str(p.parent)||!p.palette||Object.entries(p.palette).some(([k,v])=>!own(paints,k)||!own(paints,v)))throw Error('未知的部件或材料')
  if(!own(kits,p.source)&&!own(primitiveNames,p.source)&&!p.source.startsWith('lib:'))throw Error('缺少装配来源')
  if(p.atScale&&(!arr(p.atScale)||p.atScale.some(s=>s<=0))||p.touch&&!arr(p.touch))throw Error('无效的基件比例或接触点')
  if(p.device&&(!p.parent||!str(p.device.rig)||!number(p.device.gauge)||!number(p.device.gap)||(p.device.pocket!==undefined&&typeof p.device.pocket!=='boolean')||typeof p.device.off!=='boolean'))throw Error('连接件参数无效')
  checkFit(p)
  ids.add(p.id)
 }
 if(d.parts.some(p=>p.parent&&!ids.has(p.parent)))throw Error('基件缺失')
 matrices(d.parts)
 if(d.poses.some(f=>!str(f.name)||!f.values||Object.values(f.values).some(q=>!tf(q))))throw Error('位置记录有误')
 for(const x of d.poses)for(const [id,t]of Object.entries(x.values))if(t?.fit)checkFit({...t,id})
 return d
}
