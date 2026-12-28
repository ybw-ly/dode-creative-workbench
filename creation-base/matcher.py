"""Pure domain-agnostic retrieval and evaluation functions."""
from common import *
from functools import lru_cache
from decimal import Decimal,InvalidOperation

@lru_cache(1)
def _opening_terms():
    syn=load(ROOT/'profiles/scene.json')['synonyms']
    return {k:syn[k] for k in ('卷帘门','卷帘窗','卷帘')}

def vocabulary(p):
    # Correct only the shipped 0.2 aliases at query time. Project snapshots and custom lexicons stay intact.
    syn=p['synonyms']
    if p.get('id')=='scene' and syn.get('卷帘门')==['roller shutter door','rollershutter door','roller shutter','rollershutter','rolling shutter','garage door']:
        return {**_opening_terms(), **syn,'卷帘门':_opening_terms()['卷帘门']}
    return syn

def frame(p,idea):
    t=clean(idea)
    for rule in p['patterns']:
        if any(clean(a) in t for a in rule['match']):
            return {**rule,'by':'领域词表','raw':idea}
    hits=[k for k,vs in vocabulary(p).items() if any(clean(s) in t for s in (k,*vs))]
    if '卷帘' in hits and {'卷帘门','卷帘窗'}.intersection(hits):hits.remove('卷帘')
    return dict(query=' | '.join(hits[:5])[:100] if hits else idea[:100],parts=[],guide=p['guide'],by='领域词表' if hits else '原句',raw=idea)
def terms(p,q,expand=True):
    words=[clean(x) for x in re.split('[|，,；;\\n]',q) if clean(x)][:12]
    extras=[]
    if expand:
        for k,v in vocabulary(p).items():
            variants=[clean(a) for a in [k,*v]]
            if any(t in variants for t in words):
                extras.extend(x for x in variants if x not in words)
    return words,list(dict.fromkeys(extras))[:48]
@lru_cache(1024)
def token(s):
    return re.compile((r'(?<![a-z0-9])' if s[0].isascii() and s[0].isalnum() else '')+
      re.escape(s).replace(r'\ ',r'[\s\-_/]+')+(r'(?![a-z0-9])' if s[-1].isascii() and s[-1].isalnum() else ''))
def find_terms(tokens,index):
    if not tokens: return 1,[]
    points=0; matches=[]
    for term,base in tokens:
        for target,w in index:
            if term in target if not term.isascii() else token(term).search(target):
                points=max(points,base+w+(6 if target==term else 0))
                matches.append(term); break
    return points,matches
def numeric(v):
    need(isinstance(v,str) and re.fullmatch(r'[+-]?\d{1,12}(?:\.\d{1,6})?',v),'大小比较只接受数字，请统一单位')
    return Decimal(v)
def requirements(p,raw):
    need(type(raw)==dict and len(raw)<=18)
    out={}
    for k,v in raw.items():
        need(k in p['fields'] and type(v)==dict,'条件不属于此配置')
        mode=v.get('mode','unknown'); op=v.get('op','eq'); weight=v.get('weight',1)
        need(mode in MODES and op in ('eq','ge','le','ne') and type(weight)==int and 1<=weight<=9,'条件或权重无效')
        value=string(v.get('value',''),'目标值',100,mode in ('unknown','any'))
        if op in ('ge','le') and mode in ('must','prefer'): numeric(value)
        out[k]=dict(value=value,mode=mode,op=op,weight=weight,origin=string(v.get('origin','本人填写'),'条件来源',160),field=p['fields'][k]['label'])
    return out
def compare(a,b,op):
    if not a: return None
    if op in ('eq','ne'): return (clean(a)==clean(b))==(op=='eq')
    try: return numeric(a)>=numeric(b) if op=='ge' else numeric(a)<=numeric(b)
    except Problem: return None
def evaluate(r,node,attrs=None):
    info=dict(r['attrs'])
    if attrs: info.update(attrs)
    st=('reference' if r['access']=='仅线索' else 'ready')
    checks=[];earned=known=total=0
    for key_,v in node['criteria'].items():
        if v['mode'] in ('unknown','any'): continue
        value=info.get(key_,''); ok=compare(value,v['value'],v['op'])
        status='缺证' if ok is None else '符合' if ok else '冲突'
        if v['mode']=='must':
            if ok is False: st='conflict'
            elif st=='ready' and ok is None: st='verify'
        else:
            total+=v['weight']
            if ok is not None: known+=v['weight']
            if ok: earned+=v['weight']
        checks.append(dict(**v,key=key_,actual=value,status=status))
    return dict(status=st,checks=checks,earned=earned,known=known,total=total)
def new_index(r):
    return [(clean(r['name']),24),(' · '.join(clean(x) for x in r['tags']),14),(clean(r['body'][:800]),6),(clean(r['origin']),2)]
def current(c,rid,version=None):
    need(isinstance(rid,str),'缺少条目标识')
    row=c.execute('select payload from snapshots where id=? and version=?',(rid,version)).fetchone() if version else c.execute("select payload from entries where id=? and stream='local'",(rid,)).fetchone()
    need(row,'找不到对应版本或条目未入本地库',404)
    return json.loads(row[0])
def brief(r):
    return {**r,'body':r['body'][:420],'origin':r['origin'][:240]}
def rows(c,scope=None,stream='local'):
    if scope:
        q=c.execute("select payload from entries where stream=? and scope in ('*',?)",(stream,scope))
    else: q=c.execute('select payload from entries where stream=?',(stream,))
    return ((json.loads(t[0])) for t in q)
def search(c,p,n,*,q=None,stream='local',role='',source='',limit=20,offset=0,all_scopes=False,expand=True,group='',scope_override=None):
    need(stream in ('local','leads') and role in ('',*ROLES))
    need(type(limit)==int and 1<=limit<=100 and type(offset)==int and 0<=offset<=500000)
    a,b=terms(p,n['query'] if q is None else q,expand)
    tokens=[(x,4) for x in a]+[(x,1) for x in b]
    records=[]; total=0; scanned=0; all_hits=0
    groups=dict.fromkeys(['ready','verify','reference','conflict','rejected'],0)
    roles=dict.fromkeys(ROLES,0)
    for r in rows(c,None if all_scopes else (scope_override or p['id']),stream):
        if source and source!=r['source']: continue
        scanned+=1
        relevance,hits=find_terms(tokens,new_index(r)) if tokens else (1,[])
        if not relevance: continue
        ev=evaluate(r,n)
        if tokens and relevance<=10 and ev['status']=='ready':
            ev.update(status='reference',reason='仅说明或来源提到搜索词，需确认用途')
        rejected=n.get('rejected',{}).get(r['id'])
        if rejected and rejected['version']==r['version']:
            ev.update(status='rejected',reason=rejected['why'])
        all_hits+=1
        for k in r['roles']: roles[k]+=1
        if role and role not in r['roles']: continue
        total+=1
        s=ev['status']; groups[s]+=1
        if group and group!=s: continue
        bucket=list(groups).index(s)
        # Numeric evidence is shown separately from lexical relevance, not as an overall confidence.
        order=(bucket,-ev['earned'],-ev['known'],-relevance,r['cost'],r['id'])
        records.append((order,r,ev,hits))
    records.sort(key=lambda f:f[0])
    shown=[dict(resource=brief(r),**ev,hits=[t for t in hits if t in a],expanded=[t for t in hits if t in b]) for _,r,ev,hits in records[offset:offset+limit]]
    return dict(query=a,expanded=b,all=all_hits,count=total,scanned=scanned,groups=groups,roles=roles,items=shown,size=len(records),offset=offset,limit=limit)
def describe(p,n):
    hints=frame(p,n['name'])
    suggestions=hints['parts'] or frame(p,n['query'])['parts']
    return dict(guide=hints['guide'] or p['guide'],parts=suggestions,context=p['guide'],basis=hints['by'])

