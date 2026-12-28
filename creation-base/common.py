"""Shared validation, storage and value types. No host applications belong here."""
from pathlib import Path
from datetime import datetime
import hashlib, json, os, re, sqlite3, uuid, unicodedata, urllib.parse

ROOT = Path(__file__).resolve().parent
VERSION = '0.3.0'
ROLES = ('参考','规范','素材','工具','工作流')
ACCESS = ('可用','本地','仅线索')
MODES = ('must','prefer','any','unknown')
def now(): return datetime.now().astimezone().isoformat(timespec='seconds')
def uid(prefix=''): return prefix+uuid.uuid4().hex[:16]
def digest(x): return hashlib.sha256(x if isinstance(x,bytes) else dump(x).encode()).hexdigest()
def dump(x): return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
def load(path): return json.loads(Path(path).read_text('utf-8-sig'))
def clean(t): return ' '.join(unicodedata.normalize('NFKC',str(t or '')).casefold().split())
def many(c,s,params=()): return [dict(row) for row in c.execute(s,params)]
def decode(rows): return [json.loads(row[0]) for row in rows]
def database(path):
    c=sqlite3.connect(path,timeout=12)
    c.row_factory=sqlite3.Row
    c.execute('pragma foreign_keys=on')
    c.execute('pragma busy_timeout=12000')
    return c
def read_db(path):
    c=sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True,timeout=3)
    c.row_factory=sqlite3.Row
    c.execute('pragma query_only=on')
    return c
class Problem(Exception):
    def __init__(self,msg,status=400):
        super().__init__(msg); self.status=status
def need(ok,msg='参数不正确',status=400):
    if not ok: raise Problem(msg,status)
def string(x,title='内容',limit=200,optional=False):
    need(isinstance(x,str) and (optional or x.strip()) and len(x)<=limit and not re.search(r'[\0-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]', x),f'{title}需为{"不超过" if optional else "1 至 "}{limit} 字的文本')
    return x.strip()
def key(x):
    need(isinstance(x,str) and re.fullmatch('[a-z][a-z0-9_-]{0,47}',x),'标识须以小写英文字母开头，仅用小写字母、数字、短线或下划线')
    return x
def strings(xs,size=30,limit=80,empty=False):
    need(isinstance(xs,list) and (empty or len(xs)>0) and len(xs)<=size,'列表项数超出范围')
    return list(dict.fromkeys(string(t,limit=limit) for t in xs))
def link(v):
    if not isinstance(v,str) or len(v)>1400 or any(ord(c)<33 for c in v): return ''
    try:
        u=urllib.parse.urlsplit(v)
        return v if u.scheme in ('https','http') and u.hostname and not u.username and not u.password else ''
    except ValueError: return ''
def profile(x):
    need(type(x)==dict and x.get('format')=='creation-profile-1','缺少 creation-profile-1 格式标识')
    p=dict(format=x['format'],id=key(x.get('id')),name=string(x.get('name'),'领域名',36),example=string(x.get('example'),'示例',180),
           levels=strings(x.get('levels'),8,20),fields={},synonyms={},patterns=[],guide=string(x.get('guide'),'入门指南',400),
           desk=x.get('desk','共用'))
    need(p['desk'] in ('共用','编程','写作'),'来源板归属无效')
    fields=x.get('fields',{})
    need(type(fields)==dict and len(fields)<=18,'最多 18 个属性')
    for k,f in fields.items():
        need(type(f)==dict)
        p['fields'][key(k)]=dict(label=string(f.get('label'),'条件名',24),choices=strings(f.get('choices',[]),20,60,True),hint=string(f.get('hint',''),'提示',180,True),unit=string(f.get('unit',''),'单位',18,True))
    syn=x.get('synonyms',{})
    need(type(syn)==dict and len(syn)<=150,'领域词表无效')
    for k,v in syn.items(): p['synonyms'][string(k,limit=60)]=strings(v,16,60,True)
    patterns=x.get('patterns',[])
    need(type(patterns)==list and len(patterns)<=80,'需求模板无效')
    for f in patterns:
        need(type(f)==dict)
        p['patterns'].append(dict(match=strings(f.get('match'),16,60),query=string(f.get('query'),'搜索词',100),parts=strings(f.get('parts',[]),14,80,True),guide=string(f.get('guide',''),'指引',300,True)))
    p['version']=digest(p)[:12]
    return p
def record(**args):
    r=dict(roles=['素材'],attrs={},tags=[],source='本地',origin='',body='',url='',access='本地',scope='*',level='',proof='',cost=1,stamp='',rights='',parents=[])
    r.update(args)
    for k in ['name','id','source','origin','body','level','proof','rights']:
        r[k]=str(r.get(k) or '').strip()[:(24000 if k=='body' else 500)]
    need(r['name'] and r['id'] and r['source'],'来源、标题和标识不能为空')
    need(r['access'] in ACCESS and r['roles'] and all(a in ROLES for a in r['roles']),'角色或使用范围未知')
    r['url']=link(r['url'])
    r['tags']=list(dict.fromkeys(str(s).strip()[:100] for s in r['tags'] if s))[:40]
    r['attrs']={k:str(v).strip()[:240] for k,v in r['attrs'].items() if v is not None and str(v).strip()}
    r['version']=digest({k:v for k,v in r.items() if k!='version'})[:16]
    return r

