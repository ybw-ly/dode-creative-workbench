/** Search and scene bindings use the museum ID, never a guessed filename. */
import {template,crafted} from './still/finish'
export const main=(s:string)=>'m:demo-'+s, sci=(s:string)=>'m:demo-sci-fi-'+s
export const mothers={X:main('platform'),T:main('tower'),E:main('meter')}
export const keyMap={...mothers}
export const quick=[
 mothers.X,mothers.T,mothers.E,main('tide-key'),sci('cargo-crate'),sci('fuel-barrel'),sci('robotic-arm'),sci('armored-trooper'),sci('antenna-dish'),sci('power-generator'),sci('airlock-door'),sci('laser-turret'),sci('control-panel'),sci('escape-pod'),sci('oxygen-tank'),sci('command-table'),sci('cargo-loader-mech'),sci('reactor-core'),main('truss'),main('oscilloscope')]
export const objectFor=(k:string)=>{
 const e=Object.entries(mothers).find(([,v])=>v===k)
 if(e)return e[0]
 return k?.match(/^[gp]:([XTE])\//)?.[1]
}
export const recipes=[
 ['plate','切角地台','平台 底盘 甲板 地板 方板',4],
 ['bridge','装配栈桥','桥 过道 通道 走廊',5],
 ['stairs','检修楼梯','台阶 梯子 栈道',2.6],
 ['rail','双层护栏','围栏 栏杆 扶手 防护',3],
 ['portal','密封舱门','闸门 通道 墙 门框',4.5],
 ['mast','支撑塔架','桁架 支架 钢架 立柱 塔身',1.25],
 ['column','承重柱','柱子 基柱 墩',1.05],
 ['pipe','直管段','管道 管线 配管',3],
 ['bend','直角弯管','弯头 管道 接管 水管',1.4],
 ['cable','悬挂缆线','线缆 桥缆 电线',4.5],
 ['beacon','警戒灯柱','路灯 信号灯 导航灯',.6],
 ['crate','加固箱','货箱 板条箱 补给箱 集装箱',1.4],
 ['drum','运输桶','罐子 桶 油罐 油桶',.78],
 ['deck','装卸甲板','平台 高台 工业 栈台',7],
 ['wall','舱壁板','墙 墙壁 阻隔',4],
 ['pad','圆形基座','台座 底座 停机坪 圆盘',3.5],
 ['box','长方体','盒子 方块 立方体 box cube',1],
 ['cyl','圆柱体','柱体 cylinder',1],
 ['cap','半球顶','屋顶 穹顶 圆顶 dome',1],
 ['sphere','球体','球 sphere',1],
 ['cone','圆锥体','尖顶 cone',1],
 ['ramp','斜坡','坡道 三角形 ramp',2.5],
 ['tube','圆环','圈 环形 torus',1],
 ['hex','六棱柱','六边形 地块 六角 hex',1.5],
].map(([id,name,tags,w])=>({key:'k:'+id,id,name,w,cat:'工坊构件',tags:tags.split(' '),family:'kit',kind:'几何',desc:'工作台生成的本地几何构件',license:'工坊自建'}))
const cn={
 'airlock-door':'气闸舱门','antenna-dish':'碟形天线','armored-trooper':'装甲士兵','cargo-crate':'科幻货箱','cargo-loader-mech':'装卸机甲','combat-armor-suit':'战斗装甲','command-table':'指挥桌','computer-terminal':'计算机终端','control-panel':'控制面板','corridor-section':'舱内走廊','cryo-pod':'低温休眠舱','energy-blaster-pistol':'能量手枪','energy-cell':'能量电池','energy-orb-device':'能量球装置','energy-shield':'能量盾','energy-sword':'能量剑','escape-pod':'逃生舱','fuel-barrel':'燃料桶','fuel-pump-station':'燃料泵站','handheld-scanner':'手持扫描仪','hexagonal-crate':'六角货箱','hologram-projector':'全息投影器','hover-bike':'悬浮摩托','hover-car':'悬浮车','hover-drone':'悬浮无人机','hover-tank':'悬浮坦克','jetpack':'喷气背包','landing-pad':'停机坪','laser-turret':'激光炮台','medkit':'急救箱','mining-drill':'采矿钻机','oxygen-tank':'氧气瓶','pilot-seat':'驾驶座椅','portal-gate':'传送门','power-armor':'动力装甲','power-generator':'发电机','reactor-core':'反应堆核心','repair-toolbox':'维修工具箱','robotic-arm':'机械臂','security-camera':'监控摄像头','server-rack':'服务器机架','sleep-capsule':'睡眠舱','sliding-door':'滑动门','space-helmet':'宇航头盔','storage-locker':'储物柜','supply-box':'补给箱','tech-pillar':'科技立柱','teleporter-pad':'传送平台'
}
const syn=[
 ['crate','木箱 货箱 箱子 箱体'],['barrel','油桶 桶'],['door','门'],['rock','石头 岩石'],['robot','机器人 机甲'],['robotic','机械'],['sci-fi','科幻 母舰'],['cyber','赛博'],['character','人物 角色'],['anime','动漫 二次元'],['fantasy','奇幻'],['gun','枪械'],['warrior','战士'],['trooper','士兵 人形 比例尺'],['knight','骑士'],['witch','女巫'],['spaceship','飞船 太空船 母舰'],['ship','船'],['dragon','龙'],['cat','猫'],['tree','树'],['chair','椅子'],['table','桌子'],['clock','钟'],['tower','塔 钟楼'],['beacon','灯塔 信标'],['key','钥匙'],['ruin','废墟'],['helmet','头盔'],['mech','机甲'],['blade','刀刃'],['sword','剑'],['axe','斧'],['house','房屋'],['shrine','神庙'],['drone','无人机'],['skeleton','骷髅'],['skull','头骨'],['spider','蜘蛛'],['monster','怪物'],['shield','盾'],['mushroom','蘑菇'],['truck','卡车'],['box','箱子'],['tank','坦克 罐'],['portal','传送门'],['antenna','雷达 天线'],['station','站'],['desk','桌子'],['pillar','柱子'],['wall','墙壁'],['castle','城堡'],['cannon','加农炮'],['rifle','步枪'],['weapon','武器'],['vehicle','载具'],['car','汽车'],['dog','狗'],['armor','护甲'],['gate','大门'],['bottle','瓶子'],['church','教堂'],['book','书'],['arch','拱门'],['fence','围栏'],['stone','石块'],['bench','长椅'],['chest','宝箱'],['boat','小船']
]
const hints={
 X:'装载台 平台',T:'塔台',E:'设备 记录仪 仪器'
}
const widths={'cargo-crate':1.55,'armored-trooper':.88,'fuel-barrel':.78,'airlock-door':3.4,'antenna-dish':2,'robotic-arm':2.1}
const norm=(s:any)=>String(s??'').normalize('NFKC').toLocaleLowerCase().replace(/[\s·•#_\-——/\\号:]+/g,'')
export function enrich(item){
 const x={...item},f=x.family,short=x.key.split('demo-sci-fi-')[1]
 x.object ||= objectFor(x.key)
 if(crafted(x)){
  const info=template(x.key)
  x.cat='实物成品';x.product=true;x.photo=info?.art
  x.w=x.w||({jar:1.18,air:1.45,beacon:1.55}[info?.id]??1.5)
  if(!info)try{x.photo=localStorage.getItem('scene.poster.'+x.key)||undefined}catch{}
  x.desc=info?.note||'实物创作工作台保存的本机装配'
 }
 if(short&&cn[short])x.name=cn[short]
 x.w=x.w||widths[short]||({[mothers.X]:4.6,[mothers.T]:4.9,[mothers.E]:1.35})[x.key]||({piece:.66,group:1.8,main:1.8,own:2})[f]
 let aliases=''
 if(f==='main'||f==='own'){
  const words=(x.id+' '+x.name+' '+x.en).toLowerCase().split(/[^a-z]+/)
  aliases=syn.filter(([s])=>words.includes(s)).map(([s,t])=>t).join(' ')
 }
 x.needle=[x.name,x.id,x.en,x.cat,x.series,x.desc,x.license,x.tags,x.group,x.no,x.kind,aliases,hints[x.object]].map(norm).join('|')
 x.title=norm(x.name)
 return x
}
export function shelf(items,query,tab,cat,favs){
 const words=query.trim().split(/\s+/).filter(Boolean).map(norm),no=words.find(x=>/^\d{2,4}$/.test(x))
 return items.filter(x=>
   (tab==='all'||x.family===tab||tab==='product'&&x.product||tab==='star'&&favs.includes(x.key))&&
   (!cat||x.cat===cat||x.object===cat)&&words.every(k=>x.needle.includes(k))
 ).map((x,i)=>{
   const n=quick.indexOf(x.key)
   let score=n>=0?n:({kit:60,group:95,main:150,own:35,piece:180}[x.family]||500)
   if(no&&x.no&&+no===+x.no)score-=1200
   if(words.length){
    if(words.every(w=>x.title===w))score-=990
    if(words.every(w=>x.title.includes(w)))score-=500
    if(words.some(w=>x.title.startsWith(w)))score-=95
    if(words.some(w=>norm(x.id)===w))score-=980
    if(x.family==='group')score-=107
   }
   return {x,score,i}
 }).sort((a,b)=>a.score-b.score||a.i-b.i).map(v=>v.x)
}
export const keyURL=(k,what='model',rev=0)=>'/api/'+what+'?key='+encodeURIComponent(k)+'&r='+rev
export const familyName={module:'共边构件',kit:'构件',main:'主馆',own:'导入',piece:'散件',group:'部件组'}
export const dataType='application/x-battlemap-studio'
export const roleLabels={auto:'跟随结构',base:'主体',rail:'钢架',black:'暗部',trim:'包边',oxide:'涂装',stone:'地台',light:'灯光',pool:'水面'}
export const styles={
 clay:{name:'几何白模',colors:['#d3d4d1','#d3d4d1','#d3d4d1','#d3d4d1','#d3d4d1','#c1c5c5','#d3d4d1','#abb4b7','#29333d']},
 harbor:{name:'盐港铜绿',colors:['#487171','#274449','#162b32','#d49c55','#b85c35','#536164','#ffdd8b','#235161','#182a34']},
 rescue:{name:'橙漆救援',colors:['#c0b9a3','#454f54','#242b35','#f9bd52','#d95b1c','#646c73','#a8fffc','#2a454e','#2c333e']},
 abyss:{name:'深空蓝钢',colors:['#647994','#344463','#1a2237','#86a4b8','#ea6656','#44556d','#61ebff','#173250','#152132']},
 bone:{name:'骨瓷与金',colors:['#ddcfb2','#555354','#27272b','#af8546','#8f3f35','#84796c','#fff0b8','#1e4f53','#332f30']},
 moss:{name:'苔原遗迹',colors:['#7e9572','#425048','#273333','#b6a665','#a86a42','#73746a','#afffcf','#3c6969','#223032']}
}
export const roles=Object.keys(roleLabels).slice(1)
export function colorTable(k){return Object.fromEntries([...roles,'bg'].map((r,i)=>[r,(styles[k]||styles.harbor).colors[i]]))}
export function roleOf(s){
 const str=String(s||'').toLowerCase()
 if(roles.includes(str))return str
 if(/lume|signal|lamp|glass|light|led_|emissi|window|bulb|screen|laser|neon|visor/.test(str))return 'light'
 if(/bone|bolt|brass|gold|mark|bronz|copper|yellow/.test(str))return 'trim'
 if(/rubber|dark|under|wire|leather|tire|black/.test(str))return 'black'
 if(/steel|edge|metal|silver|frame|iron|screw|trim|chrome/.test(str))return 'rail'
 if(/rock|wood|land|stone|wall|ground/.test(str))return 'stone'
 if(/rust|red|cover|paint|orange/.test(str))return 'oxide'
 return 'base'
}
