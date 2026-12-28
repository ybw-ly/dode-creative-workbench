// A picked feature is stored in unscaled part coordinates. Never persist screen
// pixels, a renderer UUID, or the position of the temporarily separated view.
import * as T from 'three'
const rad=Math.PI/180
const vec=a=>new T.Vector3().fromArray(a)
const unit=(x,y,z)=>new T.Vector3(x,y,z)
const limit=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const EPS=1e-10
export const types={flush:'重合',coax:'同轴',parallel:'平行',square:'垂直',angle:'指定夹角'}
export function allowed(kind,a,b){
 if(!a||!b)return true
 if(kind==='coax')return a.kind==='axis'&&b.kind==='axis'
 return kind!=='flush'||a.kind!=='axis'||b.kind!=='axis'
}
export function perpendicular(n){
 const v=Math.abs(n.x)<.8?unit(1,0,0):unit(0,0,1)
 return v.projectOnPlane(n).normalize()
}
function tangent(t,n){
 const a=t.clone().projectOnPlane(n)
 return a.lengthSq()>EPS?a.normalize():perpendicular(n)
}
export function worldFeature(f,m,mode='center'){
 if(!m||!f)throw Error('找不到已选的部件，请重新选取。')
 const n=vec(f.n)
 if(f.kind==='face')n.applyNormalMatrix(new T.Matrix3().getNormalMatrix(m))
 else n.transformDirection(m)
 const u=tangent(vec(f.u).transformDirection(m),n)
 const v=n.clone().cross(u).normalize()
 const pt=mode==='hit'?f.hit:mode==='far'&&f.far?f.far:mode==='near'&&f.near?f.near:f.o
 const p=vec(pt).applyMatrix4(m)
 return {p,n,u,v}
}
const frame=(m)=>{
 const t=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3()
 m.decompose(t,q,s)
 return new T.Matrix4().compose(t,q.normalize(),unit(1,1,1))
}
export function startingPose(parent,move){
 const local=frame(parent).invert().multiply(move)
 const t=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3()
 local.decompose(t,q,s)
 return {seed:{p:t.toArray(),q:q.normalize().toArray()},scale:s.toArray()}
}
export const defaults=type=>({type,flip:false,angle:45,azimuth:0,roll:0,distance:0,x:0,y:0,
 place:type==='flush'?'center':type==='coax'?'near':'stay'})
export function ruleOf(a,b){
 return a.kind==='axis'&&b.kind==='axis'?'coax':a.kind===b.kind?'flush':'square'
}
// The picked targets define a direction, a pivot and the remaining free travel.
// The saved seed is always reused, including when the panel is reopened.
export function solve(parent,scale,def){
 const {a,b,seed,rule:r}=def
 if(!allowed(r.type,a,b))throw Error('同轴需要两根轴。请在两个零件上分别选轴。')
 const base=frame(parent),as=base.clone().invert().multiply(parent)
 const R=new T.Quaternion().fromArray(seed.q).normalize()
 const initial=new T.Matrix4().compose(vec(seed.p),R,vec(scale))
 const A=worldFeature(a,as,r.place),B=worldFeature(b,initial,r.place)
 const n=A.n, u=A.u,v=A.v, opposite=r.flip?-1:1
 const mixed=a.kind!==b.kind, contact=r.type==='flush', coax=r.type==='coax'
 const hold=r.place==='stay', oriented=!contact&&!coax
 const goal=oriented?(r.type==='parallel'?0:r.type==='square'?90:r.angle):0
 const angle=mixed?90-goal:goal
 // An opposed pair of face normals seats solids on opposite sides. For an
 // axis the same convention applies to the selected ends. An explicit flip
 // chooses the other solution. Directional constraints keep the moving anchor.
 const t=B.n.clone().projectOnPlane(n)
 if(t.lengthSq()<EPS)t.copy(u)
 t.normalize().applyAxisAngle(n,r.azimuth*rad)
 const dest=n.clone().multiplyScalar(Math.cos(angle*rad)).addScaledVector(t,Math.sin(angle*rad)).normalize()
 if(!mixed){
  if(contact||coax)dest.multiplyScalar(-opposite)
  else if(r.type==='parallel')dest.multiplyScalar(opposite)
  else if(r.flip)dest.addScaledVector(t,-2*Math.sin(angle*rad)).normalize()
 }else dest.multiplyScalar(opposite)
 const align=new T.Quaternion()
 if(B.n.dot(dest)<-1+1e-12)align.setFromAxisAngle(B.u,Math.PI)
 else align.setFromUnitVectors(B.n,dest)
 const q=align.multiply(R).premultiply(new T.Quaternion().setFromAxisAngle(dest,r.roll*rad)).normalize()
 const target=A.p.clone()
 const shift=n.clone()
 if(mixed&&a.kind==='axis'&&contact)shift.copy(dest)
 if(hold){
  if(oriented)target.copy(B.p)
  else if(coax)target.addScaledVector(n,B.p.clone().sub(A.p).dot(n))
  else target.copy(B.p).addScaledVector(shift,A.p.clone().sub(B.p).dot(shift))
 }
 if(!coax&&!mixed&&r.place!=='stay'){
  target.addScaledVector(u,r.x*.001).addScaledVector(v,r.y*.001)
 }
 // A positive offset is in millimetres along the base reference, except for
 // the line-in-plane case, where the plane normal is the placement direction.
 target.addScaledVector(shift,r.distance*.001)
 const pivot=B.p.clone().sub(vec(seed.p)).applyQuaternion(new T.Quaternion().fromArray(seed.q).normalize().invert())
 const p=target.clone().sub(pivot.applyQuaternion(q))
 const local=new T.Matrix4().compose(p,q,vec(scale))
 if(def.stop){
  const {a:sa,b:sb}=def.stop
  const surface=worldFeature(sa,as),moving=worldFeature(sb,local)
  const tilt=w=>Math.acos(limit(Math.abs(w.dot(n)),0,1))/rad
  const pinned=def.stop.point
  const ta=tilt(surface.n),tb=tilt(moving.n)
  if(ta>.01||!pinned&&tb>.01){
   const which=ta>.01?'A₂':'B₂',off=ta>.01?ta:tb
   throw Error(which+' 偏斜 '+Number(off.toFixed(3))+'°。'+(coax?'端面须垂直于轴。重选端面或移除第二组。':'孔轴须垂直于贴合面。重选孔轴或移除第二组。'))
  }
  const d=surface.p.clone().sub(pinned?vec(pinned.p).applyMatrix4(local):moving.p)
  if(coax)p.addScaledVector(n,d.dot(surface.n)/n.dot(surface.n)+r.distance*.001)
  else p.add(d.projectOnPlane(n))
  local.setPosition(p)
 }
 return {local,base,p,q,target}
}
export function measure(parent,m,def){
 const {a,b,rule:r}=def
 const f=worldFeature(a,parent,r.place),g=worldFeature(b,m,r.place)
 const delta=g.p.clone().sub(f.p)
 const same=a.kind===b.kind
 const angle=f.n.angleTo(g.n)/rad
 const kind=r.type
 const mixed=a.kind==='face'?f:g
 const signed=delta.dot(same?f.n:mixed.n)*1000
 const side=delta.clone().projectOnPlane(f.n).length()*1000
 const actual=same?angle:Math.abs(90-angle)
 const result={actual,side,signed,distance:delta.length()*1000,angle}
 if(def.stop){
  const A=worldFeature(def.stop.a,parent),B=worldFeature(def.stop.b,m)
  const pt=def.stop.point
  const d=(pt?vec(pt.p).applyMatrix4(m):B.p).clone().sub(A.p)
  result.second=kind==='coax'?d.dot(A.n)*1000:d.projectOnPlane(f.n).length()*1000
  result.tilt=Math.acos(limit(Math.abs(B.n.dot(f.n)),0,1))/rad
 }
 return result
}
const safeNum=(n,max=100000)=>Number.isFinite(n)&&Math.abs(n)<=max
const triple=a=>Array.isArray(a)&&a.length===3&&a.every(v=>safeNum(v))
const normal=a=>triple(a)&&Math.abs(vec(a).length()-1)<.001
const validReference=(f,id)=>f&&f.part===id&&['face','axis'].includes(f.kind)&&
 ['patch','facet','wall','circle','two','three','edge','localX','localY','localZ'].includes(f.via)&&
 triple(f.o)&&triple(f.hit)&&normal(f.n)&&normal(f.u)&&Math.abs(vec(f.n).dot(vec(f.u)))<.001&&
 [f.near,f.far,f.pick].every(x=>x===undefined||triple(x))&&
 [f.mesh,f.tri,f.count].every(x=>x===undefined||(Number.isInteger(x)&&x>=0&&x<=2000000))&&
 (f.radius===undefined||safeNum(f.radius)&&f.radius>0)&&
 (f.points===undefined||(Array.isArray(f.points)&&f.points.length<=3&&f.points.every(triple)))
export function checkFit(p){
 const d=p.fit
 if(!d)return
 const r=d.rule,seed=d.seed
 if(p.kind!=='fixed'||!p.parent||p.device||d.v!==1||!validReference(d.a,p.parent)||!validReference(d.b,p.id)||
  !r||!Object.prototype.hasOwnProperty.call(types,r.type)||!allowed(r.type,d.a,d.b)||
  typeof r.flip!=='boolean'||!safeNum(r.angle,180)||r.angle<0||(d.a.kind!==d.b.kind&&r.angle>90)||
  !safeNum(r.azimuth,360)||!safeNum(r.roll,360)||![r.distance,r.x,r.y].every(v=>safeNum(v,10000))||
  !['near','center','far','hit','stay'].includes(r.place)||!seed||!triple(seed.p)||
  !Array.isArray(seed.q)||seed.q.length!==4||!seed.q.every(v=>safeNum(v,1.00001))||Math.abs(Math.hypot(...seed.q)-1)>.0001)
  throw Error('几何配合数据不完整，请检查基件、方向与偏移量。')
 if(d.stop){
  const {a,b,point}=d.stop
  if(point&&(r.type!=='coax'||!triple(point.p)||!Number.isInteger(point.mesh)||point.mesh<0||!Number.isInteger(point.vertex)||point.vertex<0))throw Error('接触点数据无效。')
  if(!validReference(a,p.parent)||!validReference(b,p.id)||a.kind!==b.kind||!((r.type==='coax'&&a.kind==='face')||(r.type==='flush'&&a.kind==='axis'&&d.a.kind===d.b.kind)))
   throw Error('附加配合与当前面轴不符。')
 }
}
