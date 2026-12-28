import {makeId} from './base/store'
/** Turn only the bay under the cursor into a door, retaining the other segments. */
export function cutDoor(w,p,g){
 if(w.kind==='door')return [{...w,kind:'wall',closed:true,blocksSight:true,blocksMovement:true,blocksLight:true}]
 let near=null
 const a=w.points
 for(let i=2;i<a.length;i+=2){
  const x=a[i-2],y=a[i-1],dx=a[i]-x,dy=a[i+1]-y,l=Math.hypot(dx,dy)
  if(l<.0001)continue
  const u=Math.max(0,Math.min(1,((p.x-x)*dx+(p.y-y)*dy)/(l*l)))
  const error=Math.hypot(p.x-x-u*dx,p.y-y-u*dy)
  if(!near||error<near.error)near={i,x,y,dx,dy,l,u,error}
 }
 if(!near)return [w]
 const {i,x,y,dx,dy,l,u}=near
 const half=Math.min(.5,g.size/(2*l)),t=Math.max(half,Math.min(1-half,u))
 const from=t-half,to=t+half,P=v=>[x+v*dx,y+v*dy]
 const before=a.slice(0,i),after=a.slice(i)
 if(from>.0001)before.push(...P(from))
 if(to<.9999)after.unshift(...P(to))
 return [
  ...(before.length>=4?[{...w,id:makeId('wall'),points:before}]:[]),
  {...w,kind:'door',points:[...P(from),...P(to)],closed:true,blocksSight:true,blocksMovement:true,blocksLight:true},
  ...(after.length>=4?[{...w,id:makeId('wall'),points:after}]:[]),
 ]
}
