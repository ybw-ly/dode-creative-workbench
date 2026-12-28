'use strict';
const ideas=(()=>{
 let batch=null,onDesk=false;
 function source(z,label){
   if(!z)return '';
   return '<div class="row between wrap"><small>'+esc(label)+' · '+esc(z.source)+'</small><button type="button" class="linkbtn" data-a="ideaRecord" data-v="'+esc(z.id)+'">'+esc(z.name)+'</button></div>'
 }
 function reading(rows,status){
  if(!rows?.length)return '<p class="quiet">'+esc(status||'')+'</p>';
  return '<details class="rule"><summary>书库取材位置 · '+rows.length+' 条</summary><div class="stack sm">'+
    rows.map((r,i)=>'<div class="stack sm"><b class="break">'+esc(r.name)+'</b><div class="row wrap"><small>「'+esc(r.term)+'」 · 书号 '+esc(r.book)+' · 段落索引 '+esc(r.row)+' · 偏移 '+esc(r.offset)+'</small>'+
      (r.proof?btn('checkNote','核对上下文','linkbtn','',i):'')+'</div><div hidden class="hint break" id="idea-note-'+i+'"></div>'+
      (batch&&r.motifs?.length?'<div class="row wrap"><small>加到检索词</small>'+r.motifs.map(m=>btn('cueIdea',m.word,'tinybtn soft','',m.word)).join('')+'</div>':'')+'</div>').join('')+
    '<small>'+esc(status)+'。同段取词只供联想，搭配建议由底座给出。书中原文不随方案转存。</small></div></details>'
 }
 function eNote(x){return esc('《'+short(x.name,36)+'》 · 段 '+x.row+'　「'+x.term+'」附近有「'+x.word+'」')}
 function card(b,choose){
  return '<section class="panel pad stack sm">'+
    '<div class="row between wrap idea-heading">'+thumb(b.resource)+'<h3 class="grow break">'+esc(b.title)+'</h3><small class="break">'+esc(b.reason)+'</small></div><p>'+esc(b.outline)+'</p>'+
    source(b.resource,'素材')+
    (b.prompt?'<div class="hint"><small>同段取材　'+eNote(b.prompt)+'</small><p>'+esc(b.prompt.tip)+'</p></div>':'')+
    source(b.guide,'技术核对')+
    (b.guide?'<small class="break">'+esc(short(b.guide.note,110))+'</small>':'')+
    source(b.next,'可借用')+'<p class="hint">第一步　'+esc(b.first)+'</p>'+
    '<div class="row between wrap"><small class="amber">待核对　'+esc(b.needs.join(' · '))+'</small>'+choose+'</div></section>'
 }
 function show(){
   const b=batch,source=b.scanned;
   let rows=b.directions.map((x,i)=>card(x,onDesk&&v.node.locked?'':btn('takeIdea','沿这个方向查库','soft','arrow',i))).join('');
   if(!rows)rows=empty('还没有匹配的原件','试试换成具体物件、行为或气氛。也可以保留原话去登记缺口。',onDesk?btn('close','回到当前分支','soft'):btn('directIdea','按原话查库','soft'));
   dialog('创意孵化','<div class="stack"><div class="row wrap">'+input('ideaWords',b.idea,'想做什么？','maxlength="180" class="grow"')+btn('againIdea','再查','btn','search')+'</div>'+
      '<small>本机检索　'+fmt(source.material||0)+' 条素材 · '+fmt(source.support||0)+' 条资料及方法。含联想命中 '+fmt(b.hits)+' 件，以下为组合建议。</small>'+
      '<div class="chips">'+b.terms.slice(0,8).map(x=>tag(x)).join('')+'</div>'+
      reading(b.books,b.bookStatus)+rows+(rows&&!onDesk?'<div class="row wrap end">'+btn('directIdea','仍按原话查库','linkbtn')+'</div>':'')+'</div>','','',true)
 }
 async function run(desk=false,newText=null){
    onDesk=desk;
    const idea=(newText??(desk?v.node.name:value('idea'))).trim();
    if(!idea){$('#idea')?.focus();throw Error('先写下一个物件、一个词或一种气氛。')}
    batch=await post('incubate',{idea,...(desk?curr():{profile:selected})});show()
 }
 async function choose(i){
    if(!batch)return;
    if(value('ideaWords').trim()!==batch.idea)throw Error('检索词有变化，请先点「再查」。');
    const d={idea:batch.idea,direction:i==null?'':batch.directions[i].key}
    group='';role='素材';page=0;
    if(onDesk)return change('incubate',d,'已把方向和出处留在本分支，原件放入对比。');
    v=await post('new',{profile:batch.profile,...d});closeDialog();await refresh();return renderDesk(false)
 }
 function saved(){
    const b=v.node.concept;
    if(!b)return run(true);
    onDesk=true;batch=null;
    dialog('创意孵化','<p class="quiet">'+esc(b.idea)+'</p>'+card(b,'')+reading(b.books,b.bookStatus)+
     '<div class="row wrap end">'+(!v.node.locked&&!v.node.trial?btn('restartIdea','再找方向','linkbtn','search'):'')+btn('close','回到分支','btn')+'</div>','','',true)
 }
 async function record(id){
    const choice=batch?.directions||[v.node.concept];
    const z=choice.flatMap(b=>[b.resource,b.guide,b.next]).find(z=>z?.id===id)
    if(!z)throw Error('资料不在本轮检索里');
    const r=await api('resource',{id:z.id,version:z.version});
    const run=craft.label(r),valid=batch?'':run;
    dialog(z.name,'<div class="chips">'+r.roles.map(s=>tag(s)).join('')+'</div><p class="detail">'+esc(short(r.body,1900))+'</p><p class="quiet break">'+esc(r.proof)+'</p>'+
     '<small class="break">'+esc(r.source+' · '+r.rights)+'</small><div class="row wrap end">'+(z.url?link('出处',z.url):'')+
     btn('ideaReturn','返回方向','btn')+(valid?btn('ideaCraft',valid,'primary','',z.id):'')+'</div>')
 }
 async function handle(a,b){
    if(a==='checkNote'){
      const row=(batch||v.node.concept).books[+b],dst=$('#idea-note-'+(+b));
      if(!dst.hidden){dst.hidden=true;return}
      if(!dst.childNodes.length){
        const {book,term,proof}=row;
        const z=await post('incubate/context',{row:row.row,book,term,proof});
        dst.innerHTML=esc(z.before)+'<mark>'+esc(z.term)+'</mark>'+esc(z.after)
      }
      dst.hidden=false;return
    }
    if(a==='cueIdea'){
      const t=$('#ideaWords');if(!t||!batch)return;
      const prev=t.value.trim(),next=prev.includes(b)?prev:prev+'，'+b;
      if(next.length>180)throw Error('合并后超过 180 字，请先精简原句。');
      t.value=next;t.focus();return
    }
    if(a==='incubate')return run(false);
    if(a==='deskIdea')return saved();
    if(a==='restartIdea')return run(true,v.node.concept?.idea||v.node.name);
    if(a==='againIdea')return run(onDesk,value('ideaWords'));
    if(a==='takeIdea')return choose(+b);
    if(a==='directIdea')return choose(null);
    if(a==='ideaRecord')return record(b);
    if(a==='ideaReturn')return batch?show():saved();
    if(a==='ideaCraft'){
      const r=await api('resource',{id:b});
      const z=[v.node.concept?.resource,v.node.concept?.next].find(x=>x?.id===r.id);
      if(!z||z.version!==r.version)throw Error('这份原件已变化，请重新查库。');
      return craft.open(r)
    }
 }
 return {handle}
})();
