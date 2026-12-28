import {plateInput,renderPixels,canvasBytes} from '../ifx/relief'
import {ringPath,bounds} from './model'
// Local enlarged preview. Keep the same light direction and drawing-space scale as the full plate.
export function cropInput(o,l,box,mode='gray',width=640){
 const m=width/box.size
 const layer={...l,shapes:l.shapes.map((s,i)=>{
  const u=bounds(ringPath(s)),pad=box.size*.26
  if(u.u<box.x-pad||u.v<box.y-pad||u.x>box.x+box.size+pad||u.y>box.y+box.size+pad)return null
  return {...s,cx:s.cx-box.x,cy:s.cy-box.y,printOrder:i}
 }).filter(Boolean)}
 const q=plateInput(o,layer,mode,m)
 return {...q,width,height:width,refK:Math.max(.45,Math.sqrt(o.w*o.h)/1600)*m,offsetX:Math.round(box.x*m),offsetY:Math.round(box.y*m)}
}
export async function enlarge(o,l,box,mode='gray',width=640,signal=null){
 const input=cropInput(o,l,box,mode,width)
 const a=await renderPixels(input,signal)
 return canvasBytes(input.width,input.height,a)
}
