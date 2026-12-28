// Local drawing coordinates are measured in radii of the new fitting. The two
// seat directions are independent. One follows the parent, one the moving arm.
export const choices=[
 {key:'bearing',label:'机械轴承',tag:'双耳座 · 锁圈',hint:'轴座固定在父件上。转动时看青铜锁圈与子件的止动片是否仍咬合。'},
 {key:'arthrodial',label:'甲壳节间膜',tag:'双甲缘 · 环形膜',hint:'前后甲缘夹住同一圈膜。内弯侧收褶，外弯侧展开。剖开可看内部牵拉束。'},
 {key:'carapace',label:'叠片护甲',tag:'硬甲 · 覆片',hint:'三片甲沿活动方向逐层覆盖。试转后检查甲尖是否扎入相邻壳片。'},
 {key:'sinew',label:'肌腱束',tag:'腱索 · 软骨',hint:'肌腱跨过两端附着点。转动时看外侧张力和内侧褶皱，避开反折。'},
 {key:'symbiote',label:'寄生组织',tag:'管束 · 发光囊',hint:'附着管沿关节两端生长。调节囊体的遮盖程度，别让亮点盖住张口方向。'}
]
export const titleOf=(k)=>choices.find(p=>p.key===k)?.label||'空接口'
const pi=Math.PI,deg=pi/180,{cos,sin,hypot,atan2,min,max}=Math
const ang=a=>[cos(a),sin(a)],rot=([x,y],a)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)]
const add=(p,q)=>[p[0]+q[0],p[1]+q[1]],sub=(p,q)=>[p[0]-q[0],p[1]-q[1]],mul=(p,k)=>[p[0]*k,p[1]*k]
const mix=(p,q,t)=>add(mul(p,1-t),mul(q,t)),axis=(a,u,v=0)=>rot([u,v],a)
const wrap=a=>atan2(sin(a),cos(a)),O=[0,0]
const sample=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/(n-1),i))
const circle=(p,x,y=x,a=0,n=32)=>sample(n,t=>add(p,axis(a,x*cos(2*pi*t*(n-1)/n),y*sin(2*pi*t*(n-1)/n))))
const arc=(p,r,a,b,n=20)=>sample(n,t=>add(p,axis(a+(b-a)*t,r)))
const local=(p,a,pts)=>pts.map(q=>add(p,rot(q,a)))
const curve=(p,x,y,q,n=17)=>sample(n,t=>add(add(mul(p,(1-t)**3),mul(x,3*t*(1-t)**2)),add(mul(y,3*(1-t)*t*t),mul(q,t**3))))
const perp=(ps,i)=>{
 const d=sub(ps[min(ps.length-1,i+1)],ps[max(0,i-1)]),len=hypot(...d)||.01
 return [-d[1]/len,d[0]/len]
}
const strip=(ps,w)=>{
 const offsets=ps.map((p,i)=>mul(perp(ps,i),typeof w==='number'?w:w(i/(ps.length-1))))
 return [...ps.map((p,i)=>add(p,offsets[i])),...ps.map((p,i)=>sub(p,offsets[i])).reverse()]
}
const scale=5.6 // local square covers all lobes and valve horns
export const boxR=scale
export function pattern(f,parentAngle,armAngle){
 const mir=f.mirror?-1:1,a=mir*parentAngle,b=mir*armAngle
 const pts=[],lines=[],facets=[],span=f.reach,D=f.detail,L=1.52*span
 const pack=path=>path.flatMap(v=>v.map((n,i)=>+(.5+n*(i?mir:1)/scale).toFixed(6)))
 // Every panel is clipped to the shared base. A panel lift feeds the normal pass.
 function panel(path,mat,value,lift=0,role='front',outline=false){
  const q=pack(path)
  if(outline)pts.push(q)
  facets.push({pts:q,role,mat,value,lift})
 }
 const base=(q,m='ink',v=-36,h=-.035)=>panel(q,m,v,h,'front',true)
 const line=q=>lines.push(pack(q))
 function bolt(pt,r,phi=0,bright='brass'){
  panel(circle(pt,r,r,phi,10),'ink',-50,-.03,'inset')
  panel(circle(pt,r*.70,r*.70,phi,6),bright,34,.066,'trim')
  if(D>1)line(local(pt,phi,[[-r*.45,0],[r*.45,0]]))
 }
 // A continuous membrane joins the ends. Additional sweeps are different for each family.
 const A=axis(a,L),B=axis(b,L),aa=axis(a,.45),bb=axis(b,.45)
 const bend=wrap(b-a-pi),middle=a+pi+bend*.5
 const spine=curve(A,aa,bb,B,23)
 if(f.type==='bearing'){
  for(const [i,d]of [a,b].entries()){
   const k=i?.82:1,q=(ps)=>local(O,d,ps.map(([u,v])=>[u*span,v*k]))
   base(q([[.12,-.51],[1.10,-.49],[1.62,-.32],[1.78,-.18],[1.78,.18],[1.62,.32],[1.10,.49],[.12,.51]]))
   panel(q([[.28,-.46],[1.08,-.43],[1.59,-.26],[1.7,0],[1.59,.26],[1.08,.43],[.28,.46]]),i?'rust':'steel',-2,.042)
   panel(q([[.66,-.29],[1.1,-.25],[1.43,-.2],[1.43,.2],[1.1,.25],[.66,.29]]),'ink',-36,-.028,'inset')
   panel(q([[.79,-.17],[1.4,-.15],[1.43,.15],[.79,.17]]),'steel',17,.036,'trim')
   panel(q([[1.03,-.425],[1.14,-.385],[1.14,.385],[1.03,.425]]),'brass',27,.08)
   bolt(axis(d,1.52*span),.115,d,'wall')
  }
  // Split flange. The outer dogs point to the fixed yoke, the key indexes the moving side.
  base(circle(O,1,1,a,16))
  panel(circle(O,.946,.946,a,16),'steel',4,.038)
  panel(circle(O,.812),'ink',-48,-.03,'inset')
  panel(circle(O,.726),'brass',24,.078,'trim')
  panel(circle(O,.588),'ink',-44,-.035,'inset')
  panel(circle(O,.518,.518,b,12),'steel',5,.041)
  for(let k=0;k<4;k++){
   const t=a+k*pi/2+.41
   bolt(axis(t,.874),.088,t,'steel')
   if(D>0)line(arc(O,.65,t+.19,t+1.07,9))
   if(D>=2)for(let j=1;j<=3;j++)line([axis(t+.19*j,.772),axis(t+.19*j,.812)])
  }
  panel(local(O,b,[[.2,-.114],[.62,-.114],[.8,0],[.62,.114],[.2,.114]]),'wall',45,.113,'trim')
  panel(circle(O,.345,.345,b,6),'ink',-35,-.02,'inset')
  panel(circle(O,.258,.258,b,6),'brass',18,.09)
  panel(circle(O,.114,.114,b,6),'ink',-47,-.036,'inset')
  if(D>0)line(arc(O,.445,b+.51,b+5.76,23))
 }else if(f.type==='carapace'){
  base(strip(spine,t=>.32+.39*sin(t*pi)))
  base(circle(O,.98,.84,middle))
  for(const d of [a,b]){
   const cuff=local(O,d,[[.35,-.42],[L*.88,-.51],[L+.26,-.29],[L+.37,0],[L+.26,.29],[L*.88,.51],[.35,.42]])
   base(cuff,'glass',-22,-.035)
   for(let j=0;j<3;j++){
    const p=axis(d,L-.08-.14*j)
    panel(local(p,d,[[.02,-.38],[.105,-.3],[.125,.12],[.02,.38],[-.066,.29],[.02,-.16]]),'steel',-4,.024)
   }
  }
  for(let i=0;i<3;i++){
   const u=i*.56-.55,phi=middle+(i-1)*bend*.23
   const p=axis(middle,u*span,(i-1)*.068),w=i===1?1:.84
   const q=ps=>local(p,phi,ps.map(([x,y])=>[x*w,y*w]))
   const scute=q([[-.56,-.23],[-.48,-.65],[-.05,-.91],[.37,-.73],[.61,-.37],[.85,-.1],[.66,.12],[.62,.49],[.38,.72],[-.14,.87],[-.54,.49]])
   base(scute)
   panel(q([[-.5,-.16],[-.40,-.57],[-.03,-.82],[.34,-.65],[.53,-.31],[.74,-.10],[.56,.17],[.49,.45],[.3,.64],[-.14,.76],[-.45,.42]]),i===0?'rust':i===1?'steel':'wall',i*9+1,.05+i*.018)
   panel(q([[-.42,-.53],[-.02,-.81],[.29,-.64],[.49,-.36],[.02,-.56]]),'wall',21,.09,'trim')
   panel(q([[-.4,.07],[.31,-.21],[.73,-.1],[.26,.03],[-.19,.17]]),i===2?'brass':'wall',23,.116)
   if(D>0)line(q([[-.34,.42],[-.10,.58],[.2,.49],[.38,.29]]))
   if(D>1)for(let j=0;j<3;j++)line(q([[-.27+.10*j,-.32],[.06+.06*j,-.18]]))
  }
 }else{throw Error('软组织必须使用双端固定和连续外皮')}
 return {pts,facets,lines}
}
export function thumb(type){
 return pattern({type,reach:1,detail:1,mirror:false},3.43,.39)
}
