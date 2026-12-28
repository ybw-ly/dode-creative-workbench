import React,{useState as state,useEffect,useMemo} from 'react'
import MiniSearch from 'minisearch'
import logic from 'json-logic-js'
import {useEditor} from './src/base/store'
import {update,bank,useSession,lib,doc,ui,place,separate,choose,view,viewMode,save,replaceReady,UNDO,REDO,metadata,loadProject,changeBench,refreshLibrary,backup,selection} from './src/control'
import {createTile,readPose,meshKey,locked,api} from './src/document'
import {splitOptions} from './src/geometry'
import {mothers,keyURL,roleLabels,familyName} from './src/library'

const seg=new Intl.Segmenter('zh',{granularity:'word'})
const tokens=s=>Array.from(seg.segment(String(s).replace(/[_-]/g,' '))).filter(t=>t.isWordLike).map(t=>t.segment.toLowerCase())
const topic=[
 [/舱门|气闸/,'airlock door',''],[/推拉门|滑门/,'sliding door',''],[/管道|水管|管线/,'pipe',''],
 [/窗框|窗户/,'窗框',''],[/门扇|大门|换门|入口|门/,'door',''],[/机械臂/,'robotic arm',''],[/河卵石/,'河卵石',''],[/居民楼|公寓/,'apartment','']
]
const cases=['仓库大门，给门框换涂装','科幻舱门，玩家可以进入','老居民楼需要一段管道']
const rules=[
 ['风格冲突 · 仅参考结构',{'and':[{'===':[{var:'style'},'住宅']},{'===':[{var:'sci'},true]}]}],
 ['开合待验 · 请核对门扇、转轴或滑轨',{'===':[{var:'use'},'可进入']}],
 ['外发待核 · 确认授权与署名',{'===':[{var:'publish'},true]}]
]
function buildIndex(){
 const idx=new MiniSearch({fields:['body','name'],idField:'key',tokenize:tokens})
 idx.addAll([...lib.values()].map(x=>({key:x.key,name:x.name,body:[x.en,x.id,...(x.tags||[])].join(' ')})))
 return idx
}
function search(idx,w){
 if(!w.trim())return []
 return idx.search(w.trim(),{combineWith:'AND',boost:{name:4}}).map(r=>lib.get(r.id)).filter(Boolean)
}
const hash=async t=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([t.id,t.x,t.y,t.m3]))))).map(a=>a.toString(16).padStart(2,'0')).join('')
function initial(){return {idea:'',words:'',style:'不限',use:'待定',publish:false,prefer:'完整',prev:null}}
export function Pilot({children}){
 const s=useSession(),d=useEditor(x=>x.doc),t=d.tiles.find(x=>x.id===s.ids.at(-1)&&x.m3)
 const [native,N]=state(false),[tab,T]=state(0),[input,I]=state(''),[p,P]=state(initial()),[phrase,F]=state(''),[query,Q]=state(''),[term,G]=state(''),[status,S]=state(''),[busy,B]=state(false),[reports,R]=state({}),[gaps,A]=state([]),[radar,Z]=state(8798),[why,Y]=state(''),[guide,H]=state(true),[limit,L]=state(6),[receipt,U]=state(null)
 const ready=s.ready,project=d.bench?.id,idx=useMemo(()=>ready?buildIndex():null,[ready,s.version])
 const selected=t&&lib.get(meshKey(t))
 const parts=useMemo(()=>t?splitOptions(t,lib):[],[t,s.version])
 const [question,W]=state(''),[reply,V]=state(null),[asking,J]=state(false)
 const context=JSON.stringify([project,t?.id,t?.m3?.asset,input,p.words,p.use,tab])
 async function coach(){
  J(true);V(null)
  try{
   const res=await api('intake/coach',{idea:input,question:question||'我该如何继续？',part:t?.name||'未选择',parts:parts.slice(0,18).map(x=>x.name).join(' / '),matches:hits.slice(0,6).map(x=>x.name).join(' / '),use:p.use,report:JSON.stringify(reports[selected?.key]||[])})
   V({...res,context})
  }catch(e){V({context,tip:'本地模型暂不可用。仍可使用上面的步骤和静态指南。'})}finally{J(false)}
 }
 const track=async fn=>{if(busy)return;B(true);S('');try{await fn()}catch(e){S('提示 · '+e.message)}finally{B(false)}}
 async function fetchGaps(){const data=await api('intake');A(data);return data}
 async function locate(g){
  let x=doc().tiles.find(a=>a.id===g.target)
  if(doc().bench.id!==g.project||!x||await hash(x)!==g.stamp){
   if(!confirm('当前场景或物件已改变。保存当前修改并打开登记时的版本？'))return
   await loadProject('version',{id:g.version});x=doc().tiles.find(a=>a.id===g.target)
  }
  if(!x||doc().bench.id!==g.project||await hash(x)!==g.stamp)throw Error('目标版本不匹配，未自动更换')
  choose([x.id]);view('focus');T(2);S('已定位登记时的实例')
 }
 useEffect(()=>{if(!ready)return
  api('intake/config').then(v=>Z(v.radar))
  fetchGaps().then(gs=>{const url=new URL(location.href),id=url.searchParams.get('locate');if(id){history.replaceState(null,'','/?pilot=1');const g=gs.find(z=>z.id===id);if(g)track(()=>locate(g))}}).catch(e=>S(e.message))
  const on=()=>fetchGaps().catch(()=>{});window.addEventListener('focus',on);return()=>window.removeEventListener('focus',on)
 },[ready])
 useEffect(()=>{if(!ready)return;const a=d.bench?.pilot||initial();P(a);I(a.idea);F(a.words);Q('');G('');V(null);U(null)},[ready,s.docKey])
 useEffect(()=>{Q('');L(6)},[t?.id,tab])
 function commit(values){
  const a={...p,...values,prev:{...p,prev:null}};P(a);F(a.words);changeBench({pilot:a});L(6)
 }
 function propose(idea){
  if(!idea.trim())return
  const m=topic.find(v=>v[0].test(idea))
  I(idea);commit({idea,words:m?m[1]:idea.trim(),style:/老楼|住宅|居民楼/.test(idea)?'住宅':/科幻/.test(idea)?'科幻':'不限',use:/可进入|可开合|玩家|打开/.test(idea)?'可进入':/静帧|远景/.test(idea)?'静帧':'待定',prefer:'完整'})
  S('可改写检索词，或撤回本次推断。');T(0)
 }
 const hits=useMemo(()=>{
  if(!idx||!p.words)return []
  const a=search(idx,p.words)
  if(p.words==='airlock door')a.push(...search(idx,'密封舱门'))
  if(p.words==='door')a.push(...search(idx,'门扇'))
  const priority=v=>((p.prefer==='完整'&&['main','own'].includes(v.family))||(p.prefer==='部件'&&['piece','group'].includes(v.family))?4:0)+(p.style==='住宅'&&v.key.includes('科幻')?-10:0)+(p.style==='科幻'&&v.key.includes('科幻')?3:0)
  return [...new Set(a)].sort((a,b)=>priority(b)-priority(a))
 },[idx,p])
 if(!ready)return children
 if(native)return <div className="pilotNative"><button onClick={()=>N(false)}>← 回到创作向导</button>{children}</div>
 const panel=(n,title)=><button className={tab===n?'active':''} onClick={()=>{T(n);S('');if(n===2)track(fetchGaps)}}>{title}</button>
 const explain=(text)=>(guide&&<div className="learn">{text}</div>)
 const check=x=>track(async()=>{const rows=await api('intake/check',{key:x.key});R(old=>({...old,[x.key]:rows}));S('已按原件和工坊版本分别核验')})
 const can=t&&!locked(d,t)&&!t.m3.joint&&!t.m3.omit?.length
 async function apply(x,replace=false){
  if(replace){if(!can||selection().length!==1)throw Error('需要单选一个未拆分、未锁定的整体');await replaceReady(x,t.id)}
  else await place(x,undefined,d.tiles.length?'click':'free')
  view('focus');T(1);S('已选中 '+x.name+' · 可撤销')
 }
 function card(x,offer=false){
  const v={...p,sci:x.key.includes('科幻')||/sci.fi/i.test(x.name)}
  const cautions=rules.filter(r=>logic.apply(r[1],v)).map(r=>r[0])
  const rep=reports[x.key],bad=rep?.some(j=>j.errors)
  return <article key={x.key} data-item={x.key}>
   <div className="pdItem">{x.family!=='kit'&&<img alt="" loading="lazy" src={keyURL(x.key,'thumb',s.catalog?.revision)}/>}<div><b>{x.name}</b><small>{familyName[x.family]} · {x.kind} · {x.license||'授权待核'}</small></div></div>
   <small>{offer?'雷达候选':('匹配 '+p.words+' · '+(Object.values(mothers).includes(x.key)?'可逐层拆分':'尺度待核'))}</small>
   {cautions.map(c=><em key={c}>{c}</em>)}
   {rep?.map((j,i)=><details key={j.hash+i}><summary>{i?'工坊':'原件'} · {j.errors} 错误 / {j.warnings} 警告 / {j.anim} 动画</summary><small>{j.nodes} 节点 · {j.mesh} 网格 · {j.tool} · SHA256 {j.hash} {j.notes.join(' ')}</small></details>)}
   <div className="pdRow">{x.kind==='GLB'&&<button onClick={()=>check(x)}>核验文件</button>}
   {!offer&&<><button disabled={bad} className="pdGo" onClick={()=>track(()=>apply(x))}>{cautions[0]?.startsWith('风格')?'放作参考':'放入场景'}</button>
   {can&&x.key!==meshKey(t)&&<button disabled={bad} onClick={()=>track(()=>apply(x,true))}>替换选中</button>}</>}</div>
  </article>
 }
 const groups=parts.filter(x=>x.family==='group'),shown=parts.filter(x=>(!groups.length||query||x.family==='group')&&(!query||[x.name,x.id,x.en].join(' ').toLowerCase().includes(query.toLowerCase())))
 const lineage=[]
 for(let a=t;a&&!lineage.includes(a);a=d.tiles.find(v=>v.id===a.m3?.joint?.to))lineage.unshift(a)
 const focus=async fn=>{await fn();view('focus')}
 async function post(g,action,extra={}){await api('intake',{id:g.id,rev:g.rev,action,...extra});await fetchGaps()}
 async function submit(){
  if(!t||!term.trim())throw Error('请选择目标，并填写所缺部件')
  const stamp=await hash(t),text=term.trim()
  if(gaps.some(g=>g.project===project&&g.target===t.id&&g.term===text&&g.status!=='已解决'))throw Error('此实例已有同名缺件')
  const v=await save(false)
  if(doc().bench.id!==project||await hash(doc().tiles.find(z=>z.id===t.id))!==stamp)throw Error('实例已变化，请重新登记')
  const item={action:'create',id:crypto.randomUUID(),project,target:t.id,asset:meshKey(t),stamp,version:v.id,term:text}
  localStorage.setItem('pilot-out-'+item.id,JSON.stringify(item));await send(item);G('')
 }
 async function send(x){await api('intake',x);localStorage.removeItem('pilot-out-'+x.id);await fetchGaps();S('已进入雷达收件箱并查询本地情报')}
 const pending=Object.keys(localStorage).filter(k=>k.startsWith('pilot-out-'))
 const pad=()=>{G(p.words);T(2);track(fetchGaps)}
 return <aside className="pd">
 <div className="pdTop"><div className="pdRow"><b>创作向导</b><span>试点</span><button onClick={()=>N(true)}>原素材架</button></div>
 <nav>{panel(0,'点子查库')}{panel(1,'拆件定制')}{panel(2,'缺件雷达')}</nav></div>
 <div className="pdBody" key={tab}>
 <div className="pdRow"><button onClick={()=>H(!guide)}>{guide?'收起指南':'显示指南'}</button><button onClick={()=>{UNDO();U(null)}}>撤销</button><button onClick={REDO}>重做</button><button onClick={()=>track(async()=>{await save();S('新版本已保存')})}>存版本</button></div>
 {status&&<em role="status">{status}</em>}
 {guide&&<details className="coach"><summary>问本机 AI · 看当前选件</summary>
 <small>只向本机模型提供当前点子、提问、候选名、选件及核验摘要。回答需人工核对。</small>
 <input aria-label="向导问题" placeholder="如：哪一层适合换材质？" value={question} onChange={e=>W(e.target.value)}/>
 <button disabled={asking} onClick={coach}>{asking?'正在请教本机模型…':'给我下一步建议'}</button>
 {reply?.context===context&&<><p>{reply.tip}</p>{reply.term&&<button onClick={()=>{commit({words:reply.term,idea:input||reply.term});T(0)}}>试搜 · {reply.term}</button>}</>}
 </details>}
 {tab===0&&<>
 <h3>想做一个什么场景？</h3>
 <textarea aria-label="创作点子" rows={3} maxLength={400} placeholder="如：仓库入口，给门扇换涂装" value={input} onChange={e=>I(e.target.value)}/>
 <div className="pdRow"><button className="pdGo" onClick={()=>propose(input)}>从点子查库</button><button onClick={()=>track(async()=>{await refreshLibrary();R({});S('目录已更新')})}>刷新目录</button></div>
 {(!p.idea)&&cases.map(v=><button className="pdExample" key={v} onClick={()=>propose(v)}>{v}</button>)}
 {explain('这里用本场景的素材架快速搭建。要跨库查找、拆件或跟踪缺件，点右侧“创作助手”。')}
 {p.idea&&<>
 <h3>复核条件</h3>
 {topic.filter(v=>v[0].test(p.idea)).length>1&&<div className="pdRow">{topic.filter(v=>v[0].test(p.idea)).map(v=><button key={v[1]} onClick={()=>commit({words:v[1]})}>改查 {v[1]}</button>)}</div>}<div className="pdRow"><input aria-label="检索词" value={phrase} onChange={e=>F(e.target.value)}/><button onClick={()=>commit({words:phrase.trim()})}>改词</button></div>
 {Object.entries({style:['外观','不限','住宅','科幻'],use:['用途','待定','静帧','可进入'],prefer:['优先','完整','部件']}).map(([k,[l,...vs]])=><label key={k}>{l}<select aria-label={l} value={p[k]} onChange={e=>commit({[k]:e.target.value})}>{vs.map(v=><option key={v}>{v}</option>)}</select></label>)}
 <div className="pdRow"><label><input type="checkbox" checked={p.publish} onChange={e=>commit({publish:e.target.checked})}/>计划外发</label>{p.prev&&<button onClick={()=>{const a=p.prev;changeBench({pilot:a});P(a);I(a.idea);F(a.words)}}>撤回条件</button>}</div>
 <h3>{hits.length} 件命中 · 检索 {lib.size} 项</h3>
 <small>工坊目录与内置构件 · {s.catalog?.issues?.length||0} 项目录异常 · 未查外网</small>
 {!hits.length&&<em>当前词未命中。可换词、查下一级，或为现有物件登记缺件。</em>}
 <button onClick={pad}>登记缺件 →</button>
 {selected&&<button onClick={()=>commit({words:selected.en||selected.name})}>查相似名称</button>}
 {hits.slice(0,limit).map(x=>card(x))}
 {hits.length>limit&&<button onClick={()=>L(limit+12)}>更多候选</button>}</>}
 </>}
 {tab===1&&<>
 <h3>{t?'当前装配路径':'先从画面里选一件'}</h3>
 {lineage.map((a,i)=><button key={a.id} className="pdExample" onClick={()=>{choose([a.id]);view('focus')}}>{'↳ '.repeat(i)}{a.name}</button>)}
 {t&&<>
 <small>{selected?.license} · {meshKey(t)} · {t.id}</small>
 {explain(parts.length?'按原始接点拆下部件。母件会隐藏对应网格，避免重叠。点击上方路径可回到父件。':'未登记更细的原位拆分。可单独改选中件的材质，或在右侧调整比例、位置。换一个观察角度检查穿插。')}
 <h3>只改当前件</h3><div className="pdRow">{['oxide','rail','black','trim','auto'].map(role=><button key={role} disabled={locked(d,t)} className={t.m3.role===role?'active':''} onClick={()=>{metadata({role},[t.id]);viewMode('paint');S('仅修改 '+t.name+' · '+roleLabels[role])}}>{roleLabels[role]}</button>)}</div>
 <div className="pdRow"><button onClick={()=>viewMode('clay')}>灰模</button><button onClick={()=>viewMode('paint')}>材质</button><button onClick={()=>view('frame')}>全景</button><button onClick={()=>backup()}>导出工程</button></div>
 <button onClick={pad}>为此件找替代或配件 →</button>
 {parts.length>0&&<><h3>{groups.length?'先选部件组':'选择零件'} · {shown.length}</h3>
 <input aria-label="筛选部件" placeholder="名称或编号，如 A01" value={query} onChange={e=>Q(e.target.value)}/>
 {shown.map(x=><button key={x.key} data-part={x.key} className="pdExample" onClick={()=>track(()=>focus(()=>separate(t,x)))}>拆出 · {x.name}<small>{x.id}</small></button>)}</>}
 </>}
 </>}
 {tab===2&&<>
 <h3>{t?'目标 · '+t.name:'从场景选一件，作为缺件位置'}</h3>
 {explain('提交时保存当前版本。只把检索词、目标编号和版本标记送给本机雷达。新候选需试装并人工确认。最下层零件试装会隐藏旧件并按原姿态另放新件，不自动绑定关节。')}
 {!t&&<button onClick={()=>track(async()=>{await place(lib.get('k:plate'));view('focus');S('已放入切角地台作占位，回件时可替换。')})}>放一块临时占位件</button>}
 <input aria-label="缺件关键词"  placeholder="简短缺件名，例如 sliding door" maxLength={90} value={term} onChange={e=>G(e.target.value)}/>
 <div className="pdRow"><button className="pdGo" disabled={!t||!term.trim()} onClick={()=>track(submit)}>送至雷达</button><button onClick={()=>track(fetchGaps)}>刷新回件</button></div>
 <a target="_blank" rel="noopener" href={'http://127.0.0.1:'+radar+'/'}>打开雷达收件箱 ↗</a>
 {pending.map(k=><button key={k} onClick={()=>track(()=>send(JSON.parse(localStorage.getItem(k))))}>重送未达需求</button>)}
 {gaps.map(g=>{
 const here=g.project===project&&g.target===t?.id,asset=lib.get(g.candidate)
 return <article key={g.id} data-gap={g.id}><b>{g.term} · {g.status}</b>
 <small>{here?'当前实例':g.project===project?'同场景':'其他场景'} · {g.asset} · {g.history[0].at}</small>
 <small>{g.evidence.error||('雷达 · '+g.evidence.total+' 条线索 · '+g.rev+' 次记录')}</small>
 <div className="pdRow"><button onClick={()=>track(()=>locate(g))}>定位原件</button><a href={'http://127.0.0.1:'+radar+'/#'+g.id} target="_blank" rel="noopener">去查件 ↗</a></div>
 {g.status==='待试装'&&asset&&<>
 {card(asset,true)}
 {here&&(can||(t.m3.joint&&!t.m3.omit?.length&&!locked(d,t)))&&<button className="pdGo" disabled={reports[asset.key]?.some(j=>j.errors)} onClick={()=>track(async()=>{
 const before=doc(),stamp=await hash(t)
 if(doc()!==before||stamp!==g.stamp||selection().length!==1||selection()[0].id!==g.target)throw Error('目标已变更，点定位原件复查')
 if(t.m3.joint){
  await bank.get(asset.key)
  if(doc()!==before||selection().length!==1||selection()[0]?.id!==g.target)throw Error('选件已变更')
  const fresh=createTile(d,asset,{...readPose(d,t),role:t.m3.role||'auto'})
  Object.assign(fresh,{x:t.x,y:t.y,width:t.width,height:t.height,rotation:t.rotation})
  update(old=>({...old,tiles:old.tiles.map(a=>a.id===t.id?{...a,m3:{...a.m3,hidden:true}}:a).concat(fresh)}))
  choose([fresh.id])
 }else await replaceReady(asset,g.target)
 U({id:g.id,doc:doc(),rev:g.rev,selected:selection().at(-1)?.id});view('focus');S('已试装，可撤销。确认用途、尺寸和授权后再结单。')
 })}>{t.m3.joint?'隐藏原件并原位试装':'原位试装'}</button>}
 {here&&!can&&<button onClick={()=>track(()=>apply(asset))}>另放参考件</button>}
 {receipt?.id===g.id&&receipt.doc===d&&receipt.rev===g.rev&&t&&receipt.selected===t.id&&meshKey(t)===g.candidate&&<button onClick={()=>track(async()=>{
 const rv=await save(false);if(doc()!==d)throw Error('工程已变，请重新试装');await post(g,'resolve',{asset:meshKey(t),version:rv.id,note:'已人工确认原位试装'});S('已保存并结单')
 })}>接受并结单</button>}
 <input placeholder="不合适的原因" value={why} onChange={e=>Y(e.target.value)}/>
 <button disabled={!why.trim()} onClick={()=>track(async()=>{if(receipt?.id===g.id&&receipt.doc===doc()){UNDO();U(null)}await post(g,'reject',{note:why});Y('')})}>退回候选</button>
 </>}
 {g.status==='已解决'&&g.resultVersion&&<button onClick={()=>track(()=>loadProject('version',{id:g.resultVersion}))}>打开采用版本</button>}
 {g.status==='已解决'&&<button onClick={()=>track(()=>post(g,'reopen'))}>重新打开缺件</button>}
 </article>})}
 </>}
 </div>{busy&&<div className="pdWait">正在核对…</div>}</aside>
}
