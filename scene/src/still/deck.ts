// A painted rectangle becomes an ordinary map room with a height. The
// same editable data feeds PlanStage, wall footings, placement and export.
import {groundTypes,landscape} from './landscape'
export const finishes={
 ...groundTypes,
 plate:['铆接甲板','#60757a','steel'],
 grate:['排水格栅','#394d55','rail'],
 guide:['引导灯带','#427d7c','light'],
 safety:['警戒边线','#a37449','oxide'],
 stone:['整面石台','#768983','stone'],
 wood:['木制铺板','#917656','trim'],
 custom:['自定义地板','#ac8661','stone'],
 erase:['擦去铺块','#4c3235','erase']
}
export const isDeck=r=>r?.deck?.v===1&&Object.prototype.hasOwnProperty.call(finishes,r.deck.type)&&r.deck.type!=='erase'
export const dims=d=>[Math.ceil(d.width/d.grid.size),Math.ceil(d.height/d.grid.size)]
export function unpack(d){
 const result=new Map(),g=d.grid.size,[W,H]=dims(d)
 for(const r of d.rooms)if(isDeck(r)&&r.deck.type!=='span'){
  const v=[r.deck.type,r.rise||0,r.deck.dir||0,...(r.deck.type==='custom'?[r.fill,r.deck.image||'',r.deck.size??1]:[])]
  for(let j=Math.max(0,Math.round(r.y/g));j<Math.min(H,Math.ceil((r.y+r.height)/g));j++)
   for(let i=Math.max(0,Math.round(r.x/g));i<Math.min(W,Math.ceil((r.x+r.width)/g));i++)
    result.set(i+W*j,v)
 }
 return result
}
export function stamp(d,prev,x0,y0,x1,y1,type,height=.08,dir=0,custom=[]){
 const cells=new Map(prev),[w,h]=dims(d),entry=[type,height,dir,...custom]
 for(let j=Math.max(0,Math.min(y0,y1));j<=Math.min(h-1,Math.max(y0,y1));j++){
  for(let i=Math.max(0,Math.min(x0,x1));i<=Math.min(w-1,Math.max(x0,x1));i++){
   if(type==='erase')cells.delete(i+w*j)
   else cells.set(i+w*j,entry)
  }
 }
 return cells
}
export function pattern(d,k){
 const [w,h]=dims(d);let m=new Map()
 const draw=(x,y,a,b,t,z=.08,r=0)=>{m=stamp(d,m,x,y,a,b,t,z,r)}
 if(k==='dock'){
  const main=Math.round(h*.6),a=Math.floor(w*.22),b=w-1-a
  draw(0,main,w-1,h-1,'plate')
  draw(a,1,b,main-1,'wood',.24)
  draw(a,main,b,main,'safety',.24)
  for(const x of [a,b])draw(x,1,x,main-1,'guide',.24,1)
  draw(a+1,1,b-1,1,'grate',.24)
 }else if(k==='hall'){
  const j=Math.floor(h/2),i=Math.floor(w/2)
  draw(1,1,w-2,h-2,'plate')
  for(const row of [j-2,j+2])draw(1,row,w-2,row,'guide')
  draw(0,j-1,w-1,j+1,'grate')
  draw(i-2,j-1,i+2,j+1,'plate')
  for(const col of [1,w-2])draw(col,j-1,col,j+1,'safety',.08,1)
 }else if(k==='step'){
  draw(0,0,w-1,h-1,'stone')
  const x=Math.floor(w/5),z=Math.floor(h*.56)
  draw(x,1,w-1-x,z,'plate',.66)
  draw(x,z,w-1-x,z,'safety',.66)
  for(let i=0;i<3;i++)draw(x+1,z+1+i,w-x-2,z+1+i,i===0?'grate':'stone',.5-i*.15)
 }
 return m
}
export function makeDeck(d,cells,stage,unlock=false,spans=d.rooms.filter(r=>r.deck?.type==='span')){
 const base=d.rooms.filter(q=>!isDeck(q)),rooms=[]
 const [w,h]=dims(d),g=d.grid.size
 let last=new Map()
 for(let j=0;j<h;j++){
  const map=new Map()
  for(let i=0;i<w;){
   const z=cells.get(i+w*j)
   if(!z){i++;continue}
   const x=i
   while(i<w&&String(cells.get(i+w*j))===String(z))i++
   const key=[x,i,z].join('|')
   let block=last.get(key)
   if(block)block.height=Math.min(d.height-block.y,block.height+g)
   else{
    const [type,rise,dir,color,image,size]=z
    block={id:'deck_'+x+'_'+j,x:x*g,y:j*g,width:Math.min(d.width-x*g,(i-x)*g),height:Math.min(d.height-j*g,g),fill:color||finishes[type][1],stroke:'#273940',label:'',rise,deck:{v:1,type,dir,...(type==='custom'?{image,size}:{})}}
    rooms.push(block)
   }
   map.set(key,block)
  }
  last=map
 }
 if(rooms.length>8000)throw Error('铺块过于零碎，请合并部分区域')
 const deckImages={}
 for(const r of rooms)if(r.deck.image&&d.deckImages?.[r.deck.image])deckImages[r.deck.image]=d.deckImages[r.deck.image]
 const target={...d,deckImages,rooms:[...rooms,...base,...spans],bench:{...d.bench,stage},layers:{...d.layers,terrain:{...d.layers.terrain,visible:true,...(unlock?{locked:false}:{})}}}
 if(d.pier3d)target.pier3d={...d.pier3d,active:stage==='quay'}
 return target
}
export function tiles(pen,r,g,X,Z,bottom,total){
 if(groundTypes[r.deck.type])return landscape(pen,r,g,X,Z)
 const {b,p,c}=pen;const dir=r.deck.dir?1:0,type=r.deck.type
 const x=X(r.x+r.width/2),z=Z(r.y+r.height/2),w=r.width/g,d=r.height/g
 const h=Math.max(.0,Math.min(4,r.rise||0))
 const bed=bottom-.086,thick=Math.max(.064,h-bed-.031)
 b(x,bed+thick/2,z,Math.max(.002,w-.004),thick,Math.max(.002,d-.004),'black')
 if(type==='custom'){
  const tag='floor:'+r.fill+':'+(r.deck.image||'')
  const geo=b(x,h-.021,z,w,.046,d,tag)
  const {position,uv}=geo.attributes
  const W=r.deck.size||pen.floorW,H=r.deck.size||pen.floorH
  for(let i=0;i<position.count;i++){
   const u=(position.getX(i)+pen.floorW/2)/W,v=(position.getZ(i)+pen.floorH/2)/H
   uv.setXY(i,dir?v:u,dir?u:1-v)
  }
  return
 }
 // Large, uniform rooms reuse a simplified surface without hidden microgeometry.
 const large=total>2000,one=large||type==='stone'
 const nx=one?1:Math.ceil(w),nz=one?1:Math.ceil(d)
 for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){
  const a=one?w:Math.min(1,w-ix),f=one?d:Math.min(1,d-iz)
  const u=one?x:x-w*.5+ix+a*.5,v=one?z:z-d*.5+iz+f*.5
  if(a<.003||f<.003)continue
  const role=type==='stone'?'stone':type==='wood'?'trim':type==='grate'?'black':type==='guide'||type==='plate'?'rail':'oxide'
  const panel=(dx,dz,A,D,top,height,material,angle=0)=>{
   b(u+(dir?-dz:dx)*a,h+top-height/2,v+(dir?dx:dz)*f,(dir?f:a)*A,height,(dir?a:f)*D,material,(dir?-Math.PI*.5:0)+angle)
  }
  if(one){
   b(u,h-.024,v,Math.max(.002,a-.01),.048,Math.max(.002,f-.01),role)
   if(type==='guide')panel(0,0,.975,.072,.003,.009,'light')
   continue
  }
  const details=total<515&&Math.min(a,f)>.26
  const A=a*.967,D=f*.967
  if(details)p(u,h-.027,v,A,.047,D,role,.038)
  else b(u,h-.027,v,A,.047,D,role)
  if(type==='plate'){
   panel(0,0,.814,.799,.001,.013,'stone')
   if(details)for(const dx of [-.437,.437])for(const dz of [-.419,.419])c(u+dx*a,h-.001,v+dz*f,.041,.011,'trim',7)
  }else if(type==='grate'){
   for(let t=-3;t<=3;t++)panel(t*.125,0,.058,.856,.001,.018,'rail')
   for(let z of [-.431,.431])panel(0,z,.943,.056,.002,.019,'rail')
  }else if(type==='guide'){
   panel(0,0,1,.27,.0,.01,'black')
   panel(0,0,.902,.098,.002,.012,'light')
   for(let z of [-.336,.336])panel(0,z,.952,.032,.001,.012,'trim')
  }else if(type==='safety'){
   panel(0,0,.972,.62,.0,.012,'black')
   for(let k=-2;k<=2;k++)panel(k*.181,0,.095,.525,.002,.01,'oxide',-.42)
  }else if(type==='wood'){
   for(let k=-1;k<=1;k++)panel(0,k*.294,.94,.268,.001,.014,k===0?'trim':'oxide')
  }
 }
}
