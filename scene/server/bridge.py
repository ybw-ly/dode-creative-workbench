"""Scene Workshop ↔ one dedicated folder in Weave. No generic vault or command API."""
from pathlib import Path
import hashlib,json,os,re,time,urllib.request,urllib.parse,urllib.error,threading,uuid
import catalog
from catalog import pack,read,atomic,cleanname,checkfile
from jobs import validate
VOL=Path(os.environ.get('SCENE_VAULT',catalog.APP/'data/notes'))
SUB='Scenes'
BASE='http://127.0.0.1:5179'
LOOP=urllib.request.build_opener(urllib.request.ProxyHandler({}))
guard=threading.RLock()
SUFFIX='.weave.json'
class Conflict(Exception):pass
def uid(i):
 if not isinstance(i,str)or not re.fullmatch(r'[a-zA-Z][a-zA-Z0-9_-]{4,52}',i):raise ValueError('项目编号不合法')
 return i
def owned(folder):
 if not folder.resolve().is_relative_to(VOL.resolve()):raise ValueError('笔记目录越界')
 return folder
def vault():return owned(VOL/SUB)
def storage(i):
 folder=catalog.DATA/'画布工程'/uid(i)
 if not folder.resolve().is_relative_to(catalog.DATA.resolve()):raise ValueError('版本目录越界')
 return folder
def find(i):
 root=vault()
 files=list(root.glob('*--'+uid(i)+SUFFIX))
 if len(files)>1:raise Conflict('同编号有多份笔记，请先在织中核对')
 if not files:return None
 return checkfile(root,files[0])
def digest(b):return hashlib.sha256(b).hexdigest()
def stamp(p):
 st=p.stat();return str(st.st_mtime_ns)+'-'+str(st.st_size)
def probe(i):
 p=find(i);return {'id':i,'stamp':stamp(p)if p else None}
def service():
 # Only contact the known loopback instance after matching the intended vault.
 if os.environ.get('SCENE_VAULT'):return False
 try:
  with LOOP.open(BASE+'/api/library/info',timeout=5)as fp:d=json.load(fp)
  return d.get('version')==1 and Path(d['root']).resolve()==VOL.resolve()
 except (KeyError,OSError,ValueError):return False
def remote(rel,body=None):
 req=urllib.request.Request(BASE+'/api/library/'+('file?file='+urllib.parse.quote(rel) if not body else 'save'),data=pack(body)if body else None,headers={'Content-Type':'application/json','Origin':BASE})
 try:
  with LOOP.open(req,timeout=12)as r:
   return r.read(),r.headers.get('X-Weave-Revision')
 except urllib.error.HTTPError as e:
  if e.code==409:raise Conflict('织里已有更新，保留了两边的内容。请先选择接收或另存分支。')from e
  raise ValueError('织的笔记服务返回 '+str(e.code))from e
 except OSError as e:raise ValueError('连接织时中断，请重试')from e
def check_note(i,n,writing=False):
 if not isinstance(n,dict)or n.get('version')!=3 or n.get('id')!='studio_'+i or n.get('studio',{}).get('id')!=i:raise ValueError('此笔记不属于场景工坊')
 if not isinstance(n.get('boards'),list)or len(n['boards'])>120 or not n.get('rootId')or not any(b.get('id')==n['rootId']for b in n['boards']):raise ValueError('没有可用的画布')
 if not isinstance(n.get('assets'),dict)or not isinstance(n.get('entities'),list)or not isinstance(n.get('name'),str):raise ValueError('笔记字段缺失')
 if not all(isinstance(v,str)and re.match(r'^data:image/(?:png|jpeg|webp|gif);base64,',v,re.I)for v in n['assets'].values()):raise ValueError('只允许嵌入 PNG、JPEG、WebP 和 GIF')
 if writing:
  for board in n['boards']:
   if not isinstance(board.get('cards'),list)or not isinstance(board.get('links'),list):raise ValueError('卡片或连线格式不符')
   if len(board['cards'])>5000:raise ValueError('画布过大，请另存一个分支')
   for card in board['cards']:
    html=card.get('html','')
    if not isinstance(html,str)or re.search(r'<\s*(script|iframe|object|embed|meta|base|style|link|svg|math|img|form)\b|<[^>]*\s(on\w+|srcdoc)\s*=|javascript\s*:',html,re.I):raise ValueError('请使用普通文字卡或织的图片卡')
 return n
def summary():
 folder=vault()
 out=[]
 if folder.is_dir():
  for f in folder.glob('*--*.weave.json'):
   if not f.is_file()or f.is_symlink():continue
   label,i=f.name[:-len(SUFFIX)].rsplit('--',1)
   try:
    uid(i)
    if not (storage(i)/'bound.json').is_file():continue
    out.append(dict(id=i,name=label,stamp=stamp(f),time=f.stat().st_mtime,path=str(f)))
   except (ValueError,OSError):continue
 return {'folder':str(folder),'connected':service(),'items':sorted(out,key=lambda o:o['time'],reverse=True)}
def get(i,include=True):
 with guard:
  p=find(i)
  if p is None:return {'project':None,'rev':None,'stamp':None,'path':str(vault())}
  root=storage(i)
  if not(root/'bound.json').is_file():raise ValueError('尚未登记这份工坊笔记')
  if p.stat().st_size>45*1024*1024:raise ValueError('工作流笔记超过 45 MB')
  if service():
   raw,rev=remote(p.relative_to(VOL).as_posix())
   if rev!=digest(raw):raise Conflict('织的版本发生变化，请重新读取')
  else:raw=p.read_bytes();rev=digest(raw)
  project=check_note(i,json.loads(raw.decode('utf-8-sig')))
  info={'project':project,'rev':rev,'stamp':stamp(p),'path':str(p)}
  if include:
   ref=project['studio'].get('snapshot','')
   if re.fullmatch('[a-f0-9]{24}',ref)and(root/(ref+'.battlemap.json')).is_file():
    info['scene']=read(checkfile(root,root/(ref+'.battlemap.json')))
  return info
def put(obj):
 with guard:
  i=uid(obj['id'])
  n=check_note(i,obj['project'],True)
  ver=obj.get('rev');p=find(i)
  root=storage(i);exists=p is not None
  if exists:
   if not (root/'bound.json').is_file():raise Conflict('已有同编号的外部笔记，请另存分支')
   old=p.read_bytes()
   if not ver or digest(old)!=ver:raise Conflict('织中卡片或连线已改变，待同步的工坊版本仍在当前窗口')
   check_note(i,json.loads(old.decode('utf-8-sig')))
  elif ver:raise Conflict('原笔记已移动，请另存分支')
  else:
   if not VOL.is_dir():raise ValueError('本机织的笔记库不可用，请检查笔记目录')
   label=cleanname(n['name']).replace('--','—')
   p=vault()/(label+'--'+i+SUFFIX)
   if p.exists()or p.resolve().parent!=vault().resolve():raise Conflict('已有同名文件，请另存分支')
  if obj.get('scene'):
   scene=validate(obj['scene']);scene_data=pack(scene)
   if len(scene_data)>48*1024*1024:raise ValueError('场景最多支持 48 MB')
   ref=digest(scene_data)[:24];out=root/(ref+'.battlemap.json')
   if not out.is_file():atomic(out,scene_data)
   n['studio']['snapshot']=ref
  ref=n['studio'].get('snapshot','')
  if not re.fullmatch('[a-f0-9]{24}',ref)or not(root/(ref+'.battlemap.json')).is_file():raise ValueError('请先保存场景索引')
  raw=pack(n)
  if len(raw)>38*1024*1024:raise ValueError('画布图片过大，请减少参考图')
  if exists:atomic(root/'上次画布.weave.json.bak',old)
  remote_used=service()
  if remote_used:
   rel=p.relative_to(VOL).as_posix()
   b,_=remote(rel,{'file':rel,'project':n,'expectedRevision':ver})
   reply=json.loads(b);rev=reply.get('revision')
   if not reply.get('ok')or not rev:raise ValueError('织没有确认写入')
  else:
   if exists and digest(p.read_bytes())!=ver or not exists and p.exists():raise Conflict('工作流版本已改变')
   atomic(p,raw);rev=digest(raw)
  if not(root/'bound.json').is_file():atomic(root/'bound.json',pack({'id':i,'file':str(p),'created':time.time()}))
  if digest(p.read_bytes())!=rev:raise Conflict('刚写入后文件又被修改，先接收外部变更')
  return {'ok':True,'rev':rev,'stamp':stamp(p),'path':str(p),'snapshot':ref,'connected':remote_used}
