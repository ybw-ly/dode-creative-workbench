"""Loopback-only workstation. Does not expose the disk, the report or the old editor."""
import os,sys,json,threading,traceback,argparse,webbrowser,shutil,urllib.request,datetime
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit,parse_qs,unquote,quote
from catalog import APP,ROOT,ORIGINAL,CACHE,MUSE,DATA,RENDER,Catalog,pack,inside,checkfile
import bridge,flat,units,folios
from dialogue import channel,status as ai_status,bound,binding_action
from jobs import BLENDER,runner,versions,save,latest,get_job,path_id,get_file,SUFFIX
SERVICE='battlemap-three-local'
VERSION='1.1'
DIST=APP/'dist'
catalog=Catalog()
MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.gif':'image/gif','.json':'application/json; charset=utf-8','.glb':'model/gltf-binary','.obj':'text/plain; charset=utf-8','.blend':'application/octet-stream','.woff2':'font/woff2'}
ThreadingHTTPServer.request_queue_size=48
class UI(BaseHTTPRequestHandler):
 server_version='BM3D'
 sys_version=''
 def setup(self):
  super().setup()
  self.connection.settimeout(120)
 def log_message(self,*args):pass
 def header(self,n,typ,code=200,cache=None,filename=None):
  self.send_response(code)
  self.send_header('Content-Type',typ)
  self.send_header('Content-Length',str(n))
  self.send_header('Cache-Control',cache or 'no-store')
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Cross-Origin-Resource-Policy','same-origin')
  self.send_header('X-Frame-Options','DENY')
  self.send_header('Referrer-Policy','no-referrer')
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
  if filename:self.send_header('Content-Disposition',"attachment; filename*=UTF-8''"+quote(filename,safe=''))
  self.end_headers()
 def data(self,d,code=200):
  b=pack(d);self.header(len(b),MIME['.json'],code)
  if self.command!='HEAD':self.wfile.write(b)
 def stream(self,p,cache=None,download=False):
  if p is None:return self.header(0,'image/webp',204)
  with p.open('rb')as fp:
   self.header(os.fstat(fp.fileno()).st_size,MIME.get(p.suffix.lower(),'application/octet-stream'),cache=cache,filename=p.name if download else None)
   if self.command!='HEAD':shutil.copyfileobj(fp,self.wfile,length=512*1024)
 def body(self,limit):
  n=int(self.headers.get('Content-Length',0))
  if n<0 or n>limit<<20:raise ValueError('提交的内容超过 '+str(limit)+' MB')
  b=self.rfile.read(n)
  if len(b)!=n:raise ValueError('传输中断')
  return b
 def process(self):
  host=self.headers.get('Host','')
  allowed={'127.0.0.1:'+str(self.server.server_port),'localhost:'+str(self.server.server_port)}
  origin=self.headers.get('Origin')
  if host not in allowed or (origin and origin!='http://'+host and not (self.command=='GET'and self.headers.get('Sec-Fetch-Mode')=='navigate')):return self.data({'error':'仅允许本机工作台'},403)
  u=urlsplit(self.path);p=unquote(u.path)
  q={k:v[0]for k,v in parse_qs(u.query).items()if v}
  if self.command=='POST':
   if self.headers.get('X-Studio')!='battlemap-3d':return self.data({'error':'请从本机工作台提交'},403)
   if p=='/api/ifx':return self.data(folios.handle(json.loads(self.body(1))))
   if p=='/api/units':return self.data(units.store(json.loads(self.body(20))))
   if p=='/api/flat/validate':return self.data(flat.verify(json.loads(self.body(46))['art']))
   if p=='/api/flat/previews':return self.data(flat.previews(json.loads(self.body(46))['art']))
   if p=='/api/flat/lighting':return self.data(flat.lighting(json.loads(self.body(46))['art']))
   if p=='/api/flat/linepass':return self.data(flat.linepass(json.loads(self.body(46))['art']))
   if p=='/api/flat/face':return self.data(flat.suggest(json.loads(self.body(46))))
   if p=='/api/flat/render':return self.data(flat.render(json.loads(self.body(44))))
   if p=='/api/flat/export':return self.data(flat.export(json.loads(self.body(48))['project']))
   if p=='/api/flat/recover':return self.data(flat.recover(self.body(168)))
   if p=='/api/flat/trace':return self.data(flat.silhouette(self.body(24),max(0,min(255,int(q.get('threshold',80))))))
   if p=='/api/chat/binding':return self.data(binding_action(json.loads(self.body(1))))
   if p=='/api/chat/start':return self.data(channel.start(json.loads(self.body(4))))
   if p=='/api/chat/cancel':return self.data(channel.cancel(q['id']))
   if p=='/api/flow/save':return self.data(bridge.put(json.loads(self.body(95))))
   if p=='/api/stop':
    if folios.GUARD.locked():raise ValueError('本页取形还在进行，请完成后再关闭')
    if flat.GUARD.locked():raise ValueError('二维渲染未完成')
    if channel.running():raise ValueError('对话尚未完成，请先在控制台结束本轮')
    if runner.id:raise ValueError('仍在渲染，请先在工作台中结束本次任务')
    self.data({'ok':True});threading.Thread(target=self.server.shutdown,daemon=True).start();return
   if p=='/api/refresh':
    catalog.load();return self.data(catalog.status)
   if p=='/api/import':return self.data(catalog.upload(q['name'],self.body(150)))
   if p=='/api/save':return self.data(save(json.loads(self.body(48))))
   if p=='/api/render':return self.data(runner.begin(self.body(256)))
   if p=='/api/cancel':return self.data(runner.cancel(q['id']))
   return self.data({'error':'没有该命令'},404)
  if p=='/api/units':return self.data(units.get(q['key'])if q.get('key')else units.items())
  if p=='/api/flat/lines':return self.stream(APP/'dist/strokes.json','private, max-age=1800')
  if p=='/api/flat/image':return self.stream(flat.get(q['k']),'private, max-age=31536000')
  if p=='/api/flat/catalog':return self.stream(flat.COLLECTION,'private, max-age=1800')
  if p=='/api/flat/tile':return self.data(flat.take_tile(int(q['index'])))
  if p=='/assets/library/manifest.json':return self.stream(flat.MANIFEST,'private, max-age=3600')
  if p=='/api/chat/binding':return self.data(bound(q['project']))
  if p=='/api/chat/status':return self.data(ai_status())
  if p=='/api/chat/job':return self.data(channel.get(q['id']))
  if p=='/api/flow/list':return self.data(bridge.summary())
  if p=='/api/flow/probe':return self.data(bridge.probe(q['id']))
  if p=='/api/flow/open':return self.data(bridge.get(q['id'],q.get('note')!='1'))
  if p=='/api/health':return self.data({'service':SERVICE,'version':VERSION,'blender':BLENDER.is_file(),'root':str(ROOT),'output':str(RENDER),'active':runner.id,'chatting':channel.running(),'ifx':True,'extracting':folios.GUARD.locked(),'pid':os.getpid(),'count':len(catalog.entries)})
  if p=='/api/catalog':return self.data(catalog.status)
  if p in ('/api/thumb','/api/model'):
   return self.stream(catalog.file(q['key'],p=='/api/thumb'),'private, max-age=1800')
  if p=='/api/versions':return self.data(versions())
  if p=='/api/open'and q['id'].endswith(SUFFIX):return self.stream(checkfile(DATA,path_id(DATA,q['id'])))
  if p=='/api/jobs':return self.data(latest())
  if p=='/api/job':return self.data(get_job(path_id(RENDER,q['id'])))
  if p=='/api/out':return self.stream(get_file(q['id'],q['kind']),download=q.get('download')=='1')
  if p=='/api/quay.png':return self.stream(APP/'dist/quay.png','private, max-age=86400')
  if p in ('/','/index.html','/app.js','/style.css','/brand.svg'):return self.stream(DIST/(p[1:]or'index.html'))
  if p.startswith('/kit/')and p.endswith('.png'):return self.stream(checkfile(DIST/'kit',inside(DIST/'kit',p[5:])),'private, max-age=3600')
  if p.startswith(('/assets/library/','/generated/','/demo/')):
   base=ORIGINAL/'dist'
   f=checkfile(base,inside(base,p[1:]))
   if f.suffix.lower()in ('.png','.webp','.jpg','.jpeg','.avif','.gif')or(p.startswith('/demo/')and f.name.endswith(SUFFIX)):return self.stream(f,'private, max-age=3600')
  self.data({'error':'此文件不在工作台索引中'},404)
 def handle_req(self):
  try:self.process()
  except (ConnectionError,TimeoutError):pass
  except bridge.Conflict as e:self.data({'error':str(e),'conflict':True},409)
  except FileNotFoundError as e:self.data({'error':str(e)if not e.filename else '找不到文件，请检查素材盘与上次保存路径'},404)
  except (ValueError,KeyError,TypeError,AttributeError,IndexError,OverflowError)as e:self.data({'error':str(e)[:180]or'无效的内容'},400)
  except Exception:
   with (CACHE/'errors.log').open('a',encoding='utf8')as f:
    print(datetime.datetime.now(),self.command,urlsplit(self.path).path,file=f);traceback.print_exc(file=f)
   self.data({'error':'工作台未能完成操作，详情在 工作台 / cache / errors.log'},500)
 do_HEAD=do_GET=do_POST=handle_req
def local(url,stop=False):
 req=urllib.request.Request(url,data=b''if stop else None,headers={'X-Studio':'battlemap-3d'})
 with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req,timeout=2)as fp:return json.load(fp)
def start():
 parser=argparse.ArgumentParser()
 parser.add_argument('--port',default=5181,type=int)
 parser.add_argument('--stop',action='store_true')
 parser.add_argument('--no-open',action='store_true')
 a=parser.parse_args()
 url='http://127.0.0.1:'+str(a.port)+'/'
 try:ready=local(url+'api/health')
 except Exception:ready=None
 if ready:
  if ready.get('service')!=SERVICE or ready.get('root')!=str(ROOT):sys.exit('端口已有其他应用，本次未改变任何设置。')
  if a.stop:
   if ready['active']or ready.get('chatting'):sys.exit('有渲染或项目会话尚未结束，请先等它完成。')
   local(url+'api/stop',True);print('已停止场景工坊服务。')
  else:
   if not a.no_open:webbrowser.open(url)
   print('场景工坊已启动。',url)
  return
 if a.stop:print('场景工坊未运行。');return
 if not (DIST/'index.html').is_file():sys.exit('找不到工作台程序，请检查 dist 目录。')
 try:httpd=ThreadingHTTPServer(('127.0.0.1',a.port),UI)
 except OSError:sys.exit('端口被占用，未干扰原应用。')
 httpd.request_queue_size=24
 with httpd:
  catalog.load()
  print('场景工坊',url,'  馆藏',len(catalog.entries),'  按 Ctrl+C 关闭。',flush=True)
  if not a.no_open:threading.Timer(.25,lambda:webbrowser.open(url)).start()
  try:httpd.serve_forever(.3)
  except KeyboardInterrupt:return
if __name__=='__main__':start()
