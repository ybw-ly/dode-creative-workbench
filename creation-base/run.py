"""Creation Base · local-only acceptance server. Python 3.11+ / SQLite FTS5."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import argparse, http.server, json, mimetypes, os, sqlite3, threading, traceback, urllib.parse, urllib.request, webbrowser, time
from contextlib import closing
from app import Store
import evidence, sources
from common import ROOT,VERSION,digest,dump,need,Problem,now,read_db,load

PUBLIC={'/':'index.html','/index.html':'index.html','/main.js':'main.js','/base.css':'base.css','/icon.svg':'icon.svg','/icons.svg':'icons.svg','/how':'guide.html','/contract.json':'contract.json'}
PUBLIC.update({'/viewer.js':'viewer.js','/ideas.js':'ideas.js','/studio.js':'studio.js','/studio.css':'studio.css'})
ATTACH={'/export':'creation-project.json','/weave':'weave-sources.json','/ticket':'creation-gap.json','/template':'profile.json'}
class Local(http.server.BaseHTTPRequestHandler):
    server_version='CreationBase'
    sys_version=''
    def setup(self):
        super().setup();self.connection.settimeout(25)
    def log_message(self,fmt,*args): pass
    def answer(self,raw,kind='application/json; charset=utf-8',status=200,name=''):
        if isinstance(raw,str):raw=raw.encode('utf8')
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Content-Security-Policy',"default-src 'self'; base-uri 'none'; script-src 'self'; object-src 'none'; style-src 'self'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob:; connect-src 'self' blob:")
        if name:self.send_header('Content-Disposition','attachment; filename="'+name+'"')
        try:
            self.end_headers()
            if self.command!='HEAD':self.wfile.write(raw)
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError,TimeoutError):
            # The client may have closed while another tab completed the same receipt.
            self.close_connection=True
    def respond(self):
        host=self.headers.get('Host','');port=self.server.server_port
        need(host in ('127.0.0.1:'+str(port),'localhost:'+str(port)),'仅本机访问',403)
        origin=self.headers.get('Origin')
        need(not origin or origin=='http://'+host,'不接受跨站请求',403)
        u=urllib.parse.urlsplit(self.path)
        need(not u.netloc and not u.scheme and len(self.path)<5000,'请求地址无效')
        path=u.path
        method=self.command if self.command!='HEAD' else 'GET'
        store=self.server.store
        if method=='POST':
            need(self.headers.get('X-Creation-Base')=='1' and self.headers.get_content_type()=='application/json' and self.headers.get('Sec-Fetch-Site','same-origin') in ('none','same-origin'),'需要本机 JSON 请求',403)
            length=int(self.headers.get('Content-Length','0'))
            need(0<length<=(32_012_000 if path=='/api/craft' else 2_000_000) and not self.headers.get('Transfer-Encoding'),'请求体过大或为空',413)
            data=json.loads(self.rfile.read(length).decode('utf-8-sig'),parse_constant=lambda s:(_ for _ in ()).throw(ValueError()))
        else:
            data=dict(urllib.parse.parse_qsl(u.query,keep_blank_values=True,max_num_fields=24))
            if path in PUBLIC:
                f=ROOT/'web'/PUBLIC[path]
                need(f.is_file(),'当前包缺少对应页面',404)
                kind={'.svg':'image/svg+xml','.css':'text/css','.js':'text/javascript','.html':'text/html','.json':'application/json'}[f.suffix]
                return self.answer(f.read_bytes(),kind+'; charset=utf-8')
            if path=='/api/ris':
                return self.answer(evidence.ris(store.bib),'application/x-research-info-systems; charset=utf-8',name='creation-research.ris')
            if path.startswith('/papers/'):
                slug=path[8:].removesuffix('.pdf')
                with closing(read_db(store.bib)) as db:
                    row=db.execute('select sha256 from papers where id=? and text_indexed=1',(slug,)).fetchone()
                need(row and slug.isalnum(),'未缓存此原文',404)
                payload=(store.base/'library'/(slug+'.pdf')).read_bytes()
                need(digest(payload)==row[0],'原文校验未通过',422)
                return self.answer(payload,'application/pdf')
            if path=='/api/crafted':
                body,mime,name=store.studio.file(data)
                return self.answer(body,mime,name=name)
            if path=='/api/preview':
                return self.answer(store.collector.object_file(data.get('sha',''),True),'image/png')
            if path=='/api/thumb':
                # Only bounded image previews for known entries from the local catalogue.
                rid=data.get('id','')
                need(rid.startswith('model:') and store.config.exists(),'无此预览',404)
                with store.tx() as c:
                    r=c.execute("select e.source from entries e join sources s on e.source=s.name where s.kind='models' and e.id=?",(rid,)).fetchone()
                need(r,'目录中未找到此资源',404)
                conf=next((s for s in load(store.config) if s['name']==r[0] and s['kind']=='models'),None)
                if conf and conf.get('endpoint') in ('http://127.0.0.1:5182/api/catalog','http://127.0.0.1:5181/api/catalog'):
                    from intake import NoRedirect
                    url=conf['endpoint'].removesuffix('/catalog')+'/thumb?'+urllib.parse.urlencode({'key':rid[6:]})
                    try:
                        with urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect).open(url,timeout=2) as res:
                            raw=res.read(2_000_001)
                        kind=next((t for sig,t in [(b'\x89PNG\r\n','image/png'),(b'\xff\xd8\xff','image/jpeg'),(b'RIFF','image/webp')] if raw.startswith(sig)),'')
                        if kind and len(raw)<=2_000_000:return self.answer(raw,kind)
                    except Exception:pass
                return self.answer((ROOT/'web/icon.svg').read_bytes(),'image/svg+xml')
        need(path.startswith('/api/'),'无此页面',404)
        route=path[4:]
        result=store.api(method,route,data)
        name=ATTACH.get(route,'')
        return self.answer(json.dumps(result,ensure_ascii=False,allow_nan=False,indent=2 if name else None),name=name)
    def do_GET(self):
        try:self.respond()
        except Problem as e:self.answer(dump({'error':str(e)}),status=e.status)
        except (ValueError,TypeError,KeyError,OverflowError,RecursionError,UnicodeError):self.answer(dump({'error':'请求格式不正确，请检查输入。'}),status=400)
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError,TimeoutError):pass
        except Exception as e:
            if sys.stderr: traceback.print_exc()
            self.answer(dump({'error':'服务未能完成操作，未提交本次修改。'+type(e).__name__}),status=500)
    do_POST=do_GET
    do_HEAD=do_GET
def server(store,port):
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',port),Local)
    import jobs
    srv.daemon_threads=True;srv.store=store
    with store.tx(True) as c:jobs.restart(c)
    return srv
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--data',type=Path,default=ROOT/'data')
    parser.add_argument('--port',type=int,default=8826)
    parser.add_argument('--no-open',action='store_true')
    parser.add_argument('--init',action='store_true')
    parser.add_argument('--refresh',action='store_true')
    parser.add_argument('--source')
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    link='http://127.0.0.1:'+str(args.port)+'/'
    if not (args.init or args.refresh or args.check):
        try:
            if sources.fetch_local(link+'api/health')['app']=='creation-base':
                if not args.no_open:webbrowser.open(link)
                return
        except Exception:pass
    store=Store(args.data)
    if args.refresh:
        print(store.refresh(args.source));return
    if args.check or args.init:
        for path in [store.db,store.bib]:
            with closing(read_db(path)) as c:
                print(path.name,c.execute('pragma integrity_check').fetchone()[0])
        print([(s['name'],s['count'],s['status']) for s in store.api('GET','/start',{})['sources']])
        return
    with server(store,args.port) as httpd:
        if sys.stdout:print('Creation Base',VERSION,link,flush=True)
        if not args.no_open:threading.Timer(.3,webbrowser.open,args=[link]).start()
        try:httpd.serve_forever()
        except KeyboardInterrupt:pass
if __name__=='__main__':
    try:main()
    except Exception as exc:
        if sys.stderr:raise
        else:
            import ctypes
            ctypes.windll.user32.MessageBoxW(None,'无法启动本地底座。请检查 8826 端口和数据目录。\n'+type(exc).__name__,'创作底座',16)

