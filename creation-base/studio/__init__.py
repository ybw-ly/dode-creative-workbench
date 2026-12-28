"""Read-only originals → ephemeral drafts → explicit content-addressed copies."""
from common import *
from . import catalog,textops
import time,collections,threading,base64,binascii,subprocess,math
from contextlib import contextmanager
from functools import partial
import sources,matcher
MAX=24000000
MIMES={'txt':'text/plain; charset=utf-8','md':'text/plain; charset=utf-8','jpg':'image/jpeg','png':'image/png','webp':'image/webp','glb':'model/gltf-binary'}
NODE=Path(__import__('shutil').which('node') or 'node')
PROCESS=ROOT/'asset-tools/process.cjs'
def worker(kind,op,args,raw):
    need(NODE.is_file() and PROCESS.is_file(),'本机缺少 Node 或素材处理器',503)
    data=(dump(dict(kind=kind,op=op,o=args))+'\n').encode()+raw
    try:
        done=subprocess.run([str(NODE),'--max-old-space-size=540',str(PROCESS)],cwd=PROCESS.parent,
           input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),
           env={k:v for k,v in os.environ.items() if k.upper() in ('WINDIR','SYSTEMROOT','PATH','TEMP','TMP','LOCALAPPDATA')})
        meta,sep,out=done.stdout.partition(b'\n')
        need(sep and len(meta)<1200000,'处理器未能生成可读结果，请减小文件或检查本机依赖',422)
        meta=json.loads(meta)
        need(not meta.get('error'),meta.get('error'),422)
        need(not done.returncode and meta['ext'] in MIMES and 0<len(out)<=MAX,'处理器未通过结果复查',422)
        return out,meta
    except subprocess.TimeoutExpired:raise Problem('处理超过一分钟，请先分件或缩小素材',408)
    except (OSError,ValueError,KeyError) as exc:raise Problem('本机处理器无法读取该素材',422) from exc
def stored(base,r):
    u=r.get('media',{});sha=u.get('sha','');ext=u.get('ext','')
    need(r['id'].startswith('made:') and u.get('kind')=='saved' and re.fullmatch('[a-f0-9]{64}',sha) and ext in MIMES,'无此加工副本',404)
    p=base/'crafted'/(sha+'.'+ext)
    need(p.is_file() and p.resolve().is_relative_to((base/'crafted').resolve()) and 0<p.stat().st_size<=MAX,'副本文件不在原位',404)
    raw=p.read_bytes()
    need(digest(raw)==sha,'副本与入库摘要不符，已停止读取',409)
    return raw
def meta_summary(m):
    if m['kind']=='text':return f"{m['chars']} 字 · {m['lines']} 行"
    if m['kind']=='image':return f"{m['width']} × {m['height']} · {m['ext'].upper()}"
    return ' × '.join(f'{z:.3f}' for z in m['size'])+f" 米 · {int(m['triangles'])} 面 · {len(m['clips'])} 个片段"
def imported(store,r):
    rid=r['id']
    if rid.startswith('model:'):
        conf=load(store.config) if store.config.is_file() else []
        cfg=next((s for s in conf if s['kind']=='models' and s['name']==r['source']),None)
        need(sources.catalog_allowed(store,cfg),'原馆未登记')
        items=sources.fetch_local(cfg['endpoint'])['items']
        item=next((z for z in items if z['key']==rid[6:]),None)
        need(item and item.get('name')==r['name'] and item.get('path'),'馆藏已变更，请刷新原馆',409)
        path=Path(item['path']).resolve()
        roots=[Path(cfg['allowedRoot']).resolve()]
        if cfg.get('importedRoot') and item.get('family')=='own':
            roots.append(Path(cfg['importedRoot']).resolve())
        need(not item.get('revision') or str(item['revision'])==r['stamp'],'原件已变更，请同步目录后重试',409)
        need(any(path.is_relative_to(t) for t in roots) and path.is_file() and path.suffix.lower() in ('.obj','.glb'),'仅支持原馆登记的 GLB 或 OBJ 原件')
        need(0<path.stat().st_size<=MAX,'模型上限 24 MB，请先在原工具分件')
        return path.read_bytes(),path.suffix.lower()[1:]
    if rid.startswith('bundle:'):
        sha=r.get('asset',{}).get('sha')
        need(sha and rid=='bundle:'+sha,'缺少采集原件')
        return store.collector.object_file(sha),'glb'
    if rid.startswith('made:'):return stored(store.base,r),r['media']['ext']
    raise Problem('请在库里选原件或导入文件')
class Studio:
    def __init__(self,store):
        self.store=store
        self.jobs=threading.BoundedSemaphore(2)
        self.drafts=collections.OrderedDict()
        self.lock=threading.Lock()
        self.cap=192_000_000
        self.ttl=45*60
    def purge(self,reserve=0):
        limit=time.monotonic()-self.ttl
        total=reserve+sum(len(q['raw']) for q in self.drafts.values())
        while self.drafts:
            first=next(iter(self.drafts.values()))
            if first['time']>limit and total<=self.cap and len(self.drafts)<128:break
            total-=len(self.drafts.popitem(last=False)[1]['raw'])
    def remember(self,q):
        with self.lock:
            self.purge(len(q['raw']))
            handle=uuid.uuid4().hex
            q={**q,'time':time.monotonic(),'handle':handle}
            q['meta']=dict(q['meta'],bytes=len(q['raw']),sha=digest(q['raw']))
            self.drafts[handle]=q
        return {k:v for k,v in q.items() if k not in ('time','raw','source')}
    def draft(self,h):
        need(type(h)==str and re.fullmatch('[a-f0-9]{32}',h),'缺少预览标识',404)
        with self.lock:
            self.purge()
            q=self.drafts.get(h)
            need(q,'暂存副本已过期，请重新选取原件。已保存的副本不受影响。',410)
            self.drafts.move_to_end(h);q['time']=time.monotonic()
            return q
    def lookup(self,id_,version=''):
        string(id_,'库内标识',500)
        with self.store.tx() as c:r=matcher.current(c,id_)
        need(not version or r['version']==version,'资源已变化，请重新选择',409)
        return r
    def file(self,d):
        if 'handle' in d:
            q=self.draft(d.get('handle'));raw=q['raw'];ext=q['meta']['ext']
        else:
            r=self.lookup(d.get('id'),d.get('version'))
            if r['id'].startswith('sprite:'):raw,ext=catalog.fileof('particles/'+r['media']['key']+'.png'),'png'
            else:raw,ext=stored(self.store.base,r),r['media']['ext']
        return raw,MIMES[ext],'creation-'+digest(raw)[:12]+'.'+ext if d.get('download')=='1' else ''
    def begin(self,d):
        source={'id':'','version':'','name':'本地原件','rights':'本地导入 · 权利由提供者核对','url':'','scope':'*'}
        preset={};parent='';target=None;native='';pose=None
        if d.get('id'):
            r=self.lookup(d['id'],d.get('version'))
            need(r['access']!='仅线索','请先取得并核对原件')
            source={k:r.get(k,'') for k in source}
            rid=r['id'];m=r.get('media',{})
            if rid.startswith('kit:'):
                k=key(rid[4:])
                content,meta=worker('model','kit',dict(key=k),b'')
                native='k:'+k
                target='place'
                raw=content;ext='converted'
            elif rid.startswith('motion:'):
                rig=d.get('rig') or 'Knight';need(rig in catalog.RIGS,'请选择同包外形')
                raw=catalog.fileof('kay/'+rig+'.glb')
                ext='glb';target='freeze' if m['pose'] else 'clip'
                preset=dict(clip=m['clip']);source['rig']=rig
            elif rid.startswith(('sprite:','effect:')) and m['kind'] in ('sprite','particle'):
                raw=catalog.fileof('particles/'+m['key']+'.png');ext='png'
                target=m.get('op','grade');preset=m.get('args',{})
            elif rid.startswith('effect:') and m['kind']=='physics':
                raw=b'';ext='blank';target='physics';preset=m['args']
            elif rid.startswith('sample:') and m.get('kind')=='example':
                ext=m['ext'];filename=m['file']
                need(ext in MIMES and re.fullmatch(r'[a-zA-Z0-9_-]+\.(md|txt|glb|png)',filename),'样本地址失效')
                raw=(ROOT/'catalog/samples'/filename).read_bytes()
                need(digest(raw)==m['sha'],'样本摘要已变化，停止加工',409)
                if ext=='glb':target='clip'
            elif rid.startswith(('model:','bundle:','made:')):
                raw,ext=imported(self.store,r)
                if rid.startswith('made:'):
                    native=m.get('native','');pose=m.get('pose')
                    if pose:target='place';preset=pose
            else:
                need(r['body'] and not r.get('tool'),'没有可处理的文本原件')
                raw=r['body'].encode();ext='txt'
        elif d.get('empty') is True:
            source.update(name='物理场景',rights='本机模拟 · cannon-es / MIT')
            raw=b'';ext='blank';target='physics'
        elif 'text' in d:
            raw=textops.check(d['text']).encode('utf8');ext='txt'
            source['name']=string(d.get('name','粘贴文字'),'名称',120)
        else:
            source['name']=string(d.get('name'),'文件名',240)
            ext=source['name'].rsplit('.',1)[-1].lower()
            need(ext in ('txt','md','srt','vtt','docx','html','htm','png','jpg','jpeg','webp','glb','obj'),'文件类型不支持')
            need(type(d.get('file'))==str and len(d['file'])<=32_000_000,'文件最多 24 MB')
            try:raw=base64.b64decode(d['file'],validate=True)
            except (ValueError,binascii.Error) as e:raise Problem('文件传输不完整') from e
        need(len(raw)<=MAX,'原件超过 24 MB')
        source['sha']=digest(raw)
        if ext=='blank':content=b'';meta=dict(kind='physics',ext='')
        elif ext in ('glb','obj'):content,meta=worker('model','obj' if ext=='obj' else 'preview',{},raw)
        elif ext in ('png','jpg','jpeg','webp'):content,meta=worker('image','preview',{},raw)
        elif ext!='converted':
            txt=textops.parse(raw,ext)
            content,meta=txt.encode('utf8'),textops.meta(txt,'md' if ext=='md' else 'txt')
            if ext in ('srt','vtt'):target='srt'
        if source['id'].startswith('motion:'):
            need(meta['clips'][preset['clip']]['name']==m['key'],'动作清单与文件不一致',409)
        return self.remember(dict(raw=content,meta=meta,source=source,name=source['name'],origin=source['id'],sourceHash=source['sha'],
                  native=native,pose=pose,steps=[],preset=preset,tip=target,rig=source.get('rig',''),inputExt=ext))
    def perform(self,d):
        q=self.draft(d.get('handle'));kind=q['meta']['kind'];op=key(d.get('op'))
        options=catalog.params(op,d.get('args',{}));want=catalog.TOOLS[op]['kind']
        need(want==kind or kind=='model' and want in ('motion','pose'),'当前输入和工具不匹配')
        need(len(q['steps'])<12,'一次最多 12 步，可以先保存再继续')
        raw=q['raw'];pose=q.get('pose');native=q.get('native','')
        if op=='place':
            need(not q['meta']['clips'] and not q['meta']['skin'],'请先导出静态无骨架模型')
            out,m=raw,q['meta'];pose=options
        elif kind=='text':
            if op=='opencc':
                out,_=worker(kind,op,options,raw);m=textops.meta(textops.check(out.decode('utf8')),q['meta']['ext'])
            else:out,m=textops.run(raw.decode('utf8'),op,options,q['meta']['ext'])
        else:
            cmd=op;args=options
            if op=='drop':cmd='physics';args={**options,'preset':'object'}
            out,m=worker(kind,cmd,args,raw)
            if kind=='model':
                native=''
                if m.get('clips'):pose=None
        step=dict(op=op,args=options)
        change=(out!=raw or pose!=q.get('pose'))
        return self.remember({**q,'raw':out,'meta':m,'steps':[*q['steps'],step],'changed':change,
                        'native':native,'pose':pose,'preset':{},'tip':None})
    def commit(self,d):
        q=self.draft(d.get('handle'));m=q['meta'];steps=q['steps'];src=q['source']
        need(m['ext'] in MIMES and (steps or q['inputExt'] in ('obj','converted','html','htm','docx')),'请先试算一项加工')
        name=string(d.get('name'),'保存名称',112)
        sha=m['sha'];raw=q['raw']
        need(digest(raw)==sha,'预览内容发生变化',409)
        typ=m['kind'];summary=meta_summary(m)
        labels=[catalog.TOOLS[z['op']]['name'] for z in steps]
        stamp=' → '.join(labels) or '转为 '+m['ext'].upper()
        brief=dict(kind='saved',type=typ,sha=sha,ext=m['ext'],native=q['native'],pose=q['pose'],originId=src['id'],originVersion=src['version'],sourceHash=src['sha'],steps=steps,rig=src.get('rig',''))
        if q['pose']:summary+=f" · 试装 {q['pose']['width']} 格 / {q['pose']['yaw']}°"
        group='scene' if typ=='model' else '*'
        attrs=dict(format=m['ext'].upper())
        if typ=='model':
            attrs.update(animation='有' if m['clips'] else '无')
            brief['animated']=bool(m['clips'])
        if typ=='text':brief['chars']=m['chars']
        ident=digest([name,brief,src,VERSION])[:32]
        r=record(id='made:'+ident,name=name,scope=group,roles=['素材'],source='我的加工副本',origin=src['name'],url=src['url'],rights=src['rights'],
            level=typ,body=raw.decode('utf8') if typ=='text' else summary+' · '+stamp,
            proof='原件 '+src['sha'][:12]+' → '+sha[:12]+' · '+summary,attrs=attrs,
            tags=[catalog.LABEL[typ],'加工副本',src['name'],m['ext'],*labels],media=brief,stamp=VERSION)
        path=self.store.base/'crafted'/(sha+'.'+m['ext'])
        with self.store.tx(True) as c:
            path.parent.mkdir(exist_ok=True)
            if not path.exists():
                tmp=path.parent/('.'+uuid.uuid4().hex+'.part')
                with tmp.open('xb') as f:f.write(raw);f.flush();os.fsync(f.fileno())
                os.rename(tmp,path)
            need(digest(path.read_bytes())==sha,'已有文件与本次副本摘要不符，未覆盖',409)
            sources.write(c,r)
        return dict(resource=matcher.brief(r),sha=sha)
    def api(self,d):
        action=d.get('action')
        need(action in ('open','run','save'),'请选择加工操作')
        need(self.jobs.acquire(False),'已有两笔加工在运行，请稍后再试',429)
        try:return {'open':self.begin,'run':self.perform,'save':self.commit}[action](d)
        finally:self.jobs.release()
