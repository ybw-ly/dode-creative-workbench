  async function digestText(fields){
    const bytes=new TextEncoder().encode(JSON.stringify(fields))
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),z=>z.toString(16).padStart(2,'0')).join('')
  }
  async function recordId(info,name,body,desk){
    return 'creation-'+(await digestText([info.project,info.node,info.version,name,body,desk])).slice(0,32)
  }
  function portableLink(link,desk){
    const q=link?.receipt
    return !!(db&&q&&q.desk===desk&&link.rev===1&&!get(link.id)&&
      /^creation-[0-9a-f]{32}$/.test(link.id)&&/^p[0-9a-f]{16}$/.test(q.project)&&
      /^n[0-9a-f]{16}$/.test(q.node)&&/^[0-9a-f]{16}$/.test(q.version)&&
      typeof link.origin==='string'&&link.origin.endsWith('@'+q.version)&&
      q.origin===link.origin&&[1,2,3].includes(q.priority))
  }
  async function recoverable(list,desk){
    await ready;await reload()
    if(!['写作','编程'].includes(desk))throw Error('请在对应工作台恢复来源。')
    const newRows=new Map()
    for(const {link,name,body} of list){
      if(!portableLink(link,desk)||link.name!==name||typeof body!=='string'||body.length>100000)continue
      const q=link.receipt
      if(await recordId(q,name,body,desk)!==link.id)continue
      const x={...fresh(name,body,link.origin),desk,id:link.id,rev:1,priority:q.priority,receipt:q}
      if(valid(x))newRows.set(x.id,x)
    }
    const found=[...newRows.values()]
    return {count:found.length,names:found.map(x=>x.name),restore:async()=>{
      if(!found.length)return 0
      await save(found)
      if(!found.every(x=>allowed(get(x.id),desk)&&get(x.id).body===x.body))throw Error('请在资料来源里核对恢复结果。')
      return found.length
    }}
  }
  async function receive(r,desk,check=()=>{}){
    await ready;await reload()
    const body=window.creationBridge.bodyOf(r)
    const receipt={desk,project:r.project,node:r.node,version:r.version,origin:r.source,priority:2}
    const x={...fresh(r.name,body,r.source),id:await recordId(receipt,r.name,body,desk),desk,rev:1,receipt}
    if(!valid(x))throw Error('来件需要非空正文、标题和来源。')
    check()
    const prev=get(x.id)
    if(prev){
      if(!allowed(prev,desk)||prev.name!==x.name||prev.body!==body||prev.origin!==r.source)throw Error('同版来源已暂停或被本地改写。未覆盖，请先在来源库核对。')
      return {item:prev,created:false}
    }
    await save([x]);const saved=get(x.id)
    if(!saved)throw Error('未能确认来源已保存。')
    return {item:saved,created:true,disable:async()=>{
      await reload();const now=get(x.id)
      if(!now||now.version!==saved.version)throw Error('此来源已更新，请在资料库内复核。')
      await save([{...now,enabled:false}])
    }}
  }

