'use strict'
const G=require('@gltf-transform/core'),{accessor,channel}=require('./clip.cjs')
const origin=[0,0,0]
const color=h=>h.match(/[a-f0-9]{2}/gi).map(c=>{let x=parseInt(c,16)/255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4})
function stage(doc=new G.Document()){
 const root=doc.getRoot(),scene=root.getDefaultScene()||root.listScenes()[0]||doc.createScene('效果')
 if(!root.listBuffers().length)doc.createBuffer()
 root.setDefaultScene(scene)
 const cache=new Map()
 function mat(c){
  if(typeof c==='object')return c
  if(!cache.has(c))cache.set(c,doc.createMaterial(c).setBaseColorFactor([...color(c),1]).setMetallicFactor(.02).setRoughnessFactor(.7))
  return cache.get(c)
 }
 function mesh(name,p,n,i,c,uv=null){
  const prim=doc.createPrimitive().setMaterial(mat(c)).setAttribute('POSITION',accessor(doc,'',p,'VEC3')).setAttribute('NORMAL',accessor(doc,'',n,'VEC3'))
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint16Array.from(i)).setBuffer(root.listBuffers()[0]))
  if(uv)prim.setAttribute('TEXCOORD_0',accessor(doc,'',uv,'VEC2'))
  return doc.createMesh(name).addPrimitive(prim)
 }
 function box(size,c){
  const tag='box'+size+c
  if(cache.has(tag))return cache.get(tag)
  let p=[],n=[],i=[]
  for(let k=0;k<3;k++)for(const sign of [-1,1]){
    const base=p.length/3
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const pos=origin.slice(),normal=origin.slice()
      pos[k]=size[k]*sign*.5;pos[(k+1)%3]=a*size[(k+1)%3]*.5;pos[(k+2)%3]=b*size[(k+2)%3]*.5
      normal[k]=sign;p.push(...pos);n.push(...normal)
    }
    i.push(...(sign>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]).map(v=>base+v))
  }
  const m=mesh('长方体',p,n,i,c);cache.set(tag,m);return m
 }
 function sphere(r,c){
  const tag='sphere'+r+c
  if(cache.has(tag))return cache.get(tag)
  const p=[],n=[],idx=[],u=24,v=16
  for(let j=0;j<=v;j++)for(let i=0;i<=u;i++){
   const a=i/u*Math.PI*2,b=j/v*Math.PI,t=[Math.cos(a)*Math.sin(b),Math.cos(b),Math.sin(a)*Math.sin(b)]
   p.push(...t.map(x=>x*r));n.push(...t)
   const m=j*(u+1)+i
   if(j<v&&i<u){
     if(j)idx.push(m,m+1,m+u+1)
     if(j+1<v)idx.push(m+1,m+u+2,m+u+1)
   }
  }
  const m=mesh('球',p,n,idx,c);cache.set(tag,m);return m
 }
 function node(name,shape,pos=origin){
  const n=doc.createNode(name).setTranslation(pos)
  if(shape)n.setMesh(shape)
  scene.addChild(n);return n
 }
 function createTrack(target,anim,times){
  return (p,values)=>{
   const k=p==='rotation'?4:3
   if(values.some(x=>!Number.isFinite(x)||Math.abs(x)>10000))throw Error('模拟超出稳定范围，请降低强度')
   const start=values.slice(0,k)
   if(p==='translation')target.setTranslation(start)
   if(p==='scale')target.setScale(start)
   if(p==='rotation')target.setRotation(start)
   if(values.some((v,i)=>Math.abs(v-start[i%k])>1e-6))channel(doc,anim,target,p,times,values)
  }
 }
 return {doc,root,scene,mat,mesh,box,sphere,node,createTrack}
}
module.exports={stage,color}
