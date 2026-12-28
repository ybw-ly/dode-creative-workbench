import React,{useRef,useEffect,useMemo,useState} from 'react'
import {Layers,Boxes,Image as ImageIcon,Map,Grid3x3,Search,ArrowLeft,MousePointer2,Hand,X} from 'lucide-react'
import {useEditor} from './base/store'
import {useSession,set,ui,es,doc,note,update,warn} from './control'
import {loadMaps,useInk} from './flat'
import {imageToAsset,tileToAsset} from './base/lib/assets'
import {Btn,Row,Select,fmt} from './common'
export function Switch({paper=false}){
 return <Row cls="seg mapStock">
  <Btn icon={Boxes} active={!paper} label="三维件" title="三维馆藏投放" onClick={()=>{set({planShelf:'model'});es().setTool('select')}}/>
  <Btn icon={Layers} active={paper} label="二维件" title="原版二维素材架" onClick={()=>set({planShelf:'sheet'})}/>
 </Row>
}
export function MapShelf(){
 const manifest=useInk(x=>x.maps),[kind,tab]=useState('images'),[cat,category]=useState(''),[word,query]=useState(''),[count,more]=useState(48),[atlas,show]=useState(null),scroll=useRef(null)
 const layer=useEditor(x=>x.activeLayer),mode=useEditor(x=>x.brushMode),unit=useEditor(x=>x.activeAsset),tool=useEditor(x=>x.tool)
 useEffect(()=>{if(!manifest)loadMaps().catch(warn)},[])
 useEffect(()=>{if(scroll.current)scroll.current.scrollTop=0;more(48)},[kind,cat,word,atlas])
 const [all,choices]=useMemo(()=>{
  if(!manifest)return [[],{}]
  if(atlas){
   const slots=Array.from({length:atlas.count},(_,n)=>tileToAsset(atlas,n%atlas.columns,Math.floor(n/atlas.columns)))
   return [slots,{}]
  }
  let list=manifest[kind],cats=Object.fromEntries([...new Set(list.map(it=>it.category))].map(a=>[a,a]))
  const a=word.trim().toLowerCase().split(/\s+/)
  return [list.filter(it=>(!cat||cat===it.category)&&a.every(s=>[it.name,it.group,it.category,it.id,...(it.tags||[])].join(' ').toLowerCase().includes(s))),{'':'全部分类',...cats}]
 },[manifest,kind,word,cat,atlas])
 function select(a,e=null){
  if(!atlas&&kind==='tilesets'){show(a);return}
  if(kind==='maps'){
   update(d=>({...d,background:a.url,backgroundOpacity:1}))
   es().setTool('select');note('已设为地图底图，可撤销');return
  }
  const a0=atlas?a:imageToAsset(a),target=atlas?'terrain':a0.layer||'props'
  const item={...a0,layer:target}
  if(doc().layers[target]?.locked||!doc().layers[target]?.visible){note('请先显示并解锁目标图层','error');e?.preventDefault();return}
  if(e){
   e.dataTransfer.setData('application/x-battlemap-asset',JSON.stringify(item));e.dataTransfer.effectAllowed='copy'
  }
  es().setActiveLayer(target);es().setActiveAsset(item);es().setTool('paint')
 }
 return <aside className="left mapsShelf">
  <Switch paper/>
  <div className="shelfHead">
   <Row cls="space"><h2><Map size={17}/>二维素材</h2><span className="muted">{fmt(all.length)} 件</span></Row>
   <div className="tabs">{Object.entries({images:'图件',tilesets:'地砖图集',maps:'成套底图'}).map(([k,title])=><button className={k===kind?'selected':''} key={k} onClick={()=>{tab(k);category('');query('');show(null)}}>{title}</button>)}</div>
   {!atlas?<>
    <div className="finder"><Search size={15}/><input id="search" type="text" aria-label="查二维件" placeholder="名称、类别、图集…" value={word} onChange={e=>query(e.target.value)}/>{word&&<Btn title="清除" icon={X} onClick={()=>query('')}/>}</div>
    <Select title="二维件分类" value={cat} choices={choices} on={category}/>
   </>:<Btn title="返回地砖图集" icon={ArrowLeft} label={atlas.name} onClick={()=>show(null)}/>}
   {kind!=='maps'&&<div className="seg mapBrush">
     {Object.entries({single:'单格',rect:'矩形',bucket:'填充'}).map(([k,title])=><Btn key={k} label={title} active={mode===k} onClick={()=>es().setBrushMode(k)}/>)}
     <Btn label="选择" active={tool==='select'} icon={MousePointer2} onClick={()=>es().setTool('select')}/>
   </div>}
  </div>
  <div className="mapCaption">{kind==='maps'?'点击换底图 · 可撤销':kind==='tilesets'&&!atlas?'点击图集，选择地砖':tool==='paint'&&unit?'绘制至'+(layer==='terrain'?'地形':'物件')+'层 · '+unit.name:'拖入地图 · 点击后可连续绘制'}</div>
  <div className="shelf scroll" ref={scroll} onScroll={e=>{let o=e.currentTarget;if(count<all.length&&o.scrollTop+o.clientHeight>o.scrollHeight-180)more(count+42)}}>
   <div className={'twoTiles '+(atlas?'tileSheet':'')}>
   {all.slice(0,count).map(v=><button key={v.id} title={v.name} className={v.id===unit?.id&&tool==='paint'?'picked':''} draggable={kind==='images'||!!atlas}
     onClick={()=>select(v)} onDragStart={e=>select(v,e)}>
     {atlas?<i style={{backgroundImage:'url("'+v.url+'")',backgroundSize:atlas.columns*100+'% '+atlas.rows*100+'%',backgroundPosition:(v.crop.x/Math.max(1,v.sheetWidth-v.width)*100)+'% '+(v.crop.y/Math.max(1,v.sheetHeight-v.height)*100)+'%',aspectRatio:v.width/v.height}}/>:
      <><img loading="lazy" draggable={false} src={v.url} alt={v.name}/><span>{v.name}</span></>}
   </button>)}
   </div>
  </div>
 </aside>
}
