"""Visible surface labels are explicit. Suggested cells are local to a piece."""
import numpy as np,cv2,math
import linework
ROLES={
 'auto':(156,164,172),'front':(97,166,196),'left':(88,108,163),'right':(111,194,149),
 'top':(244,194,101),'base':(101,86,138),'inset':(54,62,78),'lit':(244,132,83),'trim':(206,121,152)}
def label(s,l):
 return s.get('face') or l.get('face')or 'auto'
def factor(role,o):
 if role in ('auto',None):return 1.
 a=math.radians(o.get('angle',38))
 return {'front':1.025,'right':.88+.42*math.sin(a),'left':.88-.42*math.sin(a),
 'top':1.06+.29*math.cos(a),'base':.7-.2*math.cos(a),'inset':.41,'lit':1.58,'trim':1.16}.get(role,1)
def gray_delta(role,o):return round((factor(role,o)-1)*87)
def modulate(c,role,o):
 if role in (None,'auto'):return c
 adj=factor(role,o)
 if role=='lit':
  return np.uint8(np.clip(c.astype('f')*1.14+[68.,52.,23.],0,255))
 return np.uint8(np.clip(c.astype('f')*adj+max(0,adj-1)*22,0,255))
def pointmask(ps,w,h):
 target=np.zeros((h,w),np.uint8)
 for p in ps:
  q=np.array(p,dtype='f').reshape(-1,2)
  cv2.fillPoly(target,[np.rint(q*[w,h]).astype(np.int32)],255)
 return target
def candidate(o,l,s,uv,gap=2):
 if not len(uv)==2 or not all(isinstance(x,(int,float)) and 0<=x<=1 for x in uv):raise ValueError('点击形体内部取面')
 w,h=s['w'],s['h'];k=780/max(w,h)
 w=max(8,round(w*k));h=max(8,round(h*k))
 x,y=min(w-1,round(w*uv[0])),min(h-1,round(h*uv[1]))
 full=pointmask(s['pts'],w,h)
 if not full[y,x]:raise ValueError('请点形体内部，避开空白')
 lines=[p for _,p,src,kind,enabled in linework.classified(s,l,o)if enabled and kind!='ornament']
 borders=np.zeros_like(full)
 gap=int(np.clip(gap,0,12))
 for p in lines:
  pts=np.rint(np.array(p).reshape(-1,2)*[w,h]).astype(np.int32)
  cv2.polylines(borders,[pts],False,255,1)
 for face in s.get('facets',[]):
  pts=np.rint(np.array(face['pts']).reshape(-1,2)*[w,h]).astype(np.int32)
  cv2.polylines(borders,[pts],True,255,1)
 ksize=max(1,round(gap*max(w,h)/300))
 kernel=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(ksize*2+1,ksize*2+1))
 barrier=cv2.dilate(borders,kernel)
 free=np.where((full>0)&(barrier==0),255,0).astype(np.uint8)
 if free[y,x]!=255:raise ValueError('点到了线或线缝，请往面中心再点一次')
 cv2.floodFill(free,None,(x,y),116)
 m=cv2.bitwise_and(cv2.dilate(np.uint8(free==116)*255,kernel),full)
 share=round(np.count_nonzero(m)/max(1,np.count_nonzero(full)),3)
 cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
 if not cs:raise ValueError('未找到封闭区域，请手动圈面')
 q=cv2.approxPolyDP(max(cs,key=cv2.contourArea),max(1,max(w,h)*.002),True).reshape(-1,2)
 if len(q)<3:raise ValueError('候选面太小，请放大或手动圈面')
 # A hole in the candidate cannot be represented by a simple polygon. Request a correction.
 p=np.round(q/[w,h],5).ravel().tolist()
 outside=np.count_nonzero((pointmask([p],w,h)>0)&(m==0))/max(1,np.count_nonzero(m))
 if outside>.1:raise ValueError('此面包含孔洞，请补一条分界线或手动圈面')
 return {'pts':p,'fraction':share,'open':share>.92,'lines':len(lines)}


def light(s,o,role,m,gray):
 # A neutral, material-independent directional study. Marked planes control the broad value.
 unit=max(.4,o['w']/1600)
 a=math.radians(o.get('angle',38)-s.get('rot',0))
 level={'auto':.92,'front':.94,'right':.78+.44*math.sin(a),'left':.78-.44*math.sin(a),
        'top':1+.34*math.cos(a),'base':.62-.23*math.cos(a),'inset':.43,'lit':1.46,'trim':1.09}.get(role,.92)
 lightbase=(151+gray*.114)*level
 d=np.minimum(1024.,cv2.distanceTransform(np.uint8(m>80),cv2.DIST_L2,3))
 d=cv2.GaussianBlur(d,(3,3),.72)
 edge=np.clip(1-d/max(1.8,4.6*unit),0,1)
 x=cv2.Sobel(d,cv2.CV_32F,1,0,ksize=3)*.125;y=cv2.Sobel(d,cv2.CV_32F,0,1,ksize=3)*.125
 a=math.radians(o.get('angle',38))
 key=np.clip(y*math.cos(a)-x*math.sin(a),-1,1)
 shade=lightbase+edge*(key*54-17)
 return cv2.cvtColor(np.uint8(np.clip(shade,3,255)),cv2.COLOR_GRAY2RGB)
