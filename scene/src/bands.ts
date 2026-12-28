import * as T from 'three'
/** Cut at exact planes in model space so stripes remain continuous across large triangles.
 * Positions / UVs / shaded normals interpolate on an edge. The silhouette is unchanged. */
export const bandLabels={none:'不分区',brace:'箱体护边',fuel:'罐体警戒带',loader:'机械接环',sentry:'护甲分区',line:'单道色带',duo:'双道色带'}
function pattern(m){
 const a=m.accent||'trim'
 switch(m.bands){
  case 'brace':return [[0,.098,'black'],[.118,.152,a],[.839,.933,'rail'],[.933,.963,a],[.963,1,'black']]
  case 'loader':return [[0,.115,'rail'],[.126,.149,a],[.154,.195,'black'],[.35,.449,'rail'],[.482,.503,a],[.824,.933,'rail'],[.937,.952,a]]
  case 'sentry':return [[0,.143,'black'],[.163,.312,'rail'],[.41,.575,'black'],[.566,.675,'rail'],[.7,.767,'oxide'],[.809,.871,'black'],[.879,.932,'trim']]
  case 'fuel':return [[0,.122,'black'],[.129,.188,'rail'],[.374,.421,a],[.442,.675,'black'],[.484,.516,'light'],[.774,.816,a],[.857,.931,'rail'],[.931,1,'black']]
  case 'duo':return [[.091,.187,a],[.812,.91,a]]
  case 'line':return [[Math.max(0,(m.bandPos??.5)-(m.bandWidth??.12)/2),Math.min(1,(m.bandPos??.5)+(m.bandWidth??.12)/2),a]]
  default:return []
 }
}
function clip(vertices,y,positive){
 const out=[]
 let a=vertices[vertices.length-1]
 for(let b of vertices){
  const h1=a[1]-y,h2=b[1]-y
  if((h1>0&&h2<0)||(h1<0&&h2>0)){
   const t=h1/(h1-h2)
   out.push(a.map((v,i)=>i===1?y:v+(b[i]-v)*t))
  }
  if(positive?h2>=0:h2<=0)out.push(b)
  a=b
 }
 return out
}
export function divide(part,model,m){
 const bands=pattern(m)
 if(bands.length===0)return [part]
 const {min,max}=model.box,h=max.y-min.y
 if(h<1.e-7)return [part]
 const section=[...new Set(bands.flat().filter(x=>typeof x==='number'))].filter(x=>x>0&&x<1).sort((a,b)=>a-b)
 const levels=section.map(s=>min.y+h*s)
 const batches={}
 const g=part.geo,index=g.index?.array,{position,normal,uv}=g.attributes
 function row(j){
  const i=index?index[j]:j
  return [position.getX(i),position.getY(i),position.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i),uv?.getX(i)||0,uv?.getY(i)||0]
 }
 let n=index?index.length:position.count
 for(let i=0;i<n-2;i+=3){
  let poly=[row(i),row(i+1),row(i+2)]
  let lo=Math.min(poly[0][1],poly[1][1],poly[2][1]),hi=Math.max(poly[0][1],poly[1][1],poly[2][1])
  const pieces=[]
  for(const y of levels){
   if(y<=lo)continue
   if(y>=hi)break
   pieces.push(clip(poly,y,false));poly=clip(poly,y,true)
  }
  pieces.push(poly)
  for(const face of pieces){
   if(face.length<3)continue
   const value=(face.reduce((a,b)=>a+b[1],0)/face.length-min.y)/h
   const role=bands.findLastIndex(([l,r])=>l<=value&&value<=r)
   const key=role<0?'_':bands[role][2]
   const bucket=batches[key]??={p:[],n:[],uv:[]}
   for(let f=2;f<face.length;f++)for(const t of [face[0],face[f-1],face[f]]){
    bucket.p.push(t[0],t[1],t[2]);bucket.n.push(t[3],t[4],t[5]);bucket.uv.push(t[6],t[7])
   }
  }
 }
 return Object.entries(batches).map(([r,z])=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(z.p,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(z.n,3));geo.normalizeNormals()
  geo.setAttribute('uv',new T.Float32BufferAttribute(z.uv,2));geo.computeBoundingBox()
  return {geo,name:part.name+(r==='_'?'':'_'+r),role:r==='_'?part.role:r,accent:r!=='_',own:true}
 })
}
