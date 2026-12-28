from pathlib import Path
import sys,os,hashlib,shutil,time,math,collections,base64,json,re
P=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(P/'server'))
from pages import *
cache=Path(os.environ['SCENE_IFX_CACHE'])
W=cache
for p in [cache,W/'log',W/'temp',W/'bak']:p.mkdir(exist_ok=True,parents=True)
model=None
def dump(p,data):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
 if type(data)!=bytes:
  if type(data)!=str:data=json.dumps(data,ensure_ascii=False,allow_nan=False,indent=1)
  data=data.encode('utf8')
 if p.is_file():
  if data==p.read_bytes():return
  shutil.copy2(p,W/'bak'/(str(time.time_ns())+'-'+p.name+'.bak'))
 tmp=p.with_name(p.name+'.'+str(os.getpid())+'.tmp')
 tmp.write_bytes(data);tmp.replace(p)
def imwrite(p,a,q=90):
 p=Path(p);par=[cv2.IMWRITE_JPEG_QUALITY,q]if p.suffix=='.jpg'else[cv2.IMWRITE_PNG_COMPRESSION,5]
 dump(p,cv2.imencode(p.suffix,a,par)[1].tobytes())
def asURI(im,sz=352,q=86):
 b=cv2.imencode('.webp',fit(im,sz),[cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
 return 'data:image/webp;base64,'+base64.b64encode(b).decode()
def rolls():
 return {1:'本地图片'}
def original(code):
 m=re.fullmatch(r'B(\d{2})-(\d{4})-(\d{2})',code)
 if not m:raise ValueError('无效的图形编号')
 n,seq,rank=map(int,m.groups());oid=code;o=None
 with Source(n)as s:
  small=s.get(seq,SIZE);rows=page(s,seq,small)
  if not rows:raise ValueError('该图序没有可用的浅底画稿候选')
  row=next((r for r in rows if r['oid']==oid),None)
  if not row:raise ValueError('原始提名与本版不符，不能按编号套用')
  if o:
   assert row['ref']==o['ref']and row['dh']==o['dh']and o['box']==row['box'],('目录内容不符',code)
  chunk=fit(crop(s,row),860)
  src=FILES[n]
  d={**row,'key':code,'book':rolls()[n],'bookID':src['id'],'bookFile':Path(src['path']).name,
     'altBoxes':[b['box'] for b in rows if b!=row],'cropWH':list(chunk.shape[1::-1]),
     'sourceSHA':hashlib.sha256(chunk.tobytes()).hexdigest(),'crc':s.refs[seq]['crc']}
  return small,chunk,d
def contour(mask):
 cs=cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)[0]
 return max(cs,key=cv2.contourArea) if len(cs) else None
def filled(m):
 a=np.zeros(m.shape[:2],np.uint8);c=contour(m)
 if c is not None:cv2.drawContours(a,[c],-1,255,cv2.FILLED)
 return a
def largest(a):
 n,l,s,_=cv2.connectedComponentsWithStats(np.uint8(a>0))
 if n<2:return a*0
 return np.uint8(l==np.argmax(s[1:,4])+1)*255
def smooth(mask,r):
 a=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,ell(max(1,round(r))))
 a=cv2.GaussianBlur(a,(0,0),max(.9,r*.49))
 return filled(np.uint8(a>116)*255)
def source(code,force=False,prepared=None):
 global model
 folder=cache/code
 if not re.fullmatch(r'P\d{3}|B\d\d-\d{4}-\d\d|M\d\d-\d{4}-[a-f0-9]{10}',code):raise ValueError('无效来源')
 if (folder/'ref.json').exists()and not force:return read(folder/'ref.json')
 sm,im,row=prepared if prepared is not None else original(code)
 t=time.perf_counter()
 if model is None:model=contrast_mask
 sal=model(im);ink=ink_alpha(im);m=max(im.shape);r=round(m*.005)
 a=smooth(np.uint8(sal>105)*255,r)
 b=smooth(np.uint8(ink>38)*255,r*1.8)
 # Use contrast to localise an island, let the hand-drawn contour pull its silhouette back to the edges of the ink.
 keep=cv2.dilate(a,ell(round(m*.022)))
 g=smooth(np.maximum(np.uint8(ink>48)*keep,cv2.erode(a,ell(r))),r)
 def stats(k):
  return [round(float((k>0).mean()),3),round(float(np.minimum(ink,k).sum()/max(1.,float(ink.sum()))),3)]
 row['methods']={k:stats(q)for k,q in [('sal',a),('ink',b),('mix',g)]}
 row['seconds']=round(time.perf_counter()-t,3)
 for n,v in [('page',fit(sm,748)),('crop',im),('sal',a),('ink',b),('mix',g),('signal',ink)]:imwrite(folder/(n+'.png'),v)
 dump(folder/'ref.json',row)
 return row
