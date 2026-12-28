"""Local image folder adapter. Only indexed image numbers can be requested."""
from pathlib import Path
import cv2
import numpy as np
import hashlib, json
from PIL import Image

APP=Path(__file__).resolve().parents[1]
DIR=APP/'data/pages'
SIZE=1000
def files():
    DIR.mkdir(parents=True,exist_ok=True)
    return [APP/'dist/shape.png']+sorted(p for p in DIR.iterdir() if p.is_file() and p.resolve().is_relative_to(DIR.resolve()) and p.suffix.lower() in ('.jpeg','.png','.jpg','.webp'))[:9998]
def listing():
    return dict(books=[dict(n=1,title='示例与本地图片',kind='Image',size=len(files()),present=True)],masks=True)
FILES={1:dict(id='local',path='images',kind='Image',slots=len(files()))}
def read(p):return json.loads(Path(p).read_text('utf8'))
def load(p):return cv2.imdecode(np.fromfile(p,np.uint8),cv2.IMREAD_UNCHANGED)
def fit(im,size):
    f=min(1,size/max(im.shape[:2]))
    return cv2.resize(im,None,fx=f,fy=f,interpolation=cv2.INTER_AREA) if f<1 else im.copy()
def ell(r):
    n=max(1,int(r))*2+1
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
def papergray(im):return cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
def ink_alpha(im):return 255-papergray(im)
def contrast_mask(im):
    gray=papergray(im)
    bg=np.median(np.concatenate([gray[0],gray[-1],gray[:,0],gray[:,-1]]))
    return cv2.threshold(np.abs(gray.astype(float)-bg).astype('uint8'),0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU)[1]
class Source:
    def __init__(self,n):
        self.n=n
        self.paths=files()
        self.refs={i:dict(id=str(i),member=str(i),base_page=i,crc=0) for i in range(1,len(self.paths)+1)}
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def get(self,seq,size):
        with Image.open(self.paths[seq-1]) as im:
            if im.width*im.height>18000000:raise ValueError('请先缩小图片')
            rgb=im.convert('RGBA')
            base=Image.new('RGB',im.size,'white')
            base.paste(rgb,mask=rgb.getchannel('A'))
            self.image=fit(np.array(base)[:,:,::-1],size)
        self.refs[seq]['id']=hashlib.sha256(self.image.tobytes()).hexdigest()[:16]
        return self.image
def page(s,seq,small):
    h,w=small.shape[:2]
    return [dict(oid=f'B01-{seq:04}-01',box=[0,0,w,h],size=[w,h],seq=seq,n=1,ref=s.refs[seq]['id'],member=str(seq),page=seq)]
def crop(s,r):
    a,b,c,d=r['box']
    return s.image[b:d,a:c]
