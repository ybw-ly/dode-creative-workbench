'use strict'
// Sample glTF LINEAR/STEP TRS animation. Quaternions follow the short arc.
// Only read the source accessors. A rig can share samplers across clips.
const F=require('@gltf-transform/functions')
function check(ok,msg){if(!ok)throw Error(msg)}
function duration(a){
 let n=0; for(const s of a.listSamplers())n=Math.max(n,s.getInput().getArray().at(-1));return n
}
function parts(a){
 return {name:a.getName()||'未命名', duration:+duration(a).toFixed(4), tracks:a.listChannels().length}
}
function blend(a,b,f,q){
 if(!q)return a.map((v,i)=>v+(b[i]-v)*f)
 let dot=a.reduce((v,x,i)=>v+x*b[i],0);
 if(dot<0){b=b.map(x=>-x);dot=-dot}
 let u=1-f,v=f
 if(dot<0.9995){let angle=Math.acos(dot),d=Math.sin(angle);u=Math.sin(u*angle)/d;v=Math.sin(v*angle)/d}
 const z=a.map((x,i)=>x*u+b[i]*v), l=Math.hypot(...z)
 check(l>0&&Number.isFinite(l),'旋转轨道无效')
 return z.map(x=>x/l)
}
function evaluate(channel,t){
 const s=channel.getSampler(),a=s.getInput().getArray(),v=s.getOutput(),path=channel.getTargetPath(),mode=s.getInterpolation()
 check((mode==='LINEAR'||mode==='STEP'||mode==='CUBICSPLINE')&&['rotation','translation','scale'].includes(path),'此工具仅支持骨架或物体的线性、三次样条、阶梯位移、旋转和缩放轨道')
 let lo=0,hi=a.length-1
 if(t>=a[hi])lo=hi;
 while(lo+1<hi){let mid=(lo+hi)>>1;if(a[mid]<=t)lo=mid;else hi=mid}
 if(mode==='CUBICSPLINE'){
   const start=v.getElement(3*lo+1,[])
   if(t<=a[lo]||lo===hi)return start
   const end=v.getElement(3*hi+1,[]),out=v.getElement(3*lo+2,[]),input=v.getElement(3*hi,[]),dt=a[hi]-a[lo],f=(t-a[lo])/dt,f2=f*f,f3=f2*f
   const result=start.map((x,i)=>x*(2*f3-3*f2+1)+out[i]*dt*(f3-2*f2+f)+end[i]*(3*f2-2*f3)+input[i]*dt*(f3-f2))
   if(path==='rotation'){const len=Math.hypot(...result);check(len>1e-8,'四元数样条无效');return result.map(q=>q/len)}
   return result
 }
 const b=v.getElement(lo,[])
 if(t<=a[lo]||lo===hi||mode==='STEP')return b
 return blend(b,v.getElement(hi,[]),(t-a[lo])/(a[hi]-a[lo]),path==='rotation')
}
function accessor(doc,name,data,type){
 return doc.createAccessor(name).setType(type).setBuffer(doc.getRoot().listBuffers()[0]).setArray(data instanceof Float32Array?data:Float32Array.from(data))
}
function channel(doc,anim,node,path,times,values,mode='LINEAR'){
 const out=accessor(doc,'',values,path==='rotation'?'VEC4':'VEC3')
 const sampler=doc.createAnimationSampler().setInput(times).setOutput(out).setInterpolation(mode)
 const c=doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler)
 anim.addSampler(sampler).addChannel(c)
}
function remove(anim){
 const cs=anim.listChannels(),ss=anim.listSamplers();anim.dispose()
 for(const c of cs)c.dispose();for(const s of ss)s.dispose()
}
async function edit(doc,op,o){
 const root=doc.getRoot(), all=root.listAnimations()
 function pick(index){const a=all[index];check(a&&a.listChannels().length,'请选择片段');return a}
 const a=pick(o.clip),d=duration(a), name=a.getName()||'片段'
 if(op==='freeze'){
  for(const c of a.listChannels()){
   const n=c.getTargetNode(),p=c.getTargetPath(),v=evaluate(c,d*o.at/100)
   if(p==='translation')n.setTranslation(v);else if(p==='rotation')n.setRotation(v);else n.setScale(v)
  }
 }else if(op==='sequence'){
  const b=pick(o.second),e=duration(b),fade=o.fade, total=d+fade+e
  check(total>0&&total<=90,'两个片段的总长需大于 0 且不超过 90 秒')
  const group=new Map()
  for(const [side,an] of [[0,a],[1,b]])for(const c of an.listChannels()){
    let n=c.getTargetNode(),path=c.getTargetPath()
    if(!group.has(n))group.set(n,{})
    ;(group.get(n)[path]??=[])[side]=c
  }
  const anim=doc.createAnimation((name+' + '+b.getName()).slice(0,120)),N=Math.ceil(30*total)
  check(group.size*N<650000,'合成轨道超限，请先缩短片段')
  const t=Array.from({length:N+1},(_,i)=>i*total/N),times=accessor(doc,'',t,'SCALAR')
  for(const [n,paths] of group)for(const [p,[ca,cb]] of Object.entries(paths)){
    const base=p==='translation'?n.getTranslation():p==='rotation'?n.getRotation():n.getScale()
    const x=time=>ca?evaluate(ca,time):base,y=time=>cb?evaluate(cb,time):base
    const out=t.flatMap(time=>time<=d?x(time):time>=d+fade?y(time-d-fade):blend(x(d),y(0),(time-d)/fade,p==='rotation'))
    channel(doc,anim,n,p,times,out)
  }
 }else{
  check(o.start<o.end,'开始位置要早于结束位置')
  const first=d*o.start/100,last=d*o.end/100,anim=doc.createAnimation(name)
  check(a.listChannels().length*Math.ceil(last-first)*60<=1700000||!a.listSamplers().some(s=>s.getInterpolation()==='CUBICSPLINE'),'样条轨道过长，请缩短片段')
  for(const c of a.listChannels()){
   const s=c.getSampler(),src=s.getInput().getArray()
   let keys=[first,...src.filter(t=>t>first+1e-6&&t<last-1e-6)]
   if(last>first)keys.push(last)
   if(s.getInterpolation()==='CUBICSPLINE'){
     const steps=Math.ceil((last-first)*60)
     for(let j=1;j<steps;j++)keys.push(first+j*(last-first)/steps)
     keys.sort((a,b)=>a-b);keys=keys.filter((v,j)=>!j||v-keys[j-1]>1e-6)
   }
   if(o.reverse)keys.reverse()
   const times=accessor(doc,'',keys.map(t=>(o.reverse?last-t:t-first)/o.speed),'SCALAR')
   check(!o.reverse||s.getInterpolation()!=='STEP','阶梯轨道无法精确倒放，请直接截取')
   channel(doc,anim,c.getTargetNode(),c.getTargetPath(),times,keys.flatMap(t=>evaluate(c,t)),s.getInterpolation()==='CUBICSPLINE'?'LINEAR':s.getInterpolation())
  }
 }
 for(const a of all)remove(a)
 await doc.transform(F.prune({keepLeaves:true,keepAttributes:true,keepSolidTextures:true}))
}
module.exports={duration,parts,edit,accessor,channel}
