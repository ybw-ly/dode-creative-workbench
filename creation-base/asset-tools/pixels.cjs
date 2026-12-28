'use strict'
const sharp=require('sharp'), {spray}=require('./particles.cjs')
sharp.cache(false);sharp.concurrency(2)
function check(ok,msg){if(!ok)throw Error(msg)}
const pixels=16000000
const config={limitInputPixels:pixels,failOn:'error',sequentialRead:true}
async function inspect(bytes){
 check(Buffer.isBuffer(bytes)&&(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes[0]===255&&bytes[1]===216&&bytes[2]===255||bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'),'仅接受 PNG、JPEG 或 WebP 静图')
 const m=await sharp(bytes,config).metadata()
 check(['jpeg','webp','png'].includes(m.format)&&m.width*m.height<=pixels&&Math.max(m.width,m.height)<=12000&&(m.pages||1)===1,'图片须为单帧，最多 1600 万像素，最长边 12000')
 const flip=m.orientation>=5
 return {kind:'image',ext:m.format==='jpeg'?'jpg':m.format,width:flip?m.height:m.width,height:flip?m.width:m.height,alpha:!!m.hasAlpha}
}
const clamp=x=>Math.min(255,Math.max(0,Math.round(x)))
async function run(bytes,op,o){
 const m=await inspect(bytes)
 let img=sharp(bytes,config).autoOrient().toColourspace('srgb')
 if(op==='resize'){
   check(o.width*o.height<=pixels,'成品超过 1600 万像素')
   img=img.resize({width:o.width,height:o.height,fit:o.fit,background:{r:0,g:0,b:0,alpha:0},position:'centre'})
 }else if(op==='crop'){
   let w=o.width||m.width-o.left,h=o.height||m.height-o.top
   check(w>0&&h>0&&o.left+w<=m.width&&o.top+h<=m.height,'裁切框超出原图，宽高填 0 可取到边缘')
   img=img.extract({left:o.left,top:o.top,width:w,height:h})
 }else if(op==='rotate'){
   const buf=await img.png().toBuffer()
   img=sharp(buf,config).rotate(Number(o.angle)).flop(o.flip==='x').flip(o.flip==='y')
 }else if(op==='grade'){
   img=img.modulate({hue:o.hue,saturation:o.sat,brightness:o.brightness}).linear(o.contrast,128*(1-o.contrast))
 }else if(op==='key'||op==='normal'||op==='particle'){
   const {data:b,info:i}=await img.ensureAlpha().raw().toBuffer({resolveWithObject:true})
   const raw={width:i.width,height:i.height,channels:4}
   check(i.channels===4,'仅支持可转为 RGBA 的图像')
   if(op==='key'){
     const [r,g,blue]=o.color.match(/[a-f0-9]{2}/gi).map(x=>parseInt(x,16))
     let changed=0,visible=0
     for(let j=0;j<b.length;j+=4){
       const d=Math.hypot(b[j]-r,b[j+1]-g,b[j+2]-blue)
       const a=d<=o.tol?0:o.soft?Math.min(1,(d-o.tol)/o.soft):1
       const alpha=clamp(b[j+3]*a)
       if(alpha!==b[j+3])changed++
       b[j+3]=alpha;if(alpha)visible++
     }
     check(changed,'没有匹配的底色，请改取色或增加容差')
     check(visible,'整张图都会变透明，请降低容差')
     img=sharp(b,{raw}); if(o.trim)img=img.trim({background:'#00000000',threshold:1})
   }else if(op==='normal'){
     const {width:w,height:h}=i,gray=new Uint8Array(w*h)
     for(let j=0;j<gray.length;j++)gray[j]=clamp(.2126*b[4*j]+.7152*b[4*j+1]+.0722*b[4*j+2])
     const val=(x,y)=>gray[o.tile?((y+h)%h)*w+(x+w)%w:Math.min(h-1,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x))]
     for(let y=0;y<h;y++)for(let x=0;x<w;x++){
       const j=(y*w+x)*4,dx=(val(x-1,y)-val(x+1,y))*o.strength/255,dy=(val(x,y+1)-val(x,y-1))*o.strength/255*(o.invert?-1:1),l=127.5/Math.hypot(dx,dy,1)
       b[j]=clamp(127.5+dx*l);b[j+1]=clamp(127.5+dy*l);b[j+2]=clamp(127.5+l);b[j+3]=255
     }
     img=sharp(b,{raw}).removeAlpha()
   }else{
     check(m.alpha,'粒子需要有透明通道的贴图')
     let count=0
     for(let j=0;j<b.length;j+=4){
       if(b[j+3])count++
       b[j]=b[j+1]=b[j+2]=255
     }
     check(count>0&&count<i.width*i.height,'请提供带透明背景的图形')
     return spray(await sharp(b,{raw}).resize({width:512,height:512,fit:'inside',withoutEnlargement:true}).png().toBuffer(),o)
   }
 }else if(op==='convert'){
   if(o.format==='jpg')return img.flatten({background:o.bg}).jpeg({quality:o.quality,mozjpeg:true}).toBuffer()
   if(o.format==='webp')return img.webp({quality:o.quality}).toBuffer()
 }else if(op==='tile'){
   const w=Math.floor(m.width/o.cols),h=Math.floor(m.height/o.rows)
   check(w&&h&&o.index>=1&&o.index<=o.cols*o.rows,'格号或网格超出原图')
   img=img.extract({left:(o.index-1)%o.cols*w,top:Math.floor((o.index-1)/o.cols)*h,width:w,height:h})
 }else if(op!=='preview')throw Error('不支持该图片操作')
 return img.png().toBuffer()
}
module.exports={inspect,run}
