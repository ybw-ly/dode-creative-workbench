"""One local page request per child process. stdin JSON, stdout an envelope. Never accept a disk path."""
from edition import *
def manuals(s,seq,small,coords):
 if not isinstance(coords,list)or len(coords)!=4 or not all(type(v) in (float,int) and 0<=v<=1 for v in coords):raise ValueError('请在画页中拖出一个矩形')
 w,h=small.shape[1::-1];n=s.n
 a,b,c,d=[round(v*k)for v,k in zip(coords,[w,h,w,h])]
 if min(c-a,d-b)<29:raise ValueError('选框太小，请多留一些轮廓')
 ref=s.refs[seq];key=f'M{n:02}-{seq:04}-'+hashlib.sha256(str([a,b,c,d]).encode()).hexdigest()[:10]
 r=dict(oid=key,box=[a,b,c,d],size=[w,h],seq=seq,n=n)
 im=fit(crop(s,r),860)
 r.update(book=rolls()[n],key=key,bookID=FILES[n]['id'],bookFile=Path(FILES[n]['path']).name,
          ref=ref['id'],member=ref['member'],page=ref['base_page'],cropWH=list(im.shape[1::-1]),crc=ref['crc'],
          sourceSHA=hashlib.sha256(im.tobytes()).hexdigest(),altBoxes=[],manual=True)
 return key,(small,im,r)
def job(d):
 n=d.get('book');seq=d.get('seq');method=d.get('mask','auto')
 if type(n)!=int or n not in FILES or type(seq)!=int or seq<1 or seq>FILES[n]['slots']:raise ValueError('请从有记录的册号和图序中选择')
 if method not in ['auto','sal','ink','mix']:raise ValueError('遮罩方式无效')
 with Source(n)as s:
  if seq not in s.refs:raise ValueError('图序不在该册的目录中。请试下一项')
  small=s.get(seq,SIZE);rows=page(s,seq,small)
  ref=s.refs[seq]
  if d['op']=='page':
   return dict(book=n,seq=seq,fmt=FILES[n]['kind'],member=ref['member'],source=ref['id'],pic=asURI(small,1010,87),
               size=list(small.shape[1::-1]),items=[dict(oid=r['oid'],box=r['box'],url=asURI(small[r['box'][1]:r['box'][3],r['box'][0]:r['box'][2]],180,86))for r in rows[:42]])
  if d['op']!='split' or d.get('source')!=ref['id']:raise ValueError('请先读取对应画页')
  if 'manual'in d:
   code,material=manuals(s,seq,small,d['manual'])
  else:
   cand=next((q for q in rows[:42] if q['oid']==d.get('oid')),None)
   if not cand:raise ValueError('请选择该页的候选，或手动拉框')
   code=cand['oid'];material=None
 source(code,True,material)
 decompose(code,method=method)
 unit=next(options(code))[1]
 return unit
if __name__=='__main__':
 try:
  req=json.load(sys.stdin);obj=job(req)
  sys.stdout.write(compact({'data':obj}))
 except Exception as e:
  msg='原书或索引当前不可读取，请核对图片目录。'if isinstance(e,(OSError,KeyError,AssertionError))else(str(e)[:156] if type(e)==ValueError else '没有得到可用轮廓。换个框或遮罩再试。')
  sys.stdout.write(compact({'error':msg}))
