const main=document.querySelector('main'),msg=document.querySelector('#msg')
function el(p,tag,t=''){const a=document.createElement(tag);a.textContent=t;p.append(a);return a}
function btn(p,t,fn){const b=el(p,'button',t);b.onclick=fn}
async function api(path,x){
 const r=await fetch(path,x?{method:'POST',headers:{'X-Studio':'battlemap-3d'},body:JSON.stringify(x)}:{})
 const a=await r.json();if(!r.ok)throw Error(a.error);return a
}
async function load(){
 try{
 const [gaps,stock,conf]=await Promise.all(['/api/intake','/stock','/api/health'].map(p=>api(p)))
 main.textContent=gaps.length?'':'暂未收到缺件。请在试点工坊中选定目标后登记。'
 for(const g of gaps){
 const c=el(main,'article');c.id=g.id
 el(c,'b',g.status+'　·　'+g.history[0].at)
 el(c,'h2',g.term)
 el(c,'small',g.asset+'　 /　'+g.target+'　 /　版本 '+g.version)
 const post=async patch=>{try{await api('/api/intake',{id:g.id,rev:g.rev,...patch});msg.textContent='已记录，工坊刷新可见';await load()}catch(e){msg.textContent=e.message}}
 const e=g.evidence
 el(c,'p',e.error||('前沿雷达文章库 · '+(e.asof||'时间未知')+' · “'+(g.query||g.term)+'” 命中 '+e.total+' 篇，最多展示 5 条'))
 for(const v of e.items){const a=el(c,'a',v.title);if(/^https?:\/\//.test(v.link)){a.href=v.link;a.target='_blank';a.rel='noopener noreferrer'}}
 const q=el(c,'input');q.value=g.query||g.term;q.placeholder='研究关键词'
 btn(c,'重新查情报',()=>post({action:'search',q:q.value}))
 el(c,'hr')
 if(g.name&&g.candidate)el(c,'strong','已回传 · '+g.name)
 if(g.status!=='已解决'){
 el(c,'p','从工坊目录送回候选 · 请先核对当前使用范围')
 const input=el(c,'input');input.placeholder='资产名称或编号'
 const sel=el(c,'select');sel.ariaLabel='候选件'
 const search=()=>{sel.replaceChildren();const q=input.value.trim().toLowerCase()
 const alt=({'推拉门':'sliding-door','舱门':'airlock-door','门扇':'door'})[q]
 for(const v of stock.filter(i=>i.key!==g.asset&&q&&((i.name+' '+i.key).toLowerCase().includes(q)||(alt&&i.key.includes(alt)))).slice(0,35)){
 el(sel,'option',v.name+' · '+v.key+' · '+v.license).value=v.key
 }}
 input.oninput=search;input.value=g.term;search()
 btn(c,'送回试装',()=>sel.value?post({action:'offer',key:sel.value}):msg.textContent='请先找到馆藏候选')
 }
 const d=el(c,'details');el(d,'summary','处理记录 · '+g.history.length)
 for(const h of g.history)el(d,'p',[h.at,({create:'收到',search:'查询',offer:'回传',resolve:'确认',reject:'退回',reopen:'重开'})[h.action],h.note,h.key].join(' '))
 const back=el(c,'a','返回工坊，定位原版本 →');back.href='http://127.0.0.1:'+conf.studio+'/?pilot=1&locate='+g.id
 }
 if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()
 }catch(e){msg.textContent=e.message}
}
document.querySelector('#reload').onclick=load;load()
/* CREATION-INTAKE */
/* Local workbench bridge v2. Only the registered origin and this popup can reply. */
;(()=>{
'use strict'
if(window.creationBridge||!['localhost','127.0.0.1'].includes(location.hostname))return
const service='http://127.0.0.1:'+(document.documentElement.dataset.basePort||'8826')
const make=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el}
const button=(label,id,fn)=>{const b=make('button',label);b.type='button';b.id=id;b.onclick=fn;return b}
const requireOk=(ok,why)=>{if(!ok)throw Error(why)}
const bodyOf=r=>[r.body,r.change?'本次局部调整\n'+r.change:'',r.url?'来源 '+r.url:''].filter(Boolean).join('\n\n')
function install(cfg){
 if(!document.body){document.addEventListener('DOMContentLoaded',()=>install(cfg),{once:true});return}
 if(document.getElementById('creation-host'))return
 const div=make('div');div.id='creation-host'
 const root=div.attachShadow({mode:'open'})
 const style=make('style',`
 :host{all:initial;font-family:"Segoe UI","Microsoft YaHei UI",sans-serif;font-size:14px;line-height:1.65}
 *{box-sizing:border-box}button,input,textarea{font:inherit}button{font-size:13px;border:1px solid #cddbd0;border-radius:8px;color:#253d34;background:#fffefa;padding:8px 13px;cursor:pointer;line-height:1.4;white-space:nowrap}
 button:hover{filter:brightness(.96)}button:disabled{opacity:.55;cursor:progress}
 #creation-open{position:fixed;z-index:2147480;right:0;top:44%;writing-mode:vertical-rl;border-radius:11px 0 0 11px;padding:13px 7px;letter-spacing:2px;font-size:13px;line-height:16px;box-shadow:0 3px 12px #0d262826;color:#f8fcf6;background:#185949;border:1px solid #95b8a4;border-right:0;font-weight:600}
 #creation-open:before{content:"";display:inline-block;width:10px;height:10px;border:1.7px solid #f4d9a5;border-radius:3px;transform:rotate(45deg);margin-bottom:10px}
 #creation-open.done{background:#1a6655}dialog{width:min(480px,94vw);max-height:92vh;border:1px solid #d1dbd1;border-radius:15px;background:#fffefa;color:#1e322b;padding:21px 23px;box-shadow:0 16px 78px #16282033;margin:auto;font:14px/1.75 "Segoe UI","Microsoft YaHei UI",sans-serif;text-align:left;white-space:normal;overflow:auto}
 dialog::backdrop{background:#16272262} .row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:20px}
 h3{font-size:17px;margin:0;font-weight:650}b{overflow-wrap:anywhere}p{margin:9px 0;font-size:13px;color:#53675e;overflow-wrap:anywhere}small{font-size:12px;color:#62776b}#dismiss{font-size:19px;padding:1px 9px;background:none;color:#4b6659;border:0}
 textarea{display:block;width:100%;min-height:108px;padding:10px;border-radius:8px;resize:vertical;color:#1b352e;background:white;border:1px solid #bccdc1;outline-offset:1px;outline-color:#26785e;user-select:text}
 .primary{background:#175d4d;color:white;border-color:#175d4d}.detail{background:#eef2eb;border:1px solid #e6ece1;border-radius:9px;max-height:218px;overflow:auto;overflow-wrap:anywhere;white-space:pre-wrap;user-select:text;padding:12px;line-height:1.6;font-size:13px;margin-top:10px}
 #status{pointer-events:none;position:fixed;z-index:2147481;bottom:6%;right:35px;max-width:min(445px,87vw);border:1px solid #b5cab7;box-shadow:0 5px 23px #142c2330;background:#f5f9f0;color:#1a4937;padding:13px 15px;border-radius:12px}
 #status:empty{display:none}#status button{pointer-events:auto;margin-left:10px;background:#195946;border-color:transparent;color:#fff;padding:5px 9px}
 .err{color:#963c2f}.warn{color:#875625}`)
 const panel=make('dialog');panel.setAttribute('aria-label','创作助手')
 const notice=make('div');notice.id='status';notice.setAttribute('role','status')
 if(cfg.desk==='code'){
   Object.assign(notice.style,{left:'3.8vw',right:'auto',bottom:'12px',maxWidth:'min(445px,62vw)'})
 }
 const launcher=button(cfg.desk==='radar'?'底座回件':'创作助手','creation-open',start)
 launcher.title=cfg.desk==='radar'?'对照单号处理原分支的缺件':'从当前位置查库，送回前可预览和撤回'
 root.append(style,launcher,notice,panel);document.body.append(div)
 let peer=null,nonce='',received=null,snapshot=null,project='',ctx=null,timeout=0,hintTimer=0,offer=null,processing=false
 // Keep the original side tab on the right. Move it only when it covers a control.
 let docking=0
 function dock(){
   if(panel.open||launcher.matches(':hover,:focus-visible')||innerHeight<310)return
   const rect=launcher.getBoundingClientRect(),h=rect.height
   const hit=(y)=>document.elementsFromPoint(rect.left+8,y).some(x=>x!==div&&x.closest('input,button,select,textarea,a[href],[role="button"]'))
   const ok=y=>{for(let i=5;i<h;i+=13)if(hit(y+i))return false;return true}
   if(rect.top>12&&rect.bottom<innerHeight-12&&ok(rect.top))return
   const start=Math.round(innerHeight*.44)
   for(let dist=0;dist<innerHeight;dist+=20)for(const y of [start-dist,start+dist]){
      if(y<24||y+h>innerHeight-16||!ok(y))continue
      launcher.style.top=y+'px';return
   }
 }
 function queueDock(){clearTimeout(docking);docking=setTimeout(dock,180)}
 if(cfg.desk==='scene'||cfg.desk==='writing'){
   window.addEventListener('resize',queueDock)
   window.addEventListener('pointerup',queueDock,true)
   window.addEventListener('scroll',queueDock,true)
   panel.addEventListener('close',queueDock);queueDock()
 }
 const outbox=new Map(),recent=new Set()
 const sessionKey=slot=>'creation-v2:'+cfg.desk+':'+String(slot||'')
 function remember(){
   if(!ctx||!project||!ctx.slot||cfg.desk==='radar')return
   try{sessionStorage.setItem(sessionKey(ctx.slot),JSON.stringify({project,node:ctx.node||''}))}catch{}
 }
 function previous(fresh){
   if(!fresh.slot||cfg.desk==='radar')return null
   try{
     const s=JSON.parse(sessionStorage.getItem(sessionKey(fresh.slot))||'null')
     if(s&&/^p[a-f0-9]{16}$/.test(s.project))return s
   }catch{}
   return project&&ctx?.slot===fresh.slot?{project,node:ctx.node}:null
 }
 const say=(msg,undo=false)=>{
   notice.textContent=msg;clearTimeout(hintTimer)
   if(undo)notice.append(button('撤回本次','undo-now',undoLast))
   hintTimer=setTimeout(()=>notice.replaceChildren(),undo?7600:5200)
 }
 function send(d){if(peer&&!peer.closed)peer.postMessage({...d,nonce},service)}
 function ack(r,state,note,extra={}){
   const seq=crypto.randomUUID()
   const d={kind:'creation-ack',seq,id:r.id,project:r.project,state,note:String(note).slice(0,298),instance:extra.instance||'',detail:extra.detail||''}
   outbox.set(seq,d);send(d)
 }
 window.creationBridge.mark=(state,note,context)=>{
   if(!['saved','exported'].includes(state))return
   for(const item of recent){
     let valid=false
     try{valid=item.present?.(context)}catch{}
     if(valid&&item.state!==state){
       ack(item.r,state,note);item.state=state
       if(item===received)notice.replaceChildren()
     }
   }
 }
 function greet(relink=false){
    clearTimeout(timeout)
    send({kind:'creation-init',name:cfg.name,desk:cfg.desk,title:ctx.title,idea:ctx.idea,project,node:ctx.node||'',relink})
 }
 function dismiss(){
   if(processing)return
   if(offer){ack(offer,'rejected','未确认使用，原工具没有改动');offer=null}
   panel.close()
 }
 panel.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
 function reset(title){
   panel.replaceChildren();const row=make('div');row.className='row';row.append(make('h3',title),button('×','dismiss',dismiss));panel.append(row)
   const error=make('p');error.className='err';error.id='error'
   return error
 }
 function openPanel(){if(!panel.open)panel.showModal()}
 function start(){
   if(offer||processing)return
   notice.replaceChildren()
   const error=reset(cfg.name+' · 创作助手')
   let fresh
   try{fresh=cfg.capture()}catch(e){panel.append(make('p',e.message));openPanel();return}
   const title=make('p',fresh.title),area=make('textarea');area.value=fresh.idea||'';area.placeholder=cfg.placeholder||'你想做什么？可以先写一句话。';area.maxLength=180;area.id='idea';area.setAttribute('aria-label','创作想法')
   panel.append(title)
   if(cfg.desk!=='radar')panel.append(area)
   panel.append(make('p',cfg.tip||'新窗口只收到上面的文字。候选送回后由你决定是否试用。'))
   const foot=make('footer')
   if(received?.undo)foot.append(button('撤回上次','undo-last',undoLast))
   const last=previous(fresh)
   if(last)foot.append(button('继续上次项目','resume',()=>launch(fresh,'',last,error)))
   const go=button(cfg.desk==='radar'?'打开缺口回件':'打开创作库','go',()=>launch(fresh,area.value,'',error));go.className='primary';foot.append(go)
   panel.append(error,foot);openPanel()
   if(cfg.desk!=='radar')area.focus()
 }
 function launch(fresh,idea,ref,error){
   clearTimeout(timeout)
   if(ref&&peer&&!peer.closed){
     ctx=fresh;snapshot=fresh.check;project=ref.project;ctx.node=ref.node;ctx.idea=idea
     panel.close();greet(true);peer.focus();return
   }
   const id=crypto.randomUUID(),link=service+'/#connect?'+new URLSearchParams({origin:location.origin,nonce:id})
   const other=window.open(link,'cb'+id.replaceAll('-',''))
   if(!other){error.textContent='浏览器拦截了新窗口，请允许本页打开本地创作库。';return}
   peer=other;nonce=id;ctx=fresh;snapshot=fresh.check;ctx.idea=idea;ctx.node=ref?.node||'';project=ref?.project||'';panel.close()
   timeout=setTimeout(()=>say('底座未响应。请先启动本机创作底座，再重新打开。'),8500)
 }
 function check(){requireOk(!snapshot||snapshot(),'原位置或内容已变化，本次未写入。回原工具核对位置，点“创作助手”里的“继续上次项目”再送回。')}
 async function undoLast(){
   if(!received||processing)return
   const x=received;processing=true
   try{
    await x.undo()
    recent.delete(x);ack(x.r,'undone',x.undoText||'已撤回本次变动，库中来源保留')
    received=null;launcher.classList.remove('done');panel.close();say(x.undoText||'已撤回本次变动，库中来源保留')
    if(x.nonce===nonce)try{snapshot=cfg.capture().check}catch{snapshot=()=>false}
   }catch(e){panel.close();say(e.message)}
   finally{processing=false}
 }
 async function accept(r,mode){
   if(processing||offer!==r)return
   processing=true
   for(const b of panel.querySelectorAll('button'))b.disabled=true
   try{
     check()
     const result=await cfg.apply(r,mode,check)
     received={...result,r,nonce}
     if(result.present){
       recent.add(received)
       while(recent.size>48)recent.delete(recent.values().next().value)
     }
     ack(r,result.state||'applied',result.text,result)
     offer=null;panel.close();launcher.classList.add('done');say(result.text,!!result.undo)
     try{snapshot=cfg.capture().check}catch{snapshot=()=>false}
   }catch(e){
     ack(r,'error',e.message||'未能接收');offer=null;panel.close();say(e.message||'未能接收');snapshot=()=>false
   }finally{processing=false}
 }
 async function review(r){
   if(offer||processing){ack(r,'error','请先处理当前候选');return}
   try{check()}catch(e){ack(r,'error',e.message);say(e.message);return}
   offer=r
   let preview=''
   try{
     if(cfg.inspect)preview=await cfg.inspect(r,ctx)
     if(offer!==r)return
     check()
   }catch(e){offer=null;ack(r,'error',e.message);say(e.message);return}
   reset('确认送回 · '+cfg.name)
   const text=make('div',bodyOf(r));text.className='detail'
   panel.append(make('p',r.projectName+'　/　'+r.part),make('b',r.name),text,make('p',r.source),make('small',r.rights))
   const actions=make('footer')
   actions.append(button('暂不用','reject',dismiss))
   for(const [mode,label] of cfg.actions(ctx,r)){
     const b=button(label,'accept-'+mode,()=>accept(r,mode));b.className='primary';actions.append(b)
   }
   const note=make('p',preview||cfg.confirm||'只写入当前目标。');note.style.whiteSpace='pre-line'
   panel.append(note,actions);openPanel()
 }
 window.addEventListener('message',e=>{
   if(e.origin!==service||!peer||peer!==e.source||!e.data||!nonce||e.data.nonce!==nonce)return
   const d=e.data
   if(d.kind==='creation-ready'){
     greet()
   }else if(d.kind==='creation-linked'){
      for(const pending of outbox.values())send(pending)
   }else if(d.kind==='creation-received')outbox.delete(d.seq)
   else if(d.kind==='creation-bind'&&/^p[a-f0-9]{16}$/.test(d.project)&&/^n[a-f0-9]{16}$/.test(d.node)){
      project=d.project;ctx.node=d.node;remember()
   }
   else if(d.kind==='creation-offer'&&d.payload?.desk===cfg.desk&&/^x[a-f0-9]{16}$/.test(d.payload.id)){
     const r=d.payload
     if(cfg.desk==='radar')return
     if(!['sources','canvas'].includes(cfg.desk)&&r.profile!==cfg.desk)return
     if(![r.name,r.source,r.version,r.resourceId,r.body,r.change].every(k=>typeof k==='string'))return
     review(r)
   }
 })
}
window.creationBridge={install,bodyOf,requireOk}
})()



;window.creationBridge.install({desk:'radar',name:'情报收件台',tip:'查阅底座提交的缺件单。回件须经本地验收，再由原项目决定是否试用。',capture:()=>({slot:'intake',title:'情报收件台 · 跨项目缺口',check:()=>true}),actions:()=>[]})
