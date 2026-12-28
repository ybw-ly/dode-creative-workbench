// A component contains an indexed mesh and local feature rules, independent of paper texture.
// Points A B C define the top mating rail. F E D is the bottom rail. Repeated pieces share a family.
import {uid,clamp,zone,blankFlat,block,rectPts,rnd} from './block'
export const moduleTypes={story:'墙身',clock:'钟室',base:'门廊',roof:'塔尖',cargo:'舱段',step:'台阶'}
export const faceTypes=['正面','右侧','顶面']
const round=n=>Math.round(n*1e5)/1e5
const lerp=(a,b,u)=>[a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])]
const plus=(a,b)=>[a[0]+b[0],a[1]+b[1]]
export function makeGraph(kind='story',family=uid()){
 const g={family,kind,seam:.67,slope:.105,depth:.155,inset:.025,ratio:.47,rows:1,count:3,open:.55,sill:.20,accent:'brass',side:2,wall:'stone',fill:'inset',surface:'right',panel:'stone'}
 if(kind==='roof')Object.assign(g,{ratio:.58,count:0,side:0,wall:'roof',panel:'rust',accent:'brass'})
 if(kind==='base')Object.assign(g,{ratio:.56,count:1,side:2,open:.6,sill:.032,wall:'stone',panel:'rock'})
 if(kind==='clock')Object.assign(g,{ratio:.69,count:1,side:3,sill:.235,wall:'steel',panel:'steel'})
 if(kind==='cargo')Object.assign(g,{ratio:.61,count:3,side:2,sill:.11,open:.82,wall:'steel',panel:'steel',fill:'trim',accent:'rust'})
 if(kind==='step')Object.assign(g,{ratio:.23,count:0,side:0,accent:'brass',wall:'rock'})
 return g
}
export function mesh(g){
 const u=g.seam,y=g.depth,p=g.slope,d=g.ratio
 let a=[0,y],b=[u,p+y],c=[1,p],h=[1-u,0],e=[0,d]
 const pts=[a,b,c,plus(c,e),plus(b,e),plus(a,e),h]
 const ids=g.kind==='roof'?[[5,4,7],[4,3,7],[3,5,7]]:[[0,1,4,5],[1,2,3,4],[6,2,1,0]]
 if(g.kind==='roof')pts.push([.5+g.inset,0])
 const edges=[]
 for(const [i,f]of ids.entries()){
  for(let t=0;t<f.length;t++){
   const fr=f[t],to=f[(t+1)%f.length],id=[fr,to].sort((a,b)=>a-b).join('-')
   let edge=edges.find(q=>q.id===id)
   if(!edge)edges.push(edge={id,fr,to,faces:[]})
   edge.faces.push(i)
  }
 }
 return {pts,faces:ids.map((ring,i)=>({ring,name:faceTypes[i],id:i})),edges,railTop:[0,1,2],railBottom:[5,4,3],height:p+y+d}
}
function feature(g,m,base){
 const {pts,faces,edges,height}=m
 const norm=p=>[round(p[0]),round(p[1]/height)],pnt=ids=>ids.flatMap(i=>norm(pts[i]))
 const facets=[],ribs=[]
 function panel(name,coords,role,mat,value=0,owner=''){
   facets.push({pts:coords,role,mat,value,tag:name,owner,generated:true})
 }
 function line(name,uv,owner=''){
  ribs.push({tag:name,pts:uv,owner})
 }
 function xy(i,u,v){
  const [a,b,c,d]=faces[i].ring.map(n=>pts[n])
  return norm(lerp(lerp(a,b,u),lerp(d,c,u),v))
 }
 function region(name,i,poly,role,mat,value=0){
  let coords=[]
  for(let j=0;j<poly.length;j+=2)coords.push(...xy(i,poly[j],poly[j+1]))
  panel(name,coords,role,mat,value,i)
 }
 function box(name,i,x,y,w,h,role,mat,value=0){
  region(name,i,[x,y,x+w,y,x+w,y+h,x,y+h],role,mat,value)
 }
 function ring(name,i,cx,cy,rx,ry,role,mat,v,n=36){
  let u=[]
  for(let j=0;j<n;j++)u.push(cx+rx*Math.cos(j*2*Math.PI/n),cy+ry*Math.sin(j*2*Math.PI/n))
  region(name,i,u,role,mat,v)
 }
 function segment(i,x,y,u,v,name='分格'){line(name,[...xy(i,x,y),...xy(i,u,v)],i)}
 const body=g.kind
 if(body==='roof'){
  panel('主坡',pnt([5,4,7]),'front',g.wall,4,0)
  panel('侧坡',pnt([4,3,7]),'right',g.panel,-14,1)
  const apex=pts[7]
  for(let i=0;i<7;i++)line('瓦脊',[...norm(apex),...norm(lerp(pts[5],pts[4],.03+i*.155))])
  for(let i=1;i<6;i++){
   let v=i*.15
   line('横向瓦线',[...norm(lerp(apex,pts[5],v)),...norm(lerp(apex,pts[4],v)),...norm(lerp(apex,pts[3],v))])
  }
  panel('铜帽', [...norm(apex),...norm(lerp(apex,pts[3],.18)),...norm(lerp(apex,pts[4],.18)),...norm(lerp(apex,pts[5],.18))],'trim',g.accent,52)
 }else{
  panel('顶面',pnt(faces[2].ring),'top','stone',16,2)
  panel('正面',pnt(faces[0].ring),'front',g.wall,0,0)
  panel('侧面',pnt(faces[1].ring),g.surface,g.panel,-18,1)
  for(const i of [0,1]){
   let narrow=i===1,nt=narrow?g.side:g.count
   const ledge=body==='step'?.18:.084
   box('檐口',i,0,0,1,ledge,'trim',g.accent,27)
   box('檐下',i,0,ledge,1,ledge*.38,'inset','steel',-28)
   box('基脚',i,0,.937,1,.063,narrow?g.surface:'front','stone',-14)
   for(let u of [0,.96])box('角柱',i,u,ledge,.04,.929-ledge,narrow?'right':'front','stone',14)
   if(body==='clock'&&i===0){
    let ratio=g.seam/g.ratio
    ring('报时钟外圈',i,.5,.54,.372,.356*ratio,'trim',g.accent,19)
    ring('报时钟内圈',i,.5,.54,.341,.324*ratio,'inset','steel',-22)
    ring('报时表盘',i,.5,.54,.30,.293*ratio,'lit','lamp',69)
    for(let k=0;k<12;k++){
     let a=k*Math.PI/6,c=Math.cos(a),s=Math.sin(a)*ratio
     segment(i,.5+.246*c,.54+.246*s,.5+.29*c,.54+.29*s,'刻度')
    }
    region('时针',i,[.513,.532,.34,.43,.48,.56],'inset','steel',-65)
    region('分针',i,[.483,.528,.592,.285,.523,.55],'inset','steel',-72)
    ring('转轴',i,.5,.54,.034,.028,'trim',g.accent,0,12)
    continue
   }
   for(let j=0;j<nt;j++){
    let centre=.07+(j+.5)*.86/nt,w=.86/nt*g.open,h=1-g.sill-.207,top=.18
    let x=centre-w*.5,u=Math.min(w*.177,.018*(narrow?2:1))
    let name=body==='base'&&!narrow?'入口':body==='cargo'?'舱板':'窗'
    if(body==='base'&&!narrow){
     let poly=[x,1,x,top+.18,x+w*.16,top+.056,centre,top,x+w*.84,top+.056,x+w,top+.18,x+w,1]
     region(name+'券',i,poly,'trim',g.accent,23)
     region(name,i,poly.map((v,k)=>k%2?v*.92+.08:v*.86+.14*centre),'inset','ink',-44)
     segment(i,centre,top+.14,centre,.995)
     continue
    }
    box(name+'框',i,x,top,w,h,'trim',body==='cargo'?'steel':g.accent,24)
    box(name,i,x+u,top+.049,w-u*2,h-.106,g.fill,body==='cargo'?'rust':'glass',-24)
    if(body!=='cargo'){
     segment(i,centre,top+.03,centre,top+h-.024)
     segment(i,x+u,top+.19,x+w-u,top+.19)
     box('窗台',i,x-u*.67,top+h-.008,w+u*1.34,.038,'top','stone',16)
    }else{
     segment(i,x+u,top+.046,x+w-u,top+h-.036)
     segment(i,x+w-u,top+.046,x+u,top+h-.036)
    }
   }
  }
 }
 return {pts:[pnt(body==='roof'?[5,7,3,4]:[0,6,2,3,4,5])],facets,ribs}
}
export function compile(s){
 let g=s.graph;if(!g)return s
 const m=mesh(g),x=feature(g,m,s)
 return {...s,h:rnd(s.w*m.height),pts:x.pts,facets:[...x.facets,...(s.facets||[]).filter(f=>!f.generated)],lines:x.ribs.map(r=>r.pts),line:s.line??1,ribs:x.ribs.map(({tag,owner})=>({tag,owner})),topology:{edges:m.edges,faces:m.faces,pts:m.pts}}
}
export function moduleBlock(kind,cx,cy,w,g=makeGraph(kind),id=uid()){
 return compile({...block(moduleTypes[kind],cx,cy,w,100,rectPts,0,'inherit',id),graph:g,line:1})
}
export function stackLayout(shapes){
 const byId=new Map(shapes.map(q=>[q.id,q])),done=new Map(),active=new Set()
 function place(s){
  if(done.has(s.id))return done.get(s.id)
  if(active.has(s.id))throw Error('叠放关系存在循环')
  active.add(s.id)
  let r=s
  if(s.mount&&s.graph){
   const parent=byId.get(s.mount)
   if(!parent?.graph)r={...s,mount:undefined}
   else{
    const a=place(parent)
    const graph={...s.graph,seam:a.graph.seam,depth:a.graph.depth,slope:a.graph.slope}
    r=compile({...s,graph,w:a.w,rot:a.rot})
    let v=(r.h-a.h)*.5-r.w*graph.ratio,angle=a.rot*Math.PI/180
    r={...r,cx:rnd(a.cx-Math.sin(angle)*v),cy:rnd(a.cy+Math.cos(angle)*v)}
   }
  }
  active.delete(s.id);done.set(s.id,r);return r
 }
 return shapes.map(place)
}
export function tied(shapes,s){
 const ids=new Set([s.id])
 for(let k=0;k<shapes.length;k++){
  let n=ids.size
  for(let v of shapes)if(v.graph){
   if(ids.has(v.mount))ids.add(v.id)
   if(ids.has(v.id)&&v.mount)ids.add(v.mount)
  }
  if(ids.size===n)break
 }
 return ids
}
export function editMesh(shapes,s,patch){
 let group=tied(shapes,s)
 const tuple=['seam','slope','depth'].some(k=>k in patch)
 return stackLayout(shapes.map(a=>{
  if(!a.graph||a.graph.family!==s.graph.family&&!(tuple&&group.has(a.id)))return a
  const update=a.graph.family===s.graph.family?patch:Object.fromEntries(Object.entries(patch).filter(([k])=>['seam','slope','depth'].includes(k)))
  return compile({...a,graph:{...a.graph,...update}})
 }))
}
export function spawnAt(shapes,s,kind,shared=false){
 if(s.graph.kind==='roof')throw Error('请先选屋顶下的墙身')
 const next=shapes.find(q=>q.mount===s.id)
 const g=shared?s.graph:makeGraph(kind)
 let unit={...moduleBlock(g.kind,s.cx,s.cy,s.w,g),mount:s.id}
 const arr=shapes.map(q=>q===next?{...q,mount:unit.id}:q)
 arr.splice(shapes.indexOf(s)+1,0,unit)
 return {unit,shapes:stackLayout(arr)}
}
export function towerSheet(){
 const o=blankFlat(1000,1210)
 o.angle=-48;o.weight=1.7;o.ink=.66
 let l=zone('钟楼构件',145,'stone','skeleton')
 const a=moduleBlock('base',500,1000,350,makeGraph('base','gateFamily'),'hall')
 let story=makeGraph('story','standardWall')
 l.shapes=stackLayout([a,...[
  ['levelA','hall',story],['levelB','levelA',story],['dial','levelB',makeGraph('clock','clockface')],['cap','dial',makeGraph('roof','peak')]
 ].map(([id,mount,graph])=>({...moduleBlock(graph.kind,500,900,350,graph,id),mount}))])
 o.layers=[l];return o
}
