"""Short-lived transfers to configured loopback workbenches. Host receipts are explicit."""
from common import *
import ledger
from datetime import timedelta

def init(c):
    c.executescript("""
    create table if not exists transfers(id text primary key,project text,node text,rev int,origin text,desk text,issued text,expires text,record text,version text,receipt text,state text);
    create table if not exists transfers_log(seq integer primary key autoincrement,id text,project text,node text,origin text,state text,note text,at text);
    create table if not exists transfer_meta(id text primary key,target text,signature text,detail text,instance text);
    create index if not exists transfers_node on transfers(project,node);
    create index if not exists transfer_status on transfers_log(id,state,seq);
    create index if not exists transfer_history on transfers_log(project,seq);
    """)
def timeline(c,pid):
    return many(c,"""select l.id,l.node,l.origin,l.state,l.note,l.at,t.desk,t.record,t.version,m.target,m.signature
            from transfers_log as l left join transfers as t on t.id=l.id left join transfer_meta as m on m.id=l.id
            where l.project=? order by l.seq desc limit 300""",(pid,))
def signature(s):
    # The same catalogue version can be tried repeatedly with different local edits.
    return digest([s['resource']['id'],s['resource']['version'],s.get('trialId',s.get('time')),s['epoch'],s.get('patch'),s.get('proof'),s.get('attributes')])
def latest(c,p,n,s):
    if not s:return []
    rows=many(c,"""select t.id,t.origin,t.desk,t.record,t.version,t.state,t.receipt as note,t.expires,
                  m.target,m.detail,m.instance,
                  (select note from transfers_log where id=t.id and state='saved' order by seq desc limit 1) as savedNote,
                  (select note from transfers_log where id=t.id and state='exported' order by seq desc limit 1) as exportNote
                  from transfers t inner join transfer_meta m on t.id=m.id
                  where t.project=? and t.node=? and m.signature=? order by t.rowid desc""",
              (p['id'],n['id'],signature(s)))
    seen=set();out=[]
    for row in rows:
        dest=(row['origin'],row['desk'],row['target'])
        if dest in seen:continue
        if row['state']=='offered' and row['expires']<now():row.update(state='expired',note='这次送回已超时，原工具未确认。')
        seen.add(dest);out.append(row)
    return out
def destinations(c,p,n):
    return {k:latest(c,p,n,n[k]) for k in ('trial','choice')}
def fitting(c,p,n,r,origin):
    if not n.get('parent'):return None
    parent=ledger.node(p,n['parent']);chosen=parent['choice']
    if not chosen or not parent['locked'] or chosen['epoch']!=parent['epoch']:return None
    pr=chosen['resource']
    if not pr['id'].startswith('model:'):return None
    found=next((a for a in latest(c,p,parent,chosen) if a['desk']=='scene' and a['origin']==origin and
                a['state'] in ('preview','applied','exported','saved') and a['instance']),None)
    out=dict(key=pr['id'][6:],name=pr['name'],instance=found['instance'] if found else '')
    for link in load(ROOT/'catalog/fittings.json'):
        if (link['parent'],link['parentVersion'],link['child'],link['childVersion'])==(pr['id'],pr['version'],r['id'],r['version']):
            out['join']=link;break
    return out
def target(d,config):
    origin=d.get('origin')
    need(type(origin)==str and origin in config,'未登记的工作台地址',403)
    desk=key(d.get('desk'))
    need(desk in config[origin],'不支持这个工作台',403)
    return origin,desk
def offer(c,d,collector,config):
    p=ledger.get(c,d.get('project'));n=ledger.node(p,d.get('node'));ledger.revision(p,d)
    origin,desk=target(d,config)
    need(desk in (p['profile']['id'],'canvas','sources'),'请回到与项目相符的工具',409)
    title=string(d.get('target',''),'原工具位置',225,True)
    trial=n['trial'] or n['choice']
    ev=ledger.assess(n,trial)
    need(ev and not ev['stale'] and ev['status']=='ready','先在当前条件下选一个通过硬条件核对的副本')
    r=trial['resource'];rid=r['id'];key_=''
    if desk=='scene':
        if rid.startswith(('model:','kit:')):
            import matcher
            need(matcher.current(c,rid)['version']==r['version'],'目录原件已更新，请重新试用',409)
        if rid.startswith('model:'):key_=rid[6:]
        elif rid.startswith('kit:'):key_='k:'+rid[4:]
        elif rid.startswith('made:') and r.get('media',{}).get('ext')=='glb':
            import matcher
            saved=matcher.current(c,rid,r['version'])
            need(saved==r,'请使用已保存的加工件')
            m=r['media']
            native=m.get('native','')
            if native:
                need(native.startswith('k:') and re.fullmatch(r'k:[a-z0-9_-]+',native),'参数件不正确')
                matcher.current(c,'kit:'+native[2:]);key_=native
            else:
                need(d.get('confirmImport') is True,'请确认把独立副本加入工坊馆藏')
                key_=collector.deliver(r,str(urllib.parse.urlsplit(origin).port))
        elif rid.startswith('bundle:') and r.get('asset',{}).get('kind')=='glb':
            need(d.get('confirmImport') is True,'请确认将独立副本送入工坊的“我的素材”')
            key_=collector.deliver(r,str(urllib.parse.urlsplit(origin).port))
        else:raise Problem('此条目没有可装配的模型，仍可留作本地说明。',422)
    payload=dict(id=uid('x'),project=p['id'],node=n['id'],rev=p['rev'],part=n['name'],projectName=p['title'],profile=p['profile']['id'],desk=desk,
        resourceId=rid,version=r['version'],source=(r['source']+' / '+r['origin']+' @'+r['version'])[:235],name=r['name'][:140],
        body=r['body'],change=trial['patch'],rights=r['rights'],key=key_,at=now(),url=r['url'])
    if desk=='scene':
        payload['parent']=fitting(c,p,n,r,origin)
        if rid.startswith('made:') and r['media'].get('pose'):
            from studio.catalog import params
            payload['placement']=params('place',r['media']['pose'])
        if rid.startswith('made:') and r['media'].get('animated'):payload['animated']=True
    elif rid.startswith('made:') and r.get('media',{}).get('type')=='text':
        from studio import stored
        need(r['media']['chars']<=24000,'当前接收接口最多 24000 字。请按章节处理或直接下载全文。')
        payload['body']=stored(collector.folder,r).decode('utf8')
    if desk=='canvas':payload['branch']=p['id']+'/'+n['id']
    c.execute('insert into transfer_meta values(?,?,?,?,?)',(payload['id'],title,signature(trial),'',''))
    expires=(datetime.now().astimezone()+timedelta(minutes=15)).isoformat(timespec='seconds')
    c.execute("insert into transfers values(?,?,?,?,?,?,?,?,?,?,?,?)",(payload['id'],p['id'],n['id'],p['rev'],origin,desk,now(),expires,rid,r['version'],'','offered'))
    c.execute('insert into transfers_log(id,project,node,origin,state,note,at) values(?,?,?,?,?,?,?)',(payload['id'],p['id'],n['id'],origin,'offered',r['name'],now()))
    return payload
def ack(c,d,config):
    origin,desk=target(d,config)
    x=c.execute('select * from transfers where id=?',(key(d.get('id')),)).fetchone()
    need(x and x['origin']==origin and x['desk']==desk,'该工具未收到此回件',403)
    note=string(d.get('note'),'回执说明',300)
    st=d.get('state')
    actions={
        'offered':('preview','applied','saved','rejected','error'),
        'preview':('applied','saved','exported','undone','rejected','error'),
        'applied':('saved','exported','undone','error'),
        'saved':('exported','undone','error'),
        'exported':('saved','undone','error')}
    need(st in {k for stages in actions.values() for k in stages},'不支持的回执')
    if x['state']==st and x['receipt']==note:return {'received':True}
    need(x['expires']>=now() or x['state']!='offered','交付已过期，请重试',409)
    need(st in actions.get(x['state'],()),'回执状态不一致',409)
    if x['desk']=='scene' and x['state']=='offered' and st=='preview':
        instance=string(d.get('instance',''),'物件编号',128,True)
        detail=string(d.get('detail',''),'试装记录',450,True)
        c.execute('update transfer_meta set instance=?,detail=? where id=?',(instance,detail,x['id']))
    c.execute("update transfers set receipt=?,state=? where id=?",(note,st,x['id']))
    c.execute('insert into transfers_log(id,project,node,origin,state,note,at) values(?,?,?,?,?,?,?)',(x['id'],x['project'],x['node'],origin,st,note,now()))
    return dict(received=True)
