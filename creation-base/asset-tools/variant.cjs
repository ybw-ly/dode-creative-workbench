/* Split a vendor swatch only when the primary node equals the slug and all meshes coincide byte-for-byte. */
const {NodeIO,Logger}=require('@gltf-transform/core')
const {ALL_EXTENSIONS}=require('@gltf-transform/extensions')
const {prune}=require('@gltf-transform/functions')
const validator=require('gltf-validator')
const crypto=require('node:crypto')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
function attributes(node){
 const m=node.getMesh()
 if(!m||node.listChildren().length||node.getSkin()||m.getWeights().length)return ''
 const h=crypto.createHash('sha256')
 for(const primitive of m.listPrimitives()){
   if(primitive.listTargets().length)return ''
   h.update(String(primitive.getMode()))
   for(const type of [...primitive.listSemantics().sort(),'INDEX']){
      const a=type==='INDEX'?primitive.getIndices():primitive.getAttribute(type)
      if(!a||!a.getArray())return ''
      h.update(type+'/'+a.getType()+'/'+a.getComponentType())
      const b=a.getArray();h.update(Buffer.from(b.buffer,b.byteOffset,b.byteLength))
   }
 }
 return h.digest('hex')
}
async function inspect(b){
 const result=await validator.validateBytes(b,{maxIssues:500})
 const {numErrors,numWarnings,numInfos,messages}=result.issues
 assert.equal(numErrors,0,'glTF Validator reported structural errors')
 return {hash:hash(b),numErrors,numWarnings,numInfos,codes:[...new Set(messages.map(x=>x.code))]}
}
;(async()=>{
 const [input,output,slug]=process.argv.slice(2)
 assert(input&&output&&slug&&input!==output)
 const raw=fs.readFileSync(input),format=await inspect(raw)
 const g=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString('utf8'))
 assert(!g.buffers.some(b=>b.uri)&&!g.images.some(im=>im.uri),'only fully embedded files')
 const report={format,split:false}
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.SILENT))
 const doc=await io.readBinary(raw),root=doc.getRoot(),nodes=root.listNodes()
 doc.setLogger(new Logger(Logger.Verbosity.SILENT))
 const base=nodes.find(x=>x.getName()===slug),sig=base&&attributes(base)
 if(base&&sig&&root.listScenes().length===1&&nodes.length>1&&nodes.length<=16&&!root.listSkins().length&&!root.listAnimations().length&&
 root.listScenes()[0].listChildren().length===nodes.length&&nodes.every(n=>n===base||
   n.getName().startsWith(slug+'_')&&attributes(n)===sig&&JSON.stringify(n.getRotation())===JSON.stringify(base.getRotation())&&JSON.stringify(n.getScale())===JSON.stringify(base.getScale()))){
   const variants=nodes.map(x=>x.getName())
   for(const n of nodes)if(n!==base)n.dispose()
   await doc.transform(prune({keepAttributes:true,keepLeaves:true}))
   const out=await io.writeBinary(doc)
   const confirm=await io.readBinary(out)
   assert.equal(confirm.getRoot().listNodes().length,1)
   assert.equal(attributes(confirm.getRoot().listNodes()[0]),sig,'mesh attribute changed')
   report.derived=await inspect(out)
   report.split=true;report.variants=variants;report.primary=slug;report.attributeSha256=sig
   fs.writeFileSync(output,out,{flag:'wx'})
 }
 process.stdout.write(JSON.stringify(report))
})().catch(e=>{console.error(e?.message?.slice(0,200));process.exitCode=1})

