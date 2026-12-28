import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {GeometryBank} from '../geometry'
import {api} from '../document'
import {keyURL} from '../library'
import {kits,paints} from './catalog'
import {safePaint,own,vec,matrices,showPart,ensure} from './assembly'
import {finish,marker} from './finish'
import {gear} from './hardware'
import {shellParts} from './case'
const primitive=(name)=>{
 switch(name){
  case 'block':{
   const s=new T.Shape(),a=.14,b=.101,r=.016
   s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b)
   s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b)
   const g=new T.ExtrudeGeometry(s,{depth:.166,bevelEnabled:true,bevelThickness:.005,bevelSize:.005,bevelSegments:3,curveSegments:5})
   g.translate(0,0,-.083);return g
  }
  case 'ball':return new T.SphereGeometry(.103,32,20)
  case 'tube':return new T.CylinderGeometry(.074,.074,.30,36)
  case 'disc':return new T.CylinderGeometry(.105,.105,.032,42)
  case 'torus':return new T.TorusGeometry(.092,.016,12,40).rotateX(Math.PI/2)
  case 'rod':return new T.TubeGeometry(new T.CatmullRomCurve3([[0,0,0],[0,.095,0],[.018,.12,0],[.11,.12,0]].map(vec)),32,.013,12,false).center()
  case 'beam':return new T.BoxGeometry(.04,.30,.04)
 }
}
const defaultFinish={tube:'steel',disc:'teal',rod:'copper',block:'bone',ball:'orange',beam:'hull',torus:'rubber'}
export async function readModel(key){
 const r=await fetch(keyURL(key))
 if(!r.ok)throw Error('工坊没有找到这件模型。检查本机馆藏与导入件。')
 const raw=await r.arrayBuffer()
 return (await new GLTFLoader().parseAsync(raw,'')).scene
}
export async function reopen(key){
 const root=await readModel(key);let data
 root.traverse(o=>{
  if(!data&&typeof o.userData?.assembly==='string')data=o.userData.assembly
  if(o.isMesh){o.geometry.dispose();for(const m of [o.material].flat())m.dispose()}
 })
 if(!data||data.length>1800000)throw Error('该件没有内嵌可读配方，可以作为整件使用。')
 return ensure(JSON.parse(data))
}
export class Stock{
 cache=new Map();sources=new Map();geometry=new Set();library=new Map();bank
 constructor(){this.bank=new GeometryBank(this.library,'items')}
 register(entries){for(const e of entries)this.library.set(e.key,e)}
 async getSource(k){
  if(this.sources.has(k))return this.sources.get(k)
  let promise=this.buildSource(k).catch(e=>{this.sources.delete(k);throw e})
  this.sources.set(k,promise);return promise
 }
 async buildSource(k){
  let list=[]
  if(own(kits,k)){
   const root=await readModel(kits[k].key)
   root.updateMatrixWorld(true)
   root.traverse(o=>{
    if(!o.isMesh)return
    const u=o.userData
    const geo=o.geometry.applyMatrix4(o.matrixWorld)
    for(const m of [o.material].flat())m.dispose()
    list.push({geo,slot:safePaint(u.slot),ink:!!u.isInk,label:u.label,sec:u.section,sub:u.jointKey||''})
   })
  }else if(k.startsWith('lib:')){
   const code=k.slice(4)
   if(!this.library.has(code))this.register((await api('catalog')).items)
   const a=await this.bank.get(code)
   if(a.tris>700000)throw Error('该件超过 70 万面，先换用拆分后的轻量件。')
   const scale=.29/Math.max(...a.size.toArray()),center=a.box.getCenter(new T.Vector3())
   // Donor models remain untouched. Every insert receives its own common-scale geometry.
   for(const m of a.parts){
    const geo=m.geo.clone().translate(-center.x,-center.y,-center.z).scale(scale,scale,scale)
    list.push({geo,label:m.name,slot:m.msSlot||({light:'mint',rail:'iron',trim:'brass',oxide:'orange',black:'rubber',pool:'teal'}[m.role]||'bone'),ink:m.isInk,sec:'',sub:''})
   }
  }else if(['chest','sleeve','tray'].includes(k)){
   list.push(...shellParts(k))
  }else{
   const geo=primitive(k)
   if(!geo)throw Error('未找到几何体')
   list.push({geo,slot:defaultFinish[k],label:'基本体',sec:'',sub:''})
  }
  for(let a of list)this.geometry.add(a.geo)
  return list
 }
 index(q){return [q.source,q.sec,q.sub].join('|')}
 get(q){return this.cache.get(this.index(q))}
 async load(q){
  let hit=this.get(q)
  if(hit)return hit
  const a=await this.getSource(q.source)
  const list=a.filter(x=>x.sec===q.sec&&x.sub===q.sub)
  if(!list.length)throw Error('缺少部件 '+q.name)
  const box=new T.Box3(),slots=new Set()
  let faces=0
  for(let p of list){
   slots.add(p.slot);p.geo.computeBoundingBox();box.union(p.geo.boundingBox)
   faces+=Math.floor((p.geo.index?.count||p.geo.attributes.position.count)/3)
  }
  const stock={box,faces,slots:[...slots],list}
  this.cache.set(this.index(q),stock)
  return stock
 }
 async loadSet(parts){const a=await Promise.all(parts.map(p=>this.load(p)));if(a.reduce((n,b)=>n+b.faces,0)>1450000)throw Error('总装超过 145 万面，建议先拆成几个实物。')}
 dispose(){for(const g of this.geometry)g.dispose();this.cache.clear();this.geometry.clear();this.sources.clear();for(const a of this.bank.loaded.values())for(const m of a.parts)m.geo.dispose()}
}
export async function encodeItem(d,stock,clay=false){
 ensure(d)
 const pick=d.parts.filter(p=>showPart(d.parts,p))
 if(!pick.length)throw Error('请先放置或显示一件实物')
 await stock.loadSet(d.parts)
 const m=matrices(d.parts),group=new T.Group(),cache=new Map()
 group.name='装配 / '+d.name;group.userData.assembly=JSON.stringify(d)
 for(const p of pick){
  const holder=new T.Group();holder.name=p.name;holder.userData.joint=p.kind
  holder.matrix.copy(m.get(p.id));holder.matrixAutoUpdate=false;group.add(holder)
  for(const a of stock.get(p).list){
   let value=safePaint(p.palette[a.slot]||a.slot)
   if(clay&&(a.ink||['glass','fluid'].includes(value)))continue
   if(clay)value='clay'
   if(!cache.has(value))cache.set(value,finish(value))
   const obj=new T.Mesh(a.geo,cache.get(value))
   obj.name=marker(value,a.ink)+'_'+p.id
   obj.userData={schema:'scene.surface/1',slot:value,isInk:!!a.ink,label:p.name,section:p.id}
   holder.add(obj)
  }
 }
 for(const h of gear(d,stock,m)){
  const value=clay?'clay':h.slot
  if(!cache.has(value))cache.set(value,finish(value))
  const obj=new T.Mesh(h.geo,cache.get(value))
  obj.name=marker(value)+'_'+h.id+'_joint_'+h.name
  obj.userData={schema:'scene.surface/1',slot:value,isInk:false,label:h.name,section:h.id,fitting:true}
  obj.matrixAutoUpdate=false;obj.matrix.copy(h.matrix);group.add(obj)
 }
 if(!cache.size)throw Error('当前没有可导出的可见面')
 group.updateMatrixWorld(true)
 try{return await new GLTFExporter().parseAsync(group,{binary:true,onlyVisible:true,trs:false})}
 finally{for(const mat of cache.values())mat.dispose()}
}
