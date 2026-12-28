// Builds against the same local kit.ts as the scene workbench.
import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js'
import {kit} from './kit'
export function geometry(bytes,key=''){
 const list=[]
 function include(geo,name){
  const g=geo.index?geo.toNonIndexed():geo
  if(!g.attributes.position||g.attributes.position.count%3!==0)throw Error('需要三角面')
  if(!g.attributes.normal)g.computeVertexNormals()
  list.push({name,p:g.attributes.position.array,n:g.attributes.normal.array,uv:g.attributes.uv?.array})
 }
 if(key){
  for(const item of kit(key))include(item.geo,item.role)
 }else{
  if(bytes.length>5_000_000)throw Error('OBJ 请控制在 5 MB 内')
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if(text.includes('\0')||!/^v\s/m.test(text)||!/^f\s/m.test(text))throw Error('需要带顶点、面的 UTF-8 OBJ')
  if((text.match(/^\s*f\s/gm)||[]).length>95000||text.split(/\r?\n/).some(x=>x.length>4096))throw Error('OBJ 的面数或单行超限')
  const group=new OBJLoader().parse(text)
  group.traverse(o=>{if(o.isMesh)include(o.geometry,o.name||'网格')})
 }
 if(!list.length||list.length>1000)throw Error('没有网格，或分件过多')
 return list
}
