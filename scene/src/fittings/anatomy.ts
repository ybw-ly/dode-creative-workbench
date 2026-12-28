// Inspectable 3D tissue section derived from the two actual local anchors.
// It is a rig of this joint only. The surrounding page cutouts remain 2D.
import * as T from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
const TAU=Math.PI*2
const V=(x,y,z=0)=>new T.Vector3(x,y,z)
const rot=(q,d)=>q.applyAxisAngle(V(0,0,1),d)
const makeMat=(color,opt={})=>new T.MeshStandardMaterial({color,roughness:.49,metalness:0,side:T.DoubleSide,...opt})
export function makeRig(s,mode='skin',gray=false){
 const w=s.web
 if(!w?.rows?.length)throw Error('这个接口没有软组织')
 const r=s.w*w.depth,axis=-s.rot*Math.PI/180
 const norm=p=>rot(V((p[0]-.5)*s.w/r,-(p[1]-.5)*s.h/r),axis)
 const sections=w.rows.map(row=>{
  const a=norm(row),c=norm(row.slice(2)),b=norm(row.slice(4))
  const left=a.distanceTo(c),right=b.distanceTo(c),y=b.clone().sub(a).normalize()
  return {c,y,x:V(-y.y,y.x),left,right,depth:Math.max(.045,Math.sqrt(left*right)*.87)}
 })
 const root=new T.Group();root.name='双端软组织 · '+s.name
 const moving=new T.Bone(),fixed=new T.Bone();fixed.name='A_固定段';moving.name='B_活动段'
 root.add(fixed);fixed.add(moving)
 const armature=new T.Skeleton([fixed,moving])
 const count=w.count,parasite=s.fit.type==='symbiote',N=sections.length-1,ring=w.shell
 const bone=makeMat(gray?0xbababa:0xd0ba91,{roughness:.65})
 const tip=makeMat(gray?0x909397:0x7a6651,{roughness:.51})
 const tendon=makeMat(gray?0xa8acac:parasite?0x226260:0xaa392b,{roughness:.32})
 const fascia=makeMat(gray?0xe3e5e5:parasite?0x63c0a8:0xf2c799,{roughness:.41})
 const coat=makeMat(ring?0xffffff:gray?0xb6baba:parasite?0x287d7e:0xb75f48,{vertexColors:true,roughness:ring?.46:.36})
 const vein=makeMat(gray?0xe0e0e0:parasite?0xf5a75d:0xe49a79,{emissive:!gray&&parasite?0xc64f19:0x000000,emissiveIntensity:.6})
 const catalog=[bone,tip,tendon,fascia,coat,vein];catalog.forEach((m,i)=>m.name=['骨质','骨髓','韧带','筋膜','外皮','浅层血管'][i])
 if(ring){coat.name='连续甲缘与节间膜';bone.name='内突';tip.name='甲缘内唇';tendon.name='牵拉肌束';fascia.name='肌腱膜'}
 const all=[]
 function body(name,mat,rows,sides,make,weight,opening=0){
  const index=[],positions=[],ids=[],weights=[],colors=[]
  const stride=opening?sides+1:sides
  function add(v,i,g=1){
   positions.push(v.x,v.y,v.z);ids.push(0,1,0,0);const z=weight(i)
   weights.push(1-z,z,0,0);if(Array.isArray(g))colors.push(...g);else colors.push(g,g,g)
  }
  // Closed profiles have a shared seam. The cutaway is preview-only.
  for(let i=0;i<rows;i++)for(let j=0;j<stride;j++){
   const a=Math.PI/2+opening/2+j/sides*(TAU-opening)
   const [v,g]=make(i,a)
   add(v,i,g)
   if(i===0||j===sides)continue
   const a0=(i-1)*stride+j,a1=(i-1)*stride+(j+1)%stride
   index.push(a0,a0+stride,a1,a1,a0+stride,a1+stride)
  }
  if(!opening)for(const i of [0,rows-1]){
   const v=V(0,0)
   for(let j=0;j<sides;j++)v.add(V(...positions.slice((i*stride+j)*3,(i*stride+j)*3+3)))
   const c=positions.length/3;add(v.divideScalar(sides),i)
   for(let j=0;j<sides;j++){
    const a=i*stride+j,b=i*stride+(j+1)%sides
    index.push(...(i===0?[c,a,b]:[c,b,a]))
   }
  }
  const g=new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  if(mat.vertexColors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals();g.computeBoundingSphere()
  const object=new T.SkinnedMesh(g,mat)
  object.name=name;object.frustumCulled=false;root.add(object);object.bind(armature)
  all.push(object)
 }
 const sec=(h,k,z)=>h.c.clone().addScaledVector(h.y,k*(k<0?h.left:h.right)).add(V(0,0,z*h.depth))
 const weight=i=>w.weights[i][1]
 if(ring){
  // The straps fan out into two short apodemes inside the shell.
  // These are attachment planes, with no vertebrate shaft or bearing.
  for(const i of [0,N]){
   const end=i?'B':'A'
   const last=Math.max(3,Math.round(N*ring.rim*.72))
   body(end+'_内突',bone,last+1,28,(j,a)=>{
    const h=sections[i?N-last+j:j]
    const k=(i?last-j:j)/last,u=Math.sin(a)
    return [sec(h,Math.cos(a)*(.72-.48*k),-.04+u*(.14-.078*k))]
   },()=>weight(i))
  }
 }else for(const i of [0,N]){
  const h=sections[i],sgn=i===0?-1:1,prefix=sgn<0?'A':'B'
  const at=(l,x,y)=>h.c.clone().addScaledVector(h.x,l).addScaledVector(h.y,x).add(V(0,0,y))
  const thick=Math.max(h.left,h.right)*1.15
  const geom=[[-.22,.45],[-.10,.76],[.04,1.03],[.11,.96],[.27,.72],[.47,.64],[.76,.63],[1.11,.68],[1.45,.61],[1.6,.51],[1.62,.48]]
  body(prefix+'_附着骨',bone,geom.length,32,(j,a)=>{
   const [d,r]=geom[sgn<0?geom.length-1-j:j]
   return [at(d*sgn,Math.cos(a)*r*thick,Math.sin(a)*r*thick*.81)]
  },()=>weight(i))
  for(let n=0;n<2;n++)body(prefix+'_骨嵴'+(n+1),tip,6,24,(j,a)=>{
   const d=(j-2.5)*.016,rr=.72+.071*Math.sin(j/5*Math.PI)-n*.03
   return [at((.32+n*.12)*sgn+d,Math.cos(a)*rr*thick,Math.sin(a)*rr*thick*.82)]
  },()=>weight(i))
 }
 // Compute one clearance budget per tendon and section. Keep an allowance
 // for the trough of the compressed surface, including the fine outer sheath.
 const bundle=(k,i,track)=>{
  const h=sections[i],phase=i/N,pulse=Math.sin(phase*Math.PI)
  const center=norm([track[2*i],track[2*i+1]])
  const dx=center.clone().sub(h.c).dot(h.y),side=dx<0?h.left:h.right
  const q=dx/side,z=(.17+.066*Math.cos(k*1.8))*pulse
  const ideal=(.46+.4*pulse+.10*Math.sin(phase*9+k))/count
  const compression=Math.max(0,1-w.strain[q<0?0:1])
  const surface=ring?.83:1-.042*pulse-.15*compression*pulse
  const room=Math.max(.005,surface-Math.hypot(q,z)-.087)
  const t=Math.min(ideal,room)
  return {h,center,z,t}
 }
 for(let k=0;k<count;k++){
  const track=w.fibres[k]
  body((ring?'牵拉肌腱':parasite?'管束':'肌腱')+'_'+(k+1),k%3===0?fascia:tendon,N+1,14,(i,a)=>{
   const {h,center,z,t}=bundle(k,i,track)
   return [center.addScaledVector(h.y,t*Math.cos(a)*Math.min(h.left,h.right)).add(V(0,0,h.depth*(z+Math.sin(a)*t)))]
  },weight)
  body('腱膜_'+(k+1),fascia,N+1,8,(i,a)=>{
   const {h,center,z:base,t}=bundle(k,i,track),z=base+.94*t
   return [center.addScaledVector(h.y,.018*Math.cos(a)*Math.min(h.left,h.right)).add(V(0,0,h.depth*(z+Math.sin(a)*.018)))]
  },weight)
 }
 const opening=mode==='window'?2.04:0
 if(mode!=='core'){
  body(ring?'连续外皮_甲缘与节间膜':'连续外皮',coat,N+1,ring?96:60,(i,a)=>{
   const h=sections[i],v=i/N,side=Math.cos(a),stretch=w.strain[side<0?0:1],q=Math.max(0,1-stretch)
   if(ring){
    const sat=n=>Math.max(0,Math.min(1,n))
    const band=1-2*ring.rim,edge=Math.min(v,1-v)-ring.rim,t=sat((v-ring.rim)/band)
    const sideIn=sat(.5+.5*side*(w.bend>0?1:-1)),curl=sat(Math.abs(w.bend)/103)
    const fold=sideIn*curl,arc=Math.sin(Math.PI*t)
    const phase=2*Math.PI*(t+.039*Math.sin(a+.34)*arc)*ring.folds
    const crest=(.5+.5*Math.cos(phase))**2
    const ridge=.029*Math.cos(6*a+v*5)*(.5+.5*Math.cos(a*4))
    const lip=Math.exp(-1*(edge*58)**2),shell=edge<=0
    const envelope=shell?1.012+ridge+.018*lip:1-.055*arc+(.025+.071*fold)*(crest-.35)*arc+.024*lip
    const salt=.045*Math.cos(14*a+6*v)+.026*Math.sin(49*a+51*v)
    const stripe=edge<-.049&&edge>-.086
    let color=shell?(stripe?[.52,.074,.022]:[.56+lip*.14,.414+lip*.14,.24+lip*.11]):[.060,.138,.125]
    const factor=shell?(1+salt+.15*lip):(.76+crest*(.46+.22*fold)+.14*Math.cos(45*a+v*5)+salt)
    if(gray)color=shell?[.555,.565,.555]:[.36,.38,.38]
    return [sec(h,side*envelope,Math.sin(a)*envelope),color.map(c=>factor*c)]
   }
   const bulge=.041*Math.cos((side+.065*Math.sin(v*5+side))*count*3.7)*Math.sin(Math.PI*v)
   const wrinkle=q*Math.pow(.5+.5*Math.sin(v*56+side*3),4)*Math.sin(Math.PI*v)
   const envelope=1+bulge-.147*wrinkle
   return [sec(h,side*envelope,Math.sin(a)*envelope),1-.42*wrinkle-.145*Math.cos((side+.04*Math.sin(v*8))*count*3.7)**2]
  },weight,opening)
  if(!ring)for(const a0 of [-.45,Math.PI-.36]){
   body('外膜络管_'+(a0>0?1:2),vein,N+1,9,(i,a)=>{
    const h=sections[i],t=i/N,th=a0+.22*Math.sin(t*6.4)+.08*Math.sin(t*15)
    const b=.99+Math.cos(a)*.035,c=Math.sin(a)*.036
    return [sec(h,Math.cos(th)*b-Math.sin(th)*c,Math.sin(th)*b+Math.cos(th)*c)]
   },weight)
  }
 }
 root.userData={...(ring?{shellRims:[ring.rim,1-ring.rim],folds:ring.folds,structure:'两段硬壳与节间膜共用连续环线。'}:{}),description:'两端固定，关节中的蒙皮与筋束共用双骨权重。长度单位为生成时的关节基准半径。',gridRows:N+1}
 return {root,fixed,moving,armature,all,dispose:()=>{for(let obj of all)obj.geometry.dispose();catalog.forEach(m=>m.dispose());armature.dispose()}}
}
export async function glb(s){
 const rig=makeRig(s,'skin')
 try{
  rig.root.updateMatrixWorld(true)
  return await new GLTFExporter().parseAsync(rig.root,{binary:true,onlyVisible:false,trs:true})
 }finally{rig.dispose()}
}
