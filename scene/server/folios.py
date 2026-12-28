"""Single-page bridge using only the known local 图片目录 manifest."""
import os,sys,json,subprocess,threading
from pathlib import Path
from catalog import APP,CACHE,read,pack
from flat import valid
SOURCE=APP/'data/pages'
GUARD=threading.Lock()
def shelf():
 from pages import listing
 return listing()
def handle(req):
 if type(req)!=dict or set(req)-set('op book seq source mask oid manual'.split()):raise ValueError('只支持登记的画册与图序')
 if req.get('op')=='list':return shelf()
 if req.get('op')=='samples':return dict(items=[])
 if req.get('op')not in ('page','split'):raise ValueError('无效的取形操作')
 if not GUARD.acquire(blocking=False):raise ValueError('正在处理前一页。稍后重试。')
 try:
  env={**os.environ,'PYTHONUTF8':'1','PYTHONIOENCODING':'utf-8','SCENE_IFX_CACHE':str(CACHE/'画册取形'),'TEMP':str(CACHE),'TMP':str(CACHE),'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'2'}
  try:
   res=subprocess.run([sys.executable,'-B','-X','utf8',str(APP/'ifx/take.py')],input=pack(req),env=env,capture_output=True,cwd=APP/'ifx',timeout=85,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
   if res.returncode:raise ValueError('取形进程未完成。请核对本机依赖和图片目录')
   response=json.loads(res.stdout)
  except subprocess.TimeoutExpired:raise ValueError('该画页取形超时，请改用较小的选框')
  except json.JSONDecodeError:raise ValueError('取形进程的结果不完整')
  if response.get('error'):raise ValueError(response['error'])
  data=response['data']
  if req['op']=='split':valid(data['art'],unit=True)
  return data
 finally:GUARD.release()
