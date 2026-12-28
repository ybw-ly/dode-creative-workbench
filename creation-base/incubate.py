"""Ground the initial directions in real versioned resources. No project write until choice."""
from common import *
from contextlib import closing
import importlib.util,functools,time,collections
import matcher,associations

# Vocabulary expands an idea into search terms. All resources, titles and coverage come from SQLite.
THEMES=[
 ('workshop','维修站 检修 工业 车间 工厂 废弃 机库 仓库 机械 设备 管道 工坊 蒸汽朋克 地下室 锅炉','工业管灯 卷帘窗 管道 灯具 舱门 走廊','model','把视线落在一件有使用痕迹的设备上，再用相邻构件交代空间用途。','选一个近景小件，旁边保留一处可通行的位置，比较两种视角。'),
 ('opening','舱门 气密 门洞 走廊 密封 科幻 太空 飞船 维修舱','舱门 走廊 门洞 灯具','model','让通道尽头的开口成为视觉焦点。','先试装整体，核对门洞宽高和朝向，再决定要不要拆出门板。'),
 ('building','楼房 一栋 建筑 窗户 窗台 门板 住宅 屋顶 厂房 商店 房子 老街','楼房 窗户 卷帘窗 管道 门板','model','先确定立面节奏，用同一单元的间距和局部差异表达用途。','从外立面看轮廓，再以门窗为尺度核对相邻构件。'),
 ('fx','烟雾 火花 烟气 特效 火焰 火星 爆炸 浓烟 粒子 雾气 火光 灯火','烟雾 火花 火苗 焦痕','image','让特效随环境变化，比较暗底和亮底的可读性。','先试一张透明贴图，调颜色与风向，再看首尾衔接。'),
 ('force','物理 坍塌 碰撞 布料 布帘 下落 倒塌 阻尼 摇晃 力学 风吹 弹簧 模拟 骨牌 重力','撞塌积木塔 风吹布帘 弹簧配重 多米诺骨牌 弹球落地','physics','用运动结果交代刚刚发生的事件。','固定机位，单独改变一个物理量，比较首次接触和停止时刻。'),
 ('acting','动作 跑步 走路 行走 角色 姿势 追逐 跳跃 拾取 移动 表演 闪避 动画 追赶','行走 跑步 跳跃 拾取 待机 闪避','motion','把意图拆成起势、主要动作和停顿。','先试播原动作，逐帧看接触点，再调整速度或过渡。'),
 ('picture','图片 贴图 图标 配色 纹理 图集 绘画 修图 插画 材质 海报','光圈 焦痕 烟雾 火苗 星芒','image','从现有图形的轮廓与明暗做一组视觉变体。','各保留一版原色与变色图，缩到目标尺寸核对边缘。'),
 ('writing','悬疑 港口 调查员 开场 开篇 线索 视角 故事 叙事 码头 小说 失踪 写作 侦探 短篇','悬疑开场 线索 视角 港口 调查开场','text','由一个可核查的细节引出一个问题，暂时不解释原因。','用同一条线索分别从目击者和调查员的视角写一句，检查信息差。'),
 ('literature','古文 繁体 繁简 散文 史料 排版 章节 文稿 中文 校对 断行 字幕 文字 古代 文本','古文 Markdown 标题 繁简对照','text','从材料的节奏、称谓或段落结构里提取一种表达方式。','挑一小段核对标点和专名，确定规则后再处理全篇。'),
 ('code','接口 读取 解析 代码 依赖 配置 编程 json toml 脚本 错误处理','配置读取 接口 错误处理','code','保持接口约定，比较不同实现的输入、失败信号和依赖。','对照一组正常值和一个错误输入，核对调用方可见行为。')]
LABEL={'model':'空间与构件','image':'画面与气氛','physics':'运动与受力','motion':'角色动作','text':'文字与叙事','code':'实现与接口'}
TERMS={k:(t.split(),extra.split(),d,direction,check)for k,t,extra,d,direction,check in THEMES}
def area(r):
    if r.get('domain'):return r['domain']
    rid=r['id']
    if rid.startswith(('kit:','model:','bundle:')):return 'model'
    if rid.startswith('motion:'):return 'motion'
    if rid.startswith('sprite:'):return 'image'
    if rid.startswith('effect:'):return 'physics'
    if r.get('tool'):
        from studio.catalog import TOOLS
        return {'drop':'physics','place':'model','particle':'image'}.get(r['tool'],TOOLS[r['tool']]['kind'])
    if r.get('media',{}).get('type'):
        m=r['media']
        if m.get('originId','').startswith('motion:'):return 'motion'
        if m.get('originId','').startswith('effect:'):return 'physics'
        return m['type']
    return {'scene':'model','writing':'text','code':'code'}.get(r['scope'],'')
@functools.lru_cache(1)
def book_module():
    path=(ROOT/'optional/booksearch_all.py')
    if not path.exists():return None
    spec=importlib.util.spec_from_file_location('creation_fts_terms',path)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
    return mod
# Use concrete co-occurring motifs, without copying book text into a project or sending it to a model.
MOTIFS={
    '光线':'灯泡 灯光 闪烁 亮光 光线 影子 倒影 霓虹 窗外 余晖 月光 阳光 反射 雾气 微光 屋顶 阴影 黑暗 手电 雨水 火光 光芒',
    '物件':'齿轮 铁门 管道 楼梯 水泥 车站 天台 机械 警报 门口 门窗 钥匙 窗户 窗帘 玻璃 墙壁 裂缝 仪表 天线 走廊 铁轨 机器 金属 车辆 铁板 船舱 船只 货物 院子 台阶 水管 车厢 码头 道路 地板 地下 通道 拐角',
    '声音':'脚步 声响 沉默 风声 回声 钟声 敲门 声音 海浪 潮水 铃声 喧哗 警笛 风雨 呼吸 音乐',
    '动作':'转身 拿起 脚步 跑去 挥手 匆忙 倒下 站起 伸手 抬头 低头 后退 停下 走进 跳跃 环顾 离开 加速 落地 飞奔 转动 弯腰 旋转 碰撞 撞击 滑动 摔倒 振动 停止 摇动 踏上 追赶',
    '表现':'颜色 圆形 阴影 轮廓 曲线 深色 浅色 色彩 明暗 图像 对比 清晰 线条 落款 痕迹 印章 文字 签名 表格 笔记 信封 记录 旧报纸 文件 日记 车票 账本 时间 日期',
    '工程':'接口 输入 返回 空值 解析 失败 异常 导入 配置 文本 模块 错误 测试 格式 替换 数据类型 变量 参数 输入文件 示例 默认值'}
SUGGEST={'光线':'让「{}」决定画面最亮的位置，再做一版相反的明暗对照。','物件':'把「{}」安排在通往主体的路线上，比较遮挡前后的轮廓。','声音':'以「{}」提示画面之外还有一个空间，决定何时才让它出现。','动作':'借「{}」设计一次动作转折，先留半拍再接下一步。','表现':'拿「{}」做前后呼应，同一细节第二次出现时改变一个特征。','工程':'把「{}」列成验收条件，分别代入成功和失败样例。'}
MOTIFS['取材']=' '.join(w for w in associations.words() if not any(w in s.split() for s in MOTIFS.values()))
SUGGEST['取材']='把「{}」当作取景或叙述的起点，检查它与原想法的关系。'
def nearby(text,term):
    at=text.casefold().find(term.casefold());region=text[max(0,at-200):at+len(term)+200]
    hits=[];seen=set()
    for group,words in MOTIFS.items():
        for word in words.split():
            if word not in seen and word in region and word not in term and term not in word:
                seen.add(word)
                hits.append((abs(region.find(word)-min(200,at)),word,group))
    return [dict(word=word,group=group)for _,word,group in sorted(hits)[:6]]
def connect_notes(directions,refs,scope):
    used={b['prompt']['word'] for b in directions if b.get('prompt')}
    for b in directions:
        if b.get('prompt'):continue
        picks=[]
        for z in refs:
            for a in z.get('motifs',[]):
                word=a['word'];topic=a['group']
                if word in used or scope=='code' and topic!='工程' or scope!='code'and topic=='工程':continue
                title=b['title']
                score=(8 if z['term']in title else 0)+(4 if word in b['outline'] or word in title else 0)
                if '角色动作' in title and topic=='动作' or '画面' in title and topic in ('光线','表现'):score+=6
                if '空间' in title and topic in ('光线','物件'):score+=5
                if '运动与受力' in title and topic in ('动作','物件'):score+=5
                if scope=='code' and topic=='工程':score+=6
                if any(w in title for w in ('窗','灯','光')) and topic=='光线':score+=5
                if topic=='取材' and not score:continue
                if scope=='writing' and topic in ('声音','动作','表现'):score+=4
                if score:picks.append((score,z,word,topic))
        if picks:
            _,z,word,topic=max(picks,key=lambda t:t[0]);used.add(word)
            b['prompt']=dict(book=z['book'],row=z['row'],name=z['name'],term=z['term'],word=word,tip=SUGGEST[topic].format(word))
BOOK_DB=(ROOT/'optional/library_fts.db')
def context(d):
    # Only verify a previously returned hit, no arbitrary path or range reads.
    row=d.get('row');term=string(d.get('term'),'取材词',16)
    need(type(row)==int and 0<row<2**60 and 2<=len(term)<=16,'请从取材位置选择回查词')
    need(BOOK_DB.is_file(),'书库索引未连接，原有出处仍保留。',404)
    try:
        with closing(read_db(BOOK_DB)) as c:
            z=c.execute('select c.book,c.off,b.title,c.text from chunks c join books b on c.book=b.book where c.id=?',(row,)).fetchone()
    except (sqlite3.Error,OSError):
        raise Problem('书库索引暂时无法读取。',503)
    need(z and str(z[0])[:40]==d.get('book') and digest([row,z[3],term])==d.get('proof'),'位置或原文已经改变，请重新检索。',409)
    start=z[3].casefold().find(term.casefold())
    need(start>=0,'检索词已经改变，请重新检索。',409)
    left=max(0,start-200);right=min(len(z[3]),start+len(term)+200)
    return dict(before=('…' if left else '')+z[3][left:start],term=z[3][start:start+len(term)],after=z[3][start+len(term):right]+('…' if right<len(z[3]) else ''))
def books(terms):
    # Reuse the global book search tokenizer. Query the index only, never touch the book or its mirror.
    status='书库索引未连接';out=[];seen=set()
    db=BOOK_DB
    if not db.is_file():return [],status
    try:
        mod=book_module()
        if not mod:return [],status
        until=time.monotonic()+1.8
        with closing(read_db(db)) as c:
            c.set_progress_handler(lambda:1 if time.monotonic()>until else 0,1500)
            for term in terms[:5]:
                query=mod.make_query(term)
                if not query:continue
                ids=[r[0] for r in c.execute('select rowid from chunks_fts2 where chunks_fts2 match ? limit 28',(query[0],))]
                candidates=[]
                for row in ids:
                    z=c.execute('select c.book,c.off,b.title,c.text from chunks c join books b on c.book=b.book where c.id=?',(row,)).fetchone()
                    if not z or str(z[0]) in seen or not z[2] or term.casefold() not in (z[3] or '').casefold():continue
                    if re.search('成人|色情|情色|性爱|禁书|18禁|同人合集|淫秽',z[2]):continue
                    motifs=nearby(z[3],term)
                    candidates.append(dict(name=z[2][:100],book=str(z[0])[:40],offset=z[1],term=term,row=row,motifs=motifs,proof=digest([row,z[3],term])))
                    if len(motifs)>=5:break
                if candidates:
                    found=max(candidates,key=lambda v:len(v['motifs']))
                    seen.add(found['book']);out.append(found)
                if len(out)>=3:break
        status='仅检索本机书目与段落索引，未打开原书' if out else '本机书库索引未命中，未读取原书'
    except (OSError,sqlite3.Error,ImportError,ValueError,TypeError):
        status='书库查询未完成，仅用已返回的命中和底座资料'
    return out,status
def ref(z):
    return {k:z.get(k,'') for k in ('id','version','name','rights','url','source')}
def signals(profile,idea):
    normalized=clean(idea);scope=profile['id']
    topics=[];direct=[]
    for k,(terms,extra,dom,line,check) in TERMS.items():
        if scope=='writing' and dom!='text' or scope=='code' and dom!='code' or scope=='scene' and dom in ('text','code'):continue
        matched=[w for w in terms if w.casefold() in normalized]
        if matched:topics.append((k,matched))
    syn=matcher.vocabulary(profile)
    for raw in [syn,*syn.values()]:
        direct.extend(x for x in raw if clean(x) in normalized)
    if '卷帘门' in direct or '卷帘窗'in direct:direct=[a for a in direct if a!='卷帘']
    for k,matched in topics:direct.extend(matched)
    direct.extend([t[:48] for t in re.split(r'[\s,，。.!！?？、；;|]+',idea) if 1<len(t)<=24])
    return topics,list(dict.fromkeys(direct))[:18]
def explore(c,pf,idea,n=None,include_books=True):
    idea=string(idea,'想法',180)
    scope=pf['id'];topics,direct=signals(pf,idea)
    clues=associations.clues(idea,scope)
    direct=list(dict.fromkeys([*direct,*clues]))
    terms=list(dict.fromkeys([x for _,m in topics for x in m]+[t for t in direct if clean(t)==clean(idea)]+clues+direct))
    refs,status=books([x for x in terms if 2<=len(x)<=16]) if include_books else ([], '')
    extra=associations.expand(scope,clues,refs)
    named={k:vs for k,vs in matcher.vocabulary(pf).items() if k in direct and len(k)>1}
    aliases=[(k,x) for k,vs in named.items() for x in vs if len(x)>=2]
    materials=[];support=[];bridges={}
    total=collections.Counter()
    for r in matcher.rows(c,scope,'local'):
        if r['access']=='仅线索':continue
        if n and n.get('rejected',{}).get(r['id'],{}).get('version')==r['version']:continue
        if n and matcher.evaluate(r,n)['status']=='conflict':continue
        dom=area(r);name=clean(r['name']);tags=clean(' '.join(r['tags']))
        if '素材' in r['roles']:
            if scope=='writing'and dom in ('model','physics','motion','image'):continue
            if scope=='code' and dom not in ('code',''):continue
            if scope=='scene' and dom in ('text','code'):continue
            total['material']+=1
            exact=[x for x in direct if clean(x) in name or (len(x)>2 and clean(x) in tags)]
            if dom=='model' and any(w in name for w in ('卷帘窗','rollershutter window')) and '卷帘门' in direct and '卷帘窗' not in direct:continue
            if dom=='model' and 'rollershutter door' in name and '卷帘窗' in direct and '卷帘门' not in direct:continue
            syn=next(((k,x) for k,x in aliases if (matcher.token(clean(x)).search(name) if x.isascii() else clean(x) in name)),None)
            bridge=associations.find(extra.get(dom,()),name)
            if not exact and len(idea)<120 and len(name)>=2 and name in clean(idea):exact=[r['name']]
            choices=[(k,parts)for k,parts in topics if TERMS[k][2]==dom]
            related=[(k,word) for k,parts in choices for word in TERMS[k][1] if clean(word) in name or clean(word) in tags.split()]
            if not exact and not related and not bridge and not syn:continue
            link=related[0] if related else ((choices[0][0] if choices else ''),exact[0] if exact else syn[1] if syn else bridge['key'])
            hits=[x for x in exact if clean(x) in name]
            score=sum(18+min(10,len(x)) for x in hits)+8*len(exact)+sum(6 if clean(w) in name else 1 for _,w in related)
            if r['id'].startswith(('bundle:','made:')):score+=6
            if hits and any(clean(x)==name for x in hits):score+=20
            if r.get('id','').startswith('model:') and r['attrs'].get('format')=='VRM':continue
            if syn:
                score+=36
                if not hits:bridges[r['id']]=dict(reason='同义词「'+syn[0]+'」对应「'+syn[1]+'」')
            if bridge and not syn and not (bridge['note'] and (related or exact)):
                score+=bridge['priority']+(5 if name.startswith(clean(bridge['key'])) else 0)
                if not bridge['note']:score+=19
                if not exact:
                    note=bridge['note']
                    bridges[r['id']]=dict(reason=('从书中同段的' if note else '由原句的')+'「'+bridge['word']+'」联想到「'+bridge['key']+'」',tip=bridge['tip'],prompt=note)
            if dom=='model' and hits and all(k in ('角色','动作','动画','姿势') for k in hits):continue
            if hits:score+=50
            elif related or syn or exact or bridge and not bridge['note']:score+=24
            if related and any(name.startswith(clean(w)) for k2,w in related):score+=6
            materials.append((score,r,dom,hits or exact,link))
        if set(r['roles'])&{'规范','参考','工具','工作流'}:
            total['support']+=1
            support.append((r,dom,name,tags))
    materials.sort(key=lambda t:(-t[0],t[1]['name'],t[1]['id']))
    # Explicit domain breadth before additional variants from the same pack.
    chosen=[];families=set();kinds=set()
    # Directions suggested only by adjacent words must never displace the user's explicit target.
    adjacent=lambda item:bool(bridges.get(item[1]['id'],{}).get('prompt'))
    for second,diversity in ((False,True),(False,False),(True,True),(True,False)):
        for item in materials:
            if adjacent(item)!=second:continue
            _,r,dom,exact,link=item
            main=re.sub(r'[0-9０-９]+|[ ·_.:()]+|[a-c]$|一号|二号|三号','',clean(r['name']).split(' · ')[0])
            outline=bridges.get(r['id'],{}).get('tip')
            if outline and any(bridges.get(z[1]['id'],{}).get('tip')==outline for z in chosen):continue
            if main in families or diversity and dom in kinds:continue
            if second and any(adjacent(x) for x in chosen):break
            if len(chosen)==3:break
            families.add(main);kinds.add(dom);chosen.append(item)
    lookup=list(dict.fromkeys(terms[:6]+[key for _,_,d,_,(_,key) in chosen]+terms[6:]))
    directions=[]
    for score,r,dom,hit,(k,word) in chosen:
        topic=TERMS.get(k,([],[],dom,'从原件的特征出发，找一个最小可试的差异。','打开原件，对照用途、尺寸或内容，先试副本。'))
        terms=list(dict.fromkeys([r['name'],word,*hit]))
        rid=r['id'];title=r['name']
        focus='light' if '灯' in title else 'window' if '窗' in title else 'door' if '舱门' in title else 'tube' if '管道' in title else dom
        if dom!='model':focus=dom
        prefs={'light':['doc:glb','recipe:bulb','tool:finish'],'window':['doc:glb','tool:place','tool:finish'],'door':['seed:opening','recipe:door','tool:place'],'tube':['check:align','tool:transform'],
          'physics':['doc:si','doc:usdphys','tool:physics'],'image':['doc:alpha','doc:png','tool:particle','tool:grade'],'motion':['check:curve','doc:mix','tool:clip'],
          'model':['check:align','doc:glb','tool:transform'],'text':['seed:pov' if k=='writing' else 'doc:clreq','doc:unicode','tool:tidy'],'code':['seed:signature','seed:test']}.get(focus,[])
        if rid.startswith('sample:md-'):prefs=['doc:commonmark','recipe:toc']
        if dom=='motion' and '跳跃' in title:prefs+=['recipe:freeze']
        if dom=='motion' and ('跑步' in title or '行走' in title):prefs+=['recipe:walkrun']
        def support_for(roles):
            result=[]
            for t,d,nm,tg in support:
                if t['id']==r['id'] or not set(roles)&set(t['roles']):continue
                if t.get('tool') and '工具' not in roles:continue
                if t['id'].startswith('bench:'):continue
                if t['id'].startswith('seed:') and scope=='scene' and t['id']=='seed:opening' and focus!='door':continue
                if t['id'].startswith('recipe:') and t['id']not in prefs and t['media'].get('source')!=r['id']:continue
                score=(42-prefs.index(t['id'])) if t['id'] in prefs else 0
                if d and d!=dom:continue
                if '素材'in t['roles'] and '规范'not in t['roles']:continue
                if t.get('media',{}).get('source')==r['id']:score+=100
                for i,tok in enumerate(terms):
                    if clean(tok) in nm:score+=20 if i<2 else 5
                    elif clean(tok) in tg:score+=6 if i<2 else 2
                if t.get('tool'):
                    tool=t['tool']
                    if tool in ('finish','transform','part','place','drop','compress','reduce','cleanmesh') and dom!='model':continue
                    if tool in ('clip','freeze','sequence') and dom!='motion':continue
                    if tool=='physics' and dom!='physics':continue
                    if tool=='particle' and not r['id'].startswith('sprite:'):continue
                if t['id'].startswith('tool:') and not score:continue
                if score and '规范' in t['roles']:score+=2
                if t.get('media',{}).get('kind')=='recipe' and d==dom:score+=2
                if score>0:result.append((-score,t['id'],t))
            result.sort(key=lambda x:x[:2]);return result[0][2]if result else None
        guide=support_for(['规范','参考'])
        operation=support_for(['工作流','工具'])
        details=ref(guide) if guide else None
        if details:details['note']=guide['body'][:145]
        hint=topic[4]
        rid=r['id']
        if rid.startswith('bundle:') and '灯' in r['name']:hint='试装整灯。如果只需要灯泡，运行「工业管灯拆灯泡」，再核对尺度。'
        if rid.startswith('effect:') or dom=='physics':hint='先看成品，再在同名工作流中只改一个物理量，比较首次接触和末帧。'
        if rid.startswith('sprite:'):hint='先检查透明边缘，试调色或生成一段粒子效果，再回看轮廓。'
        if rid.startswith('motion:'):hint='先试播所选片段，检查手脚的接触点。满意后提取这一段，再看是否需要变速。'
        if focus=='door':hint='试装时先对齐门洞与门框，核对净宽、净高和通行方向。'
        if rid.startswith('motion:') and r['media'].get('pose'):hint='这个姿势没有变化轨道。可先定造型，再在同一套骨架里找前后动作。'
        if dom=='model' and 'building' in clean(r['name']):hint='先试装整栋楼。如果开口有问题，记录不适用处，再拆出窗、门或灯继续查。'
        if dom=='model' and '窗' in r['name']:hint='把窗当作立面单元，核对安装高度和开口宽度后，再重复排列。'
        if dom=='model' and '走廊' in r['name']:hint='保留走廊主体，以相同机位比较两端门洞与舱门的宽高。'
        if dom=='text' and rid=='seed:boat':hint='先交代返港时应该出现的人或物，再让调查员发现其中一项缺席。'
        if dom=='text' and rid=='seed:clue':hint='从同一张凭据上找出两处互相矛盾的信息，让读者有机会回查。'
        remain=[]
        if not details:remain.append('相关参考或规范尚未命中')
        if not operation:remain.append('还没有匹配到处理步骤')
        if not hit:remain.append('仅命中关联件，原想法仍需整体验证')
        if n and matcher.evaluate(r,n)['status']=='verify':remain.append('硬条件待实测')
        if not remain:remain.append({'model':'装配尺寸待实测','text':'上下文和专名待核对','motion':'与目标角色的骨架兼容性待测','image':'目标底色和尺寸待试','physics':'目标机位下的运动范围待试'}.get(dom,'放进实际工程后再核对'))
        outline=topic[3]
        if k in ('workshop','building','opening'):
            outline={'light':'让空间里只剩一盏维修灯亮着。借它照到的工具或划痕，暗示有人刚刚离开。','window':'把卷帘窗停在一半，透过狭缝安排第二层空间，先露出轮廓再交代用途。','door':'让门成为通道里唯一完整的部件。把门框与周围受损部分的反差当成线索。','tube':'沿管道重复布置接口，用一节被替换过的管段提示视线转向。'}.get(focus,outline)
        if dom=='text' and k=='writing':
            outline={'seed:boat':'让一艘按时抵港的船缺少一个关键人物，其他人却照常完成交接。','seed:clue':'把两枚本不该同时出现的印章放在同一张单据上，让调查员先问时间。','seed:port':'让退潮露出一张刚刚签收的单据，把潮汐和签字时间放在一起核对。'}.get(rid,outline)
        if dom=='motion':outline='从「'+title[:36]+'」开始。'+topic[3]
        if dom=='physics':outline='让「'+title.split(' · ')[0]+'」成为事件的结果，倒推镜头里该先出现什么。'
        if dom=='image':outline='用「'+title+'」决定主要轮廓。'+topic[3]
        proposal=dict(title=LABEL.get(dom,'从原件出发')+' · '+r['name'][:52],idea=idea,resource=ref(r),direct=hit[:5],
           reason=('原词命中「'+'、'.join(hit[:3])+'」' if hit else '从「'+'、'.join(dict(topics).get(k,[])[:2])+'」联想到「'+word+'」'),
           outline=outline,guide=details,first=hint,next=ref(operation) if operation else None,needs=remain,query=r['name'][:100])
        if rid in bridges:
            bridge=bridges[rid]
            proposal['reason']=bridge['reason']
            if not bridge.get('tip') and not hit:proposal['needs']=['按目标用途核对尺寸和接口']
            if bridge.get('tip'):
                proposal['outline']=bridge['tip']
                if bridge.get('prompt'):
                    proposal['prompt']={**bridge['prompt'],'tip':'这两个词出现在同一段，关系需要回查。搭配建议来自本机词表。'}
                proposal['needs']=list(dict.fromkeys(['借用一部分，原意仍需核对']+[a for a in remain if not a.startswith('仅命中')]))
        if rid.startswith('bundle:'):proposal['resource']['asset']={'sha':r['asset']['sha']}
        proposal['key']=digest(proposal)[:20];directions.append(proposal)
    if include_books:connect_notes(directions,refs,scope)
    return dict(idea=idea,terms=lookup[:12],profile=scope,directions=directions,hits=len(materials),scanned=dict(total),books=refs,bookStatus=status)
def select(c,pf,d,n=None):
    seed=explore(c,pf,d.get('idea'),n,True)
    choice=next((z for z in seed['directions']if z['key']==d.get('direction')),None)
    need(choice,'原件或资料已更新，请重新检索后选择方向。',409)
    chosen=matcher.current(c,choice['resource']['id'])
    need(chosen['version']==choice['resource']['version'],'素材已经更新',409)
    notes,status=seed['books'],seed['bookStatus']
    return {**choice,'terms':seed['terms'],'books':notes,'bookStatus':status,'at':now()},chosen
