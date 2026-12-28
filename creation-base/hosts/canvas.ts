import './creation-bridge.js'
import { useStore } from './store'
import { activeBoard, findNextCardSpot } from './store/shared'
import { uid } from './types'
import { canvasTextToHtml } from './utils/jsonCanvas'
const { install, requireOk, bodyOf } = (window as any).creationBridge
const get=useStore.getState
install({
 desk:'canvas', name:'织画布',
 placeholder:'写下准备补充的参考、素材或工作步骤',
 tip:'可选任一领域。只发送这一段和当前页名称，返回的结果会成为独立文字卡。',
 confirm:'作为一张新文字卡放入发起时的画布，沿用该画布已有的保存方式。',
 capture(){
    const state=get(),b=activeBoard(state)
    requireOk(state.ready&&b&&state.view==='canvas','请先打开概念画布，切换到画布编辑区。')
    const id=state.project.id,ref=state.activeBoardId
    return {slot:id+'/'+ref,title:state.project.name+' · '+((b as any)?.name||'当前画布'),idea:'',
       check:()=>{const x=get();return x.project.id===id&&x.activeBoardId===ref&&x.view==='canvas'&&activeBoard(x)===b}}
 },
 actions:()=>[['card','新增文字卡']],
 async apply(r:any){
    const state=get(),b=activeBoard(state)!
    const link='http://127.0.0.1:8826/#project/'+r.branch
    const message=[r.name.replace(/[\r\n]+/g,' '),link,r.source,'',bodyOf(r)].join('\n')
    const html=canvasTextToHtml(message)
    const w=392,measure=document.createElement('div')
    measure.className='card-body'
    measure.style.cssText='position:fixed;left:-9999px;top:0;width:'+(w-18)+'px;box-sizing:border-box;visibility:hidden;flex:none;height:auto;overflow-wrap:anywhere'
    measure.innerHTML=html
    document.body.append(measure)
    const h=Math.max(260,Math.min(660,Math.ceil(measure.getBoundingClientRect().height)+75))
    measure.remove()
    const id=uid('card'),spot=findNextCardSpot(b,w,h)
    state.addCard({id,kind:'text',...spot,w,h,html,color:'paper',createdAt:Date.now()})
    const after=activeBoard(get())!
    requireOk(after.cards.some(x=>x.id===id),'画布未确认新增卡片。')
    return {present:(board:any)=>board?.id===b.id&&board.cards.some((x:any)=>x.id===id&&x.html===html),text:'已在当前画布添加独立文字卡 · '+r.name,undoText:'已从画布撤回本次新增卡片。',
     undo:()=>{requireOk(activeBoard(get())===after,'画布已变化，请使用画布的撤销功能。');get().deleteCards([id])}}
 }
})

