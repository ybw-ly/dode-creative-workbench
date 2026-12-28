// A shared 2.5D finish for editable, flat pieces. This function also runs in a dedicated browser worker.
// No book pixels are available to the shader. The drawing and finish use the same path rasterization.
export function shadePlate(input){
 const {width:W,height:H,layer,angle=41,style='tide',mode='beauty'}=input,sz=W*H
 if(!(W>=32&&H>=32&&W<=3200&&H<=2400&&sz<=5500000))throw Error('请检查画板尺寸')
 const pi=Math.PI,rad=pi/180,A=angle*rad,Lx=-Math.cos(A),Ly=-Math.sin(A)
 const {abs,min,max,pow,round,sqrt,floor,sin,cos,exp,imul}=Math
 const K=input.refK?max(.38,min(4,input.refK)):Math.max(.45,Math.sqrt(sz)/1600),tone=mode==='tone',gray=mode==='gray',sil=mode==='mask'
 const detail=max(0,min(2.5,layer.detail??1)),weight=max(.7,min(4,input.weight??1.2)),ink=layer.ink??input.ink??.62
 const clamp=(v,l=0,h=1)=>max(l,min(h,v)),u8=n=>clamp(n,0,255)|0
 const lerp=(a,b,t)=>a+(b-a)*t
 function hash(x,y,t=379){
  let v=imul(x,3432918353)^imul(y,461845907)^imul(t,244792153)
  v=imul(v^v>>>16,2246822507);v=imul(v^v>>>13,3266489909)
  return ((v^v>>>16)>>>0)/4294967295
 }
 function field(x,y,t=183){
  const i=floor(x),j=floor(y)
  let a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b)
  return lerp(lerp(hash(i,j,t),hash(i+1,j,t),a),lerp(hash(i,j+1,t),hash(i+1,j+1,t),a),b)
 }
 function filter(a,w,h,r,n=1){
  r=max(1,round(r))
  const b=new Float32Array(a.length),norm=1/(2*r+1)
  for(let k=0;k<n;k++){
   for(let y=0;y<h;y++){
    const row=y*w;let s=0
    for(let x=0;x<=min(w-1,r);x++)s+=a[row+x]
    for(let x=0;x<w;x++){
     b[row+x]=s*norm
     if(x>=r)s-=a[row+x-r]
     if(x+r+1<w)s+=a[row+x+r+1]
    }
   }
   for(let x=0;x<w;x++){
    let s=0
    for(let y=0;y<=min(h-1,r);y++)s+=b[y*w+x]
    for(let y=0;y<h;y++){
     a[y*w+x]=s*norm
     if(y>=r)s-=b[(y-r)*w+x]
     if(y+r+1<h)s+=b[(y+r+1)*w+x]
    }
   }
  }
  return a
 }
 function distance(raw,w,h){
  let d=new Float32Array(w*h),radius=0
  for(let q=0;q<d.length;q++)if(raw[q*4+3]>77)d[q]=9e4
  const c=1.414214
  for(let i=w+1;i<d.length-w-1;i++)if(d[i])
   d[i]=min(d[i-1]+1,d[i-w]+1,d[i-w-1]+c,d[i-w+1]+c)
  for(let i=d.length-w-2;i>w;i--)if(d[i]){
   const v=min(d[i],d[i+1]+1,d[i+w]+1,d[i+w+1]+c,d[i+w-1]+c)
   d[i]=v;radius=max(v,radius)
  }
  return {d,radius}
 }
 const series={
  tide:['cebea0','516a6b','bf4824','c48a3c','213034','248385','75fff0','d4d7bc','26352e','77fff0'],
  night:['a6c8c7','405174','6d494e','b0764a','1a2031','365389','ff6a28','b0b2c3','2c3448','ff7029'],
  oxide:['e9bd7f','694846','a92f1d','db7629','211f25','733241','ffd779','e5cba4','3e2b28','ffc058'],
  jade:['abc395','335851','733d24','c3a148','132920','287555','ceff70','c6ce91','243522','cbff63'],
  paper:['c1b69c','61564b','9b4229','926f3c','2e2825','72655b','ffce7b','c6ba9d','41352d','f1934d']
 }
 const aged=(input.finish==='hull'&&!tone&&!gray&&!sil),patina=clamp(input.weather??.84,0,1)
 if(aged)series.tide=['b9ad88','425352','a53f22','a97436','141e22','216767','f06022','c7c7a1','353835','ff6024']
 const palette=(series[style]||series.tide).map(h=>h.match(/../g).map(x=>parseInt(x,16)))
 const slot={wall:0,steel:1,rust:2,brass:3,ink:4,glass:5,lamp:6,plain:7,rock:8,wood:3,roof:1,stone:0,sea:5,mountain:8,sun:6}
 const accents=palette[9],light=new Float32Array(sz),buf=new Uint8ClampedArray(sz*4),owner=new Uint16Array(sz)
 // A weighted occluder at the insertions avoids a false, ruler-straight shadow
 // where the surface changes from flesh into the receiving limb.
 const hasTissue=layer.shapes.some(s=>s.web?.v===1&&!s.fit?.peel)&&!gray&&!sil&&mode!=='directions'
 const film=hasTissue?new Uint8Array(sz):null,bed=hasTissue?new Uint16Array(sz):null
 const cv=new OffscreenCanvas(80,80),ctx=cv.getContext('2d',{willReadFrequently:true})
 const mult=input.mult||1,regions=mode==='directions'
 const roleId={auto:0,front:1,left:2,right:3,top:4,base:5,inset:6,lit:7,trim:8}
 const directionColors=[[156,164,172],[97,166,196],[88,108,163],[111,194,149],[244,194,101],[101,86,138],[54,62,78],[244,132,83],[206,121,152]]
 const roleLights=[1,1,.88-.42*sin(A),.88+.42*sin(A),1.06+.29*cos(A),.7-.2*cos(A),.45,1.55,1.16]
 function draw(s,i){
  const rot=s.rot*rad,c=cos(rot),sn=sin(rot),w0=s.w*mult,h0=s.h*mult,cx=s.cx*mult,cy=s.cy*mult
  const pts=(p)=>{let a=[];for(let k=0;k<p.length;k+=2){
   let u=(p[k]-.5)*w0,v=(p[k+1]-.5)*h0;a.push(cx+c*u-sn*v,cy+sn*u+c*v)
  }return a}
  const rings=s.pts.map(pts)
  let xm=W,ym=H,X=0,Y=0
  for(let q of rings)for(let j=0;j<q.length;j+=2){
   xm=min(xm,q[j]);ym=min(ym,q[j+1]);X=max(X,q[j]);Y=max(Y,q[j+1])
  }
  const ox=max(0,floor(xm))-5,oy=max(0,floor(ym))-5,w=min(Math.ceil(X),W)-ox+6,h=min(Math.ceil(Y),H)-oy+6
  if(w<10||h<10)return
  cv.width=w;cv.height=h;ctx.lineJoin='round';ctx.lineCap='round'
  function path(q,close=false){
   ctx.beginPath();ctx.moveTo(q[0]-ox,q[1]-oy)
   for(let j=2;j<q.length;j+=2)ctx.lineTo(q[j]-ox,q[j+1]-oy)
   if(close)ctx.closePath()
  }
  ctx.fillStyle='#fff'
  for(let q of rings){path(q,true);ctx.fill()}
  const raw=ctx.getImageData(0,0,w,h).data;ctx.clearRect(0,0,w,h)
  const mat=slot[s.mat==='inherit'?layer.mat:s.mat]??1,facets=s.facets||[]
  function pColor(idx){return 'rgb('+(idx&255)+','+((idx>>8)&255)+',0)'}
  facets.forEach((f,j)=>{path(pts(f.pts),true);ctx.fillStyle=pColor(j+1);ctx.fill()})
  const facetsRaw=facets.length?ctx.getImageData(0,0,w,h).data:null
  ctx.clearRect(0,0,w,h)
  const amount=s.line??layer.line??input.lines??.35,pens=amount<=0?[]:(s.lines||[]).filter((l,j)=>s.edits?.[j]!=='omit'&&(j<round(s.lines.length*amount)||s.edits?.[j]))
  if(amount>0)pens.push(...(s.strokes||[]).filter((l,j)=>s.edits?.[(s.lines?.length||0)+j]!=='omit'))
  ctx.lineWidth=max(.62,K*weight*(gray?1.12:1));ctx.strokeStyle='#fff'
  if(input.showLines!==false)for(let q of pens){path(pts(q));ctx.stroke()}
  const fitting=s.forge?.kind==='coupler',hardware=fitting&&s.forge.skin==='bearing',shell=fitting&&s.forge.skin==='carapace',soft=fitting&&!hardware&&!shell
  const tissue=soft&&s.web?.v===1&&!s.fit?.peel&&s.web.rows?.length>2
  const ring=tissue&&s.web.shell
  let fieldU,fieldV,fieldR,stretch,fold
  if(tissue){
   const rows=s.web.rows.map(pts),N=rows.length-1
   fieldU=new Float32Array(w*h);fieldV=new Float32Array(w*h)
   fieldR=clamp(s.web.depth,.02,1)*w0
   stretch=s.web.strain||[1,1];fold=clamp(abs(s.web.bend)/123)
   // Rasterise the two halves of a weighted strip. Each sample knows its attachment distance
   // and side. The inside wrinkles, the outside stretches. Neither slides under rotation.
   function tri(a,b,c){
    const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],area=ux*vy-uy*vx
    if(abs(area)<.00001)return
    const x0=max(0,floor(min(a[0],b[0],c[0])-ox)),y0=max(0,floor(min(a[1],b[1],c[1])-oy))
    const x1=min(w-1,Math.ceil(max(a[0],b[0],c[0])-ox)),y1=min(h-1,Math.ceil(max(a[1],b[1],c[1])-oy))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const dx=x+ox+.5-a[0],dy=y+oy+.5-a[1]
     const g=(dx*vy-dy*vx)/area,j=(ux*dy-uy*dx)/area,t=1-g-j
     if(t<-.018||g<-.018||j<-.018)continue
     fieldU[y*w+x]=clamp(a[2]*t+b[2]*g+c[2]*j)
     fieldV[y*w+x]=clamp(a[3]*t+b[3]*g+c[3]*j,-1,1)
    }
   }
   const pt=(i,j)=>[rows[i][j*2],rows[i][j*2+1],i/N,j-1]
   for(let i=0;i<N;i++)for(let j=0;j<2;j++){
    tri(pt(i,j),pt(i+1,j),pt(i+1,j+1));tri(pt(i+1,j+1),pt(i,j+1),pt(i,j))
   }
  }
  ctx.lineWidth=max(.68,K*(gray?1.57:1.03))
  if(!fitting)for(let f of facets){path(pts(f.pts),true);ctx.stroke()}
  const inkRaw=ctx.getImageData(0,0,w,h).data
  if(fitting&&facetsRaw&&input.showLines!==false){
   const id=j=>facetsRaw[j+3]>106?facetsRaw[j]+256*facetsRaw[j+1]:0
   for(let i=w+1;i<w*(h-1)-1;i++){
    const j=4*i,v=id(j)
    if(v&&(v!==id(j-4)||v!==id(j-4*w)))inkRaw[j+3]=max(inkRaw[j+3],gray?213:162)
   }
  }
  const {d,radius}=distance(raw,w,h),depth=new Float32Array(w*h),material=new Uint8Array(w*h),tints=new Float32Array(w*h)
  const labels=new Uint8Array(w*h)
  const kind=s.forge?.kind||'shape',skin=s.forge?.skin,hard=kind==='bearing'||kind==='live'||kind==='lens'||kind==='strut'
  const bulge=(s.forge?.kind==='plate'?.88:hard?.58:1.15),groove=K*1.46*detail
  const r=Math.max(1,radius),pale=s.mat==='wall',enamel=skin==='fluted',mass=Math.min(w0,h0)
  const phase=(s.forge?.code?.charCodeAt(5)||0)*.24
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
   let k=y*w+x,j=k*4,alpha=raw[j+3]
   if(!alpha)continue
   let f=facetsRaw&&facetsRaw[j+3]>106?facets[(facetsRaw[j]+256*facetsRaw[j+1])-1]:null
   let m=(f&&slot[f.mat]!=null)?slot[f.mat]:mat
   // Legacy relief facets encode a height offset and their own material. Only a newly marked face
   // adds directional gain. Retain authored offsets so unchanged editions render pixel-identically.
   const face=f&&(regions||f.directional)?f.role:s.face||layer.face
   labels[k]=roleId[face]||0
   material[k]=labels[k]===7?6:m
   let D=d[k],p=D/r,G=inkRaw[j+3]/255
   const relief=f?.role||face
   const foff=(relief==='inset'?-3.3:relief==='trim'?1.8:relief==='lit'?1.3:0)
   tints[k]=(s.v||0)+(f?.value||0)
   if(gray||sil)continue
   let a=x+ox-cx,b=y+oy-cy,u=(a*c+b*sn)/w0,v=(b*c-a*sn)/h0
   // Surface height, not a prelit photographic texture.
   let z=bulge*r*(.49*sqrt(max(0,2*p-p*p))+.13*p)
   if(kind==='plate'&&mass>26*K)z+=.076*mass*exp(-3.2*(u*u+v*v))
   if(kind==='strut')z+=.36*r*(1-min(1,4*v*v))
   if(kind==='lens'||kind==='bead'||kind==='bladder'||kind==='bearing'||kind==='live'){
    let R=sqrt(u*u+v*v)
    z=r*(hard?.42:.77)*sqrt(max(0,1-4*R*R))
    if(kind==='lens'&&R<.343)z+=r*.27*sqrt(max(0,1-8.5*R*R))
   }
   if(enamel){
    let ridge=1-abs(cos((u-.28*v+u*v*.18)*27+phase))
    z+=min(6*K,.16*r)*ridge*ridge*clamp(D/(K*7))
   }
   if(!hard&&kind==='plate'&&r>24*K){
    let rim=(D/K-7.1)
    z+=K*(1.35*exp(-.32*(rim+3)**2)-1.2*exp(-.43*rim*rim))
   }
   if(tissue){
    const t=fieldU[k],q=fieldV[k],u=clamp(min(t,1-t)*4.3),slope=q* (s.web.bend>0?1:-1)
    const top=sin(pi*t),compression=fold*clamp(slope*1.36)*top
    const muscle=cos((q+.08*sin(t*5.1+q*3))*s.web.count*3.8)*.5+.5
    const groove0=pow(.5+.5*cos((t+.047*(1-slope)**2)*52),5)*compression
    const softHue=skin==='sinew'
    const vein=sin(t*18+q*5.8)
    z=fieldR*(sqrt(max(0,1-q*q))*(.32+.18*top)+.042*muscle*muscle*top-.075*groove0)
    if(!softHue)z+=fieldR*(.036*vein*vein*top+(m===6?.071:0))
    z+=fieldR*.013*clamp(D/K,0,6)+G*groove*.69
    z*=.66+.34*u
    if(ring){
     const edgeT=min(t,1-t)-ring.rim,t0=clamp((t-ring.rim)/(1-2*ring.rim))
     const arc=sin(pi*t0),root=sqrt(max(0,1-q*q)),buckle=fold*clamp(slope*.5+.5)
     const phase=2*pi*ring.folds*(t0+.045*arc*root+.016*q*arc)
     const pleat=pow(.5+.5*cos(phase),3)
     const e=exp(-1*(edgeT*55)**2)
     const seal=edgeT<=0?.056+.014*cos(12*q+t*5):-.05*arc+(.026+.092*buckle)*(pleat-.46)*arc
     z=fieldR*((.46+.057*e+seal)*root+.076*e+.022*clamp(D/(6*K)))+.88*G*groove
    }
   }else if(fitting){
    const R=mass/5.6,X=u*5.6,Y=v*5.6,rr=sqrt(X*X+Y*Y),phi=Math.atan2(Y,X)
    const lip=clamp(f?.lift||0,-.16,.25)
    z=R*(lip+.045*sqrt(max(0,1-.78*rr*rr)))+.14*D
    if(hardware)z+=clamp(1.6-rr)*R*(.026*cos(rr*20)+.023*exp(-64*(rr-.735)**2))
    else if(shell)z+=R*(.028*cos(phi*4+rr*8)+.031*cos(Y*12+sin(X*3)))*clamp(1.28-rr)
    else if(skin==='sinew')z+=R*.022*sin(24*Y+2.8*sin(X*3)+1.3*phi)*clamp(1.55-rr)
    else z+=R*(.31*sqrt(max(0,1-1.88*rr*rr))+.026*cos(phi*6+rr*5))
   }
   depth[k]=z+foff*K-G*groove
  }
  if(!(gray||sil))filter(depth,w,h,clamp(round(K*1.19),1,4),2)
  const slope=gray||sil?null:filter(depth.slice(),w,h,clamp(round(r*.072),2,17),2)


  const heat=tone?[245,245,245]:accents
  for(let y=max(2,-oy);y<min(h-2,H-oy);y++)for(let x=max(2,-ox);x<min(w-2,W-ox);x++){
   const k=y*w+x,j=k*4,alpha=raw[j+3]
   if(!alpha)continue
   let a=x+ox,b=y+oy,n=b*W+a,z=4*n,m=material[k],D=d[k],G=inkRaw[j+3]/255
   if(s.cut){buf[z+3]*=1-alpha/255;if(alpha>127){light[n]=0;owner[n]=0}continue}
   let rgb0=0,rgb1=0,rgb2=0,g=0
   if(sil)rgb0=rgb1=rgb2=245
   else if(gray){
    const f=clamp((layer.gray??145)+tints[k]*1.15,37,243)
    let c=f*(1-.8*ink*G)*((input.edges!==false&&mass>K*6&&D<1.7*K)?.45:1)
    rgb0=c;rgb1=c;rgb2=c
   }else if(regions){
    // Label the dominant tilt of the smooth relief. This suggestion never edits the source.
    const dx=slope[k-1]-slope[k+1],dy=slope[k-w]-slope[k+w]
    const id=labels[k]>1?labels[k]:m===6?7:m===4?6:dx*dx+dy*dy<.27?1:abs(dx)>abs(dy)?(dx>0?3:2):(dy>0?5:4)
    const tint=directionColors[id],gain=D<1.2*K?.43:1-.48*G
    rgb0=tint[0]*gain;rgb1=tint[1]*gain;rgb2=tint[2]*gain
   }else{
    const A=(a+(input.offsetX||0))/K,B=(b+(input.offsetY||0))/K,xx=hash(a+(input.offsetX||0),b+(input.offsetY||0))-.5,v0=field(A*.031,B*.031),fine=field(A*.26,B*.26,93)-.5
    let u0=(a-cx)*c+(b-cy)*sn,v1=(b-cy)*c-(a-cx)*sn
    const u=u0/w0,v=v1/h0
    let grain=(fine*5+xx*8)*detail
    let hx=.36*(depth[k-1]-depth[k+1])+.31*(slope[k-1]-slope[k+1]),hy=.36*(depth[k-w]-depth[k+w])+.31*(slope[k-w]-slope[k+w])
    const err=(.078*xx+.04*fine)*detail
    hx+=err;hy-=err*.65
    let nz=1/sqrt(1+hx*hx+hy*hy),nx=hx*nz,ny=hy*nz
    const lam=(nx*Lx+ny*Ly),facing=.56*nz+.828*lam
    const nh=clamp(nz*.881+lam*.473),spec=pow(nh,m===3||m===1?29:m===5?38:18)
    const edge=clamp(1.25-D/max(1.4,3.3*K))
    let rim=pow(1-nz,2)*.62+pow(clamp(-lam*.86+nz*.49),8)*.27
    const dark=clamp(1.22-facing*1.19),key=clamp(facing)
    let f=.34+key*.85+.053*(1-dark)+(.5-B/1680)*.12
    if(kind==='plate'&&r>22*K){
     let delta=abs(D/K-6.45)
     f-=.26*clamp(1.3-delta)
     if(D/K<5.3)f+=.064
    }
    const anodized=kind==='plate'&&!enamel,brushed=kind==='strut'||m===1
    const line=field((u0+v1*.3)*.071/K,v1*1.7/K,41)
    const wear=clamp((xx+fine*.67+v0*.65-.81+edge*.21)*6)
    let scrape=abs(sin((A*.69+B*.343+v0)*.76))
    const hatch=(scrape<.23?1:0)*clamp((.42-facing)*1.62)*detail
    let noise=(grain+detail*((brushed?12:6)*(line-.5)+17*(v0-.5))-hatch*16)
    if(tone)noise*=.15
    let paint=palette[m]
    let accent=0
    // Broken double paint bands live on component faces. Common wear scale is measured on the drawing.
    if(anodized&&r>K*20){
     let stripe=u+.48*v-.13
     if(m===0&&mass>122*K&&(abs(stripe)<.043||abs(stripe+.072)<.009)&&wear<.7&&D/K>7.4)paint=palette[2]
     if((m===2||m===1)&&mass>85*K&&(abs(stripe-.13)<.018||abs(stripe-.19)<.014)&&D>7.4*K&&wear<.8)paint=palette[0]
     if(D>1.1*K&&D<4.6*K)paint=palette[1]
    }
    if(enamel&&m===5)accent=.16*max(0,1-abs(cos((u-.28*v+u*v*.18)*27+phase)))*clamp(D/(K*8))
    if(!hard&&D/K<5&&D>.8*K&&m!==6&&wear>.8)paint=palette[3]
    if(m===6&&!tone){
     g=clamp(.74+tints[k]*.004+xx*.046)
     f=1.05+.53*clamp(D/(6.5*K))
     if(D<K&&r>K*6)f=.86
    }
    if(tone)paint=[143,143,143]
    let chroma=tone?0:1,metallic=m===1||m===3||m===4||m===5,gloss=tone?.28:metallic?.95:.67
    if(aged&&!soft){
     let worn=patina*detail
     let rust=field((A+floor((s.printOrder??i)*.12)*39)*.1,B*.1,23)*.34+field(A*.045,B*.045,572)*.42+field(A*.4,B*.4)*.17+xx*.24
     let fract=field(A*.18,B*.18,107)*.39+field(A*.022,B*.022,13)*.42+fine*.47+.11
     let pit=rust*.49+fract*.51+edge*.22+G*.1
     if(m!==6){
      let scratch=abs(sin((u0*.092+v1*1.68)/K))
      let warp=field(u0*.029/K,v1*.82/K)
      if((pit>.96-.31*worn||warp>.86&&scratch<.25&&pit>.43)&&m!==4){
       paint=rust>.71?[138,85,45]:[53,44,36]
       if(pit>.78||warp>.89)f*=1.3
       else f*=.73
      }
      if(m===5){
       if(pit>.60&&D/K<10)paint=palette[3]
       f+=.18*(v0-.5)+.05*sin(v1/K*.67+phase)
      }
      let stain=clamp((field(A/86,B/76,176)-.28)*1.8)
      f*=1-.23*stain*worn-.16*dark*worn
      gloss*=1-.55*worn
      noise+=worn*(grain*.96+31*(line-.5)+16*(rust-.5)+26*(fract-.54)-hatch*31)
      rim+=.12*max(0,-lam)*dark
     }else if(style==='tide'){
      f=.94+1.16*clamp(D/(7*K))
      paint=[252,91+52*clamp(D/(K*15)),21]
     }
    }
    if(fitting&&!tone){
     const R=sqrt(u*u+v*v)*5.6,theta=Math.atan2(v,u)
     if(hardware){
      // Radial machining, a dark lubricant bead, and the key seat.
      const groove=exp(-900*(R-.556)**2)
      f*=1-.43*groove-.23*edge
      gloss*=m===4?1.25:1.38
      noise+=detail*(3.9*sin(2.25*R*w0/5.6/K)+2.1*cos(theta*36))*clamp(1.35-R)
      if(m===3)paint=paint.map((c,j)=>.78*c+[43,35,19][j])
     }else if(shell){
      const flake=sin(48*R+cos(theta*4)*3.4),pore=field(A/5,B/5,714)
      noise+=detail*(flake*3+(pore-.48)*13)
      if(m===0)paint=paint.map((c,j)=>c*[1.1,1.09,1.045][j])
      gloss*=1.18;f*=1-.18*edge
     }else{
      // Fibrous and wet materials never receive the hard-surface chipped-paint overlay.
      const streak=field((u0+.19*v1)/K*.079,(v1+3.4*cos(u*18))/K*1.4,191)
      if(skin==='sinew'){
       const tint=m===2?[163,59,51]:m===0?[209,171,129]:m===3?[218,112,60]:[40,19,24]
       paint=paint.map((c,j)=>.26*c+.74*tint[j])
       noise=(streak-.5)*26*detail+noise*.34;gloss=m===0?.82:1.28
       if(m===2)accent=.073*rim
      }else{
       if(m===5)paint=paint.map((c,j)=>.57*c+[11,42,41][j])
       noise=noise*.42+(v0-.5)*18;gloss=1.46
       if(m===6){g*=.82;accent=.22}
      }
      f*=1-.24*edge;rim*=1.12
     }
    }
    if(tissue){
     const t=fieldU[k],u=fieldV[k],L=stretch[u<0?0:1],tuck=clamp(min(t,1-t)*4)
     const thick=sqrt(max(0,1-u*u)),warm=sin(t*pi)*thick
     noise=noise*.46+detail*(field(t*12,u*87+sin(t*10)*2.6,19)-.5)*14
     if(!tone&&m!==6){
      const strands=cos((u+.08*sin(t*5.1+u*3))*s.web.count*3.8)*.5+.5
      const flesh=skin==='sinew'?[154,57,47]:[18,88,88]
      const ivory=skin==='sinew'?[221,181,131]:[86,170,143]
      const bleach=clamp((1-tuck)*.53+.32*strands+.16*L+.11*fine)
      paint=paint.map((c,j)=>lerp(c,lerp(flesh[j],ivory[j],bleach),.68))
      const threads=field(t*15+u*4,(u+.037*sin(t*6.2+u*2))*117,24)
      const tendon=pow(.5+.5*cos((u+.073*sin(5.1*t+u*3))*s.web.count*3.82),5)
      const lift=tendon*pow(max(0,1-warm),.57)*.37
      paint=paint.map((c,j)=>lerp(c,ivory[j],lift))
      noise+=(threads-.5)*detail*21
      gloss=.88*L;rim*=.72;f+=.096*warm+.046*tendon
     }
     f*=1+clamp(L-1,-.4,.27)*.15
     if(ring){
      const edgeT=min(t,1-t)-ring.rim,t0=clamp((t-ring.rim)/(1-2*ring.rim))
      const arc=sin(t0*pi),phase=2*pi*ring.folds*(t0+.045*arc*thick+.016*u*arc)
      const lip=exp(-1*(edgeT*56)**2)
      const marrow=.5+.5*cos(phase)
      const vein=field(u*83,t*14,7)
      const plate=edgeT<0
      if(!tone){
       paint=plate?palette[m===2?2:0]:[36+marrow*26,67+marrow*29,65+marrow*26]
       gloss=plate?.75:.61;metallic=false;rim*=.86
       noise=noise*.66+(vein-.5)*detail*(plate?12:20)
      }
      f*=plate?1+.18*lip-.13*edge:1.14-.26*(1-marrow)*arc
     }
    }
    const bevel=K*1.25> D&&mass>7*K
    const cut=G*ink*.76
    const shadow=clamp(1.05-.18*edge-cut)*(bevel?.73:1)
    const fres=rim*(1-.87*G)*135
    const specular=gloss*spec*(metallic?101:68)*(1-.51*wear)
    const lift=pow(clamp(nh),90)*gloss*38
    const vf=clamp(1+tints[k]*.0033,.60,1.19)*f*roleLights[labels[k]]
    const emiss=accent*(style==='tide'?1:.58)
    rgb0=shadow*(paint[0]*vf*(1-.155*chroma*dark)+specular+lift+fres*(1-chroma*.34)+heat[0]*emiss+noise+4)
    rgb1=shadow*(paint[1]*vf+specular*.98+lift+fres+heat[1]*emiss+noise+7)
    rgb2=shadow*(paint[2]*vf*(1+.151*chroma*dark)+specular*.94+lift+fres*(1+chroma*.125)+heat[2]*emiss+noise+10)
    if(m===6&&!tone){rgb0+=g*19;rgb1+=g*15;rgb2+=g*18}
    if(kind==='lens'&&m!==4)g=max(g,.065)
   }
   let skinFade=1
   if(tissue&&buf[z+3]>234&&!sil&&!regions){
    const t=fieldU[k],q=fieldV[k]
    const end=min(t,1-t),fray=.5+.5*cos(s.web.count*4.4*q+t*6+sin(t*13+q*6))
    const edgeT=.018+.094*q*q+.073*(1-fray)*(.57+.43*abs(q))
    const blend=clamp((end-edgeT)*4.78)*clamp(1.74-abs(q)**6)
    skinFade=blend*blend*(3-2*blend)
    if(ring){
     const w=clamp((end-.013)/(ring.rim*.81)-.16*q*q+.045*(fray-.5))
     skinFade=w*w*(3-2*w)
    }
    if(m===6)skinFade=max(skinFade,.97)
    if(gray)skinFade=.12+.88*skinFade
   }
   if(alpha>127){
    if(film){
     if(tissue&&owner[n]){bed[n]=owner[n];film[n]=round(255*skinFade)}
     else {bed[n]=0;film[n]=255}
    }
    if(!tissue||film||skinFade>.978||!owner[n])owner[n]=i+1
   }
   const prev=buf[z+3]*(1-alpha/255),all=prev+alpha,q=(alpha/all)*skinFade
   buf[z]=lerp(buf[z],rgb0,q);buf[z+1]=lerp(buf[z+1],rgb1,q);buf[z+2]=lerp(buf[z+2],rgb2,q)
   light[n]=lerp(light[n],g,q);buf[z+3]=all
  }
 }
 layer.shapes.forEach(draw)
 if(!gray&&!sil&&!regions){
  const glowA=filter(light.slice(),W,H,6.8*K,3),glowB=filter(light.slice(),W,H,24*K,3)
  let taps=[]
  // Same physical light and occlusion radius across seams. Only surfaces in front can cast on this pixel.
  for(let t=0;t<9;t++){
   let r=t*2*pi/9
   for(let [d,amp] of [[3.6,.29],[10,.24],[24,.20],[42,.115]]){
    let k=K*d
    let dx=round(k*(Lx*.53+cos(r)*.66)),dy=round(k*(Ly*.53+sin(r)*.66))
    taps.push([dx,dy*W+dx,amp/9])
   }
  }
  for(let n=0;n<sz;n++){
   let z=n*4,id=owner[n]
   if(!id)continue
   let block=0,x=n%W
   for(let j=0;j<taps.length;j++){
    let t=taps[j]
    if(x+t[0]>=0&&x+t[0]<W){
     const b=n+t[1],o=owner[b]
     if(!o)continue
     if(!film||(!bed[n]&&!bed[b])){if(o>id)block+=t[2];continue}
     const a=bed[n]?film[n]/255:1,c=bed[b]?film[b]/255:1
     // Compare layers below the translucent attachment, plus the contact
     // shadow of the strands as they lift away from their host.
     const behind=bed[n]||id,under=bed[b]||o
     let r=(o>id?c:0)+(under>id?1-c:0)
     let h=(o>behind?c:0)+(under>behind?1-c:0)
     if(id===o)h=(under>behind?1-c:0)+max(c-a,0)*.88
     block+=t[2]*(a*r+(1-a)*h)
    }
   }
   let dark=1-clamp(block*.98,0,.72)*(1-light[n]*.67)
   let burn=glowA[n]*.73+glowB[n]*.69
   for(let j=0;j<3;j++){
    let old=buf[z+j]*dark
    buf[z+j]=old+(255-old)*clamp(burn*accents[j]/255)*(1-light[n]*.53)
   }
  }
 }
 return buf
}
export function renderPixels(input,signal=null){
 return new Promise<Uint8ClampedArray>((resolve,reject)=>{
  const js='onmessage=function(e){try{const pix=('+shadePlate.toString()+')(e.data);postMessage(pix,[pix.buffer])}catch(x){postMessage({error:x.message})}}'
  const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}))
  let task,alarm,ended=false
  const stop=()=>{if(!ended){dispose();reject(Error('预览已更新'))}}
  const dispose=()=>{ended=true;signal?.removeEventListener('abort',stop);clearTimeout(alarm);task?.terminate();URL.revokeObjectURL(url)}
  if(signal?.aborted)return stop()
  signal?.addEventListener('abort',stop,{once:true})
  try{
   task=new Worker(url)
   task.onmessage=({data})=>{dispose();data.error?reject(Error(data.error)):resolve(data)}
   task.onerror=e=>{dispose();reject(Error(e.message||'无法启动本机着色线程'))}
   task.postMessage(input)
   alarm=setTimeout(()=>{if(!ended){dispose();reject(Error('分区绘制超时。请拆小后再试'))}},100000)
  }catch(e){dispose();reject(e)}
 })
}
export function plateInput(o,l,mode='beauty',mult=1){
 return {width:Math.round(o.w*mult),height:Math.round(o.h*mult),layer:l,angle:o.angle,style:l.style||o.style,ink:o.ink,weight:o.weight,edges:o.edges,lines:o.lines,showLines:mode==='gray'?o.showLines:o.printLines,mode,mult,finish:o.ifx?.finish,weather:o.ifx?.weather}
}
export function canvasBytes(w,h,a){
 const sheet=document.createElement('canvas');sheet.width=w;sheet.height=h
 const g=sheet.getContext('2d')
 g.putImageData(new ImageData(a,w,h),0,0);return sheet
}
