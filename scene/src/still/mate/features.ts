import * as T from 'three'
import {perpendicular} from './solve'
const vec=a=>new T.Vector3().fromArray(a)
const newV=()=>new T.Vector3()
const adjCache=new Map()
let retained=0
// Weld coincident positions for topology only. Never rewrite the source or its
// material, UV, split-normal or vertex buffers. Cap the temporary adjacency cache.
function graph(geo){
 const prior=adjCache.get(geo)
 if(prior){adjCache.delete(geo);adjCache.set(geo,prior);return prior}
 const pos=geo.getAttribute('position'),idx=geo.getIndex(),nf=Math.floor((idx?.count||pos.count)/3)
 if(!geo.boundingBox)geo.computeBoundingBox()
 const box=geo.boundingBox,size=box.getSize(newV()),span=Math.max(size.x,size.y,size.z,1e-9)
 const grid=130999/span,base=131072
 const weld=new Uint32Array(pos.count),verts=new Uint32Array(nf*3)
 const next=new Int32Array(nf*3);next.fill(-1)
 const normal=new Float32Array(nf*3),masses=new Float64Array(nf)
 const buckets=new Map(),edges=new Map()
 const v=(i)=>newV().fromBufferAttribute(pos,i)
 for(let i=0;i<pos.count;i++){
  const key=Math.round((pos.getX(i)-box.min.x)*grid)*base*base+Math.round((pos.getY(i)-box.min.y)*grid)*base+Math.round((pos.getZ(i)-box.min.z)*grid)
  const id=buckets.get(key)
  if(id===undefined)buckets.set(key,i)
  weld[i]=id===undefined?i:id
 }
 buckets.clear()
 const count=pos.count+1
 for(let k=0;k<nf*3;k++)verts[k]=weld[idx?idx.getX(k):k]
 const a=newV(),b=newV(),c=newV()
 for(let f=0;f<nf;f++){
  const j=f*3
  a.fromBufferAttribute(pos,verts[j]);b.fromBufferAttribute(pos,verts[j+1]);c.fromBufferAttribute(pos,verts[j+2])
  b.sub(a).cross(c.sub(a))
  const mass=b.length()
  if(mass<=span*span*1e-15)continue
  masses[f]=mass;b.divideScalar(mass).toArray(normal,j)
  for(let i=0;i<3;i++){
   const x=verts[j+i],y=verts[j+(i+1)%3],k=x<y?x*count+y:y*count+x
   const mate=edges.get(k)
   if(mate===undefined)edges.set(k,j+i)
   else if(next[mate]<0){next[j+i]=Math.floor(mate/3);next[mate]=f;edges.delete(k)}
  }
 }
 edges.clear()
 const g={v,nf,verts,next,span,masses,n:f=>newV().fromArray(normal,3*f).normalize(),patches:new Map()}
 while(adjCache.size&&(adjCache.size>=22||retained+nf>940000)){
  const key=adjCache.keys().next().value;retained-=adjCache.get(key).nf;adjCache.delete(key)
 }
 adjCache.set(geo,g);retained+=nf
 return g
}
export function freeFeatures(){adjCache.clear();retained=0}
function region(g,first,accept){
 const seen=new Set([first]),faces=[first]
 for(let i=0;i<faces.length;i++){
  const k=faces[i]*3
  for(let j=k;j<k+3;j++){
   const f=g.next[j]
   if(f<0||seen.has(f)||!g.masses[f]||!accept(f))continue
   if(faces.length>=140000)throw Error('连续网格过大。可改用三点定面或两点定轴。')
   seen.add(f);faces.push(f)
  }
 }
 return {seen,faces}
}
function patch(g,tri){
 if(g.patches.has(tri))return g.patches.get(tri)
 if(!g.masses[tri])throw Error('这一片面积为零，换一个落点。')
 const norm=g.n(tri),p=g.v(g.verts[3*tri])
 const {faces,seen}=region(g,tri,f=>{
  if(norm.dot(g.n(f))<.999994)return false
  for(let i=3*f;i<3*f+3;i++)if(Math.abs(g.v(g.verts[i]).sub(p).dot(norm))>g.span*2e-5)return false
  return true
 })
 const border=[],sum=newV();let area=0
 for(const f of faces){
  const k=3*f
  for(let i=0;i<3;i++){
   const a=g.verts[k+i],b=g.verts[k+(i+1)%3]
   sum.addScaledVector(g.v(a),g.masses[f])
   if(!seen.has(g.next[k+i]))border.push([a,b,g.next[k+i]])
  }
  area+=g.masses[f]
 }
 const result={faces,n:norm,o:sum.divideScalar(3*area),border}
 if(g.patches.size>2100)g.patches.clear()
 if(faces.length<4500)for(const f of faces)g.patches.set(f,result)
 else g.patches.set(tri,result)
 return result
}
function boundaries(edges){
 const adj=new Map()
 const add=(a,b)=>{if(!adj.has(a))adj.set(a,[]);adj.get(a).push(b)}
 for(const [a,b]of edges){add(a,b);add(b,a)}
 const seen=new Set(),loops=[]
 for(const first of adj.keys()){
  if(seen.has(first))continue
  let prev=-1,cur=first
  const path=[]
  while(!seen.has(cur)){
   seen.add(cur);path.push(cur)
   const a=adj.get(cur)
   if(!a||a.length!==2)break
   const n=a[0]===prev?a[1]:a[0];prev=cur;cur=n
  }
  if(cur===first&&path.length>=6)loops.push(path)
 }
 return loops
}
// Fit a circle to planar rim or cylindrical wall vertices projected to a local
// basis. A short arc, a rectangle, a cone and a noisy bevel must not pass.
function circular(vertices,n,span){
 if(vertices.length<6)return
 const U=perpendicular(n),V=n.clone().cross(U),origin=vertices.reduce((a,b)=>a.add(b),newV()).divideScalar(vertices.length)
 const xy=[]
 let aa=0,bb=0,ab=0,ax=0,bx=0
 for(const point of vertices){
  const z=point.clone().sub(origin),x=z.dot(U),y=z.dot(V),r=x*x+y*y
  aa+=x*x;bb+=y*y;ab+=x*y;ax+=x*r;bx+=y*r;xy.push([x,y])
 }
 const d=2*(aa*bb-ab*ab)
 if(d<1e-12*(aa+bb)**2||d===0)return
 const x0=(ax*bb-bx*ab)/d,y0=(bx*aa-ax*ab)/d
 const o=origin.addScaledVector(U,x0).addScaledVector(V,y0)
 const angles=[]
 let lo=Infinity,hi=0
 for(const [x,y] of xy){
  const dx=x-x0,dy=y-y0,r=Math.hypot(dx,dy)
  lo=Math.min(lo,r);hi=Math.max(hi,r);angles.push(Math.atan2(dy,dx))
 }
 if(lo<span*1e-6||hi-lo>hi*.012)return
 angles.sort((a,b)=>a-b)
 let last=angles.at(-1)-Math.PI*2,largest=0,sides=0
 for(const a of angles){
  largest=Math.max(largest,a-last)
  if(a-last>.0003)sides++
  last=a
 }
 if(sides<6||largest>1.13)return
 return {o,n,radius:(lo+hi)*.5,error:(hi-lo)/2,sides}
}
function inferAxis(g,s,p){
 const rims=[]
 for(const loop of boundaries(s.border)){
  const ring=circular(loop.map(g.v),s.n,g.span)
  if(ring){
   const d=Math.abs(p.distanceTo(ring.o)-ring.radius)
   rims.push({...ring,near:ring.o,far:ring.o,hit:ring.o,d,via:'circle',faces:s.faces})
  }
 }
 if(rims.length)return rims.sort((a,b)=>a.d-b.d)[0]
 const axes=[]
 for(const [,,f] of s.border){
  if(f<0)continue
  const n1=g.n(f),dot=Math.abs(n1.dot(s.n))
  if(dot<.20||dot>.99999999)continue
  const axis=s.n.clone().cross(n1).normalize()
  if(axes.some(x=>Math.abs(x.dot(axis))>.99985))continue
  axes.push(axis)
  if(axes.length>=6)break
 }
 for(const axis of axes){
  const {faces}=region(g,s.faces[0],f=>Math.abs(g.n(f).dot(axis))<.005)
  if(faces.length<10)continue
  const ids=new Set()
  for(const f of faces)for(let k=0;k<3;k++)ids.add(g.verts[3*f+k])
  const verts=[...ids].map(g.v)
  const info=circular(verts,axis,g.span)
  if(!info)continue
  let low=Infinity,high=-Infinity
  for(const v of verts){
   const z=v.clone().sub(info.o).dot(axis)
   low=Math.min(low,z);high=Math.max(high,z)
  }
  if(high-low<1e-6*g.span)continue
  const mid=info.o.clone().addScaledVector(axis,(low+high)*.5),length=(high-low)*.5
  const n=p.clone().sub(mid).dot(axis)<0?axis.clone().negate():axis
  const pt=t=>mid.clone().addScaledVector(n,t)
  return {...info,o:mid,n,near:pt(length),far:pt(-length),hit:pt(p.clone().sub(mid).dot(n)),via:'wall',faces}
 }
 throw Error('这里没有识别出圆孔或圆柱。请点孔壁、圆盖或外圆，或改用「两点轴」。')
}
function nearestEdge(g,s,p){
 let best=Infinity,res
 for(const [i,j]of s.border){
  const a=g.v(i),b=g.v(j)
  if(a.distanceToSquared(b)<1e-20)continue
  const x=new T.Line3(a,b).closestPointToPoint(p,true,newV()),d=x.distanceToSquared(p)
  if(d<best){
   best=d
   const near=p.distanceToSquared(a)<p.distanceToSquared(b)?a:b,far=near===a?b:a
   res={o:a.clone().lerp(b,.5),hit:x,n:near.clone().sub(far).normalize(),near,far,points:[a,b]}
  }
 }
 if(!res)throw Error('没找到边线，试试两点轴。')
 return res
}

const pack=v=>v?.toArray().map(x=>+x.toPrecision(12))
export const modeLabels={face:'面',axis:'圆轴',edge:'边线',two:'两点轴',three:'三点面',localX:'局部 X 轴',localY:'局部 Y 轴',localZ:'局部 Z 轴'}
export const viaLabels={patch:'共面区域',facet:'三角切面',circle:'圆边轴',wall:'柱面轴',two:'两点轴',three:'三点面',edge:'直边轴',localX:'局部 X 轴',localY:'局部 Y 轴',localZ:'局部 Z 轴'}
export const modeFor=f=>!f?'face':f.kind==='face'?(f.via==='three'?'three':'face'):['circle','wall'].includes(f.via)?'axis':f.via
function record(part,kind,via,r,m,t){
 const n=r.n.clone().normalize(),u=r.u||perpendicular(n)
 const result={part,kind,via,mesh:m,tri:t,n:pack(n),u:pack(u),o:pack(r.o),hit:pack(r.hit),count:r.faces?.length||1}
 if(r.near&&r.far){result.near=pack(r.near);result.far=pack(r.far)}
 if(r.radius){result.radius=r.radius;result.sides=r.sides}
 if(r.points)result.points=r.points.map(pack)
 return result
}
export function pointOf(hit,snap){
 const {object:o,point:p}=hit
 const a=p.clone().applyMatrix4(o.matrixWorld.clone().invert())
 if(!snap||!hit.face)return a
 const pos=o.geometry.getAttribute('position')
 return [hit.face.a,hit.face.b,hit.face.c].map(i=>newV().fromBufferAttribute(pos,i)).sort((a1,a2)=>a1.distanceToSquared(a)-a2.distanceToSquared(a))[0]
}
export function identify(hit,mode,previous=[],snap=false){
 const mesh=hit.object,{id,mi}=mesh.userData
 if(!mesh.userData.a||!id)throw Error('这是随动连接件，请选装配树中的实体。')
 const geo=mesh.geometry,tri=hit.faceIndex,p=pointOf(hit,snap)
 if(mode==='two'||mode==='three'){
  if(previous.length&&previous[0].part!==id)throw Error('选点必须在同一个零件上，按退格键回退一点。')
  const pts=[...previous.map(m=>vec(m.p)),p]
  if(pts.slice(0,-1).some(t=>t.distanceToSquared(p)<1e-15))throw Error('两个点重合，请换一个点。')
  if(pts.length<(mode==='two'?2:3))return {pending:[...previous,{part:id,p:pack(p)}]}
  const io=pts[0],unit=pts[1].clone().sub(io).normalize()
  if(mode==='two'){
   const out={o:io.clone().lerp(p,.5),hit:io,n:unit,points:pts,near:io,far:p}
   return {ref:record(id,'axis','two',out,mi,tri)}
  }
  const normal=unit.clone().cross(p.clone().sub(io).normalize())
  if(normal.lengthSq()<1e-6)throw Error('这三点几乎在同一直线上。换一个第三点。')
  return {ref:record(id,'face','three',{o:io.clone().add(pts[1]).add(p).divideScalar(3),hit:io,n:normal.normalize(),u:unit,points:pts},mi,tri)}
 }
 if(/^local[XYZ]$/.test(mode)){
  const n=newV();n[mode.slice(-1).toLowerCase()]=1
  return {ref:record(id,'axis',mode,{o:p,n,hit:p},mi,tri)}
 }
 const g=graph(geo),s=patch(g,tri)
 if(mode==='edge')return {ref:record(id,'axis','edge',nearestEdge(g,s,p),mi,tri)}
 if(mode==='axis'){
  const axis=inferAxis(g,s,p)
  const ref=record(id,'axis',axis.via,axis,mi,tri);ref.pick=pack(p)
  return {ref,faces:axis.faces}
 }
 return {ref:record(id,'face',s.faces.length>1?'patch':'facet',{...s,hit:p},mi,tri),faces:s.faces}
}
export function reinterpret(f,kind,stock,doc){
 if(!f)return
 if(f.kind===kind)return f
 if(!['patch','facet','circle'].includes(f.via))return
 const part=doc.parts.find(p=>p.id===f.part)
 if(!part)return
 const a=stock.get(part)?.list?.[f.mesh]
 if(!a)return
 const object={geometry:a.geo,userData:{id:f.part,mi:f.mesh,a},matrixWorld:new T.Matrix4()}
 try{
  return identify({object,faceIndex:f.tri,point:vec(f.pick||f.hit)},kind).ref
 }catch{return}
}
export function subFaces(f,geo){
 if(!geo||!['patch','facet','circle','wall'].includes(f.via))return []
 const g=graph(geo)
 if(!g.masses[f.tri])return []
 const s=patch(g,f.tri)
 if(f.via==='wall'){
  try{return inferAxis(g,s,vec(f.hit)).faces}catch{return []}
 }
 return s.faces
}
export function patchMesh(geo,which){
 if(!geo||!which.length)return null
 const pos=geo.getAttribute('position'),idx=geo.index,array=new Float32Array(which.length*9)
 let at=0
 for(const f of which)for(let j=0;j<3;j++){
  const i=idx?idx.getX(3*f+j):3*f+j
  array[at++]=pos.getX(i);array[at++]=pos.getY(i);array[at++]=pos.getZ(i)
 }
 const shape=new T.BufferGeometry()
 shape.setAttribute('position',new T.BufferAttribute(array,3))
 return shape
}
