import * as T from 'three'
import {nativeSlot,painted,equip} from './still/finish'
import {sectionGeometry} from './solid'
import {divide} from './bands'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js'
import {mergeGeometries,mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {kit,RAD} from './kit'
import {meshKey,readPose,round,visible} from './document'
import {keyURL,objectFor,roleOf,roles,colorTable} from './library'

export const v3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
function flip(tris){
 const idx=tris.index
 if(!idx)tris.setIndex(Array.from({length:tris.attributes.position.count},(_,i)=>i))
 for(let i=0;i<tris.index.count;i+=3){
  const a=tris.index.getX(i);tris.index.setX(i,tris.index.getX(i+2));tris.index.setX(i+2,a)
 }
}
function freeze(mesh){
 const source=mesh.geometry,n=source.attributes.position.count
 const g=new T.BufferGeometry(),pt=v3(),nor=v3(),uv=source.attributes.uv
 const xyz=new Float32Array(n*3)
 const skinned=mesh.isSkinnedMesh||mesh.morphTargetInfluences?.some(a=>a!==0)
 if(mesh.isSkinnedMesh)mesh.skeleton.update()
 const normal=source.attributes.normal&&!skinned?new Float32Array(n*3):null
 const tex=uv?new Float32Array(n*2):null
 for(let i=0;i<n;i++){
  if(skinned)mesh.getVertexPosition(i,pt)
  else pt.fromBufferAttribute(source.attributes.position,i)
  pt.toArray(xyz,3*i)
  if(normal)nor.fromBufferAttribute(source.attributes.normal,i).toArray(normal,i*3)
  if(tex){tex[2*i]=uv.getX(i);tex[2*i+1]=uv.getY(i)}
 }
 g.setAttribute('position',new T.BufferAttribute(xyz,3))
 if(normal)g.setAttribute('normal',new T.BufferAttribute(normal,3))
 if(tex)g.setAttribute('uv',new T.BufferAttribute(tex,2))
 if(source.index)g.setIndex(source.index.clone())
 if(!normal)g.computeVertexNormals()
 g.applyMatrix4(mesh.matrixWorld)
 if(mesh.matrixWorld.determinant()<0)flip(g)
 return g
}
function prep(parts){
 const box=new T.Box3()
 let tris=0
 for(const p of parts){
  const g=p.geo
  g.computeBoundingBox();box.union(g.boundingBox)
  tris+=(g.index?.count??g.attributes.position.count)/3
 }
 const size=box.getSize(v3()),anchor=box.getCenter(v3())
 anchor.y=box.min.y
 const width=Math.max(size.x,size.z,1e-5)
 if(box.isEmpty()||!Number.isFinite(width+size.y)||Math.max(...size.toArray())<1e-8||!tris)throw Error('这个藏品没有可用的三维面')
 return {parts,anchor,box,width,size,tris}
}
export function forDisplay(parts,role){
 const merged=[]
 for(const key of new Set(parts.map(p=>p.role))){
  const list=parts.filter(x=>x.role===key)
  let geo=list[0].geo,own=false
  if(list.length>=2){
   const standard=list.every(x=>!!x.geo.index===!!geo.index&&!!x.geo.attributes.uv===!!geo.attributes.uv&&Object.keys(x.geo.attributes).length===Object.keys(geo.attributes).length)
   if(standard){geo=mergeGeometries(list.map(x=>x.geo));own=true}
   else {for(const p of list)merged.push({...p,own:false});continue}
  }
  merged.push({geo,role:key,name:key,own})
 }
 return merged
}
export class GeometryBank{
 library;revision;cache=new Map();pinned=new Set();loaded=new Map();busy=0;waiting=[]
 constructor(library,r){this.library=library;this.revision=r}
 async produce(item){
  if(item.solid){
   const q=sectionGeometry(item.solid),model=prep(q.parts)
   model.width=q.native;model.anchor.set(0,0,0)
   return model
  }
  if(item.family==='kit')return prep(kit(item.id))
  const res=await fetch(keyURL(item.key,'model',this.revision))
  if(!res.ok)throw Error((await res.json()).error||'馆藏读取失败')
  const obj=item.kind==='OBJ'
  const scene=obj?new OBJLoader().parse(await res.text()):(await new GLTFLoader().parseAsync(await res.arrayBuffer(),'')).scene
  if(obj){
   scene.rotation.x=-Math.PI/2
   if(item.origin){const [x,y,z]=item.origin;scene.position.set(x,z,-y)}
  }
  const parts=[],meta=new Set(),ori=new Set()
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
   if(!o.isMesh||!o.geometry?.attributes.position?.count)return
   const mat=[o.material].flat()
   mat.forEach(a=>meta.add(a));ori.add(o.geometry)
   const material=item.surface||mat[0]?.name||''
   const name=item.family==='piece'?item.id:(o.userData.name||o.name||'mesh')
   const role=roleOf(material==='surface'?name:material)
   let geo=freeze(o)
   if(item.family==='piece'&&!o.geometry.index){
    // The museum OBJs have polygon normals. Weld coincident corners and regenerate smooth normals.
    geo.deleteAttribute('normal');const g=mergeVertices(geo,.000001);g.computeVertexNormals();geo.dispose();geo=g
   }
   parts.push({name,role,geo,...nativeSlot(o)})
  })
  meta.forEach(m=>m.dispose());ori.forEach(g=>g.dispose())
  return prep(parts)
 }
 async loadJob(item){
  if(this.busy>=3)await new Promise<void>(ok=>this.waiting.push(ok))
  this.busy++
  try{
   const val=await this.produce(item);this.loaded.set(item.key,val)
   return val
  }finally{this.busy--;this.waiting.shift()?.()}
 }
 get(key){
  if(this.cache.has(key))return this.cache.get(key)
  const item=this.library.get(key)
  if(!item)return Promise.reject(Error('未挂载 '+key+'，请刷新博物馆或检查目录'))
  const promise=this.loadJob(item).catch(e=>{this.cache.delete(key);throw e})
  this.cache.set(key,promise)
  return promise
 }
 release(used){
  let total=0,n=0
  for(const [k,m] of [...this.loaded].reverse()){
   if(used.has(k))continue
   total+=m.tris;n++
   if(n<16&&total<620000)continue
   m.parts.forEach(x=>x.geo.dispose());this.loaded.delete(k);this.cache.delete(k)
  }
 }
}
const grayPalettes=new WeakSet(),floorMats=new WeakMap()
export function makeMaterials(key){
 const colors=colorTable(key),clay=key==='clay'
 const result={}
 for(let r of roles){
  const luminous=r==='light'&&!clay
  const mat=new T.MeshStandardMaterial({name:'BM_'+r,color:colors[r],metalness:clay?0:({trim:.59,rail:.45,black:.32,stone:.08,pool:.42,oxide:.29}[r]??.21),roughness:clay?.84:({trim:.31,rail:.42,pool:.23,stone:.77}[r]??.52),side:T.DoubleSide,emissive:luminous?colors.light:'#000000',emissiveIntensity:luminous?1:0})
  mat.shadowSide=T.FrontSide
  result[r]=mat
 }
 const palette=equip(result,clay);if(clay)grayPalettes.add(palette);return palette
}
export function releaseObject(root,all=false){
 root.traverse(o=>{if(o.isMesh&&(o.userData.owned||all))o.geometry.dispose()
 const m=floorMats.get(o);if(m){floorMats.delete(o);m.map?.dispose();m.dispose()}})
 root.removeFromParent()
}
export function applyPaint(root,palette,role='auto'){
 root.traverse(o=>{if(o.isMesh){
  if(floorMats.has(o)){o.material=grayPalettes.has(palette)?palette.stone:floorMats.get(o);return}
  o.material=painted(palette,role,o.userData)
  if(o.userData.msSlot){o.visible=o.material.visible;o.castShadow=!o.material.transparent}
 }})
}
export function applyPose(o,pos){
 const k=pos.w/o.userData.native
 o.scale.set(k*pos.sx,k*pos.sy,k*pos.sz)
 o.rotation.set(pos.tilt*RAD,-pos.yaw*RAD,pos.roll*RAD,'YXZ')
 o.position.set(pos.x,pos.y,pos.z)
 o.updateMatrixWorld(true)
}
export function instance(model,t,d,palette,detailed=false){
 const root=new T.Group(),inner=new T.Group(),m=t.m3,blocked=new Set(m.omit||[])
 root.name=t.name;root.userData={id:t.id,asset:meshKey(t),native:model.width}
 root.add(inner);inner.position.copy(model.anchor).negate()
 const list=model.parts.filter(p=>!blocked.has(p.name))
 const cut=list.length===1&&m.bands&&m.bands!=='none'&&model.tris<220000
 const pieces=cut?divide(list[0],model,m):detailed||list.length<=10||list.some(a=>a.msSlot)?list:forDisplay(list,m.role)
 for(const {geo,name,role,own,accent,msSlot,isInk}of pieces){
  const data={slot:role,owned:!!own,accent:!!accent,...(msSlot?{msSlot,isInk}: {})}
  const child=new T.Mesh(geo,painted(palette,m.role,data))
  child.castShadow=!child.material.transparent;child.receiveShadow=true;child.name=name
  child.visible=child.material.visible;child.userData=data
  inner.add(child)
 }
 root.visible=visible(d,t)
 applyPose(root,readPose(d,t))
 return root
}
export function surface(parts,palette,images={},refresh=()=>{}){
 const root=new T.Group()
 root.name='地图结构'
 for(const {geo,role}of parts){
  const a=new T.Mesh(geo,palette[role]||palette.stone)
  if(role.startsWith('floor:')){
   const [,color,id]=role.split(':'),url=images?.[id]
   const mat=new T.MeshStandardMaterial({name:'定制地板',color:/^#[a-f0-9]{6}$/i.test(color)?color:'#ac8661',roughness:.78,side:T.DoubleSide})
   if(color==='#287b96'){mat.roughness=.28;mat.metalness=.16}
   floorMats.set(a,mat)
   if(typeof url==='string'&&/^data:image\/(webp|png|jpeg);base64,/.test(url)){
    new T.TextureLoader().load(url,tex=>{
     if(!floorMats.has(a)){tex.dispose();return}
     tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4
     mat.map=tex;mat.color.set(0xffffff);mat.needsUpdate=true;refresh()
    })
   }
   a.material=grayPalettes.has(palette)?palette.stone:mat
  }
  a.castShadow=a.receiveShadow=true
  a.name='结构_'+role;a.userData={slot:role,owned:true};root.add(a)
 }
 return root
}
export function originalFit(d,t,base,child){
 const po=readPose(d,t)
 const aligned=new T.Object3D()
 aligned.userData.native=base.width;applyPose(aligned,po)
 const pos=aligned.localToWorld(child.anchor.clone().sub(base.anchor))
 return {...po,x:pos.x,y:pos.y,z:pos.z,w:po.w*child.width/base.width}
}
export function splitOptions(t,lib,onlyGroup=false){
 const k=t&&meshKey(t),machine=objectFor(k)
 if(!machine||k.startsWith('p:'))return []
 const values=[...lib.values()]
 const members=values.filter(x=>x.family==='piece'&&x.object===machine&&(!k.startsWith('g:')||x.group===k.slice(2)))
 const taken=new Set(t.m3.omit||[])
 const groups=values.filter(x=>x.family==='group'&&x.object===machine&&!k.startsWith('g:')).map(x=>({...x,children:members.filter(p=>p.group===x.group).map(p=>p.id)}))
 const free=members.filter(v=>!taken.has(v.id))
 return [...groups.filter(g=>!g.children.some(s=>taken.has(s))&&g.children.length<free.length),...(onlyGroup||free.length<=1?[]:free.map(x=>({...x,children:[x.id]})))]
}
export function outfit(d,tiles,keys){
 return tiles.map(t=>{const a=keys.get(meshKey(t))
  return {id:t.id,name:t.name,asset:meshKey(t),path:a?.path,license:a?.license,author:a?.author,pose:readPose(d,t),role:t.m3.role||'auto',omit:t.m3.omit,excluded:!visible(d,t)}
 })
}
