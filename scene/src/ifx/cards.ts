import {renderPixels,plateInput,canvasBytes} from './relief'
import {makeSheet,readPhoto,intoURI} from '../studies'
import {records,sourceColors,origins} from './catalog'
const bg='#102128',iv='#dfdbce'
function line(g,q,close=false){
 g.beginPath();g.moveTo(q[0],q[1]);for(let j=2;j<q.length;j+=2)g.lineTo(q[j],q[j+1]);if(close)g.closePath()
}
function view(g,im,x,y,w,h){
 let k=Math.min(w/im.width,h/im.height),l=x+.5*(w-im.width*k),t=y+.5*(h-im.height*k)
 g.drawImage(im,l,t,im.width*k,im.height*k);return [l,t,im.width*k,im.height*k]
}
function point(g,pt,r,color){
 g.beginPath();g.arc(pt[0],pt[1],r,0,Math.PI*2);g.fillStyle=color;g.fill();g.lineWidth=1.4;g.strokeStyle=bg;g.stroke()
}
function strand(g,q,px,w){
 g.strokeStyle=px;g.lineWidth=w;g.lineJoin='round';g.lineCap='round';line(g,q);g.stroke()
}
function composite(w=720,h=430){
 let g=makeSheet(w,h);g.fillStyle=bg;g.fillRect(0,0,w,h)
 return g
}
function tag(g,t,x,y,w,col=iv){
 g.font='bold 21px "Microsoft YaHei UI"';g.fillStyle=col;g.fillText(t,x,y,w)
}
export async function bookShots(o,photos){
 const r=records(o);if(!r.length)return
 const picked=r.slice(0,6),n=picked.length
 const book=composite(),cuts=composite(),pins=composite(),m= Math.min(3,n),rows=Math.ceil(n/m)
 for(let i=0;i<n;i++){
  let a=picked[i],c=sourceColors[i],x=720/m*(i%m),y=Math.floor(i/m)*430/rows,w=720/m,h=430/rows
  const p=await readPhoto(a.pics.page),im=await readPhoto(a.pics.crop)
  let [l,t,bw,bh]=view(book,p,x+6,y+7,w*.57,h-36)
  let box=a.ref.box,[ww,hh]=a.ref.size
  book.strokeStyle=c;book.lineWidth=4;book.strokeRect(l+box[0]/ww*bw,t+box[1]/hh*bh,(box[2]-box[0])/ww*bw,(box[3]-box[1])/hh*bh)
  view(book,im,x+w*.59,y+6,w*.38,h-33)
  tag(book,a.ref.key+'  /  '+String(a.ref.n).padStart(2,'0'),x+16,y+h-7,w-16,c)
  let [iw,ih]=a.ref.cropWH,f=Math.min((w-45)/iw,(h-39)/ih)
  for(let [j,b]of a.pieces.slice(1).entries()){
   let [ax,ay,aw,ah]=b.box,mid=[ax+aw*.5,ay+ah*.5]
   let fx=x+.5*w-(iw*.5-ax)*f+(mid[0]/iw-.5)*36,fy=y+.5*h-(ih*.5-ay)*f+(mid[1]/ih-.5)*36
   let world=q=>q.map((v,i)=>i%2?fy+v*f*ah:fx+v*f*aw)
   cuts.fillStyle=j?sourceColors[(i+j-1)%sourceColors.length]:iv
   for(let q of b.pts){line(cuts,world(q),true);cuts.fill();cuts.strokeStyle=bg;cuts.lineWidth=1;cuts.stroke()}
   for(let q of b.lines.slice(0,10))strand(cuts,world(q),'#263b42',1.4)
  }
  const candidates=a.pieces.slice(1).sort((a,b)=>b.pixels-a.pixels)
  const b=candidates.find(q=>q.part>0&&origins(o,a).some(z=>z.forge?.code===q.code))||candidates.find(q=>q.part>0)||candidates[0]
  let aw=b.box[2],ah=b.box[3],sc=Math.min((w-44)/aw,(h-50)/ah)
  let world=q=>q.map((v,i)=>i%2?y+(h-26)*.5+sc*ah*(v-.5):x+w*.5+sc*aw*(v-.5))
  pins.fillStyle=iv
  for(let q of b.pts){line(pins,world(q),true);pins.fill()}
  for(let q of b.lines.slice(0,9))strand(pins,world(q),'#4c5859',1.6)
  strand(pins,world([...b.ports.plug,...b.ports.tip]),'#2e8885',3)
  point(pins,world(b.ports.plug),8,'#ffac48');point(pins,world(b.ports.tip),6,'#49bfea')
  tag(pins,b.code,x+19,y+h-12,w-20,c)
 }
 photos.folios=intoURI(book);photos.socket=intoURI(pins);photos.splitter=intoURI(cuts)
 const pick=r[0]
 let isol=composite()
 for(let [i,k]of ['crop','ink','sal','mix'].entries()){
  let y=Math.floor(i/2)*215,x=(i%2)*360,im=await readPhoto(pick.pics[k])
  view(isol,im,x+4,y+6,350,169)
  tag(isol,['选框','墨色','显著区','组合'][i]+(k===pick.mask?'   ✓':''),x+144,y+205,180,k===pick.mask?'#f7c475':iv)
 }
 photos.isolate=intoURI(isol)
 let g=composite(668,492),s=Math.min(660/o.w,480/o.h)
 g.translate(334,246);g.scale(s,s);g.translate(-o.w*.5,-o.h*.5)
 for(let l of o.layers)if(!l.hidden)for(let c of l.shapes){
  g.save();g.translate(c.cx,c.cy);g.rotate(c.rot*Math.PI/180)
  let j=r.findIndex(a=>a.ref.key===c.source?.asset),to=q=>q.map((v,i)=>(v-.5)*(i%2?c.h:c.w))
  g.fillStyle=c.cut?bg:sourceColors[j%sourceColors.length]||'#758087'
  g.lineWidth=1.12/s;g.strokeStyle=bg
  for(let q of c.pts){line(g,to(q),true);g.fill();g.stroke()}
  g.restore()
 }
 photos.origins=intoURI(g)
 const split=composite(),lit=await readPhoto(photos.assembly),before=await readPhoto(photos.concept)
 view(split,before,0,0,720,430);split.save()
 split.beginPath();split.rect(360,0,360,430);split.clip();split.fillStyle=bg;split.fillRect(0,0,720,430)
 view(split,lit,0,0,720,430);split.restore()
 strand(split,[360,8,360,422],'#ffce7a',2)
 photos.finish=intoURI(split)
 if(o.layers.some(l=>l.shapes.some(s=>s.forge))){
  try{
   const renders=await directions(o)
   photos.marks=photos.faces;photos.faceBase=photos.light
   photos.faces=renders.faces;photos.light=renders.light
  }catch{ /* retain the editor's explicitly labelled plates on unsupported browsers */ }
 }
}


export function assemblySheet(o){
 const repeated=new Set(),groups=new Map(),g=composite()
 const byArea=o.layers.flatMap(l=>l.shapes).filter(s=>s.pts?.length&&!s.cut).sort((a,b)=>b.w*b.h-a.w*a.h)
 const parts=byArea.filter(s=>{
  let code=s.forge?.code||s.forge?.kind||s.name
  if(repeated.has(code))return false
  repeated.add(code);return true
 }).slice(0,12)
 for(let l of o.layers)for(let s of l.shapes){
  const key=s.forge?.group||l.name
  groups.set(key,(groups.get(key)||0)+1)
 }
 let cols=Math.min(4,Math.ceil(Math.sqrt(parts.length*1.3))),rows=Math.max(1,Math.ceil(parts.length/cols))
 parts.forEach((s,i)=>{
  const w=720/cols,h=430/rows,x=(i%cols)*w,y=Math.floor(i/cols)*h,k=Math.min((w-20)/s.w,(h-43)/s.h)
  const map=q=>q.map((v,j)=>j%2?y+(h-24)*.5+k*(v-.5)*s.h:x+w*.5+k*(v-.5)*s.w)
  g.fillStyle=s.source?'#c7d8ce':'#91a4aa'
  for(let t of s.pts){line(g,map(t),true);g.fill()}
  for(let t of (s.lines||[]).slice(0,9))strand(g,map(t),'#253d43',1.3)
  if(s.joint)point(g,map(s.joint.pin),5,'#faba62')
  tag(g,s.forge?.code||s.name,x+15,y+h-8,w-30,'#acbfbc')
 })
 return {photos:intoURI(g),groups:Array.from(groups)}
}

let cachedLook=null
async function directions(o){
 const m=Math.min(1,764/Math.max(o.w,o.h))
 const width=Math.round(o.w*m),height=Math.round(o.h*m)
 const layers=o.layers.filter(l=>!l.hidden&&l.shapes.length)
 const stamp=JSON.stringify([o.w,o.h,o.angle,o.lines,o.style,o.ink,o.weight,o.printLines,layers.map(l=>({...l,print:null,stale:null}))])
 if(cachedLook?.stamp===stamp)return cachedLook
 async function plate(mode){
  let c=makeSheet(width,height)
  for(let l of layers){
   let inp=plateInput(o,l,mode,m),image=await renderPixels(inp)
   c.globalAlpha=l.opacity??1
   c.drawImage(canvasBytes(width,height,image),0,0)
  }
  return intoURI(c,.94)
 }
 const faces=await plate('directions'),light=await plate('tone')
 cachedLook={stamp,faces,light};return cachedLook
}
