"""Read adapters. Source configuration is installed locally, never supplied by the web client."""
from common import *
from contextlib import closing
import urllib.request
import evidence

def fetch_local(endpoint,max_size=25_000_000):
    u=urllib.parse.urlsplit(endpoint)
    need(u.scheme=='http' and u.hostname=='127.0.0.1' and not u.username)
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*a,**kw): return None
    with urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect).open(endpoint,timeout=6) as res:
        data=res.read(max_size+1)
        need(len(data)<=max_size)
        return json.loads(data)
def catalog_allowed(store,conf):
    if not conf:return False
    endpoint=conf.get('endpoint','')
    return endpoint in ('http://127.0.0.1:5181/api/catalog','http://127.0.0.1:5182/api/catalog') or (
        os.getenv('DODE_RUNTIME') and endpoint=='http://127.0.0.1:'+os.environ['STUDIO_PORT']+'/api/catalog'
        and 'scene' in store.hosts.get(endpoint.removesuffix('/api/catalog'),[]))

def models(s):
    raw=load(s['file']) if s.get('file') else fetch_local(s['endpoint'])
    proofs={r['name']:r for r in s.get('proofs',[])}
    for m in raw['items']:
        attrs={'format':m.get('kind'),'license':m.get('license'),'family':m.get('family'),'series':m.get('series')}
        extra=proofs.get(m['name'])
        proof='目录字段 · 尚未做实物验收'
        if extra and m.get('path'):
            path=Path(m['path'])
            if path.is_relative_to(Path(s['allowedRoot'])) and path.is_file() and path.stat().st_size==extra['bytes'] and path.stat().st_size<10_000_000 and digest(path.read_bytes())==extra['hash']:
                attrs['animation']='有' if extra['animations'] else '无'
                proof='原件 SHA-256 '+extra['hash']+' · glTF Validator 检查，内置动画 '+str(extra['animations'])+'，警告 '+str(extra['numWarnings'])+'。未测机构运动。'
        tags=[m.get('en'),m.get('series'),m.get('cat'),*(m.get('tags') or [])]
        if m.get('no'): tags.append(str(m['no']))
        yield record(id='model:'+m['key'],scope=s['scope'],name=m['name'],source=s['name'],origin=m['key'],tags=tags,access='本地',
             rights=m.get('license') or '原馆待核',body=m.get('desc',''),level=m.get('family',''),proof=proof,attrs=attrs,
             stamp=str(m.get('revision',raw.get('revision',''))),parents=[m['group']] if m.get('group') else [])
def kit(s):
    js=Path(s['path']).read_text('utf8').split('export const recipes=[')[1].split('].map')[0]
    for k,title,tags in re.findall(r"\['([^']+)','([^']+)','([^']+)',[\d.]+\]",js):
        yield record(id='kit:'+k,scope=s['scope'],name=title,source=s['name'],origin='recipes/'+k,
         tags=tags.split(),body='工坊内置参数构件，可在原工具内调整。',proof='来自内置 recipes 清单',rights='本机工程',attrs={'format':'参数件'},level='kit')
def flows(s):
    src=fetch_local(s['endpoint'])
    need(src.get('connected'),'原库未连接')
    for f in src['items']:
        yield record(id='flow:'+f['id'],scope=s['scope'],name=f['name'],roles=['工作流','参考'],source=s['name'],origin=f['id'],stamp=str(f['stamp']),body='原流程只读索引。打开或修改需回到原项目。',rights='本机条目',access='仅线索')
def research(s):
    with closing(read_db(s['path'])) as db:
        if s['kind']=='radar':
            sql='select uid id,coalesce(nullif(title_zh,""),title) title,link url,source_name owner,tags keywords,fetched_at stamp from articles'
        else:
            sql='select id,title,url,source_name owner,topics keywords,fetched_at stamp from research_items'
        for f in db.execute(sql):
            try: tags=json.loads(f['keywords'] or '[]')
            except Exception: tags=[]
            yield record(id=s['kind']+':'+str(f['id']),name=f['title'],roles=['参考'],tags=tags if isinstance(tags,list) else [],
                source=s['name'],origin=f['owner'],url=f['url'],access='仅线索',rights='原文权属待核',proof='仅索引标题和链接，未取原文',stamp=str(f['stamp']))
def providers(s):
    for k,d in load(s['path']).items():
        yield record(id='external:'+k,scope=s['scope'],name=d['name'],source=s['name'],origin=k,access='仅线索',
                     rights='待核来源及文件许可',tags=d.get('tags',[])+d.get('categories',[]),roles=['素材','参考'],
                     url='https://polyhaven.com/a/'+urllib.parse.quote(k,safe=''),proof='采集系统的已有发现缓存，仅元数据，未下载')
ADAPTERS={'models':models,'kit':kit,'flows':flows,'research':research,'radar':research,'polyhaven':providers}

def init(c):
    c.executescript("""
    create table if not exists sources(name text primary key,kind text,stream text,count int,at text,status text,version text,scope text);
    create table if not exists entries(id text primary key,source text,stream text,scope text,version text,payload text);
    create index if not exists by_source on entries(source);
    create index if not exists by_stream on entries(stream,scope);
    create table if not exists snapshots(id text,version text,payload text,primary key(id,version));
    """)
def write(c,r,stream='local'):
    raw=dump(r)
    c.execute('insert or ignore into snapshots values(?,?,?)',(r['id'],r['version'],raw))
    c.execute('insert or replace into entries values(?,?,?,?,?,?)',(r['id'],r['source'],stream,r['scope'],r['version'],raw))
def refresh(c,base,conf=None,only=None):
    seq=[dict(kind='notes',name='论文库'),dict(kind='starter',name='内置方法')]
    if conf and Path(conf).is_file():seq+=load(conf)
    from studio import catalog as processing
    seq+=[dict(name=label,kind=k) for k,(label,fn) in processing.ADAPTERS.items()]
    for file in sorted((ROOT/'catalog/round').glob('*.json')):
        spec=load(file)
        if spec.get('format')=='collection-1':
            if spec.get('bundled') and not (Path(base)/'bundles').is_dir():continue
            seq.append(dict(kind='collection',name=spec['name'],stream=spec.get('stream','local'),spec=spec))
    report=[]
    for s in seq:
        kind,name,stream,scope=s['kind'],s['name'],s.get('stream','local'),s.get('scope','*')
        if only and name!=only: continue
        try:
            if kind=='notes': data=list(evidence.as_records(base/'evidence.sqlite'))
            elif kind=='starter': data=[record(**r,source=name) for r in load(ROOT/'catalog/resources.json')]
            elif kind in processing.ADAPTERS:data=list(processing.ADAPTERS[kind][1](name))
            elif kind=='collection':
                data=[record(**{**entry,'source':name}) for entry in s['spec']['items']]
                for z in data:
                    if z['id'].startswith('bundle:'):
                        sha=z['asset']['sha'];need(z['id']=='bundle:'+sha and re.fullmatch(r'[a-f0-9]{64}',sha))
                        need(digest((Path(base)/'bundles'/sha/'model.glb').read_bytes())==sha,'未找到验收模型')
            else: data=list(ADAPTERS[kind](s))
            need((data or kind=='radar') and len(data)==len(set(r['id'] for r in data)),'来源为空或标识重复')
            ver=digest([(r['id'],r['version']) for r in data])[:16]
            c.execute('savepoint refresh_one')
            c.execute('delete from entries where source=?',(name,))
            for r in data:
                need(r['source']==name)
                write(c,r,stream)
            c.execute('insert or replace into sources values(?,?,?,?,?,?,?,?)',(name,kind,stream,len(data),now(),'已索引',ver,scope))
            c.execute('release refresh_one')
            report.append([name,len(data),'已索引'])
        except Exception as ex:
            if c.in_transaction:
                try: c.execute('rollback to refresh_one'); c.execute('release refresh_one')
                except sqlite3.Error: pass
            n=c.execute('select count(*) from entries where source=?',(name,)).fetchone()[0]
            state=('沿用快照' if n else '不可用')+' · '+type(ex).__name__
            c.execute("""insert into sources values(?,?,?,?,?,?,?,?) on conflict(name) do update set status=excluded.status""",(name,kind,stream,n,now(),state,'',scope))
            report.append([name,n,state])
    return report
def listing(c):
    data=many(c,'select * from sources order by stream,name')
    for r in many(c,'select source name,stream,count(*) count from entries where source not in (select name from sources) group by source,stream'):
        data.append({**r,'kind':'user','status':'本地更新','scope':'*','at':'','version':''})
    return data
def weave(p,field=None):
    items=[]
    for n in p['nodes'].values():
        if not n.get('choice') or field and n['id']!=field: continue
        s=n['choice'];r=s['resource']
        body='\n'.join(z for z in (p['title'],n['name'],r['name'],r['body'],s.get('patch'),s.get('why'),r.get('url'),r.get('rights')) if z)
        items.append(dict(id='creation-'+p['id']+'-'+n['id'],name=(n['name']+' · '+r['name'])[:160],
             enabled=True,priority=2,rev=p['rev'],version=0,desk=p['profile']['desk'],origin=(r['source']+' / '+r['origin']+' @'+r['version'])[:250],body=body[:100000]))
    need(items,'请先采纳一个方案')
    return {'format':'weave-sources-1','items':items}
