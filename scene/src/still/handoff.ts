import {kits} from './catalog'
import {template} from './finish'
// Send only IDs. The scene refetches its own catalog from localhost.
// Explicit confirmation in the source scene is required to replace geometry.
const channel='scene-workshop-item-v1'
export function reworkLink(t,sid){
 const key=t.m3.asset,route=template(key)?.id||key
 const p=new URLSearchParams({item:route,actor:t.id,sid:sid||''})
 return '/?'+p.toString()
}
export function postItem(key){
 try{
  const p=new URLSearchParams(location.search)
  const origin=kits[p.get('item')]?.key||p.get('item')
  const link=new BroadcastChannel(channel)
  link.postMessage({key,origin,actor:p.get('actor'),sid:p.get('sid')})
  link.close()
 }catch{}
}
export function listenForItem(receive){
 if(typeof BroadcastChannel==='undefined')return
 const link=new BroadcastChannel(channel)
 link.onmessage=({data})=>{
  if(!/^own:[a-f0-9]{32}$/.test(data?.key||''))return
  receive(data)
 }
 return ()=>link.close()
}
