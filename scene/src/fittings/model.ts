import {choices,pattern,titleOf,boxR} from './profiles'
import {organic,tissue,validEnds,flipEnds} from './tissue'
const R=Math.PI/180
const {cos,sin,hypot,abs,min,max,round,atan2}=Math
export const rad=(d)=>d*R
const deg=t=>t/R
export const wrapDeg=t=>+(((t%360+540)%360)-180).toFixed(3)
const cap=(n,l,h,def=1)=>Number.isFinite(n)?max(l,min(h,n)):def
export const near=(v,n=6)=>Number(v.toFixed(n))
const spin=([x,y],t)=>[x*cos(t)-y*sin(t),x*sin(t)+y*cos(t)]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]]
const plus=(a,b)=>[a[0]+b[0],a[1]+b[1]]
const origin=s=>[s.cx,s.cy]
const base=s=>min(s.w,s.h)
const aim=([x,y])=>deg(atan2(y,x))
const span=(s,p)=>hypot(s.cx-p[0],s.cy-p[1])
export const globalPoint=(s,q)=>plus(origin(s),spin([(q[0]-.5)*s.w,(q[1]-.5)*s.h],rad(s.rot)))
const socket=(s,p)=>spin(sub(p,origin(s)),-rad(s.rot)).map((x,i)=>near(x/(i?s.h:s.w)+.5,7))
export const hingePoint=s=>globalPoint(s,s.joint.pin)
const approved=v=>typeof v==='string'&&choices.some(o=>o.key===v)
export const isFit=s=>s?.fit?.v===1&&approved(s.fit.type)
export const mountOf=(ss,t)=>ss.find(x=>isFit(x)&&x.joint?.to===t.id)
export function recommend(s,p){
 const v=[s.name,p?.name,s.forge?.kind,p?.forge?.kind].join(' ')
 if(/螯|钳|甲壳|虾|蟹|足节|步足|甲肢/.test(s.name))return 'arthrodial'
 if(/钳|闸|液压|腕|螺|杠|机械|刃|轴|轴承|臂|栓|bearing|strut|车|门/.test(v))return 'bearing'
 if(/寄|囊|诱|须|颚|毒|触|索|浮|bead|bladder|菌/.test(v))return 'symbiote'
 if(/翼|膜|鳍|肌|尾|鳃|帆|腱|membrane/.test(v))return 'sinew'
 return 'carapace'
}
export function cleanFit(opt){
 return {v:1,type:approved(opt.type)?opt.type:'bearing',scale:cap(opt.scale,.46,1.75),reach:cap(opt.reach,.68,1.24),
   detail:round(cap(opt.detail,0,2,1)),direction:cap(opt.direction,-130,130,0),seat:cap(opt.seat,-360,360,0),
   ...(opt.type==='arthrodial'?{gap:cap(opt.gap,.34,.78,.52)}:{}),
   peel:!!opt.peel,tension:cap(opt.tension,0,1,.5),...(validEnds(opt.ends)?{ends:opt.ends}:{}),
   tip:cap(opt.tip,-360,360,0),ratio:cap(opt.ratio,.04,1.5,.41),mirror:!!opt.mirror,under:!!opt.under}
}
export function propose(ss,s,p,type=null){
 const at=hingePoint(s),pin=span(p,at),axis=pin>base(p)*.08?aim(sub(origin(p),at)):p.rot-180
 const kids=ss.filter(v=>v.joint?.to===s.id&&!isFit(v)&&!v.cut&&span(v,at)>base(s)*.4)
 let to=aim(sub(origin(s),at))
 if(span(s,at)<base(s)*.34){
  const out=kids.map(v=>sub(origin(v),at)).reduce(plus,[0,0])
  to=hypot(...out)>base(s)*.38?aim(out):axis+180
 }
 if(abs(wrapDeg(to-axis))<32)to=axis+180
 let r=min(base(s)*.56,base(p)*.55,Math.sqrt(base(s)*base(p))*.37)
 for(let v of ss)if(v.joint?.to===s.id&&v.forge?.kind==='bearing'&&span(v,at)<v.w*.10)r=max(r,min(base(s)*.64,base(v)*.553))
 return cleanFit({type:type||recommend(s,p),seat:wrapDeg(axis-p.rot),tip:wrapDeg(to-s.rot),ratio:near(r/base(s)),detail:1})
}
export function mirrorFit(v){return cleanFit({...v,ends:flipEnds(v.ends),mirror:!v.mirror,seat:wrapDeg(180-v.seat),tip:wrapDeg(180-v.tip),direction:-v.direction})}
export const radius=(s,f)=>min(2400,max(.45,base(s)*f.ratio*f.scale))
export function build(s,p,f,id){
 f=cleanFit(f)
 if(!s.joint||s.joint.to!==p.id)throw Error('先在接收件与子件之间建立一个关节')
 const r=radius(s,f),soft=organic(f.type)?tissue(s,p,f):null,wide=soft?.size||near(r*boxR,3),pt=hingePoint(s)
 if(soft){f.ends=soft.ends;f.under=false}
 const a=rad(p.rot+f.seat-s.rot),b=rad(f.tip+f.direction)
 const g=soft?soft.visible:pattern(f,a,b)
 return {id,name:titleOf(f.type)+' · '+s.name.slice(0,25),fit:f,
  forge:{kind:'coupler',skin:f.type},mat:soft?f.type==='sinew'?'rust':f.type==='arthrodial'?'steel':'glass':'ink',face:'front',cut:false,v:-3,line:1,
  ...(soft?{web:soft.web}:{}),
  cx:near(pt[0],2),cy:near(pt[1],2),rot:s.rot,w:wide,h:wide,ports:{hub:[.5,.5],plug:[.5,.5]},socket:[.5,.5],
  joint:{to:s.id,at:s.joint.pin.slice(),pin:[.5,.5],turn:0,rw:near(wide/s.w,7),rh:near(wide/s.h,7)},...g}
}
// Baked geometry survives detachment. Only live fittings are regenerated.
export function freeze(v){
 const {fit,reclaim,...other}=v
 return other
}
export function refit(shapes){
 if(!shapes.some(isFit))return shapes
 const by=new Map(shapes.map(s=>[s.id,s]))
 return shapes.map(v=>{
  if(!isFit(v))return v
  const s=by.get(v.joint?.to),p=by.get(s?.joint?.to)
  if(!s||!p||isFit(s)||isFit(p))return freeze(v)
  const shape=build(s,p,v.fit,v.id)
  return {...shape,...(v.reclaim?{reclaim:v.reclaim}:{}),...(v.strokes?{strokes:v.strokes}:{}),...(v.edits?{edits:v.edits}:{}),line:v.line??1}
 })
}
export function ringPath(s){
 const co=cos(rad(s.rot)),sn=sin(rad(s.rot))
 return s.pts.map(pts=>{
  let p=[]
  for(let j=0;j<pts.length;j+=2){
   let x=(pts[j]-.5)*s.w,y=(pts[j+1]-.5)*s.h
   p.push(s.cx+x*co-y*sn,s.cy+y*co+x*sn)
  }
  return p
 })
}
export const bounds=curves=>{
 let x=Infinity,y=Infinity,u=-Infinity,v=-Infinity
 for(let p of curves)for(let i=0;i<p.length;i+=2){x=min(x,p[i]);y=min(y,p[i+1]);u=max(u,p[i]);v=max(v,p[i+1])}
 return {x,y,u,v}
}
function dist2(x,y,ax,ay,bx,by){
 const u=bx-ax,v=by-ay
 const t=min(1,max(0,((x-ax)*u+(y-ay)*v)/(u*u+v*v||1)))
 return (x-ax-u*t)**2+(y-ay-v*t)**2
}
function room(paths,x,y){
 let best=-Infinity
 for(let q of paths){
  let d=Infinity,inside=false
  for(let i=0,j=q.length-2;i<q.length;j=i,i+=2){
   let a=q[j],b=q[j+1],u=q[i],v=q[i+1]
   if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)inside=!inside
   d=min(d,dist2(x,y,a,b,u,v))
  }
  best=max(best,(inside?1:-1)*Math.sqrt(d))
 }
 return best
}
export function contact(p,s,point=hingePoint(s)){
 const a=ringPath(p),b=ringPath(s),ra=room(a,...point),rb=room(b,...point)
 return {parent:ra,arm:rb,both:min(ra,rb),point}
}
// Maximise material around a hinge while biasing the result towards its old location.
// Moves both local pins, never changes the pose of either silhouette.
export function findSeat(p,s){
 const origin=hingePoint(s),a=ringPath(p),b=ringPath(s),u=bounds(a),v=bounds(b)
 let x=max(u.x,v.x),y=max(u.y,v.y),w=min(u.u,v.u)-x,h=min(u.v,v.v)-y
 if(!(w>0&&h>0))return null
 let best=null,value=-Infinity
 const score=(x,y)=>{
  let r=room(a,x,y)
  if(r<0)return
  r=min(r,room(b,x,y))
  if(r<0)return
  const penalty=hypot(x-origin[0],y-origin[1])*.24
  if(r-penalty>value){value=r-penalty;best={point:[near(x,3),near(y,3)],depth:r}}
 }
 score(...origin)
 for(const n of [22,8,6]){
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)score(x+(i+.5)*w/n,y+(j+.5)*h/n)
  if(!best)break
  w*=2.8/n;h*=2.8/n;x=best.point[0]-w*.5;y=best.point[1]-h*.5
 }
 return best
}
export function bindAt(s,p,point){
 if(!point||!point.every(Number.isFinite))return s
 return {...s,joint:{...s.joint,pin:socket(s,point),at:socket(p,point)}}
}
export function drawBox(p,s,f,mag=1){
 const point=hingePoint(s),r=radius(s,f)
 const size=max(45,min(2400,max(r*6.7,min(base(s),base(p))*2)/mag))
 return {x:point[0]-size/2,y:point[1]-size/2,size}
}
export function icon(type){
 const hit=choices.find(v=>v.key===type)||choices[0]
 return pattern({type:hit.key,reach:1,detail:0,mirror:false},Math.PI+.29,.55)
}
