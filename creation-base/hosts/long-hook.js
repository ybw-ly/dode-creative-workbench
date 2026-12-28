 useEffect(()=>{
  if(!b||!r||home)return
  const hook={book:b,segment:r.s,title:b.title+' · '+r.c.title+' · 当前段落',slot:z.id+'/'+r.s.id,touch,panel,flush,
    get inFlight(){return z.busy},label:r.s.brief||r.c.brief||'',get revision(){return z.edited}}
  window.creationWriting=hook
  return ()=>{if(window.creationWriting===hook)delete window.creationWriting}
 })

