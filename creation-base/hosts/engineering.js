;(()=>{
 const {install,requireOk}=window.creationBridge
 install({name:'工程台',desk:'code',placeholder:'例如，保留解析接口，把配置读取改成无第三方依赖',
    tip:'只发送上面的任务描述与名称。返回的资料由你决定是否挂入当前任务。',
    confirm:'只加入任务单和本浏览器来源库，不运行代码。要长期保留，请在工程台保存工程包。',
    capture(){
      const j=job(),sig=JSON.stringify([j,data.cards])
      return {slot:index+'-'+j.name,title:j.name||'当前工程任务',idea:j.task?.slice(0,180)||'',
        check:()=>j===job()&&JSON.stringify([job(),data.cards])===sig}
    },
    actions:()=>[['模块','作为模块'],['约定','作为约定'],['变更','作为变更']],
    async apply(r,k,check){
      const {item:x}=await hub.receive(r,'编程',check);check()
      const before=structuredClone(data),taskIndex=index
      let i=data.cards.findIndex(c=>c[3]?.id===x.id)
      if(i<0)i=data.cards.push([k,x.name,x.body,hub.snap(x)])-1
      else requireOk(data.cards[i][1]===x.name&&data.cards[i][2]===x.body,'任务已有不同内容，保留现有版本。')
      if(!job().pins.includes(i))job().pins.push(i)
      render();const stamp=JSON.stringify(data)
      $('status').textContent='已加入本次任务。保存工程包后可再次载入。'
      return {present:pack=>pack===data&&data.cards[i]?.[3]?.id===x.id&&data.jobs[taskIndex]?.pins.includes(i),text:'已加入任务单 · '+x.name+'。请保存工程包。',undoText:'已撤回本次任务引用，来源库保留。',
       undo:()=>{requireOk(index===taskIndex&&JSON.stringify(data)===stamp,'工程已有其他改动，请在本任务取消勾选。');data=before;render();$('status').textContent='已撤回本次任务引用。'}}
    }
 })
})()

