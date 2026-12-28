"""Reusable structure drawings. Content-addressed, local, additive only."""
from pathlib import Path
import base64,hashlib,time,io,re,json,math
from PIL import Image
import catalog,flat
from catalog import atomic,read,pack,cleanname,checkfile
def folder():
 p=catalog.DATA/'结构件'
 if not p.resolve().is_relative_to(catalog.DATA.resolve()):raise ValueError('结构件库目录超出工程文件夹')
 return p
def identity(k):
 if not re.fullmatch('[a-f0-9]{24}',k):raise ValueError('错误的结构件编号')
 return k
def get(k):
 r=folder()
 return read(checkfile(r,r/(identity(k)+'.shape.json')))
def items():
 root=folder()
 entries=[]
 for f in root.glob('*.preview.json'):
  if f.is_symlink()or not re.fullmatch('[a-f0-9]{24}.preview.json',f.name):continue
  try:
   item=read(f)
   if (root/(identity(item['key'])+'.shape.json')).is_file():entries.append(item)
  except (OSError,ValueError,KeyError,TypeError):continue
 return sorted(entries,key=lambda v:v['at'],reverse=True)
def check_graph(o,unit):
 for layer in o['layers']:
  if unit and layer.get('print'):raise ValueError('请去掉材质底片后再存结构')
  ids={s['id']:s for s in layer['shapes']}
  for s in layer['shapes']:
   seen={s['id']};p=s
   j=p.get('joint')
   if j:
    if p.get('graph')or p.get('mount')or not isinstance(j,dict)or not all(isinstance(j.get(k),list)and len(j[k])==2 for k in ('at','pin')):raise ValueError('关节格式不合法')
    if not all(type(u)in(float,int)and abs(u)<1e6 for u in j['at']+j['pin']+[j.get('turn'),j.get('rw'),j.get('rh')]):raise ValueError('关节参数无效')
    if j['rw']<=0 or j['rh']<=0 or ids.get(j.get('to'),{}).get('graph'):raise ValueError('关节比例或父件不合法')
   if p.get('mount')and (not p.get('graph')or not ids.get(p['mount'],{}).get('graph')):raise ValueError('构件缺少接合面')
   while p.get('mount')or p.get('joint'):
    parent=p.get('mount')or p['joint'].get('to')
    if parent in seen or parent not in ids or len(seen)>64:raise ValueError('构件接口不完整或形成循环')
    seen.add(parent);p=ids[parent]
   g=s.get('graph')
   if g is None:continue
   if not isinstance(g,dict)or g.get('kind')not in ('story','cargo','step','clock','roof','base')or not isinstance(g.get('family'),str):raise ValueError('无法识别的构件类型')
   for k,lo,hi in [('count',0,8),('side',0,6),('seam',.3,.85),('ratio',.15,1.6),('slope',.01,.25),('depth',.04,.32),('open',.24,.91),('sill',.015,.48),('inset',-.1,.1)]:
    if k in ('count','side')and type(g.get(k))!=int:raise ValueError('开间数必须为整数')
    if type(g.get(k))not in (float,int)or not lo<=g[k]<=hi:raise ValueError('结构件参数错误 · '+k)
 return o
def store(body):
 if body.get('format')!='studio.shape/1' or not isinstance(body.get('name'),str):raise ValueError('请选择 .shape.json 结构件')
 name=cleanname(body['name'])[:52]
 o=flat.valid(body['art'],unit=True)
 n=sum(len(z['shapes'])for z in o['layers'])
 if not n:raise ValueError('请先添加至少一个实心形体')
 g=sum(sum(bool(s.get('graph'))for s in z['shapes'])for z in o['layers'])
 data=pack(dict(format='studio.shape/1',name=name,art=o))
 if len(data)>18*1024*1024:raise ValueError('结构件过大，请分区另存')
 key=hashlib.sha256(data).hexdigest()[:24]
 root=folder()
 meta=root/(key+'.preview.json')
 if meta.exists()and (root/(key+'.shape.json')).is_file():return read(checkfile(root,meta))
 with flat.GUARD:
  im=Image.fromarray(flat.merge(o,'lines'))
  roi=im.getbbox()
  if not roi:raise ValueError('没有可见实心形体，请连同被扣除的主体一起入库')
  im=im.crop(roi);im.thumbnail((234,164),Image.Resampling.LANCZOS)
  out=io.BytesIO();im.save(out,'WEBP',quality=89)
 record=dict(name=name,key=key,parts=n,zones=len(o['layers']),modules=g,at=round(time.time()*1000),photo='data:image/webp;base64,'+base64.b64encode(out.getvalue()).decode())
 atomic(root/(key+'.shape.json'),data)
 atomic(meta,pack(record))
 return record
