const fs=require('fs'),crypto=require('crypto'),v=require('gltf-validator')
;(async()=>{
 const result=[]
 for(const file of process.argv.slice(2)){
 const b=fs.readFileSync(file), h=crypto.createHash('sha256').update(b).digest('hex')
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8'))
 const {numErrors,numWarnings,numInfos,messages}= (await v.validateBytes(b,{maxIssues:20})).issues
 result.push({hash:h,errors:numErrors,warnings:numWarnings,info:numInfos,notes:messages.map(m=>m.code),nodes:j.nodes?.length||0,mesh:j.meshes?.length||0,anim:j.animations?.length||0,tool:'gltf-validator@2.0.0-dev.3.10'})
 }
 console.log(JSON.stringify(result))
})()
