"""Build small, ordered stroke sets separated from reference pixels."""
import numpy as np
import cv2,math

def extract(y,mask):
 h,w=y.shape
 k=min(1,530/max(w,h))
 if k!=1:
  w,h=max(1,round(w*k)),max(1,round(h*k))
  y=cv2.resize(y,(w,h),interpolation=cv2.INTER_AREA)
  mask=cv2.resize(mask,(w,h),interpolation=cv2.INTER_NEAREST)
 if min(w,h)<6:return []
 S=max(h,w)
 y=cv2.GaussianBlur(np.uint8(y),(0,0),max(.67,S*.0028))
 # Edge chains from an inner silhouette. Suppress the cut boundary and short texture marks.
 edge=cv2.Canny(y,28,71,apertureSize=3,L2gradient=True)
 pad=max(1,round(S*.009))
 m=cv2.erode(mask,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*pad+1,2*pad+1)))
 edge[m<96]=0
 chains,_=cv2.findContours(edge,cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
 strokes=[];seen=set()
 lim=max(4,S*.027)
 for c in chains:
  _,_,cw,ch=cv2.boundingRect(c)
  if max(cw,ch)<lim:continue
  pts=cv2.approxPolyDP(c,max(.92,.003*S),False).reshape(-1,2)
  if len(pts)<2:continue
  walk=None
  def push(walk):
   if walk is None or len(walk)<2:return
   q=np.float32(walk)
   d=np.linalg.norm(np.diff(q,axis=0),axis=1).sum()
   span=np.max(np.ptp(q,axis=0))
   length=np.linalg.norm(q[-1]-q[0])
   v=span*.62+min(d,span*2)*.28+length*.36
   if span>=lim:strokes.append((v,np.round(q/np.array([w,h]),4).ravel().tolist()))
  for a,b in zip(pts,pts[1:]):
   midx,midy=((a.astype(float)+b)/2/max(1,S*.008)).round().astype(int)
   delta=b-a
   key=(midx,midy,round(math.atan2(*delta)%math.pi*3))
   if key in seen:
    push(walk);walk=None;continue
   if walk and len(walk)>1:
    prev=a-walk[-2]
    if np.dot(prev,delta)<-.15*np.linalg.norm(prev)*np.linalg.norm(delta):
     push(walk);walk=None
   seen.add(key)
   if walk is None:walk=[a]
   walk.append(b)
  push(walk)
 # Recover long lintels that get fragmented at junctions.
 if min(w,h)>=32:
  pieces=cv2.createLineSegmentDetector(cv2.LSD_REFINE_STD).detect(y)[0]
  if pieces is not None:
   for x1,y1,x2,y2 in pieces.reshape(-1,4):
    length=math.hypot(x1-x2,y1-y2)
    if length<max(9,S*.052):continue
    if m[int((y1+y2)*.5),int((x1+x2)*.5)]<150:continue
    a=[round(float(x1)/w,4),round(float(y1)/h,4),round(float(x2)/w,4),round(float(y2)/h,4)]
    strokes.append((length*.94,a))
 # Reserve space in each occupied area before adding adjacent parallel strokes.
 if not strokes:return []
 rows=sorted(strokes,reverse=True)[:420]
 groups={}
 for weight,line in rows:
  cx=sum(line[::2])*2/len(line);cy=sum(line[1::2])*2/len(line)
  key=int(cx*5),int(cy*6)
  groups.setdefault(key,[]).append((weight,line))
 order=[]
 for k,region in groups.items():
  for n,(weight,line) in enumerate(region):
   order.append((weight/((1+2.1*n)**.75),line))
 return [p for _,p in sorted(order,reverse=True)[:72]]

def active(s,l,o):
 amount=max(0,min(1,float(s.get('line',l.get('line',o.get('lines',.34))))))
 paths=s.get('lines')or []
 manual=s.get('strokes')or []
 num=round(len(paths)*amount)
 return [p for _,p,_,_,enabled in classified(s,l,o)if enabled]
def style(s,l,o):
 strength=max(0,min(1,float(l.get('ink',o.get('ink',.52)))))
 scale=max(.5,min(4,float(o.get('weight',1.6))))
 return strength,scale

def guide(image,s,l,o,x,y,mask,points,painted=False):
 if (not painted and not o.get('showLines',True))or s.get('cut'):return image
 strokes=active(s,l,o)
 strength,scale=style(s,l,o)
 edge=o.get('edges',True)and not painted and min(s['w'],s['h'])>11 and s['w']<o['w']*.99
 if not edge and not strokes and not s.get('facets'):return image
 h,w=mask.shape
 ink=np.zeros((h,w),np.uint8)
 if edge:
  d=cv2.distanceTransform(np.uint8(mask>32),cv2.DIST_L2,3)
  ink[d<1+scale*.75]=116
 if strokes:
  rows=[np.rint((q-[x,y])*16).astype(np.int32)for q in points({**s,'pts':strokes})]
  cv2.polylines(ink,rows,False,255,max(1,round(scale)),lineType=cv2.LINE_AA,shift=4)
 for f in s.get('facets',[]):
  face=points({**s,'pts':[f['pts']]})[0]
  cv2.polylines(ink,[np.rint((face-[x,y])*16).astype(np.int32)],True,216,max(1,round(scale)),lineType=cv2.LINE_AA,shift=4)
 if np.isscalar(image):image=np.full((h,w,3),image,np.uint8)
 return np.uint8(np.clip(image*(1-(ink.astype('f')/255*strength*(.78 if painted else 1)))[:,:,None],0,255))


CATEGORIES=[
 ('edge','外缘',(51,67,78)),('cover','跨区交界',(52,115,172)),('seam','区内分块',(54,150,134)),
 ('form','结构候选',(185,92,51)),('ornament','细节候选',(157,114,184)),('manual','手补线',(199,57,82))]
def guess(q):
 # Scale-free geometric estimate only. No semantic depth from a single drawing.
 x=np.asarray(q,dtype=np.float32).reshape(-1,2)
 span=float(np.ptp(x,axis=0).max())
 length=float(np.linalg.norm(np.diff(x,axis=0),axis=1).sum())
 straight=float(np.linalg.norm(x[-1]-x[0]))/max(length,1e-6)
 return 'form' if span>=.15 or (span>=.088 and straight>.86) else 'ornament'
def classified(s,l,o,all_lines=False):
 level=s.get('line',l.get('line',o.get('lines',.5)))
 paths=s.get('lines')or [];man=s.get('strokes')or []
 overrides=s.get('edits')or {}
 limit=math.floor(len(paths)*level+.5)
 for i,p in enumerate(paths+man):
  src='manual'if i>=len(paths)else guess(p)
  label=overrides.get(str(i),src)
  enabled=(i<limit or i>=len(paths)or str(i)in overrides)and label!='omit'and level>0
  if all_lines or enabled:yield i,p,src,label,enabled
def build_pass(o,points,cropmask):
 h,w=o['h'],o['w']
 # Pixel ownership is evaluated after every cut and before stroke compositing.
 owners=np.zeros((h,w),np.uint16)
 zmap=np.zeros((h,w),np.uint8)
 ink=np.zeros((h,w),np.uint8)
 keys={k:i+1 for i,(k,_,_) in enumerate(CATEGORIES)}
 per_piece=[];i=0
 for no,l in enumerate(o['layers']):
  if l.get('hidden')or l.get('opacity',1)<=.02:continue
  local=np.zeros_like(owners);guides=np.zeros_like(ink)
  for s in l['shapes']:
   i+=1;box=cropmask(o,s)
   if box is None:continue
   x,y,mask=box;bh,bw=mask.shape
   roi=np.s_[y:y+bh,x:x+bw];ok=mask>100
   local[roi][ok]=0 if s.get('cut')else i
   guides[roi][ok]=0
   if s.get('cut'):continue
   angles=list(classified(s,l,o,True))
   if not angles and not s.get('facets'):continue
   counts={k:0 for k in ('form','ornament','manual','omit')}
   paths=[]
   for idx,p,_,v,enabled in angles:
    if v not in counts:raise ValueError('内线分型有误')
    if enabled or v=='omit':counts[v]+=1
    if enabled:paths.append((keys[v],p))
   per_piece.append(dict(layer=l['id'],shape=s['id'],name=s['name'],count=counts))
   if paths:
    draw=np.zeros_like(mask)
    real=points({**s,'pts':[p for _,p in paths]})
    for (value,_),line in zip(paths,real):
     a=np.rint((line-[x,y])*16).astype(np.int32)
     cv2.polylines(draw,[a],False,value,1,lineType=cv2.LINE_8,shift=4)
    guides[roi][ok]=draw[ok]
   for face in s.get('facets',[]):
    line=points({**s,'pts':[face['pts']]})[0]
    draw=np.zeros_like(mask);a=np.rint((line-[x,y])*16).astype(np.int32)
    cv2.polylines(draw,[a],True,keys['seam'],1,shift=4)
    guides[roi][ok&(draw>0)]=keys['seam']
  use=local>0
  zmap[use]=no+1;owners[use]=local[use];ink[use]=guides[use]
 # Different pieces in one layer, boundaries between layers, true outer contour.
 def transitions(t):
  ret=np.zeros_like(t,dtype=bool)
  ret[1:,:]|=t[1:,:]!=t[:-1,:]
  ret[:,1:]|=t[:,1:]!=t[:,:-1]
  return ret
 ink[transitions(owners)]=keys['seam']
 ink[transitions(zmap)]=keys['cover']
 ink[transitions(owners>0)]=keys['edge']
 planes={};count=[];alpha=np.zeros_like(ink);color=np.zeros((h,w,4),np.uint8)
 strength={'edge':.96,'cover':.88,'seam':.59,'form':.76,'ornament':.44,'manual':.94}
 weight=max(.5,min(4,o.get('weight',1.3)))
 for key,name,rgb in CATEGORIES:
  a=np.uint8(ink==keys[key])*255
  weight0=weight*({'edge':1.36,'cover':1.15,'ornament':.62}.get(key,1))
  if weight0>=1.5:
   n=round(weight0);a=cv2.dilate(a,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n)))
  if weight0<1:a=np.uint8(a*weight0)
  a=cv2.GaussianBlur(a,(3,3),.47)
  color[a>32,:3]=rgb;color[:,:,3]=np.maximum(color[:,:,3],a)
  plane=np.zeros((h,w,4),np.uint8)
  plane[:,:,:3]=[28,35,40];plane[:,:,3]=np.uint8(a*strength[key])
  planes[key]=plane
  alpha=np.uint8(np.rint(plane[:,:,3].astype('f')+alpha*(1.-plane[:,:,3].astype('f')/255)))
  count.append(dict(id=key,name=name,rgb=rgb,pixels=int(np.count_nonzero(a)),source='geometry'if key in ('edge','seam','cover')else'graphic'))
 full=np.zeros_like(color);full[:,:,:3]=[28,35,40];full[:,:,3]=alpha
 return dict(mono=full,classified=color,planes=planes,counts=count,objects=per_piece)
