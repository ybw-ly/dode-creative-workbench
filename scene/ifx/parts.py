"""Find reproducible cuts in a visual island. No pixel from the source enters a surface material."""
from source import *
import linework
CODES=()
def length(a):return np.linalg.norm(a,axis=-1)
def grid_path(mask,n=156):
 c=cv2.approxPolyDP(contour(mask),.0018*max(mask.shape),True).reshape(-1,2).astype('f')
 if cv2.contourArea(c,oriented=True)<0:c=c[::-1]
 loop=np.vstack((c,c[0]));d=np.r_[0,np.cumsum(length(np.diff(loop,axis=0)))]
 return np.stack([np.interp(np.linspace(0,d[-1],n,endpoint=False),d,p)for p in loop.T],axis=1)
def cross(x,y):return x[...,0]*y[...,1]-x[...,1]*y[...,0]
def joints(mask,limit=4):
 # Candidate cross-sections between turning points. Rank by concavity, reach and support on solid pixels.
 c=grid_path(mask);n=len(c);s=max(mask.shape)
 d=cv2.distanceTransform(mask,cv2.DIST_L2,5);center=np.array(cv2.minMaxLoc(d)[3])
 allarea=cv2.contourArea(c.astype('f'));corn=np.zeros(n)
 for k,fac in [(3,.32),(6,.46),(10,.22)]:
  a=c-np.roll(c,k,axis=0);b=np.roll(c,-k,axis=0)-c
  corn+=fac*np.arctan2(-cross(a,b),np.sum(a*b,axis=1))
 # All chords are directed. Occupied arcs must not intersect. Interior lies to the left.
 I,J=np.indices((n,n));Q=(J-I)%n
 L=length(c[I]-c[J])
 pref=np.r_[0,np.cumsum(cross(c,np.roll(c,-1,axis=0))*.5)]
 area=(pref[J]-pref[I]+(J<I)*allarea+cross(c[J],c[I])*.5)/allarea
 support=cross(c[J]-c[I],center-c[I])/np.maximum(L,1)
 i,j=np.nonzero((Q>=7)&(Q<=n*.61)&(area>.012)&(area<.47)&(L>s*.025)&(L<s*.56)&(support>-s*.012))
 if len(i)==0:return []
 # A line crossing empty page is not a joint.
 a=c[i];b=c[j];v=np.linspace(.06,.94,16)[None,:,None]
 p=np.rint(a[:,None,:]*(1-v)+b[:,None,:]*v).astype(int)
 ok=np.mean(mask[p[:,:,1],p[:,:,0]]>0,axis=1)>.93
 res=[]
 for m,l in zip(i[ok],j[ok]):
  side=c[(np.arange(Q[m,l]+1)+m)%n]
  w=L[m,l];h=-cross(c[l]-c[m],side-c[m])/w
  deep=float(h.max())
  if deep<s*.087 or deep<w*.49 or h.min()<-s*.023:continue
  root=.5*(c[m]+c[l]);f=side[np.argmax(h)]
  off=deep/max(1,length(f-root))
  if off<.48:continue
  ratio=deep/w
  # Prefer a genuine neck for a spur or a segmented lobe. Rounded ends without a neck score less.
  neck=np.clip([corn[m],corn[l]],-.72,1.25)
  score=1.58*np.sqrt(min(4,ratio))+.5*off+neck.sum()*.79+min(neck)*.38+min(1,deep/(s*.28))*.93+min(area[m,l],.18)*2.8
  if score<2.74:continue
  res.append((score,m,l,round(float(area[m,l]),4),round(float(neck.max()),3)))
 take=[];used=np.zeros(n,bool);left=mask.copy();sw=mask.astype(bool).sum()
 for score,m,l,ar,neck in sorted(res,reverse=True):
  arc=(np.arange(-1,Q[m,l]+2)+m)%n
  if used[arc].any():continue
  pts=c[arc[1:-1]]
  poly=np.rint(pts).astype(np.int32)
  f=cv2.fillPoly(np.zeros_like(mask),[poly],255)
  # Repartition actual pixels, not the coarse search polygon.
  f=cv2.dilate(f,ell(max(2,round(s*.014))))
  p1,p2=c[m],c[l];y,x=np.indices(mask.shape)
  flag=((p2[0]-p1[0])*(y-p1[1])-(p2[1]-p1[1])*(x-p1[0]))<0
  part=largest(left&np.uint8(flag)&(f>0));part=np.uint8(part>0)*255
  if np.sum(part>0)<sw*.011:continue
  core=left&~part
  if (core>0).sum()<.40*sw or np.max(core-largest(core))>0:continue
  segment=c[[m,l]].tolist()
  take.append((part,segment,dict(ratio=ar,concavity=neck,kind='凹口'if neck>.25 else '轴截面')))
  left=core;used[arc]=1
  if len(take)>=limit:break
 return take
def select(d):
 # Salient contour is safer against scenic backdrops. Where ink agrees, use the crisper outline.
 a,b=d['methods']['sal'];c,e=d['methods']['mix'];k,q=d['methods']['ink']
 if a<.025 or a>.90:return 'ink'
 if q>=.91 and k<.84 and b<.8 and k<.96*a:return 'ink'
 if b<.76 and k>a*1.25:return 'sal'
 return 'mix' if (c<1.15*a and e>b-.025)else 'sal'
def maskcuts(code,method='auto'):
 row=source(code);mode=select(row) if method=='auto' else method;assert mode in ('sal','ink','mix');m=load(cache/code/(mode+'.png'))
 area=int(np.sum(m>0))
 if area<m.size*.025 or area>m.size*.91:raise ValueError('没有清楚的独立轮廓')
 cuts=joints(m)
 core=m.copy();idx=np.zeros(m.shape,np.uint8);idx[m>0]=1
 for j,(p,seam,values)in enumerate(cuts):
  core[p>0]=0
  idx[p>0]=j+2
 assert int(np.sum(idx>0))==area and np.array_equal(core,largest(core))
 return mode,m,idx,cuts
def trial():
 table=[]
 colors=np.uint8([[27,35,40],[181,188,189],[118,199,237],[202,176,78],[151,122,233],[93,148,244]])
 for code in CODES:
  mode,m,idx,cuts=maskcuts(code)
  a=colors[idx]
  for i,(_,seam,val)in enumerate(cuts):
   p,p2=np.int32(seam);cv2.line(a,p,p2,(48,48,42),3,cv2.LINE_AA)
   cv2.putText(a,str(i+1),tuple((p+p2)//2),0,.63,(28,40,50),2)
  table.append((code+' '+mode,load(cache/code/'crop.png')));table.append((str(len(cuts))+' joints',a))
  print(code,mode,[(v['kind'],v['ratio'])for _,_,v in cuts])
 thumbgrid(table,W/'切口.jpg',4,(296,289))
if __name__=='__main__':trial()

def flatten(a,q=5):return np.asarray(a,dtype=float).round(q).ravel().tolist()
def norm(a,box):
 b=np.asarray(box);return (np.asarray(a)-b[:2])/b[2:]
def adapt(mask,p):
 # Pin centres are on the actual filled island. No extrapolated anatomy.
 y,x=np.nonzero(mask)
 i=np.argmin((x-p[0])**2+(y-p[1])**2)
 return np.array([x[i],y[i]],float)
def portset(mask,b,joints,idx):
 t,r,w,h=b
 scale=max(w,h);m=mask.copy()
 d=cv2.distanceTransform(m,cv2.DIST_L2,5);rmax=float(d.max());hub=np.array(cv2.minMaxLoc(d)[3],float)
 grip=max(1,min(rmax*.48,scale*.056));support=d>=grip
 ports={'hub':hub}
 mid=np.array([t+w*.5,r+h*.5])
 for name,delta in zip(('n','e','s','w'),[(0,-1),(1,0),(0,1),(-1,0)]):
  dirs=np.array(delta)
  y,x=np.nonzero(support);v=x*dirs[0]+y*dirs[1]
  best=v.max()
  pos=np.array([x,y]).T
  off=np.abs((pos-mid)@np.array([delta[1],-delta[0]]))
  F=v-.12*off+.18*d[y,x]
  ports[name]=pos[np.argmax(F)]
 for n,k in enumerate(joints):
  _,seam,_=k
  if idx in (-1,0,n+1):
   ports['cut'+str(n+1)]=np.mean(seam,axis=0)
 root=ports.get('cut'+str(idx),hub)
 y,x=np.nonzero(d>=max(1,grip*.52));q=np.array([x,y]).T
 ports['plug']=root
 ports['tip']=q[np.argmax(length(q-root))] if len(q)else hub
 # A centreline between two supported points. It is editable independently of the silhouette.
 return {k:flatten(norm(v,b))for k,v in ports.items()},round(rmax,3)
def trace(im,mask,box):
 x,y,w,h=box;cut=im[y:y+h+1,x:x+w+1];shape=mask[y:y+h+1,x:x+w+1]
 paths=linework.extract(papergray(cut),shape)
 def weight(p):
  a=np.reshape(p,(-1,2));v=length(np.diff(a,axis=0));q=length(a[-1]-a[0])
  return (q*.49+min(v.sum(),q*1.9+.05)*.51)*(1.13 if len(a)>2 else 1)
 # Remove double responses to an ink edge. Sample each line along its actual polyline.
 keep=[];drawn=np.zeros_like(shape)
 pen=max(2,round(.018*max(w,h)))
 for path in sorted(paths,key=weight,reverse=True):
  ps=np.int32(np.reshape(path,(-1,2))*[w,h])
  a=np.zeros_like(shape);cv2.polylines(a,[ps],False,255,1)
  band=drawn[a>0]
  if not len(band)or (band>0).mean()>.49 or np.mean(shape[a>0]>0)<.98:continue
  keep.append([float(n)for n in path]);cv2.polylines(drawn,[ps],False,255,pen)
  if len(keep)>=36:break
 return keep
def digitize(key,idx,mask,cuts,im,ref):
 main=contour(mask)
 x,y,w,h=cv2.boundingRect(main);b=[int(x),int(y),int(w-1),int(h-1)]
 if min(w,h)<5:raise ValueError('分块太薄，请先检查切口')
 ports,r=portset(mask,b,cuts,idx)
 pts=lambda e:flatten(norm(cv2.approxPolyDP(main,e,True).reshape(-1,2),b))
 levels=[[pts(max(.95,max(w,h)*v))]for v in (.013,.0056,.00235)]
 levels=[a if len(a[0])>=6 else [pts(.65)]for a in levels]
 lines=trace(im,mask,b)
 name=key+('-A'if idx<0 else '-'+str(idx))
 return dict(code=name,part=idx,box=b,ports=ports,radius=r,pixels=int((mask>0).sum()),pts=levels[2],variants=levels,lines=lines,
             lineType=[linework.guess(x) for x in lines],ref=key,oid=ref['oid'])
def decompose(code,out=None,force=False,method='auto'):
 if force:source(code,True)
 mode,m,idx,cuts=maskcuts(code,method)
 d=cache/code;ref=read(d/'ref.json');im=load(d/'crop.png')
 samples=[digitize(code,j,a,cuts,im,ref)for j,a in enumerate([m,np.uint8(idx==1)*255,*[row[0]for row in cuts]],-1)]
 # Shared chord belongs to both faces in normalized space. Retain input coordinates as source evidence.
 seams=[]
 for j,(mask,line,data)in enumerate(cuts):
  a,b=np.array(line);v=b-a
  seams.append(dict(id='cut'+str(j+1),points=flatten(line,2),width=round(length(v),2),angle=round(math.degrees(math.atan2(*v[::-1])),2),**data))
 record={'schema':'ifx.partition/1','ref':ref,'mask':mode,'cuts':seams,'pieces':samples,
      'total':int((m>0).sum()),'residual':int((m>0).sum())-sum(v['pixels']for v in samples[1:])}
 assert record['residual']==0
 imwrite(d/'groups.png',idx)
 dump(out or d/'parts.json',record)
 return record
def reviewParts(records):
 table=[]
 for obj in records:
  for p in obj['pieces']:
   w,h=p['box'][2:];k=153/max(w,h)
   im=np.full((192,192,3),(41,35,26),np.uint8)
   size=np.array([w,h])*k;start=96-size*.5
   pt=lambda l:np.rint(start+np.array(l).reshape((-1,2))*size).astype(np.int32)
   cv2.fillPoly(im,[pt(p['pts'][0])],(182,184,178),cv2.LINE_AA)
   for v in p['lines'][:14]:cv2.polylines(im,[pt(v)],False,(88,80,74),1,cv2.LINE_AA)
   a,b=[tuple(pt(p['ports'][n])[0])for n in ('plug','tip')]
   cv2.line(im,a,b,(172,139,69),1,cv2.LINE_AA)
   for n,s in p['ports'].items():
    dot=tuple(pt(s)[0])
    if n.startswith('cut') or n in('plug','tip'):cv2.circle(im,dot,4,(218,174,62)if n=='tip'else(27,165,248),-1,cv2.LINE_AA)
   table.append((p['code']+'   '+str(len(p['lines'])),im))
 thumbgrid(table,W/'接口.jpg',6,(188,194))
