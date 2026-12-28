'use strict'
// Portable mesh particles. Two crossed planes face front/side, not camera-dependent billboards.
const {stage,color}=require('./shapes.cjs'),{accessor}=require('./clip.cjs')
function spray(bytes,o){
 const {doc,scene,root,node,mesh,createTrack}=stage()
 const png=doc.createTexture('粒子').setImage(bytes).setMimeType('image/png')
 const col=color(o.color),mat=doc.createMaterial('粒子卡片').setMetallicFactor(0).setRoughnessFactor(.85)
 .setBaseColorTexture(png).setBaseColorFactor([...col,.95]).setAlphaMode('BLEND').setDoubleSided(true)
 if(o.mode!=='smoke')mat.setEmissiveTexture(png).setEmissiveFactor(col)
 const plane=mesh('交叉片',[-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0,0,-.5,.5,0,-.5,-.5,0,.5,-.5,0,.5,.5],
  [0,0,1,0,0,1,0,0,1,0,0,1,1,0,0,1,0,0,1,0,0,1,0,0],[0,1,2,0,2,3,4,5,6,4,6,7],mat,[0,1,1,1,1,0,0,0,0,1,1,1,1,0,0,0])
 const frames=Array.from({length:o.seconds*30+1},(_,i)=>i/30)
 const input=accessor(doc,'',frames,'SCALAR'), anim=doc.createAnimation(o.mode)
 let seed=o.seed
 const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 for(let k=0;k<o.count;k++){
   const n=node(o.mode+' '+(k+1),plane),record=createTrack(n,anim,input)
   const t=[],s=[],q=[],a=random()*Math.PI*2,r=random()**.5,amp=.5+.7*random(),delay=random(),
     loops=o.mode==='sparks'?Math.max(1,o.seconds):Math.max(1,Math.round(o.seconds/(o.mode==='smoke'?2.6:1.3))),life=o.seconds/loops
   for(const time of frames){
     const f=(time/o.seconds*loops+delay)%1,birth=Math.min(1,f*life*13,(1-f)*life*11)
     let radius,y,size,zRot
     if(o.mode==='sparks'){
       radius=r*f*life*2.4*o.speed;y=4.8*amp*f*life*o.speed-4.90*(life*f)**2
       size=.36*(1-.55*f);zRot=-Math.cos(a)*f
     }else if(o.mode==='smoke'){
       radius=r*(.22+f);y=f*2.9*amp*o.speed;size=(.8+f*1.8)*(1-f**4);zRot=.5*Math.sin(a)+f*.7
     }else{
       radius=r*(.46-.41*f);y=f*2.4*amp*o.speed;size=1.55*(1-f**1.6);zRot=.28*Math.sin(a+4*f)
     }
     size=Math.max(.00001,size*o.size*birth)
     t.push(radius*Math.cos(a)+o.wind*f*f,y,radius*Math.sin(a))
     s.push(size,size*(o.mode==='fire'?1.5:1),size)
     q.push(0,0,Math.sin(zRot/2),Math.cos(zRot/2))
   }
   record('translation',t);record('rotation',q);record('scale',s)
 }
 anim.setExtras({engine:'粒子贴片',mode:o.mode,count:o.count,seed:o.seed,frames:frames.length})
 return doc
}
module.exports={spray}
