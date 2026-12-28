'use strict'
const G=require('@gltf-transform/core'),F=require('@gltf-transform/functions'),{ALL_EXTENSIONS}=require('@gltf-transform/extensions')
const V=require('gltf-validator'),sharp=require('sharp')
const {stage,color}=require('./shapes.cjs'),clip=require('./clip.cjs')
const {simulate}=require('./physics.cjs')
const max=24000000
const io=new G.NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new G.Logger(G.Logger.Verbosity.ERROR))
function check(ok,msg){if(!ok)throw Error(msg)}
function guard(b){
 check(b.length>28&&b.length<=max&&b.toString('ascii',0,4)==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length&&b.readUInt32LE(16)===0x4E4F534A,'需要完整的 GLB 2.0，最大 24 MB')
 let len=b.readUInt32LE(12)
 check(len<8000000&&20+len<b.length,'模型 JSON 段无效或过大')
 const x=JSON.parse(b.subarray(20,20+len).toString('utf8'))
 const okExt=new Set(ALL_EXTENSIONS.map(k=>k.EXTENSION_NAME).filter(x=>!/(draco|compression|avif|basisu|instancing|float64|float16)/.test(x)))
 for(const k of [...x.extensionsRequired||[],...x.extensionsUsed||[]])check(okExt.has(k),'本机加工器未启用扩展 '+String(k).slice(0,60))
 check(x.buffers?.length===1&&!('uri' in x.buffers[0])&&x.buffers[0].byteLength<=b.length&&(x.images||[]).every(t=>!('uri' in t)&&Number.isInteger(t.bufferView)&&['image/png','image/jpeg','image/webp'].includes(t.mimeType)),'只支持内嵌数据和贴图的 GLB，请先打包外部文件')
 check((x.images||[]).length<=80&&x.nodes?.length<=4096&&x.meshes?.length<=2048&&(x.animations||[]).length<=256,'资源数量超限')
 check(x.accessors?.length<=50000&&x.accessors.every(a=>Number.isSafeInteger(a.count)&&a.count>0&&a.count<=4500000&&!a.sparse)&&x.accessors.reduce((sum,a)=>sum+a.count,0)<=9500000,'含稀疏数据或模型过大，请先在原工具减面')
 let seen=new Set(),count=0
 function walk(i,depth){
   check(depth<=160&&Number.isInteger(i)&&x.nodes[i]&&!seen.has(i),'节点存在循环、共享或层级过深')
   seen.add(i)
   const n=x.nodes[i]
   if(n.mesh!=null){
    for(const p of x.meshes[n.mesh].primitives){
     count+=x.accessors[p.indices??p.attributes.POSITION].count
     check(count<=5500000,'实例展开后的顶点过多')
    }
   }
   for(const k of n.children||[])walk(k,depth+1)
 }
 check(x.scenes?.length===1,'请提供单场景 GLB')
 for(const k of x.scenes[0].nodes||[])walk(k,0)
 check(seen.size>0&&count>0,'文件没有可见网格')
 return x
}
async function verify(b){
 const data=guard(b)
 let pixels=0
 for(const t of data.images||[]){
  const view=data.bufferViews[t.bufferView],at=28+b.readUInt32LE(12)+(view.byteOffset||0)
  const bytes=b.subarray(at,at+view.byteLength)
  check((t.mimeType==='image/png'&&bytes.readUInt32BE(0)===0x89504e47)||(t.mimeType==='image/jpeg'&&bytes[0]===255&&bytes[1]===216)||(t.mimeType==='image/webp'&&bytes.toString('utf8',8,12)==='WEBP'),'贴图头不匹配')
  const info=await sharp(bytes,{limitInputPixels:17000000}).metadata()
  pixels+=info.width*info.height
  check(pixels<=48000000&&(info.pages||1)===1,'贴图累计像素过多或包含动画')
 }
 const report=await V.validateBytes(new Uint8Array(b.buffer,b.byteOffset,b.length),{maxIssues:5000,ignoredIssues:['BUFFER_VIEW_TARGET_MISSING','UNUSED_OBJECT']})
 check(!report.issues.truncated&&!report.issues.numErrors,'glTF 校验未通过 · '+(report.issues.messages.find(q=>!q.severity)?.code||'问题过多'))
 return report.issues.numWarnings
}
function describe(doc,warnings){
 const r=doc.getRoot(),scene=r.listScenes()[0],bounds=G.getBounds(scene),size=bounds.max.map((v,i)=>+(v-bounds.min[i]).toFixed(5))
 check(size.every(v=>Number.isFinite(v)&&v>=0&&v<1e6)&&Math.max(...size)>0,'包围盒不可用')
 const parts=[]
 scene.traverse(n=>{if(n.getMesh())parts.push(n)})
 const materials=r.listMaterials().map((m,i)=>m.getName().slice(0,80)||'材质 '+(i+1))
 let triangles=0
 for(const m of r.listMeshes())for(const p of m.listPrimitives()){
  const count=(p.getIndices()||p.getAttribute('POSITION')).getCount()
  if(p.getMode()===4)triangles+=count/3
  if(p.getMode()===5||p.getMode()===6)triangles+=Math.max(count-2,0)
 }
 return {kind:'model',ext:'glb',size,triangles,warnings,skin:r.listSkins().length,textures:r.listTextures().length,materials,
   parts:parts.map((n,i)=>(n.getName()||n.getMesh().getName()||'网格 '+(i+1)).slice(0,80)),
   clips:r.listAnimations().map(a=>({...clip.parts(a),name:clip.parts(a).name.slice(0,125)})),
   metrics:r.listAnimations()[0]?.getExtras()?.engine==='cannon-es 0.20.0'?r.listAnimations()[0].getExtras():null}
}
async function open(buf){const warnings=await verify(buf);return {doc:await io.readBinary(buf),warnings}}
async function build(buf,kit){
 const {geometry}=require('./vendor/geometry.cjs')
 const parts=geometry(buf,kit),{doc,node,mat}=stage(),colors={base:'#869aa5',black:'#303b43',light:'#3afcce',oxide:'#a55233',rail:'#536575',trim:'#c5cacc',gold:'#e3914b'}
 for(const {p,n,uv,name} of parts){
  const m=mat(colors[name]||'#90a9b1').setName(name)
  if(name==='light')m.setEmissiveFactor([.05,.7,.44])
  const prim=doc.createPrimitive().setMaterial(m).setAttribute('POSITION',clip.accessor(doc,'',p,'VEC3')).setAttribute('NORMAL',clip.accessor(doc,'',n,'VEC3'))
  if(uv)prim.setAttribute('TEXCOORD_0',clip.accessor(doc,'',uv,'VEC2'))
  node(name,doc.createMesh(name).addPrimitive(prim))
 }
 await doc.transform(F.weld())
 return doc
}
async function save(doc){
 const bytes=Buffer.from(await io.writeBinary(doc)),{doc:actual,warnings}=await open(bytes)
 return {bytes,meta:describe(actual,warnings)}
}
async function execute(buf,op,o){
 if(op==='kit'||op==='obj')return save(await build(buf,op==='kit'?o.key:''))
 if(op==='physics'&&o.preset!=='object')return save(simulate(o))
 const {doc,warnings}=await open(buf),r=doc.getRoot(),scene=r.listScenes()[0]
 if(op==='preview')return {bytes:buf,meta:describe(doc,warnings)}
 if(op==='transform'){
   check(!r.listSkins().length,'有骨架的模型请在绑骨工具中调整整体尺度')
   const {min,max}=G.getBounds(scene),angle=o.yaw*Math.PI/360,axis=['x','y','z'].indexOf(o.axis)
   const scale=o.length>0?o.length/(max[axis]-min[axis]):1
   check(scale>0&&scale<100000,'目标轴长度为零或倍率过大')
   const center=min.map((v,i)=>o.pivot==='keep'?0:o.pivot==='floor'&&i===1?-v:-(v+max[i])*.5)
   const base=doc.createNode('原点').setTranslation(center)
   for(const child of scene.listChildren())base.addChild(child)
   const parent=doc.createNode('尺寸与朝向').setScale([scale,scale,scale]).setRotation([0,Math.sin(angle),0,Math.cos(angle)]).addChild(base)
   scene.addChild(parent)
 }else if(op==='finish'){
   let mats=r.listMaterials()
   if(!mats.length){
    const m=doc.createMaterial('新材质');mats=[m]
    for(const mesh of r.listMeshes())for(const prim of mesh.listPrimitives())prim.setMaterial(m)
   }
   if(o.material!==-1){check(mats[o.material],'请重新选择材质');mats=[mats[o.material]]}
   for(const m of mats){
    if(o.replace)m.setBaseColorTexture(null)
    m.setBaseColorFactor([...color(o.color),m.getBaseColorFactor()[3]]).setRoughnessFactor(o.roughness).setMetallicFactor(o.metallic)
   }
   if(o.replace)await doc.transform(F.prune({keepLeaves:true,keepAttributes:true,keepSolidTextures:true}))
 }else if(op==='part'){
   check(!r.listSkins().length&&!r.listAnimations().length,'分件仅支持静态模型，请先在原工具解除绑定')
   const parts=[];scene.traverse(n=>{if(n.getMesh())parts.push(n)})
   check(parts.length>1&&parts[o.part],'需要至少两个网格节点，不能按颜色猜分件')
   for(const [i,n] of parts.entries())if(i!==o.part)n.setMesh(null)
   await doc.transform(F.prune({keepAttributes:true,keepSolidTextures:true}))
 }else if(op==='compress'){
   check(r.listTextures().length,'原件没有贴图')
   let changed=0
   for(const t of r.listTextures()){
    const img=t.getImage(),kind=t.getMimeType()
    if(!img)continue
    const a=sharp(img,{limitInputPixels:17000000}),m=await a.metadata()
    if(Math.max(m.width,m.height)<=o.edge)continue
    a.resize({width:o.edge,height:o.edge,fit:'inside',withoutEnlargement:true})
    if(kind==='image/png')a.png()
    else if(kind==='image/jpeg')a.jpeg({quality:o.quality})
    else if(kind==='image/webp')a.webp({quality:o.quality})
    else throw Error('贴图格式不支持')
    t.setImage(await a.toBuffer());changed++
   }
   check(changed,'所有贴图已在目标尺寸内')
 }else if(op==='reduce'){
   check(!r.listSkins().length&&!r.listAnimations().length&&!r.listMeshes().some(m=>m.listPrimitives().some(p=>p.listTargets().length||p.getMode()!==4)),'减面需要无骨架、无变形目标的静态三角网格')
   const {MeshoptSimplifier}=await import('./vendor/meshoptimizer/meshopt_simplifier.mjs')
   await MeshoptSimplifier.ready
   const before=describe(doc,0).triangles
   await doc.transform(F.weld(),F.simplify({simplifier:MeshoptSimplifier,ratio:o.percent/100,error:o.error,lockBorder:o.border}))
   check(describe(doc,0).triangles<before,'在当前误差和边界限制内无法继续减面，请放宽误差或换一个网格')
 }else if(op==='cleanmesh'){
   check(!r.listSkins().length&&!r.listAnimations().length,'网格清理仅支持静态模型')
   await doc.transform(F.dedup(),F.weld(),F.prune({keepAttributes:true,keepSolidTextures:true}))
   if(o.normals)await doc.transform(F.normals())
 }else if(op==='physics')return save(simulate(o,doc))
 else if(['clip','sequence','freeze'].includes(op))await clip.edit(doc,op,o)
 else throw Error('未知模型操作')
 return save(doc)
}
module.exports={execute,open,save,describe}
