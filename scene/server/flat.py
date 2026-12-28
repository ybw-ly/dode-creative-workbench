"""Local 2D value-block painter. Coverage is a separate, immutable channel."""
from __future__ import annotations
import hashlib,io,math,time,re,os,zipfile,threading,json,xml.etree.ElementTree as ET
import cv2
import numpy as np
from PIL import Image
import catalog,jobs,linework,faces
from catalog import APP,ORIGINAL,CACHE,pack,read,atomic,inside,checkfile,cleanname
from urllib.parse import unquote
cv2.setNumThreads(3)
GUARD=threading.Lock()
MANIFEST=ORIGINAL/'dist/assets/library/manifest.json'
COLLECTION=APP/'dist/silhouettes.json'
def plate_dir():return catalog.DATA/'分区底片'
def path_of(key):
 if not re.fullmatch('[a-f0-9]{32}',key):raise ValueError('不是有效的分区底片')
 return plate_dir()/(key+'.png')
def get(key):return checkfile(plate_dir(),path_of(key))
def read_img(file):
 a=cv2.imdecode(np.fromfile(file,np.uint8),cv2.IMREAD_UNCHANGED)
 if a is None:raise ValueError('无法读取二维素材')
 return a
def encode(img):
 return cv2.imencode('.png',cv2.cvtColor(img,cv2.COLOR_RGBA2BGRA)if img.ndim==3 and img.shape[2]==4 else img,[cv2.IMWRITE_PNG_COMPRESSION,3])[1].tobytes()
def store(image):
 raw=encode(image)
 key=hashlib.sha256(raw).hexdigest()[:32];p=path_of(key)
 if not p.exists():atomic(p,raw)
 return key
def load(key,w,h):
 m=read_img(get(key))
 if m.shape!=(h,w,4):raise ValueError('分区底片尺寸与画板不符')
 return cv2.cvtColor(m,cv2.COLOR_BGRA2RGBA)
def silhouette(raw,threshold=80):
 with Image.open(io.BytesIO(raw))as im:
  if im.width*im.height>18000000:raise ValueError('请将参考图缩至 1800 万像素以内')
  im.thumbnail((1450,1450));im=im.convert('RGBA')
  a=np.asarray(im)
 h,w=a.shape[:2]
 alpha=a[:,:,3]
 method='透明通道'
 if np.mean(alpha<200)>.004:
  m=np.uint8(alpha>threshold)*255
 else:
  y=cv2.cvtColor(a,cv2.COLOR_RGBA2GRAY)
  if threshold==80:
   _,m=cv2.threshold(y,0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU)
  else:_,m=cv2.threshold(y,threshold,255,cv2.THRESH_BINARY)
  if np.mean(np.concatenate([m[0],m[-1],m[:,0],m[:,-1]]))>127:m=255-m
  method='明度阈值 · 请复核轮廓'
 if m.sum()<255*9:raise ValueError('没有识别到灰形，请换有透明背景的图片')
 rings=[]
 for spread in [0,2,5,11]:
  k=max(1,int(spread*.003*max(w,h)))
  x=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k*2+1,k*2+1)))
  cs,_=cv2.findContours(x,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
  batch=[]
  for c in sorted(cs,key=cv2.contourArea,reverse=True)[:14]:
   if cv2.contourArea(c)<max(1,(spread+.12)*h*w*.00025):continue
   pts=cv2.approxPolyDP(c,max(.92,spread*.0028*max(w,h)),True).reshape(-1,2)
   if len(pts)<3:continue
   batch.append(np.round(pts/np.array([w,h]),5).ravel().tolist())
  rings.append(batch or (rings[-1]if rings else []))
 if not rings[0]:raise ValueError('轮廓太小，请用多边形手工标出')
 return {'width':w,'height':h,'rings':rings,'method':method,'lines':linework.extract(cv2.cvtColor(a,cv2.COLOR_RGBA2GRAY),m)}
def take_tile(i):
 if not isinstance(i,int):raise ValueError('缺少平面道具编号')
 z=read(MANIFEST)
 if not 0<=i<len(z['images']):raise ValueError('平面道具不存在')
 x=z['images'][i];d=ORIGINAL/'dist'
 f=checkfile(d,inside(d,unquote(x['url']).lstrip('/')))
 return silhouette(f.read_bytes())
def valid(o,unit=False):
 if not isinstance(o,dict)or o.get('version')!=1 or type(o.get('w'))!=int or type(o.get('h'))!=int or not (128<=o['w']<=3200 and 128<=o['h']<=2400 and o['w']*o['h']<=5500000):raise ValueError('无效的二维画板尺寸')
 def num(x,lo,hi):return type(x) in (int,float)and lo<=x<=hi
 layers=o['layers'];parts=0;keys=set();count=0
 if not isinstance(layers,list)or not 0<len(layers)<=64:raise ValueError('当前画板支持 1 到 64 个分区')
 for l in layers:
  if not isinstance(l.get('id'),str)or l['id']in keys or not num(l.get('opacity',1),0,1)or not num(l.get('detail',1),0,3)or not num(l.get('seed',0),0,1000000000)or not num(l.get('gray',128),0,255):raise ValueError('分区参数不合法')
  if not isinstance(l.get('name'),str)or not isinstance(l.get('mat'),str)or not isinstance(l['shapes'],list)or not re.fullmatch(r'[\w-]{1,80}',l['id']):raise ValueError('分区信息不完整')
  for obj in (o,l):
   for field,default,high in [('ink',.5,1),('line',.5,1),('weight',1,4),('lines',.5,1)]:
    if not num(obj.get(field,default),0,high):raise ValueError('线条参数有误')
  keys.add(l['id']);ident=set()
  for s in l['shapes']:
   parts+=1
   if not isinstance(s.get('id'),str)or not re.fullmatch(r'[\w-]{1,94}',s['id'])or s['id'] in ident or not isinstance(s.get('name'),str)or not s.get('pts')or not num(s.get('line',.5),0,1):raise ValueError('形体名称、编号或线条有误')
   ident.add(s['id'])
   if faces.label(s,l) not in faces.ROLES or len(s.get('facets',[]))>600:raise ValueError('面标记超出有效范围')
   if any(k not in ('form','ornament','manual','omit') for k in (s.get('edits')or {}).values()):raise ValueError('内线标记无效')
   for f in s.get('facets',[]):
    p=f['pts'];count+=len(p)//2
    if len(p)<6 or len(p)%2 or not all(num(v,-10,10)for v in p)or not num(f.get('value',0),-255,255)or f['role']not in faces.ROLES or not isinstance(f.get('mat','inherit'),str):raise ValueError('面标记有误')
   for opt in s.get('variants',[]):
    for curve in opt:
     if len(curve)<6 or len(curve)%2 or not all(num(v,-10,10)for v in curve):raise ValueError('备选轮廓数据有误')
   if not all(num(s[k],-20000,20000)for k in ('cx','cy','rot'))or not all(num(s[k],.02,15000)for k in ('w','h'))or not num(s.get('v',0),-255,255):raise ValueError('形体参数无效')
   for p in s['pts']+(s.get('lines')or [])+(s.get('strokes')or []):
    if not isinstance(p,list)or len(p)<4 or len(p)%2 or not all(num(x,-10,10)for x in p):raise ValueError('轮廓数据无效')
    count+=len(p)//2
 if not num(o.get('angle',-36),-360,360)or count>220000 or parts>3000:raise ValueError('形体过多或灯光数据无效')
 import units
 return units.check_graph(o,unit)
def points(s):
 a=s['rot']*math.pi/180;sn,cs=math.sin(a),math.cos(a)
 rot=np.array([[cs,sn],[-sn,cs]],np.float32)
 return [((np.array(path,dtype=np.float32).reshape(-1,2)-.5)*np.array([s['w'],s['h']],np.float32))@rot+np.array([s['cx'],s['cy']],np.float32)for path in s['pts']]
def cropmask(o,s):
 ps=points(s)
 if not ps:return
 a=np.vstack(ps)
 x,y=np.maximum(np.floor(np.min(a,axis=0)).astype(int)-4,0)
 r,b=np.minimum(np.ceil(np.max(a,axis=0)).astype(int)+5,[o['w'],o['h']])
 if r<=x or b<=y:return
 paths=[np.rint((q-[x,y])*16).astype(np.int32)for q in ps]
 mask=np.zeros((b-y,r-x),np.uint8)
 for path in paths:cv2.fillPoly(mask,[path],255,lineType=cv2.LINE_AA,shift=4)
 return int(x),int(y),mask
def composite(bg,fg):
 return np.asarray(Image.alpha_composite(Image.fromarray(bg),Image.fromarray(fg))).copy()
def over(bg,region,rgb,mask):
 x,y=region;h,w=mask.shape
 if np.isscalar(rgb):rgb=np.full((h,w,3),rgb,np.uint8)
 elif len(rgb.shape)==1:rgb=np.broadcast_to(rgb,(h,w,3))
 fg=np.dstack((rgb,mask))
 bg[y:y+h,x:x+w]=composite(bg[y:y+h,x:x+w],fg)
def rgb(s):return np.array(list(bytes.fromhex(s.lstrip('#'))),np.float32)
def tone(c,d,f):return c+(d-c)*f[...,None]
def ramp(t,keys,stops):
 a=np.empty((*t.shape,3),np.float32)
 for k in range(3):a[:,:,k]=np.interp(t,stops,[v[k] for v in keys])
 return a
def noise(h,w,step,rng):
 return cv2.resize(rng.random((max(2,h//step+2),max(2,w//step+2)),dtype=np.float32)-.5,(w,h),interpolation=cv2.INTER_CUBIC)
def gauss(a,r):
 if r<.1:return a
 return cv2.GaussianBlur(a,(0,0),r)
STYLES={
 'tide':['102a35','365965','7e9993','feb96f','ffdfa0','f9f2ce','a95436','ba7a49','226070'],
 'night':['091326','233449','526590','9586b4','8bc7e2','d4f4eb','805875','8f959e','124064'],
 'oxide':['251e24','4c3837','9d6b51','f7733c','faaa55','ffe8ae','bb462b','c59b5c','394145'],
 'jade':['0c2726','2a4d46','6d8c79','cea666','efd3a3','fbebc7','b26543','c49457','275250'],
 'paper':['292b32','555b61','878b90','c0b8a4','e2dccc','fff5da','785a54','ab8e66','617480']
}


class Painter:
 def __init__(self,o,l):
  self.o=o;self.l=l;self.w=o['w'];self.h=o['h']
  self.U=self.w/1600
  self.palette=list(map(rgb,STYLES.get(l.get('style')or o.get('style'),STYLES['tide'])))
  a=math.radians(o.get('angle',-38));self.lx=math.sin(a);self.ly=-math.cos(a)
  self.d=l.get('detail',1)
  self.seed=int(l.get('seed',0))
 def paint(self,s,x,y,M):
  h,w=M.shape
  material=s.get('mat')if s.get('mat')not in ('inherit',None)else self.l.get('mat','stone')
  fg,steel,mid,sun,lit,warm,rust,copper,sea=self.palette
  U=self.U;O=self.o
  seed=int.from_bytes(hashlib.sha256(str(s['id']).encode()).digest()[:4],'little')
  rng=np.random.default_rng(seed+self.seed*1307)
  v=min(255,max(0,self.l['gray']+s.get('v',0)))/255
  if min(w,h)<1:return fg.astype(np.uint8)
  detail=self.d
  if w*h<115:
   return np.clip((lit if material=='lamp'else copper if material=='brass'else steel)*(.2+1.39*v),0,255).astype(np.uint8)
  xx=np.arange(x,x+w,dtype=np.float32)[None,:];yy=np.arange(y,y+h,dtype=np.float32)[:,None]
  X=(xx/float(U));Y=(yy/float(U));u=xx/self.w;t=yy/self.h
  grain=rng.random((h,w),dtype=np.float32)-.5
  n=noise(h,w,max(4,round(31*U)),rng)
  fine=noise(h,w,max(2,round(6*U)),rng)
  stone=n*13+fine*11+grain*11
  if material=='sky':
   # Large horizontal washes and dry-print noise on one continuous horizon.
   f=gauss(noise(max(4,h//6),max(4,w//18),8,rng),.8)
   washes=cv2.resize(f,(w,h),interpolation=cv2.INTER_LINEAR)
   q=np.clip(t+detail*(washes*.118+n*.015),0,1)
   col=ramp(q,[fg,steel,mid,lit,sun,steel],[0,.17,.3,.48,.62,.97])
   f=np.exp(-((u-.642)**2/.058+(t-.43)**2/.09))*np.clip(2.7-4*t,.0,1.)
   col=tone(col,lit,.51*f)
   col+=((n*5+fine*5+grain*13)*detail)[...,None]
   if detail>.15:
    for _ in range(int(80*detail)):
     X0=rng.integers(0,w);Y0=rng.integers(0,max(1,int(h*.26)))
     cv2.circle(col,(X0,Y0),int(rng.random()+.07),tuple(map(float,warm)),thickness=-1)
   return np.uint8(np.clip(col,0,255))
  if material=='sea':
   waves=cv2.resize(rng.random((max(2,h//3),max(2,w//37)),dtype=np.float32)-.5,(w,h),interpolation=cv2.INTER_CUBIC)
   wave2=cv2.resize(rng.random((max(2,h//2),max(2,w//14)),dtype=np.float32)-.5,(w,h),interpolation=cv2.INTER_CUBIC)
   dist=np.clip((t-.658)*2.73,0,1)
   f=np.exp(-np.abs(u-.645+.037*waves)*np.maximum(5,(23-16*dist)))*np.maximum(.03,1.1-dist*1.02)
   col=tone(tone(mid,fg,np.clip(.38+.65*dist+waves*.17,0,1)),lit,np.clip(f*.84,0,1))
   highlights=(wave2+waves*.55>.39)*np.clip(.04+f*1.2,0,1)
   col=tone(col,warm,np.clip(highlights*detail,0,1))
   col+=(detail*(waves*17+wave2*7+grain*7))[...,None]
   return np.uint8(np.clip(col,0,255))
  if material in ('mist','cloud','mountain'):
   factor=np.clip(v*1.16-.113+t*.086+(xx/self.w-.5)*.035,0,1)
   if material=='cloud':col=tone(mid,sun,np.clip(factor-.28+n*.124,0,1))
   else:col=tone(fg,lit,np.clip(factor*.94+t*.1,0,1))
   col=col+(detail*stone*.57)[...,None]
   return np.uint8(np.clip(col,0,255))
  if material in ('sun','lamp'):
   light=tone(warm,lit,np.clip((yy-s['cy'])/s['h']+.4,0,1))
   return np.uint8(np.clip(light+((fine*4+grain*7)*detail)[...,None],0,255))
  d=np.minimum(1024.,cv2.distanceTransform(np.uint8(M>=90),cv2.DIST_L2,3))/U
  slope=gauss(d,max(.65,1.44*U))
  nx=cv2.Sobel(slope,cv2.CV_32F,1,0,ksize=3)*U*.125
  ny=cv2.Sobel(slope,cv2.CV_32F,0,1,ksize=3)*U*.125
  light=np.clip(-nx*self.lx-ny*self.ly,-1,1)
  z=np.clip(d/4.8,0,1)
  exp=(1.-z)**1.3
  u0=(xx-s['cx'])/max(1,s['w']);t0=(yy-s['cy'])/max(1,s['h'])
  base=np.clip(v*1.05-.035-.1*t0+.075*u0*self.lx+.032*n*detail,0,1)
  f=np.clip(base+light*exp*.27-np.maximum(0,-light)*.061,0,1)
  col=ramp(f,[fg*.54,fg,steel,mid,lit,warm],[0,.16,.36,.585,.805,1])
  if material in ('rock','stone','wall'):
   scale=1.55 if material=='rock'else 1
   cy=(Y+n*detail*1.7)/(13.7*scale);cx=(X+(np.floor(cy)%2)*15.4+fine*detail*1.6)/(31.7*scale)
   pat=(np.sin(np.floor(cx)*4.12+np.floor(cy)*23.7+self.seed)*8)
   seam=np.logical_or(cy%1<.07,cx%1<.033)
   col+=detail*(stone+pat*.64-seam*10+(cy%1>.923)*4)[...,None]
   if material=='rock':
    col+=(np.maximum(0,(n+fine*.38)-.12)*55*detail)[...,None]
   if material=='wall'and max(w,h)>21:
    panel=np.floor((X+12)/23);row=np.floor((Y+2)/33)
    wx=(X+12)%23;wy=(Y+2)%33
    hit=(wx>4)&(wx<13)&(wy>3)&(wy<21)&(d>7)
    active=np.sin(panel*41.37+row*17.8+self.seed*3.92)>.42
    glow=np.where(active[...,None],lit,fg*.83).astype(np.float32)
    col=tone(col,glow,hit*np.clip(detail*.95,0,1))
    col+=(hit&(wy>18))[...,None]*16.
  elif material in ('rust','roof','wood'):
   c=rust if material!='wood'else copper
   col=tone(col,c*(.32+v*1.14),.69*z)
   fx=(np.sin(X*.41+(.09*Y if material=='roof'else .01*Y))+1)*.5
   seam=(((Y+(n if material=='roof'else 0))%12<1)if material=='roof'else(X%22<1))
   col+=detail*(stone+fx*7-seam*16+((X%29)<.71)*4)[...,None]
  elif material in ('brass','steel','iron'):
   color=copper if material=='brass'else (sea*.62+steel*.38)
   col=tone(col,color*(.42+1.24*v),np.clip(.46*z,0,1))
   bands=(((u0+.41*t0)*math.pi*2.1).astype(np.float32))
   spec=np.clip(np.sin(bands+.04*n)**12*(27 if material=='brass'else 13),0,51)
   seams=((Y%26<.89)|(X%42<.91))&(d>5)
   rivet=((X%42-3.5)**2+(Y%26-3.4)**2<1.76)&(d>5)
   col+=detail*(spec+stone*.68-rimweight(v)*seams+27*rivet)[...,None]
  elif material=='glass':
   col=tone(col,sea,np.clip(z*.68,0,1))
   col+=((np.sin((u0+t0*.65)*16)>.73)*detail*39+grain*6)[...,None]
  elif material=='ink':
   col=col*.89+detail*stone[...,None]*.58
  else:col+=stone[...,None]*detail*.68
  # One outline weight and grazing highlight across all surfaces.
  if material!='ink':
   line=(d<1.33)*.53
   hi=((d>=1.26)&(d<2.58))*np.maximum(0,light)
   hatch=(np.mod(X+Y*.78,5.4)<1.24)*(light<-.39)*(d<10)
   col=tone(col,fg*.52,np.minimum(1.,line*detail+hatch*detail*.27))
   col=tone(col,lit,np.minimum(.82,hi*.87*detail))
  return np.uint8(np.clip(col,0,255))
def rimweight(v):return 8+v*16


def plane(o,l,mode='gray',rect=None):
 img=np.zeros((o['h'],o['w'],4),np.uint8)
 pen=Painter(o,l)
 for s in l['shapes']:
  box=cropmask(o,s)
  if box is None:continue
  x,y,a=box;h,w=a.shape
  if rect:
   x1,y1,x2,y2=rect
   if x>=x2 or y>=y2 or x+w<=x1 or y+h<=y1:continue
  if s.get('cut'):
   m=img[y:y+h,x:x+w];m[:,:,3]=np.uint8(np.rint(m[:,:,3].astype('f')*(1-a/255)))
   m[m[:,:,3]==0]=0
  else:
   role=faces.label(s,l)
   def surface(s0,role0,mask0,ox=x,oy=y):
    if mode=='paint':
     obj={**s0,'mat':'lamp'}if role0=='lit'and s0.get('mat')in ('inherit',None)else s0
     return faces.modulate(pen.paint(obj,ox,oy,mask0),role0,o)
    if mode=='light':return faces.light(s0,o,role0,mask0,l['gray']+s0.get('v',0))
    if mode=='faces':return np.array(faces.ROLES[role0],np.uint8)
    return int(np.clip(l['gray']+s0.get('v',0),0,255))
   image=surface(s,role,a)
   if s.get('facets'):
    image=np.broadcast_to(image,(h,w,3)).astype(np.uint8)
    for face in s['facets']:
     sub={**s,'pts':[face['pts']],'mat':s.get('mat','inherit')if face.get('mat','inherit')=='inherit'else face['mat']}
     m=np.zeros_like(a)
     q=np.rint((points(sub)[0]-[x,y])*16).astype(np.int32)
     cv2.fillPoly(m,[q],255,lineType=cv2.LINE_AA,shift=4)
     sub['v']=float(s.get('v',0))+float(face.get('value',0))
     fx,fy,fw,fh=cv2.boundingRect(m)
     if fw<1 or fh<1:continue
     fx0=max(0,fx-4);fy0=max(0,fy-4);chunk=np.s_[fy0:min(h,fy+fh+4),fx0:min(w,fx+fw+4)]
     sm=m[chunk]
     other=surface(sub,face['role'],sm,x+fx0,y+fy0)
     if mode=='faces':image[chunk][sm>120]=other
     else:image[chunk]=np.uint8(np.clip(tone(image[chunk].astype('f'),np.float32(other),sm.astype('f')/255),0,255))
   if mode in ('lines','light')or (mode=='paint'and o.get('printLines',True)):image=linework.guide(image,s,l,o,x,y,a,points,mode=='paint')
   over(img,(x,y),image,a)
 return img
def resolved(o,l):
 if l.get('print'):return load(l['print'],o['w'],o['h'])
 return plane(o,l)
def dim(img,l):
 op=l.get('opacity',1)
 if op==1:return img
 out=img.copy();out[:,:,3]=np.uint8(np.rint(out[:,:,3].astype('f')*op))
 return out
def zonecolor(i):
 return tuple((int(v*255+.5))for v in __import__('colorsys').hsv_to_rgb((.02+i*.618034)%1,.62,.93))
def merge(o,mode='paint'):
 out=np.zeros((o['h'],o['w'],4),np.uint8)
 for i,l in enumerate(o['layers']):
  if l.get('hidden'):continue
  lay=resolved(o,l)if mode=='paint'else plane(o,l,mode)
  if mode=='zones':
   mask=lay[:,:,3]*l.get('opacity',1)>24
   out[mask]=(*zonecolor(i),255)
  else:out=composite(out,dim(lay,l))
 return out
def render(req):
 o=valid(req['art']);r=req.get('region');ids=set(req['ids'])
 active=[l for l in o['layers']if l['id'] in ids and not l.get('lock') and not l.get('hidden') and l['shapes']]
 if not active:raise ValueError('没有可渲染的分区。请选中有灰形的可见未锁定层')
 if r and len(active)!=1:raise ValueError('局部重绘需要选中一个区')
 w,h=o['w'],o['h'];rect=None
 if r:
  x,y,rw,rh=(round(float(r[k]))for k in ('x','y','w','h'))
  if x<0 or y<0 or rw<=0 or rh<=0 or x+rw>w or y+rh>h:raise ValueError('局部框超出画板范围')
  rect=x,y,x+rw,y+rh
 started=time.monotonic();keys={};proof=[]
 with GUARD:
  for l in active:
   old=resolved(o,l);new=plane(o,l,'paint',rect)
   if rect:
    dst=old.copy();dst[y:y+rh,x:x+rw]=new[y:y+rh,x:x+rw];new=dst
   changed=np.any(old!=new,axis=2)
   n=int(changed.sum());outside=0
   if rect:
    changed[y:y+rh,x:x+rw]=False;outside=int(changed.sum())
   delta=int((old[:,:,3]!=new[:,:,3]).sum())
   if outside or delta:raise ValueError('灰形覆盖发生变化，本次底片未替换。请对该层重新排版后再渲染')
   keys[l['id']]=store(new)
   proof.append(dict(id=l['id'],name=l['name'],changed=n,outside=outside,alpha=delta,old=l.get('print'),new=keys[l['id']]))
 return dict(prints=keys,proof=proof,region=r,elapsed=round(time.monotonic()-started,2),
             kept=[l['id'] for l in o['layers'] if l['id']not in keys])
def xmlsafe(s):
 return re.sub('[\x00-\x1f]','',str(s))[:180]
def svg_doc(o):
 w,h=o['w'],o['h']
 root=ET.Element('svg',{'xmlns':'http://www.w3.org/2000/svg','xmlns:inkscape':'http://www.inkscape.org/namespaces/inkscape','width':str(w),'height':str(h),'viewBox':f'0 0 {w} {h}'})
 defs=ET.SubElement(root,'defs')
 def path(g,d,color,name):
  tag=ET.SubElement(g,'path',fill=color,d=d)
  ET.SubElement(tag,'title').text=xmlsafe(name)
 for i,l in enumerate(o['layers']):
  g=ET.SubElement(root,'g',{'inkscape:groupmode':'layer','inkscape:label':xmlsafe(l['name']),'opacity':str(l['opacity'])})
  if l.get('hidden'):g.set('display','none')
  for j,s in enumerate(l['shapes']):
   ds=['M'+' '.join('%g,%g'%(round(float(x),3),round(float(y),3))for x,y in ps)+'Z' for ps in points(s)]
   if s.get('cut'):
    key=f'cut{i}_{j}'
    mask=ET.SubElement(defs,'mask',id=key,maskUnits='userSpaceOnUse',x='0',y='0',width=str(w),height=str(h))
    ET.SubElement(mask,'rect',width=str(w),height=str(h),fill='white')
    for d in ds:path(mask,d,'black',s['name'])
    before=list(g)
    group=ET.SubElement(g,'g',mask=f'url(#{key})')
    for obj in before:g.remove(obj);group.append(obj)
   else:
    v=int(np.clip(l['gray']+s.get('v',0),0,255))
    for d in ds:path(g,d,'#'+('%02x'%v)*3,s['name'])
    if s.get('facets'):
     idf=f'face{i}_{j}';clip=ET.SubElement(defs,'clipPath',id=idf)
     for d in ds:ET.SubElement(clip,'path',d=d)
     facets=ET.SubElement(g,'g',{'clip-path':f'url(#{idf})'})
     for face in s['facets']:
      k=int(np.clip(l['gray']+s.get('v',0)+face.get('value',0),0,255))
      path(facets,'M'+' '.join('%g,%g'%(round(float(x),3),round(float(y),3))for x,y in points({**s,'pts':[face['pts']]})[0])+'Z','#'+('%02x'%k)*3,face['role'])
    if o.get('showLines',True):
     strokes=linework.active(s,l,o);strength,scale=linework.style(s,l,o)
     if strokes:
      key=f'clip{i}_{j}';clip=ET.SubElement(defs,'clipPath',id=key)
      for d in ds: ET.SubElement(clip,'path',d=d)
      pen=ET.SubElement(g,'g',{'clip-path':f'url(#{key})','opacity':str(strength),'stroke':'black','stroke-linecap':'round','stroke-width':str(scale),'fill':'none'})
      for line in points({**s,'pts':strokes}):
       ET.SubElement(pen,'polyline',points=' '.join('%g,%g'%(round(float(x),3),round(float(y),3))for x,y in line))
 return ET.tostring(root,encoding='utf-8',xml_declaration=True)
def png_small(im,limit=320):
 a=Image.fromarray(im);a.thumbnail((limit,limit),Image.Resampling.LANCZOS)
 b=io.BytesIO();a.save(b,'PNG');return b.getvalue()
def write_ora(p,d,o,merged,raw):
 w,h=o['w'],o['h']
 root=ET.Element('image',w=str(w),h=str(h),name=xmlsafe(d['name']),version='0.0.3')
 stack=ET.SubElement(root,'stack')
 with zipfile.ZipFile(p,'x',compression=zipfile.ZIP_STORED)as z:
  z.writestr('mimetype','image/openraster')
  z.writestr('mergedimage.png',raw)
  z.writestr('Thumbnails/thumbnail.png',png_small(merged,256))
  for idx,l in reversed(list(enumerate(o['layers']))):
   path=f'data/layer{idx:03d}.png'
   el=ET.SubElement(stack,'layer',name=xmlsafe(l['name']),opacity=str(l.get('opacity',1)),visibility='hidden'if l.get('hidden')else'visible',src=path,x='0',y='0')
   el.set('composite-op','svg:src-over')
   if l.get('lock'):el.set('edit-locked','true')
   z.writestr(path,get(l['print']).read_bytes()if l.get('print')else encode(plane(o,l)))
  z.writestr('stack.xml',ET.tostring(root,encoding='utf-8',xml_declaration=True))
  z.writestr('scene/project.battlemap.json',pack(d))
def recover(raw):
 # Only reconstruct verified local plates. Never extract paths from an archive.
 with zipfile.ZipFile(io.BytesIO(raw))as z:
  if len(z.infolist())>120 or z.getinfo('scene/project.battlemap.json').file_size>48<<20:raise ValueError('分层包体积不合法')
  d=jobs.validate(json.loads(z.read('scene/project.battlemap.json')));o=valid(d['flat'])
  for i,l in enumerate(o['layers']):
   if not l.get('print'):continue
   name=f'data/layer{i:03d}.png'
   if z.getinfo(name).file_size>24<<20:raise ValueError('底片数据过大')
   b=z.read(name);p=path_of(l['print'])
   if hashlib.sha256(b).hexdigest()[:32]!=l['print']:raise ValueError('底片被修改，请使用原工坊导出的分层包')
   with Image.open(io.BytesIO(b))as im:
    if im.format!='PNG' or im.mode!='RGBA' or im.size!=(o['w'],o['h']):raise ValueError('底片格式不符')
    im.verify()
   if not p.exists():atomic(p,b)
  return d
def export(d):
 jobs.validate(d);o=valid(d['flat'])
 with GUARD:
  key=jobs.stamp()+'_'+cleanname(d['name']+'-分区');f=jobs.RENDER/key;f.mkdir()
  def put(k,v):atomic(f/jobs.FILES[k],v)
  merged=merge(o);raw=encode(merged)
  put('flat',raw)
  put('gray',encode(merge(o,'gray')))
  put('lines',encode(merge(o,'lines')))
  put('light',encode(merge(o,'light')))
  put('zones',encode(merge(o,'zones')))
  put('svg',svg_doc(o))
  put('faces',encode(merge(o,'faces')))
  pr=linework.build_pass(o,points,cropmask)
  put('draft',encode(pr['mono']))
  put('coded',encode(pr['classified']))
  pen_ora(f/jobs.FILES['pens'],o,pr)
  write_ora(f/jobs.FILES['ora'],d,o,merged,raw)
  put('source',pack(d))
  st=dict(id=key,name=d['name'],kind='flat',state='done',message='二维合成、灰形、分区、分层工程已写入本机',created=jobs.now(),width=o['w'],height=o['h'],style=o.get('style'))
  put('json',pack({**st,'angle':o['angle'],'proof':o.get('proof'),'lineClasses':pr['counts'],'strokes':pr['objects'],'faceMap':faces.ROLES,'zones':[dict(id=l['id'],name=l['name'],rgb=zonecolor(i),plate=l.get('print'),locked=l.get('lock'),shapes=len(l['shapes']))for i,l in enumerate(o['layers'])]}))
  atomic(f/'state.json',pack(st))
  return jobs.get_job(f)


def verify(o):
 o=valid(o);missing=[]
 for l in o['layers']:
  if l.get('print')and not path_of(l['print']).is_file():missing.append(l['id'])
 return dict(missing=missing)


def lighting(o):
 with GUARD:
  return {'light':store(merge(valid(o),'light'))}
def suggest(req):
 o=valid(req['art'])
 l=next((x for x in o['layers']if x['id']==req['id']),None)
 if not l or l.get('lock')or l.get('hidden'):raise ValueError('请选取可编辑区')
 s=next((x for x in l['shapes']if x['id']==req['shape']),None)
 if not s or s.get('cut'):raise ValueError('请点选一个实心形体')
 return faces.candidate(o,l,s,req['uv'],req.get('gap',2))
def linepass(o):
 with GUARD:
  t=time.monotonic()
  r=linework.build_pass(valid(o),points,cropmask)
  return dict(mono=store(r['mono']),classified=store(r['classified']),counts=r['counts'],elapsed=round(time.monotonic()-t,2))
def pen_ora(p,o,r):
 w,h=o['w'],o['h']
 root=ET.Element('image',w=str(w),h=str(h),name='结构线分型',version='0.0.3')
 stack=ET.SubElement(root,'stack')
 with zipfile.ZipFile(p,'x',compression=zipfile.ZIP_STORED)as z:
  z.writestr('mimetype','image/openraster')
  z.writestr('mergedimage.png',encode(r['mono']))
  z.writestr('Thumbnails/thumbnail.png',png_small(r['mono'],256))
  for key,name,rgb0 in reversed(linework.CATEGORIES):
   src='data/'+key+'.png'
   el=ET.SubElement(stack,'layer',name=name,opacity='1',visibility='visible',src=src,x='0',y='0')
   el.set('composite-op','svg:src-over')
   z.writestr(src,encode(r['planes'][key]))
  z.writestr('stack.xml',ET.tostring(root,encoding='utf-8',xml_declaration=True))


def previews(o):
 """Thumbs come from the production compositors. No rendering and no plate writes here."""
 import base64
 def thumb(img,bounds=(912,604),paper=False):
  im=Image.fromarray(img)
  im.thumbnail(bounds,Image.Resampling.LANCZOS)
  if paper:im=Image.alpha_composite(Image.new('RGBA',im.size,(238,237,230,255)),im)
  f=io.BytesIO();im.save(f,'WEBP',quality=91,method=3)
  return 'data:image/webp;base64,'+base64.b64encode(f.getvalue()).decode()
 o=valid(o)
 with GUARD:
  result={}
  for key,mode in [('concept','lines'),('light','light'),('faces','faces'),('layers','zones'),('assembly','paint')]:
   result[key]=thumb(merge(o,mode))
  line=linework.build_pass(o,points,cropmask)
  result.update(line=thumb(line['classified'],paper=True),pencil=thumb(line['mono'],paper=True),counts=line['counts'])
  del line
  result['parts']=[]
  for l in o['layers'][:42]:
   if not l['shapes']:continue
   im=Image.fromarray(resolved(o,l))
   box=im.getbbox()
   if box:
    small=im.crop(box);small.thumbnail((278,170),Image.Resampling.LANCZOS)
    result['parts'].append(dict(id=l['id'],name=l['name'],url=thumb(np.asarray(small)),printed=bool(l.get('print'))))
  return result
