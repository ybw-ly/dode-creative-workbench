import {stepNames,stepTint,stepInfo,hasBook,usePages} from './ifx/catalog'
import {emptyProject} from './weave/types'
import {uid} from './block'
import {quick} from './library'
export const names={...stepNames,
 refs:'参考与馆藏',brief:'设计要求',concept:'构图草稿',views:'三视图',list:'构件清单',parts:'分件图板',lookup:'查库与替换',clay:'几何校样',materials:'材料与光向',assembly:'成品预览',array:'模块阵列',output:'输出与交接',events:'工坊回执',
 joint:'关节结构',module:'共边构件',line:'结构线分型',faces:'面块标记',light:'无材质明暗',layers:'分层灰稿',plates:'分区底片',compare:'改稿对照',map:'二维地图',note:'补充说明',image:'参考图片'
}
export const tint={...stepTint,refs:'#80d2c7',brief:'#c4b0df',concept:'#f0c088',list:'#8ebada',parts:'#8ebada',views:'#edc48f',materials:'#cfa7dd',assembly:'#ebbb76',output:'#8bceb4',events:'#87c1b5',map:'#8baede',line:'#bbe1d6',light:'#e8cb8e',plates:'#96bcda'}
export const explanations={...stepInfo,
 refs:'通过项目对话找件，或在此搜索。勾选的参考和上游文字可随任务传入项目会话。',brief:'在这里写一直有效的设计条件。临时修改意见放在左侧会话。',concept:'取当前工作台的实际构图。可以加入勾选的构件、存下版本，再交给下一步。',views:'同一个三维场景的正视、侧视和俯视正交投影。',list:'按名称和出处汇总当前实际用件。点一条可在工作台定位。',parts:'从现场的形体或三维实体取样。整件有馆藏分件时，可再拆到组或散件。',lookup:'先查本机可用件。没有合适结果时记下缺件，或导入自制件。',clay:'移除原材料、原贴图与展示装饰，检查三维几何。',materials:'试换全场配色。二维锁定区保留原底片。',assembly:'按选中的风格查看实际成品。',array:'按场内尺寸分开展示用过的模型，重复件只摆一次，保留单件和组装两种视图。',output:'输出的是实际文件，执行后可从卡片取回本机工程和图片。',events:'每次提交后记录执行结果，下一轮项目对话能读到最新回执。',joint:'选一处关节，改相对角度。子件沿关节轴运动，父件和其他分支保持原位。',module:'选择一段构件，拖动墙角或改变开口数量。共边约束维持上下层连接。',line:'几何边与推测的内线分开。补线和自动判断都可以再改。',faces:'实心面可整块标注，也可沿结构线点取或手动圈面。',light:'不使用原纹理。用标定的朝向和统一光向检查体积。二维明暗为面向近似。',layers:'从后向前堆叠的可编辑分区，可以显示、隐藏和锁定。',plates:'只重算选中区；框选重绘只替换框内。',compare:'拖分界查看同一构图的前后效果。',map:'沿用地图格位、墙门和道具，也可以取形到二维分区。',note:'文字会进入连出方向的任务上下文。',image:'画像在本地保存。只有你勾选附图才会传给 AI。'
}
export const makeId=()=> 'scene_'+uid()
export const safe=s=>String(s||'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c])).replace(/\n/g,'<br>')
export const content=(card,max=4000)=>String(card?.html||'').replace(/<br\s*\/?>|<\/p>|<\/div>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&lt;|&gt;|&amp;|&quot;|&#39;|&nbsp;/g,k=>({'&lt;':'<','&gt;':'>','&amp;':'&','&quot;':'"','&#39;':"'",'&nbsp;':' '}[k])).trim().slice(0,typeof max==='number'?max:4000)
export const codeOf=x=>Object.hasOwn(names,x?.flow?.kind)?x.flow.kind:x?.kind==='image'?'image':'note'
export const root=p=>p.boards.find(b=>b.id===p.rootId)
export const normalKind=(p,card)=>codeOf(card)==='refs'&&p.studio.kind==='flat'?'refs':codeOf(card)
export const by=(p,k)=>root(p).cards.find(c=>codeOf(c)===k)
export function link(from,to,label='',dashed=false){
 return {id:'l_'+uid(),from,to,label,dashed,color:dashed?'#ca9e64':'#76b8aa',fromAnchor:{side:'right',t:.5},toAnchor:{side:'left',t:.5}}
}
export function card(kind,x,y,text='',id='card_'+uid()){
 const label=names[kind],compact=['brief','note'].includes(kind)
 return {id,kind:'text',x,y,w:kind==='assembly'?366:304,h:compact?210:kind==='output'?316:294,
 html:compact?safe(text):'<b>'+safe(label)+'</b>',color:compact?'sand':'night',createdAt:Date.now(),flow:{kind,title:label,log:[],previous:[]}}
}
export function newProject(d,type,id){
 const flat=type==='flat',p=emptyProject(d.name+' · '+(flat?'灰形':'搭景')),b=root(p)
 p.id='studio_'+id
 p.studio={version:2,id,kind:type,sceneId:d.bench.id,transcript:[],receipts:[],refs:flat?['i:belfry','i:hut','i:bell','i:coral','i:gull','i:shell']:quick.slice(0,6),chosen:[],uploads:{},query:'',missing:[],versions:[],results:{},camera:{},active:'concept',layout:1}
 b.name='生产画布'
 const intent=flat?d.name+'。先确定灰度和结构线，保留分区边界，只对确认的面补材质。':d.name+'。先校验几何、方向和比例。保留模块接口，定稿后再统一材料和灯光。'
 const plan=flat?
 [['refs',0,18],['brief',0,395],['concept',374,65],['layers',374,431],['module',374,795],['line',750,16],['faces',750,395],['parts',750,762],['light',1130,8],['materials',1130,394],['list',1130,762],['plates',1510,8],['assembly',1510,397],['compare',1940,10],['output',1940,391],['events',1940,760]]:
 [['refs',0,18],['brief',0,398],['map',0,726],['concept',380,53],['clay',380,420],['views',760,21],['list',760,396],['materials',760,771],['parts',1140,21],['lookup',1140,396],['assembly',1540,396],['array',1540,20],['output',1980,396],['events',1980,18]]
 const deps=flat?
 [['refs','concept','选图'],['brief','concept','要求'],['concept','line','边界'],['module','layers','联动'],['layers','line','形体'],['layers','faces','分层'],['layers','parts','按区'],['line','light','线稿'],['faces','light','面向'],['faces','materials','用料'],['parts','list','清点'],['light','plates','明暗'],['materials','plates','配色'],['plates','assembly','合成'],['assembly','output','分层包'],['assembly','compare','成图'],['plates','compare','局改'],['output','events','回执']]:
 [['refs','concept','候选'],['brief','concept','要求'],['map','clay','格位',true],['concept','views','视角'],['clay','views','白模'],['concept','list','分解'],['clay','list','点件'],['list','parts','分类'],['views','parts','形位'],['list','lookup','查库'],['parts','assembly','构件'],['lookup','assembly','替换',true],['materials','assembly','表面'],['assembly','array','展开'],['assembly','output','整场'],['array','output','模块',true],['output','events','回执']]
 const tower=flat&&d.flat?.layers.some(l=>l.shapes.some(s=>s.graph))
 const linked=flat&&!tower&&d.flat?.layers.some(l=>l.shapes.some(s=>s.joint))
 if(tower||linked){
  const positions={refs:[0,18],brief:[0,405],module:[374,18],layers:[374,405],concept:[750,18],line:[1130,18],faces:[750,405],materials:[1130,405],light:[1510,18],plates:[1890,18],assembly:[1890,405],output:[2270,405],events:[2270,762],compare:[2270,18]}
  for(let v of plan)if(positions[v[0]])[v[1],v[2]]=positions[v[0]]
  plan.sort((a,b)=>a[1]-b[1]||a[2]-b[2])
  for(let edge of deps){
   if(edge[1]==='concept')edge[1]='module'
   if(edge[0]==='layers'&&edge[1]==='line'){edge[0]='module';edge[1]='concept';edge[2]='实体'}
  }
 }
 if(linked){
  for(let a of plan)if(a[0]==='module')a[0]='joint'
  for(let a of deps)for(let i of [0,1])if(a[i]==='module')a[i]='joint'
 }
 const has=flat&&hasBook(d.flat)
 if(has)usePages(plan,deps,d,p.studio)
 let msg=intent
 if(has){
  const a=d.flat.ifx.story
  msg=typeof a==='string'?a:[a?.trigger,a?.sign,a?.trial].filter(Boolean).join('\n')||intent
 }
 b.cards=plan.map(([kind,x,y])=>card(kind,x,y,kind==='brief'?msg:'','stage_'+kind))
 b.links=deps.map(([a,z,tag,dash])=>link('stage_'+a,'stage_'+z,tag,!!dash))
 if(has)orientCards(b)
 p.studio.active=by(p,has?'folios':tower?'module':linked?'joint':'concept').id
 return p
}
export function orientCards(b){
 const m=new Map(b.cards.map(a=>[a.id,a]))
 for(let edge of b.links){
  let a=m.get(edge.from),t=m.get(edge.to)
  if(!a||!t)continue
  const dx=t.x-a.x,dy=t.y-a.y
  const [out,inside]=Math.abs(dx)>=Math.abs(dy)?(dx>0?['right','left']:['left','right']):dy>0?['bottom','top']:['top','bottom']
  edge.fromAnchor={side:out,t:.5};edge.toAnchor={side:inside,t:.5}
  edge.axis=true
 }
}
export function upstream(p,target,reverse=false){
 const b=root(p),set=new Set(),work=[target]
 while(work.length){
  let id=work.pop()
  if(set.has(id))continue
  set.add(id)
  for(let e of b.links)if((reverse?e.from:e.to)===id)work.push(reverse?e.to:e.from)
 }
 return b.cards.filter(c=>set.has(c.id))
}
export function textFor(p,target){
 let list=upstream(p,target).filter(c=>['brief','note'].includes(codeOf(c)))
 return list.map(c=>content(c)).filter(Boolean).join('\n')
}
export function checkpointHistory(p,msg,media=''){
 if(!p)return p
 const b=root(p),id=p.studio.id
 let board=p.boards.find(x=>x.id==='log_'+id)
 if(!board){
  board={id:'log_'+id,parentId:b.id,kind:'period',branchId:b.branches?.[0]?.id||null,order:0,period:{},name:'项目对话和回执',cards:[],links:[]}
  p.boards.push(board)
 }
 const old=board.cards.at(-1),n=board.cards.length
 const sub=msg.kind==='event'?'工坊':msg.role==='user'?'我的要求':'项目助手'
 const card={id:'record_'+uid(),kind:'text',html:'<b>'+sub+'　'+safe(msg.time)+'</b><br>'+safe(msg.text),color:msg.kind==='event'?'mint':msg.role==='user'?'sand':'sky',x:55+435*(n%3),y:80+420*Math.floor(n/3),w:387,h:363,createdAt:Date.now()}
 board.cards.push(card)
 if(old)board.links.push(link(old.id,card.id))
 return p
}
export const stamp=()=>new Date().toLocaleTimeString('zh-CN',{hour12:false})
export const signature=s=>{
 const v=typeof s==='string'?s:JSON.stringify(s)
 let a=0x811c9dc5,b=5381
 for(let i=0;i<v.length;i++){a=Math.imul(a^v.charCodeAt(i),16777619);b=(Math.imul(b,33)^v.charCodeAt(i))|0}
 return (a>>>0).toString(36)+(b>>>0).toString(36)
}
