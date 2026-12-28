"""Gap/receipt protocol. A lead, a reviewed record and a user's choice are distinct."""
from common import *
import matcher, sources
from copy import deepcopy
import urllib.request

def fingerprint(p,n):
    return digest([p['id'],n['id'],p['profile']['version'],n['epoch'],n['query'],n['criteria'],n['expand']])
def check(g,p,n):
    need(g and g.get('basis')==fingerprint(p,n),'这个回件属于旧条件，不能送入当前分支。请按新条件重新登记。',409)
def request(p,n,g):
    check(g,p,n)
    terms,aliases=matcher.terms(p['profile'],n['query'],n['expand'])
    return dict(format='creation-gap-1',request=g['id'],project=p['id'],node=n['id'],basis=g['basis'],profile=p['profile']['id'],
      profileVersion=p['profile']['version'],part=n['name'],query=terms,aliases=aliases,requirements=n['criteria'],reason=g['reason'],lookup=g['lookup'],at=g['at'])
def discovery(c,p,n,phrase=''):
    res=matcher.search(c,p['profile'],n,q=phrase or n['query'],stream='leads',limit=12,expand=n['expand'])
    return dict(at=now(),terms=res['query'],aliases=res['expanded'],scanned=res['scanned'],count=res['count'],items=[z['resource'] for z in res['items']])
def open_gap(c,p,n,d):
    reason=string(d.get('why'),'未采用原因',600)
    need(not any(g['basis']==fingerprint(p,n) and g['state'] not in ('closed','withdrawn') for g in n['gaps']),'这组条件已登记缺口，可在原单继续找件',409)
    lookup=matcher.search(c,p['profile'],n,role=d.get('role','素材'),limit=3,expand=n['expand'])
    rec=dict(scanned=lookup['scanned'],matches=lookup['count'],status=lookup['groups'],role=d.get('role','素材'),checked=now(),
             sources=[{'name':s['name'],'status':s['status'],'version':s['version']} for s in sources.listing(c) if s['scope'] in ('*',p['profile']['id']) and s['stream']=='local'])
    g=dict(id=uid('g'),basis=fingerprint(p,n),state='open',at=now(),reason=reason,lookup=rec,discovery=discovery(c,p,n),log=[],returns=[])
    g['log'].append(dict(at=now(),action='本地查库后登记，已检索情报快照',note=reason))
    n['gaps'].append(g)
    return g
def find(n,id_):
    return next((g for g in n['gaps'] if g['id']==id_),None)
def log(g,state,action,note=''):
    if state: g['state']=state
    g['log'].append(dict(at=now(),action=action,note=note))
def normalize(p,x,source='本地录入'):
    need(type(x)==dict,'需要资源对象')
    name=string(x.get('name'),'资源标题',130)
    roles=strings(x.get('roles',['素材']),5,10)
    need(all(t in ROLES for t in roles),'角色不正确')
    rights=string(x.get('rights'),'使用依据',200)
    need(clean(rights) not in ('待核','未知','不详','?','unknown','无','待定','未核','未确认','不清楚'),'先核实允许本地使用的依据')
    origin=string(x.get('origin'),'来源或作者',240)
    url=string(x.get('url',''),'链接',1200,True)
    need(not url or link(url),'链接只接受网页地址')
    body=string(x.get('body'),'可复用内容',20000)
    tags=strings(x.get('tags',[]),32,80,True)
    attrs=x.get('attrs',{})
    need(type(attrs)==dict and all(k in p['fields'] for k in attrs),'属性不属于当前配置')
    meta={k:string(a,'属性值',100) for k,a in attrs.items()}
    proof=string(x.get('proof',''),'验证说明',400,True)
    data=dict(name=name,scope=p['id'],body=body,origin=origin,url=url,rights=rights,roles=roles,attrs=meta,tags=tags,proof=proof,access='本地')
    return record(**data,source=source,id='item:'+digest(data)[:32],stamp=digest(body.encode('utf8')))
def safe_bundle(ticket,item):
    return dict(format='creation-return-1',request=ticket['request'],basis=ticket['basis'],project=ticket['project'],node=ticket['node'],
       component=item,sha256=digest(item))
def stage(p,n,g,d):
    check(g,p,n)
    need(g['state'] in ('open','reopened'),'请先处理现有回件',409)
    raw=d.get('bundle')
    if raw is not None:
        need(type(raw)==dict and raw.get('format')=='creation-return-1','回件格式不正确')
        ticket=request(p,n,g)
        need(all(raw.get(k)==ticket[k] for k in ('request','project','node','basis')),'回件不属于该项目、节点或条件版本',409)
        x=raw.get('component')
        need(raw.get('sha256')==digest(x),'回件内容与摘要不一致',422)
    else: x=d.get('resource')
    r=normalize(p['profile'],x,'验收回件')
    need(r['proof'],'回件需要提供检查依据，不能直接使用搜索标题')
    need(not any(r['id']==prev['id'] and prev['status']=='rejected' for prev in g['returns']),'同一版本曾被退回，修改后再送审')
    g['pending']=r
    log(g,'staged','完整性与字段已核对，等待本地验收',r['name'])
def approve(c,p,n,g,d):
    check(g,p,n)
    need(g['state']=='staged','当前没有待验收内容',409)
    need(d.get('review') is True,'请核实内容、来源与本地使用范围')
    note=string(d.get('why'),'验收说明',500)
    r=g['pending']
    need(d.get('version')==r['version'],'待审版本变化，请重新检查',409)
    ev=matcher.evaluate(r,n)
    need(ev['status']=='ready','硬条件有冲突或缺证，请退回补齐后再验收',422)
    row=c.execute("select payload from entries where id=? and stream='local'",(r['id'],)).fetchone()
    if r['id'].startswith(('model:','kit:')):
        need(row,'目录中的原件已移除，请退回候选',409)
    if row:
        prev=json.loads(row[0]); need(prev['version']==r['version'],'已有标识对应另一份内容',409)
        r=prev
    else: sources.write(c,r)
    g.pop('pending')
    g['returned']=r
    g['returns'].append(dict(id=r['id'],version=r['version'],name=r['name'],status='accepted',at=now()))
    log(g,'returned','已复用已有条目' if row else '验收通过，已入本地库，等待原节点试用',note)
def reject(g,why):
    need(g['state'] in ('staged','returned','trial'),'此状态不可退回')
    r=g.pop('pending',None) or g.pop('returned',None)
    g['returns'].append(dict(id=r['id'],version=r['version'],name=r['name'],status='rejected',at=now()))
    log(g,'open','退回本次候选',why)

# Trusted, read-only pack feeds. Exact endpoints and hashes are local operator settings.
# There is no user-supplied URL fetching and no code execution.
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kw): return None
def pull(url,expected,allow_loopback=False):
    u=urllib.parse.urlsplit(url)
    need(link(url) and (u.scheme=='https' or (allow_loopback and u.hostname=='127.0.0.1')),'仅接受已登记的 HTTPS 采集源')
    need(re.fullmatch('[a-f0-9]{64}',expected or ''),'源没有固定摘要')
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    with opener.open(url,timeout=8) as resp:
        raw=resp.read(1000001)
        need(resp.status==200 and len(raw)<=1000000 and digest(raw)==expected,'来源大小或哈希不符')
    return json.loads(raw.decode('utf-8-sig'))
def collect(p,n,g,provider,allow_loopback=False):
    """Automatic discovery/filter/download to quarantine, never auto-approve."""
    check(g,p,n)
    need(g['state'] in ('open','reopened'),'已有回件，请先处理')
    manifest=pull(provider['url'],provider['sha256'],allow_loopback)
    need(isinstance(manifest,dict) and manifest.get('format')=='creation-feed-1' and type(manifest.get('items'))==list and len(manifest['items'])<=500,'采集索引无效')
    a,b=matcher.terms(p['profile'],n['query'],n['expand'])
    tokens=[(x,4) for x in a]+[(x,1) for x in b]
    shortlist=[]
    for i,item in enumerate(manifest['items']):
        if not isinstance(item,dict) or item.get('scope')!=p['profile']['id'] or item.get('rights') not in provider['rights']: continue
        relevance,hits=matcher.find_terms(tokens,[(clean(item.get('name')),24),(clean(item.get('tags')),14)])
        if relevance and item.get('url') in provider['files'] and provider['files'][item['url']]==item.get('sha256'):
            shortlist.append((-relevance,i,item))
    for _,i,item in sorted(shortlist)[:4]:
        try:
            raw=pull(item['url'],item['sha256'],allow_loopback)
            r=normalize(p['profile'],raw,'验收回件')
            need(r['rights']==item['rights'] and r['name']==item['name'] and matcher.find_terms(tokens,matcher.new_index(r))[0] and matcher.evaluate(r,n)['status']=='ready','实际内容不合格')
            stage(p,n,g,dict(bundle=safe_bundle(request(p,n,g),raw)))
            log(g,None,'采集包已下载并通过摘要、条件和许可清单检查',provider['name']+' · '+item['sha256'])
            return
        except (ValueError,Problem,KeyError,OSError,TypeError):
            continue
    raise Problem('已筛查该源，未发现满足来源、许可、完整性和硬条件的内容',422)
