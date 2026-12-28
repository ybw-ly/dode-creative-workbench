import {stage,doc,lib,bank,ui,set,note,guarded,update,choose,plan,configure} from './control'
import {createTile,readPose,locked,clamp} from './document'
import {art,selectedBlock,selectedZone} from './flat'
import {cleanGraph,dimensions,record,ensureSections} from './solid'
import {tied,moduleTypes} from './structure'
import {uid} from './block'
import {RAD} from './kit'
export function matching(l=selectedZone(),s=selectedBlock()){
 if(!l||!s?.graph)return {all:[],current:[]}
 const ids=tied(l.shapes,s),all=l.shapes.filter(t=>ids.has(t.id)&&t.graph)
 const root=all.find(t=>!t.mount||!ids.has(t.mount))
 const key=root&&'raised_'+root.id
 const current=doc().tiles.filter(t=>t.m3?.raised?.root===key)
 return {key,root,all,current}
}
export function validateAssembly(all,root){
 if(!root||!all.length||all.length>40)throw Error('一组请保留 1 到 40 个相接构件')
 const order=[]
 let s=root
 while(s&&!order.includes(s)){
  order.push(s)
  if(Math.abs(s.rot||0)>.005)throw Error('正交重建需竖直的墙角。请先将平面旋转调回 0°')
  cleanGraph(s.graph)
  if(s.cut)throw Error('减形不支持转为立体')
  const seq=all.filter(q=>q.mount===s.id)
  if(seq.length>1||seq.length&&s.graph.kind==='roof')throw Error('请为分叉或屋顶以上的构件断开接口')
  s=seq[0]
 }
 if(order.length!==all.length)throw Error('请检查上下层连接')
 return order
}
export async function raiseStructure(l=selectedZone(),s=selectedBlock(),copy=false){
 const {key,root,all,current}=matching(l,s),d=doc(),o=d.flat
 if(!d.layers.props.visible||d.layers.props.locked)throw Error('请先在三维工作台显示并解锁物件层')
 if(l?.hidden)throw Error('请先显示该分区')
 const order=validateAssembly(all,root),prev=copy?[]:current
 if(prev.some(t=>locked(d,t)))throw Error('关联的立体组包含已锁定件。请另建独立副本，或先解锁')
 if(prev.some(t=>JSON.stringify(readPose(d,t))!==JSON.stringify(t.m3.raised?.pose)||!t.m3?.section))throw Error('立体已被手动改位或替换。请用「另建副本」保留人工调整')
 const previous=new Map(prev.map(t=>[t.m3.raised.from,t]))
 const group=prev[0]?.m3.group||'volume_'+uid(),scale=clamp(root.w/100,.15,20)
 const cx=copy?clamp((root.cx-o.w/2)/100+scale*1.4,-150,150):(root.cx-o.w/2)/100
 let z=0,y=0
 const more=[],registrations=[]
 for(let b of order){
  const item=record(b.graph),size=dimensions(b.graph),old=previous.get(b.id)
  if(!lib.has(item.key))lib.set(item.key,item)
  const t=createTile(d,item,{x:cx,y,z,w:size.native*scale,name:b.name,group,section:item.solid,role:old?.m3.role||'auto'})
  if(old)t.id=old.id
  if(!copy)t.m3.raised={root:key,from:b.id,pose:readPose(d,t)}
  more.push(t);registrations.push(item.key)
  y+=size.height*scale
 }
 await Promise.all(registrations.map(key=>bank.get(key)))
 if(d!==doc())throw Error('工程发生变化，请重新转立体')
 const look=dimensions(root.graph),target=[cx,y/2,z],radius=Math.max(8,y*2,scale*3)
 const camera={type:'ortho',pos:target.map((v,i)=>v+look.axis[i]*radius),target,span:Math.max(scale*1.28,y*1.14+scale*(root.graph.depth+root.graph.slope)),fov:34}
 const ids=new Set(prev.map(v=>v.id))
 update(d=>({...d,tiles:[...d.tiles.filter(t=>!ids.has(t.id)),...more]}))
 set({version:ui().version+1})
 await stage.sync(doc())
 const misses=stage.errors.filter(e=>more.some(t=>e.id===t.id))
 if(misses.length)throw Error('立体件未能载入，请检查部件参数')
 choose(more.map(t=>t.id));configure({mode:'clay',tool:'select'})
 stage.apply(camera)
 return {n:order.length,group,camera,updated:!!prev.length,ids:more.map(t=>t.id)}
}
export function jumpSolid(copy=false){
 return guarded('从结构参数生成立体组',async()=>{
  const v=await raiseStructure(selectedZone(),selectedBlock(),copy)
  plan(false)
  note((v.updated?'更新':'生成')+' '+v.n+' 件 · 左侧与背面按镜像补面')
 })
}
