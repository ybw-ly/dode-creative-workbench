// QA-only thumbnail generator; use the production renderer and production meshes.
import {Stock} from './stock'
import {viewport} from './view'
import {kits} from './catalog'
import {start,applyState,piece,primitiveNames} from './assembly'
const w=window as any
const el=document.getElementById('view')
const stock=new Stock()
const view=viewport(el)
const data={}
w.gen=async function(k){
 const d=k==='standard'?{parts:Object.entries(primitiveNames).map(([key,name])=>piece(key,key,name))}:start(k)
 await stock.loadSet(d.parts)
 const picture=(doc,sel='')=>{
  view.show(doc,stock,{selected:'',lone:sel,mode:'paint',explode:0,grid:false,clear:true,fit:true,dir:[.46,.35,1]})
  return view.capture()
 }
 const out={}
 for(const p of d.parts)out[[k==='standard'?p.source:k,p.sec,p.sub].join('/')]=picture(d,p.id)
 if(d.poses)for(const [i,pos] of d.poses.entries())out[k+'@'+i]=picture(applyState(d,pos))
 return out
}
w.ready=true
