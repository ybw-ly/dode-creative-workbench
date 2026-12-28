"""Processing commands shared by the catalogue, preview, recipe replay and UI."""
from common import *
import math,functools
PACK=ROOT/'motion/library'
LABEL={'text':'文字','image':'图片','model':'建模','physics':'物理效果','motion':'动作','pose':'摆放'}
INPUT={'text':'粘贴、TXT、MD、DOCX、HTML、SRT、VTT','image':'PNG、JPEG、WebP 静图','model':'内嵌 GLB、几何 OBJ 或工坊参数件','physics':'内置场景','pose':'工坊参数件或静态模型','motion':'带动画的 GLB'}
ENGINE={'text':'本机文字处理器 · Python 3','image':'sharp 0.35.6','model':'glTF Transform 4.5.1 · glTF Validator','motion':'glTF Transform 4.5.1 · 轨道采样','physics':'cannon-es 0.20.0','pose':'场景工坊 · 摆放参数'}
PRESETS={
 'bounce':('弹球落地','bounce',.82,.18,'弹跳 回弹 落地 碰撞'),
 'friction':('斜坡滑动','friction',.05,.006,'斜面 滑动 摩擦 阻力'),
 'spring':('弹簧配重','spring',.08,.2,'弹簧 弹力 阻尼 振动'),
 'chain':('悬链摆动','constraints',.08,.1,'锁链 吊索 摆锤 约束'),
 'hinge':('铰链开门','hinge',.08,.2,'转轴 门扇 旋转 开门 舱门'),
 'tower':('撞塌积木塔','jenga',.12,.11,'积木 塌落 坍塌 建筑 破坏 撞击'),
 'domino':('多米诺骨牌','impulses',.35,.01,'骨牌 传递 连锁 翻倒'),
 'pile':('方块落堆','pile',.05,.18,'堆叠 掉落 碎块'),
 'cloth':('风吹布帘','threejs_cloth',.08,.2,'布料 飘动 风 布帘 旗帜'),
 'ragdoll':('关节假人摔落','ragdoll',.07,.26,'布娃娃 关节 人体 摔倒 ragdoll')}
FX={'fire':('火焰升腾','flame_01','#fa7023'),'smoke':('烟雾飘散','smoke_01','#8997a5'),'sparks':('火星飞溅','spark_01','#ffad37')}
RIGS={'Knight':'骑士','Barbarian':'战士','Mage':'法师','Rogue':'游侠','Rogue_Hooded':'兜帽游侠'}
def num(k,label,x,lo,hi,step=1):
    return dict(key=k,label=label,type='number',default=x,min=lo,max=hi,step=step)
def opt(k,label,x,opts):
    return dict(key=k,label=label,type='select',default=x,options=list(opts.items()))
def flag(k,label,x=False):return dict(key=k,label=label,type='check',default=x)
def special(k,label,t,x):return dict(key=k,label=label,type=t,default=x)
def color(x):return special('color','颜色','color',x)
def seconds():return num('seconds','时长（秒）',4,1,8)
TOOLS={}
def tool(id,kind,name,summary,fields,tags='',out=None):
    TOOLS[id]=dict(id=id,kind=kind,name=name,summary=summary,fields=fields,tags=tags.split(),input=INPUT[kind],engine=ENGINE[kind],
                   output=out or {'text':'UTF-8 文本','image':'PNG','pose':'工坊摆放副本'}.get(kind,'GLB'))
tool('tidy','text','整理空行与空格','清理行尾、多余空行和零宽字符。诗歌或代码建议保留缩进。',[num('gaps','最多连续空行',1,0,5),flag('left','去掉行首缩进'),flag('cjk','去掉汉字间空格',True)],'清洗 文本 排版 复制')
tool('joinlines','text','合并断行','合并被强行换行的段落，保留章节、列表、空行及句末。对照前后检查短句。',[num('minimum','前行最少字数',6,1,160)],'PDF OCR 段落 断句')
tool('punct','text','整理中文标点','转换中文后的半角标点，避开网址行、代码标记和小数。',[flag('alnum','英数转半角',True),flag('ellipsis','省略号规范化',True)],'全角 半角 中文 校对')
tool('replace','text','批量替换词语','每行写 原词=>新词，优先匹配长词，不连锁二次替换。右侧留空可删除。',[special('rules','替换表','textarea','')],'查找 批量 术语 人名 敏感词')
tool('unique','text','去除重复行','默认只合并紧邻的相同行。处理清单可以改为全文去重。',[opt('scope','重复范围','next',{'next':'相邻两行','all':'全文'})],'清单 去重 台词')
tool('chapters','text','拆章节与提目录','按独立标题行定位。序号从 1 开始，序章和每级 Markdown 标题也计入。',[opt('mode','输出','toc',{'toc':'只取目录','one':'提取一节','mark':'统一为二级标题'}),num('index','提取第几节',1,1,10000)],'大纲 小说 目录 Markdown 写作','Markdown')
tool('srt','text','字幕提正文','清除时间轴、序号和常用字幕样式标签。',[flag('repeats','去掉紧邻的重复字幕',True)],'台词 对白 视频 SRT VTT')
tool('crop','image','裁切区域','坐标从左上角起算，宽高为 0 表示取到原图边缘。',[num(k,t,0,0,12000) for k,t in zip(['left','top','width','height'],['左边距','上边距','宽度','高度'])],'裁剪 取景 像素')
tool('resize','image','缩放与补边','选择保留整张图、补透明边、居中裁切或拉伸。',[num('width','目标宽度',512,1,8000),num('height','目标高度',512,1,8000),opt('fit','适配','inside',{'inside':'保持比例装入','contain':'透明补边','cover':'居中铺满','fill':'拉伸'})],'尺寸 缩略图 贴图')
tool('rotate','image','旋转与翻转','按直角旋转，可以在旋转前先做镜像。',[opt('angle','顺时针','90',{str(a):str(a)+'°' for a in (0,90,180,270)}),opt('flip','镜像','no',{'no':'不镜像','x':'左右','y':'上下'})],'翻转 镜像 方向')
tool('key','image','按颜色抠图','去掉所有接近底色的像素，包括图形内部。适合纯色底，不做语义分割。',[color('#ffffff'),num('tol','底色容差',18,0,440),num('soft','边缘过渡',16,0,180),flag('trim','裁去透明边')],'去背 抠图 透明 背景')
tool('grade','image','色相与明暗','调整色相、亮度、饱和度、对比度。饱和度为 0 时转灰度。',[num('hue','色相偏移',0,-180,180),num('brightness','亮度',1.1,.1,3,.05),num('sat','饱和度',1,0,4,.05),num('contrast','对比度',1,0,3,.05)],'调色 颜色 灰度')
tool('normal','image','高度图转法线','用灰度坡度估算法线。默认 OpenGL 绿通道，勾选翻转可适配 DirectX。',[num('strength','凹凸强度',3,.1,20,.1),flag('tile','平铺边界',True),flag('invert','翻转绿通道')],'材质 贴图 normal PBR 凹凸')
tool('tile','image','图集拆格','按行列均分，格号从左上角的 1 起逐行递增。边缘不足一格的余数舍去。',[num('cols','列数',4,1,128),num('rows','行数',4,1,128),num('index','格号',1,1,16384)],'精灵 图集 切片 纹理 单帧')
tool('convert','image','转码与压缩','JPEG 不能保存透明度，会按选择的底色合成。PNG 为无损输出。',[opt('format','格式','webp',{'webp':'WebP','jpg':'JPEG','png':'PNG'}),num('quality','有损质量',85,1,100),special('bg','JPEG 底色','color','#ffffff')],'格式 压缩 JPEG PNG WebP','WebP / JPEG / PNG')
tool('particle','image','粒子贴图做特效','取透明度作遮罩，将烟、火或火星烘成循环交叉贴片。属于视觉特效，颜色由下方指定。',[opt('mode','发射方式','fire',{k:v[0] for k,v in FX.items()}),color('#fa7023'),seconds(),num('count','粒子数量',20,3,64),num('size','大小',1,.1,4,.1),num('speed','速度',1,.1,3,.1),num('wind','侧风',.2,-2,2,.1),num('seed','随机种子',7,1,99999)],'物理效果 视觉特效 烟雾 火花 火焰 粒子 动画','动画 GLB')
tool('transform','model','定尺寸与原点','静态网格先按指定轴等比缩放，再绕 Y 轴旋转。长度填 0 保持原尺寸，单位为米。',[opt('axis','定长轴','x',dict(x='宽 X',y='高 Y',z='深 Z')),num('length','目标长度（米）',0,0,5000,.001),num('yaw','绕 Y 轴转角',0,-360,360,.1),opt('pivot','原点','floor',dict(floor='底部居中',center='几何中心',keep='保留'))],'模型 大小 缩放 旋转 位置 对齐 原点')
tool('finish','model','局部换材质','按材质槽调色，所有共用该槽的面一起变化。保留底纹时颜色与底纹相乘。',[special('material','材质槽','material',-1),color('#368d80'),num('roughness','粗糙度',.6,0,1,.05),num('metallic','金属度',.08,0,1,.01),flag('replace','去掉底色贴图')],'模型 改色 换色 配色 金属 材质 上色 门板')
tool('part','model','拆取单个网格','只保留一个网格节点和它的变换、材质与贴图。需要至少两个静态网格节点。',[special('part','保留部件','part',0)],'模型 拆件 提取 门板 窗户 管道 分离 拆分')
tool('compress','model','压缩模型内贴图','对超过目标长边的内嵌贴图做等比缩小，保留原格式。',[num('edge','最长边（像素）',512,32,4096),num('quality','有损质量',86,1,100)],'模型 瘦身 纹理 贴图 压缩')
tool('cleanmesh','model','清理重复几何','焊接完全相同的顶点，合并重复资源并移除未使用项。重算法线可能改变硬边。',[flag('normals','重算法线')],'模型 修理 清理 焊接 网格 修复 优化')
tool('place','pose','设定工坊尺寸与朝向','送到工坊时按指定格数、朝向试装。工坊会保留原来部件，不烘焙第二次旋转。',[num('width','工坊尺寸（格）',2,.1,80,.01),num('yaw','朝向（度）',90,-360,360,.1)],'模型 舱门 放置 朝向 旋转 大小 尺寸 格 工坊')
tool('clip','motion','提取、裁剪与变速','保留骨架和指定片段。起止用百分比，倍速 2 会把时长减半。静态姿势没有运动。',[special('clip','动作片段','clip',0),num('start','开始 %',0,0,99,.1),num('end','结束 %',100,.1,100,.1),num('speed','播放倍速',1,.1,5,.05),flag('reverse','倒放')],'动画 角色 速度 动作 截取 剪辑 GLB')
tool('freeze','motion','截取一个姿势','把指定时刻写入节点，保留骨架，移除动画轨道。',[special('clip','动作片段','clip',0),num('at','片段位置 %',50,0,100,.1)],'动作 姿态 定格 动画 单帧')
tool('sequence','motion','衔接两个动作','在同一个 GLB 内选两段，按每秒 30 帧采样并插值过渡。不会自动消除脚滑或适配别的骨架。',[special('clip','第一段','clip',0),special('second','第二段','clip',1),num('fade','过渡时间（秒）',.25,0,3,.05)],'动作 组合 串联 动画 过渡 拼接')
def physics_fields():
    return [seconds(),opt('fps','每秒帧数',30,{24:'24',30:'30',60:'60'}),num('gravity','重力（米 / 秒²）',9.81,.1,30,.01),num('power','强度',1,.05,3,.05),num('friction','摩擦',.18,0,1,.001),num('restitution','回弹',.82,0,1,.01),flag('ground','输出可见地面')]
tool('physics','physics','物理模拟与烘焙','固定步长 1/120 秒。修改参数重新计算，输出可在常规动画播放器里播放的 GLB。地面开关只影响显示。',[opt('preset','场景','bounce',{k:v[0] for k,v in PRESETS.items()})]+physics_fields(),'动力学 碰撞 重力 刚体 布料 物理效果 动作 模拟','动画 GLB')
tool('drop','model','让自己的模型抛落碰撞','对单个静态模型按包围盒做近似刚体，最长边先缩到 1.4 米。计算抛落、旋转和反弹。',physics_fields(),'物理效果 运动 动画 抛掷 落地 撞击 模型 反弹','动画 GLB')
TOOLS['drop']['engine']=ENGINE['physics']
TOOLS['particle']['engine']+=' · glTF Transform'
tool('opencc','text','繁简转换','按 OpenCC 词组转换普通简繁字形。人名、地名和专有名词仍需核对。',[opt('to','转换方向','cn',{'cn':'繁体 → 简体','t':'简体 → 繁体','tw':'简体 → 台湾正体','hk':'简体 → 香港繁体'})],'繁简 文字 简繁 中文 汉字 OpenCC')
TOOLS['opencc']['engine']='OpenCC-JS 1.4.2'
tool('reduce','model','网格减面','对静态三角网格做误差约束的简化。百分比是目标，不保证精确达到。需对照轮廓、接缝和小件。',[num('percent','希望保留 %',55,5,98),num('error','相对误差',.02,.001,1,.001),flag('border','锁住开放边界')],'模型 面数 低模 网格 简化 LOD 减面')
TOOLS['reduce']['engine']='meshoptimizer 1.3.0 · glTF Transform'
def params(op,d):
    need(op in TOOLS and isinstance(d,dict),'未知工具或参数')
    fields=TOOLS[op]['fields'];answer={}
    need(not set(d)-{i['key'] for i in fields},'工具不接受该字段')
    for f in fields:
        k=f['key'];v=d.get(k,f['default']);t=f['type'];ok=False
        if t=='number':
            ok=type(v) in (int,float) and math.isfinite(v) and f['min']<=v<=f['max'] and (f['step']!=1 or type(v)==int)
        elif t=='check':ok=type(v)==bool
        elif t=='color':ok=type(v)==str and re.fullmatch('#[0-9a-fA-F]{6}',v)
        elif t=='textarea':ok=isinstance(v,str) and 0<len(v)<=6000 and '\x00' not in v
        elif t=='select':ok=any(type(a)==type(v) and v==a for a,_ in f['options'])
        else:ok=type(v)==int and (-1 if t=='material' else 0)<=v<5000
        need(ok,'请检查「'+f['label']+'」')
        answer[k]=v
    return answer
def options():
    return dict(tools=list(TOOLS.values()),presets={k:{'restitution':v[2],'friction':v[3]} for k,v in PRESETS.items()},rigs=RIGS,fx={k:v[2] for k,v in FX.items()})
ANIM={
 '1H':'单手','2H':'双手','Melee':'近战','Ranged':'远程','Attack':'攻击','Chop':'劈砍','Slice':'挥砍','Diagonal':'斜向','Horizontal':'横向',
 'Stab':'突刺','Aiming':'瞄准','Reload':'装填','Shoot':'射击','Shooting':'连续射击','Spin':'回旋','Spinning':'连续回旋',
 'Idle':'待机','Block':'格挡','Hit':'受击','Blocking':'保持格挡','Cheer':'欢呼','Death':'倒地','Pose':'姿势','Dodge':'闪避',
 'Backward':'后退','Forward':'前进','Left':'左','Right':'右','Dualwield':'双持','Interact':'交互','Jump':'跳跃','Full':'完整',
 'Long':'长','Short':'短','Land':'落地','Start':'起跳','Lie':'躺卧','Down':'坐下','StandUp':'站起','PickUp':'拾取',
 'Running':'跑步','Strafe':'侧移','Sit':'坐姿','Chair':'椅子','Floor':'地面','Spellcast':'施法','Raise':'抬手','Spellcasting':'持续施法',
 'Throw':'投掷','Unarmed':'徒手','Kick':'踢腿','Punch':'出拳','Use':'使用','Item':'物品','Walking':'行走','Backwards':'后退','T-Pose':'T 形姿势'}
def action_name(key):
    return ''.join((' '+x if len(x)==1 else ANIM.get(x,x)) for x in key.split('_')).replace('躺卧坐下','躺下')
SPRITES=dict(circle='光圈',dirt='泥土',fire='火焰',flame='火苗',flare='光斑',light='光芒',magic='魔法',muzzle='枪口火花',scorch='焦痕',
             scratch='划痕',slash='斩击',smoke='烟雾',spark='火花',star='星芒',symbol='符号',trace='拖尾',twirl='旋涡',window='窗光')
@functools.lru_cache(1)
def index():return load(PACK/'index.json')
def fileof(key):
    f=index()['files'].get(key)
    need(f and re.fullmatch(r'(kay|particles|cannon)/[a-zA-Z_0-9.-]+',key),'不是登记文件',404)
    p=PACK/key
    need(p.is_file() and p.stat().st_size==f['size'] and p.resolve().is_relative_to(PACK.resolve()),'源文件丢失或大小改变',409)
    data=p.read_bytes()
    need(digest(data)==f['sha256'],'源文件校验不符',409)
    return data
def tools(name):
    for k,t in TOOLS.items():
        media=LABEL[t['kind']]
        yield record(id='tool:'+k,roles=['工具'],source=name,name=t['name'],tags=[media,'素材加工','可执行',*t['tags']],level='tool',origin=t['engine'],
           rights='在本机处理副本，输入许可随原件',access='可用',body=t['summary'],proof=t['input']+' → '+t['output']+' · '+t['engine'],
           attrs=dict(format=media),tool=k,stamp=VERSION,cost=0)
def motions(name):
    d=index()
    for rig in RIGS:fileof('kay/'+rig+'.glb')
    for i,(k,meas) in enumerate(d['clips'].items()):
        m=meas['Knight'];is_pose=not m['changed']
        title=action_name(k)
        typ='静态姿势' if is_pose else '骨骼动作'
        yield record(id='motion:'+k,roles=['素材'],name=title,source=name,origin='Kay Lousberg · KayKit Adventurers 1.0',rights='CC0 1.0',
          url='https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',scope='scene',level='motion',
          tags=['动作',typ,'动画','角色','KayKit',*k.split('_'),k,*RIGS.values(),*('走路 步行'.split() if 'Walking' in k else []),*('奔跑 跑动'.split() if 'Running' in k else [])],
          proof='5 份原 GLB 校验通过，默认骑士有 '+str(m['changed'])+' 条变化轨道。'+('固定造型，不播放。' if is_pose else '可提取单段并变速。'),
          body=k+' · '+typ+' · '+str(m['duration'])+' 秒 · 5 种同包外形可选，仅保证原骨架。',stamp=d['info']['Knight']['sha'],
          attrs=dict(format='GLB',animation='无' if is_pose else '有'),media=dict(kind='motion',clip=i,key=k,pose=is_pose))
def particles(name):
    for p in index()['sprites']:
        k=p['key'];fileof('particles/'+k+'.png')
        a,n,*v=k.split('_');title=SPRITES[a]
        yield record(id='sprite:'+k,roles=['素材'],name=title+' '+n+(' · 旋转版' if v else ''),source=name,scope='scene',level='image',rights='CC0 1.0',
          url='https://github.com/Calinou/kenney-particle-pack',origin='Kenney · Particle Pack 1.1',tags=['粒子','图片','贴图','特效','PNG','透明',title,k,a,'Kenney'],
          body=f"{p['width']} × {p['height']} · 透明 PNG · 可单独下载、做图像加工或制成动态特效。",proof='原件摘要与透明通道已核对',stamp=p['sha'],
          attrs=dict(format='PNG'),media=dict(kind='sprite',key=k))
def demos(name):
    for k,(title,src,r,fr,tags) in PRESETS.items():
        f='cannon/'+src+'.html';fileof(f)
        yield record(id='effect:'+k,roles=['工作流'],name=title,scope='scene',source=name,origin='cannon-es 0.20.0 · '+src,rights='引擎与示例 MIT · 本机改编预设',
          url='https://github.com/pmndrs/cannon-es/blob/'+index()['files'][f]['revision']+'/examples/'+src+'.html',tags=['物理','物理效果','模拟','刚体' if k!='cloth' else '布料','动作','动画',k,*tags.split()],
          body='改参数后重新求解，默认 4 秒。输出烘焙动画 GLB，导出后无需安装引擎。',proof='源示例已缓存 · 本机复用约束与碰撞算法',stamp=VERSION,
          attrs=dict(format='GLB',animation='有'),media=dict(kind='physics',op='physics',args=dict(preset=k,friction=fr,restitution=r)))
    for k,(title,tex,hex_) in FX.items():
        fileof('particles/'+tex+'.png')
        yield record(id='effect:'+k,roles=['工作流'],name=title,scope='scene',source=name,origin='Kenney · '+tex,rights='贴图 CC0 1.0 · 本机预设',
          url='https://github.com/Calinou/kenney-particle-pack',tags=['粒子','特效','视觉效果','烟' if k=='smoke' else '火','动画',k],
          body='使用透明贴图生成循环交叉片动画，无流体求解。',proof='PNG → GLB · 卡片运动与缩放烘焙',stamp=VERSION,
          attrs=dict(format='GLB',animation='有'),media=dict(kind='particle',key=tex,op='particle',args=dict(mode=k,color=hex_)))
ADAPTERS={'processors':('本机加工工具',tools),'motions':('动作 · KayKit',motions),'sprites':('粒子 · Kenney',particles),'simulation':('物理与特效预设',demos)}

if not (PACK/'index.json').is_file():
    ADAPTERS={'processors': ADAPTERS['processors']}
