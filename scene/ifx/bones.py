"""Pose compiler for Battlemap Studio. Source plates retain their normalised coordinate system and ports."""
from parts import *
import copy
from functools import lru_cache
def np2(x):return np.asarray(x,float)
def R2(deg):
 a=math.radians(deg);c,s=math.cos(a),math.sin(a)
 return np.array([[c,-s],[s,c]])
def orient(d):return math.degrees(math.atan2(d[1],d[0]))
def pt(angle):return R2(angle)[:,0]
def turn(x):return round((x+180)%360-180,2)
def move(v,angle,d):return np2(v)+pt(angle)*d
def mix(a,b,t):return np2(a)*(1-t)+np2(b)*t
def wh(s):return np.array([s['w'],s['h']])
def pos(s):return np.array([s['cx'],s['cy']])
def pin(s,k):return s['ports'][k] if type(k)==str else k
def world(s,v='hub'):return pos(s)+R2(s['rot'])@((np2(pin(s,v))-.5)*wh(s))
def uv(s,p):return flatten(.5+R2(-s['rot'])@(np2(p)-pos(s))/wh(s),7)
def mirror(flat,j):
 a=np2(flat).reshape((-1,2))
 if j:a[:,0]=1-a[:,0]
 return flatten(a)
def ellipse(x=.5,y=.5,rx=.5,ry=None,n=40,angle=0):
 a=np.arange(n)*math.tau/n
 return flatten(np.stack([np.cos(a)*rx,np.sin(a)*(ry if ry!=None else rx)],axis=1)@R2(angle).T+[x,y])
def poly(v):return flatten(v)
def curve(v,n=36):
 p=np2(v);t=np.linspace(0,1,n)[:,None];k=len(p)-1
 return sum(math.comb(k,i)*t**i*(1-t)**(k-i)*p[i]for i in range(k+1))
def partID(k):return 'P'+k if k[0].isdigit()else k
@lru_cache(None)
def registry(k):
 a=read(cache/k/'parts.json')
 return a['ref'],{p['code']:p for p in a['pieces']}
def refData(k):
 v=partID(k);ref,ds=registry(v.rsplit('-',1)[0]);return ref,ds[v]
def simple(name,pts,loc,size,rot,mat='steel',v=0,role='front',**extras):
 a=dict(id='',name=name,cx=round(float(loc[0]),2),cy=round(float(loc[1]),2),w=round(float(size[0]),2),h=round(float(size[1]),2),rot=turn(rot),v=v,mat=mat,cut=False,face=role,pts=[pts],lines=[],line=1,facets=[],ports={'hub':[.5,.5],'plug':[.5,.5]},socket=[.5,.5],forge={'kind':'link'})
 a.update(extras);return a
def plate(key,name,loc,size,rot=0,mat='wall',v=0,flip=False,density=1,skin='shell'):
 r,q=refData(key);mv=lambda p:mirror(p,flip)
 if not isinstance(size,(tuple,list,np.ndarray)):size=np.array(q['box'][2:])*size/max(q['box'][2:])
 ports={k:mv(p)for k,p in q['ports'].items()}
 n=max(2,round(min(16,max(2,min(size)*.046+max(size)*.01))*density))
 lvls=[[mv(p)for p in level]for level in q['variants']]
 src=dict(key='i:'+r['key'],name=name,source=r['oid'],issue=r['n'],asset=r['key'],page=r['page'],origin='图片 · '+r['book'],rights='按图片许可使用',method='自动取形 · 接口构件')
 s=simple(name,lvls[2][0],loc,size,rot,mat,v,variants=lvls,level=2,lines=[mv(t)for t in q['lines']],line=round(min(1,n/max(len(q['lines']),1)),4),socket=ports['plug'],ports=ports,source=src,forge={'kind':'plate','code':q['code'],'flip':bool(flip),'skin':skin,'crop':q['box'],'pageBox':r['box'],'sheet':r['size'],'bookID':r['bookID'],'ref':r['ref'],'sha':r['sourceSHA'],'seq':r['seq'],'member':r['member'],'part':q['part']})
 return s
def bind(s,parent,uv0=None,at=None):
 root=pin(s,uv0 if uv0 is not None else s.get('socket',[.5,.5]))
 joint={'to':parent['id'],'at':uv(parent,world(s,root))if at is None else flatten(at,7),'pin':flatten(root,7),'turn':turn(s['rot']-parent['rot']),'rw':round(s['w']/parent['w'],7),'rh':round(s['h']/parent['h'],7)}
 s['joint']=joint;return s
def shift(s,point,pivot):
 n=pos(s)+np2(point)-world(s,pivot)
 s['cx']=round(float(n[0]),2);s['cy']=round(float(n[1]),2)
 return s
def facet(s,title,p,role='trim',mat='inherit',v=0):
 s['facets'].append(dict(tag=title,pts=flatten(p),role=role,mat=mat,value=v))
 return s
def lines(s,*paths):
 s.setdefault('strokes',[]).extend(flatten(x)for x in paths)
 return s
def bolt(s,x,y,r,gear=False):
 k=s['w']/s['h']
 facet(s,'轴座',ellipse(x,y,r,r*k,20),'inset','ink',-25)
 facet(s,'紧固钉',ellipse(x,y,r*.64,r*.64*k,6),'trim','steel',12)
 if gear:lines(s,[x-r*.36,y+r*.08*k,x+r*.36,y-r*.08*k])
 return s
def pivotcaps(s,lit=False):
 # Actual stacked facets editable in the host. Ring and lens sit on the same pivot.
 for tag,d,role,m,k in [('外轮',.419,'trim','steel',13),('凹槽',.342,'inset','ink',-36),('芯环',.26,'trim','brass',22),('轴心',.174,'lit' if lit else 'front','lamp'if lit else 'steel',24 if lit else -4)]:
  facet(s,tag,ellipse(rx=d,n=24),role,m,k)
 if s['w']>=42:
  for j in range(6):
   a=pt(60*j);lines(s,np.array([.5+a*.348,.5+a*.458]))
 return s
PAINT={'wall':16,'ink':-63,'brass':13,'steel':-15,'glass':-32,'lamp':67,'rust':-2,'plain':14}
class Build:
 def __init__(self,key,title,notes,unit='specimen'):
  self.key=key;self.title=title;self.notes=notes;self.unit=unit
  self.items=[];self.z=[];self.groups=[];self.branch='中躯'
 def group(self,v):self.branch=v
 def add(self,s,p=None,z=1,pivot=None,tag=None):
  s['id']=tag or self.key+'_'+str(len(self.items)+1).zfill(3)
  s['forge']['group']=self.branch
  if p is not None:bind(s,p,pivot)
  else:assert not self.items
  self.items.append(s);self.z.append(z)
  return s
 def put(self,p,z,key,name,center,size,angle=0,mat='wall',val=None,flip=False,plug=None,density=1,skin='shell',tag=None):
  s=plate(key,name,center,size,angle,mat,PAINT[mat]if val is None else val,flip,density,skin)
  if plug is not None:shift(s,center,plug)
  return self.add(s,p,z,plug or 'hub',tag)
 def arm(self,p,z,key,name,a,b,thick=1,mat='wall',val=None,flip=False,plug='plug',end='tip',density=1,skin='shell',tag=None):
  # Place the root on the receiving port and set the distal anchor exactly. Thickness scales normal to the long side.
  _,q=refData(key);size=np2(q['box'][2:]);size[np.argmin(size)]*=thick
  s=plate(key,name,a,size,0,mat,PAINT[mat]if val is None else val,flip,density,skin)
  v=world(s,end)-world(s,plug);d=np2(b)-np2(a);k=length(d)/max(.02,length(v))
  s.update(w=round(float(s['w']*k),2),h=round(float(s['h']*k),2),rot=turn(orient(d)-orient(v)))
  shift(s,a,plug)
  return self.add(s,p,z,plug,tag)
 def disk(self,p,z,name,c,d,m='steel',v=None,mode='bearing',rot=0,ratio=1,tag=None):
  s=simple(name,ellipse(),c,(d,d*ratio),rot,m,PAINT[m]if v==None else v,forge={'kind':mode})
  if mode in ['bearing','live']:pivotcaps(s,mode=='live')
  if mode=='lens':
   for title,rad,mt,rl,k in [('镜圈',.449,'brass','trim',8),('内壁',.4,'ink','inset',-36),('角膜',.324,'glass','front',9),('虹膜',.247,'lamp','lit',56),('暗瞳',.125,'ink','inset',-56)]:
    facet(s,title,ellipse(rx=rad,n=42),rl,mt,k)
   facet(s,'高光',ellipse(.413,.379,.043,n=14),'lit','lamp',87)
   for j in range(12):
    a=pt(j*30);lines(s,[.5+a*.409,.5+a*.443])
  return self.add(s,p,z,'hub',tag)
 def link(self,p,z,name,a,b,r1,r2=None,mat='steel',v=None,bands=2,kind='strut',tag=None):
  r2=r1*.76 if r2 is None else r2
  d=np2(b)-a;l=length(d);k=max(r1,r2);l1=.37*r1;l2=.27*r2;h=l+l1+l2;u=l1/h;q=1-l2/h
  uv1=[u,.5];uv2=[q,.5];s1=.5*r1/k;s2=.5*r2/k
  points=[0,.5-s1*.59,u,.5-s1,min(q,u+.145),.5-s1*.94,q,.5-s2,1,.5-s2*.44,1,.5+s2*.53,q,.5+s2,min(q,u+.2),.5+s1,u,.5+s1,0,.5+s1*.51]
  s=simple(name,points,np2(a)+pt(orient(d))*(h*.5-l1),(h,k),orient(d),mat,PAINT[mat]if v is None else v,ports={'hub':[.5,.5],'plug':uv1,'tip':uv2},socket=uv1,forge={'kind':kind})
  if bands:
   facet(s,'护脊',[u,.5-s1*.81,q,.5-s2*.76,q,.5-s2*.42,u,.5-s1*.25],'top','inherit',22)
   lines(s,[u,.5+s1*.54,q,.5+s2*.55])
   for x in np.linspace(.1,.87,bands):
    xi=u+(q-u)*x;w=min(.04,k*.16/h)
    facet(s,'紧箍',[xi-w,.0,xi+w,.0,xi+w,1,xi-w,1],'trim','brass'if bands<4 and x<.2 else 'ink',-6)
  return self.add(s,p,z,uv1,tag)
 def cord(self,p,z,name,path,d1,d2=.4,m='ink',val=None,kind='cable',ticks=0,tag=None):
  a=curve(path,34 if len(path)<=4 else 52)
  uvv=np.gradient(a,axis=0);orth=np.stack([-uvv[:,1],uvv[:,0]],axis=1)/np.maximum(.01,length(uvv)[:,None])
  bevel=np.linspace(d1,d2,len(a))[:,None]*.5
  one=a-orth*bevel;two=a+orth*bevel
  edge=np.vstack((one,two[::-1]));xy=edge.min(axis=0);scale=np.maximum(np.ptp(edge,axis=0),.24)
  uv1=flatten((a[0]-xy)/scale);uv2=flatten((a[-1]-xy)/scale)
  s=simple(name,flatten((edge-xy)/scale),xy+scale*.5,scale,0,m,PAINT[m]if val==None else val,ports={'hub':flatten((a[len(a)//2]-xy)/scale),'plug':uv1,'tip':uv2},socket=uv1,forge={'kind':kind})
  if d1>14:lines(s,(a[2:-2]-orth[2:-2]*bevel[2:-2]*.43-xy)/scale)
  if ticks:
   for i in np.linspace(2,len(a)-3,ticks,dtype=int):lines(s,(np.array([one[i],two[i]])-xy)/scale)
  return self.add(s,p,z,uv1,tag)


 def art(self,sz=1680,border=.066):
  shapes=copy.deepcopy([x for _,x in sorted(zip(self.z,self.items),key=lambda v:v[0])])
  poly=np.vstack([((np2(q).reshape((-1,2))-.5)*wh(s))@R2(s['rot']).T+pos(s) for s in shapes for q in s['pts']])
  span=np.ptp(poly,axis=0);mid=(poly.min(axis=0)+poly.max(axis=0))*.5
  factor=sz*(1-border*2)/max(span)
  for s in shapes:
   xy=(pos(s)-mid)*factor+sz*.5
   s.update(cx=round(xy[0],2),cy=round(xy[1],2),w=round(s['w']*factor,2),h=round(s['h']*factor,2))
  byid={s['id']:s for s in shapes};assert len(byid)==len(shapes)
  for s in shapes:
   if 'joint'in s:bind(s,byid[s['joint']['to']],s['joint']['pin'])
  layer=dict(id=self.key,name=self.title,gray=142,mat='steel',style='',hidden=False,lock=False,opacity=1,detail=1,ink=.59,seed=37,shapes=shapes)
  return dict(version=1,w=sz,h=sz,scale=1,style='tide',angle=41,lines=.35,showLines=True,edges=True,printLines=True,weight=1.14,ink=.59,layers=[layer],ifx=dict(v=1,id=self.key,title=self.title,story=self.notes,mode=self.unit))
def buildUnit(r):
 # Unit is also the source-to-cut alignment test. Neighbouring pieces share exactly one editable hinge.
 code=r['ref']['key'];key=code.lower()
 b=Build(key,'原位拆件 · '+code,'在切口转动分件，检查与原来笔触的关系。','partition')
 for j,q in enumerate(r['pieces'][1:]):
  x,y,w,h=q['box']
  s=plate(q['code'],('主体'if not j else '分件 '+str(j))+' · '+code,(x+w*.5,y+h*.5),(w,h),mat='wall'if j%2 else 'steel',v=[2,18,-14,9,-23][j])
  b.add(s,b.items[0]if j else None,j,'plug')
 return b.art(940)
def packShape(name,o):
 return dict(format='studio.shape/1',name=name,art=o)
def check(o):
 from flat import valid
 o=json.loads(json.dumps(o,ensure_ascii=False,allow_nan=False))
 valid(o,unit=True)
 for l in o['layers']:
  byid={s['id']:s for s in l['shapes']}
  for s in l['shapes']:
   if not s.get('joint'):continue
   j=s['joint'];a=byid[j['to']]
   assert length(world(a,j['at'])-world(s,j['pin']))<.002
   assert abs(turn(s['rot']-a['rot']-j['turn']))<.02
 return o
