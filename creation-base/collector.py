"""Optional Shicang adapter. Material stays out of daily jobs and existing museum writers."""
from common import *
import matcher, intake, urllib.request, sys, threading, shutil
from contextlib import closing
LOCK=threading.BoundedSemaphore(1)
class Adapter:
    def __init__(self,folder):
        self.folder=folder
        self.config=load(folder/'collector.json') if (folder/'collector.json').is_file() else None
    def info(self):
        return None if not self.config else dict(name=self.config['name'],scope=self.config['scope'],rights='CC0',provider='Poly Haven')
    def select(self,p,n,feed,pool):
        a,b=matcher.terms(p['profile'],n['query'],n['expand'])
        tokens=[(x,4) for x in a]+[(x,1) for x in b]
        ranks=[]
        for r in pool:
            if not (r.get('provider')=='Poly Haven' and r.get('fmt')=='poly' and 'CC0' in r.get('license','')):continue
            slug=r['slug']
            if not re.fullmatch(r'[A-Za-z0-9_-]{2,86}',slug) or r['url']!='https://api.polyhaven.com/files/'+slug: continue
            title=clean(r['title']);tags=clean(' · '.join(feed.get(slug,{}).get('tags',[])))
            score,hits=matcher.find_terms(tokens,[(title,24),(tags,8)])
            if score<25:continue
            ranks.append((score,slug,r,hits))
        ranks.sort(key=lambda x:(-x[0],x[1]))
        need(ranks,'没有同时通过分类、标题和来源检查的构件。可收紧检索词或继续找线索。',422)
        need(len(ranks)==1 or ranks[0][0]>ranks[1][0],'多个同分候选，暂不下载，请缩小检索范围。',422)
        return ranks[0][2],ranks[0][3],len(ranks)
    def acquire(self,p,n,g,step=lambda text:None):
        need(self.config and p['profile']['id']==self.config['scope'],'此配置没有模型采集器')
        intake.check(g,p,n)
        need(g['state'] in ('open','reopened'),'当前缺口已有候选',409)
        need(LOCK.acquire(False),'已有一项采集正在运行',429)
        try:
            path=self.config['tools']
            if path not in sys.path:sys.path.insert(0,path)
            from shicang.storage import Network,Problem as IntakeError
            from shicang.daily_sources import poly_reserve
            from shicang.render import prepare_model
            from shicang.model import validate
            job=self.folder/'supply'/datetime.now().strftime('%Y-%m-%d')
            net=Network(job/'cache')
            try:
                cached=(job/'cache/discovery/polyhaven-models.json').is_file()
                step('读取当日目录缓存' if cached else '向 Poly Haven 请求公开模型目录')
                feed=load(net.get('https://api.polyhaven.com/assets?t=models','discovery/polyhaven-models.json',16_000_000))
                pool=poly_reserve(feed,set())
                step(f'目录 {len(feed)} 件，按授权和类型筛到 {len(pool)} 件，正在核对标题')
                row,hits,count=self.select(p,n,feed,pool)
                src=job/'assets'/row['id']
                reuse=(job/'derived'/row['id']/'check.json').is_file() or (src/'check.json').is_file()
                step(f'标题匹配 {count} 件，'+('复核本机缓存与原件' if reuse else '获取首选模型及贴图'))
                try:
                    if (job/'derived'/row['id']/'check.json').exists():raise IntakeError('已核派生件')
                    result=prepare_model(net,row,job)
                except IntakeError as ex:
                    if not ('Blender 读取或预览失败' in str(ex) or '已核派生件' in str(ex)):raise
                    from portable_model import restore
                    step('核对原工程、贴图及环境光副本')
                    result,src=restore(job,row,net)
                if self.config.get('variantTools'):
                    from variants import placement
                    step('复核单件、预览与文件摘要' if (job/'placements'/row['id']/'check.json').is_file() else '检查是否需要拆分同形材质版本')
                    src,result=placement(job,row,src,result,self.config['variantTools'])
                step('验证网格、贴图和模型摘要，暂存到隔离目录')
                checked=validate(src/'model.glb',row)
                sha=checked['sha256']
                need(sha==result['sha256'] and result.get('preview_sha256')==digest((src/'preview.png').read_bytes()),'预览或模型摘要不匹配')
                meta=dict(provider='Poly Haven',author=row['author'],slug=row['slug'],url=row['source'],license='https://polyhaven.com/license',
                    scope=self.config['scope'],world=result.get('world'),variant=result.get('variant'),mesh=checked,at=now(),preview=result['preview_sha256'],feed=len(feed),eligible=len(pool),finalists=count,matched=hits,
                    fileSha256=digest((job/'cache'/row['id']/'files.json').read_bytes()))
                # Immutable, content-addressed copy of the verified supplier record.
                bundle=self.folder/'bundles'/sha
                if not bundle.exists():
                    temp=bundle.with_name('.prepare-'+uid());temp.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copytree(src,temp)
                    (temp/'supply-record.json').write_text(dump(meta),'utf8')
                    temp.rename(bundle)
                need(digest((bundle/'model.glb').read_bytes())==sha,'隔离目录与实测摘要不相符')
                item=dict(name=row['title'],origin=row['author']+' / Poly Haven',rights='CC0 1.0 · https://polyhaven.com/license',
                  roles=['素材','参考'],tags=[n['query'],row['slug'],*hits][:15],url=row['source'],
                  body=f"GLB · {checked['meshes']} 个网格 · {checked['triangles']} 个三角面 · {checked['images']} 张贴图 · {checked['animations']} 段内置动画。附独立源工程。实装尺寸与用途另验。",
                  attrs={'format':'GLB','license':'CC0 1.0','animation':'有' if checked['animations'] else '无'},
                  proof=f"拾藏校验材质、几何与文件摘要，Blender 离线生成预览。SHA-256 {sha}")
                if result.get('variant',{}).get('split'):
                    item['body']+=' 已从同形多材质包拆出单件，保留完整多款原包。'
                if result.get('variant'):
                    x=result['variant'].get('derived') or result['variant']['format']
                    item['proof']+=' · glTF Validator 错误 '+str(x['numErrors'])+'，警告 '+str(x['numWarnings'])+'。'
                if result.get('world'):
                    item['body']+=' 原生工程缺少世界贴图。保留原件，另附使用中性环境光的可编辑副本。'
                    item['proof']+=' · 网格与材质绑定未变，原生贴图复核 '+str(len(result['world']['maps']))+' 张。'
                r=intake.normalize(p['profile'],item,'验收回件')
                r=record(**{**r,'asset':dict(kind='glb',sha=sha,details=load(bundle/'supply-record.json')),'id':'bundle:'+sha})
                return r,dict(downloaded=len(feed),screened=len(pool),matched=count,slug=row['slug'],sha=sha)
            except IntakeError as ex:
                err=str(ex)
                raise Problem('拾藏未完成本次入库检查。'+(err if re.fullmatch(r'[\w\u3400-\u9fff.,， 。·、：()（）/-]{1,105}',err) else '请核对服务状态及供应方文件。'),422) from ex
            finally:net.client.close()
        except (OSError,KeyError,ValueError,ImportError) as ex:
            raise Problem('采集源或本机依赖暂时不可用。'+type(ex).__name__,503) from ex
        finally:LOCK.release()
    def object_file(self,sha,preview=False):
        need(re.fullmatch('[a-f0-9]{64}',sha or ''),'对象标识无效')
        bundle=self.folder/'bundles'/sha
        need(bundle.is_dir(),'未找到此批次',404)
        raw=(bundle/('preview.png' if preview else 'model.glb')).read_bytes()
        need(digest(raw)==(load(bundle/'supply-record.json')['preview'] if preview else sha),'文件内容已改变，拒绝发送',409)
        return raw
    def deliver(self,r,port):
        """The receiving service keeps a separate user asset, never overwrites an instance."""
        need(self.config and port in self.config['receivers'],'未授权的接收工具')
        if r['id'].startswith('made:'):
            from studio import stored
            data=stored(self.folder,r);sha=r['media']['sha']
            need(r['media']['ext']=='glb','仅支持 GLB 回装')
        else:
            sha=r['asset']['sha'];data=self.object_file(sha)
            need(r['id']=='bundle:'+sha and len(data)<100_000_000,'资源与交付版本不一致')
        path='http://127.0.0.1:'+str(port)
        import sources
        try:
            info=sources.fetch_local(path+'/api/health')
            need(info.get('service')==self.config['receivers'][port],'接收程序与登记服务不符',409)
            req=urllib.request.Request(path+'/api/import?'+urllib.parse.urlencode({'name':r['name']+'.glb'}),data=data,
                 headers={'X-Studio':'battlemap-3d','Content-Type':'model/gltf-binary','Origin':path})
            with urllib.request.build_opener(urllib.request.ProxyHandler({}),intake.NoRedirect).open(req,timeout=30) as res:
                row=json.loads(res.read(128000))
            need(row.get('key')=='own:'+sha[:32],'接收方未确认相同原件',409)
            return row['key']
        except (OSError,KeyError,ValueError) as ex:
            raise Problem('接收工具没有确认保存，保留回件以便重试。',503) from ex

