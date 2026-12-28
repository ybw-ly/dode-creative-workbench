'use strict';
const $=(s,p=document)=>p.querySelector(s), $$=(s,p=document)=>[...p.querySelectorAll(s)], root=$('#root'), modal=$('#modal');
const esc=x=>String(x??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const icons={
 home:'M3 11 12 3l9 8v10h-6v-7H9v7H3z',
 plus:'M5 12h14M12 5v14', box:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 book:'M12 6Q7 2 2 5v14q5-3 10 0 5-3 10 0V5q-5-3-10 1v13',
 inbox:'M7 3h10l5 10v7H2v-7zM2 13h6l2 3h4l2-3h6', feed:'M3 7c0-5 18-5 18 0s-18 5-18 0v10c0 5 18 5 18 0V7M3 12c0 5 18 5 18 0',
 folder:'M2 6V4h7l2 3h11v13H2V6z',check:'m5 12 5 5L20 6', close:'M5 5l14 14M5 19 19 5',
 next:'M5 12h14m-6-6 6 6-6 6',left:'M19 12H5l6-6m-6 6 6 6', chevron:'m9 6 6 6-6 6',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0zM16 16l6 6',
 split:'M6 3v12c0 3 2 4 5 4h6M6 4c0 4 3 5 6 5h5M17 6l3 3-3 3M17 16l3 3-3 3',
 write:'M4 16 17 3l4 4L8 20l-5 1zM13 7l4 4M12 21h9',code:'m8 6-6 6 6 6m8-12 6 6-6 6M14 3 10 21',
 undo:'m8 5-5 5 5 5M3 10h11c8 0 8 10 0 10h-3', lock:'M5 11h14v10H5zM8 11V7a4 4 0 1 1 8 0v4M12 15v2',
 time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l4 2',
 tune:'M3 6h3m4 0h11M3 12h10m4 0h4M3 18h4m4 0h10M6 4h4v4H6zM13 10h4v4h-4zM7 16h4v4H7z',
 down:'M12 3v12m-6-6 6 6 6-6M3 15v5h18v-5',out:'M12 4H4v16h16v-8M13 3h8v8m0-8-11 11',
 bulb:'M9 18h6M10 21h4M9 15c0-2-4-3-4-7a7 7 0 1 1 14 0c0 4-4 5-4 7z',
 spark:'m11 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2zM19 2v6M16 5h6',
 menu:'M3 6h18M3 12h18M3 18h18',list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
 arrow:'M3 12h17M13 5l7 7-7 7',link:'M10 8 13 5a5 5 0 0 1 7 7l-3 3M14 16l-3 3a5 5 0 0 1-7-7l3-3M8 16l8-8',
 file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6',
};
const ic=(k,s=17)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]||icons.box}"/></svg>`;
const fmt=n=>Number(n||0).toLocaleString('zh-CN'),dt=v=>v?v.slice(0,16).replace('T',' '):'';
const tag=(t,c='')=>`<span class="tag ${c}">${esc(t)}</span>`;
const btn=(a,t,cls='btn',i='',v='',attr='')=>`<button type="button" data-a="${a}" data-v="${esc(v)}" class="${cls}" ${attr}>${i?ic(i,16):''}${esc(t)}</button>`;
const link=(title,url,cls='linkbtn')=> /^(https?:\/\/|\/(?!\/))/.test(url)?`<a href="${esc(url)}" rel="noopener noreferrer" target="_blank" class="row ${cls}">${esc(title)} ${ic('out',14)}</a>`:'';
const dropdown=(v,items)=>items.map(r=>{let [k,t]=Array.isArray(r)?r:[r,r];return `<option value="${esc(k)}" ${v===k?'selected':''}>${esc(t)}</option>`}).join('');
const input=(id,v='',placeholder='',extra='')=>`<input id="${id}" value="${esc(v)}" placeholder="${esc(placeholder)}" ${extra}>`;
const field=(t,x,h='')=>`<label class="field"><b>${esc(t)}</b>${x}${h?`<small>${esc(h)}</small>`:''}</label>`;
const area=(id,v='',placeholder='',rows=3)=>`<textarea id="${id}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(v)}</textarea>`;
const empty=(title,text='',actions='')=>`<div class="empty">${ic('box',25)}<h3>${esc(title)}</h3><p>${esc(text)}</p>${actions?`<div class="row wrap mt">${actions}</div>`:''}</div>`;
const heading=(title,sub,act='')=>`<div class="heading"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="row wrap">${act}</div></div>`;
const title=(t,act='')=>`<div class="row between wrap"><h3>${esc(t)}</h3>${act}</div>`;
const value=id=>$('#'+id)?.value.trim()||'', check=id=>!!$('#'+id)?.checked;
const qs=o=>new URLSearchParams(o).toString(), short=(s,n=70)=>s?.length>n?s.slice(0,n)+'…':s||'';
let sys, view='home',selected='',v=null,results=null,role='素材',group='',page=0,lastMsg=0,menu=false,leadCount=0,filters={q:'',stream:'local',scope:'',source:'',role:'',offset:0},papers=[],paperKey='',paperQuery='',popup=null,busy=false,bridge=null,advice=null,modalCallback=null;
let inboxRows=[],lastProject='',focused=null,pendingHost=new Map(),activeHost=null,hostIntro='';
const domains={scene:'box',writing:'write',code:'code'},nav=[['home','开始','home'],['projects','项目','folder'],['shelf','五大库','grid'],['papers','论文与依据','book'],['inbox','缺口回件','inbox'],['setup','接入与验收','feed']];
const profile=(id=selected)=>sys.profiles.find(p=>p.id===id)||sys.profiles[0];
const curr=()=>({project:v.project.id,node:v.node.id,rev:v.project.rev});
const url=(route,obj={})=>'/api/'+route+'?'+qs(obj);
function toast(msg,bad=false){
 if(modal.open&&bad){let m=$('.modalerror',modal);m.textContent=msg; m.scrollIntoView({block:'nearest'});return}
 const el=$('#toast');el.textContent=msg;el.className='show'+(bad?' bad':'');clearTimeout(lastMsg);lastMsg=setTimeout(()=>{el.className=''},bad?6000:3500);
}
async function api(route,d={},method='GET'){
 let r;try{r=await fetch(url(route,method==='GET'?d:{}),method==='POST'?{method,headers:{'X-Creation-Base':'1','Content-Type':'application/json'},body:JSON.stringify(d)}:{cache:'no-store'})}catch{throw Error('没有连上本机服务。请检查创作平台-资源调度是否正在运行。')}
 const x=await r.json();if(!r.ok)throw Error(x.error||'请求未完成');return x;
}
const post=(r,d)=>api(r,d,'POST');
async function refresh(){
 [sys,inboxRows]=await Promise.all([api('start'),api('inbox')]);
 leadCount=inboxRows.filter(g=>!['closed','withdrawn'].includes(g.state)).length;
 if(!selected)selected=profile('scene').id;
}
function dialog(t,body,act='',cb=null,wide=false){
 if(!t.startsWith('缺口与回件'))delete modal.dataset.ticket;
 modal.className=wide?'wide':'';
 modal.innerHTML=`<div class="dialoghead"><h2>${esc(t)}</h2>${btn('close','','iconbtn','close','','aria-label="关闭"')}</div><div class="contents stack">${body}<div class="modalerror" role="alert"></div>${act?`<div class="row end rule">${btn('close','取消','btn')}${btn('confirm',act,'primary')}</div>`:''}</div>`;
 modalCallback=cb;if(!modal.open)modal.showModal(); modal.scrollTop=0;
}
function closeDialog(){modal.close();modalCallback=null;delete modal.dataset.ticket;}
function reason(t,sub,ok,cb){dialog(t,`<p class="quiet">${esc(sub)}</p>${field('简短说明',area('why','','写下理由，稍后可以回看。'))}`,ok,()=>cb(value('why')));$('#why').focus()}
function setHash(s){const h='#'+s;if(location.hash!==h)history.pushState(null,'',h)}
function layout(body,head='',other=''){
 const active=view==='desk'?'projects':view;
 document.title=(head||nav.find(n=>n[0]===active)?.[1]||'工作台')+' · 创作平台-资源调度';
 const hand=bridge?`<div class="hand row between wrap"><span>${ic('link',15)}</span><span class="grow">已连接 <b>${esc(bridge.name)}</b>　${esc(short(bridge.title||'本次工作',44))}</span>${btn('focusHost','回到原工具','linkbtn','out')}</div>`:'';
 root.innerHTML=`<aside class="rail ${menu?'open':''}"><button class="brand" data-a="home"><img alt="" src="/icon.svg"><span>创作平台-资源调度</span></button>
 ${btn('home','新建项目','new','plus')}
 <nav>${nav.map(([a,t,i])=>`<button class="navitem ${a===active?'active':''}" data-a="${a}">${ic(i,18)}${t}${a==='inbox'&&leadCount?`<b>${leadCount}</b>`:''}</button>`).join('')}</nav>
 ${sys.projects.length?`<div class="caption">最近打开</div>${sys.projects.slice(0,5).map(p=>`<button class="recent ${view==='desk'&&p.id===v?.project.id?'on':''}" data-a="project" data-v="${p.id}">${ic(domains[p.profile]||'folder',15)}<span class="clip">${esc(p.title)}</span></button>`).join('')}`:''}
 <div class="grow"></div><div class="sys"><div><span class="dot"></span>本机服务已连接</div><small>仅本机保存 · v${esc(sys.version)}</small></div></aside>
 <main class="shell">${hand}<header class="topbar"><div class="row grow">${btn('menu','','mobile iconbtn','menu','','aria-label="菜单"')}<span class="crumb clip">${esc(head||nav.find(n=>n[0]===active)?.[1])}</span>${other}</div>
 <div class="right">${view==='desk'?btn('history','操作记录','hide-xs','time')+btn('export','导出','btn','down'):btn('shelf','查库','hide-xs','search')+btn('help','使用说明','btn','book')}</div></header>${body}</main>`;
 menu=false;
}
function art(k){
 const a={
 scene:'<path d="m9 36 45-24 42 21-45 25zM25 27v-9l30-15 26 13v25M55 3v21L25 40M55 24l26 13M35 35V20l10-5v14M73 32V18l-10-5v14M51 58V43L25 29"/>',
 writing:'<path d="m20 18 36-13 28 14v31L49 62 20 47zM84 19 49 32 20 18m29 14v30M36 18l20-8 14 7-20 8zM10 31l10-4m64-2 12 7v13l-12 6m-29-9 19-7m-19 13 14-5"/>',
 code:'<g transform="translate(9 3)"><path d="m6 18 34-16 40 17v30L46 62 6 45zM6 18l40 17 34-16M46 35v27m-11-35 10-12M32 11l-9 3 6 5m20-2 8 5-9 3M12 27l27 12m-27-6 27 12m13-6 22-10m-22 16 22-10"/></g>'};
 return `<svg viewBox="0 0 104 70" width="111" height="74" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" opacity=".85">${a[k]||a.code}</svg>`;
}
function sketch(){return `<svg class="sketch" viewBox="0 0 340 222" fill="none" aria-hidden="true"><defs><pattern id="iso" width="42" height="21" patternUnits="userSpaceOnUse"><path d="M0 0l42 21M42 0 0 21" stroke="#c2d4c5" stroke-width=".6"/></pattern><g id="slab" stroke="#397961" stroke-linejoin="round" stroke-width="1.35"><path d="m74 62 103-50 100 48-103 51z" fill="#f6f6e9"/><path d="M74 62v9l100 49v-9z" fill="#a0c9b2"/><path d="m174 120 103-51v-9l-103 51z" fill="#659782"/></g></defs>
 <rect width="340" height="222" fill="url(#iso)"/><use href="#slab" y="70"/><use href="#slab" y="39"/><path d="M74 61v75m203-75v75m-103-26v75" stroke="#538a76" stroke-dasharray="3 4"/><use href="#slab" y="8"/>
 <g stroke="#246350" stroke-width="1.5" stroke-linejoin="round"><path fill="#c8dfc9" d="m106 71 70-34 69 33-70 35z"/><path d="M106 71V47l70-34v24z" fill="#acf1d2"/><path d="M176 13v24l69 33V46z" fill="#8ebea6"/><path d="m116 66 0-15 19-9v15m56-13V29l27 13v15zM151 81l31-15 20 10-31 15z" fill="#faf7e8"/><path d="M151 81V66l31-15 20 10v15l-31 15z" fill="#dba155"/><path d="m151 66 20 10 31-15-20-10z" fill="#ffe2a4"/><path d="M171 76v15"/></g><g stroke="#4e806e"><path d="m32 66 32 0m206-37h43M31 99h34" stroke-dasharray="3 3"/><circle cx="32" cy="66" r="3"/><circle cx="314" cy="29" r="3"/></g></svg>`}
function projectRows(rows){return `<section class="panel">${rows.map(p=>`<button class="projectrow" data-a="project" data-v="${p.id}"><span class="square">${ic(domains[p.profile]||'box',19)}</span><span class="grow clip"><b>${esc(p.title)}</b><br><small>${esc(profile(p.profile).name)}　·　修订 ${p.rev}</small></span><small class="hide-xs">${dt(p.at)}</small>${ic('chevron')}</button>`).join('')}</section>`}
function home(text=''){
 view='home';const pf=profile(),local=sys.sources.filter(s=>s.stream==='local').reduce((a,b)=>a+b.count,0);
 layout(`<div class="wrapin"><section class="hero">${sketch()}<div class="z"><div class="eyebrow">创作工作台</div><h1>你想做点什么？</h1>
 <p class="intro">先找能直接用的整体。哪一块不合适，就拆开那一块。</p>
 <div class="idea">${area('idea',text,'比如，'+pf.example,3)}
 <div class="row between wrap"><div class="seg">${sys.profiles.map(p=>btn('domain',p.name,p.id===pf.id?'sel':'',domains[p.id]||'box',p.id)).join('')}</div>
 <div class="row wrap">${btn('incubate','创意孵化','linkbtn','bulb')}<button class="primary" data-a="create">开始查库 ${ic('arrow',19)}</button></div></div></div>
 <div class="captionline row between wrap"><span>本机目录 ${fmt(local)} 条　·　检索时按领域和用途筛选</span>${btn('example','填入示例','linkbtn','write',pf.id)}</div></div></section>
 <section class="homeblock">${title('从一个例子开始',btn('setup','添加领域','linkbtn','plus'))}
 <div class="examples">${sys.profiles.map(p=>`<button class="panel example" data-a="example" data-v="${p.id}"><div class="illustration"><b>${esc(p.name)}</b>${art(p.id)}</div><div class="snippet">${esc(p.example)}</div></button>`).join('')}</div></section>
 ${sys.projects.length?`<section class="homeblock">${title('继续最近的项目',btn('projects','全部项目','linkbtn','next'))}${projectRows(sys.projects.slice(0,4))}</section>`:''}</div>`,'工作台');
}
function projects(){
 view='projects';layout(`<div class="wrapin">${heading('项目','每个项目单独保存要求、选用版本与操作记录。',btn('home','新建项目','primary','plus'))}
 ${sys.projects.length?projectRows(sys.projects):empty('还没有项目','写下一句话，先查现有的整体。',btn('home','开始','primary','plus'))}</div>`);
}
const statuses={ready:'可试用',verify:'需核对',reference:'仅参考',conflict:'有冲突',rejected:'已否决'};
const gapStatus={open:'查找中',staged:'待验收',returned:'已入库 · 待试用',trial:'已送回试用',closed:'已采纳',withdrawn:'已撤回',reopened:'已重开'};
const hostStatus={offered:'等原工具确认',preview:'已试装，未确认保存',applied:'原处已接收，未确认保存',saved:'原处已保存',exported:'已发起导出',undone:'原处已撤回',rejected:'原处已取消',error:'原工具未接收',expired:'已过期'};
const deskName={writing:'工作台-写作',scene:'编辑器-场景搭建',code:'工作台-工程管理',canvas:'画布-概念关联',sources:'资料来源'};
function targetReceipt(which){
 const rows=v.destinations?.[which]||[];
 return (bridge&&rows.find(x=>x.desk===bridge.desk&&x.origin===bridge.origin&&x.target===bridge.title))||rows[0]
}
function originLine(which){
 const r=targetReceipt(which);
 if(!r&&v.receipts.some(t=>!t.signature&&t.node===v.node.id&&t.record===v.node[which]?.resource?.id))return '旧版送回见操作记录，当前改法待核对';
 if(!r)return bridge?'此版本还没送回原工具':'只保存在底座。从原工具的“创作助手”进入可送回。';
 return (deskName[r.desk]||'原工具')+' · '+(r.savedNote&&r.state==='exported'?'已保存并发起导出':hostStatus[r.state])
}
function reuseDraft(from,pf){
 const r=from.resource;
 const entry=(v.destinations?.choice||[]).find(z=>z.detail&&['saved','exported','preview','applied'].includes(z.state));
 const criteria=Object.entries(from.criteria||{}).filter(([,z])=>['must','prefer'].includes(z.mode)).map(([k,z])=>(pf.fields[k]?.label||k)+(ops[z.op]||'')+z.value).join('，');
 const lines=[entry?.detail,from.why&&'采用理由　'+from.why,criteria&&'适用要求　'+criteria,from.proof&&'局部核对　'+from.proof].filter(Boolean);
 return {...r,body:from.patch||r.body,proof:lines.join('\n').slice(0,395),attrs:{...r.attrs,...from.attributes},name:short(r.name,118)+' · 复用版'}
}
const modes={must:'必须',prefer:'偏好',unknown:'待决定',any:'不限'};
const ops={eq:'等于',ne:'不同于',ge:'至少',le:'至多'};
function groupTag(s){return tag(statuses[s],({ready:'green',verify:'orange',conflict:'red'})[s])}
function attrs(r,buttons=false){
 const f=(view==='desk'?v.project.profile:profile(r.scope))?.fields||{};
 return Object.entries(r.attrs||{}).filter(([k])=>!!f[k]).map(([k,z])=>buttons?btn('useattr',f[k].label+' · '+z,'tinybtn soft','plus',JSON.stringify([k,z,r.name])):tag(f[k].label+' · '+z,'line')).join('')
}
function checks(x){
 if(!x||!x.checks.length)return '';
 return `<div class="check ${x.checks.some(c=>c.status!=='符合')?'attention':''}">${x.checks.map(c=>`<div>${esc(c.field)} · ${modes[c.mode]}${c.op==='eq'?'':ops[c.op]} ${esc(c.value)}　<b>${c.status}</b>${c.actual&&c.status!=='符合'?'（现有 '+esc(c.actual)+'）':''}</div>`).join('')}
 ${x.total?`<div class="quiet">偏好命中 ${x.earned}/${x.total}　已核权重 ${x.known}/${x.total}</div>`:''}</div>`
}
function thumb(r){return (r.id.startsWith('sprite:')||r.media?.type==='image')?'<img class="thumb sprite" loading="lazy" src="'+esc(url('crafted',{id:r.id}))+'" alt="">':r.asset?`<img class="thumb" loading="lazy" src="${url('preview',{sha:r.asset.sha})}" alt="">`:r.id.startsWith('model:')?`<img loading="lazy" class="thumb" src="${esc(url('thumb',{id:r.id}))}" alt="">`:''}
function hitCard(x,i,desk=true){
 const r=x.resource,trial=desk&&v.node.trial,blocked=r.access==='仅线索',pinned=desk&&v.node.pins.some(a=>a.id===r.id);
 const parts=[...(x.hits||[]),...(x.expanded||[])];
 const use=craft.label(r);
 let actions=btn('detail','详情','tinybtn btn','file',i)+(use&&x.status!=='rejected'?btn('craft',use,desk&&!craft.auto(r)?'tinybtn soft':'tinybtn primary','',i):'');
 if(desk)actions+=btn('pin',pinned?'移出对比':'对比',pinned?'tinybtn soft':'tinybtn btn','',i);
 if(desk&&!v.node.locked){
    if(x.status==='rejected')actions+=btn('restore','恢复','tinybtn soft','undo',i);
    else actions+=btn('decline','不合适','tinybtn linkbtn','',i)+(blocked||craft.auto(r)?'':btn('trial',x.status==='ready'?'试用':'检查副本','primary tinybtn','',i,trial?'disabled':''));
 }
 return `<article class="panel hit" data-item="${esc(r.id)}"><div class="stack sm">
 <div class="row top">${thumb(r)}<div class="grow">
 <div class="row between top"><button class="name" data-a="detail" data-v="${i}">${esc(r.name)}</button>${groupTag(x.status)}</div>
 <small class="break">${esc(r.source)} · ${esc(r.roles.map(k=>k==='工具'?(r.tool?'工具 · 可执行':'工具 · 方法说明'):k).join(' / '))}${r.rights?'　'+esc(short(r.rights,45)):''}</small>
 ${r.body?`<p class="snippet">${esc(short(r.body,150))}</p>`:''}</div></div>
 ${parts.length?`<div class="row wrap"><small>命中</small>${parts.slice(0,4).map(t=>tag(t)).join('')}${x.expanded?.length?'<small>含词表扩展</small>':''}</div>`:''}
 ${x.reason?`<p class="small amber">${esc(x.reason)}</p>`:''}
 ${checks(x)}</div><div class="row wrap end">${r.url?link('出处',r.url):''}${actions}</div></article>`
}
function pages(res){
 const {size,limit,offset}=res;
 return size>limit?`<div class="pagebar">${btn('page','上一页','btn tinybtn','left',offset-limit,offset<=0?'disabled':'')}<span>${1+Math.floor(offset/limit)} / ${Math.ceil(size/limit)}</span>${btn('page','下一页','btn tinybtn','',offset+limit,offset+limit>=size?'disabled':'')}</div>`:''
}
function tabs(res,active){return `<div class="tabs">${['',...sys.roles].map(t=>`<button data-a="role" data-v="${t}" class="${active===t?'sel':''}">${t||'全部'} <span>${fmt(t?res.roles[t]:res.all)}</span></button>`).join('')}</div>`}
function treeItems(id){
 const x=v.tree.find(a=>a.id===id);
 return `<button data-a="node" data-v="${id}" class="branch i${Math.min(x.depth,4)} ${x.id===v.node.id?'sel':''} ${x.chosen&&!x.stale?'ok':''} ${x.pending||x.trial||x.stale?'pending':''}" title="${esc(x.name)}"><i></i><span class="title">${esc(x.name)}</span>${x.locked?ic('lock',13):''}${x.pending?ic('inbox',13):''}</button>`+v.tree.filter(a=>a.parent===id).map(a=>treeItems(a.id)).join('')
}
function slot(s,trial){
 const ev=trial?v.trial:v.choice,r=s.resource;
 const hostCan=bridge&&[v.project.profile.id,'canvas','sources'].includes(bridge.desk);
 return `<article class="panel stack sm">${title(trial?'试用副本':'底座已采纳',ev.stale?tag('条件已变','orange'):tag(trial?'未采纳':'本地版本','green'))}
 <div class="row top">${thumb(r)}<div class="grow"><h4>${esc(r.name)}</h4><small>${esc(r.source)}</small></div></div>
 ${s.patch?`<p class="pre">${esc(short(s.patch,140))}</p>`:''}${s.why?`<p class="quiet">${esc(s.why)}</p>`:''}
 ${checks(ev)}
 <small class="break" data-original="${trial?'trial':'choice'}">${esc(originLine(trial?'trial':'choice'))}</small>
 <div class="chips">${btn('showSlot','查看全文','linkbtn','',trial?'trial':'choice')}
 ${craft.label(r)?btn('craftSlot',craft.label(r),'linkbtn','',trial?'trial':'choice'):''}${trial?btn('adjust','局部定制','linkbtn','write'):btn('publish','整理复用','linkbtn','feed')}</div>
 ${hostCan&&!craft.auto(r)&&!ev.stale&&ev.status==='ready'&&(trial||!v.node.trial)?btn('offer','送回'+bridge.name,'primary full','out'):''}
 ${trial?`<div class="row">${btn('cancel','退出试用','btn grow')+btn('adopt','采纳副本','soft grow','check','',ev.status==='ready'&&!ev.stale?'':'disabled')}</div>`:''}
 </article>`
}
function infoPanel(){
 const n=v.node,p=v.project,gs=[...n.gaps].reverse(),trial=n.trial;
 const log=v.receipts.filter(x=>x.node===n.id);
 const last=targetReceipt(trial?'trial':'choice');
 const coach=v.jobs?.coach;
 const modelBusy=coach?.state==='running';
 const advice=coach?.result;
 return `<aside class="inspect stack" id="inspect">
 ${trial?slot(trial,true):''}${n.choice?slot(n.choice,false):''}
 ${last?`<section class="panel stack sm"><h4>原工具回执</h4><p class="em">${esc(last.target||deskName[last.desk])}</p><small>${esc(last.note)}${last.savedNote&&last.state!=='saved'?' '+esc(last.savedNote):''}</small>${btn('history','查看记录','linkbtn','time')}</section>`:log.length?btn('history','查看以往回执','linkbtn','time'):''}
 ${p.guide?`<section class="guide stack sm"><div class="row">${ic('bulb',18)}<h4>这一步怎么做</h4></div>${n.concept?'<b>'+esc(n.concept.title)+'</b>':''}<p>${esc(n.concept?.first||v.guide.guide)}</p>${n.concept||(!n.trial&&!n.locked)?btn('deskIdea',n.concept?'查看创意与出处':'创意孵化','linkbtn','search'):''}<div class="row wrap between">${btn('evidence','设计依据','linkbtn','book',n.criteria&&Object.keys(n.criteria).length?'check':'frame')}${sys.coach?btn('ask',modelBusy?'等待本机…':coach?.error?'重试本机 AI':'问本机 AI','linkbtn','spark','',modelBusy?'disabled':''):''}</div>
 <small id="coach-status" aria-live="polite">${esc(jobText(coach))}</small>
 ${advice&&advice.node===n.id&&advice.epoch===n.epoch?`<div class="rule stack sm"><small>${esc(advice.model)} · 建议供核对</small><p>${esc(advice.tip)}</p><div class="chips">${advice.term?btn('word',advice.term,'tinybtn','search',advice.term):''}${advice.parts.length?btn('aiParts','查看拆分','linkbtn','split'):''}</div></div>`:''}</section>`:''}
 <section class="panel stack sm"><div class="row between"><h4>只改不合适的部分</h4>${ic('split')}</div><p class="quiet">其余分支保留。可同时建多个子项。</p>
 <div class="chips">${v.guide.parts.map(x=>btn('part',x,'tinybtn','plus',x)).join('')}</div>
 ${btn('split','拆分或自填分支','btn full','split')}
 ${!n.locked?btn('custom','从空白定制','linkbtn','write','',''+(trial?'disabled':'')):''}</section>
 <section class="panel stack sm">${title('缺口与回件',tag(gs.length+' 单'))}
 ${gs.map(g=>`<button data-a="gapDetail" data-v="${g.id}" class="field btn full"><span class="clip full">${esc(short(g.reason,20))}</span><span class="small">${ticket(g)} · ${gapState(g,v.jobs?.[g.id])}${v.basis!==g.basis?' · 旧条件':''}</span></button>`).join('')}
 ${!n.locked?btn('gap','缺少合适资源','btn full','inbox'):''}</section>
 ${btn('guide',p.guide?'收起学习提示':'显示学习提示','linkbtn','bulb')}</aside>`
}
async function renderDesk(keep=true){
 const old=keep?scrollY:0;view='desk';let n=v.node,p=v.project,pf=p.profile;selected=pf.id;
 results=await api('search',{...curr(),role,group,offset:page,limit:12});
 if(results.offset>0&&!results.items.length){page=0;return renderDesk()}
 const res=results,level=pf.levels[Math.min(n.depth,pf.levels.length-1)],ct=Object.entries(n.criteria);
 const subs=Object.values(res.roles).reduce((a,b)=>a+b,0);
 const t=`<div class="workspace">
 <div class="project-head row between top"><div class="grow"><div class="row mb">${tag(pf.name,'green')}<small>修订 ${p.rev}　·　${dt(p.updated)}</small></div>
 <h1>${esc(p.title)}</h1></div><div class="row wrap">
 ${btn('undo','撤销本枝','btn','undo','',n.steps?'':'disabled')+btn('lock',n.locked?'解除保留':'保留本项',n.locked?'soft':'btn','lock')}</div></div>
 <aside class="panel tree"><h4 class="row">${ic('split')} 项目结构</h4>${treeItems(p.root)}
 <div class="treefoot rule"><div class="small pad">共 ${v.tree.length} 项，采纳 ${v.tree.filter(x=>x.chosen).length} 项</div>${btn('split','添加下一级','btn full','plus')}</div></aside>
 <div class="maincol stack">
 <section class="panel searchcard stack">
 <div class="row between"><div class="row grow"><span class="tag green">${esc(level)}</span><b class="clip">${esc(n.depth?n.name:'整体方案')}</b></div>${btn('criteria','条件与权重'+(ct.length?' · '+ct.length:''),'linkbtn','tune')}</div>
 <div class="searchline">${input('query',n.query,'检索词，多个用 | 隔开','aria-label="检索词" maxlength="160"')}${btn('query','查库','primary','search')}</div>
 <div class="row wrap between"><label class="labelcheck small"><input type="checkbox" id="expand" ${n.expand?'checked':''}>领域词表</label><small>当前范围 ${fmt(res.scanned)} 条</small></div>
 ${res.expanded.length?`<div class="chips"><small>扩展</small>${res.expanded.slice(0,9).map(t=>tag(t)).join('')}</div>`:''}
 ${ct.length?`<div class="chips">${ct.map(([k,z])=>btn('criteria',z.field+' · '+modes[z.mode]+(['any','unknown'].includes(z.mode)?'':' '+z.value)+(z.mode==='prefer'?' ×'+z.weight:''),'tinybtn')).join('')}</div>`:''}
 ${n.locked?'<p class="hint good">已保留本项。可以继续拆分下级，改动本项前请解除保留。</p>':''}
 ${n.trial?btn('inspect','查看试用副本','mobile full soft','next'):''}
 </section>
 ${tabs(res,role)}
 <div class="row wrap between"><div class="row wrap"><select id="status" aria-label="核对状态">${dropdown(group,[['','全部状态 · '+res.count],...Object.entries(statuses).map(([k,t])=>[k,t+' · '+res.groups[k]])])}</select>
 ${btn('whyRank','排序依据','linkbtn','bulb')}</div>${btn('compare','对比 '+n.pins.length,n.pins.length?'soft':'btn','grid')}</div>
 <div class="stack" id="results">${res.items.length?res.items.map((x,i)=>hitCard(x,i)).join(''):empty(group?'此分组没有结果':'本地没有匹配的'+(role||'条目'),subs?'其他用途仍有线索，可以先查全部角色。':'换个关键词，或带着当前条件登记缺口。',btn('gap','登记缺口','primary','inbox')+btn('split','拆分查找','btn','split')+(subs?btn('role','看全部角色','btn'):''))}
 ${pages(res)}</div></div>${infoPanel()}</div>`;
 layout(t,'项目工作台',`<span class="sep">/</span><span class="clip">${esc(n.depth?n.name:pf.name)}</span>`);
 setHash('project/'+p.id+'/'+n.id);
 if(bridge&&window.opener&&!window.opener.closed)window.opener.postMessage({kind:'creation-bind',project:p.id,node:n.id,nonce:bridge.nonce},bridge.origin);
 watch();
 scrollTo(0,old);
}
async function openProject(project,node='',focusGap=''){
 v=await api('project',{project,node});page=0;group='';role='素材';
 await renderDesk(false);if(focusGap)gapDetail(focusGap);
}
async function change(action,extra={},message=''){
 const prev=v.node.id;
 v=await post(action==='acquire'?'acquire':'command',{...curr(),action,token:crypto.randomUUID(),...extra});
 closeDialog();
 if(prev!==v.node.id||['edit','undo','approve','publish'].includes(action)){page=0;group=''}
 if(prev!==v.node.id)role='素材';
 await refresh();await renderDesk(prev===v.node.id);
 if(message)toast(message);
 if(['trial','custom','returned'].includes(action)&&innerWidth<=740)$('#inspect').scrollIntoView({block:'start'});
}
function criteria(seed=null){
 const n=v.node,pf=v.project.profile;
 const pref=structuredClone(n.criteria);
 if(seed){const [k,val,source]=seed;pref[k]={mode:'prefer',value:val,weight:1,op:'eq',origin:'从候选带入 · '+source}}
 dialog('选择条件与权重',`<p class="hint">必须项不允许用高分抵消。未知留待核对，不限则跳过。点候选详情里的属性，可以带回这里修改。</p>
 <div class="row between small"><span>属性　 /　 状态　 /　 比较　 /　 目标值</span><span>权重</span></div>
 ${Object.entries(pf.fields).map(([k,f])=>{let z=pref[k]||{};return `<div class="reqrow" data-field="${k}"><b>${esc(f.label)}</b>
 <select class="mode" aria-label="${esc(f.label)}条件">${dropdown(z.mode||'', [['','未设置'],...Object.entries(modes)])}</select>
 <select class="op" aria-label="${esc(f.label)}比较">${dropdown(z.op||'eq',Object.entries(ops))}</select>
 ${input('val-'+k,z.value,'输入或选择','list="list-'+k+'" aria-label="'+esc(f.label)+'目标值"')}
 ${input('weight-'+k,z.weight||1,'','type="number" min="1" max="9" aria-label="'+esc(f.label)+'权重"')}
 <datalist id="list-${k}">${dropdown('',f.choices)}</datalist><small>${esc(f.hint)}${z.origin?'　'+esc(z.origin):''}</small></div>`}).join('')||'<p>这份配置尚未定义条件。</p>'}
 <div class="row">${btn('clearCriteria','清空条件','linkbtn','undo')}${btn('evidence','为什么这样设计','linkbtn','book','rank')}</div>`,'更新推荐',()=>{
   const out={};$$('.reqrow',modal).forEach(el=>{
     const k=el.dataset.field,mode=$('.mode',el).value;
     if(mode)out[k]={mode,op:$('.op',el).value,weight:Number(value('weight-'+k)),value:value('val-'+k),origin:pref[k]?.value===value('val-'+k)?pref[k].origin||'本人填写':'本人填写'}
   });return change('edit',{criteria:out},'已按新要求重排');
 },true);
}
function split(parts=null){
 const options=parts||v.guide.parts,children=v.tree.filter(a=>a.parent===v.node.id).map(a=>a.name);
 const list=options.filter(a=>!children.includes(a));
 dialog('拆分当前分支',`<p class="hint">${esc(v.node.name)}<br>已采用的整体和其他分支保持原样。勾选要继续查库的部分。</p>
 <div class="stack sm">${list.map(z=>`<label class="labelcheck"><input type="checkbox" name="part" value="${esc(z)}" checked>${esc(z)}</label>`).join('')}</div>
 ${field('也可以自己补充',area('parts','','每行填写一个部件、段落或任务。'))}${field('拆分原因（可选）',input('why','','哪些部分不合适？'))}`,'创建分支并查库',()=>{
   const names=[...$$('[name="part"]:checked',modal).map(el=>el.value),...value('parts').split(/[\n,，、]+/).map(a=>a.trim()).filter(Boolean)];
   if(!names.length)throw Error('请选择或填写至少一个分支');
   return change('split',{parts:names,why:value('why')},'分支已建立，已定位第一项');
 });
}
function tableAttrs(pf,attrs={},prefix='attr'){
 return `<div class="pair">${Object.entries(pf.fields).map(([k,f])=>field(f.label+(f.unit?' · '+f.unit:''),input(prefix+'-'+k,attrs[k]||'','未核实留空','list="'+prefix+'list-'+k+'"')+`<datalist id="${prefix}list-${k}">${dropdown('',f.choices)}</datalist>`)).join('')}</div>`;
}
function readAttrs(pf,prefix='attr'){
 const output={};for(const k of Object.keys(pf.fields)){const x=value(prefix+'-'+k);if(x)output[k]=x}return output;
}
async function detail(i){
 const x=results.items[i],r=await api('resource',{id:x.resource.id,version:x.resource.version});
 dialog(r.name,`<div class="row wrap">${r.roles.map(a=>tag(a)).join('')}${groupTag(x.status)}${tag(r.source,'line')}</div>
 ${thumb(r)}<div class="detail">${esc(r.body||'仅有目录信息')}</div>
 ${Object.keys(r.attrs).length?`<h4>已知属性${view==='desk'?' · 点击可带回要求':''}</h4><div class="chips">${attrs(r,view==='desk')}</div>`:''}
 ${checks(x)}
 <div class="stack sm"><h4>证据与使用范围</h4><p class="small break">${esc(r.proof||'未提供额外核对信息')}</p>
 <p class="small break">${esc(r.rights)} · ${esc(r.access)}</p><p class="small break">${esc(r.origin)}</p>
 <p class="mono quiet break">${esc(r.id)} @${esc(r.version)}</p></div>
 <div class="chips">${r.tags.map(z=>tag(z)).join('')}</div>
 <div class="row wrap between">${r.url?link('打开来源',r.url,'btnlink'):''}
 ${r.id.startsWith('paper:')?btn('paper','研读笔记','soft','book',r.id.slice(6)):''}
 ${craft.label(r)&&x.status!=='rejected'?btn('craft',craft.label(r),'soft','',i):''}${view==='desk'&&!craft.auto(r)&&r.access!=='仅线索'&&!v.node.locked&&!v.node.trial&&x.status!=='rejected'?btn('trial','放入试用副本','primary','plus',i):''}</div>`);
}
function compare(){
 const pins=v.pins;
 dialog('对比清单',pins.length?`<p class="quiet">对比保存的是当时版本。按当前条件重新评议，可点属性带回需求。</p><div class="cols">${pins.map((x,i)=>`<article class="panel stack"><h4>${esc(x.resource.name)}</h4>
 <div class="row wrap">${groupTag(x.status)}${x.old?tag('保留旧版','orange'):''}</div>${thumb(x.resource)}
 <p class="small">${esc(x.resource.body)}</p><div class="chips">${attrs(x.resource,true)}</div>${checks(x)}
 <small>${esc(x.resource.rights)}</small>${btn('unpin','移出对比','btn tinybtn','close',i)}</article>`).join('')}</div>`:empty('还没有对比项','点击候选旁的“对比”，最多保存五项。'),'',null,true)
}
function adjust(){
 const n=v.node,s=n.trial;
 dialog('局部定制',`<div class="detail">${esc(s.resource.body||s.resource.name)}</div>
 ${craft.label(s.resource)?btn('craftSlot',craft.label(s.resource)+' · 生成独立副本','soft','','trial'):''}${field('改法或替换文本',area('patch',s.patch,'只记本分支的改动，不覆盖原始资源。',5),'此处记录文字改法。要改变原件的内容或尺寸，请使用加工。')}
 <h4>本次副本的实测属性</h4>
 <div class="chips">${attrs(s.resource)}</div>${tableAttrs(v.project.profile,s.attributes)}
 ${field('依据',area('proof',s.proof,'覆盖属性时，请写明测量、验证或修改方式。'))}`,'保存副本',()=>change('adjust',{patch:value('patch'),attributes:readAttrs(v.project.profile),proof:value('proof')},'已保存局部改动'),true);
}
function resourceForm(kind,gap='',lead=null){
 const from=kind==='publish'?v.node.choice:null,base=from?.resource;
 const pf=kind==='add'?profile(filters.scope||selected):v.project.profile;
 const defaults=from?reuseDraft(from,pf):{};
 const action={publish:'确认整理',stage:'放入待审区',custom:'建立试用副本',add:'加入本地库'}[kind];
 const heading={publish:'整理为可复用经验',stage:'登记核对过的回件',custom:'从空白局部定制',add:'添加资源'}[kind];
 dialog(heading,`<p class="hint">${esc(pf.name)} · ${kind==='stage'?'需要可使用的正文与核对依据。单独的外链只能当作线索。':kind==='publish'?'已带入本次理由和可核对的记录。请补充适用范围与反例，确认后才会入库。':'仅在此领域使用。脚本和文本只作为资料保存。'}</p>
 ${field('名称',input('rname',defaults.name||lead?.name||'','简短、可搜索的名称','maxlength="130"'))}
 <div class="row wrap">${sys.roles.map(r=>`<label class="labelcheck"><input type="checkbox" name="roles" value="${r}" ${(defaults.roles||['素材']).includes(r)?'checked':''}>${r}</label>`).join('')}</div>
 ${field('内容或完整操作办法',area('rbody',defaults.body||'','输入可供复用的文本、步骤、接口约定等。',5))}
 ${field('检索标签',input('rtags',defaults.tags?.join('，')||(kind!=='add'?v.node.query:''),'用逗号分隔'))}
 <div class="pair">${field('来源或作者',input('rorigin',defaults.origin||lead?.origin||(kind==='custom'?'本人定制':''),'例如，本地原创'))}
 ${field('使用依据',input('rrights',defaults.rights||(kind==='custom'?'本人自编 · 本机使用':''),'写明权利或允许使用范围'))}</div>
 ${field('来源链接（可选）',input('rurl',defaults.url||lead?.url||'','https://…'))}
 <details ${kind==='stage'?'open':''}><summary>填写已知属性</summary><div class="mt">${tableAttrs(pf,defaults.attrs)}</div></details>
 ${field(kind==='publish'?'适用条件与失败反例':'验证依据',area('rproof',defaults.proof||'','用什么方法核实了哪些内容？'))}
 ${['publish','add'].includes(kind)?'<label class="labelcheck"><input id="agree" type="checkbox">已核对来源与使用范围，允许在本地库复用</label>':''}`,action,async()=>{
    const r={name:value('rname'),body:value('rbody'),tags:value('rtags').split(/[,，、|]/).map(z=>z.trim()).filter(Boolean),origin:value('rorigin'),rights:value('rrights'),url:value('rurl'),proof:value('rproof'),roles:$$('[name=roles]:checked',modal).map(el=>el.value),attrs:readAttrs(pf)};
    const d={resource:r,review:check('agree')};
    if(kind==='add'){const result=await post('add',{...d,profile:pf.id});closeDialog();await refresh();filters={q:r.name,scope:pf.id,stream:'local',offset:0,source:'',role:''};await shelf();toast(result.duplicate?'已在库中，未重复新增':'已加入本地库');return}
    if(kind==='stage'){await change('stage',{...d,gap},'已送审');gapDetail(gap);return}
    return change(kind,d,kind==='publish'?'已加入经验整理库':'已建立定制副本');
 },true)
}
function historyLog(){
 const ev=v.history,log=v.receipts;
 dialog('操作与交付记录',`<h3>原工具回执</h3>
 ${log.map(x=>`<div class="event"><b>${hostStatus[x.state]}</b> <small>${dt(x.at)} · ${esc(x.target||x.origin)} · ${esc(x.version||'')}</small><p>${esc(x.note)}</p></div>`).join('')||'<p class="quiet">还没有向外部工具交付。</p>'}
 <h3>项目修订</h3>${ev.map(x=>`<div class="event"><b>${x.revision} · ${esc(x.label)}</b> <small>${dt(x.at)}</small><p>${esc(short(x.info.why||x.info.name||x.info.reason||x.info.query||x.info.note||x.info.parts?.join('、'),150))}</p>
 <details><summary>核对记录</summary><pre class="detail">${esc(JSON.stringify(x.info,null,2))}</pre></details></div>`).join('')}`)
}
function currentGap(id){const g=v.node.gaps.find(g=>g.id===id);if(!g)throw Error('未在本分支找到缺口');return g}
async function findPart(id){
 const where=$('#partResults'), q=value('partQuery').trim();
 const result=await api('search',{...curr(),role:'素材',q,limit:50});
 const rows=result.items.map(x=>x.resource).filter(r=>/^(model|kit):/.test(r.id));
 where.innerHTML=rows.map(r=>`<div class="row wrap between note">
 <b>${esc(r.name)}</b><small>${esc(r.rights)}</small>
 ${btn('returnPart','送回待验收','btn','',''+id,'data-id="'+esc(r.id)+'" data-version="'+esc(r.version)+'"')}</div>`).join('')||'未找到可试装的场景件，请更换关键词。';
}
function gapDetail(id){
 modal.dataset.ticket=id;
 const g=currentGap(id),stale=v.basis!==g.basis,open=['open','reopened'].includes(g.state);
 const blocked=stale||v.node.locked;
 const job=v.jobs?.[id],active=job?.state==='running';
 const r=g.pending||g.returned;const leads=g.discovery.items;const steps=['open','staged','returned','trial','closed'],pos=steps.indexOf(g.state);
 const packed=sys.collector?.scope===v.project.profile.id;
 dialog('缺口与回件　'+ticket(g),`<div class="row between wrap"><h3>${esc(v.node.name)}</h3>${tag(gapState(g,job),open?'orange':'green')}</div>
 <div class="steps">${['查找','待验收','入库','试用','采纳'].map((t,i)=>`<span class="${i<=pos?'done':''}">${t}</span>`).join('')}</div>
 <p class="hint">${esc(g.reason)}<br>登记前查过 ${fmt(g.lookup.scanned)} 条本机记录，${esc(g.lookup.role||'全部用途')}命中 ${g.lookup.matches} 条。${g.lookup.sources.some(x=>x.status!=='已索引'&&x.status!=='本地更新')?'部分来源离线，请核对时效。':''}</p>
 ${blocked?`<div class="hint warn">${stale?'这是旧条件下的回件，不会替换当前分支。请按新条件登记。':'这一项已保留，请先解除保留。'}</div>`:''}
 ${r?`<article class="note stack sm"><h3>${esc(r.name)}</h3>${r.asset?`<img class="supplier" alt="模型预览" src="${url('preview',{sha:r.asset.sha})}">`:''}
 ${r.id.startsWith('model:')?`<img class="supplier" alt="场景件预览" src="${url('thumb',{id:r.id})}">`:''}
 <div class="detail">${esc(r.body)}</div><p class="small">${esc(r.origin)}　${esc(r.rights)}</p><p class="small break">${esc(r.proof)}</p>
 <div class="chips">${attrs(r)}</div>${r.url?link('打开来源',r.url):''}
 ${r.asset?`<small>目录 ${r.asset.details.feed}　通过采集规则 ${r.asset.details.eligible}　标题候选 ${r.asset.details.finalists}</small>`:''}
 </article>`:''}
 ${!blocked&&g.state==='staged'?`<label class="labelcheck"><input id="review" type="checkbox">已检查预览或正文、来源与本地使用许可</label>${field('验收说明',input('reason','','写下已核对的项目与限制'))}<div class="row end">${btn('reject','退回','btn danger','',id)}${btn('approve','验收入库','primary','check',id)}</div>`:''}
 ${!blocked&&g.state==='returned'?`<div class="row end">${btn('reject','退回','btn','',id)+btn('returned','回到本分支试用','primary','next',id)}</div>`:''}
 ${!blocked&&g.state==='trial'?btn('toTrial','查看试用副本','primary','next'):''}
 ${!blocked&&open?`<div class="stack sm">
 <div class="row wrap">
 ${v.project.profile.id==='scene'&&sys.radar?`<div class="stack sm full">
 <b>从场景目录回件</b><small>雷达文章仅供参考。先核对下面的情报快照，再选一个有实物的模型或构件。</small>
 <div class="searchline">${input('partQuery','','例如 推拉门')}${btn('findPart','查找场景件','btn','search',id)}</div>
 <div id="partResults" class="stack sm"></div>${link('打开前沿雷达',sys.radar+'/')}</div>`:''}
 ${packed?btn('acquire',active?'拾藏处理中…':job?.error?'用拾藏重试本单':'用拾藏联网筛选并下载','primary','down',id,active?'disabled':''):''}
 ${sys.feeds.map(x=>btn('collect',x,'soft','down',id,'data-provider="'+esc(x)+'"')).join('')}
 ${btn('stage','手工登记回件','btn','plus',id)+btn('importReceipt','读入回件包','btn','file',id)}
 </div>
 ${packed?`<small id="acquire-status" class="break ${job?.error?'warn':''}" aria-live="polite">${esc(jobText(job))}</small>`:''}
 ${packed?'<small>仅向 Poly Haven 获取公开目录和匹配文件，使用本地采集缓存，不发送项目原句。仅当标题有唯一首选时下载，校验后等待验收。</small>':''}</div>`:''}
 <details ${open?'open':''}><summary>情报快照 · ${g.discovery.count} 条线索（只读）</summary>
 <div class="stack sm mt">${!blocked&&open?`<div class="searchline">${input('leadWord',g.discovery.terms.join(' | '),'重查关键词')}${btn('discover','重查','btn','search',id)}</div>`:''}
 ${leads.map((l,i)=>`<div class="note row wrap between"><div class="grow"><b class="break">${esc(l.name)}</b><br><small>${esc(l.source)} · 仅线索</small></div>${l.url?link('来源',l.url):''}${!blocked&&open?btn('lead','补充内容','btn tinybtn','',id,'data-index="'+i+'"'):''}</div>`).join('')||'<p class="quiet">当前快照未命中，可以换词、使用已登记来源或接收外部回件包。</p>'}</div></details>
 <details><summary>处理记录 · ${g.log.length}</summary>${job?`<p class="small">第 ${job.attempt} 次 · ${esc(job.steps.join(' → '))}</p>`:''}${g.log.map(t=>`<div class="event mt"><small>${dt(t.at)}</small><b> ${esc(t.action)}</b><p>${esc(t.note)}</p></div>`).join('')}</details>
 <div class="row wrap between rule">${stale?'':`<a class="btnlink" href="${esc(url('ticket',{...curr(),gap:id}))}" download>导出缺件单</a>`}
 ${['closed','withdrawn'].includes(g.state)?(!blocked?btn('reopen','重开','linkbtn','undo',id):''):g.state!=='trial'?btn('withdraw','撤回本单','linkbtn danger','',id):''}</div>
 <input type="file" id="receiptFile" accept=".json" hidden data-gap="${id}">`,'',null,true)
}
async function gapOp(action,id,extra={}){
 await change(action,{gap:id,...extra});
 tickets?.postMessage({project:v.project.id,node:v.node.id,gap:id});
 if(action!=='returned')gapDetail(id)
}
const tickets=typeof BroadcastChannel==='function'?new BroadcastChannel('creation-tickets-v2'):null;
let syncing=false;
async function syncTickets(){
 if(syncing||busy||view!=='desk'||!v||!v.node.gaps.some(g=>['open','reopened','staged','returned'].includes(g.state)))return;
 const here=v;
 const selected=modal.open?modal.dataset.ticket:null;
 if(modal.open&&!selected)return;
 if(selected&&$('#reason',modal)?.value||selected&&$('#review',modal)?.checked)return;
 if($('#leadWord',modal)&&here.node.gaps.find(g=>g.id===selected)?.discovery?.terms.join(' | ')!==value('leadWord'))return;
 const dirty=()=>$('#query')?.value!==here.node.query||$('#expand')?.checked!==here.node.expand;
 if(dirty())return;
 syncing=true;
 try{
   const info=await api('progress',curr());
   if(view!=='desk'||v!==here||busy||info.epoch!==v.node.epoch)return;
   if(info.rev===here.project.rev){
     if(!selected)return;
     const job=info.jobs[selected],prev=here.jobs[selected];
     if(!job||job.state==='ready'||job.at===prev?.at&&job.state===prev?.state)return;
     here.jobs[selected]=job;
     if(modal.open&&modal.dataset.ticket===selected&&!$('#leadWord',modal)?.matches(':focus')){
       gapDetail(selected);watch()
     }
     return
   }
   const copy=await api('project',curr());
   if(view!=='desk'||v!==here||busy||copy.node.epoch!==here.node.epoch||dirty()||modal.open&&modal.dataset.ticket!==selected)return;
   if(selected&&(!modal.open||$('#reason',modal)?.value||$('#review',modal)?.checked||$('#leadWord',modal)?.matches(':focus')))return;
   if(!copy.node.gaps.some(g=>here.node.gaps.some(t=>t.id===g.id&&t.state!==g.state)))return;
   const hereId=selected||copy.node.gaps.find(g=>g.state==='returned')?.id;
   v=copy;
   await renderDesk();
   if(modal.open&&modal.dataset.ticket===selected)gapDetail(selected);
   else if(hereId&&!modal.open&&copy.node.gaps.some(g=>g.id===hereId&&g.state==='returned'))toast(ticket({id:hereId})+' 已验收入库，可在原单试用。')
 }catch{/* Offline work stays on the current draft. */}
 finally{syncing=false}
}
if(tickets)tickets.onmessage=e=>{
 if(e.data?.project===v?.project.id&&e.data.node===v?.node.id)syncTickets()
};
window.addEventListener('focus',syncTickets);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncTickets()});
// The other browser can stop at human review for minutes. Keep following the same
// ticket until it is returned, without touching a review the user is typing.
setInterval(()=>{
 if(document.hidden||!modal.open||!modal.dataset.ticket||view!=='desk')return;
 const g=v?.node.gaps.find(x=>x.id===modal.dataset.ticket);
 if(g&&['open','reopened','staged'].includes(g.state)&&!v.node.locked&&g.basis===v.basis)syncTickets()
},2700);
function inbox(){
 view='inbox';
 layout(`<div class="wrapin">${heading('缺口回件','每张单据绑定项目、分支和当时的要求。点开一张回到原处。',btn('reload','刷新','btn','undo'))}
 ${inboxRows.length?`<section class="panel">${inboxRows.map(x=>`<button class="projectrow" data-a="inboxItem" data-v="${x.id}">
 <span class="square">${ic('inbox')}</span><div class="grow"><b class="break">${ticket(x)}　${esc(short(x.part,70))}</b>
 <p class="small break">${esc(short(x.title,78))} · ${esc(x.why)}</p><small>${dt(x.at)} · ${x.count} 条线索${x.job&&['open','reopened'].includes(x.state)?' · '+esc(short(x.job.error||x.job.stage,78)):''}</small></div>
 ${tag(x.stale?'旧条件':gapState(x,x.job),x.state==='closed'?'green':'orange')}${ic('chevron')}</button>`).join('')}</section>`:empty('目前没有缺口单','如果现有资源不合适，从项目里登记缺口。这里会跟踪线索、验收和试用结果。',btn('home','开始一个项目','primary','plus'))}</div>`)
}
async function shelf(){
 view='shelf';results=await api('search',{...filters,limit:16});
 let f=filters,src=sys.sources.filter(a=>a.stream===f.stream);
 layout(`<div class="wrapin stack shelfview"><div>${heading('五大库','按用途查看同一批资源，一条内容可承担多个角色。',btn('add','录入资源','primary','plus'))}
 <div class="panel pad stack"><div class="row between wrap"><div class="seg">${btn('stream','本机库',f.stream==='local'?'sel':'','feed','local')+btn('stream','情报线索',f.stream==='leads'?'sel':'','inbox','leads')}</div>
 <small>已查 ${fmt(results.scanned)} 条 · 命中 ${fmt(results.count)} 条</small></div>
 <div class="filters">${input('shelfQ',f.q,'输入关键词，支持中英文','aria-label="搜索资料"')}
 <select id="scope" aria-label="选择领域">${dropdown(f.scope,[['','全部领域'],...sys.profiles.map(p=>[p.id,p.name])])}</select>
 <select id="source" aria-label="选择来源">${dropdown(f.source,[['','所有来源'],...src.map(z=>[z.name,z.name+' · '+fmt(z.count)])])}</select>${btn('searchShelf','查找','primary','search')}</div>
 ${f.stream==='leads'?'<p class="hint warn">此处只有标题与来源。回到项目中的缺口单补充内容并验收，之后才能试用。</p>':''}</div></div>
 ${tabs(results,f.role)}
 <div class="itemgrid">${results.items.map((x,i)=>hitCard(x,i,false)).join('')}</div>${results.size?'':empty('没有找到结果','可尝试缩小检索词，或查看全部来源。')}${pages(results)}</div>`);
 scrollTo(0,0)
}
const paperLink=(p,n=1)=>link('原文第 '+n+' 页',(p.text_indexed?'/papers/'+p.id+'.pdf':p.url)+'#page='+n);
function evidenceNote(p,x,allowLink=true){
 return `<article class="evidence stack"><div class="row between wrap"><h3>${esc(x.title)}</h3>${paperLink(p,x.page)}</div>
 <div class="finding"><small>原文要点</small><p>${esc(x.finding)}</p></div>
 <div class="finding"><small>本地设计推论</small><p>${esc(x.application)}</p></div>
 <p class="hint">边界　${esc(x.limitation)}</p>${allowLink?btn('paper','查看论文与笔记','linkbtn','book',p.id):''}</article>`;
}
async function evidenceCard(key){
 const all=await api('papers');const p=all.find(x=>x.notes.some(n=>n.stage===key)),note=p.notes.find(n=>n.stage===key);
 dialog('这条建议从哪里来',`<div class="page stack"><p class="small">${esc(p.short)}　${p.year}</p>${evidenceNote(p,note)}</div>`)
}
async function research(id='',q=''){
 view='papers';paperQuery=q;papers=await api('papers',{q});
 const p=papers.find(x=>x.id===id)||papers[0],s=sys.evidence;paperKey=p?.id||'';
 layout(`<div class="wrapin stack"><div>${heading('论文与依据','书目、原文定位和本地设计推论分开保存。','<a href="/api/ris" download class="btnlink">导出 RIS</a>')}
 <div class="panel pad stack"><div class="stats">${[[s.total,'条书目'],[s.checked,'篇原文核对'],[s.pages,'页本机索引'],[s.notes,'条设计依据']].map(([num,t])=>`<span><strong>${num}</strong>${t}</span>`).join('')}</div>
 <div class="searchline">${input('paperQ',q,'查作者、中文笔记或英文原文，例如 bookmark','aria-label="检索论文"')+btn('findPapers','搜索','primary','search')+(q?btn('clearPapers','重置','btn'):'')}</div></div></div>
 ${p?`<div class="papergrid"><div class="panel paperlist">${papers.map(z=>`<button data-a="pickPaper" data-v="${z.id}" class="${p.id===z.id?'sel':''}">${esc(z.short||z.title)}<small>${z.year} · ${z.short?'已核原文':'书目线索'}${z.hits.length?' · 命中 '+z.hits.length+' 页':''}</small></button>`).join('')}</div>
 <div class="panel pad page stack lg"><div class="paperhead stack sm"><div class="row wrap">${tag(p.topic,'green')+tag(p.year)}${p.text_indexed?tag('本机可查 '+p.pages+' 页'):p.short?tag('带原文页码'):tag('待核书目','orange')}</div>
 <h2>${esc(p.title)}</h2><p class="quiet">${esc(p.authors)}</p><p class="small break">${esc(p.citation)}</p><div class="row wrap">
 ${p.text_indexed?link('本机 PDF','/papers/'+p.id+'.pdf','btnlink'):''}${link('作者或出版方原文',p.url)}${link('作者书目',p.index_url)}</div>
 ${p.hits.length?`<div class="chips"><small>原文页码</small>${p.hits.map(i=>paperLink(p,i)).join('')}</div>`:''}
 ${p.sha256?`<details><summary class="small">核对文件摘要</summary><p class="mono break">SHA-256　${esc(p.sha256)}</p></details>`:''}</div>
 ${p.notes.map(n=>evidenceNote(p,n,false)).join('')||'<p class="hint warn">仅有书目和入口。此条尚未用作工程依据。</p>'}
 <div class="stack sm">${field('我的研读笔记',area('note',p.mine,'记录要试的做法、失败反例和本机观察。',4))}
 <div class="row end">${btn('saveNote','保存笔记','primary','check')}</div></div></div></div>`:empty('这次没有命中','尝试作者姓氏、年份或原文单词。')}</div>`);
 setHash('papers'+(p?'/'+p.id:''));const on=$('.paperlist .sel');if(on)on.parentNode.scrollTop=on.offsetTop-30;
}
async function setup(){
 view='setup';const acc=await api('acceptance');
 layout(`<div class="wrapin stack"><div>${heading('接入与验收','领域通过配置扩展。源库只读，试用、采纳与回件在本机单独记账。',(sys.radar?btn('syncLocal','同步模型与雷达','btn'):'')+btn('importProfile','导入领域','primary','plus'))}
 <section class="panel pad stack">${title('已装入的领域',link('接口约定','/contract.json'))}
 ${sys.profiles.map(p=>`<div class="row top wrap"><div class="square">${ic(domains[p.id]||'box')}</div>
 <div class="grow"><h4>${esc(p.name)} <small>${esc(p.id)} · ${p.version}</small></h4><p class="quiet">${esc(p.levels.join('　›　'))}</p></div>
 <a href="${esc(url('template',{id:p.id}))}" class="btnlink" download>下载配置</a>${btn('example','试用','btn','next',p.id)}</div>`).join('')}<input id="profileFile" type="file" hidden accept=".json"></section></div>
 <div class="sourcegrid">${['local','leads'].map(stream=>`<div class="panel"><h3 class="mb">${stream==='local'?'本机资源':'情报快照'}</h3>${sys.sources.filter(s=>s.stream===stream).map(s=>`<div class="entry row between"><div class="grow"><b>${esc(s.name)}</b><p>${esc(s.status)}　${dt(s.at)}</p></div><span class="counter">${fmt(s.count)}</span></div>`).join('')}</div>`).join('')}</div>
 <section class="panel pad stack">${title('原工具入口')}<div class="row wrap">
 ${sys.radar?link('前沿雷达',sys.radar+'/','btnlink'):''}
 ${Object.entries(sys.hosts).filter(([u])=>u.includes('127.0.0.1')).map(([u,a])=>a.map(k=>link(({scene:'编辑器-场景搭建',writing:'工作台-写作',code:'工作台-工程管理',canvas:'画布-概念关联',sources:'资料来源',radar:'情报收件台'})[k],u+(({code:'/engineering.html',sources:'/sources.html',scene:'/?pilot=1'})[k]||'/'),'btnlink')).join('')).join('')}</div>
 <p class="small">在原工具点击“创作助手”发起连接，底座才会出现送回按钮。原工具确认后才会放入副本。</p></section>
 <section class="panel pad stack">${title('验收记录',tag(acc.status,acc.passed?'green':''))}<p class="small">${esc(acc.at||'')} ${esc(acc.summary||'')}</p>
 ${acc.groups.map(g=>`<article class="note"><div class="row between"><b>${esc(g.name)}</b>${tag(g.result,g.ok?'green':'orange')}</div><p class="small mt">${esc(g.note)}</p></article>`).join('')}
 ${acc.limits?`<p class="hint warn">${esc(acc.limits)}</p>`:''}</section></div>`)
}
function guidance(){
 dialog('从原工具出发',`<div class="stack">
 <div class="note"><h4>1　先找整体</h4><p>从原工具打开创作助手，填写一句想法。想看看能做成什么，先点「创意孵化」，从素材和资料挑一个方向。看清检索词和词表扩展，试用最接近的整体。</p></div>
 <div class="note"><h4>2　让条件更具体</h4><p>把候选加入对比，在详情里点属性带回要求。必须项不能靠其他偏好抵消，缺证时要补充实测。</p></div>
 <div class="note"><h4>3　只换不合适的地方</h4><p>保留整体，拆出一项继续查。试用时可保存本次的改法。送回工具后在原处确认，底座采纳和原工具保存分别计数。</p></div>
 <div class="note"><h4>4　确实缺件时</h4><p>写下不用现成件的原因。情报快照只是线索，采集或接收回件后再验收入库。条件变更会拦住旧回件。</p></div>
 <div class="note"><h4>5　需要回退时</h4><p>底座的撤销只处理当前分支的工作副本。原工具里的修改在原工具撤回。已验收入库的资源会继续保留。</p></div>
 </div>`)
}
const ticket=x=>'#'+x.id.slice(-6).toUpperCase();
function gapState(g,j){
 if(['open','reopened'].includes(g.state)){
    if(j?.state==='running')return '采集中';
    if(j?.state==='failed')return '可重试'
 }
 return ({staged:'待验收',returned:'已入库，待试用',closed:'底座已采纳'})[g.state]||gapStatus[g.state]
}
function jobText(job){
 if(!job)return '';
 if(job.state==='failed')return job.stage+' · '+job.error+(job.scope==='coach'?' 仍可按上面的提示继续。':' 原单保留，核对后可重试。');
 if(job.state==='running')return job.stage+' · '+Math.max(0,Math.floor((Date.now()-Date.parse(job.started))/1000))+' 秒';
 return ''
}
function watching(scope){
 return scope!=='coach'&&modal.open&&$('[data-a=acquire]',modal)?.dataset.v===scope
}
let watchId=0;
function watch(){
 clearTimeout(watchId);
 if(view!=='desk'||!Object.values(v.jobs||{}).some(j=>j.state==='running'))return;
 const here=v,ctx=curr();
 watchId=setTimeout(async()=>{
   if(here!==v||view!=='desk')return;
   try{
     const res=await api('progress',ctx);
     if(here!==v||view!=='desk')return;
     if(res.epoch!==here.node.epoch)return;
     for(const [key,job] of Object.entries(res.jobs)){
       if(here.jobs[key]?.state!=='running')continue;
       here.jobs[key]=job;
       if(job.state!=='running'){
         await finish(here,key);return
       }
       const slot=key==='coach'?$('#coach-status'):watching(key)?$('#acquire-status'):null;
       if(slot)slot.textContent=jobText(job)
     }
   }catch{
     const el=$('#acquire-status')||$('#coach-status');
     if(el)el.textContent='暂未连接本机服务，恢复后继续核对。'
   }
   if(here===v)watch()
 },950)
}
async function finish(here,scope,failure=''){
 if(view!=='desk'||here!==v)return;
 const snap=await api('project',curr());
 if(view!=='desk'||v!==here||snap.node.epoch!==here.node.epoch)return;
 const current=watching(scope);
 const job=snap.jobs?.[scope];
 if(!job&&failure){
    delete snap.jobs[scope];
    if(!modal.open||current)toast(failure,true)
 }
 v=snap;
 const aside=$('#inspect');if(aside)aside.outerHTML=infoPanel();
 if(current)gapDetail(scope);
 if(scope!=='coach')tickets?.postMessage({...curr(),gap:scope});
 if(!current&&!modal.open){
   const note=job?.error||failure||(scope==='coach'?'建议已回到原步骤，可自行选用。':'本单已完成校验，在缺口与回件中验收。');
   toast(note,!!(job?.error||failure))
 }
 watch()
}
async function perform(scope){
 const here=v,at=curr(),ai=scope==='coach';
 if(v.jobs?.[scope]?.state==='running')return;
 const prev=v.jobs[scope];
 v.jobs[scope]={state:'running',scope,started:new Date().toISOString(),steps:[],attempt:(prev?.attempt||0)+1,stage:ai?'本机准备中，可按上面的提示继续查库':'拾藏检查来源，关闭本窗仍可继续处理'};
 if(ai)$('#inspect').outerHTML=infoPanel();
 else gapDetail(scope);
 watch();
 let error='';
 try{await post(ai?'suggest':'acquire',ai?at:{...at,gap:scope})}
 catch(e){error=e.message}
 try{await finish(here,scope,error)}catch(e){if(here===v)toast(e.message,true)}
}
async function offer(){
 if(!bridge||!window.opener||window.opener.closed)throw Error('原工具窗口已关闭，请从原位置的“创作助手”继续上次项目。');
 const r=(v.node.trial||v.node.choice).resource,host=bridge,at=curr();
 async function send(){
   if(host!==bridge||v.node.id!==at.node||v.project.rev!==at.rev)throw Error('当前分支已改变，请核对后再送回。');
   const d=await post('offer',{...at,origin:host.origin,desk:host.desk,target:host.title,confirmImport:craft.needsImport(r)});
   if(host!==bridge||!window.opener||window.opener.closed)throw Error('原工具已断开，回原处继续关联后再送回。');
   pendingHost.set(d.id,{project:d.project});
   closeDialog();window.opener.postMessage({kind:'creation-offer',nonce:host.nonce,payload:d},host.origin);
   window.opener.focus();toast('已送到'+host.name+'，等你在原处确认。')
 }
 if(craft.needsImport(r)&&host.desk==='scene')return dialog('送回'+host.name,`<p><b>${esc(r.name)}</b></p><p class="hint">${esc(host.title)}<br>将模型加入“我的素材”。同一文件会复用已有副本。撤回试装不会删除馆藏。</p>`,'确认送入工坊',send);
 return send()
}
function joinParent(){
 if(!popup||!window.opener||window.opener.closed||!sys.hosts[popup.origin])return false;
 window.opener.postMessage({kind:'creation-ready',nonce:popup.nonce},popup.origin);return true
}
async function onMessage(e){
 if(!sys||!window.opener||e.source!==window.opener||!e.data||!sys.hosts[e.origin])return;
 const m=e.data;
 if(m.kind==='creation-init'&&m.nonce===popup?.nonce&&e.origin===popup.origin&&sys.hosts[e.origin].includes(m.desk)){
    if(bridge&&(!m.relink||m.desk!==bridge.desk))return;
    if(m.relink&&modal.open){toast('请先处理当前对话框，再继续关联。',true);return}
    bridge={origin:e.origin,nonce:m.nonce,desk:m.desk,name:String(m.name||'工作台').slice(0,40),title:String(m.title||'').slice(0,180)};
    try{sessionStorage.setItem('creation-peer',JSON.stringify(popup))}catch{}
    window.opener.postMessage({kind:'creation-linked',nonce:bridge.nonce},bridge.origin);
    const old=sys.projects.find(x=>x.id===m.project);
    if(bridge.desk==='radar'){await navigate('inbox');return}
    if(old){await openProject(old.id,m.node||'');return}
    if(['scene','writing','code'].includes(m.desk))selected=m.desk;
    home(String(m.idea||'').slice(0,180));setHash('home');
 }else if(bridge&&m.nonce===bridge.nonce&&m.kind==='creation-ack'&&e.origin===bridge.origin){
    const project=pendingHost.get(m.id)?.project||m.project;
    if(!project||!/^x[a-f0-9]{16}$/.test(m.id))return;
    await post('ack',{origin:e.origin,desk:bridge.desk,id:m.id,note:m.note,state:m.state,instance:m.instance,detail:m.detail});
    window.opener.postMessage({kind:'creation-received',nonce:bridge.nonce,seq:m.seq},bridge.origin);
    pendingHost.delete(m.id);
    if(view!=='desk'||project!==v.project.id)return;
    const here=v,snap=await api('project',curr());
    if(view!=='desk'||here!==v||snap.project.rev!==v.project.rev)return;
    v.receipts=snap.receipts;v.destinations=snap.destinations;
    const aside=$('#inspect');if(aside)aside.outerHTML=infoPanel();
    if(!modal.open)toast(hostStatus[m.state]+' · '+m.note,['error','rejected'].includes(m.state));
 }
}
let ordered=Promise.resolve();
window.addEventListener('message',e=>{ordered=ordered.then(()=>onMessage(e)).catch(z=>toast(z.message,true))});
async function navigate(dest,fromHash=false){
 closeDialog();menu=false;
 if(!fromHash)setHash(dest);
 const [a,k,k2]=dest.split('/');
 if(a==='project'&&k)return openProject(k,k2);
 if(a==='papers')return research(k);
 if(a==='shelf'){
   if(k&&sys.roles.includes(decodeURIComponent(k)))filters={...filters,role:decodeURIComponent(k),source:'',stream:'local',scope:'',offset:0,q:decodeURIComponent(k2||'')};
   return shelf()
 }
 if(a==='setup')return setup();
 if(a==='inbox'){await refresh();return inbox()}
 if(a==='projects'){await refresh();return projects()}
 home()
}
async function decide(a,b,el){
 const n=v?.node,item=results?.items?.[Number(b)]?.resource;
 if(['incubate','checkNote','cueIdea','deskIdea','restartIdea','againIdea','takeIdea','directIdea','ideaRecord','ideaReturn','ideaCraft'].includes(a))return ideas.handle(a,b);
 if(a==='craft')return craft.open(item);
 if(a==='craftSlot')return craft.open(n[b].resource);
 if(nav.some(x=>x[0]===a)){scrollTo(0,0);return navigate(a)}
 if(['trial','pin','restore','decline'].includes(a)){
    const ref={id:item.id,version:item.version};
    if(a==='decline')return reason('哪里不合适？',item.name,'记录并移出推荐',why=>change(a,{...ref,why},'原因已记录，可在“已否决”中恢复'));
    return change(a,ref,a==='trial'?'已放入本地副本，未改原件':'已更新')
 }
 switch(a){
 case 'close':return closeDialog();
 case 'confirm':return modalCallback?.();
 case 'menu':return $('.rail').classList.toggle('open');
 case 'focusHost':return window.opener?.focus();
 case 'help':return guidance();
 case 'domain':selected=b;home(value('idea'));return;
 case 'example':selected=b;closeDialog();setHash('home');home(profile().example);scrollTo(0,0);$('#idea').focus();return;
 case 'create':{
   const idea=value('idea');if(!idea){$('#idea').focus();throw Error('先写一句想法，或点下方示例。')}
   v=await post('new',{profile:selected,idea});await refresh();
   
   group='';role='素材';page=0;return renderDesk(false)
 }
 case 'project':return openProject(b);
 case 'node':return openProject(v.project.id,b);
 case 'history':return historyLog();
 case 'export':return dialog('导出项目',`<p>项目文件包括需求、版本、工作副本、来源、回执和历史。资料来源包只包含已采纳内容。导出前请检查局部记录的分享范围。</p><div class="row wrap"><a class="btnlink" download href="${esc(url('export',curr()))}">项目 JSON</a>${v.tree.some(x=>x.chosen)?`<a class="btnlink" download href="${esc(url('weave',curr()))}">织 · 资料来源包</a>`:''}</div>`);
 case 'offer':return offer();
 case 'undo':case 'lock':case 'guide':case 'cancel':return change(a,{},a==='undo'?'当前分支已撤销一步':'');
 case 'split':return split();
 case 'part':return split([b]);
 case 'aiParts':return split(advice.parts);
 case 'ask':perform('coach').catch(e=>toast(e.message,true));return;
 case 'word':closeDialog();$('#query').value=b;$('#query').focus();return;
 case 'showSlot':{
    const s=n[b];return dialog(s.resource.name,`<div class="detail">${esc(s.resource.body||s.resource.origin)}</div>
     <h4>本次调整</h4><p class="pre">${esc(s.patch||'没有局部调整')}</p><small class="break">${esc(s.proof)}</small>
     <p class="mono break">${esc(s.resource.version)}</p>${checks(v[b])}`);
 }
 case 'adjust':return adjust();
 case 'publish':case 'custom':return resourceForm(a);
 case 'inspect':case 'toTrial':closeDialog();$('#inspect').scrollIntoView();return;
 case 'adopt':return reason('采纳这个版本',originLine('trial')+'。采纳只记入底座。写下选择理由，稍后可整理复用。','确认采纳',why=>change('adopt',{why},'已采纳，原始素材保留不变。'));
 case 'query':page=0;group='';return change('edit',{query:value('query'),expand:check('expand')});
 case 'criteria':return criteria();
 case 'clearCriteria':$$('.reqrow .mode',modal).forEach(x=>x.value='');return;
 case 'useattr':return criteria(JSON.parse(b));
 case 'whyRank':return dialog('如何排序',`<p>先区分可试用、需核对、仅参考、冲突和已否决。可试用只说明当前已写明的硬条件没有问题。</p><p>同组先看偏好命中的权重，再看已核对的权重。未知不算命中。之后按名称、标签、说明与检索词的关系、改造成本和编号排列。</p><p class="hint">示例　偏好权重 3 和 1，只有第一项已证实符合，则命中 3/4，已核 3/4。第二项若证实不符，已核才升至 4/4。</p>${btn('evidence','查看原文依据','linkbtn','book','rank')}`);
 case 'detail':return detail(+b);
 case 'compare':return compare();
 case 'unpin':await change('pin',{id:v.pins[+b].resource.id});return compare();
 case 'gap':{
    const g=n.gaps.find(g=>!['closed','withdrawn'].includes(g.state)&&g.basis===v.basis);
    if(g)return gapDetail(g.id);
    return reason('登记当前缺口','先保存当前查库范围与未采用原因，随后自动查情报快照。','登记并查情报',async why=>{await change('gap',{why,role:role||'素材'});gapDetail(v.node.gaps.at(-1).id)})
 }
 case 'gapDetail':return gapDetail(b);
 case 'findPart':return findPart(b);
 case 'returnPart':return gapOp('stage',b,{catalogId:el.dataset.id,version:el.dataset.version});
 case 'stage':return resourceForm('stage',b);
 case 'lead':return resourceForm('stage',b,currentGap(b).discovery.items[+el.dataset.index]);
 case 'approve':return gapOp(a,b,{review:check('review'),why:value('reason'),version:currentGap(b).pending.version});
 case 'returned':return gapOp(a,b);
 case 'withdraw':case 'reject':case 'reopen':return reason(({withdraw:'撤回缺件单',reject:'退回候选',reopen:'重开缺件单'})[a],'已入库的资源和其他分支不受影响。','确认',why=>gapOp(a,b,{why}));
 case 'discover':return gapOp(a,b,{q:value('leadWord')});
 case 'collect':return gapOp(a,b,{provider:el.dataset.provider});
 case 'acquire':perform(b).catch(e=>toast(e.message,true));return;
 case 'importReceipt':return $('#receiptFile').click();
 case 'inboxItem':{const g=inboxRows.find(x=>x.id===b);return openProject(g.project,g.node,b)}
 case 'syncLocal':{
    const report=await post('sync-local',{});
    await refresh();await setup();
    return toast(report.map(([name,count,status])=>name+' '+count+' · '+status).join(' / '));
 }
 case 'reload':await refresh();return inbox();
 case 'role':if(view==='desk'){role=b;group='';page=0;return renderDesk()}filters.role=b;filters.offset=0;return shelf();
 case 'page':if(view==='desk'){page=+b;await renderDesk();$('#results').scrollIntoView();return}filters.offset=+b;return shelf();
 case 'stream':filters={...filters,stream:b,source:'',role:'',offset:0};return shelf();
 case 'searchShelf':filters={...filters,q:value('shelfQ'),source:value('source'),scope:value('scope'),offset:0};return shelf();
 case 'add':return resourceForm('add');
 case 'paper':closeDialog();return research(b);
 case 'pickPaper':return research(b,paperQuery);
 case 'clearPapers':return research();
 case 'findPapers':return research('',value('paperQ'));
 case 'saveNote':await post('note',{paper:paperKey,text:value('note')});toast('研读笔记已保存在本机');return;
 case 'evidence':return evidenceCard(b);
 case 'importProfile':return $('#profileFile').click();
 }
}
// The form closes as soon as a write commits. While its view refreshes, keep only
// the latest top-level navigation intent, never a second mutation or stale item.
let nextPage='';
async function guarded(fn){
 if(busy)return;
 busy=true;document.body.classList.add('busy');
 try{await fn()}catch(err){nextPage='';toast(err.message,true)}
 finally{busy=false;document.body.classList.remove('busy')}
 const route=nextPage;nextPage='';
 if(route&&!modal.open)await guarded(()=>decide(route,''));
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-a]');if(!el){if(!e.target.closest('.rail'))$('.rail')?.classList.remove('open');return}
 e.preventDefault();
 if(busy&&!modal.open&&nav.some(([name])=>name===el.dataset.a)){
   nextPage=el.dataset.a;return;
 }
 guarded(()=>decide(el.dataset.a,el.dataset.v||'',el));
});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.key!=='Enter')return;
 const action={ideaWords:'againIdea',idea:'create',query:'query',shelfQ:'searchShelf',paperQ:'findPapers'}[e.target.id];
 if(action&&(e.target.id!=='idea'||e.ctrlKey||e.metaKey)){e.preventDefault();guarded(()=>decide(action,''))}
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='status'){group=el.value;page=0;guarded(()=>renderDesk());return}
 if(el.id==='profileFile'||el.id==='receiptFile')guarded(async()=>{
   const f=el.files[0];if(!f)return;
   if(f.size>1800000)throw Error('文件过大。请使用 1.8 MB 以下的 JSON。');
   let obj;try{obj=JSON.parse((await f.text()).replace(/^\uFEFF/,''))}catch{throw Error('文件不是有效的 JSON。')}
   if(el.id==='receiptFile')return gapOp('stage',el.dataset.gap,{bundle:obj});
   let d=obj.profile?obj:{profile:obj};
   dialog('核对领域配置',`<p>${esc(d.profile.name)} · ${esc(d.profile.id)}</p><p class="small">包含 ${d.resources?.length||0} 条资源。仅导入数据，不执行文件内容。旧项目保留已有配置。</p>`,'安装领域',async()=>{let a=await post('profile',d);selected=a.profile.id;await refresh();closeDialog();await setup();toast('领域已添加')})
 });
});
window.addEventListener('popstate',()=>guarded(()=>navigate(location.hash.slice(1)||'home',true)));
(async()=>{
 await refresh();
 const hash=location.hash.slice(1);
 if(hash.startsWith('connect?')&&window.opener){
   const u=new URLSearchParams(hash.slice(8));popup={origin:u.get('origin'),nonce:u.get('nonce')};
   if(!sys.hosts[popup.origin])throw Error('尚未登记这个工作台。');
   home();joinParent();
 }else{
   if(window.opener&&performance.getEntriesByType('navigation')[0]?.type==='reload'){
      try{popup=JSON.parse(sessionStorage.getItem('creation-peer')||'null')}catch{}
      if(joinParent()){
         setTimeout(()=>{if(!bridge)navigate(hash||'home',true).catch(e=>toast(e.message,true))},1600);
         return
      }
   }
   await navigate(hash||'home',true)
 }
})().catch(e=>{root.innerHTML=`<div class="wrapin">${empty('没有打开这条记录',e.message)}<a class="btnlink mt" href="/">回到工作台</a></div>`});
