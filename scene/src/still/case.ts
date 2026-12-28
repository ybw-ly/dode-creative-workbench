import * as T from 'three'
// +Z is the opening before orienting a top-opening part.
export function shellParts(kind){
 const up=kind==='chest'||kind==='tray'
 const a=.145,b=up?.089:.106,depth=kind==='tray'?.065:up?.205:.175
 const r=.015,t=.012,l=[]
 function path(g,x,y,f){
  g.moveTo(-x+f,-y);g.lineTo(x-f,-y);g.quadraticCurveTo(x,-y,x,-y+f)
  g.lineTo(x,y-f);g.quadraticCurveTo(x,y,x-f,y);g.lineTo(-x+f,y);g.quadraticCurveTo(-x,y,-x,y-f)
  g.lineTo(-x,-y+f);g.quadraticCurveTo(-x,-y,-x+f,-y)
  g.closePath();return g
 }
 function part(geo,slot,label,x=0,y=0,z=0){
  geo.translate(x,y,z)
  if(up)geo.rotateX(-Math.PI/2)
  l.push({geo,slot,label,sec:'',sub:''})
 }
 function rim(x,y,f,h,z,wall,slot,label){
  const shape=path(new T.Shape(),x,y,f)
  if(wall)shape.holes.push(path(new T.Path(),x-wall,y-wall,Math.max(.003,f-wall*.43)))
  const geo=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelThickness:.0008,bevelSize:.0008,bevelSegments:2,curveSegments:5})
  part(geo,slot,label,0,0,z)
 }
 rim(a,b,r,depth-.012,.009-depth/2,t,'bone','外壳')
 rim(a-.0005,b-.0005,r,.008,-depth/2,0,'bone','封底')
 rim(a-t+.0005,b-t+.0005,.01,.003,.008-depth/2,0,'slate','内衬')
 rim(a-.002,b-.002,.013,.002,depth/2-.002,.006,'rubber','密封边')
 for(const x of [-1,1])for(const y of [-1,1]){
  const bolt=new T.CylinderGeometry(.0024,.0024,.0012,8).rotateX(Math.PI/2)
  part(bolt,'steel','沉头钉',x*(a-.0067),y*(b-.0067),depth/2+.0004)
 }
 for(const sign of [-1,1]){
  if(up)part(new T.BoxGeometry(.008,b*1.45,.003),'iron','内底防磨条',sign*.079,0,.013-depth/2)
  else part(new T.BoxGeometry(.006,.013,depth*.8),'iron','滑道',sign*(a-t-.0028),-.041,.003)
 }
 return l
}
