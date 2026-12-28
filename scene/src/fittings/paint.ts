import {finish} from '../ifx/finish'
import {fitsInRect} from './assemble'
import {isFit} from './model'
import {api} from '../document'
export async function prepare(doc,o,l,next,id,paint,remove=false){
 if(l.lock||l.hidden)throw Error('请先显示并解锁分区')
 const bare={...l,shapes:next,print:undefined,stale:false,partial:false}
 const staged={...o,layers:o.layers.map(a=>a===l?bare:a),proof:undefined}
 const hasPrevious=!!l.print&&paint&&!l.stale
 if(!paint){
  await api('flat/validate',{art:staged})
  return {next:staged,action:remove?'拆除构件':'写入灰形'}
 }
 // Calculate on a detached document. Only apply the geometry if the print
 // has been confirmed by the native recovery endpoint.
 const box=hasPrevious?fitsInRect(o,l.shapes,next,id):null
 const validation=await finish({...doc,flat:staged},[l.id],box,hasPrevious?l.print:null)
 if(!validation.prints?.[l.id])throw Error('没有收到分区底片，已保留原图')
 const result={...staged,proof:validation,layers:staged.layers.map(x=>x.id===l.id?
  {...x,print:validation.prints[l.id],partial:!!box}:x)}
 return {next:result,action:box?'局部上色 · 框外未改':'首次整区上色'}
}
