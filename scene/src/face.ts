import {clamp} from './block'
import {api} from './document'
import {note,guarded} from './control'
import {ink,mark,selectedBlock,selectedZone,noLock,art,changeShape,changeZone} from './flat'
export const roles={auto:'未标面',front:'正面',left:'左侧',right:'右侧',top:'朝上',base:'朝下',inset:'凹口',lit:'发光',trim:'饰条'}
export const roleColor={auto:'#9ca4ac',front:'#61a6c4',left:'#586ca3',right:'#6fc295',top:'#f4c265',base:'#65568a',inset:'#363e4e',lit:'#f48453',trim:'#ce7998'}
export const asRole=(s,l)=>s?.face||l.face||'auto'
export function grayOf(s,l,o,role=asRole(s,l)){
 let a=o.angle*Math.PI/180
 const r={auto:1,front:1.025,right:.88+.42*Math.sin(a),left:.88-.42*Math.sin(a),top:1.06+.29*Math.cos(a),base:.7-.2*Math.cos(a),inset:.41,lit:1.58,trim:1.16}[role]||1
 const g=clamp(Math.round(l.gray+s.v+0),0,255)
 return 'rgb('+g+','+g+','+g+')'
}
export function generatePass(show='classified'){
 return guarded('计算每条可见边与所属面块',async()=>{
  let o=art(),r=await api(show==='light'?'flat/lighting':'flat/linepass',{art:o})
  if(o!==art())throw Error('画面已经改变，请重算线稿')
  mark({pass:r,passArt:o,mode:show,solo:false,tool:'select'})
  return r
 })
}
export function candidate(uv){
 const o=art(),c=ink(),l=selectedZone(),s=selectedBlock()
 if(!s||s.cut||!noLock(l))return note('先选一个实体再取面')
 return guarded('沿结构线寻找封闭面',async()=>{
  const q=await api('flat/face',{art:o,id:l.id,shape:s.id,uv,gap:c.gap??2})
  if(o!==art())return
  mark({candidate:{...q,id:s.id},mode:'faces'})
  if(q.open)note('没有分隔出小面。可整块标记，或用「圈面」圈出一部分')
 })
}
export function confirmFace(pts,c=ink(),s=selectedBlock()){
 if(!s||!pts||pts.length<6)return
 const facets=[...(s.facets||[]),{role:c.role||'right',mat:c.fmat||'inherit',pts}]
 changeShape({facets},s);mark({candidate:null,facet:facets.length-1,tool:'select',mode:'faces'})
}
export function setFaces(s,l,role,mat,same=false){
 if(!s||!noLock(l))return
 const shapes=l.shapes.map(b=>b.id===s.id||same&&!b.cut&&b.name===s.name?{...b,face:role,...(mat!=='inherit'?{mat}:{})}:b)
 changeZone({shapes,stale:!!l.print},l)
 mark({candidate:null,mode:'faces',tool:'select'})
}
export function tagged(s,l,o){
 const n=s.lines?.length||0,m=s.line??l.line??o.lines??.5,lim=Math.round(n*m)
 return [...(s.lines||[]),...(s.strokes||[])].map((pts,i)=>{
  let label=i>=n?'manual':'ornament',len=0,x=[],y=[]
  for(let k=0;k<pts.length;k+=2){
   x.push(pts[k]);y.push(pts[k+1]);if(k)len+=Math.hypot(pts[k]-pts[k-2],pts[k+1]-pts[k-1])
  }
  const span=Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y))
  if(i<n&&(span>=.15||span>=.088&&Math.hypot(x[0]-x.at(-1),y[0]-y.at(-1))>.86*len))label='form'
  const user=s.edits?.[i]
  return {pts,i,label:user||label,user,active:m>0&&user!=='omit'&&(user||i>=n||i<lim)}
 })
}
