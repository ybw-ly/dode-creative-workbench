import {shadePlate,plateInput,renderPixels,canvasBytes} from './relief'
window.paintTest=async(o,mode='beauty',scale=.65,thread=true)=>{
 const a=plateInput(o,o.layers[0],mode,scale)
 const pix=thread?await renderPixels(a):shadePlate(a)
 const cv=canvasBytes(a.width,a.height,pix)
 const frame=document.createElement('canvas');frame.width=a.width;frame.height=a.height;const g=frame.getContext('2d');g.fillStyle='#13232b';g.fillRect(0,0,frame.width,frame.height);g.drawImage(cv,0,0)
 return [frame.toDataURL('image/jpeg',.93).split(',')[1],cv.toDataURL().split(',')[1]]
}
