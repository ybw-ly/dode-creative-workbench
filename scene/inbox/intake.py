"""Local suggestion inbox, backed by the actual Frontier Radar article query."""
from pathlib import Path
import sqlite3, json,sys,os,datetime,uuid,contextlib
HERE=Path(__file__).resolve().parent
FILE=Path(os.getenv('PILOT_DATA',HERE))/'requests.sqlite'
@contextlib.contextmanager
def connect():
 with contextlib.closing(sqlite3.connect(FILE,timeout=8)) as c:
  with c:
   c.execute('CREATE TABLE IF NOT EXISTS gaps(id TEXT PRIMARY KEY,payload TEXT NOT NULL)')
   yield c
def articles(term):
 term=term.replace('_',' ').replace('%',' ').strip()
 if not term:return {'error':'需要具体检索词，不使用通配符','items':[]}
 path=Path(os.getenv('FRONTIER_DB',HERE.parents[1]/'radar/data/frontier.db'))
 if not path.is_file():return {'items':[], 'total':0, 'asof':None}
 try:
  with contextlib.closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True)) as c:
   c.row_factory=sqlite3.Row
   rows=c.execute("select title,title_zh,link,fetched_at from articles where instr(lower(title),lower(?)) or instr(lower(title_zh),lower(?)) order by fetched_at desc limit 5",(term,term))
   items=[dict(title=i['title_zh'] or i['title'],link=i['link']) for i in rows]
   return dict(items=items,total=len(items),asof=c.execute('select max(fetched_at) from articles').fetchone()[0])
 except sqlite3.Error:return {'items':[], 'error':'文章库暂不可用'}
def listing():
 with connect() as c:return [json.loads(x[0]) for x in c.execute('select payload from gaps order by rowid desc')]
def change(x,stock):
 def field(k,n=150):
  v=x.get(k)
  if not isinstance(v,str) or not v.strip() or len(v)>n:raise ValueError('缺少有效字段 '+k)
  return v.strip()
 action=field('action');i=str(uuid.UUID(field('id')))
 with connect() as c:
  c.execute('begin immediate')
  old=c.execute('select payload from gaps where id=?',(i,)).fetchone()
  if action=='create':
   if old:return json.loads(old[0])
   g={k:field(k,300) for k in ['project','target','asset','version','term','stamp']}
   for payload, in c.execute('select payload from gaps'):
    other=json.loads(payload)
    if other['status']!='已解决' and all(g[k]==other[k] for k in ('project','target','term')):return other
   g.update(id=i,rev=0,history=[],status='待查',candidate='',evidence=articles(g['term']))
  else:
   if not old:raise ValueError('未找到需求')
   g=json.loads(old[0])
   if x.get('rev')!=g['rev']:raise ValueError('记录已更新，请刷新再操作')
   if action=='search':
    g['query']=field('q');g['evidence']=articles(g['query'])
   elif action=='offer':
    key=field('key',300)
    if key not in stock or key==g['asset'] or g['status']=='已解决':raise ValueError('需要一个不同的有效候选和打开的需求')
    g.update(candidate=key,name=stock[key][0]['name'],status='待试装')
   elif action in ['reject','resolve','reopen']:
    if action=='resolve' and (g['status']!='待试装' or x.get('asset')!=g['candidate']):raise ValueError('请先在原位置试装候选')
    if action=='reject' and g['status']!='待试装':raise ValueError('无可退回的候选')
    if action=='reopen' and g['status']!='已解决':raise ValueError('已在处理中')
    if action=='resolve':g['resultVersion']=field('version',300)
    g['status']={'reject':'待查','reopen':'待查','resolve':'已解决'}[action]
    if action!='resolve':g['candidate']=''
   else:raise ValueError('不支持的操作')
  g['rev']+=1
  g['history'].append(dict(action=action,note=str(x.get('note',''))[:180],key=x.get('key',''),at=datetime.datetime.now().isoformat(timespec='seconds')))
  c.execute('insert or replace into gaps values(?,?)',(i,json.dumps(g,ensure_ascii=False)))
 return g
