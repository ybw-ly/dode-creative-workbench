import * as T from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {OBJExporter} from 'three/examples/jsm/exporters/OBJExporter.js'
import {kit} from './src/kit.ts'
import fs from 'node:fs'
globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
}
const targets=['plate','bridge','stairs','rail','portal','mast','column','pipe','bend','cable','beacon','crate','drum','deck','wall','slider','pad','box','cyl','cap','sphere','cone','ramp','tube','hex']
const shapes=new Map()
fs.mkdirSync('dist/library',{recursive:true})
for(const id of targets){
 const root=new T.Group()
 for(const {geo,role} of kit(id)){
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color:role==='light'?0x63dfcf:0x789cae}))
  mesh.name=role
  root.add(mesh)
 }
 shapes.set(id,root)
 fs.writeFileSync('dist/library/'+id+'.obj',new OBJExporter().parse(root))
}
const items=[]
for(const [id,name,key,cn] of [
 ['platform','Platform','deck','装载台'],['tower','Tower','mast','塔台'],['meter','Meter','beacon','示例仪表'],
 ['sci-fi-airlock-door','Airlock Door','portal','舱门'],['sci-fi-sliding-door','Sliding Door','slider','推拉门'],
 ['sci-fi-cargo-crate','Cargo Crate','crate','货箱'],['sci-fi-fuel-barrel','Fuel Barrel','drum','油桶']
]){
 const data=await new GLTFExporter().parseAsync(shapes.get(key),{binary:true})
 fs.writeFileSync('dist/library/'+id+'.glb',Buffer.from(data))
 items.push({id:'demo-'+id,model:id+'.glb',preview:key+'.png',name,cn,cat:'程序示例',tags:[cn,name],license:'示例几何 · 功能待验证'})
}

// Original box-and-cylinder assemblies built in metres.
for (const [id,rows] of Object.entries({
 jar:[
  ['base',0,.025,0,.27,.05,.27,'iron'],['head',0,.32,0,.25,.04,.25,'orange'],
  ['loop',0,.37,0,.1,.065,.03,'iron'],['vial',0,.175,0,.21,.25,.21,'teal'],
  ['coil',0,.19,0,.09,.24,.09,'honey'],['line',.127,.19,0,.016,.23,.018,'orange']],
 air:[
  ['rack',0,.24,-.07,.33,.48,.045,'slate'],['rail',0,.24,0,.07,.42,.06,'iron'],
  ['tankL',-.094,.23,.025,.1,.4,.1,'teal'],['tankR',.094,.23,.025,.1,.4,.1,'teal'],
  ['hose',0,.45,.02,.22,.019,.018,'orange'],['breath',0,.06,.047,.06,.05,.04,'bone'],
  ['valve',0,.41,.05,.04,.04,.045,'honey'],['rail',0,.336,.088,.14,.026,.025,'orange','lockA'],
  ['rail',0,.163,.088,.14,.026,.025,'orange','lockB']],
 beacon:[
  ['frame',0,.15,0,.32,.29,.17,'slate'],['coil',0,.12,.1,.2,.055,.03,'teal'],
  ['face',0,.22,.1,.24,.105,.04,'bone'],['input',0,.048,.1,.26,.046,.03,'orange'],
  ['antenna',0,.302,0,.34,.021,.09,'iron'],['antenna',-.162,.41,.032,.015,.22,.015,'honey','armL'],
  ['antenna',.148,.41,-.0135,.015,.22,.015,'honey','armR']]
})){
 const root=new T.Group()
 for(const [section,x,y,z,w,h,d,slot,jointKey=''] of rows){
  const geo=['base','head','vial','coil','tankL','tankR'].includes(section)&&id!=='beacon'?
    new T.CylinderGeometry(w/2,w/2,h,24):new T.BoxGeometry(w,h,d)
  const part=new T.Mesh(geo,new T.MeshStandardMaterial())
  part.position.set(x,y,z)
  part.userData={section,slot,jointKey,label:jointKey||section}
  root.add(part)
 }
 const raw=await new GLTFExporter().parseAsync(root,{binary:true})
 fs.writeFileSync('dist/library/'+id+'.glb',Buffer.from(raw))
 fs.writeFileSync('dist/library/demo-'+id+'.obj',new OBJExporter().parse(root))
 items.push({id:'demo-'+id,model:id+'.glb',preview:'demo-'+id+'.png',name:id,cat:'程序示例',license:'示例几何'})
}
fs.writeFileSync('dist/library/library.json',JSON.stringify({items}))
