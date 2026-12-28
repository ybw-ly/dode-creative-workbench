'use strict';
const craft=(()=>{
 let cfg=null,ctx=null,player=null,rev=0;
 const q=s=>modal.querySelector(s),e=val=>esc(val),attr=(x,s)=>' '+x+'="'+e(s)+'"';
 const button=(event,label,klass='btn',extra='')=>'<button type="button" data-work="'+event+'" class="'+klass+'" '+extra+'>'+e(label)+'</button>';
 const apiCraft=x=>post('craft',x), ref=r=>({id:r.id,version:r.version});
 function kind(r){
   if(!r||r.access==='仅线索')return '';
   if(r.tool)return 'tool';
   if(r.id.startsWith('recipe:'))return 'recipe';
   if(r.id.startsWith('effect:'))return 'effect';
   if(r.id.startsWith('motion:'))return 'motion';
   if(r.id.startsWith('sprite:'))return 'image';
   if(r.id.startsWith('made:'))return r.media.type;
   if(r.id.startsWith('sample:'))return r.media.ext==='glb'?'model':'text';
   if(r.id.startsWith('kit:')||r.asset?.kind==='glb'||r.id.startsWith('model:')&&/^(glb|obj)$/i.test(r.attrs?.format))return 'model';
   if(r.roles.includes('素材')&&r.body&&!r.id.startsWith('model:'))return 'text';
   return '';
 }
 function label(r){
   if(!kind(r))return '';
   return r.tool?'使用':r.id.startsWith('motion:')?(r.media.pose?'看姿势':'试播'):r.id.startsWith('effect:')?'试算':kind(r)==='recipe'?'运行流程':kind(r)==='image'?'看图加工':'加工';
 }
 const auto=r=>!!r&&(!!r.tool||['recipe','effect','motion'].includes(kind(r)));
 const positionOK=(r,entry)=>r&&r.id===entry?.id&&r.version===entry.version;
 const needsImport=r=>!!r.asset||(r.media?.kind==='saved'&&r.media.ext==='glb'&&!r.media.native);
 function dispose(){rev++;player?.dispose();player=null}
 function clear(){dispose();ctx=null}
 function nameOf(k){return cfg.tools.find(t=>t.id===k)}
 const current=()=>ctx.list.at(-1);
 const mime=t=>t==='text'?'.txt,.md,.docx,.htm,.html,.srt,.vtt':t==='image'?'.png,.jpg,.jpeg,.webp':'.glb,.obj';
 function allowed(k,m){
   if(!m)return true;
   const t=nameOf(k);
   if(t.kind===m.kind){
     if(m.kind!=='model')return true;
     if(['part','drop','reduce','cleanmesh','transform'].includes(k)&&(m.skin||m.clips.length))return false;
     if(k==='part'&&m.parts.length<2||k==='compress'&&!m.textures)return false;
     return true
   }
   if(m.kind==='model'&&t.kind==='motion')return !!m.clips.length&&(k!=='sequence'||m.clips.length>1);
   return m.kind==='model'&&t.kind==='pose'&&!m.skin&&!m.clips.length
 }
 function schema(t,val,m){
   const f=t.fields.map(a=>{
     const v=val?.[a.key]??a.default,id='craft-'+a.key,k=a.key;
     const info=' data-param="'+k+'"';
     if(a.type==='check')return '<label class="craftcheck"><input type="checkbox" id="'+id+'" '+(v?'checked':'')+info+'>'+e(a.label)+'</label>';
     let fieldBody;
     if(a.type==='number')fieldBody=input(id,v,'','type="number" inputmode="decimal" min="'+a.min+'" max="'+a.max+'" step="any"'+info);
     else if(a.type==='textarea')fieldBody=area(id,v,'旧码头=>新码头\n破门=>卷帘门',4);
     else if(a.type==='color')fieldBody=input(id,v,'','type="color"'+info);
     else{
       let opts=a.options;
       if(a.type==='material')opts=[[-1,'所有材质'],...m.materials.map((s,i)=>[i,(i+1)+' · '+s])];
       if(a.type==='part')opts=m.parts.map((s,i)=>[i,(i+1)+' · '+s]);
       if(a.type==='clip')opts=m.clips.map((s,i)=>[i,(s.name||'片段 '+(i+1))+' · '+(s.duration?s.duration+' s':'固定')]);
       fieldBody='<select id="'+id+'"'+info+'>'+dropdown(v,opts)+'</select>'
     }
     return field(a.label,fieldBody)
   }).join('');
   return '<p class="hint">'+e(t.summary)+'</p><div class="craftparams">'+f+'</div>'
 }
 function values(){
  const args={};for(const x of nameOf(ctx.op).fields){
   const el=q('#craft-'+x.key);
   const n=x.type==='number'||['clip','part','material'].includes(x.type)||x.type==='select'&&typeof x.default==='number';
   if(n&&(!el.value||!el.checkValidity()))throw Error('请检查「'+x.label+'」'+(x.type==='number'?'，范围 '+x.min+' 至 '+x.max:''));
   args[x.key]=n?Number(el.value):x.type==='check'?el.checked:el.value
  }
  return args
 }
 function summarize(m){
   if(m.kind==='text')return m.chars+' 字，'+m.lines+' 行';
   if(m.kind==='image')return m.width+' × '+m.height+' · '+m.ext.toUpperCase()+(m.alpha?' · 透明通道':'');
   if(m.kind==='physics')return '待模拟';
   return m.size.map(x=>+x.toFixed(3)).join(' × ')+' 米 · '+fmt(m.triangles)+' 面 · '+m.parts.length+' 件'+(m.clips.length?' · '+m.clips.length+' 片段':'')+(m.warnings?' · '+m.warnings+' 条格式警告':'')
 }
 function formatSize(n){return n<1000?n+' B':n<1e6?(n/1000).toFixed(1)+' KB':(n/1e6).toFixed(2)+' MB'}
 function address(a,download=false){
  return url('crafted',{handle:a.handle,...(download?{download:1}:{})})
 }
 function compare(a,b){
   if(!b||b.meta.kind!==a.meta.kind)return '';
   let x=a.meta,y=b.meta
   if(x.kind==='text'){
     let i=0;while(i<Math.min(x.sample.length,y.sample.length)&&x.sample[i]===y.sample[i])i++;
     return i<Math.max(x.sample.length,y.sample.length)?'<div class="craftdiff"><small>第一处差异 · 原文第 '+(i+1)+' 字</small><del>'+e(x.sample.slice(Math.max(0,i-12),i+28))+'</del><ins>'+e(y.sample.slice(Math.max(0,i-12),i+28))+'</ins></div>':''
   }
   return ''
 }
 function promptSource(){
   const o=ctx.tool||ctx.steps?.[0]?.op,t=nameOf(o);ctx.op=o;
   const local=view==='desk'&&(v?.node?.trial||v?.node?.choice)?.resource;
   const media=kind(local),wanted=t.kind;
   const useLocal=local&&((media===wanted&&['image','text'].includes(media))||(['model','motion','pose'].includes(wanted)&&['model','motion'].includes(media)));
   const source='<div class="stack sm"><p class="hint">'+e(ctx.steps?.length?ctx.steps.map(x=>nameOf(x.op).name).join(' → '):t.summary)+'</p><small>'+e(t.engine)+' · '+e(t.input)+' → '+e(ctx.steps?.length?nameOf(ctx.steps.at(-1).op).output:t.output)+'</small>'+
    (useLocal?button('local','使用当前件 · '+short(local.name,34),'soft'):'')+
    (wanted==='text'?field('粘贴文字',area('craftText','','粘贴正文或在下方选文件',6)):'')+
    field('选择本机原件','<input type="file" id="craftFile" accept="'+mime(wanted)+'">',wanted==='text'?'只提正文。导入文件优先，最多 28 万字。':wanted==='image'?'静图不超过 1600 万像素、24 MB。':'GLB 须内嵌贴图，最大 24 MB。OBJ 最多 5 MB，仅取几何和分组。')+
    '<div class="row wrap end">'+(ctx.fallback?button('fallback','用库内样本','btn'):'')+button('read',ctx.steps?'载入并复用':'载入原件','primary')+'</div></div>';
   ctx.local=useLocal?local:null;dialog(ctx.title,source)
 }
 function display(q0,base){
   const m=q0.meta;
   if(m.kind==='text')return '<pre class="crafttext">'+e(m.sample)+'</pre>'+(m.chars>m.sample.length?'<small>这里显示前 9,000 字，下载保留全文。</small>':'');
   if(m.kind==='image')return '<div class="craftimg"><img src="'+e(address(q0))+'" alt="图片预览"></div>';
   if(m.kind==='physics')return '<p class="hint">参数决定运动。重新试算会生成新的动画副本。</p>';
   const choices=m.clips.map((x,i)=>[i,(x.name||'片段 '+(i+1))+(x.duration?' · '+x.duration+' 秒':' · 固定姿势')]);
   return '<div class="craftviewer"><canvas aria-label="三维预览，拖动旋转，滚轮缩放"></canvas><small data-player="note">正在读取三维文件…</small><div class="row wrap">'+
    (choices.length>1?'<select id="playerClip" aria-label="预览片段">'+dropdown(q0.preset?.clip??0,choices)+'</select>':'')+
    (choices.length?'<button class="tinybtn btn" type="button" data-player="play">暂停</button><input type="range" min="0" max="1000" value="0" aria-label="播放位置" data-player="seek">':'')+
    '<output></output><button type="button" data-player="reset" class="tinybtn linkbtn">复位视角</button></div></div>'
 }
 async function preview(a){
   dispose();const count=rev;
   const frame=q('#craft-preview');
   frame.innerHTML=display(a,ctx.list[0])+'<small>'+e(summarize(a.meta))+' · '+formatSize(a.meta.bytes)+'</small>';
   if(a.meta.kind!=='model')return;
   const dom=q('.craftviewer'),note=q('[data-player=note]');
   try{
     const r=await fetch(address(a));if(!r.ok)throw Error('暂存文件已过期');
     const bin=await r.arrayBuffer();
     if(rev!==count||!modal.open||!dom.isConnected)return;
     const obj=await window.CreationViewer.show(dom,bin,a.preset?.clip||0,{dark:a.steps.some(s=>s.op==='particle')});
     if(rev!==count||!dom.isConnected){obj?.dispose();return}
     player=obj;
     if(q('#playerClip'))q('#playerClip').onchange=ev=>{
       const ix=+ev.target.value;player?.choose(ix);
       if(q('#craft-clip')&&a===current())q('#craft-clip').value=String(ix)
     }
   }catch(err){if(note?.isConnected)note.textContent='三维预览暂时不可用。可下载 GLB 检查。'}
 }
 function editPane(){
   const x=current(),m=x.meta;
   if(ctx.before||ctx.saved){q('#craft-options').replaceChildren();return}
   const tools=cfg.tools.filter(t=>allowed(t.id,m));
   ctx.op=tools.some(t=>t.id===ctx.op)?ctx.op:
     (tools.some(t=>t.id===x.tip)?x.tip:tools.some(t=>t.id==='clip')?'clip':tools[0].id);
   let t=nameOf(ctx.op),k=t.id;
   const val=x.tip===k?x.preset:ctx.last?.op===k?ctx.last.args:{};
   q('#craft-options').innerHTML='<div class="stack sm">'+field('加工操作','<select id="craft-op">'+dropdown(k,tools.map(z=>[z.id,z.name]))+'</select>')+
     schema(t,val,m)+'<div class="row between wrap"><small>'+e(t.engine)+' → '+e(t.output)+'</small>'+button('apply',k==='physics'?'计算动画':k==='clip'?'提取这段':'试算一步','soft')+'</div></div>';
   const ctl=q('#craft-op');
   ctl.onchange=()=>{ctx.op=ctl.value;editPane()};
   const preset=q('#craft-preset');
   if(preset)preset.onchange=()=>{
     const args=cfg.presets[preset.value];
     for(const key of Object.keys(args))q('#craft-'+key).value=args[key]
   };
   if(q('#craft-mode'))q('#craft-mode').onchange=ev=>q('#craft-color').value=cfg.fx[ev.target.value];
   if(q('#craft-clip'))q('#craft-clip').onchange=ev=>{
      const ix=+ev.target.value;player?.choose(ix);if(q('#playerClip'))q('#playerClip').value=String(ix)
   }
 }
 function trialPossible(){
   if(view!=='desk'||!v||v.node.locked||v.node.trial?.gap||ctx.before)return false;
   if(current().meta.kind==='model'&&v.project.profile.id!=='scene')return false;
   return !v.node.trial||positionOK(v.node.trial.resource,ctx.source)
 }
 function refreshPane(){
   const x=current(),base=ctx.list[0],m=x.meta,final=ctx.saved;
   const has=x.steps.length>0,canSave=has||['obj','converted','docx','html','htm'].includes(x.inputExt),inRecipe=!!ctx.steps;
   const shown=ctx.before?base:x;
   const label=ctx.title, rig=base.rig&&!final?field('同包外形','<select id="craft-rig">'+dropdown(base.rig,Object.entries(cfg.rigs))+'</select>'):'';
   const path=x.steps.map((s,i)=>'<span>'+e((i+1)+' '+nameOf(s.op).name)+'</span>').join(' → ');
   const visual='<div class="stack sm"><div class="row wrap between"><b class="break">'+e(short(base.name,45))+'</b>'+
    (has&&base.meta.kind!=='physics'&&!final?button('compare',ctx.before?'回到结果':'看原件','linkbtn'):'')+'</div>'+
    '<div class="stack sm" id="craft-preview"></div>'+
    (has&&base.meta.kind!=='physics'?'<small>原件　'+e(summarize(base.meta))+' · '+formatSize(base.meta.bytes)+'</small>':'')+
    (has?compare(base,x):'')+
    (x.pose?'<p class="hint">工坊摆放　'+e(x.pose.width)+' 格 · '+e(x.pose.yaw)+'°。在工坊试装时应用，下载的模型保留原朝向。</p>':'')+
    (m.metrics?.engine&&!ctx.before?'<small>'+e(m.metrics.engine)+'　'+e(m.metrics.frames)+' 帧 · '+e(m.metrics.objects)+' 个动态物体 · '+e(m.metrics.contacts)+' 次接触开始</small>':'')+
    (x.inputExt==='obj'?'<small>OBJ 已转为 GLB，仅保留几何与分组，外部材质未导入。</small>':'')+
    (['docx','html','htm'].includes(x.inputExt)?'<small>已提取正文，不保留原排版。</small>':'')+
    (ctx.source?'<small class="break">'+e(ctx.source.rights||ctx.source.source)+' '+(ctx.source.url?link('出处',ctx.source.url):'')+'</small>':'')+
    '</div>';
   const last=ctx.list.length>1?ctx.list.at(-2):null;
   const actionbar=(last&&!final?button('back',x.steps.at(-1)?.op==='physics'?'调整参数':'退回上一步','linkbtn'):'')+
     (shown.meta.ext?'<a class="btnlink tinybtn" download href="'+e(address(shown,true))+'">下载 '+(shown.meta.clips?.length>1?'整包 ':'')+e(shown.meta.ext.toUpperCase())+'</a>':'');
   const savebox=final?'<p class="hint">已入库 · 我的加工副本<br>'+e(final.name)+'</p><div class="row wrap">'+button('find','在库中查看','soft')+(trialPossible()?button('use','放入试用','primary'):'')+'</div>':
     canSave&&!ctx.before?field('副本名称',input('craft-name',ctx.name,'','maxlength="112"'))+
       '<div class="row wrap end">'+button('save','保存入库',trialPossible()?'btn':'primary')+(trialPossible()?button('saveTrial','保存并试用','primary'):'')+'</div>':'';
   const reapply=(inRecipe||ctx.entry?.media?.kind==='saved')&&ctx.list[0].meta.kind!=='physics'&&!final;
   dialog(label,'<div class="craftbox">'+visual+'<div class="stack craftpanel">'+rig+
    (path?'<div class="craftpath">'+path+'</div>':'')+
    (x.changed===false?'<p class="hint warn">结果与上一步相同。可以退回更换参数。</p>':'')+
    '<div id="craft-options"></div><div class="row wrap end">'+actionbar+'</div>'+savebox+
    (reapply?button('reuse','换原件复用这套步骤','linkbtn'):'')+
    '<small id="craft-state" aria-live="polite">'+(final?'已保存独立文件，原件未变。':'仅在本机试算 · 暂存 45 分钟 · 原件不变')+'</small></div></div>','','',true);
   if(q('#craft-name'))q('#craft-name').oninput=ev=>ctx.name=ev.target.value;
   if(q('#craft-rig'))q('#craft-rig').onchange=ev=>{
     const key=ev.target.value;
     guarded(async()=>{const seq=current().steps;await loadRef({id:base.origin,rig:key},seq)})
   };
   editPane();void preview(shown)
 }
 async function applyStep(op,args){
   const a=await apiCraft({action:'run',op,args,handle:current().handle});
   ctx.list.push(a);ctx.last={op,args};ctx.before=false;
   ctx.op=op==='physics'||op==='particle'||op==='drop'||op==='sequence'?'clip':op;
   return a
 }
 async function loadRef(src,steps){
   const prev=ctx;
   const a=await apiCraft({action:'open',...src});
   if(!ctx||ctx!==prev)return;
   ctx.list=[a];ctx.before=false;ctx.saved=null;ctx.last=null;
   ctx.op=ctx.tool||a.tip;ctx.name=short((steps?.length?ctx.title:a.name)+' · 副本',100);
   if(ctx.tool&&!allowed(ctx.tool,a.meta))throw Error('该素材不适合此操作。请核对网格数量、动画轨道或材质条件。');
   if(!steps&&ctx.entry?.id?.startsWith('effect:'))steps=[{op:a.tip,args:a.preset}];
   if(steps?.length){
     for(const {op,args} of steps){
       try{
         if(!allowed(op,current().meta))throw Error('新原件不满足此步骤的输入条件');
         await applyStep(op,args)
       }catch(err){
        ctx.op=op;refreshPane();throw Error('流程在「'+nameOf(op).name+'」停止，之前的预览仍可用。'+err.message)
       }
     }
   }
   refreshPane()
 }
 async function loadFile(){
   const file=q('#craftFile')?.files[0];
   if(file){
     if(file.size>24000000)throw Error('输入最多 24 MB');
     const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('文件读取失败'));r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(file)});
     ctx.source=null;return loadRef({name:file.name,file:data},ctx.steps)
   }
   if(q('#craftText')?.value?.trim()){ctx.source=null;return loadRef({text:q('#craftText').value},ctx.steps)}
   throw Error('请先选择本机文件或粘贴正文')
 }
 async function open(r){
   if(!r||!kind(r))throw Error('这条记录没有可加工的原件');
   clear();cfg=cfg||await api('tools');
   const m=r.media||{};
   ctx={entry:r,source:r,title:r.name,steps:m.kind==='recipe'?m.steps:null,list:[],tool:r.tool,before:false};
   if(r.tool&&r.tool!=='physics'){
    ctx.fallback=({
      clip:'motion:Walking_A',sequence:'motion:Walking_A',freeze:'motion:Jump_Full_Long',place:'kit:portal',part:'kit:portal',finish:'kit:portal',transform:'kit:portal',reduce:'kit:portal',drop:'kit:portal',cleanmesh:'kit:portal',compress:'motion:Walking_A',
      normal:'sprite:scorch_01',convert:'sprite:flame_01',resize:'sprite:smoke_01',rotate:'sprite:spark_01',particle:'sprite:flame_01',crop:'sprite:smoke_01',grade:'sprite:smoke_01',tile:'sprite:flame_01',
      tidy:'sample:zuo1',opencc:'sample:zuo1',chapters:'sample:md-1',joinlines:'sample:zuo1',punct:'sample:zuo1',replace:'sample:zuo1',unique:'sample:zuo1'
    })[r.tool];return promptSource()
   }
   dialog(r.name,'<p class="quiet" aria-live="polite">正在本机读取和核对原件…</p>');
   if(r.tool==='physics')return loadRef({empty:true});
   if(m.kind==='recipe'){ctx.source=await api('resource',{id:m.source});return loadRef(ref(ctx.source),m.steps)}
   return loadRef(ref(r))
 }
 async function handle(event){
   if(!ctx)return;
   if(q('.modalerror'))q('.modalerror').textContent='';
   const here=ctx,stay=q('#craft-state');
   if(stay)stay.textContent='正在本机处理…';
   try{
     if(event==='read')return await loadFile();
     if(event==='local'){ctx.source=ctx.local;return await loadRef(ref(ctx.source),ctx.steps)}
     if(event==='fallback'){ctx.source=await api('resource',{id:ctx.fallback});return await loadRef(ref(ctx.source),ctx.steps)}
     if(event==='apply'){
       await applyStep(ctx.op,values());
       if(ctx===here)refreshPane();return
     }
     if(event==='back'){
       const removing=ctx.list.pop();ctx.before=false;ctx.last=removing.steps.at(-1);ctx.op=ctx.last?.op;
       const x=current();if(x.tip===ctx.op)x.preset=ctx.last?.args||{};
       return refreshPane()
     }
     if(event==='compare'){ctx.before=!ctx.before;return refreshPane()}
     if(event==='reuse'){
       const steps=current().steps.length?current().steps:ctx.entry.media?.steps;
       if(!steps?.length)throw Error('当前版本没有可重用的步骤');
       ctx.steps=steps;ctx.tool=null;ctx.source=null;
       ctx.fallback=ctx.entry.media?.source||ctx.entry.media?.originId||null;
       dispose();
       if(steps[0].op==='physics')return await loadRef({empty:true},steps);
       return promptSource()
     }
     if(event==='find'){
       filters={q:'',scope:'',source:'我的加工副本',offset:0,stream:'local',role:'素材'};
       await refresh();return navigate('shelf')
     }
     if(event==='save'||event==='saveTrial'){
       const result=await apiCraft({action:'save',handle:current().handle,name:ctx.name});
       ctx.saved=result.resource;
       if(event==='save'){await refresh();refreshPane();toast('已进入「我的加工副本」');return}
       refreshPane()
     }
     if(event==='use'||event==='saveTrial'){
       if(!trialPossible())throw Error('副本已保存，请回到原分支核对条件后试用。');
       return await change('trial',{...ref(ctx.saved),usingCopy:true},'加工件已放入试用，原件保留')
     }
   }finally{if(stay?.isConnected)stay.textContent='本机暂存 45 分钟 · 原件不变'}
 }
 document.addEventListener('click',ev=>{
   const el=ev.target.closest('[data-work]');if(!el)return;
   ev.preventDefault();guarded(()=>handle(el.dataset.work))
 });
 document.addEventListener('DOMContentLoaded',()=>{
   modal.addEventListener('close',()=>{if(!modal.open)clear()})
 });
 return {open,kind,label,auto,needsImport,clear}
})();
