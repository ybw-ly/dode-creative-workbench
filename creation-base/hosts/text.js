;(()=>{
 const {install,requireOk}=window.creationBridge
 const hub=window.sourceHub
 const reading=()=>window.creationWriting
 if(location.pathname==='/engineering.html')return
 if(location.pathname==='/sources.html'){
  install({name:'资料来源',desk:'sources',placeholder:'写下要收集的资料主题',
    tip:'只在相同浏览器配置和站点中共用。换端口、地址或浏览器时可用来源备份迁移。',
    capture:()=>({slot:'sources',title:'本机共用来源',idea:'',check:()=>true}),
    confirm:'作为独立来源写入本浏览器。已有相同内容时直接复用。撤回新来源会暂停使用，保留原文。',
    actions:()=>[['source','保存到共用来源']],
    async apply(r){
      const o=await hub.receive(r,'共用')
      return {state:'saved',text:(o.created?'已保存共用来源 · ':'已复用同版来源 · ')+r.name,undo:o.disable,undoText:'新来源已暂停，使用它的任务会停止调用。'}
    }})
  return
 }
 install({name:'写作室',desk:'writing',placeholder:'例如，写一段调查员初到港口的悬疑开场',
   tip:'只发送上面的想法和本书位置，不发送整本书。返回后可用作本段的参考。',
   confirm:'把来源副本关联到本段并保存书稿。可在“本段调用”核对或停用，正文保持原样。',
   capture(){
     const w=reading(),stamp=w?.revision;requireOk(w,'请先进入一部作品，打开打算使用资料的段落。')
     return {slot:w.slot,title:w.title,idea:'',
       check:()=>{const fresh=reading();return fresh?.slot===w.slot&&!fresh.inFlight&&fresh?.book===w.book&&fresh.revision===stamp}}
   },
   actions:()=>[['事件','作为事件'],['世界','作为世界资料'],['人物','作为人物资料']],
   async apply(r,mode,check){
      const {item:x}=await hub.receive(r,'写作',check);check()
      const w=reading(),b=w.book,s=w.segment
      const old=(b.dossiers||[]).find(d=>d.link?.id===x.id)
      if(old)requireOk(old.name===x.name&&old.body===x.body,'本书已修改过此来源副本，未覆盖。')
      const d=old||{id:crypto.randomUUID(),kind:mode,name:x.name,body:x.body,link:hub.snap(x)}
      const before={all:b.dossiers,pins:s.pins,muted:s.muted}
      if(!old)b.dossiers=[d,...(b.dossiers||[])]
      s.pins=[...new Set([...(s.pins||[]),d.id])];s.muted=(s.muted||[]).filter(z=>z!==d.id)
      const changed=JSON.stringify([b.dossiers,s.pins,s.muted])
      const rollback=(saved)=>{
        b.dossiers=saved.all;s.pins=saved.pins;s.muted=saved.muted;w.touch()
      }
      w.touch();w.panel('本段调用')
      try{await w.flush()}
      catch(e){
        if(reading()?.book===b&&changed===JSON.stringify([b.dossiers,s.pins,s.muted]))rollback(before)
        throw Error('书稿尚未确认保存。来源库保留，请核对书稿版本后重试。')
      }
      requireOk(changed===JSON.stringify([b.dossiers,s.pins,s.muted]),'保存期间本段资料有改动，请在本段调用中核对。')
      const sig=JSON.stringify([b.dossiers,s.pins,s.muted])
      return {state:'saved',text:'本段引用已存入书稿 · '+x.name+'。可在“本段调用”核对。',undoText:'已撤回本次关联，原文与来源库保留。',
        undo:async()=>{requireOk(reading()?.book===b&&reading()?.segment===s&&sig===JSON.stringify([b.dossiers,s.pins,s.muted]),'本书资料或段落已变，请在资料库核对。')
         const linked={all:b.dossiers,pins:s.pins,muted:s.muted}
         rollback(before)
         try{await w.flush()}catch(e){
           if(reading()?.book===b&&b.dossiers===before.all&&s.pins===before.pins&&s.muted===before.muted)rollback(linked)
           throw Error('撤回没有保存，请核对书稿再试。')
         }}
      }
   }
 })
})()

