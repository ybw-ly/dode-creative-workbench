const fs=require('node:fs'),MiniSearch=require('minisearch'),L=require('json-logic-js'),V=require('gltf-validator'),assert=require('node:assert/strict')
async function main(){
 const data=require('./example.json')
 const docs=data.items.map(x=>({id:x.key,name:x.name,body:[x.name,x.en,...x.tags].join(' ')}))
 const seg=new Intl.Segmenter('zh',{granularity:'word'})
 function tokenize(s){return Array.from(seg.segment(s.replaceAll('_',' '))).filter(t=>t.isWordLike).map(t=>t.segment.toLowerCase())}
 const index=new MiniSearch({fields:['body'],storeFields:['name'],tokenize})
 index.addAll(docs)
 const plain=docs.map(d=>new Set(tokenize(d.body)))
 const searches=['pipe','door','门扇','门','窗框','window','管道','舱门','airlock','sliding','石','河卵石'].map(q=>{
 const sub=docs.filter(d=>d.body.toLowerCase().includes(q)).length,exact=plain.filter(d=>tokenize(q).every(t=>d.has(t))).length,hit=index.search(q,{combineWith:'AND'}),prefix=index.search(q,{prefix:true}).length
 return {q,sub,exact,mini:hit.length,prefix,first:hit[0]?.name||null}
 })
 const alias={'舱门':'airlock door','推拉门':'sliding door','管道':'pipe','门':'door 门扇'}
 const mapped=Object.entries(alias).map(([q,words])=>({q,words,results:index.search(words,{combineWith:q==='门'?'OR':'AND'}).map(x=>x.name)}))
 const models=[]
 for(const file of process.argv.slice(2)){
 const buf=fs.readFileSync(file)
 const {numErrors,numWarnings,numInfos,messages}=(await V.validateBytes(new Uint8Array(buf),{maxIssues:20})).issues
 models.push({bytes:buf.length,numErrors,numWarnings,numInfos,codes:messages.map(m=>m.code)})
 }
 assert.equal(searches.find(x=>x.q==='pipe').exact,1)
 assert.equal(searches.find(x=>x.q==='pipe').sub,2)
 assert.deepEqual(mapped[0].results,['Airlock Door'])
 const rules=[
 ['文件异常',{'>':[{'var':'errors'},0]}],
 ['风格冲突',{'and':[{'===':[{'var':'style'},'老楼']},{'===':[{'var':'asset'},'科幻']}]}],
 ['需验证开合',{'and':[{'===':[{'var':'interactive'},true]},{'!==':[{'var':'tested'},true]}]}],
 ['外发待核',{'and':[{'===':[{'var':'publish'},true]},{'!==':[{'var':'rights'},true]}]}]]
 const examples=[{errors:1},{style:'老楼',asset:'科幻'},{interactive:true},{publish:true},{interactive:true,tested:true,style:'不限',publish:true,rights:true},{interactive:true,publish:true,style:'老楼',asset:'科幻'}]
 const tests=examples.map(f=>rules.filter(([k,r])=>L.apply(r,f)).map(([k])=>k))
 assert.deepEqual(tests,[['文件异常'],['风格冲突'],['需验证开合'],['外发待核'],[],['风格冲突','需验证开合','外发待核']])
 const result={node:process.version,revision:data.revision,count:docs.length,searches,mapped,models,rules,examples,tests}
 fs.writeFileSync('result.json',JSON.stringify(result,null,2))
 console.table(searches);console.log(mapped,models,tests)
}
main().catch(e=>{console.error(e);process.exitCode=1})

