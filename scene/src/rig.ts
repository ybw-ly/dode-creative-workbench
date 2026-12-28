import {blankFlat,zone,block,ovalPts,rectPts,rnd} from './block'
import {attach,pivot,local,solve} from './joints'
// Front elevation of a salvage automaton. Poses are stored as a tree of pinned plates.
const rad=Math.PI/180,unit=pts=>pts.map(q=>+(q/100).toFixed(5))
const ellipse=(x,y,rx,ry=rx,n=34)=>Array.from({length:n},(_,i)=>[x+rx*Math.cos(i*Math.PI*2/n),y+ry*Math.sin(i*Math.PI*2/n)]).flat()
const box=(x,y,w,h)=>[x,y,x+w,y,x+w,y+h,x,y+h]
const facet=(s,name,pts,role,mat,v=0)=>s.facets.push({tag:name,pts:unit(pts),role,mat,value:v})
const line=(s,...pts)=>s.lines.push(unit(pts))
function plate(id,name,x,y,w,h,pts,mat='steel',tone=0,rot=0){
 return {...block(name,x,y,w,h,[unit(pts)],tone,mat,id),rot,lines:[],line:1,facets:[],face:'front'}
}
function coin(id,name,x,y,r,hot=false){
 let s=plate(id,name,x,y,r*2,r*2,ellipse(50,50,50,50,20),'brass',18)
 for(let [size,mat,role,v]of [[42,'steel','inset',-25],[32,'brass','trim',28],[21,hot?'lamp':'steel',hot?'lit':'front',8]])
  facet(s,'轴套',ellipse(50,50,size,size,16),role,mat,v)
 for(let k=0;k<4;k++){
  const a=45+90*k
  let dx=Math.cos(a*rad),dy=Math.sin(a*rad)
  line(s,50+dx*34,50+dy*34,50+dx*48,50+dy*48)
 }
 return s
}
function bone(id,name,from,to,w,type='foot'){
 let [x,y]=from,[a,b]=to,dist=Math.hypot(b-y,a-x),rot=Math.atan2(-(a-x),b-y)/rad
 const taper=type==='tip',plain=type==='shaft',cut=plain?13:4
 const outline=taper?[22,0,74,0,94,15,83,49,60,90,44,100,28,59,6,16]:[22,2,78,2,100-cut,11,99,28,79,67,76,95,63,99,37,99,24,95,21,67,1,28,cut,11]
 const s=plate(id,name,(x+a)/2,(y+b)/2,w,dist*1.12,outline,plain?'brass':'steel',plain?4:-14,rnd(rot))
 if(taper){
  facet(s,'中脊',[20,8,72,8,63,33,44,92,28,50],'front','brass',11)
  facet(s,'刃背',[71,8,94,15,83,49,60,90,44,100,54,42],'right','steel',-11)
  facet(s,'切面',[19,8,33,9,41,59,45,97,28,59,6,16],'left','steel',12)
  facet(s,'嵌线',[44,16,52,16,46,68,42,61],'lit','lamp',40)
  line(s,23,25,45,31,83,26);line(s,28,47,45,52,78,44)
 }else{
  facet(s,'背阴',[64,2,84,5,99,29,78,77,75,94,56,97,68,27],'right','steel',-24)
  facet(s,'甲缘',[16,8,32,4,27,28,41,91,24,94,21,67,1,28],'left','brass',19)
  facet(s,'螺杆',[29,34,68,34,61,95,39,95],'front',plain?'steel':'brass',15)
  facet(s,'凹槽',box(45,39,10,41),'inset','ink',-21)
  facet(s,'节甲',[cut,9,48,2,92,10,91,28,72,43,49,53,23,42,8,27],'front',plain?'brass':'steel',13)
  facet(s,'脊面',[48,4,88,11,82,29,51,49],'right',plain?'brass':'steel',-11)
  facet(s,'识别条',[10,24,49,36,87,24,85,29,49,41,15,30],'trim','brass',37)
  for(let i of [13,18,61,67,74,83,88])line(s,i>60?30:19,i,49,i+(i>60?1:9),i>60?70:83,i)
 }
 return s
}
function hang(a,parent,xy){
 return attach(a,parent,local(a,xy),local(parent,xy))
}
export function sentinel(){
 const o=blankFlat(1200,1290),l=zone('拾铃使 · 关节构件',142,'steel','automaton')
 o.angle=-53;o.ink=.65;o.weight=1.8;o.style='tide';o.layers=[l]
 const core=plate('heart','主机匣',600,583,418,527,[11,10,28,3,50,0,72,3,89,10,100,21,95,34,75,55,79,67,66,90,50,100,34,90,21,67,25,55,5,34,0,21])
 const rear=[],front=[]
 const harness=hang(plate('shell','背部环轨',600,415,573,603,ellipse(50,50,50,50,76),'steel',-14),core,[600,448])
 // Rear crescent and rail are a ring, leaving the field clear between the spines.
 harness.pts.push(unit(ellipse(50,50,-43,43,76)))
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16,c=Math.cos(a),s=Math.sin(a)
  const at=(r,h=0)=>[50+c*r-s*h,50+s*r+c*h]
  facet(harness,'背环分节',[...at(44,-1.6),...at(49,-2),...at(49,2),...at(44,1.6)],i%4?'trim':'lit',i%4?'brass':'lamp',22)
 }
 rear.push(harness)
 for(let side of [-1,1]){
  const k=side===1?'r':'l',tag=side===1?'右':'左',P=(x,y)=>[600+side*x,y]
  for(let [j,measure]of [[0,[[104,682],[285,785],[428,1004],[520,1113]]],[1,[[102,717],[195,881],[219,1097],[283,1204]]]]){
   const [a,b,c,d]=measure.map(q=>P(...q)),id=k+'leg'+j
   const hip=hang(bone(id,tag+(j?'内':'外')+'承重臂',a,b,94),core,a)
   const shin=hang(bone(id+'t',tag+'胫甲',b,c,81,'shaft'),hip,b)
   const foot=hang(bone(id+'p',tag+'锚爪',c,d,53,'tip'),shin,c)
   rear.push(foot,shin,hip,hang(coin(id+'k',tag+'膝轴',...b,43),hip,b),hang(coin(id+'a',tag+'踝轴',...c,30),shin,c))
  }
  for(let j=0;j<3;j++){
   let src=P(78+j*47,480-24*j),tip=P(144+j*94,65+j*110)
   let fin=hang(bone(k+'fin'+j,tag+'背棘 '+(j+1),src,tip,[72,85,60][j],'tip'),core,src)
   rear.push(fin)
  }
  const shoulder=P(169,430),elbow=P(379,516),wrist=P(459,716)
  const a=hang(bone(k+'arm',tag+'上臂',shoulder,elbow,126),core,shoulder)
  const b=hang(bone(k+'fore',tag+'前臂',elbow,wrist,117,'shaft'),a,elbow)
  const shell=hang(plate(k+'scapula',tag+'肩甲',...shoulder,211,155,[0,64,16,18,39,3,61,0,84,16,100,54,93,82,51,100,12,78],'steel',10,23*side),a,shoulder)
  facet(shell,'肩盖',[2,63,29,12,54,4,77,14,95,47,53,32,24,43],'top','steel',18)
  facet(shell,'镶边',[3,60,50,83,97,58,95,68,52,91,7,70],'trim','brass',32)
  for(let i=0;i<5;i++)line(shell,15+i*14,31-i,17+i*14,54,22+i*14,65)
  const outer=hang(bone(k+'claw-out',tag+'弯钳',wrist,P(525,910),114,'tip'),b,wrist)
  const inner=hang(bone(k+'claw-in',tag+'内钳',wrist,P(388,866),77,'tip'),b,wrist)
  front.push(outer,inner,b,a,shell,hang(coin(k+'ball',tag+'肩轴',...shoulder,54,true),a,shoulder),hang(coin(k+'knee',tag+'肘轴',...elbow,44),a,elbow),hang(coin(k+'hand',tag+'腕轴',...wrist,44,true),b,wrist))
 }
 // Repeating, hinged abdominal guards.
 for(let i=0;i<5;i++){
  const y=688+48*i,x=600,w=325-33*i,h=118-i*5
  const shell=hang(plate('v'+i,'腹甲 '+(i+1),x,y,w,h,[0,5,50,14,100,5,91,63,50,100,9,63],'steel',0),core,[600,y-40])
  facet(shell,'腹板',[0,5,50,14,50,100,9,63],'left','steel',15)
  facet(shell,'腹板',[50,14,100,5,91,63,50,100],'right','steel',-18)
  facet(shell,'镶边',[8,43,50,77,92,43,91,56,50,92,9,56],'trim','brass',41)
  facet(shell,'轴灯',[43,60,50,30,57,60,50,75],'lit','lamp',42)
  for(let d=0;d<2;d++)line(shell,10,17+d*11,50,46+d*10,90,17+d*11)
  rear.unshift(shell)
 }
 const bob=hang(plate('bob','撞铃锤',600,1033,91,240,[40,0,60,0,58,43,96,62,82,90,50,100,18,90,4,62,42,43],'brass',8),core,[600,908])
 facet(bob,'内芯',[50,45,80,64,65,85,50,92,27,81,20,64],'inset','steel',-6)
 facet(bob,'光标',[50,54,62,71,50,80,38,71],'lit','lamp',46)
 rear.unshift(bob)
 for(let dir of [-1,1]){
  const xy=p=>p.map((v,i)=>i%2?v:dir===1?v:100-v)
  facet(core,'侧壳',xy([50,2,84,11,98,21,76,55,79,67,62,89,50,100]),dir===1?'right':'left','steel',dir===1?-15:11)
  facet(core,'护边',xy([87,12,98,21,95,34,71,62,67,59,91,32]),'trim','brass',18)
  for(let i=0;i<4;i++)line(core,...xy([57,62+i*5,73-i*2,57+i*5]))
 }
 facet(core,'心口',[50,91,26,66,42,58,58,58,74,66],'trim','brass',18)
 facet(core,'心灯',[50,85,36,66,50,64,64,66],'lit','lamp',25)
 const dial=hang(plate('dial','报时主盘',600,487,378,378,ellipse(50,50,50,50,68),'brass',34),core,[600,487])
 for(let [size,mat,role,v] of [[47,'steel','front',9],[40,'brass','trim',30],[37,'steel','inset',-31],[28,'brass','trim',20],[25,'ink','inset',-24],[17,'lamp','lit',85]]){
  facet(dial,'环形装甲',ellipse(50,50,size,size,60),role,mat,v)
 }
 for(let i=0;i<36;i++){
  let a=i*Math.PI/18,c=Math.cos(a),s=Math.sin(a)
  const point=(r,h=0)=>[50+c*r-s*h,50+s*r+c*h]
  let b=i%3===0
  facet(dial,'标尺',[...point(41,-.6),...point(b?46:44,-.6),...point(b?46:44,.6),...point(41,.6)],b?'lit':'trim',b?'lamp':'brass',29)
 }
 for(let i=0;i<8;i++){
  let a=i*Math.PI/4,c=Math.cos(a),s=Math.sin(a)
  const point=(r,h=0)=>[50+c*r-s*h,50+s*r+c*h]
  facet(dial,'光阑',[...point(34,-4),...point(34,7),...point(24,10),...point(17,3),...point(17,-1)],i>3?'top':'front','steel',10)
  line(dial,...point(26,-2),...point(30,4),...point(30,7))
 }
 facet(dial,'竖瞳',[50,34,53,50,50,66,47,50],'inset','ink',-92)
 const mask=hang(plate('crown','上盖 · 七道音孔',600,273,335,219,[1,12,27,29,45,14,50,0,55,14,73,29,99,12,83,72,50,100,17,72],'brass',6),core,[600,339])
 facet(mask,'盔甲',[6,21,27,35,50,17,73,35,94,21,80,68,50,94,20,68],'front','steel',4)
 for(let i=-3;i<=3;i++){
  const x=50+i*9,y=36+Math.abs(i)*2
  facet(mask,'共鸣缝',[x-2.6,y,x,y-8,x+2.6,y,x+1,80-5*Math.abs(i),x-1,80-5*Math.abs(i)],'inset','ink',-46)
  line(mask,x,y+1,x,66-4*Math.abs(i))
 }
 l.shapes=solve([...rear,core,...front,dial,mask])
 return o
}
