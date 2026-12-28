"""State transitions. Every command is a single SQLite transaction guarded by project revision."""
from common import *
from copy import deepcopy
from contextlib import closing,contextmanager
import sources, matcher, intake, evidence

LABEL={'incubate':'选择创意方向','new':'建立项目','edit':'更新查询和要求','split':'拆分分支','pin':'修改对比清单','decline':'记录不适用原因','restore':'恢复候选',
       'trial':'放入试用副本','adjust':'保存局部改法','cancel':'退出试用','adopt':'采纳当前版本','lock':'切换保留状态','undo':'撤销本枝操作',
       'gap':'登记缺口并查情报','discover':'重查线索','stage':'送入待审区','approve':'验收入本地库','reject':'退回回件','returned':'送到原分支试用',
       'withdraw':'撤回缺口','publish':'留作复用条目','collect':'查找并下载受信包','reopen':'重开缺口','custom':'新建定制副本','guide':'调整学习提示'}
REVERSIBLE={'incubate','edit','trial','pin','decline','restore','adjust','adopt','lock','cancel','custom','returned'}
def init(c):
    sources.init(c)
    c.executescript("""
    create table if not exists profiles(id text primary key,payload text);
    create table if not exists projects(id text primary key,title text,profile text,rev int,at text,doc text);
    create table if not exists events(seq integer primary key autoincrement,project text,node text,revision int,action text,at text,detail text,unique(project,revision));
    create table if not exists undo(seq integer primary key autoincrement,project text,node text,op text,payload text);
    create index if not exists by_undo on undo(project,node);
    create table if not exists idempotence(project text,token text,request text,node text,at_revision int,primary key(project,token));
    create table if not exists sticky(paper text primary key,note text,at text);
    pragma user_version=1;
    """)
def get_profile(c,k):
    row=c.execute('select payload from profiles where id=?',(key(k),)).fetchone()
    need(row,'没有此领域配置',404)
    return json.loads(row[0])
def get(c,id_):
    need(type(id_)==str,'缺少项目标识')
    row=c.execute('select doc from projects where id=?',(id_,)).fetchone()
    need(row,'项目不存在',404)
    return json.loads(row[0])
def node(p,id_):
    n=p['nodes'].get(id_) if type(id_)==str else None
    need(n,'找不到项目分支',404);return n
def make_node(p,title,parent=None,q=None):
    framing=matcher.frame(p['profile'],title)
    n=dict(id=uid('n'),parent=parent,name=title,query=q or framing['query'],criteria={},expand=True,epoch=uid('e'),locked=False,
         trial=None,choice=None,pins=[],rejected={},gaps=[],depth=(node(p,parent)['depth']+1 if parent else 0),steps=0)
    p['nodes'][n['id']]=n
    return n
def store_project(c,p,n,op,info):
    p.update(rev=p['rev']+1,updated=now())
    raw=dump(p)
    need(len(raw.encode('utf8'))<=10_000_000,'项目达到单库容量上限，请先导出或另建项目',413)
    c.execute('insert or replace into projects values(?,?,?,?,?,?)',(p['id'],p['title'],p['profile']['id'],p['rev'],p['updated'],raw))
    c.execute('insert into events(project,node,revision,action,at,detail) values(?,?,?,?,?,?)',(p['id'],n['id'],p['rev'],op,p['updated'],dump(info)))
def new(c,d):
    prof=get_profile(c,d.get('profile'))
    title=string(d.get('idea'),'想法',180)
    p=dict(id=uid('p'),title=title,profile=prof,nodes={},rev=0,created=now(),guide=True)
    n=make_node(p,title,q=string(d.get('query',''),'检索词',160,True))
    if d.get('direction'):
        import incubate
        brief,resource=incubate.select(c,prof,d)
        n.update(concept=brief,query=brief['query'],pins=[selected(resource)])
    p['root']=n['id']
    store_project(c,p,n,'new',dict(idea=title,query=n['query'],profile=prof['version']))
    return p,n
def history(c,pid,limit=200):
    return [dict(**dict(z),label=LABEL.get(z['action'],z['action']),info=json.loads(z['detail'])) for z in c.execute(
      'select node,revision,action,at,detail from events where project=? order by revision desc limit ?',(pid,limit))]
def revision(p,d):
    need(type(d.get('rev'))==int and d.get('rev')==p['rev'],'页面版本过旧，已保留新改动。请刷新后再操作。',409)
def begin_trial(p,n,r,gap=None):
    need(r['scope'] in ('*',p['profile']['id']),'不同领域的素材需要先重新归类')
    need(r['access']!='仅线索','线索尚未核实，不能直接采用')
    need(not n['trial'],'已有试用副本。请先采纳或退出。',409)
    n['trial']=dict(trialId=uid('t'),resource=r,patch='',attributes={},proof='',gap=gap,epoch=n['epoch'],time=now())
def assess(n,s):
    if not s:return None
    return {**matcher.evaluate(s['resource'],n,s.get('attributes')),'stale':s['epoch']!=n['epoch']}
def selected(r):
    return dict(id=r['id'],version=r['version'],name=r['name'])
def resolve(c,n,d):
    r=matcher.current(c,d.get('id'))
    need(d.get('version')==r['version'],'资源版本已变化，请重新查看',409);return r
def undo_snapshot(n):
    fields=['query','criteria','expand','epoch','locked','trial','choice','pins','rejected']
    return dict(core={k:deepcopy(n.get(k)) for k in fields+['concept']},gapStates={g['id']:g['state'] for g in n['gaps']})
def revert(c,p,n):
    old=c.execute('select * from undo where project=? and node=? order by seq desc limit 1',(p['id'],n['id'])).fetchone()
    need(old,'此分支没有可撤销的工作副本变动')
    doc=json.loads(old['payload']);n.update(doc['core'])
    for g in n['gaps']:
        prior=doc['gapStates'].get(g['id'])
        if prior and prior!=g['state']: intake.log(g,prior,'撤销分支操作',LABEL[old['op']])
    c.execute('delete from undo where seq=?',(old['seq'],))
    return {'reverted':LABEL[old['op']]}
def command(c,d,feeds=None):
    op=d.get('action')
    need(type(op)==str and op in LABEL and op!='new','不支持的操作')
    p=get(c,d.get('project'));n=node(p,d.get('node'))
    token=string(d.get('token',''),'请求标识',100,True)
    if token:
        seen=c.execute('select * from idempotence where project=? and token=?',(p['id'],token)).fetchone()
        if seen:
            need(seen['request']==digest(d),'同一请求标识用于不同操作',409)
            return p,node(p,seen['node'])
    revision(p,d)
    if n['locked']:
        need(op in {'split','lock','guide','pin','undo','publish'},'已保留本节点。请先解除保留，或只修改下级。',409)
    before=undo_snapshot(n) if op in REVERSIBLE else None
    info={}; next_=n; prof=p['profile']
    if op=='incubate':
        import incubate
        need(not n['trial'],'请先采纳或退出当前试用。')
        brief,resource=incubate.select(c,prof,d,n)
        pins=[s for s in n['pins'] if s['id']!=resource['id']]
        need(len(pins)<5,'请先移出一个对比项，给新方向留位置。')
        n.update(concept=brief,query=brief['query'],pins=[selected(resource),*pins],epoch=uid('e'))
        info=dict(query=n['query'],resource=selected(resource),direction=brief['key'])
    elif op=='guide':
        p['guide']=not p['guide']
    elif op=='split':
        names=strings(d.get('parts'),14,80)
        need(n['depth']<15 and len(p['nodes'])+len(names)<=150,'分支过深或数量超过 150')
        existing={clean(z['name']) for z in p['nodes'].values() if z['parent']==n['id']}
        need(len({clean(t) for t in names})==len(names) and all(clean(t) not in existing for t in names),'已存在同名分支，请打开原分支或换一个名称')
        children=[make_node(p,t,n['id']) for t in names]
        next_=children[0];info=dict(parts=names,children=[z['id'] for z in children],why=string(d.get('why',''),'拆分理由',300,True))
    elif op=='edit':
        need(not n['trial'],'请先采纳或退出试用，再改条件。')
        q=string(d.get('query',n['query']),'检索词',160)
        crit=matcher.requirements(prof,d.get('criteria',n['criteria']))
        ex=d.get('expand',n['expand']);need(type(ex)==bool)
        if (q,crit,ex)==(n['query'],n['criteria'],n['expand']): return p,n
        n.update(query=q,criteria=crit,expand=ex,epoch=uid('e'))
        info=dict(query=q,criteria=crit,expand=ex)
    elif op=='lock':
        n['locked']=not n['locked'];info={'locked':n['locked']}
    elif op=='undo':
        info=revert(c,p,n)
    elif op in ('pin','decline','restore','trial'):
        rid=d.get('id')
        if op=='pin' and any(a['id']==rid for a in n['pins']):
            n['pins']=[a for a in n['pins'] if a['id']!=rid];info=dict(removed=rid)
        elif op=='restore':
            need(rid in n['rejected'],'未找到该否决记录')
            n['rejected'].pop(rid);info=dict(restored=rid)
        else:
            r=resolve(c,n,d);info=selected(r)
            need(r['scope'] in ('*',prof['id']),'不属于当前领域')
            if op=='pin':
                need(len(n['pins'])<5,'最多同时对比 5 项')
                n['pins'].append(info)
            if op=='decline':
                info['why']=string(d.get('why'),'不适用原因',400)
                n['rejected'][r['id']]=info
            if op=='trial':
                need(n['rejected'].get(rid,{}).get('version')!=r['version'],'该版本已否决，请先恢复')
                if n.get('trial') and d.get('usingCopy') is True:
                    previous=n['trial'];original=previous['resource'];m=r.get('media',{})
                    need(r['id'].startswith('made:') and m.get('originId')==original['id'] and m.get('originVersion')==original['version'],'当前试用已变化，请先退出试用。',409)
                    need(not previous.get('gap'),'请先完成收件单的采纳或退出，再试用独立副本。')
                    n['trial']=None
                begin_trial(p,n,r)
    elif op=='custom':
        r=intake.normalize(prof,d.get('resource'),'本次定制')
        begin_trial(p,n,r);info=selected(r)
    elif op in ('adjust','adopt','cancel'):
        s=n.get('trial');need(s,'请先选择候选并试用')
        g=intake.find(n,s.get('gap'))
        info=selected(s['resource'])
        if op=='adjust':
            attrs=d.get('attributes',{})
            need(type(attrs)==dict and all(k in prof['fields'] for k in attrs),'属性不在当前配置')
            proof=string(d.get('proof',''),'核对方式',400,not attrs)
            s.update(patch=string(d.get('patch',''),'本地改法',20000,True),attributes={k:string(v,'实测值',100) for k,v in attrs.items()},proof=proof)
            info.update(patch=s['patch'][:500],proof=proof,attributes=s['attributes'])
        elif op=='cancel':
            if g: intake.log(g,'returned','取消试用，保留回件')
            n['trial']=None
        else:
            ev=assess(n,s)
            need(not ev['stale'] and ev['status']=='ready','必须项冲突、缺证或条件已变。请补充局部验证，或退出副本再改要求。',422)
            s.update(why=string(d.get('why'),'采用理由',500),chosen=now(),evaluation=ev,criteria=deepcopy(n['criteria']))
            info.update(why=s['why'],evaluation=ev,patch=s['patch'][:500])
            n['choice']=s; n['trial']=None
            if g: intake.log(g,'closed','原节点已采纳',s['why'])
    elif op=='publish':
        s=n.get('choice')
        need(s and s['epoch']==n['epoch'],'先采纳当前版本，再整理复用条目')
        r=intake.normalize(prof,d.get('resource'),'经验整理')
        need(d.get('review') is True and r['proof'],'请补充适用条件与反例，并确认整理')
        need(not c.execute('select 1 from entries where id=?',(r['id'],)).fetchone(),'相同内容已经留存',409)
        r=record(**{**r,'parents':[p['id'],n['id'],s['resource']['id'],s['resource']['version']]})
        sources.write(c,r);info=selected(r)
    elif op=='gap':
        g=intake.open_gap(c,p,n,d)
        info=dict(gap=g['id'],reason=g['reason'],lookup=g['lookup'],leads=g['discovery']['count'])
    else:
        g=intake.find(n,d.get('gap'))
        need(g,'该分支没有此缺口',404)
        if op!='withdraw': intake.check(g,p,n)
        if op=='discover':
            need(g['state'] in ('open','reopened'),'已有回件或此单已结束')
            phrase=string(d.get('q',''),'检索词',160,True)
            g['discovery']=intake.discovery(c,p,n,phrase)
            intake.log(g,None,'重新检索情报',phrase)
        elif op=='stage' and d.get('catalogId'):
            need(prof['id']=='scene' and g['state'] in ('open','reopened'),'需要一个待查的场景缺口',409)
            r=matcher.current(c,d['catalogId'])
            need(r['scope']=='scene' and r['id'].startswith(('model:','kit:')),'请选择已登记的场景资源')
            need(r['version']==d.get('version'),'目录版本已更新，请重新选择',409)
            need(not any(x['status']=='rejected' and x['id']==r['id'] and x['version']==r['version'] for x in g['returns']),'这一版本已退回，请更换候选',409)
            g['pending']=r
            intake.log(g,'staged','从场景目录送回，等待验收',r['name'])
        elif op=='stage': intake.stage(p,n,g,d)
        elif op=='collect':
            feed=next((x for x in (feeds or []) if x['name']==d.get('provider')),None)
            need(feed,'未配置该采集源')
            intake.collect(p,n,g,feed)
        elif op=='approve': intake.approve(c,p,n,g,d)
        elif op=='reject':
            if g['state']=='trial':n['trial']=None
            intake.reject(g,string(d.get('why'),'退回理由',500))
        elif op=='returned':
            need(g['state']=='returned','请先验收回件')
            if g['returned']['id'].startswith(('model:','kit:')):
                need(matcher.current(c,g['returned']['id'])['version']==g['returned']['version'],'目录版本已更新，请退回后重新选择',409)
            begin_trial(p,n,g['returned'],g['id']);intake.log(g,'trial','在原节点新建试用副本')
        elif op=='withdraw':
            need(g['state'] not in ('closed','withdrawn','trial'),'结束或退出当前试用后再操作')
            intake.log(g,'withdrawn','撤回需求',string(d.get('why'),'撤回原因',500))
        elif op=='reopen':
            need(g['state'] in ('withdrawn','closed'),'只可重开已结束的单据')
            need(not any(h['id']!=g['id'] and h['basis']==g['basis'] and h['state'] not in ('closed','withdrawn') for h in n['gaps']),'已有进行中的同条件缺口')
            g.pop('pending',None);g.pop('returned',None)
            intake.log(g,'reopened','重开，已采用内容不变',string(d.get('why'),'重开理由',500))
        else: raise Problem('未知操作')
        info=dict(gap=g['id'],state=g['state'],note=g['log'][-1]['note'])
    if before:
        c.execute('insert into undo(project,node,op,payload) values(?,?,?,?)',(p['id'],n['id'],op,dump(before)))
        c.execute('delete from undo where project=? and node=? and seq not in (select seq from undo where project=? and node=? order by seq desc limit 40)',(p['id'],n['id'],p['id'],n['id']))
        n['steps']=min(40,n['steps']+1)
    elif op=='undo': n['steps']=max(0,n['steps']-1)
    elif op not in ('split','guide','publish'):
        # Receipt transitions are explicit. Don't rewind an independent acceptance with a local undo.
        c.execute('delete from undo where project=? and node=?',(p['id'],n['id']))
        n['steps']=0
    store_project(c,p,n,op,info)
    if token: c.execute('insert into idempotence values(?,?,?,?,?)',(p['id'],token,digest(d),next_['id'],p['rev']))
    return p,next_
