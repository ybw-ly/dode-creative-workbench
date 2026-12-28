// All silhouettes are editable in normalized local coordinates. No embedded reference pixels.
export const palettes={tide:'潮汐 · 暮金',night:'冷月 · 靛蓝',oxide:'熔炉 · 铁锈',jade:'铜绿 · 雾港',paper:'纸本 · 暖灰'}
export const mats={stone:'砌石',wall:'窗墙',rock:'礁石',steel:'冷钢',brass:'黄铜',wood:'木板',rust:'旧漆',glass:'玻璃',roof:'瓦面',ink:'墨影',sky:'天空',sea:'水面',mountain:'远山',cloud:'流云',lamp:'灯火',sun:'日轮',plain:'平涂'}
export const rectPts=[[0,0,1,0,1,1,0,1]]
export const ovalPts=[Array.from({length:48},(_,i)=>[.5+Math.cos(Math.PI*i/24)*.5,.5+Math.sin(Math.PI*i/24)*.5]).flat()]
export const uid=()=>Math.random().toString(36).slice(2)+Date.now().toString(36)
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(v,a))
export const rnd=x=>Math.round(x*100)/100
export const bounds=p=>{
 const x=p.filter((_,i)=>!(i%2)),y=p.filter((_,i)=>i%2)
 let l=Math.min(...x),t=Math.min(...y),w=Math.max(.2,Math.max(...x)-l),h=Math.max(.2,Math.max(...y)-t)
 return {cx:rnd(l+w/2),cy:rnd(t+h/2),w:rnd(w),h:rnd(h),pts:[p.map((a,i)=>+((i%2?(a-t)/h:(a-l)/w).toFixed(5)))]}
}
export const zone=(name='新分区',gray=112,mat='stone',id=uid())=>({id,name,gray,mat,style:'',hidden:false,lock:false,opacity:1,detail:1,seed:31,shapes:[]})
export const block=(name,cx,cy,w,h,pts=rectPts,v=0,mat='inherit',id=uid())=>({id,name,cx:rnd(cx),cy:rnd(cy),w:Math.max(.2,rnd(w)),h:Math.max(.2,rnd(h)),rot:0,v,mat,cut:false,pts})
export function fromSource(item,x,y,w,level=2,id=uid()){
 let {key,source,name,issue,id:asset,page,origin,rights,method}=item
 return {...block(name,x,y,w,w*item.height/item.width,item.rings[level],0,'inherit',id),source:{key,source,name,issue,asset,page,origin,rights,method},variants:item.rings,lines:item.lines||[],level}
}
export function blankFlat(w=1600,h=900){
 return {version:1,w,h,style:'tide',angle:38,lines:.5,showLines:true,edges:true,printLines:true,weight:1.3,ink:.54,layers:[zone('01 · 底形',155,'stone','start')]}
}
export function harbor(parts){
 const o=blankFlat(),ls=[];o.layers=ls
 let seed=36,serial=0,l
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function add(id,name,v,m,opacity=1){
  l=zone(name,v,m,id);l.opacity=opacity;l.seed=177+ls.length
  ls.push(l);return l
 }
 function put(obj){
   obj.id=l.id+'_'+(++serial);l.shapes.push(obj)
   return obj
 }
 const rect=(name,x,y,w,h,v=0,mat='inherit')=>put(block(name,x+w/2,y+h/2,w,h,rectPts,v,mat,'r'))
 const oval=(name,cx,cy,w,h,v=0,mat='inherit')=>put(block(name,cx,cy,w,h,ovalPts,v,mat,'o'))
 function poly(name,p,v=0,mat='inherit'){
  return put({...block(name,0,0,1,1,rectPts,v,mat,'p'),...bounds(p)})
 }
 function rod(name,x1,y1,x2,y2,weight=3,v=0,m='inherit'){
  const a=Math.atan2(y2-y1,x2-x1),dx=Math.sin(a)*weight*.5,dy=-Math.cos(a)*weight*.5
  return poly(name,[x1+dx,y1+dy,x2+dx,y2+dy,x2-dx,y2-dy,x1-dx,y1-dy],v,m)
 }
 function use(id,x,y,w,h,v=0,m='inherit',detail=2){
  const input=parts.find(it=>it.id===id)
  if(!input)return oval(id,x+w/2,y+h/2,w,h,v,m)
  let obj=fromSource(input,x+w/2,y+h/2,w,detail,'a')
  return put({...obj,h,v,mat:m})
 }
 function flag(x,y,w){
  rod('旗杆',x,y-3,x,y+w*1.12,Math.max(2,w*.041),-28,'steel')
  poly('引潮旗',[x,y,x+w*.37,y+w*.045,x+w*.72,y+w*.18,x+w,y+w*.135,x+w*.8,y+w*.28,x+w*.43,y+w*.24,x,y+w*.27],71,'rust')
 }
 function line(x1,y1,x2,y2,dip,weight=2,n=15,mat='ink'){
  let p=[]
  for(let i=0;i<=n;i++){
   const t=i/n;p.push(rnd(x1+(x2-x1)*t),rnd(y1+(y2-y1)*t+4*dip*t*(1-t)))
  }
  let q=[]
  for(let i=p.length-2;i>=0;i-=2)q.push(p[i],p[i+1]+weight)
  return poly('垂索',[...p,...q],-25,mat)
 }
 function ridge(left,right,h,delta,v=0){
  let pts=[left,645,left,h]
  for(let x=left+18;x<right;x+=18+rand()*62){
   const y=h+delta*(rand()-.5)
   pts.push(x,y,x+13,y+8+rand()*14)
  }
  return poly('断崖剪影',[...pts,right,h,right,647],v)
 }
 function houses(x,width,base,height,n,windows=true){
  for(let i=0;i<n;i++){
   const w=width/n*(1.01+rand()*.54),h=height*(.28+rand()*.71),y=base-h,c=x+width*i/n
   let v=Math.round((rand()-.5)*33),r=rand()
   rect('屋身',c,y,w,h,v,windows?'wall':'inherit')
   if(r>.35)poly('斜顶',[c-3,y+3,c+w*.3,y-w*.38,c+w*.77,y-w*.31,c+w+5,y+3],v-14,r>.73&&windows?'roof':'inherit')
   else rect('平檐',c-3,y-4,w+6,9,v+9,'inherit')
   if(rand()>.61)rect('烟囱',c+w*.18,y-w*.55,Math.max(3,w*.14),w*.46,v-21)
  }
 }
 function dial(cx,cy,r){
  oval('报时钟 · 铜环',cx,cy,r*2,r*2,56,'brass')
  oval('报时钟 · 深槽',cx,cy,r*1.68,r*1.68,-68,'steel')
  oval('报时钟 · 磨砂面',cx,cy,r*1.4,r*1.4,86,'lamp')
  rod('时针',cx,cy,cx-r*.39,cy-r*.27,4,-60,'steel')
  rod('分针',cx,cy,cx+r*.2,cy-r*.56,2.6,-68,'steel')
  oval('轴',cx,cy,6,6,-68,'brass')
 }
 add('sky','天幕',196,'sky')
 rect('海天底色',0,0,1600,900)
 add('light','日轮与高云',227,'sun')
 oval('落日',1028,363,345,345,26)
 for(let [x,y,w,h]of[[0,182,421,31],[370,245,389,19],[772,151,198,9],[1223,188,420,43],[1152,247,344,15],[773,322,277,11],[877,342,108,4]]){
  poly('带状云',[x,y,x+w*.18,y-h*.2,x+w*.28,y-h*.03,x+w*.48,y-h*.55,x+w*.63,y-h*.4,x+w*.72,y-h,x+w*.84,y-h*.17,x+w,y+h*.18,x+w*.34,y+h*.2],-62,'cloud')
 }
 add('ridge','远山',160,'mountain')
 poly('针峰',[0,662,0,385,169,395,416,313,534,421,615,366,687,257,716,340,743,315,824,443,865,367,966,489,1057,456,1090,480,1253,303,1268,355,1338,288,1478,356,1600,327,1600,660])
 ridge(0,1600,503,152,-27)
 add('city','远港屋群',93,'mountain')
 houses(0,701,578,177,18,false)
 houses(1160,440,597,150,14,false)
 houses(612,580,619,62,19,false)
 ridge(0,569,535,101,-17)
 ridge(1180,1600,581,70,-26)
 add('sea','潮面',116,'sea')
 rect('海面',0,599,1600,302)
 add('east','东岸绞盘',70,'steel')
 poly('东侧防波堤',[1126,637,1170,612,1196,527,1281,533,1322,467,1421,448,1538,386,1600,355,1600,675,1529,658,1452,669,1425,651,1274,654,1256,636],-13,'rock')
 houses(1250,350,539,159,8)
 use('hut',1373,314,151,182,11,'wall',1).line=.1
 rect('栈梯基座',1188,506,412,75,-26,'stone')
 rect('栈梯沿口',1179,504,421,12,41,'brass')
 for(let i=0;i<7;i++)rect('桩架',1201+i*66,554,14,75,6,'wood')
 rect('绞盘支架',1304,347,28,173,15)
 rod('吊臂',1235,344,1410,400,14,29)
 rod('吊臂撑',1277,360,1328,457,8)
 line(1241,343,1318,310,2,2)
 line(1318,310,1401,393,3,2)
 rod('绞盘顶柱',1318,310,1318,366,8)
 rod('吊绳',1243,348,1243,410,2,-20,'ink')
 rect('吊货',1223,409,38,28,32,'wood')
 flag(1414,260,60)
 add('west','西岸与塔基',61,'stone')
 poly('西岸基底',[0,352,97,421,220,382,399,467,488,451,528,493,596,507,600,551,663,578,688,637,622,638,590,671,469,676,437,689,192,692,116,707,0,702],-10,'rock')
 use('belfry',0,308,177,281,11,'wall',2).line=.12
 houses(59,477,553,148,10)
 rect('主平台',0,538,559,94,-9)
 rect('西栈沿口',0,527,590,17,35,'steel')
 for(let i=0;i<8;i++){
  let x=60+i*66
  oval('拱券',x,596,49,56,15,'stone')
  oval('栈桥拱',x,596,34,42,-47,'ink')
  rect('拱口',x-17,595,34,52,-47,'ink')
  rect('潮痕',x-16,634,32,13,11,'steel')
 }
 rect('导向灯',48,546,12,19,134,'lamp')
 for(let i=0;i<9;i++){
  rect('石砌桥墩',15+i*66,576,24,68,5)
  rect('系缆桩',8+i*66,509,8,31,-11,'wood')
 }
 add('tower','钟楼',104,'stone')
 use('belfry',163,146,305,381,-10,'wall',1)
 poly('主塔轮廓',[210,507,237,331,248,295,248,198,334,184,360,328,407,486,407,522,206,522],-9,'wall')
 poly('塔身受光面',[315,196,341,181,358,279,388,413,419,503,333,508],33,'stone')
 poly('左侧塔脚',[173,527,210,424,236,396,249,350,274,359,256,503,241,528],-17)
 l.shapes.at(-1).strokes=[[.24,0,.1,.6,0,1],[.37,0,.18,.8,.16,1]]
 rect('塔基横梁',201,432,182,14,-31,'steel')
 rect('二层檐口',219,340,153,18,25,'brass')
 poly('外楼梯',[127,527,217,441,237,442,157,527],-22,'wood')
 for(let i=0;i<6;i++)rect('石阶',135+i*14,516-i*14,31,5,10,'stone')
 rod('扶手',130,491,211,414,3,-44,'ink')
 for(let i=0;i<=4;i++)rect('立杆',131+i*20,489-i*19,3,33,-34,'ink')
 rect('中段外槽',253,309,60,32,-43,'steel')
 for(let i=0;i<4;i++)rect('拱间立柱',254+i*17,308,6,36,18,'brass')
 rect('钟室底座',226,290,138,20,-33,'steel')
 rect('大钟室',238,177,112,119,7).strokes=[[0,.1,1,.1],[.94,0,.94,1],[0,.92,1,.92]]
 rect('钟室暗面',238,177,17,119,-37)
 rect('钟室铜檐',218,172,151,15,29,'brass')
 poly('主塔尖顶',[216,176,234,163,249,140,264,126,292,71,307,118,338,148,345,159,371,176],1,'roof')
 poly('塔尖高光',[293,83,309,139,338,170,312,170],51,'brass')
 flag(291,33,78)
 dial(293,237,47)
 rect('塔匾底',268,362,65,63,-19,'steel')
 oval('塔匾',300,393,56,56,20,'brass')
 oval('塔匾底漆',300,393,47,47,-52,'steel')
 rect('七 · 梁',287,379,27,5,101,'lamp')
 rod('七 · 斜',311,381,296,409,4,101,'lamp')
 rect('塔门',277,462,34,64,-84,'steel')
 oval('门拱',294,463,34,36,-84,'steel')
 rect('明窗',281,468,7,34,101,'lamp')
 rect('副瞭台',406,373,56,153,-21,'wall')
 poly('副塔顶',[389,381,424,336,432,306,438,337,478,381],-8,'roof')
 rect('塔沿',393,376,83,7,8,'brass')
 oval('塔灯',434,403,17,25,90,'lamp')
 line(-13,295,235,201,67,3)
 line(351,222,434,339,24,2)
 line(348,246,547,404,61,2)
 line(351,257,545,414,66,2)


 add('bridge','吊桥与桁架',54,'steel')
 const x1=542,x2=1214,span=x2-x1
 for(let x of[x1,x2]){
  rect('桥台',x-26,494,54,91,4,'stone')
  rect('主索柱',x-10,405,20,129,16)
  rect('索柱帽',x-15,396,30,13,41,'brass')
  oval('信号灯',x,390,12,16,183,'lamp')
 }
 for(let x of[701,1114]){
  rect('桥脚',x-7,555,15,95,-16,'wood')
  rect('桥脚石基',x-14,628,29,24,-6,'stone')
  rod('桥撑',x-55,553,x,605,9)
  rod('桥撑',x+55,553,x,605,9)
 }
 line(x1,409,x2,409,105,4,38)
 line(x1,412,x2,412,113,2,38)
 for(let i=1;i<27;i++){
  let x=x1+i*span/27,y=410+(i/27)*(1-i/27)*420
  rod('拉索',x,y,x,551,i%4===0?3:1.65,0,'ink')
 }
 rect('行桥',518,542,720,15,0,'wood')
 rect('桥栏',529,529,696,4,-12,'ink')
 rect('金属压边',518,546,719,3,82,'brass')
 for(let i=0;i<8;i++)rect('行桥灯',560+90*i,552,7,7,174,'lamp')
 add('ship','返港帆船',62,'wood')
 poly('船身',[915,744,1047,743,1020,762,940,765])
 rod('桅杆',979,633,979,750,3.4)
 poly('前帆',[985,652,1036,737,985,735],149,'plain')
 poly('主帆',[974,659,973,740,921,733,944,709],69,'rust')
 poly('燕尾旗',[981,634,1014,636,1002,641,1014,646,981,647],103,'rust')
 for(let i=0;i<7;i++)rect('破浪',908+rand()*48,768+rand()*13,41+rand()*66,1+rand()*3,i%2?94:4)
 poly('远舟',[780,663,825,663,815,670,787,670])
 poly('风帆',[787,658,812,629,812,658],109,'rust')
 add('wing','飞行与信号',52,'ink')
 for(let [x,y,w]of[[730,171,71],[685,214,38],[768,221,44],[1128,293,47],[1193,252,28],[1165,315,18]])use('gull',x,y,w,w*.32,-9,'ink',1)
 // A rigid observation balloon. The broad bell silhouette is used once with all texture removed.
 const balloon=use('bell',798,275,157,81,92,'rust',3)
 balloon.line=.03;balloon.strokes=[[.2,.92,.4,.26,.57,.04],[.44,.95,.56,.21,.6,.02],[.67,.9,.76,.42,.73,.1],[.82,.75,.91,.47,.83,.13],[.12,.63,.32,.56,.5,.55,.74,.52,.99,.38]]
 poly('观测舱',[831,351,922,349,907,376,846,379],19,'brass')
 rod('主梁',800,342,950,341,5,9,'steel')
 for(let i=0;i<5;i++)rod('舱杆',821+26*i,338,845+15*i,367,2)
 oval('观测孔',892,361,11,9,183,'lamp')
 line(810,345,711,329,13,4,10,'rust')
 add('pier','前景与引路人',33,'ink')
 poly('近岸',[0,684,156,697,334,743,552,800,762,900,0,900])
 poly('码头木板',[0,684,156,697,334,743,552,800,762,900,0,900],16,'wood')
 for(let [px,py] of [[89,692],[151,697],[215,712],[281,730],[354,750],[429,769],[511,790],[600,825],[699,871]]){
  let w=(903-py)*.86;rod('甲板缝',px,py,px-w,903,3,-18,'ink')
  rod('板沿',px+5,py+3,px+5-w,903,2,30,'wood')
 }
 rod('码头沿',-4,686,156,699,8,19,'steel')
 rod('码头沿',156,699,555,804,8,19,'steel')
 rod('码头沿',555,804,773,908,8,20,'steel')
 let posts=[[-5,599,715],[137,640,713],[293,681,763],[469,725,804],[736,827,913]]
 for(let i=0;i<posts.length;i++){
  let [x,y,b]=posts[i];rect('前景桩',x-9,y,19,b-y,0,'wood')
  rect('包箍',x-14,y+8,29,8,24,'brass')
  if(i){let [xx,yy]=posts[i-1];line(xx,yy+15,x,y+16,30,6,16)}
 }
 let person=l.shapes.length
 poly('披风',[354,687,366,662,384,660,395,678,417,712,390,706,397,755,354,750,360,701],9,'ink')
 oval('兜帽',374,651,22,26,-10)
 poly('红围巾',[359,666,385,656,397,654,418,638,444,645,469,624,460,651,425,660,410,659,385,670],93,'rust')
 rod('左靴',365,740,363,775,9)
 rod('右靴',385,744,390,780,10)
 rod('灯杆',409,684,409,731,3)
 rect('小灯',402,720,16,21,111,'brass')
 rect('灯芯',406,722,9,14,201,'lamp')
 for(let a of l.shapes.slice(person)){a.cx+=206;a.cy+=49}
 rod('外缘轮廓',583,711,598,740,2,67,'brass')
 poly('短斗篷',[549,740,560,725,570,719,588,711,594,718,572,733],31,'roof')
 return o
}
