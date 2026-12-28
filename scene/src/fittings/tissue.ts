// Dual insertion rig. Both attachments are local coordinates on the original
// solids. The hinge controls curvature, not the endpoints of the tissue.
const {cos,sin,atan2,hypot,abs,min,max,pow,sqrt,round,PI,exp}=Math,R=PI/180
const rot=([x,y],a)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)]
const plus=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],mul=(a,k)=>[a[0]*k,a[1]*k]
const mix=(a,b,t)=>plus(mul(a,1-t),mul(b,t))
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]
const length=a=>hypot(a[0],a[1])
const dir=a=>mul(a,1/max(1e-7,length(a)))
const clamp=(v,l=0,h=1)=>max(l,min(h,v))
const near=v=>+v.toFixed(7),snap=p=>p.map(near)
const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))
const vec=a=>[cos(a),sin(a)]
const norm=([x,y])=>[-y,x]
const pos=s=>[s.cx,s.cy]
const world=(s,q)=>plus(pos(s),rot([(q[0]-.5)*s.w,(q[1]-.5)*s.h],s.rot*R))
const uv=(s,p)=>snap(rot(sub(p,pos(s)),-s.rot*R).map((x,i)=>x/(i?s.h:s.w)+.5))
const asPairs=(row,fn)=>Array.from({length:row.length/2},(_,i)=>fn([row[2*i],row[2*i+1]]))
export const organic=t=>t==='sinew'||t==='symbiote'||t==='arthrodial'
const validPoint=q=>Array.isArray(q)&&q.length===2&&q.every(k=>Number.isFinite(k)&&abs(k)<5)
export const validEnds=q=>q&&validPoint(q.root)&&validPoint(q.tip)&&['a','b','length'].every(k=>Number.isFinite(q[k])&&q[k]>0&&q[k]<50)
export function flipEnds(q){
 return validEnds(q)?{...q,root:[1-q.root[0],q.root[1]],tip:[1-q.tip[0],q.tip[1]]}:undefined
}
// Intersect the cross section with the actual cut silhouette, including an
// irregular page-derived outline. Reject a pair if its centre is in open air.
function sections(body,axis,pt){
 const x=norm(axis),intervals=[]
 for(const q of body.pts){
  const z=asPairs(q,p=>sub(world(body,p),pt))
  const hits=[]
  for(let i=0,j=z.length-1;i<z.length;j=i,i++){
   const a=z[j],b=z[i],y0=dot(a,axis),y1=dot(b,axis)
   if((y0>0)===(y1>0))continue
   hits.push(dot(mix(a,b,y0/(y0-y1)),x))
  }
  hits.sort((a,b)=>a-b)
  for(let i=0;i+1<hits.length;i+=2)intervals.push([hits[i],hits[i+1]])
 }
 return intervals
}
function reach(body,pivot,prefer,r,len,manual=null,avoid=[]){
 let best=null,score=-Infinity
 if(manual){
  const axis=dir(sub(manual,pivot))
  for(let [l,h]of sections(body,axis,manual)){
   if(l<0&&h>0&&length(sub(manual,pivot))>.20*r){
    const v=min(-l,h)
    if(v>score){score=v;best={point:manual,width:min(v,.85*r),depth:v}}
   }
  }
  return best
 }
 for(let a of [0,16,-16,32,-32,52,-52,80,-80,125,-125,180]){
  if(best&&score>.46*r&&abs(a)>32)break
  const d=vec(prefer+a*R)
  for(let j=0;j<=10;j++){
   const t=(1.03+.156*j)*len,at=plus(pivot,mul(d,t*r))
   for(let [u,v]of sections(body,d,at)){
    const c=(u+v)*.5,mid=clamp(c*.54,u*.83+v*.17,u*.17+v*.83)
    const w=min(v-mid,mid-u)
    const pick=plus(at,mul(norm(d),mid)),span=sub(pick,pivot),den=dot(span,span)||1
    let danger=0
    for(const eye of avoid){
     const s=clamp(dot(sub(pos(eye),pivot),span)/den)
     const delta=length(sub(pos(eye),plus(pivot,mul(span,s))))-max(eye.w,eye.h)*.53
     danger=max(danger,max(0,r*.97-delta)*2.8)
    }
    const f=min(w,.84*r)-.48*abs(c)-.32*r*abs(t-2.04*len)-r*abs(a)*.006-danger
    if(w>r*.02&&f>score){score=f;best={point:plus(at,mul(norm(d),mid)),width:min(w,.84*r),depth:w}}
   }
  }
 }
 if(!best){
  // A very thin part may not span a full sampling step.
  for(let path of body.pts)for(let q of asPairs(path,p=>world(body,p))){
   const point=mix(q,pos(body),.27)
   const t=reach(body,pivot,prefer,r,len,point)
   if(t&&t.depth>score){score=t.depth;best=t}
  }
 }
 return best
}
export function endpoints(p,s,f,manual={},strict=true,all=[]){
 const keep=all.filter(x=>!x.cut&&x!==s&&x!==p&&/眼|瞳|诱灯|目镜|视孔|灯罩|耳孔/.test(x.name))
 const pivot=world(s,s.joint.pin),r=min(s.w,s.h)*f.ratio
 const a=reach(p,pivot,(p.rot+f.seat)*R,r,f.reach,manual.root,keep)
 const b=reach(s,pivot,(s.rot+f.tip+f.direction)*R,r,f.reach,manual.tip,keep)
 if(!a||!b){
  if(!strict)return null
  throw Error('附着点须落在对应肢段的实体里，并与转轴拉开。请改点或先调接收件。')
 }
 return {root:uv(p,a.point),tip:uv(s,b.point),a:near(a.width/r),b:near(b.width/r),
  length:near((length(sub(a.point,pivot))+length(sub(b.point,pivot)))/r)}
}
export function checkEnds(p,s,f){
 if(!validEnds(f.ends))return null
 const at=world(s,s.joint.pin)
 return [[p,f.ends.root],[s,f.ends.tip]].map(([body,q])=>{
  const u=world(body,q)
  const d=reach(body,at,0,min(s.w,s.h)*f.ratio,1,u)
  return {point:u,depth:d?d.depth:-1}
 })
}
function mesh(p,s,f){
 const pivot=world(s,s.joint.pin),r=min(s.w,s.h)*f.ratio
 const ends=validEnds(f.ends)?f.ends:endpoints(p,s,f)
 const A=world(p,ends.root),B=world(s,ends.tip)
 const a=sub(A,pivot),b=sub(B,pivot)
 if(min(length(a),length(b))<.08*r)throw Error('附着点距离转轴过近，请重新选点')
 const x=dir(mul(a,-1)),y=dir(b)
 const flex=atan2(cross(x,y),dot(x,y)),sign=flex>=0?1:-1
 const shell=f.type==='arthrodial',soft=f.type==='sinew'
 const n=shell?64:32,columns=shell?12:8,mag=clamp(f.scale,.46,1.75),tension=clamp(f.tension??.5)
 const rest=ends.length*r
 const count=shell?3:soft?4+f.detail:3+f.detail
 const rim=shell?round((1-(f.gap??.52))*n/2)/n:0
 const knots=[],grids=[],probes=[],weights=[]
 // The two end rows have weight 1 on their own bone. The transverse frames
 // interpolate their direction without collapse. The inside is clamped to
 // the local curvature radius and the outside carries the excess thickness.
 for(let j=0;j<=n;j++){
  const t=j/n,k=1-t,zone=sin(PI*t),u=zone**1.16,stiff=1.61+.29*tension
  const m0=k**stiff,m1=t**stiff
  const wt=m1/(m0+m1)
  // The shell is straight and rigid on both sides of the lip. Inside,
  // a tangent-matched quadratic span avoids infinite curvature at the seam.
  const span=1-2*rim,reach=(1-rim)**(.91+.34*tension)
  const basis=x=>x>1-rim?1-(1-x)*(1-reach)/rim:reach*clamp((x-rim)/span)**2
  const l0=shell?basis(k):m0,l1=shell?basis(t):m1
  const center=plus(pivot,shell?plus(mul(a,l0),mul(b,l1)):mul(mix(a,b,wt),m0+m1))
  const tangent=dir(plus(mul(a,shell?-clamp((k-rim)/span):-pow(k,stiff-1)),mul(b,shell?clamp((t-rim)/span):pow(t,stiff-1))))
  const normal=norm(tangent)
  const restHalf=((k*ends.a+t*ends.b)*.85)*r
  const fan=.38+.62*pow(clamp(min(t,k)*3.6),.7)
  // The two mineralised portions follow one segment each. The middle
  // annulus is the only flexible material. Its edge loops share vertices.
  const seam=min(t,k)-rim,phase=clamp((t-rim)/(1-rim*2))
  const ringR=r*(.745-.067*sin(PI*phase)+.109*exp(-1*(seam*34)**2))
  const width=shell?mag*(restHalf*.65*(1-clamp(min(t,k)/rim))+
   ringR*(.35+.65*clamp(min(t,k)/rim))):mag*(restHalf*(1-u)+r*(soft?.891:.81)*u)*fan
  knots.push({center,tangent,normal,width,t,k,u,zone})
  // Spread the weight across the entire exposed membrane. Excessive
  // concentration at its waist can invert a narrow, fully flexed ring.
  const w=shell?phase*(.72+.28*phase*(3-2*phase)):wt
  weights.push([near(1-w),near(w)])
 }
 let folded=0,minimum=1e6
 for(let i=0;i<=n;i++){
  const h=knots[i],{center:c,normal:N,width:w,t,zone:z}=h
  const left=knots[max(i-1,0)],right=knots[min(i+1,n)]
  const rho=length(sub(left.center,right.center))/max(.00001,length(sub(left.tangent,right.tangent)))
  const last=length(sub(left.center,c))/max(.00001,length(sub(left.tangent,h.tangent)))
  const after=length(sub(right.center,c))/max(.00001,length(sub(right.tangent,h.tangent)))
  const bound=shell?min(i?last:1e6,i<n?after:1e6,rho):rho
  const inside=min(w*.96,bound*(shell?.54:.73))
  let outside=w+(w-inside)*.38
  const bump=shell?0:soft?.065*sin(t*11+.7):.15*sin(PI*t*5+.3)**2
  outside*=1+z*bump
  // Signed distance from a bent centre line to the supporting hinge.
  const along=dot(sub(c,pivot),N)
  if(!shell&&abs(t-.5)<.365&&along*sign>0)outside=max(outside,min(r*1.44,abs(along)+r*.60*mag)*clamp(1.32-abs(t-.5)*2.6))
  h.sides=sign>0?[outside,inside]:[inside,outside]
  minimum=min(minimum,inside)
  const lateral=v=>mul(N,v*h.sides[v<0?0:1])
  const q=plus(c,lateral(-1)),v=plus(c,lateral(1))
  probes.push([q,c,v])
  grids.push(samples(columns,e=>{
   const b=e*2-1
   const w=b*(1+.024*z*sin(e*4*PI+t*12))
   return plus(c,lateral(w))
  }))
 }
 for(let i=0;i<n;i++)for(let k=0;k<columns;k++){
  const a=grids[i][k],b=grids[i+1][k],c=grids[i+1][k+1],d=grids[i][k+1]
  if(cross(sub(b,a),sub(c,a))<=0||cross(sub(c,a),sub(d,a))<=0)folded++
 }
 const path=(a,b)=>length(sub(a,b))
 const sideLen=k=>probes.slice(1).reduce((v,pts,i)=>v+path(probes[i][k],pts[k]),0)
 return {ends,A,B,pivot,r,count,rim,probes,knots,n,grids,weights,flex,sign,rest,folded,minimum,
  strain:[sideLen(0)/rest,sideLen(2)/rest],length:sideLen(1)}
}
function section(m,t,v){
 t=clamp(t);v=clamp(v,-1,1)
 const i=min(m.n-1,Math.floor(t*m.n)),f=t*m.n-i
 const n=v<0?0:2
 const pair=k=>mix(m.probes[k][1],m.probes[k][n],abs(v))
 return mix(pair(i),pair(i+1),f)
}
const oval=(m,u,v,w,h,n=16)=>samples(n-1,t=>section(m,u+w*cos(2*PI*t*(n-1)/n),v+h*sin(2*PI*t*(n-1)/n)))
export function tissue(s,p,f){
 const m=mesh(p,s,f),{n,r,count,knots,probes,sign,strain,grids,weights}=m,parasitic=f.type==='symbiote'
 // A real under-layer of continuous ribbons. Both ends and all skin rows are
 // derived from the same cage, including the compression side of the bend.
 const lower={pts:[],facets:[],lines:[]},skin={pts:[],facets:[],lines:[]}
 const extent=max(...grids.flat().map(q=>length(sub(q,m.pivot))))*2.12
 const size=near(min(14999,max(r*3,extent)))
 const loc=p=>snap(rot(sub(p,m.pivot),-s.rot*R).map(x=>.5+x/size))
 const pack=ps=>ps.flatMap(loc)
 const paint=(level,q,mat,value,lift=0,role='front')=>level.facets.push({pts:pack(q),role,mat,value,lift})
 const tube=(fn,width,lo=0,hi=1)=>{
  const edge=side=>samples(n,t=>{
   const u=lo+t*(hi-lo)
   return section(m,u,fn(u)+side*width(u))
  })
  return [...edge(-1),...edge(1).reverse()]
 }
 const fibres=[]
 const bendWeight=clamp(abs(m.flex)/PI*1.6)
 for(let i=0;i<count;i++){
  const offset=(i/(count-1)-.5)*1.29
  const k=parasitic?.061:.029
  const fn=t=>offset*(.79+.21*sin(PI*t))+k*sin(t*PI)*sin(i*1.3+8*t)
  const wide=t=>.634/count*(.64+.35*sin(PI*t)+.10*cos(2*PI*t+i))
  const q=tube(fn,wide),spine=samples(n,t=>section(m,t,fn(t)))
  lower.pts.push(pack(q))
  paint(lower,q,parasitic?'glass':(i%3===0?'wall':'rust'),-3,.044)
  paint(lower,tube(fn,t=>wide(t)*.45,.018,.982),parasitic?(i%2?'glass':'lamp'):'wall',22,.076,'trim')
  lower.lines.push(pack(spine))
  fibres.push(pack(spine))
  if(!m.rim&&i>0&&i<count-1){
   const lo=.075+.023*(i%3),hi=.943-.018*((i+1)%3)
   // Subdermal material changes follow each tendon, never screen-space decals.
   const q=tube(fn,t=>wide(t)*(.39+.36*sin(t*PI)),lo,hi)
   paint(skin,q,parasitic?'glass':(i%2?'rust':'wall'),i%2?4:11,.028)
   if(i%2===1||f.detail===2)skin.lines.push(pack(spine.slice(4,-4)))
  }
 }
 const hull=[...probes.map(t=>t[0]),...probes.map(t=>t[2]).reverse()]
 skin.pts.push(pack(hull))
 const inside=sign,creaseCount=round((3+f.detail*1.5)*bendWeight)
 for(let i=0;i<creaseCount&&!m.rim;i++){
  const u=.30+i*.40/max(creaseCount-1,1)
  skin.lines.push(pack(samples(8,t=>section(m,u+.044*sin(PI*t),inside*(.94-.46*t)))))
 }
 if(m.rim){
  // Each rim terminates the rigid portion. The section curves describe the
  // same annular bands in structural view, shaded view and the 3-D cage.
  for(const mirror of [false,true]){
   const cut=(d,v)=>section(m,mirror?1-d:d,v)
   const edge=d=>samples(18,t=>cut(d,t*2-1))
   const band=(a,b,mat,lift,v)=>paint(skin,[...edge(a),...edge(b).reverse()],mat,v,lift,'front')
   band(0,m.rim,'wall',.08,-13)
   band(m.rim-.056,m.rim-.039,'rust',.07,7)
   band(m.rim-.026,m.rim,'wall',.105,16)
   band(m.rim,m.rim+.016,'ink',.07,10)
   skin.lines.push(pack(edge(m.rim)),pack(edge(m.rim-.052)))
   for(const k of [-.61,-.13,.41])skin.lines.push(pack(samples(9,t=>cut(m.rim*(.13+t*.54),k*(.86+.14*t)))))
  }
  for(let j=1;j<=3+f.detail;j++){
   const t=j/(4+f.detail)
   skin.lines.push(pack(samples(18,u=>section(m,m.rim+(1-2*m.rim)*(t+.047*sin(u*PI)*sin(t*PI)),sign*(1-1.56*u)))))
  }
 }
 if(parasitic){
  for(let i=0;i<3;i++){
   const u=.28+.207*i,v=-sign*(.36+.15*sin(i*2))
   paint(skin,oval(m,u,v,.062,.191),'steel',0,.06)
   paint(skin,oval(m,u,v,.044,.13),'lamp',24,.11,'lit')
  }
 }
 // Internal geometry is persisted in the same units as the editable outline.
 const web={v:1,...(m.rim?{shell:{rim:m.rim,folds:3+f.detail}}:{}),anchors:[loc(m.A),loc(m.B)],rows:probes.map(pack),fibres,
  weights,grid:grids.map(pack),strain:strain.map(near),bend:near(m.flex/R),folded:m.folded,
  neck:near(m.minimum),depth:near(r/size),length:near(m.length),count,
  lower,skin,root:loc(m.A),tip:loc(m.B)}
 return {web,size,ends:m.ends,visible:f.peel?lower:skin}
}
