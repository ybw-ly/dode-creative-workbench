export const groundTypes={
 meadow:['草地','#77965e','stone'],soil:['泥土','#946748','stone'],sand:['沙岸','#ceb47c','stone'],
 rock:['岩地','#808788','stone'],water:['水域','#287b96','pool'],span:['木桥','#b8844f','trim']
}
export function crossing(x,y,X,Y,width,dir,w,h){
 const vertical=x===X&&y===Y?dir:Math.abs(Y-y)>Math.abs(X-x)
 const half=Math.floor((width-1)/2)
 return vertical?[Math.max(0,Math.min(w-width,x-half)),Math.min(y,Y),Math.min(width,w),Math.abs(y-Y)+1,1]:
 [Math.min(x,X),Math.max(0,Math.min(h-width,y-half)),Math.abs(x-X)+1,Math.min(width,h),0]
}
export function bridge(box,g,top,rails,stone=false){
 const [x,y,w,h,dir]=box
 return {id:'bridge_'+crypto.randomUUID(),x:x*g,y:y*g,width:w*g,height:h*g,fill:stone?'#969a98':'#bf905c',stroke:'#4a3524',rise:top,label:'',deck:{v:1,type:'span',dir,rails,stone}}
}
export function overlaps(a,b){
 return a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height
}
export function river(w,h,g){
 const cells=new Map(),mid=Math.floor(h/2),a=Math.max(1,Math.floor(w*.28)),z=w-a
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const off=Math.abs(j-mid)<=1?0:Math.round(Math.sin((j-mid)*.67)*w*.075)
  const edge=Math.min(i-a-off,z+off-1-i)
  cells.set(j*w+i,edge>=0?['water',-.55,0]:[edge===-1?'sand':'meadow',0,0])
 }
 return [cells,[bridge([a,mid-1,z-a,2,0],g,0,true)]]
}
export function quayCopy(doc){
 const g=doc.grid.size,w=Math.ceil(doc.width/g),h=Math.ceil(doc.height/g),p=doc.pier3d
 const m=new Map()
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=(i+.5)*g,y=(j+.5)*g
  m.set(j*w+i,p.land.some(([a,b,u,v])=>x>=a&&x<a+u&&y>=b&&y<b+v)?['rock',0,0]:['water',p.water,0])
 }
 const spans=p.wood.map(([x,y,u,v])=>bridge([Math.round(x/g),Math.round(y/g),Math.round(u/g),Math.round(v/g),+(v>u)],g,0,false))
 return [m,spans]
}
// Terrain and bridges are separate meshes. A bridge never consumes the stream below.
export function landscape(pen,r,g,X,Z){
 const {b,c}=pen,k=r.deck.type,top=r.rise||0,bed=pen.landBed
 const x=X(r.x+r.width/2),z=Z(r.y+r.height/2),w=r.width/g,h=r.height/g
 const skin=hex=>'floor:'+hex+':'
 if(k==='span'){
  const axis=r.deck.dir,len=axis?h:w,wide=axis?w:h,stone=r.deck.stone
  const beam=(a,v,y,l,d,t,m)=>b(x+(axis?v:a),y,z+(axis?a:v),axis?d:l,t,axis?l:d,m)
  const n=Math.ceil(len*(stone?1:3)),unit=len/n
  beam(0,0,top-.108,len,wide-.04,.095,stone?'rail':'black')
  for(let i=0;i<n;i++)beam((i+.5)*unit-len/2,0,top-.035,unit-.012,wide-.014,.07,skin(stone?(i%2?'#858e8e':'#9ea19a'):(i%3?'#ac7443':'#c58f55')))
  const bays=Math.max(1,Math.ceil(len/2.6))
  for(const s of [-1,1]){
   const z0=s*(wide/2-.09)
   beam(0,z0,top-.18,len,.115,.17,stone?'stone':'trim')
   for(let j=0;j<=bays;j++){
    const u=(len-.18)*(j/bays-.5),t=r.deck.rails?top+.68:top-.045
    if(stone)beam(u,z0,(bed+t)/2,.155,.155,t-bed,'stone')
    else c(x+(axis?z0:u),(bed+t)/2,z+(axis?u:z0),.145,t-bed,'trim',10)
    if(r.deck.rails)beam(u,z0,t,.173,.173,.052,'rail')
   }
   if(r.deck.rails)for(const dy of [.29,.59])beam(0,z0,top+dy,len-.1,.068,.075,stone?'stone':'trim')
  }
  return
 }
 const water=k==='water',cap=water?.052:.09
 b(x,(bed+top-cap)/2,z,w,top-bed-cap,h,skin(water?'#23556b':k==='rock'?'#5e6566':'#70533f'))
 b(x,top-cap/2,z,w,cap,h,skin(groundTypes[k][1]))
 if(water&&pen.floorW*pen.floorH<=3000){
  for(let i=0;i<Math.floor(w*h*.56);i++){
   const a=Math.sin((i+1)*83+x*19+z*27)*4321,v=Math.sin(i*91+x*5-z*7)*6453
   const dx=(a-Math.floor(a)-.5)*(w-.55),dz=(v-Math.floor(v)-.5)*(h-.28)
   b(x+dx,top+.002,z+dz,.15+Math.abs(a%1)*.32,.004,.018,skin(i%3?'#5299aa':'#8ac1c6'),-.08)
  }
 }
}
