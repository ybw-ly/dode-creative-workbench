// Carrier-local quick mates. Front is +Z, top is +Y, scale is dimensionless.
// The contact and axis are defined on the moving part's scaled local box.
import {align,vec,vc,trunc,frame,scaledBox} from './assembly'
export const motions={
 lid:{name:'后铰掀盖',face:'above',hinge:'X',end:-105,steps:['合盖','半掀','开盖'],hint:'贴到上面，在下后沿转动'},
 door:{name:'左铰开门',face:'front',hinge:'Y',end:-105,steps:['关门','半开','开门'],hint:'贴到前面，绕左边向外开'},
 drawer:{name:'前向抽拉',face:'front',slide:'Z',steps:['推回','拉出一半','拉出'],hint:'浅托盘会收入前开机匣，其他组合贴到前面向外滑移'},
 lift:{name:'同轴伸缩',face:'above',slide:'Y',steps:['收起','半升','升起'],hint:'顶面居中，沿基件上方滑移'},
 flap:{name:'下翻踏板',face:'front',hinge:'X',end:90,steps:['竖收','半放','放平'],hint:'贴到前面，绕底边向外翻下'},
 wing:{name:'右侧折翼',face:'right',hinge:'Z',end:90,steps:['平展','半折','折起'],hint:'贴到右面，绕左上沿折起'}
}
export function mechanism(doc,active,base,lib,id,gap){
 const m=motions[id],box=lib.get(active)?.box,host=lib.get(base)?.box
 if(!m||!box||!host)throw Error('请先选好活动件与基件')
 const q=align(doc.parts,active,base,m.face,box,host,gap)
 const anchor=scaledBox(host,q.atScale)
 // A known opening can accept a nested part. Other meshes keep their surface mate.
 // Respect the rail lips, bottom liner and corner radii of shellParts('sleeve').
 const pocket=id==='drawer'&&active.source==='tray'&&base.source==='sleeve'
 if(pocket){
  const limit=[.252,.113,.157],dims=box.getSize(vec([0,0,0])).toArray()
  q.s=q.s.map((v,i)=>Math.min(v,Math.floor(limit[i]*q.atScale[i]/dims[i]*1e6)/1e6))
  if(q.s.some(v=>v<.00001))throw Error('基件太小，无法装入托盘')
  gap=Math.min(.45*q.atScale[2],Math.max(0,gap))
 }
 const a=box.min.clone().multiply(vec(q.s)),b=box.max.clone().multiply(vec(q.s)),mid=a.clone().lerp(b,.5)
 q.kind=m.hinge?'hinge':'slide';q.axis=m.hinge||m.slide
 // Keep the rotation line at the edge of the carrier even for an oversize lid.
 if(id==='lid'){mid.z=a.z;mid.y=a.y;q.touch[2]=anchor.min.z;q.p[2]=trunc(anchor.min.z-a.z)}
 if(id==='door'){mid.x=a.x;mid.z=a.z;q.touch[0]=anchor.min.x;q.p[0]=trunc(anchor.min.x-a.x)}
 if(id==='flap'){mid.y=a.y;mid.z=a.z;q.touch[1]=anchor.min.y;q.p[1]=trunc(anchor.min.y-a.y)}
 if(id==='wing'){mid.x=a.x;mid.y=b.y;q.touch[1]=anchor.max.y;q.p[1]=trunc(anchor.max.y-b.y)}
 if(pocket){
  // The bearing runs on the top of each internal rail, at y = -41 + 6.5 mm.
  q.touch[1]=trunc(-.0345*q.atScale[1])
  q.p[1]=trunc(q.touch[1]+.002*q.atScale[1]-a.y)
  q.p[2]=trunc(anchor.max.z-b.z+gap*.01)
 }
 q.origin=vc(mid)
 q.device={rig:id,gauge:1,gap:gap/100,off:false,...(pocket?{pocket:true}:{})}
 const axis=q.axis.toLowerCase()
 const end=m.end??Math.max(1,Math.min(250,Math.round(.8*(b[axis]-a[axis])*1000)/10))
 q.min=Math.min(0,end);q.max=Math.max(0,end);q.value=end;q.hide=false
 const parts=doc.parts.map(v=>v.id===q.id?q:v)
 const poses=doc.poses.filter(p=>p.drive!==q.id)
 if(poses.length>57)throw Error('请先移除几个自存姿态，留出三个位置。')
 const add=m.steps.map((tag,i)=>{
  let name=tag
  for(let j=2;poses.some(p=>p.name===name);j++)name=tag+' '+j
  return {name,values:frame([{...q,value:trunc(i*end/2)}]),drive:q.id,custom:true,recipe:id}
 })
 return {doc:{...doc,parts,poses:[...poses,...add],pos:add[2].name},add}
}
