/** Geometry-only tooling in metres per grid unit. All components use the same role names. */
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
export const RAD=Math.PI/180
const half=Math.PI/2, V=(x,y,z)=>new T.Vector3(x,y,z)
export function pack(parts){
 const result=[]
 for(const role of new Set(parts.map(x=>x.role))){
  const list=parts.filter(x=>x.role===role).map(p=>{
   const g=p.geo.index?p.geo.toNonIndexed():p.geo
   if(g!==p.geo)p.geo.dispose()
   if(!g.attributes.normal)g.computeVertexNormals()
   if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
   return g
  })
  if(!list.length)continue
  const geo=list.length===1?list[0]:mergeGeometries(list)
  if(list.length>1)for(const g of list)g.dispose()
  result.push({geo,role,name:role})
 }
 return result
}
function bevel(w,h,d,cut=.1){
 const x=w/2,z=d/2,a=Math.min(cut,x*.96,z*.96)
 const s=new T.Shape()
 s.moveTo(-x+a,-z);s.lineTo(x-a,-z);s.lineTo(x,-z+a);s.lineTo(x,z-a);s.lineTo(x-a,z)
 s.lineTo(-x+a,z);s.lineTo(-x,z-a);s.lineTo(-x,-z+a);s.closePath()
 const e=Math.min(.015,h*.17,a/4)
 return new T.ExtrudeGeometry(s,{depth:h-e*2,bevelEnabled:true,bevelSegments:1,bevelSize:e,bevelThickness:e,curveSegments:1}).translate(0,0,-h/2+e).rotateX(-half)
}
export function pencil(){
 const parts=[]
 function make(g,x,y,z,role='base',ry=0,rx=0,rz=0){
  if(rx)g.rotateX(rx)
  if(ry)g.rotateY(ry)
  if(rz)g.rotateZ(rz)
  g.translate(x,y,z)
  parts.push({geo:g,role})
  return g
 }
 const b=(x,y,z,w,h,d,r='base',ry=0,rx=0,rz=0)=>make(new T.BoxGeometry(w,h,d),x,y,z,r,ry,rx,rz)
 const c=(x,y,z,D,H,r='rail',n=22,top=1,rx=0,rz=0)=>make(new T.CylinderGeometry(D*.5*top,D*.5,H,n),x,y,z,r,0,rx,rz)
 const p=(x,y,z,w,h,d,r='base',cut=.09,ry=0)=>make(bevel(w,h,d,cut),x,y,z,r,ry)
 const beam=(a,bb,w,r='rail',flat=false,h=w)=>{
  const start=V(...a),end=V(...bb),v=end.clone().sub(start),q=new T.Quaternion().setFromUnitVectors(V(0,1,0),v.clone().normalize()),ctr=start.lerp(end,.5)
  return make((flat?new T.BoxGeometry(w,v.length(),h):new T.CylinderGeometry(w*.5,w*.5,v.length(),10)).applyQuaternion(q),...ctr.toArray(),r)
 }
 const cord=(pts,r=.026,role='black')=>make(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),Math.max(16,pts.length*4),r,8,false),0,0,0,role)
 return {parts,b,c,p,beam,make,cord,end:()=>pack(parts)}
}
export function kit(id){
 const {parts,b,c,p,beam,make,cord,end}=pencil()
 const side=[-1,1]
 switch(id){
 case 'cable':
  cord([[-2.25,1,0],[-1.52,.46,0],[0,.025,0],[1.52,.46,0],[2.25,1,0]],.036)
  for(let s of side)beam([2.25*s,1,0],[s*2.08,.87,0],.109,'rail')
  break
 case 'portal':
  for(let s of side){
   const x=1.86*s
   p(x,1.85,0,.71,3.7,1.29,'rail',.16)
   p(x,1.8,.09,.59,3.56,1.32,'base',.08)
   p(x,.44,.16,.76,.88,1.55,'black',.16)
   p(x,.78,.16,.77,.16,1.61,'oxide',.14)
   for(const y of [1.28,2.94,3.43])p(x,y,.09,.705,.127,1.44,'rail',.09)
   b(x,2.16,.758,.22,1.08,.071,'black')
   b(x,2.16,.82,.092,.9,.058,'light')
   b(s*.736,1.56,-.22,1.455,3.1,.41,'black')
   b(s*.744,1.55,.003,1.412,2.96,.08,'rail')
   b(s*.73,1.56,.07,1.3,2.61,.142,'base')
   b(s*1.3,1.5,.15,.086,2.2,.044,'oxide')
   b(s*.089,1.56,.142,.121,2.84,.117,'black')
   for(const y of [.51,2.55]){
    b(s*.67,y,.157,1.15,.106,.072,'rail')
    b(s*.385,y,.187,.306,.094,.069,'trim')
   }
   for(let i=0;i<4;i++)b(s*.8,.828+i*.076,.168,.584,.047,.049,'black')
   for(const ax of [1.14,1.44])b(ax*s,3.698,.16,.095,.67,1.09,'black')
   b(1.59*s,3.16,.34,1.08,.47,.87,'rail',0,0,.76*s)
   b(1.46*s,3.016,.75,.96,.19,.18,'oxide',0,0,.76*s)
  }
  p(0,3.674,0,4.55,.643,1.355,'rail',.105)
  p(0,4.03,0,4.335,.138,1.25,'base',.136)
  b(0,3.628,.645,2.277,.495,.214,'oxide')
  b(0,3.488,.779,1.732,.181,.083,'black')
  for(let i=-1;i<=1;i++)b(.51*i,3.495,.837,.429,.088,.05,'light')
  for(let i=-3;i<=3;i++)b(i*.236,3.79,.779,.135,.145,.054,'black',0,0,-.48)
  b(0,.072,.035,3,.144,.86,'rail')
  for(const [d,dep,r]of [[1.17,.161,'rail'],[.99,.28,'black'],[.78,.36,'oxide'],[.58,.395,'rail'],[.4,.415,'black'],[.193,.43,'light']])c(0,1.72,.201,d,dep,r,12,1,half)
  for(let i=0;i<8;i++)c(Math.cos(i*Math.PI/4)*.47,1.72+Math.sin(i*Math.PI/4)*.47,.358,.085,.067,'trim',6,1,half)
  break
 case 'slider':
  // Static centre-opening door with twin runners and recessed sight panels.
  for(const y of [.08,3.06])p(0,y,0,4,.16,.67,'rail',.07)
  for(const s of side){
   p(1.82*s,1.55,0,.36,3.1,.59,'rail',.07)
   b(1.82*s,1.56,.31,.14,2.38,.06,'oxide')
   b(.83*s,1.55,0,1.6,2.84,.25,'black')
   p(.83*s,1.55,.12,1.48,2.71,.17,'base',.06)
   b(.83*s,2.06,.23,1.15,.65,.08,'black')
   b(.83*s,2.06,.28,1.01,.49,.035,'pool')
   b(.83*s,1.55,.23,1.45,.16,.06,'oxide')
   b(.24*s,1.23,.27,.09,.42,.1,'trim')
   for(const y of [.43,.55,.67])b(.96*s,y,.22,.84,.055,.04,'rail')
  }
  b(0,3.07,.35,1.12,.08,.04,'light')
  break
 case 'wall':
  b(0,1.48,0,4,2.96,.46,'rail')
  for(let j=0;j<4;j++){
   const x=-1.5+j
   p(x,1.53,0,.96,2.86,.553,'base',.088)
   b(x,.63,.305,.875,.786,.14,'rail')
   b(x,2.293,.306,.77,.424,.082,'black')
   for(let i=0;i<4;i++)b(x,2.142+i*.098,.4,.73,.047,.086,'rail')
   b(x,1.23,.277,.96,.102,.12,'oxide')
  }
  for(const y of [.12,2.96])b(0,y,0,4,.24,.833,'rail')
  break
 case 'beacon':
  c(0,.09,0,.6,.18,'rail',8);c(0,.23,0,.36,.16,'oxide')
  c(0,.98,0,.146,1.63,'rail',12,.86)
  c(0,1.838,0,.26,.24,'black',8)
  c(0,2.18,0,.32,.43,'light',16,.92)
  for(let y of [1.927,2.419])c(0,y,0,.445,.061,'trim',12)
  for(let j=0;j<4;j++)c(Math.sin(half*j)*.18,2.18,Math.cos(half*j)*.18,.024,.46,'rail',8)
  c(0,2.511,0,.395,.124,'rail',12,.56)
  break
 case 'mast':
  for(let s of side)for(let l of side)b(s*.46,2,l*.46,.119,4,.119,'rail')
  for(let y=0;y<4;y++){
   p(0,y+.114,0,1.207,.192,1.207,y===0?'oxide':'base',.091)
   for(let s of side)for(let l of side){
    beam([l*.42,y+.21,s*.463],[-l*.42,y+1,s*.463],.077,'rail',true)
    beam([s*.463,y+.21,l*.42],[s*.463,y+1,-l*.42],.077,'rail',true)
   }
  }
  p(0,4.06,0,1.22,.14,1.22,'trim',.1)
  c(0,2,0,.376,4,'black',12)
  break
 case 'column':
  c(0,1.5,0,.68,3,'base',12)
  for(let y of [.18,2.82]){p(0,y,0,1,.34,1,'rail',.15);c(0,y,0,1.04,.105,'trim',12)}
  for(let s of side)for(let l of side)b(s*.239,1.5,l*.239,.12,2.5,.126,'rail',.8)
  break
 case 'rail':
  for(let x of [-1.43,-.48,.48,1.43]){
   b(x,.52,0,.063,1.04,.073,'rail')
   p(x,.09,0,.14,.18,.19,'black',.019)
   b(x,.78,0,.085,.095,.09,'oxide')
  }
  b(0,.144,0,2.97,.11,.074,'base')
  for(const y of [.564,1.014])beam([-1.5,y,0],[1.5,y,0],y>.7?.069:.038,y>.7?'trim':'rail')
  break
 case 'bridge':
  p(0,.211,0,4.954,.292,2,'rail',.14)
  for(let i=0;i<19;i++)b(-2.342+i*.26,.367,0,.235,.084,1.84,'base')
  for(let s of side){
   b(0,.175,s*.924,5,.35,.195,'black')
   for(let j=-2;j<=2;j++){
    b(1.16*j,.848,s*.919,.087,1.15,.087,'rail')
    b(1.16*j,.563,s*.919,.132,.313,.133,'oxide')
   }
   for(let y of [.861,1.382])beam([-2.47,y,s*.919],[2.47,y,s*.919],.063,y>1?'trim':'rail')
  }
  break
 case 'stairs':
  for(let i=0;i<10;i++){
   b(0,.133+i*.182,1.17-.26*i,1.7,.16,.256,'base')
   b(0,.166+i*.182,1.297-.26*i,1.7,.062,.038,'trim')
  }
  for(let x of [-.812,.812]){
   beam([x,.089,1.223],[x,1.729,-1.176],.139,'rail',true)
   for(let i of [0,4,9])b(x,.54+i*.182,1.17-.26*i,.051,.986,.051,'rail')
   beam([x,1.024,1.17],[x,2.662,-1.17],.075,'rail')
  }
  break
 case 'drum':
  c(0,.53,0,.74,1.04,'oxide',24)
  for(let y of [.053,.311,.811,1.037])c(0,y,0,.761,.058,'rail',24)
  c(0,.536,0,.747,.202,'base',24)
  c(.13,1.077,0,.115,.07,'black',10);break
 case 'crate':
  p(0,.552,0,1.49,1.094,1.048,'base',.071)
  for(let s of side){
   p(0,.55+s*.451,0,1.58,.18,1.15,'rail',.075)
   b(0,.513,.522*s,1.34,.62,.052,'oxide')
   b(0,.492,.574*s,.424,.18,.062,'rail')
   b(0,.48,.616*s,.211,.046,.04,'light')
   for(let l of side)b(l*.502,.55,s*.532,.112,1.129,.154,'black')
   b(s*.5,1.103,0,.139,.063,1.066,'black')
  }
  for(let i=-2;i<=2;i++)b(.128*i,1.105,0,.062,.037,.867,'rail')
  break
 case 'pipe':
  for(let x of [-1.43,-.82,.82,1.43])c(x,.319,0,.633,.124,'rail',14,1,0,half)
  c(0,.319,0,.464,3,'oxide',24,1,0,half);break
 case 'bend':
  cord([[0,.317,.95],[0,.316,.583],[.041,.317,.23],[.231,.317,.042],[.597,.317,0],[.95,.317,0]],.23,'oxide')
  c(.94,.317,0,.634,.13,'rail',14,1,0,half)
  c(0,.317,.94,.634,.13,'rail',14,1,half)
  break
 case 'deck':case 'plate':{
  const w=id==='deck'?7:4,d=4
  p(0,.166,0,w-.04,.305,d-.04,'black',.175)
  p(0,.366,0,w-.04,.111,d-.04,'rail',.172)
  for(let i=0;i<w;i++)for(let j=0;j<d;j++){
   p(i-w/2+.5,.46,j-d/2+.5,.945,.09,.945,'stone',.052)
  }
  for(let s of side)for(let j=1;j<w-1;j++)b(j+.5-w/2,.511,1.87*s,.789,.017,.074,'trim')
  break
 }
 case 'pad':
  for(const [d,y,h,r]of [[3.51,.071,.142,'rail'],[3.37,.182,.087,'trim'],[3.18,.261,.137,'base'],[2.6,.342,.029,'black'],[2.51,.361,.044,'stone']])c(0,y,0,d,h,r,32)
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8
   b(1.43*Math.sin(a),.333,1.43*Math.cos(a),.166,.024,.094,i%4?'rail':'light',a)
  }
  break
 case 'cyl':c(0,.5,0,1,1,'base',32);break
 case 'hex':c(0,.35,0,1,.7,'base',6);break
 case 'sphere':make(new T.SphereGeometry(.5,36,24),0,.5,0);break
 case 'cap':make(new T.SphereGeometry(.5,36,12,0,Math.PI*2,0,half),0,0,0);c(0,0,0,1,.008,'base',36);break
 case 'cone':make(new T.ConeGeometry(.5,1,24),0,.5,0);break
 case 'tube':make(new T.TorusGeometry(.41,.09,14,40),0,.1,0,'base',0,half);break
 case 'ramp':{
  const f=new T.Shape();f.moveTo(0,0);f.lineTo(2,0);f.lineTo(0,1);f.closePath()
  make(new T.ExtrudeGeometry(f,{depth:1.42,bevelEnabled:false}),-1,0,-.71)
  break
 }
 default:b(0,.5,0,1,1,1)
 }
 return end()
}
