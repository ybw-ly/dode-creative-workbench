// Source evidence is part of a local project, never an input to surface shading.
export const stepNames={folios:'画册原页',isolate:'提取轮廓',splitter:'切口与分件',socket:'插接试装',origins:'跨册装配',finish:'统一表面'}
export const stepInfo={
 folios:'框对应主库中的原始版位。PDF 按文件页，EPUB 按包内图片定位。下方可切换本批来源。',
 isolate:'三种候选在同一框内比较。原图只用于提取几何。检查纸色、邻图、字行和细须。',
 splitter:'金线是程序建议的切口。拉开看切下的实件，必要时可以另划一刀。保留原始轮廓供回退。',
 socket:'金色是插入轴，蓝色是末端。选零件与接收件后先试装，再决定是否装进工程。',
 origins:'按画册选框上色，灰色为规则补件。点中装配件能反查它的剪切位置。',
 finish:'每个选区从同一主光方向按形体重新着色。试灯是临时预览，写入后可以导出带结构源文件的分层包。'
}
export const stepTint={folios:'#d8ba8d',isolate:'#c1c5de',splitter:'#edb579',socket:'#ec957a',origins:'#7fcbcd',finish:'#f0ce89'}
export const trail=['folios','isolate','splitter','socket','origins','joint','concept','line','faces','light','materials','finish','plates','assembly','compare','output','events']
export const seriesNames={sal:'明暗对比区',ink:'墨色连通区',mix:'组合轮廓'}
export const sourceColors=['#61beb1','#e59a69','#91a5d2','#dfc065','#bb99c8','#a1c57a','#e07e87','#72c0db']
export const usable=u=>typeof u==='string'&&/^data:image\/(png|webp|jpeg);base64,/.test(u)
export function records(o){
 return Array.isArray(o?.ifx?.records)?o.ifx.records.filter(r=>r?.schema==='ifx.partition/1'&&r.ref?.key&&r.pics&&Array.isArray(r.pieces)&&r.pieces.length>0&&r.pieces.length<=64&&usable(r.pics.page)&&usable(r.pics.crop)).slice(0,36):[]
}
export function hasBook(o){return !!records(o).length}
export function inherit(o,extra=null){
 const sources=new Map(records(o).map(r=>[r.ref.key,r]))
 for(let r of records(extra))sources.set(r.ref.key,r)
 const refs=new Set(o.layers.flatMap(l=>l.shapes.map(s=>s.source?.asset)))
 let rows=Array.from(sources.values()).filter(r=>refs.has(r.ref.key))
 if(!rows.length)return o
 return {...o,ifx:{...extra?.ifx,...o.ifx,records:rows}}
}
export const pageName=r=>r.ref.format==='PDF'?'PDF 第 '+r.ref.seq+' 页':'EPUB 图序 '+r.ref.seq+' · '+r.ref.member
export const sourceOf=(o,s)=>records(o).find(r=>r.ref.key===s?.source?.asset)
export const origins=(o,r)=>o.layers.flatMap(l=>l.shapes).filter(s=>s.source?.asset===r.ref.key)
export const ixNames=k=>Object.hasOwn(stepNames,k)
export function intro(o){
 const r=records(o),f=o.ifx
 if(!r.length)return {}
 return {folios:new Set(r.map(q=>q.ref.bookID)).size+' 册 · '+r.length+' 个版位',isolate:'显著区 / 墨色 / 组合',splitter:r.reduce((n,t)=>n+t.cuts.length,0)+' 刀 · '+r.reduce((n,t)=>n+t.pieces.length-1,0)+' 件',socket:'试装、改轴和存入结构件',origins:'按形体回查原页与装配点',finish:(f?.finish==='hull'?'舱内旧漆':f?.finish==='base'?'分区平涂':'冷光釉面')+' · '+o.angle+'°'}
}
export function usePages(plan,deps,d,s){
 const o=d.flat,r=records(o)
 if(!r.length)return
 const refs=r.map(v=>{
  if(/^P\d{3}$/.test(v.ref.key))return 'i:'+v.ref.key
  const key='ref_'+v.ref.key
  s.uploads[key]={key,photo:v.pics.crop,name:v.ref.oid+' · '+v.ref.book}
  return key
 })
 s.refs=[...new Set(refs)]
 const sourceKeys=new Set(plan.map(v=>v[0]))
 const tracks=[
  ['folios','isolate','splitter','socket','refs','brief'],
  ['line','concept','joint','origins','parts','list'],
  ['faces','light','materials','finish','plates','layers'],
  ['','events','output','compare','assembly','']
 ]
 plan.length=0;deps.length=0
 for(const key of [...trail,'refs','brief','parts','list','layers']){
  const y=tracks.findIndex(t=>t.includes(key))
  if(y<0||!sourceKeys.has(key)&&!ixNames(key))continue
  plan.push([key,tracks[y].indexOf(key)*418,16+375*y])
 }
 if(!sourceKeys.has('joint'))deps.push(['origins','concept','形体'])
 const keys=new Set(plan.map(v=>v[0]))
 const bridge=(a,b,label,dashed=false)=>{if(keys.has(a)&&keys.has(b))deps.push([a,b,label,dashed])}
 const chain=(names,words)=>names.slice(1).forEach((t,i)=>bridge(names[i],t,words[i]))
 chain(['folios','isolate','splitter','socket','origins','joint','concept','line','faces','light','materials','finish','plates','assembly','compare','output','events'],['版位','外轮廓','子件','接入','联动','堆砌','内线','分面','明暗','色组','试灯','底片','合成','校对','出件','写回'])
 bridge('refs','brief','参考');bridge('brief','list','要求',true)
 bridge('origins','parts','拆查');bridge('refs','parts','参考图',true);bridge('parts','list','清单');bridge('list','layers','按层')
 bridge('layers','plates','范围',true)
 s.sourceSteps=true
}
