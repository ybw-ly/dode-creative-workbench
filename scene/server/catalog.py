"""A read-only model adapter. Only paths resolved from the museum's indexes are exposed."""
import base64,hashlib,io,json,math,os,re,struct,time,threading,uuid
from pathlib import Path
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
APP=ROOT
ORIGINAL=APP
MUSE=Path(os.environ.get('SCENE_MUSEUM',APP/'dist/library'))
CAB=MUSE
CACHE=APP/'data/cache'
DATA=Path(os.environ.get('SCENE_PROJECTS',str(APP/'data/projects')))
RENDER=Path(os.environ.get('SCENE_RENDERS',str(APP/'data/renders')))
IMPORTED=DATA/'导入件'
for p in (CACHE,DATA,RENDER,IMPORTED):p.mkdir(exist_ok=True,parents=True)
def read(p):return json.loads(p.read_text('utf-8-sig'))
def pack(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8')
def atomic(path,b):
 path.parent.mkdir(exist_ok=True,parents=True)
 t=path.with_suffix('.'+uuid.uuid4().hex+'.tmp')
 t.write_bytes(b);os.replace(t,path)
def inside(parent,val):
 if not val or any(t in str(val).replace('\\','/').split('/') for t in ('..','.')) or Path(val).is_absolute():raise ValueError('来源地址无效')
 f=parent/val
 if not f.absolute().is_relative_to(parent.absolute()):raise ValueError('超出来源目录')
 return f
def checkfile(parent,path):
 if not path.resolve().is_relative_to(parent.resolve())or not path.is_file():raise FileNotFoundError('原件路径不可用')
 return path
def cacheid(p,tag):
 a=p.stat()
 return hashlib.sha256((tag+str(p)+str(a.st_size)+str(a.st_mtime_ns)).encode()).hexdigest()
def decodeglb(buf):
 magic,vs,n,hsize,ht=struct.unpack_from('<4sIIII',buf)
 if magic!=b'glTF' or ht!=0x4E4F534A or vs!=2 or n>len(buf)or hsize>32000000:raise ValueError('需要二进制 glTF 2 场景')
 hdr=json.loads(buf[20:20+hsize])
 if any('uri'in v for v in hdr.get('buffers',[])) or len(hdr.get('buffers',[]))!=1:raise ValueError('需要单文件 GLB，不能引用外部几何')
 if not hdr.get('meshes'):raise ValueError('模型没有网格')
 if not all(x in ('KHR_materials_unlit','KHR_materials_emissive_strength','KHR_materials_pbrSpecularGlossiness','KHR_texture_transform','KHR_mesh_quantization')or x.startswith('KHR_materials_')for x in hdr.get('extensionsRequired',[])):raise ValueError('请先导出未压缩的独立 GLB')
 start=20+hsize
 size,tag=struct.unpack_from('<II',buf,start)
 if tag!=0x004e4942 or start+8+size>n:raise ValueError('损坏的 GLB 数据')
 return hdr,memoryview(buf)[start+8:start+8+size]
def geometry(buf):
 # Geometry is read without fetching old textures or executing third party programs.
 # The original node names, morph targets and bind matrices survive. Mapped UVs remain available.
 j,b=decodeglb(buf)
 for m in j.get('meshes',[]):
  for a in m['primitives']:
   if any(e in a.get('extensions',{}) for e in ('KHR_draco_mesh_compression','EXT_meshopt_compression')):raise ValueError('请先导出无压缩 GLB')
 used=set()
 for a in j.get('accessors',[]):
  for v in (a,a.get('sparse',{}).get('indices',{}),a.get('sparse',{}).get('values',{})):
   if 'bufferView'in v:used.add(v['bufferView'])
 blob=bytearray();idx={};views=[]
 for i,view in enumerate(j['bufferViews']):
  if i not in used:continue
  if view.get('extensions',{}).get('EXT_meshopt_compression'):raise ValueError('请先解压网格')
  length=view['byteLength'];offset=view.get('byteOffset',0)
  if offset<0 or length<0 or offset+length>len(b)or len(blob)+length>195000000:raise ValueError('无效的几何数据')
  idx[i]=len(views);views.append(dict(view,byteOffset=len(blob)))
  blob.extend(b[offset:offset+length]);blob.extend(b'\0'*(-len(blob)%4))
 for a in j.get('accessors',[]):
  for v in (a,a.get('sparse',{}).get('indices',{}),a.get('sparse',{}).get('values',{})):
   if 'bufferView'in v:v['bufferView']=idx[v['bufferView']]
 j['buffers']=[{'byteLength':len(blob)}];j['bufferViews']=views
 for k in ('extensions','extensionsUsed','extensionsRequired','animations','cameras','images','textures','samplers'):j.pop(k,None)
 for n in j.get('nodes',[]):n.pop('camera',None);n.pop('extensions',None)
 for m in j.get('meshes',[]):
  for a in m['primitives']:a.pop('extensions',None)
 j['materials']=[{'name':str(m.get('name')or 'surface')[:80],'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[.73,.72,.66,1],'metallicFactor':0,'roughnessFactor':.76}}for m in j.get('materials',[])]
 raw=pack(j);raw+=b' '*(-len(raw)%4)
 return struct.pack('<4sIIII',b'glTF',2,28+len(raw)+len(blob),len(raw),0x4e4f534a)+raw+struct.pack('<II',len(blob),0x004e4942)+blob
def obj_icon(p):
 points=[];faces=[]
 for l in p.read_text('utf-8-sig',errors='ignore').splitlines():
  if l.startswith('v '):
   x,y,z=map(float,l.split()[1:4])
   points.append((.84*x+.54*y,.32*x-.50*y-.806*z,-.435*x+.68*y-.59*z))
  if l.startswith('f '):
   f=[int(t.split('/')[0])-1 for t in l.split()[1:]]
   for j in range(1,len(f)-1):faces.append((f[0],f[j],f[j+1]))
 if not points or not faces:raise ValueError('无预览')
 X,Y,Q=zip(*points)
 w,h=max(X)-min(X),max(Y)-min(Y);ratio=360/max(w,h,.0001)
 coords=[((x-min(X)-w*.5)*ratio+208,(y-min(Y)-h*.5)*ratio+208)for x,y,z in points]
 im=Image.new('RGBA',(416,416));draw=ImageDraw.Draw(im)
 for a,b,c in sorted(faces,key=lambda q:-sum(Q[i]for i in q)):
  p1,p2,p3=(points[x]for x in(a,b,c))
  x,y,z=[m-u for m,u in zip(p2,p1)];A,B,C=[m-u for m,u in zip(p3,p1)]
  al,be,ga=y*C-z*B,z*A-x*C,x*B-y*A
  L=(al*al+be*be+ga*ga)**.5+1e-10
  k=round(88+143*abs((al*.32+be*.74+ga*.59)/L))
  draw.polygon([coords[a],coords[b],coords[c]],fill=(k+9,k+6,k,255))
 return im
def thumb(p,kind):
 with Image.open(p)as im:
  im.thumbnail((376,320));return im.convert('RGBA')
def takepng(p):
 b=io.BytesIO();p.thumbnail((272,250));p.save(b,format='WEBP',quality=86);return b.getvalue()
def import_id(raw):return 'own:'+hashlib.sha256(raw).hexdigest()[:32]
def cleanname(v):
 return re.sub(r'[<>:"/\\|?*\x00-\x1f]','_',str(v)).strip('. ')[:48]or '我的物件'
class Catalog:
 def __init__(self):
  self.lock=threading.Lock();self.entries={};self.status={};self.loaded=False
  self.pins={}
 def load(self):
  with self.lock:
   errors=[];resolved={}
   def register(item,model,preview,source,folder):
    if model.suffix.lower()not in ('.glb','.obj','.vrm'):return
    if model.is_file():
     stat=model.stat()
     item['revision']=str(stat.st_size)+'-'+str(stat.st_mtime_ns)
    item.update(kind=model.suffix[1:].upper(),path=str(model),parent=str(folder))
    resolved[item['key']]=(item,model,preview,source)
   try:
    main=read(MUSE/'library.json')['items'] if (MUSE/'library.json').is_file() else []
    for i,z in enumerate(main):
     title=(z.get('cn')or z.get('name')or z['id']).strip()
     ref=inside(MUSE,z['model'])
     register(dict(key='m:'+z['id'],id=z['id'],name=title,en=z.get('name',''),desc=str(z.get('desc',''))[:320],cat=z['cat'],tags=z.get('tags',[]),series=z.get('series',''),license=z.get('license','未标注'),author=z.get('author',''),count=z.get('triangles',0),size=z.get('size',0),family='main',order=i),ref,inside(MUSE,z['preview']),MUSE,ref.parent)
   except (OSError,ValueError,KeyError)as e:errors.append('主馆索引不可读，请检查素材目录。')
   # Optional components follow the same public manifest as independent objects.
   for item in resolved.values():
    row=item[0]
    if row['id'].startswith('group/'):
     row.update(family='group',group=row['id'][6:],object=row['id'].split('/')[1])
    elif row['id'].startswith('piece/'):
     row.update(family='piece',group=row['id'][6:].rsplit('/',1)[0],object=row['id'].split('/')[1])
   for p in IMPORTED.glob('own-*.json'):
    try:
     z=read(p);file=inside(IMPORTED,z['file'])
     register(z,file,None,IMPORTED,IMPORTED)
    except (OSError,ValueError,KeyError):continue
   if not resolved and self.entries:
    self.status['issues']=errors;return
   self.entries=resolved;self.loaded=True
   self.status={'root':str(MUSE),'cab':str(CAB),'items':[r[0]for r in resolved.values()],'issues':errors,'revision':int(time.time())}
 def upload(self,name,raw):
  ext=Path(name).suffix.lower()
  if ext not in ('.obj','.glb','.vrm'):raise ValueError('请导入 GLB、VRM 或 OBJ')
  k=import_id(raw)
  if k in self.entries:return self.entries[k][0]
  if ext=='.obj':
   if b'\nv ' not in raw[:2000000]or b'\nf 'not in raw:raise ValueError('OBJ 中找不到网格')
  else:geometry(raw)
  path=IMPORTED/(k.replace(':','-')+ext)
  if not path.exists():atomic(path,raw)
  body=dict(key=k,id=k,name=cleanname(Path(name).stem),family='own',tags=['自建'],cat='我的素材',file=path.name,desc='外部导入的本机副本',size=len(raw),license='来源自行核对')
  atomic(path.with_suffix('.json'),pack(body));self.load()
  return self.entries[k][0]
 def file(self,k,icon=False):
  if not self.loaded:self.load()
  if k not in self.entries:raise FileNotFoundError('馆藏编号不存在，请刷新素材库')
  item,p,thumbpath,base=self.entries[k]
  path=checkfile(base,thumbpath if icon and thumbpath else p)
  if icon:
   dest=CACHE/'thumb'/(cacheid(path,'p3')+'.webp')
   if not dest.exists():
    if thumbpath:im=thumb(path,item['kind'])
    elif item['kind']=='OBJ'and path.stat().st_size<4000000:im=obj_icon(path)
    else:return None
    atomic(dest,takepng(im))
   return dest
  if p.suffix.lower()=='.obj':return p
  dest=CACHE/'mesh'/(cacheid(p,'m2')+'.glb')
  if not dest.is_file():atomic(dest,geometry(p.read_bytes()))
  return dest
