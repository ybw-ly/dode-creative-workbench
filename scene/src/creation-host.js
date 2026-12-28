import './creation-bridge.js'
import {ui,doc,lib,bank,stage,place,origin,choose,refreshLibrary,replaceReady,UNDO,selection} from './control'
import {meshKey,readPose,visible} from './document'
import {rounded,dimensions,seat} from './creation-assembly.js'
let lastAuto=null
const sameCamera=(a,b)=>a&&b&&a.type===b.type&&Math.abs(a.fov-b.fov)<.001&&Math.abs(a.span-b.span)<.001&&
 ['pos','target'].every(k=>a[k].every((x,i)=>Math.abs(x-b[k][i])<.0001))
const concise=m=>'宽 '+rounded(m.x)+' × 高 '+rounded(m.y)+' × 深 '+rounded(m.z)
const sameTile=(t,x)=>t?.id===x.id&&t.m3&&meshKey(t)===meshKey(x)&&t.x===x.x&&t.y===x.y&&JSON.stringify(t.m3)===JSON.stringify(x.m3)
function joining(d,parent,model,child,j){
  if(!parent||!j||!visible(d,parent)||parent.m3.omit?.length||parent.m3.joint||parent.m3.legacy||parent.m3.raised)return
  const pose=readPose(d,parent)
  const at=seat(j,model,child,pose,{x:d.width/d.grid.size/2,z:d.height/d.grid.size/2})
  if(!at||d.tiles.some(t=>{
    if(!t.m3||t.id===parent.id)return false
    const q=readPose(d,t)
    return Math.hypot(at.x-q.x,at.z-q.z,at.y-q.y)<.02
  }))return
  return at
}
const {install,requireOk}=window.creationBridge
if(location.search||location.hash||document.title.includes('试点')){
 install({
  desk:'scene',name:'编辑器-场景搭建',placeholder:'例如，给维修站做一段带舱门的科幻走廊',
  tip:'查库选件后，回到当前场景确认试装。只传想法、场景名和选中件名称。试装后可撤回，保存仍在工坊。',
  confirm:'新增会放在当前视野内。替换只针对发起时选中的物件。确认后可在工坊撤回。',
  capture(){
    const d=doc(),key=ui().docKey,t=selection().at(-1)
    requireOk(ui().ready&&ui().desk==='edit'&&!ui().plan,'请先进入三维场景编辑，再查库试装。')
    return {title:(d.name||'当前场景')+(t?' · '+((t.m3&&lib.get(meshKey(t))?.name)||t.name||'选中物件'):' · 新增物件'),slot:key,selected:t?.id,
     idea:'',check:()=>ui().docKey===key&&doc()===d&&ui().desk==='edit'&&!ui().plan&&selection().at(-1)?.id===t?.id}
  },
  async inspect(r,ctx){
    if(!lib.has(r.key))await refreshLibrary(false)
    const item=lib.get(r.key)
    requireOk(item,'当前馆藏没有这一版模型，请刷新目录。')
    const d=doc(),target=selection().at(-1),child=await bank.get(item.key)
    const hint=(r.change?'\n文字改法随件保留，模型本身未改变。':'')+(r.animated?'\n此处只核对静态摆放。播放动作请回底座预览。':'')
    if(r.placement){
      const {width:w,yaw}=r.placement
      requireOk(Number.isFinite(w)&&w>=.1&&w<=80&&Number.isFinite(yaw)&&Math.abs(yaw)<=360,'摆放参数不完整。')
      r.report='独立试装 · 尺寸 '+w+' 格 · 朝向 '+yaw+'°'
      return r.report+'。原场景中的其他物件保留。'+hint
    }
    const parent=r.parent,join=parent?.join
    if(parent){
      const anchor=d.tiles.find(t=>t.id===parent.instance&&t.m3&&meshKey(t)===parent.key)
      if(anchor&&join&&(!target||target===anchor)){
        const base=await bank.get(parent.key)
        const at=joining(d,anchor,base,child,join)
        if(at){
          r.snap=at
          r.report='仅适用 '+parent.name+' 与 '+r.name+' 这两个版本。尺寸 '+at.w+'，朝向 '+at.yaw+'°，X '+at.x+'，Y '+at.y+'，Z '+at.z+'。'+join.use
          return '保留 '+(anchor.name||parent.name)+'，在右端新增独立件。建议尺寸 '+at.w+' 格，朝向 '+at.yaw+'°，X '+at.x+'，Z '+at.z+'。\n'+join.use+hint
        }
      }
      return '已保留上级件。当前没有可核对的空闲接点，只能独立放置。请在属性里核对尺寸与朝向。'+hint
    }
    if(target?.m3){
      const pose=readPose(d,target)
      const old=dimensions(await bank.get(meshKey(target)),pose),next=dimensions(child,pose)
      if(old&&next&&!pose.tilt&&!pose.roll&&!target.m3.omit?.length&&!target.m3.joint&&!target.m3.raised){
         const diff=rounded(rounded(next.y)-rounded(old.y))
         const k=old.y/next.y
         r.report='同一摆放尺寸下，原件 '+concise(old)+' 格，候选 '+concise(next)+' 格。仅核对静态外框。'
         return '外框尺寸（格）\n原件　'+concise(old)+'\n候选　'+concise(next)+'\n'+(diff?'候选比原件'+(diff>0?'高 ':'低 ')+Math.abs(diff)+' 格。':'高度相同。')+(Math.abs(diff)>.02?'若先对齐高度，可试等比尺寸 '+rounded(pose.w*k)+' 格，宽约 '+rounded(next.x*k)+' 格，需另核两侧缝隙。':'')+'原位替换保留位置和机位。'+hint
      }
      return '选中件带有变形或拆件关系，无法直接比较高度。请先核对原件属性。'+hint
    }
    const m=dimensions(child,{w:item.w})
    return (m?'新增外框　'+concise(m)+' 格。':'')+'放入后能撤回。要保留修改，请在工坊存版本。'+hint
  },
  actions:(ctx,r)=>r.placement?[['add','按参数放入场景']]:r.snap?[['fit','按建议对齐'],['add','独立放置']]:ctx.selected&&!r.parent?[['replace','替换选中件'],['add','另放一件']]:[['add','放入场景试装']],
  async apply(r,mode,check){
    check()
    const a=lib.get(r.key),target=selection().at(-1),key=ui().docKey
    requireOk(a,'当前工坊找不到这一版模型，请刷新目录。')
    const before=doc(),ids=selection().map(t=>t.id)
    const previousCamera=stage.capture(),previousAuto=lastAuto
    let framed=null
    let id
    if(mode==='replace'){
      requireOk(!r.parent&&target,'请核对原位置。')
      await replaceReady(a,target.id);id=target.id
    }else{
      if(mode==='fit')requireOk(r.snap&&before.tiles.some(x=>x.id===r.parent.instance&&meshKey(x)===r.parent.key),'接点已改变。')
      const at=r.placement?{...origin(),y:0,w:r.placement.width,yaw:r.placement.yaw}:mode==='fit'?r.snap:undefined
      if(r.placement&&target?.m3){const p=readPose(before,target);at.x=p.x+(p.w+at.w)/2+.25;at.z=p.z}
      const part=await place(a,at,at?'assist':'click')
      id=part?.id
    }
    const after=doc(),placed=after.tiles.find(t=>t.id===id)
    requireOk(after!==before&&placed?.m3&&meshKey(placed)===r.key,'场景没有确认装入此件。')
    // Frame an initially empty scene and its measured connection only while that
    // first automatic view is still intact. Never reframe a replacement or a manual view.
    const focus=mode==='add'&&!before.tiles.some(x=>x.m3)?[id]:
      mode==='fit'&&lastAuto?.key===key&&lastAuto?.id===r.parent.instance&&sameCamera(previousCamera,lastAuto.camera)?[r.parent.instance,id]:null
    if(focus)try{
      for(let i=0;i<12&&!stage.box(id);i++)await new Promise(resolve=>requestAnimationFrame(resolve))
      if(doc()===after&&focus.every(x=>stage.box(x))&&sameCamera(stage.capture(),previousCamera)){
        stage.view('focus',undefined,true,focus);framed=stage.capture()
        lastAuto={key,id,camera:framed}
      }
    }catch{}
    return {state:'preview',instance:id,detail:mode==='add'&&!r.placement?'':r.report,
     text:'已'+(mode==='replace'?'替换试装':mode==='fit'?'按接点试装':'放入场景')+' · '+a.name+'。保留时请在工坊存版本。',
     present:copy=>ui().docKey===key&&copy?.tiles?.some(t=>sameTile(t,placed)),
     undoText:'当前场景已撤回试装，原件恢复。已存版本与馆藏保留。',
     undo:()=>{requireOk(doc()===after&&ui().docKey===key,'场景已经继续编辑，请用工坊的历史记录撤销。');const restore=framed&&sameCamera(stage.capture(),framed)
       UNDO();choose(ids)
       if(restore){stage.apply(previousCamera);lastAuto=previousAuto}
     }}
  }
 })
}
