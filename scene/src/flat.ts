import {openFit} from './fittings/dock'
import {isFit,mountOf} from './fittings/model'
import {uncover} from './fittings/assemble'
import {finish} from './ifx/finish'
import {solve,editShapes,family} from './joints'
import {sentinel} from './rig'
import {towerSheet,editMesh,spawnAt,stackLayout,tied,compile} from './structure'
import {create} from 'zustand'
import {api,restore,createMap} from './document'
import {useSession,ui,set,es,doc,stage,plan,note,warn,results,snapDoc,guarded,update,loadProject,switchMap,close,checkpoint,dialog} from './control'
import {zone,block,uid,harbor,ovalPts,rectPts,bounds,blankFlat,fromSource,rnd,clamp} from './block'
import {loadAssetManifest} from './base/lib/assets'
export const defaults={unitMode:'loose',unitSite:'east',unitScale:'fit',pass:null,passArt:null,role:'right',fmat:'inherit',gap:2,candidate:null,facet:-1,markLine:'',zone:'',shape:'',tool:'select',mode:'gray',side:'parts',level:2,region:null,solo:false,view:{x:0,y:0,k:1},split:.50,snap:1,guide:false,cut:false,query:'',cat:'',n:54,threshold:80,dirtyZone:'',cursor:null}
export const useInk=create(()=>({...defaults,pieces:[],maps:null}))
export const ink=useInk.getState,mark=useInk.setState
export function loadParts(){
 if(ink().pieces.length)return Promise.resolve(ink().pieces)
 return Promise.all([api('flat/catalog'),api('flat/lines')]).then(([pieces,lines])=>{for(let p of pieces)p.lines=lines[p.key]||[];mark({pieces});return pieces})
}
export async function loadMaps(){
 let maps=await loadAssetManifest();mark({maps});return maps
}
export const plate=k=>'/api/flat/image?k='+encodeURIComponent(k)
export const art=()=>doc().flat
export const selectedZone=(o=art(),c=ink())=>o?.layers?.find(l=>l.id===c.zone)||o?.layers?.at(-1)
export const selectedBlock=(o=art(),c=ink())=>selectedZone(o,c)?.shapes.find(x=>x.id===c.shape)
export const chooseZone=(id,shape='')=>mark({candidate:null,facet:-1,zone:id,shape,region:id===ink().zone?ink().region:null,tool:['points','select'].includes(ink().tool)&&shape?ink().tool:'select'})
export const zoneIndex=(id,o=art())=>o.layers.findIndex(l=>l.id===id)
export function showFlat(){
 stage?.abort()
 if(!art())return dialog('flatNew')
 set({desk:'flat',lastDesk:'flat',plan:false})
 requestAnimationFrame(()=>checkpoint())
}
export function resetInk(o=art()){
 const wanted=o?.ifx?.focus,home=wanted&&o.layers.find(l=>l.shapes.some(s=>s.id===wanted))
 mark({...defaults,shape:home?wanted:'',zone:home?.id||o?.layers.find(l=>l.id==='tower')?.id||o?.layers.at(-1)?.id||'',mode:o?.layers.some(l=>l.print)?'paint':'gray'})
}
export async function newArt(type,w=1600,h=900){
 const map=doc(),d=type==='rig'?createMap('拾铃使 · 关节构造体',12,12.9,'void',100):type==='tower'?createMap('结构习作 · 七号钟楼',10,12.1,'void',100):type==='example'?createMap('海港 · 钟楼',20,11.25,'void'):type==='empty'?createMap('新建灰形',w/80,h/80,'void'):null
 let o=type==='rig'?sentinel():type==='tower'?towerSheet():type==='example'?harbor(await loadParts()):type==='trace'?await fromMap(map):blankFlat(w,h)
 if(d){
   d.flat=o;d.bench.tab='flat'
   await switchMap(d)
 }else{
   if(doc()!==map)throw Error('场景已更改，请重试')
   update(d=>({...d,flat:o}));close()
 }
 resetInk(o);if(type==='rig')mark({shape:'rarm',tool:'hinge'});if(type==='tower')mark({shape:'levelB',tool:'mesh'});showFlat()
}
export const openUnit=(key:string,fitType=null)=>guarded('准备结构件的独立副本',async()=>{
 if(!/^[a-f0-9]{24}$/.test(key))throw Error('无效的结构件编号')
 const data=await api('units?key='+key)
 if(data.format!=='studio.shape/1')throw Error('无法识别结构件')
 const orig=data.art
 await api('flat/validate',{art:orig})
 if(!Number.isFinite(orig.scale)||orig.scale<=0)throw Error('无效的结构件原尺寸')
 // Unit files are tightly framed for the shelf. Leave room for additional parts at the original scale.
 const fitted=orig.ifx?.mode==='specimen'
 const sx=fitted?1:Math.min(1/orig.scale,2120/orig.w,1860/orig.h)
 const stack=orig.layers.length===1&&orig.layers[0].shapes.every(t=>t.graph)
 const w=fitted?orig.w:Math.max(stack?1060:1600,Math.ceil(orig.w*sx+270))
 const h=fitted?orig.h:Math.max(stack?1480:1330,Math.ceil(orig.h*sx+270))
 const stair=stack&&orig.layers[0].shapes.length===1&&orig.layers[0].shapes[0]?.graph.kind==='base'
 const cy=stair?h-140-orig.h*sx/2:h/2
 const o={...orig,w,h,scale:undefined,layers:orig.layers.map(l=>({...l,libraryKey:key,shapes:solve(stackLayout(l.shapes.map(t=>{
  const r={...t,cx:rnd((t.cx-orig.w/2)*sx+w/2),cy:rnd((t.cy-orig.h/2)*sx+cy),w:rnd(t.w*sx),h:rnd(t.h*sx)}
  return t.graph?compile(r):r
 })))}))}
 await api('flat/validate',{art:o})
 const d=createMap(data.name+' · 副本',Math.max(o.w/80,3),Math.max(o.h/80,3),'void',80)
 d.flat=o;d.bench.tab='flat'
 await switchMap(d)
 const l=o.layers.find(q=>q.shapes.some(v=>v.graph||v.joint))||o.layers.at(-1)
 const item=l.shapes.find(t=>t.id===orig.ifx?.focus)||l.shapes.find(t=>t.graph?.kind==='story')||l.shapes.find(t=>t.graph)||l.shapes.find(t=>t.id==='rarm')||l.shapes.find(t=>!t.joint)
 chooseZone(l.id,item?.id)
 mark({side:'list',tool:item?.graph?'mesh':l.shapes.some(t=>t.joint)?'hinge':'select',mode:'gray'})
 showFlat()
 if(fitType)openFit(l,item||l.shapes.find(q=>q.joint),fitType)
})
export const startArt=(...args)=>guarded('正在准备分层画板',()=>newArt(...args))
export function changeArt(patch){
 const o=art()
 const newer=typeof patch==='function'?patch(o):{...o,...patch}
 if(newer!==o){
  if(['classified','mono','light'].includes(ink().mode))mark({mode:'gray'})
  update(d=>({...d,flat:newer}))
 }
}
export const assertUnlocked=l=>{if(!l||l.lock)throw Error(l?'请先解锁该分区':'请先选择一个分区')}
export const noLock=l=>{if(l&&!l.lock)return true;note('已锁定。请先解锁该分区','error');return false}
export const changeZone=(patch,l=selectedZone(),geometry=false)=>{
 if(l.lock&&Object.keys(patch).some(k=>!['lock','hidden'].includes(k)))return noLock(l)
 const stale=Object.keys(patch).some(k=>['mat','gray','seed','style','detail','ink','line','face'].includes(k))
 changeArt(o=>({...o,layers:o.layers.map(z=>z.id!==l.id?z:{...z,...patch,...(geometry?{print:undefined,stale:false,partial:false}:stale?{stale:!!z.print}:{})}),...(geometry||stale?{proof:undefined}:{})}))
}
export function changeShape(patch,s=selectedBlock(),l=selectedZone()){
 if(!s||!noLock(l))return
 if(isFit(s))return note('请从「连接与蒙皮」调整构件，或先固定成普通形体')
 if(s.forge&&Array.isArray(patch.facets))patch={...patch,facets:patch.facets.map(f=>
  s.facets?.includes(f)?f:{...f,directional:true})}
 const geometry=Object.keys(patch).some(k=>!['v','mat','name','lines','strokes','line','facets','edits','face'].includes(k))
 let shapes=l.shapes.map(q=>q.id===s.id?{...q,...patch}:q)
 if(s.graph&&geometry){
  if(patch.pts||patch.cut!=null||'h'in patch&&!('w'in patch))return note('构件用“层高”和“共边”调形。可转普通形体单独修边')
  const ids=tied(l.shapes,s)
  const root=l.shapes.find(q=>ids.has(q.id)&&!q.mount)||s
  const ch=Object.fromEntries(['cx','cy','w','rot'].filter(k=>k in patch).map(k=>[k,k==='cx'||k==='cy'?root[k]+patch[k]-s[k]:patch[k]]))
  const up=stackLayout(l.shapes.map(q=>q.id===root.id?compile({...q,...ch}):q.id===s.id?{...q,...(!ch.w?{name:patch.name||q.name}:{})}:q))
  shapes=up
 }else if(geometry&&l.shapes.some(v=>v.joint)){
  try{shapes=editShapes(l.shapes,s,patch)}catch(e){warn(e);return}
 }
 changeZone({shapes,...(!geometry&&!patch.name?{stale:!!l.print}:{})},l,geometry)
}
export function addShape(s,l=selectedZone()){
 if(!noLock(l))return
 if(l.hidden)return note('请先显示目标分区','error')
 if(art().layers.reduce((n,l)=>n+l.shapes.length,0)>=3000)return note('画板已经有 3000 块，请拆到另一张画板','error')
 changeZone({shapes:[...l.shapes,s]},l,true)
 chooseZone(l.id,s.id);mark({tool:'select',mode:'gray'})
}
export function newZone(name=''){
 const o=art(),i=zoneIndex(selectedZone().id)+1
 if(o.layers.length>=64)return note('每张画板最多 64 个分区','error')
 const z=zone(name||'分区 '+(o.layers.length+1),Math.max(34,selectedZone().gray-22))
 const ls=[...o.layers];ls.splice(i,0,z);changeArt({layers:ls});chooseZone(z.id)
}
export function duplicateShape(){
 let s=selectedBlock()
 if(isFit(s))return note('要复制连接构件，请复制它所属的支链')
 if(s)addShape({...s,id:uid(),joint:undefined,graph:s.graph?{...s.graph,family:uid()}:undefined,mount:undefined,cx:s.cx+20,cy:s.cy+20,name:s.name+' 副本'})
}
export function duplicateZone(){
 const o=art(),a=selectedZone(),i=zoneIndex(a.id),ls=[...o.layers]
 if(ls.length>=64)return note('每张画板最多 64 个分区','error')
 const ids=new Map(a.shapes.map(s=>[s.id,uid()])),families=new Map(a.shapes.filter(s=>s.graph).map(s=>[s.graph.family,uid()]))
 const z={...a,id:uid(),name:a.name+' 副本',lock:false,shapes:a.shapes.map(r=>({...r,id:ids.get(r.id),mount:ids.get(r.mount),joint:r.joint?{...r.joint,to:ids.get(r.joint.to)}:undefined,graph:r.graph?{...r.graph,family:families.get(r.graph.family)}:undefined}))}
 ls.splice(i+1,0,z);changeArt({layers:ls});chooseZone(z.id)
}
export function removeZone(){
 const o=art(),l=selectedZone()
 if(!noLock(l))return
 if(o.layers.length===1)return note('请至少保留一个分区')
 const ls=o.layers.filter(a=>a.id!==l.id);changeArt({layers:ls});chooseZone(ls.at(-1).id)
}
export function removeShape(){
 const l=selectedZone(),s=selectedBlock()
 if(!s||!noLock(l))return
 if(isFit(s)){changeZone({shapes:uncover(l.shapes,s)},l,true);chooseZone(l.id,s.joint?.to||'');return}
 let base=l.shapes
 for(const fit of l.shapes.filter(a=>isFit(a)&&(a.joint?.to===s.id||l.shapes.some(c=>c.id===a.joint?.to&&c.joint?.to===s.id))))base=uncover(base,fit)
 changeZone({shapes:stackLayout(base.filter(a=>a.id!==s.id).map(q=>q.joint?.to===s.id?{...q,joint:undefined}:q.mount===s.id?{...q,mount:s.mount}:q))},l,true)
 mark({shape:'',tool:'select'})
}
export function stepOrder(isShape,inc){
 const l=selectedZone()
 if(!noLock(l))return
 const a=[...(isShape?l.shapes:art().layers)],i=a.findIndex(it=>it.id===(isShape?ink().shape:l.id)),j=clamp(i+inc,0,a.length-1)
 if(i<0||i===j)return
 if(isShape&&a[i].graph&&tied(a,a[i]).size>1)return note('先脱开接口，或调整整个分区的前后顺序')
 if(!isShape&&a.slice(Math.min(i,j),Math.max(i,j)+1).some(z=>z.lock))return note('不能跨过锁定的分区，请先解锁')
 a.splice(j,0,...a.splice(i,1))
 if(isShape)changeZone({shapes:a},l,true);else changeArt({layers:a})
}
export function transfer(id,s=selectedBlock()){
 const o=art(),l=selectedZone(),target=o.layers.find(k=>k.id===id)
 if(!s||!noLock(l)||!noLock(target)||target===l)return
 if(family(l.shapes,s).size>1)return note('相接的构件请先脱开接口')
 const newShape={...s,id:uid(),mount:undefined}
 changeArt({layers:o.layers.map(z=>z===l?{...l,shapes:l.shapes.filter(x=>x!==s),print:undefined,partial:false}:z===target?{...z,shapes:[...z.shapes,newShape],print:undefined,partial:false}:z)})
 chooseZone(target.id,newShape.id)
}
export async function traceFile(file){
 if(!file)return
 if(!/image\/(jpeg|webp|png)/.test(file.type))throw Error('请用 PNG、WebP 或 JPG')
 let v=await api('flat/trace?threshold='+ink().threshold,file)
 return {key:'file:'+uid(),name:file.name,source:'本机文件 · '+file.name,...v}
}
export async function resolveItem(item){
 if(item instanceof File)return traceFile(item)
 if(item.rings)return item
 const v=await api('flat/tile?index='+item.index)
 return {...v,key:'tile:'+item.index,name:item.name,source:item.group,origin:item.url}
}
export async function insert(item,point=null){
 const o=art(),l=selectedZone()
 if(!o||!noLock(l))return
 await guarded('正在从蒙版提取灰形',async()=>{
  let x=await resolveItem(item)
  if(o!==art())throw Error('画板已改变')
  const w=Math.min(o.w*.27,o.h*.55*x.width/x.height)
  let s=fromSource(x,point?.x??o.w/2,point?.y??o.h/2,w,ink().level)
  addShape({...s,cut:ink().cut},l)
  if(x.method?.includes('阈值'))note('已按明度提取外轮廓。用「改点」或减形修边')
 })
}
export async function paint(ids=null,region=null){
 const o=art()
 if(!o)throw Error('没有二维分区')
 const act=ids||o.layers.filter(l=>!l.lock&&!l.hidden&&l.shapes.length).map(l=>l.id)
 const reply=await finish(snapDoc(),act,region)
 if(o!==art())throw Error('渲染中画板发生变化，保留现有内容，请重试')
 const layers=o.layers.map(l=>reply.prints[l.id]?{...l,print:reply.prints[l.id],stale:false,partial:!!region}:l)
 changeArt({layers,proof:reply});mark({mode:'paint'})
 return reply
}
export const renderZone=(all=false,box=undefined)=>guarded(all?'正在统一渲染可见未锁区':box?'正在重绘框选区域':'正在渲染当前分区',async()=>{
 const r=await paint(all?null:[selectedZone().id],box)
 const n=r.proof.reduce((a,k)=>a+k.changed,0)
 note((box?'框外 0 像素改变':r.proof.length+' 区已渲染')+' · '+n.toLocaleString('en-US')+' 像素更新 · '+r.kept.length+' 区保留')
 return r
})
export async function deliverFlat(){
 if(!art())throw Error('请先建立灰形分区')
 const j=await api('flat/export',{project:snapDoc()})
 set({jobs:[j,...ui().jobs].slice(0,50),jobId:j.id,lastJob:ui().lastJob?.state==='busy'?ui().lastJob:j})
 return j
}
export const exportFlat=()=>guarded('正在输出 PNG、分层 ORA 和矢量灰形',async()=>{
 const j=await deliverFlat();results(j.id)
})
export async function fromMap(d){
 let scale=Math.min(1,2048/Math.max(d.width,d.height))
 const o=blankFlat(Math.max(128,Math.ceil(d.width*scale)),Math.max(128,Math.ceil(d.height*scale)))
 const floor=zone('底色',46,'plain'),ground=zone('地面',142,'stone'),rooms=zone('房间',164,'stone'),walls=zone('墙与门',75,'steel'),props=zone('道具',94,'wood'),tokens=zone('棋子',200,'brass')
 o.layers=[floor,ground,rooms,walls,props,tokens]
 floor.shapes.push(block('底板',o.w/2,o.h/2,o.w,o.h))
 let total=d.tiles.length
 if(total>2300)throw Error('超过 2300 个图块，请先拆成小地图')
 let byURL=new Map((await loadMaps()).images.map((v,index)=>[v.url,{...v,index}])),cache=new Map()
 let fallback=0,extracted=0
 for(let t of d.tiles){
  if(t.m3?.hidden||d.layers[t.layer]?.visible===false)continue
  const layer=t.layer==='terrain'?ground:props
  const x=(t.x+t.width/2)*scale,y=(t.y+t.height/2)*scale,w=t.width*scale,h=t.height*scale
  let shape=block(t.name,x,y,w,h)
  const src=byURL.get(t.url)
  if(!t.crop&&src&&layer===props){
    if(!cache.has(src.index)){
     set({busy:'提取平面道具轮廓 · '+(cache.size+1)+' 种'})
     try{cache.set(src.index,await resolveItem(src))}catch{cache.set(src.index,null)}
    }
    const item=cache.get(src.index)
    if(item){
     shape={...fromSource(item,x,y,w,2),h}
     if(t.flipX||t.flipY){
      const flip=rows=>rows.map(points=>points.map((v,i)=>i%2?t.flipY?1-v:v:t.flipX?1-v:v))
      shape.pts=flip(shape.pts);shape.variants=shape.variants.map(flip);if(shape.lines)shape.lines=flip(shape.lines)
     }
     extracted++
    }else fallback++
  }else if(layer===props)fallback++
  shape.rot=t.rotation||0;layer.shapes.push(shape)
 }
 for(let r of d.rooms)rooms.shapes.push(block(r.name||'房间',(r.x+r.width/2)*scale,(r.y+r.height/2)*scale,r.width*scale,r.height*scale))
 for(let r of d.walls){
  for(let i=2;i<r.points.length;i+=2){
   let [x,y,X,Y]=r.points.slice(i-2,i+2).map(v=>v*scale)
   let b=block(r.kind==='door'?'门':'墙',(x+X)/2,(y+Y)/2,Math.hypot(X-x,Y-y),Math.max(2,(r.width||d.grid.size*.13)*scale),rectPts,r.kind==='door'?55:0,r.kind==='door'?'wood':'inherit')
   b.rot=Math.atan2(Y-y,X-x)*180/Math.PI;walls.shapes.push(b)
  }
 }
 for(let t of d.tokens)tokens.shapes.push(block(t.label||'棋子',t.x*scale,t.y*scale,(t.radius*2||d.grid.size)*scale,(t.radius*2||d.grid.size)*scale,ovalPts))
 o.layers=o.layers.filter(z=>z.shapes.length)
 o.traced={extracted,fallback}
 if(o.layers.reduce((v,l)=>v+l.shapes.length,0)>3000)throw Error('地图过大，请先分区导出')
 return o
}
