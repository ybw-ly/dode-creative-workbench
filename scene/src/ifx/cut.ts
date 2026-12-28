// A manual recut is non-destructive. A directed straight cut can only make a single, contiguous piece.
import {uid,rnd} from '../block'
import {attach,pivot,solve} from '../joints'
const list=q=>Array.from({length:q.length/2},(_,i)=>q.slice(2*i,2*i+2))
const cross=(a,b)=>(p)=>(p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0])
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
function half(points,a,b,side,ring){
 const d=cross(a,b),out=[],hits=[]
 if(!points.length)return {out,hits}
 let x=points[ring?points.length-1:0]
 for(const y of points){
  let l=d(x)*side,t=d(y)*side
  if((l>=0)!==(t>=0)){
   let v=mix(x,y,l/(l-t));hits.push(v);out.push(v)
  }
  if(t>=0)out.push(y)
  x=y
 }
 return {out,hits}
}
export function recut(r,q,shift){
 if(q.part<1||!shift)return q
 const c=r.cuts[q.part-1],main=r.pieces[0],[[x,y],[u,v]]=list(c.points),l=Math.hypot(v-y,u-x)
 const offset=shift*.01*Math.max(...r.ref.cropWH),ax=(y-v)/l*offset,ay=(u-x)/l*offset
 const [a,b]=[[x+ax,y+ay],[u+ax,v+ay]]
 const actual=(piece,pt)=>[piece.box[0]+pt[0]*piece.box[2],piece.box[1]+pt[1]*piece.box[3]]
 let sign=Math.sign(cross([x,y],[u,v])(actual(q,q.ports.tip)))||1
 const {out,hits}=half(list(main.pts[0]).map(p=>actual(main,p)),a,b,sign,true)
 if(out.length<3||hits.length!==2)return null
 const x0=Math.min(...out.map(p=>p[0])),y0=Math.min(...out.map(p=>p[1]))
 const w=Math.max(...out.map(p=>p[0]))-x0,h=Math.max(...out.map(p=>p[1]))-y0
 if(Math.min(w,h)<5)return null
 const unit=p=>[+((p[0]-x0)/w).toFixed(6),+((p[1]-y0)/h).toFixed(6)]
 let points=out.map(unit),lines=[]
 for(let t of main.lines){
  let u=half(list(t).map(p=>actual(main,p)),a,b,sign,false)
  if(u.out.length>=2&&u.hits.length<2)lines.push(u.out.map(unit).flat())
 }
 const plug=unit(mix(hits[0],hits[1],.5)),tip=out.reduce((a,p)=>Math.abs(cross(...hits)(p))>Math.abs(cross(...hits)(a))?p:a)
 const ports={plug,hub:unit(mix(tip,hits[0],.52)),tip:unit(tip)}
 return {...q,box:[x0,y0,w,h],pts:[points.flat()],ports,lines,cutByHand:{shift,hits}}
}
const rev=(q,mirror)=>q.map((n,i)=>i%2||!mirror?n:1-n)
export function detached(r,q,pin,mirror,span){
 let [w,h]=q.box.slice(2),k=span/Math.max(w,h)
 let ports=Object.fromEntries(Object.entries(q.ports).map(([k,v])=>[k,rev(v,mirror)]))
 const item=r.ref
 return {id:uid(),name:q.name+' · '+q.code,cx:0,cy:0,w:rnd(w*k),h:rnd(h*k),rot:0,v:9,face:'front',mat:'wall',cut:false,
  pts:q.pts.map(t=>rev(t,mirror)),lines:q.lines.map(t=>rev(t,mirror)),line:.37,socket:rev(pin,mirror),ports:{...ports,plug:rev(pin,mirror)},
  source:{key:'i:'+item.key,source:item.oid,asset:item.key,issue:item.n,page:item.page,name:q.name,origin:'图片目录 · '+item.book,rights:'本机取形研究 · 未核外发',method:'图版取形'},
  forge:{kind:'plate',skin:'shell',code:q.code,flip:mirror,part:q.part,group:'手动试装',crop:q.box,pageBox:item.box,sheet:item.size,bookID:item.bookID,seq:item.seq,member:item.member,sha:item.sourceSHA,ref:item.ref,manual:q.cutByHand}}
}
export function fitPlate(l,aim,s,site,angle,replace=false){
 if(!l||!aim||!s)return null
 let t={...s,rot:angle}
 const parent=aim.joint&&l.shapes.find(q=>q.id===aim.joint.to)
 if(!replace){
  const a=attach(t,aim,t.socket,site)
  return {id:t.id,shapes:solve([...l.shapes,a])}
 }
 const p=pivot(aim,aim.joint?.pin||aim.socket||[.5,.5]),off=pivot(t,t.socket)
 t={...t,id:aim.id,cx:rnd(p[0]-off[0]),cy:rnd(p[1]-off[1]),v:aim.v,mat:aim.mat}
 if(parent)t=attach(t,parent,t.socket,aim.joint.at)
 const shapes=l.shapes.map(z=>z.id===aim.id?t:z.joint?.to===aim.id?attach(z,t,z.joint.pin):z)
 return {id:t.id,shapes:solve(shapes)}
}


// A finite segment can detach a claw even when its infinite extension would cross other limbs.
const actualXY=(piece,pt)=>pt.map((v,i)=>piece.box[i]+v*piece.box[i+2])
const sq=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function hitSegment(a,b,p,q){
 const d=cross(a,b),v=d(p),w=d(q)
 if(Math.abs(v-w)<1e-7)return null
 const t=v/(v-w)
 if(t<0||t>=1)return null
 const cut=mix(p,q,t),s=sq(a,b)
 if(s<3||sq(a,cut)+sq(cut,b)>s+.001)return null
 return cut
}
function inside(r,x,y){
 let b=false
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const [u,v]=r[i],[w,h]=r[j]
  if((v>y)!==(h>y)&&x<(w-u)*(y-v)/(h-v)+u)b=!b
 }
 return b
}
function boxCenter(out,x,y,w,h){
 // Longest contiguous horizontal run in an inset band.
 let best=0,point=[x+w*.5,y+h*.5]
 for(let i=1;i<=25;i++){
  let yy=y+h*i/26,xs=[]
  for(let k=0;k<out.length;k++){
   const p=out[k],q=out[(k+1)%out.length]
   if((p[1]>yy)!==(q[1]>yy))xs.push(p[0]+(yy-p[1])*(q[0]-p[0])/(q[1]-p[1]))
  }
  xs.sort((a,b)=>a-b)
  for(let k=0;k<xs.length-1;k+=2){
   const score=(xs[k+1]-xs[k])*(1-.034*Math.abs(13-i))
   if(score>best){best=score;point=[(xs[k]+xs[k+1])*.5,yy]}
  }
 }
 return point
}
export function freeCut(r,q,line,swap=false){
 if(!line||!r?.pieces?.length)return null
 const source=r.pieces[0],xy=v=>actualXY(source,v)
 const pts=list(source.pts[0]).map(xy),[a,b]=line
 if(!a||!b||sq(a,b)<6)return null
 const edges=[]
 for(let i=0;i<pts.length;i++){
  const p=hitSegment(a,b,pts[i],pts[(i+1)%pts.length])
  if(p)edges.push({i,p})
 }
 if(edges.length!==2)return null
 const [e,f]=edges,hits=[e.p,f.p],plug=mix(...hits,.5)
 if(sq(...hits)<4||!inside(pts,...plug))return null
 const rings=[[e.p,...pts.slice(e.i+1,f.i+1),f.p],[f.p,...pts.slice(f.i+1),...pts.slice(0,e.i+1),e.p]]
 const area=t=>Math.abs(t.reduce((s,p,i)=>s+cross([0,0],p)(t[(i+1)%t.length]),0))*.5
 rings.sort((a,b)=>area(a)-area(b))
 const out=rings[swap?1:0]
 if(out.length<3||area(out)<36)return null
 const xs=out.map(p=>p[0]),ys=out.map(p=>p[1])
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
 if(Math.min(w,h)<4)return null
 const unit=v=>v.map((n,i)=>+Math.max(0,Math.min(1,(n-[x,y][i])/[w,h][i])).toFixed(6))
 const lines=[]
 for(let raw of source.lines){
  const ps=list(raw).map(xy)
  let active=[]
  const emit=()=>{if(active.length>1&&sq(active[0],active.at(-1))>1.3)lines.push(active.flatMap(unit));active=[]}
  for(let i=1;i<ps.length;i++){
   const u=ps[i-1],v=ps[i],hit=hitSegment(...hits,u,v),sides=hit?[[u,hit],[hit,v]]:[[u,v]]
   for(let [l,m]of sides){
    if(inside(out,...mix(l,m,.5))){
     if(!active.length)active.push(l)
     active.push(m)
    }else emit()
   }
  }
  emit()
 }
 const tip=out.reduce((v,p)=>sq(p,plug)>sq(v,plug)?p:v)
 return {...q,name:'手裁片',box:[x,y,w,h],pts:[out.flatMap(unit)],lines:lines.slice(0,60),
  ports:{plug:unit(plug),hub:unit(boxCenter(out,x,y,w,h)),tip:unit(tip)},cutByHand:{hits,line,swap}}
}
