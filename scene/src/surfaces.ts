/** Derived geometry layers for existing Battlemap Studio walls, doors, rooms and the authored pier. */
import * as T from 'three'
import {pencil,RAD} from './kit'
import {heightAt} from './quay'
import {isDeck,tiles as layTiles} from './still/deck'
import {gridLines,cellsInRect,hexCorners} from './base/lib/grid'
export function terrain(d){
 const pen=pencil(),{b,c,p,beam,cord}=pen
 const g=d.grid.size,W=d.width/g,D=d.height/g,stage=d.bench.stage
 const pier=d.pier3d?.active?d.pier3d:null,y0=pier?pier.water:0
 const sides=[-1,1]
 const X=x=>x/g-W/2,Z=z=>z/g-D/2
 if(stage!=='void'&&d.layers.terrain.visible){
  if(stage==='port'){
   p(0,-.671,0,W-.63,.343,D-.64,'black',.83)
   p(0,-.499,0,W-.302,.096,D-.31,'oxide',.76)
   p(0,-.269,0,W-.043,.365,D-.045,'rail',.71)
   p(0,-.092,0,W-.2,.09,D-.2,'black',.648)
   // All visible joints and grooves here are cuts in the blockout.
   for(let i=0;i<8;i++)for(let j=0;j<6;j++){
    const x=i*2-7,z=(j-2.5)*1.76
    const q=(i===0||i===7)&&(j===0||j===5)
    p(x,-.062,z,1.938-(q?.14:0),.12,1.693-(q?.14:0),'stone',q?.498:.091)
    if(!q){
     for(let dx of sides)for(let dz of sides)c(x+.807*dx,-.002,z+dz*.705,.062,.011,'rail',6)
     if((i===1||i===6)&&j%2){
      b(x,.001,z,1.45,.015,.602,'black')
      for(let k=0;k<12;k++)b(x+(k-5.5)*.115,.009,z,.063,.018,.538,'rail')
     }
    }
   }
   for(let l of sides){
    for(let i=0;i<9;i++){
     const x=(i-4)*1.62
     p(x,-.342,l*(D/2-.052),1.57,.435,.24,'rail',.092)
     b(x,-.329,l*(D/2+.086),1.254,.233,.08,'black')
     for(const s of sides)b(x+s*.513,-.336,l*(D/2+.119),.105,.29,.06,'oxide')
     if(i%2===0)b(x,-.332,l*(D/2+.13),.651,.052,.038,'light')
     else for(let j=-2;j<=2;j++)b(x+j*.145,-.341,l*(D/2+.141),.085,.185,.02,'rail',0,0,.51)
    }
    for(let i=0;i<6;i++){
     const z=(i-2.5)*1.55
     p(l*(W/2-.08),-.35,z,.3,.45,1.515,'rail',.08)
     b(l*(W/2+.091),-.35,z,.08,.212,1.2,'black')
     for(let j=-3;j<=3;j++)b(l*(W/2+.114),-.35,z+j*.132,.075,.193,.075,'base')
    }
    for(let j=-7;j<=7;j++){
     b(l*3.265,.003,j*.683,.071,.008,.513,'trim')
     if(j%3===0)b(l*3.536,.007,j*.683,.176,.012,.069,'light')
    }
    for(let i=-5;i<=5;i++)b(i*.55,.003,l*5.03,.245,.011,.131,'oxide',-.592)
    for(let j=-2;j<=2;j++)b(l*7.924,-.053,j*1.58,.127,.055,1.507,'oxide')
    for(let i=-4;i<=4;i++)b(i*1.49,-.024,l*5.36,1.369,.081,.133,'base')
   }
   for(const r of [2.72,2.79]){
    for(let j=0;j<8;j++){
     const pts=[]
     for(let i=0;i<=9;i++){
      const a=(j+(.11+i*.091))*Math.PI/4;pts.push([Math.cos(a)*r,-.007,.68+Math.sin(a)*r])
     }
     cord(pts,.014,'trim')
    }
   }
  }else{
   p(0,y0-.222,0,W-.018,.431,D-.018,pier?'pool':'stone',pier?.085:.126)
   p(0,y0-.483,0,W-.07,.098,D-.07,'rail',.125)
  }
  if(pier){
   for(const [x,z,w,h]of pier.land){
    b(X(x+w/2),y0/2-.061,Z(z+h/2),w/g,-y0-.125,h/g,'rail')
    for(let j=0;j<w/100;j++)for(let i=0;i<h/100;i++)
      b(X(x+j*100+50),-.065,Z(z+i*100+50),99/g,.13,98/g,i%5===1&&j%2?'rail':'stone')
    for(let j=0;j<h/100;j++)b(X(x?x:w),-.42,Z(j*100+50),22/g,.77,97/g,j%3?'rail':'stone')
   }
   for(const [i,[x,z,w,h]]of pier.wood.entries()){
    b(X(x+w/2),-.265,Z(z+h/2),w/g,.28,h/g,'black')
    for(let j=0,n=Math.ceil((i%2?h:w)/31);j<n;j++){
     const u=i%2?w:w/n,v=i%2?h/n:h
     b(X(x+u*(i%2?.5:j+.5)),-.07+i*.0018,Z(z+v*(i%2?j+.5:.5)),(u-1.78)/g,.14,(v-1.78)/g,'base')
    }
    if(i===0)for(let l of sides)for(let j=0;j<15;j++)b(X(x+j*100),-.241,Z(z+(l>0?h:0)),.13,.35,.136,'oxide')
   }
   for(const [x,z]of pier.posts){
    c(X(x),-.24,Z(z),.35,1.28,'rail',13)
    c(X(x),.273,Z(z),.39,.074,'trim',13)
    c(X(x),.402,Z(z),.34,.021,'base',13)
   }
   for(const [x,z,k,yaw]of pier.crates){
    const size=1.08*k,y=.76*k
    b(X(x),y*.5,Z(z),size,y,size,'oxide',-yaw*RAD)
    for(const q of [.13,.83])b(X(x),y*q,Z(z),size+.03,.065,size+.03,'rail',-yaw*RAD)
    for(const dir of sides)b(X(x),y+.019,Z(z),size*1.31,.042,.078,'trim',(-yaw+dir*45)*RAD)
   }
  }
 }
 Object.assign(pen,{floorW:W,floorH:D,landBed:d.rooms.reduce((m,r)=>isDeck(r)?Math.min(m,(r.rise||0)-.34):m,-.65)})
 const deckArea=d.rooms.reduce((n,r)=>n+(isDeck(r)?Math.ceil(r.width/g)*Math.ceil(r.height/g):0),0)
 if(d.layers.terrain.visible)for(const r of d.rooms){
  if(isDeck(r)){layTiles(pen,r,g,X,Z,y0,deckArea);continue}
  const x=X(r.x+r.width*.5),z=Z(r.y+r.height*.5),rise=r.rise??0
  const h=Math.max(.033,rise-y0)
  b(x,rise-h/2+.003,z,r.width/g,h,r.height/g,'stone')
  if(!rise)for(const s of sides){
   b(x+s*r.width/g*.5,.012,z,.042,.029,r.height/g,'rail')
   b(x,.012,z+s*r.height/g*.5,r.width/g,.029,.042,'rail')
  }
 }
 if(d.layers.walls.visible)for(const line of d.walls){
  for(let i=2;i<line.points.length;i+=2){
   const [x1,z1,x2,z2]=line.points.slice(i-2,i+2),dx=x2-x1,dz=z2-z1,m=Math.hypot(dx,dz)/g
   if(m<.012)continue
   const a=-Math.atan2(dz,dx),floor=heightAt(d,(x1+x2)/2,(z1+z2)/2)
   function block(q,y,l,h,w,r){b(X(x1+dx*q),floor+y,Z(z1+dz*q),l,h,w,r,a)}
   if(line.kind!=='door'){
    const h=line.rise||1.5
    block(.5,h*.5,m+.047,h,.14,'base');block(.5,h-.049,m+.065,.096,.175,'rail')
   }else{
    for(const q of [0,1])block(q,1.03,.136,2.06,.181,'rail')
    block(.5,2.084,m+.144,.122,.186,'trim')
    if(line.closed)block(.5,.998,m,1.992,.094,'oxide')
   }
  }
 }
 if(d.layers.tokens.visible)for(const marker of d.tokens){
  const x=X(marker.x),z=Z(marker.y),r=marker.radius/g,h=heightAt(d,marker.x,marker.y)
  c(x,h+.068,z,r*2,.136,'trim',24)
  c(x,h+.139,z,r*1.89,.047,'oxide',24)
  c(x,h+.448,z,r*1.2,.603,'base',18,.53)
  c(x,h+.795,z,r*.772,.15,'rail',16)
 }
 return pen.end()
}
export function gridGeo(d,{over=false,metal=false}={}){
 const g=d.grid.size,arr=[],style={...d.grid,visible:true}
 function line(x1,z1,x2,z2,y=.046){
  arr.push((x1-d.width/2)/g,y,(z1-d.height/2)/g,(x2-d.width/2)/g,y,(z2-d.height/2)/g)
 }
 if(style.type==='square'){
  for(let [x1,z1,x2,z2]of gridLines(d.width,d.height,style))line(x1,z1,x2,z2)
 }else{
  for(let cell of cellsInRect({x:0,y:0},{x:d.width,y:d.height},style)){
   const coords=hexCorners(cell.centerX,cell.centerY,style).flatMap(v=>[v.x,v.y])
   for(let k=0;k<coords.length;k+=2)line(coords[k],coords[k+1],coords[(k+2)%12],coords[(k+3)%12])
  }
 }
 const buf=new T.BufferGeometry()
 buf.setAttribute('position',new T.Float32BufferAttribute(arr,3))
 const gr=new T.LineSegments(buf,new T.LineBasicMaterial({color:metal?0xe1ebe6:0x233543,transparent:true,opacity:over?.49:.33,depthTest:!over,depthWrite:false}))
 gr.renderOrder=over?200:1;gr.name='辅助线'
 return gr
}
