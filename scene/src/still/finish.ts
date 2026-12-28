import * as T from 'three'
import {kits,paints} from './catalog'
export const template=key=>Object.values(kits).find(k=>k.key===key)
export const crafted=v=>v?.family==='own'&&(/^实物 · /u.test(v.name)||!!template(v.key))
export const itemName=s=>String(s||'').replace(/^实物 · /u,'')
export const nativeSlot=o=>{
 const e=o.userData||{}
 if(!o.name?.startsWith('surface_')&&e.schema!=='scene.surface/1')return
 if(!Object.prototype.hasOwnProperty.call(paints,e.slot))return
 return {msSlot:e.slot,isInk:!!e.isInk}
}
export const marker=(value,ink=false)=>'surface_'+value+(ink?'_i':'_m')
export function finish(k){
 const p=paints[k]
 if(!p)throw Error('缺少材质 '+k)
 const a=new T.MeshStandardMaterial({name:marker(k),color:p.hex,metalness:p.metal,roughness:p.rough,emissive:p.glow?p.hex:'#000000',emissiveIntensity:p.glow,transparent:p.alpha<1,opacity:p.alpha,depthWrite:p.alpha>=1,side:T.DoubleSide})
 a.shadowSide=T.FrontSide
 return a
}
export function equip(result,clay){
 for(const k of Object.keys(paints)){
  result[marker(k)]=clay?result.base:finish(k)
 }
 const skip=new T.MeshBasicMaterial({visible:false});skip.name='surface_hidden'
 result.surface_hidden=skip
 return result
}
export function painted(palette,explicit,attrs){
 if(attrs.msSlot&&(!explicit||explicit==='auto')){
  const p=palette[marker(attrs.msSlot)]
  if(p===palette.base&&(attrs.isInk||['glass','fluid'].includes(attrs.msSlot)))return palette.surface_hidden
  if(p)return p
 }
 return (!attrs.accent&&palette[explicit])||palette[attrs.slot]||palette.base
}
