"""Versioned local saves, strict render package reader, one foreground Cycles job per service."""
import datetime,math,os,re,struct,subprocess,threading,time,uuid
from catalog import APP,CACHE,ROOT,DATA,RENDER,pack,decodeglb,cleanname,checkfile,read,atomic
from pathlib import Path
import shutil
BLENDER=Path(os.environ.get('BLENDER') or shutil.which('blender') or APP/'bin/blender')
WORKER=APP/'server'/'cycles.py'
LOCK=threading.Lock()
SUFFIX='.battlemap.json'
FILES={'light':'去材质明暗.png','faces':'面块标定.png','draft':'结构线稿.png','coded':'结构线分型.png','pens':'结构线分层.ora','lines':'结构灰稿.png','flat':'分区合成.png','gray':'分层灰形.png','zones':'分区色标.png','ora':'可编辑分层.ora','svg':'灰形矢量.svg','png':'统一渲染.png','blend':'场景.blend','glb':'搭景.glb','json':'制作单.json','view':'视口输出.png','source':'编辑工程.battlemap.json','top':'战术俯视.png','vtt':'战术俯视.uvtt'}
def now():return datetime.datetime.now().astimezone().isoformat(timespec='seconds')
def stamp():return datetime.datetime.now().strftime('%Y%m%d-%H%M%S-')+uuid.uuid4().hex[:5]
def ref(p):
 return {'id':p.name,'name':p.name[22:-len(SUFFIX)],'at':p.stat().st_mtime,'size':p.stat().st_size}
def versions():
 return sorted([ref(p)for p in DATA.glob('*'+SUFFIX) if re.fullmatch(r'\d{8}-\d{6}-[0-9a-f]{5}_.+\.battlemap\.json',p.name)and p.is_file()],key=lambda v:v['at'],reverse=True)
def path_id(root,s):
 if not re.fullmatch(r'\d{8}-\d{6}-[0-9a-f]{5}_[^/\\:*?<>|"\x00-\x1f]{1,90}',s):raise ValueError('版本号无效')
 f=root/s
 if f.resolve().parent!=root.resolve():raise ValueError('非法路径')
 return f
def validate(d):
 if not isinstance(d,dict) or d.get('version')!=1 or type(d.get('tiles'))!=list or len(d['tiles'])>100000 or not isinstance(d.get('grid'),dict):raise ValueError('请使用场景工坊的 .battlemap.json 工程')
 for x in (d.get('width'),d.get('height'),d['grid'].get('size')):
  if type(x)not in (int,float)or not 1<=x<=65536:raise ValueError('地图尺寸超出范围')
 return d
def save(d):
 validate(d)
 f=DATA/(stamp()+'_'+cleanname(d.get('name','场景'))+SUFFIX)
 if f.exists():raise ValueError('文件重名，请重试')
 atomic(f,pack(d));return ref(f)
def get_file(i,kind):
 if kind not in FILES:raise ValueError('文件类型无效')
 return checkfile(RENDER,path_id(RENDER,i)/FILES[kind])
def get_job(f):
 out=read(f/'state.json')
 out.update(path=str(f),files=[k for k,s in FILES.items()if(f/s).is_file()and (k not in ('png','blend')or out['state']=='done')])
 return out
def latest():
 items=[]
 for f in sorted(RENDER.glob('*_*/state.json'),reverse=True):
  try:
   j=get_job(path_id(RENDER,f.parent.name))
   if j['state']in ('preparing','busy')and j['id']!=runner.id:j.update(state='interrupted',message='服务已退出，本次任务未确认完成')
   items.append(j)
  except (KeyError,OSError,ValueError):continue
  if len(items)>=50:break
 return items
def finite(val,lo,hi):
 if type(val)not in (float,int)or not math.isfinite(val)or not lo<=val<=hi:raise ValueError('机位或场景参数超出范围')
def unpack(p):
 if len(p)<5:raise ValueError('空场景包')
 n,=struct.unpack_from('<I',p)
 if n>48000000:raise ValueError('工程超过 48 MB，请缩小底图')
 import json
 meta=json.loads(p[4:4+n])
 if not isinstance(meta,dict):raise ValueError('工程信息无效')
 d=validate(meta.pop('project'))
 if meta['kind']not in ('cycles','glb','view','top'):raise ValueError('格式无效')
 raw=p[4+n:]
 if meta['kind']in ('cycles','glb'):
  j,b=decodeglb(raw)
  if any(j.get(k)for k in ('images','textures','animations','skins'))or any(k not in ('KHR_materials_unlit','KHR_materials_emissive_strength','KHR_mesh_quantization','KHR_materials_specular')for k in j.get('extensionsUsed',[])):raise ValueError('仅接收工作台生成的静态几何')
  if len(j['meshes'])>35000 or len(j.get('nodes',[]))>60000:raise ValueError('拆分场景后再渲染')
  for x in j.get('bufferViews',[]):
   if x.get('buffer',0)!=0 or x.get('byteOffset',0)<0 or x.get('byteLength',0)<0 or x['byteLength']+x.get('byteOffset',0)>len(b):raise ValueError('场景数据不完整')
  camera=meta['camera']
  if len(camera['world'])!=16 or len(camera['target'])!=3:raise ValueError('缺少相机')
  for x in [*camera['world'],*camera['target']]:finite(x,-1e5,1e5)
  finite(camera['fov'],1,150)
  finite(camera['span'],.001,1e4)
  if camera['type']not in ('perspective','ortho'):raise ValueError('机位参数无效')
  finite(meta['radius'],.01,1e4)
  for k in ('base','rail','black','trim','oxide','stone','light','pool','bg'):
   if not re.fullmatch('#[0-9a-fA-F]{6}',meta['colors'][k]):raise ValueError('材质表无效')
  finite(meta['azimuth'],-360,360);finite(meta['power'],.2,4)
  if meta['samples']not in (6,12,24,48,64):raise ValueError('采样参数无效')
 else:
  if raw[:16]!=b'\x89PNG\r\n\x1a\n\0\0\0\rIHDR'or struct.unpack('>II',raw[16:24])!=(meta['width'],meta['height']):raise ValueError('没有收到完整图像')
 for k in ('width','height'):
  if type(meta[k])!=int or not 64<=meta[k]<=8192:raise ValueError('图像尺寸无效')
 if meta['width']*meta['height']>34000000:raise ValueError('图像过大')
 return d,meta,raw
class Runner:
 def __init__(self):
  self.id=None;self.ps=None;self.cancelled=False
 def begin(self,p):
  d,meta,raw=unpack(p)
  cycles=meta['kind']=='cycles'
  with LOCK:
   if cycles and self.id:raise ValueError('已有一个离线出图任务，请等候或停止该任务')
   if cycles and not BLENDER.is_file():raise ValueError('本机 Blender 路径失效，仍可使用视口出图')
   key=stamp()+'_'+cleanname(d['name']);folder=RENDER/key
   folder.mkdir()
   meta.update(id=key,created=now())
   atomic(folder/FILES['json'],pack(meta))
   atomic(folder/FILES['source'],pack(d))
   k=meta['kind']if not cycles else 'glb'
   atomic(folder/FILES[k],raw)
   if k=='top'and isinstance(meta.get('vtt'),dict):
    import base64
    atomic(folder/FILES['vtt'],pack({**meta['vtt'],'image':base64.b64encode(raw).decode('ascii')}))
   state={'id':key,'name':d['name'],'kind':meta['kind'],'state':'busy' if cycles else 'done','message':'准备 Blender 场景' if cycles else '已写入本机','created':meta['created'],'width':meta['width'],'height':meta['height'],'style':meta.get('style'),'samples':meta.get('samples')}
   atomic(folder/'state.json',pack(state))
   first=get_job(folder)
   if cycles:
    self.id=key;self.cancelled=False;self.ps=None
    threading.Thread(target=self._execute,args=(folder,state),daemon=False).start()
   return first
 def _execute(self,folder,st):
  def update(code,msg):
   st.update(state=code,message=msg)
   atomic(folder/'state.json',pack(st))
  try:
   env=os.environ.copy();tmp=CACHE/'blender';tmp.mkdir(exist_ok=True,parents=True)
   env.update(TEMP=str(tmp),TMP=str(tmp),TMPDIR=str(tmp),PYTHONIOENCODING='utf-8',BLENDER_USER_CONFIG=str(tmp/'config'),BLENDER_USER_SCRIPTS=str(tmp/'scripts'))
   with (folder/'cycles.log').open('wb')as log:
    p=subprocess.Popen([str(BLENDER),'-b','--factory-startup','--disable-autoexec','-t','6','--python-exit-code','3','--python',str(WORKER),'--',str(folder)],cwd=folder,env=env,stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    self.ps=p
    if self.cancelled:p.terminate()
    msg=''
    while p.poll()is None:
     time.sleep(.85)
     try:
      f=folder/'progress.txt';v=f.read_text('utf8').strip()if f.exists()else ''
      if v and v!=msg:
       update('busy',v[:95]);msg=v
     except OSError:pass
    if self.cancelled:update('cancelled','已停止，保留工程与输出记录')
    elif p.returncode or not all((folder/FILES[k]).is_file()for k in ('png','blend')):update('error','出图未完成，请在该目录查看 cycles.log')
    else:update('done','渲染完成')
  except Exception as ex:
   update('error','本机渲染遇到问题 · '+str(ex)[:95])
  finally:
   with LOCK:self.id=self.ps=None
 def cancel(self,id_):
  with LOCK:
   if id_!=self.id or not id_:raise ValueError('任务已结束或不属于当前服务')
   self.cancelled=True
   if self.ps and self.ps.poll()is None:self.ps.terminate()
   return {'ok':True}
runner=Runner()
