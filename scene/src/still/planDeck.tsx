import React from 'react'
import {Rect} from 'react-konva'
import {finishes} from './deck'
const tiles=new Map()
function symbol(k,turn){
 const key=k+turn
 if(tiles.has(key))return tiles.get(key)
 const a=document.createElement('canvas');a.width=100;a.height=100
 const c=a.getContext('2d')
 if(turn){c.translate(100,0);c.rotate(Math.PI/2)}
 const box=(x,y,w,h,p)=>{c.fillStyle=p;c.fillRect(x,y,w,h)}
 box(0,0,100,100,finishes[k][1])
 if(k==='water'){
  box(12,35,28,2,'#7cbbc8');box(52,73,34,2,'#7cbbc8')
 }else if(k==='span'){
  box(0,0,100,100,'#b8844f')
  for(const x of [0,33,66])box(x,0,3,100,'#684930')
 }else if(k==='plate'){
  box(3,3,94,94,'#273c42');box(5,5,90,90,'#4a6368');box(10,10,80,80,'#7d9393')
  box(12,12,76,76,'#597176')
  for(const a of [7,93])for(const b of [7,93])box(a-2,b-2,4,4,'#b7c7bd')
 }else if(k==='guide'){
  box(0,30,100,40,'#203b40');box(0,41,100,18,'#59a89b');box(4,45,92,10,'#b0f7d6')
 }else if(k==='safety'){
  box(0,16,100,68,'#292e30')
  c.transform(1,0,-.42,1,21,0)
  for(let i=0;i<5;i++)box(9+i*18,23,10,54,'#ca904d')
 }else if(k==='grate'){
  box(4,4,92,92,'#182a31')
  for(let i=0;i<7;i++)box(10+i*12.5,7,6,86,'#526a73')
  for(let h of [4,90])box(4,h,92,6,'#829495')
 }else if(k==='wood'){
  for(const h of [5,36,67]){box(3,h,95,28,'#59453a');box(5,h,92,25,'#9c7350')}
 }
 if(k!=='stone'&&k!=='water'){
  c.strokeStyle='#243840';c.lineWidth=2;c.strokeRect(0,0,100,100)
 }
 tiles.set(key,a);return a
}
function UserFace({room,step,doc}){
 const url=doc.deckImages?.[room.deck.image], [img,setImg]=React.useState(null)
 React.useEffect(()=>{setImg(null);if(!/^data:image\/(webp|png|jpeg);base64,/.test(url||''))return
 const a=new Image();a.onload=()=>setImg(a);a.src=url;return ()=>{a.onload=null}},[url])
 if(!img)return null
 const w=room.deck.size*step||doc.width,h=room.deck.size*step||doc.height,rot=room.deck.dir
 return <Rect x={room.x} y={room.y} width={room.width} height={room.height} listening={false}
  fillPatternImage={img} fillPatternScaleX={(rot?h:w)/img.width} fillPatternScaleY={(rot?w:h)/img.height}
  fillPatternRotation={rot?90:0} fillPatternX={-room.x} fillPatternY={-room.y}/>
}
export function DeckFace({room,step,doc}){
 if(room.deck.type==='custom')return <UserFace {...{room,step,doc}}/>
 const d=room.deck
 if(['stone','meadow','soil','sand','rock'].includes(d.type)||d.stone||step<1)return null
 return <Rect x={room.x} y={room.y} width={room.width} height={room.height}
  fillPatternImage={symbol(d.type,d.dir?1:0)} fillPatternScaleX={step/100} fillPatternScaleY={step/100}
  listening={false} perfectDrawEnabled={false}/>
}
