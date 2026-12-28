import {kits} from './catalog'
import {createMap,createTile} from '../document'
import {makeDeck,pattern,stamp} from './deck'
export function salvage(lib){
 const blank=createMap('母舰 · 器材回收区',8,6,'slab',80)
 let cells=pattern(blank,'step')
 for(const x of [0,7])cells=stamp(blank,cells,x,1,x,4,'guide',.08,1)
 const d=makeDeck(blank,cells,'slab')
 const camera={pos:[2.67,3.73,6.42],target:[0,1.5,-.85],type:'perspective',span:5.2,fov:36}
 const whole={pos:[4.95,7.8,10.12],target:[0,.6,0],type:'perspective',span:8.6,fov:38}
 d.bench={...d.bench,camera,shots:[{...whole,id:'far',name:'整块底座'},{...camera,id:'near',name:'三件实物'}],mode:'paint',grid:false,tab:'3d'}
 for(const [k,x,z,w,yaw]of [['air',-1.99,-1.14,1.45,-22],['jar',0,-1.25,1.2,-7],['beacon',1.89,-1.18,1.7,10]]){
  const source=lib.get(kits[k].key)
  if(source)d.tiles.push(createTile(d,source,{x,z,w,yaw}))
 }
 return d
}
