import {enlarge} from './fittings/preview'
import {isFit,drawBox} from './fittings/model'
import {target} from './fittings/assemble'
import {assemblySheet,bookShots} from './ifx/cards'
import {intro,hasBook} from './ifx/catalog'
import {pivot} from './joints'
import {doc,stage,ui,lib,urlFile,planRef} from './control'
import {readPhoto,smallURL,makeSheet,intoURI,mosaic,viewer,inventory,picOf,cameraStill,views} from './studies'
import {codeOf,root,names,tint,signature,safe} from './flow-schema'
import {api,meshKey} from './document'
import {ink,loadParts,selectedBlock} from './flat'
import {palettes,mats} from './block'
import {styles,shelf} from './library'
import {splitOptions} from './geometry'
export const flatP=p=>p?.studio.kind==='flat'
export const piece=(p,key)=>p.studio.uploads?.[key]||(flatP(p)?ink().pieces.find(a=>a.key===key):lib.get(key))
export const chosen=(p,all=false)=>p.studio[all?'refs':'chosen'].map(k=>piece(p,k)).filter(Boolean)
export function search(p,word){
 if(!flatP(p))return shelf(Array.from(lib.values()),word,'all','',[]).slice(0,42)
 let keys=word.toLowerCase().trim().split(/\s+/)
 return ink().pieces.filter(v=>keys.every(z=>[v.name,v.issue,v.key,v.source,v.cat].join(' ').toLowerCase().includes(z))).slice(0,45)
}
let mapCache
const mapStamp=d=>signature([d.bench.id,d.width,d.height,d.grid,d.theme,d.background,d.backgroundOpacity,d.tiles,d.rooms,d.walls,d.tokens,d.layers,d.fog])
// Capture the document bounds, not the pan/zoom of the visible map window.
export function captureMap(d){
 if(!planRef?.getLayers?.().length)return ''
 try{
  const z=planRef.scaleX(),ref=mapStamp(d)
  const photo=planRef.toDataURL({x:planRef.x(),y:planRef.y(),width:z*d.width,height:z*d.height,pixelRatio:Math.min(940/d.width,740/d.height)/z,mimeType:'image/webp',quality:.88})
  if(!photo?.startsWith('data:image/'))return ''
  mapCache={ref,photo}
  return ref
 }catch{return ''}
}
export function geometryStamp(p,d=doc()){
 return signature(flatP(p)?[d.name,d.flat]:[d.name,mapStamp(d),d.bench.stage,d.bench.style,d.bench.azimuth,d.bench.power,d.bench.finish,d.pier3d,JSON.stringify(stage.capture(),(k,v)=>typeof v==='number'?+v.toFixed(4):v)])
}
export function rollup(p,d=doc()){
 if(flatP(p)){
  const z=d.flat.layers,all=z.flatMap(l=>l.shapes)
  return {count:all.length,areas:z.length,locked:z.filter(l=>l.lock).length,prints:z.filter(l=>l.print).length,lines:all.reduce((a,b)=>a+(b.lines?.length||0),0),mesh:all.filter(v=>v.graph).length,joints:all.filter(v=>v.joint).length,faces:all.reduce((a,b)=>a+(b.facets?.length||0),0),stale:z.filter(l=>l.stale).length}
 }
 const rows=inventory(d,false)
 return {count:rows.reduce((a,b)=>a+b.n,0),zones:rows.length,missing:ui().errors.length}
}
export function describe(p,d=doc()){
 const v=rollup(p,d)
 return flatP(p)?[v.areas+' 区',v.count+' 形体',v.joints?v.joints+' 关节':v.mesh?v.mesh+' 共边构件':'',v.prints+' 底片',v.stale?'待重绘 '+v.stale:''].filter(Boolean).join(' · '):[v.count+' 件',v.zones+' 种模块',d.rooms.length+' 房间',v.missing?'缺件 '+v.missing:''].filter(Boolean).join(' · ')
}
export const paints=p=>flatP(p)?palettes[doc().flat.style]:styles[doc().bench.style]?.name
export function parts(p){
 const rows=inventory(doc(),false),list=[]
 for(const r of rows){
  const t=doc().tiles.find(x=>r.target===x.id)
  if(!r.item||!t)continue
  const opts=splitOptions(t,lib)
  if(opts.length)list.push(...opts.map(it=>({...it,parent:t.id,group:r.name})).slice(0,12))
  else list.push(r.item)
  if(list.length>50)break
 }
 return list
}
export function getShot(p,c){
 if(!c)return ''
 const k=codeOf(c)
 return k==='image'?p.assets[c.assetId]:p.studio.shots?.[k]||''
}
export function latest(p){return p.studio.results?.job}
export function status(p,k){
 const f=flatP(p),v=rollup(p),o=doc().flat,s=p.studio,rows=s.receipts,j=latest(p)
 return ({
 ...(f?intro(o):{}),
 refs:s.refs.length+' 个候选 · 勾选 '+s.chosen.length,brief:'可在「织」直接修改',
 concept:describe(p),joint:v.joints+' 个关节 · '+(doc().flat?.layers.some(l=>l.shapes.some(isFit))?'连接与蒙皮':'父子相连'),module:v.mesh?v.mesh+' 个参数构件 · 共享接口':'可加入参数化构件',
 views:'等比例正交投影 · 正 / 侧 / 俯',parts:f?hasBook(o)?'按形体查找 · '+v.count+' 件':'按区拆分 · '+v.areas+' 区':'含可拆装配组和独立件',list:f?hasBook(o)?'按构造部位清点 · '+v.count+' 件':v.areas+' 分区 · '+v.locked+' 已锁定':v.zones+' 种 · 共 '+v.count+' 件',
 layers:v.areas+' 层 · '+v.locked+' 锁定',line:v.lines+' 条内线 · 可另看纯线稿',faces:s.shots?.marks?'体积推测 / 已标面 · '+v.faces+' 个子面':v.faces+' 个子面 · 伪色表示朝向',
 light:f?'主光 '+o.angle+'° · 保留结构线':'',materials:paints(p),plates:f?v.prints+' / '+v.areas+' 已渲染'+(v.stale?' · '+v.stale+' 待重绘':''):'',
 lookup:'可用件 '+lib.size+' · 缺件记录 '+s.missing.length,clay:'统一白模 · 原材质关闭',
 assembly:f?v.prints?'按分区混合 · '+v.prints+' 区有底片':'当前为灰稿 · 等待分区渲染':paints(p)+' · 轨道查看',
 map:(p.studio.mapStamp?'地图原稿 · ':'俯视投影 · ')+doc().rooms.length+' 个房间 · '+doc().walls.length+' 段墙门',
 array:v.zones+' 件 · 合并重复件',compare:'灰稿 / 当前合成',output:j?.message||'待输出 · 当前合成预览',
 events:rows.at(-1)?.text||'尚未提交操作',image:'来自织的图片'
 })[k]||''
}
const toURL=a=>({name:a.name,url:picOf(a)})
export async function gallery(p){
 let a=chosen(p,true).slice(0,9),picked=chosen(p)
 const list=(picked.length?picked:a).slice(0,9)
 return list.length?await mosaic(list.map(toURL),720,Math.ceil(list.length/3)*208,Math.min(3,list.length)):''
}
export function textThumb(rows,header='',h=357){
 const g=makeSheet(554,h)
 g.fillStyle='#172125';g.fillRect(0,0,554,h)
 let y=20
 if(header){
  g.fillStyle='#93c9ba';g.font='18px Microsoft YaHei UI';g.fillText(header,17,36,515);y=58
 }
 for(let v of rows.slice(0,8)){
  let left=v[0],right=v[1]
  if(y>h-22)break
  g.fillStyle='#ccd8d9';g.textAlign='left';g.font='19px Microsoft YaHei UI';g.fillText(String(left).slice(0,31),17,y+14,right?336:515)
  if(right){g.fillStyle='#e7b27b';g.textAlign='right';g.fillText(String(right),532,y+14,156)}
  g.fillStyle='#2b383c';g.fillRect(16,y+26,520,1);y+=40
 }
 return intoURI(g)
}
export async function collect(p){
 const s=p.studio,d=doc(),f=flatP(p),v=rollup(p,d),rows=inventory(d,f)
 const photos:any={}
 if(f){
  await loadParts()
  const r=await api('flat/previews',{art:d.flat})
  const {parts,counts,...other}=r
  Object.assign(photos,other)
  if(hasBook(d.flat))await bookShots(d.flat,photos)
  s.zonePhotos=parts;s.counts=counts
  photos.parts=parts.length?await mosaic(parts.slice(0,9),716,480,3):photos.concept
  const have=parts.filter(l=>l.printed)
  photos.plates=have.length?await mosaic(have.slice(0,9),716,480,3):photos.layers
  photos.compare=await mosaic([{name:'保留结构线',url:r.concept},{name:'当前合成',url:r.assembly}],930,380,2)
  photos.module=v.mesh?photos.pencil:photos.concept
  if(v.joints){
   const source=await readPhoto(photos.concept)
   const g=makeSheet(source.width,source.height),scale=source.width/d.flat.w
   g.globalAlpha=.66;g.drawImage(source,0,0);g.globalAlpha=1;g.scale(scale,source.height/d.flat.h)
   for(let l of d.flat.layers){
    if(l.hidden)continue
    let map=new Map(l.shapes.map(s=>[s.id,s]))
    for(let t of l.shapes)if(t.joint&&map.has(t.joint.to)){
     const q=map.get(t.joint.to),a=pivot(q,q.joint?.pin||[.5,.5]),b=pivot(t,t.joint.pin)
     g.lineWidth=1.8/scale;g.strokeStyle='#88dfc5'
     g.beginPath();g.moveTo(...a);g.lineTo(...b);g.lineTo(t.cx,t.cy);g.stroke()
     g.beginPath();g.arc(...b,4/scale,0,Math.PI*2);g.fillStyle='#ffd393';g.fill();g.strokeStyle='#473c2d';g.lineWidth=1.4/scale;g.stroke()
    }
   }
   photos.joint=intoURI(g)
   const layer=d.flat.layers.find(q=>!q.hidden&&q.shapes.some(isFit))
   if(layer){
    const fit=layer.shapes.find(q=>isFit(q)&&q.joint?.to===ink().shape)||layer.shapes.find(isFit)
    const found=target(layer.shapes,fit.id)
    if(found){
     const box=drawBox(found.p,found.s,fit.fit,.96)
     const skin=await enlarge(d.flat,layer,box,layer.print?'beauty':'gray',420)
     let a={name:'关节联动',url:photos.joint}
     if(fit.web){
      const core={...layer,shapes:layer.shapes.map(s=>s!==fit?s:{...s,...fit.web.lower,fit:{...fit.fit,peel:true}})}
      a={name:fit.web.count+' 条筋束 · 双端附着',url:(await enlarge(d.flat,core,box,'gray',420)).toDataURL('image/png')}
     }
     photos.joint=await mosaic([a,{name:fit.name,url:skin.toDataURL('image/png')}],880,450,2)
    }
   }
  }
  photos.materials=photos.assembly
 }else{
  if(!stage?.loaded)throw Error('三维构件还在加载')
  photos.concept=await cameraStill(true)
  photos.clay=await cameraStill(true,'iso')
  const ref=mapStamp(d)
  photos.map=mapCache?.ref===ref?mapCache.photo:s.mapStamp===ref?s.shots?.map:null
  s.mapStamp=photos.map?ref:''
  if(!photos.map)photos.map=await cameraStill(true,'top')
  photos.assembly=photos.materials=await cameraStill(false)
  s.views=Object.fromEntries(await Promise.all(Object.entries(views()).map(async([k,a])=>[k,await smallURL(a)])))
  photos.views=await mosaic(Object.entries(s.views).map(([name,url])=>({name,url})),1120,320,3)
  const host=document.createElement('div')
  let a
  try{
   if(v.count){
    a=viewer(host,'array',false,false)
    photos.array=a?.data()
   }
  }finally{a?.finish()}
  if(!photos.array)photos.array=textThumb([['请先从馆藏加入构件']],'空阵列')
  let opts=parts(p).slice(0,9)
  photos.parts=opts.length?await mosaic(opts.map(toURL),680,416,3):photos.array
 }
 photos.list=textThumb(rows.map(r=>[r.index+'  '+r.name,'× '+r.n]),describe(p))
 if(f&&hasBook(d.flat)){
  const trays=assemblySheet(d.flat)
  photos.parts=trays.photos
  photos.list=textThumb(trays.groups.map(([k,n])=>[k,'× '+n]),'构造部位 · '+trays.groups.length+' 组')
 }
 photos.refs=await gallery(p)
 photos.lookup=photos.refs
 photos.output=photos.assembly
 s.shots=photos
 s.fingerprint=geometryStamp(p)
 if(f&&hasBook(d.flat)&&s.results?.ref&&s.results.ref!==s.fingerprint)s.results={}
 s.proofDate=Date.now()
 return photos
}
// Native Weave can show an actual embedded proof even when the studio is offline.
export async function nativeCards(p){
 const s=p.studio,a=s.shots||{}
 a.refs=await gallery(p);a.lookup=a.refs
 a.events=textThumb(s.receipts.slice(-7).reverse().map(e=>[e.text,e.time]),'本地工坊 · 最近回执')
 const j=latest(p)
 const preview=['png','flat','top','view'].find(key=>j?.files?.includes(key))
 if(j?.state==='done'&&preview)a.output=await smallURL(urlFile(j,preview)).catch(()=>a.assembly)
 for(let c of root(p).cards){
  const k=codeOf(c)
  if(!c.flow||['brief','note','image'].includes(k))continue
  const id='proof_'+c.id,accent=tint[k]||'#90bbb8',footer=status(p,k),w=534,h=Math.min(690,Math.max(260,Math.round(w*c.h/c.w)))
  const g=makeSheet(w,h)
  g.fillStyle='#162125';g.fillRect(0,0,w,h)
  g.fillStyle=accent;g.fillRect(0,0,7,h);g.font='bold 25px Microsoft YaHei UI';g.fillText(names[k],22,39)
  const im=a[k]&&await readPhoto(a[k]).catch(()=>null)
  if(im){
   let scale=Math.min((w-34)/im.width,(h-101)/im.height),tw=im.width*scale,th=im.height*scale
   g.drawImage(im,(w-tw)/2,(h-th)/2,tw,th)
  }else{g.fillStyle='#92a3ac';g.font='23px Microsoft YaHei UI';g.fillText('等待输入',30,h/2)}
  g.fillStyle='#cfdbdf';g.font='18px Microsoft YaHei UI';g.fillText(footer,21,h-17,w-37)
  p.assets[id]=intoURI(g,.90)
  c.kind='image';c.assetId=id;c.flow.caption=footer
 }
}
