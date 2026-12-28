'use strict'
// Binary local pipe: one JSON line, then source bytes. No paths from the client.
const fs=require('fs'),pixels=require('./pixels.cjs'),models=require('./models.cjs')
console.log=console.warn=()=>{}
async function main(){
 const raw=fs.readFileSync(0),end=raw.indexOf(10)
 if(end<0||end>65536)throw Error('处理参数无效')
 const {kind,op,o}=JSON.parse(raw.subarray(0,end).toString('utf8')),input=Buffer.from(raw.subarray(end+1)) // GLB accessors require 4-byte alignment
 let result
 if(kind==='text'&&op==='opencc'){
   const convert=require('opencc-js').Converter({from:o.to==='cn'?'t':'cn',to:o.to})
   result={bytes:Buffer.from(convert(input.toString('utf8'))),meta:{kind:'text',ext:'txt'}}
 }else if(kind==='image'){
   if(op==='preview'){
    const m=await pixels.inspect(input)
    await require('sharp')(input,{limitInputPixels:16000000}).stats()
    result={bytes:input,meta:m}
   }else{
    let out=await pixels.run(input,op,o)
    result=Buffer.isBuffer(out)?{meta:await pixels.inspect(out),bytes:out}:await models.save(out)
   }
 }else result=await models.execute(input,op,o)
 if(result.bytes.length>24000000)throw Error('结果超过 24 MB，请降低分辨率或减少时间')
 process.stdout.write(JSON.stringify(result.meta)+'\n')
 process.stdout.write(result.bytes)
}
main().catch(e=>{
 let s=String(e.message||e)
 process.stderr.write(String(e.stack||s).slice(0,900))
 process.stdout.write(JSON.stringify({error:/[\u3400-\u9fff]/.test(s)&&!/[a-zA-Z]:[\\/]/.test(s)?s.slice(0,150):'无法解码或处理该文件，请检查输入或换一种处理方式。'})+'\n')
 process.exitCode=1
})
