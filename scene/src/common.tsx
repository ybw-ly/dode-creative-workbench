import React,{useEffect,useState,useRef} from 'react'
import {X,Box,AlertCircle,Check,ChevronDown} from 'lucide-react'
import {ui,useSession,close,set,dialog,lib,entry,doc,stage,changeBench,configure,viewMode} from './control'
import {keyURL,quick,familyName,styles} from './library'
import {round,clamp} from './document'
export const fmt=n=>Number(n||0).toLocaleString('en-US')
export const sizeText=n=>n>1048576?round(n/1048576,1)+' MB':n>1024?round(n/1024,1)+' KB':n+' B'
export const basename=s=>String(s||'').split(/[/\\]/).at(-1)
export function Btn({icon:I,label,title,onClick,cls='',active=false,disabled=false,children,size=16,...props}){
 const hint=title||label
 return <button type="button" title={hint} aria-label={hint} onClick={onClick} className={['btn',!label&&!children?'icon':'',active?'on':'',cls].join(' ')} disabled={disabled} {...props}>{I&&<I size={size} strokeWidth={1.8}/>}{label&&<span>{label}</span>}{children}</button>
}
export const Cut=()=> <i className="cut"/>
export const Pill=({children,cls=''})=><span className={'pill '+cls}>{children}</span>
export const Row=({children,cls='',...rest})=><div className={'row '+cls} {...rest}>{children}</div>
export const mut=(s,len=12)=>s.length>len?s.slice(0,len-1)+'…':s
export const ErrorLine=({children})=><div className="errorline"><AlertCircle size={16}/><span>{children}</span></div>
export function Title({icon:I,children,action=null}){
 return <div className="minor"><span>{I&&<I size={15}/>}{children}</span>{action}</div>
}
export function Modal({title,subtitle,icon:I,cls='',children,footer=null}){
 return <div className="shade" onMouseDown={e=>{if(e.target===e.currentTarget&&!ui().busy)close()}}>
  <div className={'modal '+cls} role="dialog" aria-modal="true" aria-label={title} onKeyDown={e=>{
    if(e.key!=='Tab')return
    const nodes=Array.from(e.currentTarget.querySelectorAll('button:enabled,input:not([type=hidden]):enabled,select:enabled,a[href],textarea:enabled')).filter(x=>x.offsetParent)
    if(!nodes.length)return
    if(!nodes.includes(document.activeElement)||e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes[e.shiftKey?nodes.length-1:0].focus()}
    else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus()}
   }}>
   <header><Row>{I&&<I size={19}/>}<h2>{title}</h2></Row><Btn icon={X} title="关闭" onClick={close}/></header>
   {subtitle&&<div className="subhead">{subtitle}</div>}
   <section className="body">{children}</section>
   {footer&&<footer>{footer}</footer>}
  </div>
 </div>
}
export function Pic({item,original=false}){
 const [bad,setBad]=useState(false)
 const quickIndex=quick.indexOf(item?.key),c=useSession(s=>s.catalog.revision)
 if(!item||bad||!item.photo&&item.family==='own'&&item.kind!=='OBJ')return <span className="missing"><Box size={31} strokeWidth={1.2}/>{item?.kind}</span>
 const url=item.photo?item.photo:item.family==='kit'?'/kit/'+item.id+'.png':!original&&quickIndex>=0?'/kit/s_'+quickIndex+'.png':keyURL(item.key,'thumb',c)
 return <img src={url} alt="" loading="lazy" draggable="false" onError={()=>setBad(true)}/>
}
export function TextField({value,change,cls='',max=60,title='改名',...props}){
 const [s,edit]=useState(value)
 useEffect(()=>edit(value),[value])
 return <input className={cls} value={s} title={title} aria-label={title} maxLength={max} onChange={e=>edit(e.currentTarget.value)}
 onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()}}
 onBlur={()=>{const n=s.trim();if(n&&n!==value)change(n);edit(n||value)}} {...props}/>
}
export function Num({value,change,label='',title,min=-1000,max=1000,step=.1,unit='',cls='',disabled=false,precision=3}){
 const [s,edit]=useState(String(round(value,precision)))
 const changed=useRef(false)
 useEffect(()=>{changed.current=false;edit(String(round(value,precision)))},[value])
 const apply=()=>{
  const v=s.trim()!==''&&Number.isFinite(Number(s))?clamp(Number(s),min,max):value
  if(changed.current&&v!==value)change(v)
  edit(String(round(v,precision)));changed.current=false
 }
 return <label className={'num '+cls} title={title}>{label&&<span>{label}</span>}
  <input type="text" inputMode="decimal" aria-label={title||label} value={s} onChange={e=>{edit(e.target.value);changed.current=true}}
   onKeyDown={e=>{
    if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()
    else if(['ArrowUp','ArrowDown'].includes(e.key)){
     e.preventDefault();const a=round(clamp((+s||0)+(e.key==='ArrowUp'?1:-1)*step*(e.shiftKey?10:1),min,max),precision)
     edit(String(a));change(a)
    }
   }} onFocus={e=>e.target.select()} onBlur={apply} disabled={disabled}/>
  {unit&&<small>{unit}</small>}
 </label>
}
export function Select({title='',value,choices,on,cls='',disabled=false}){
 return <span title={title} className={'select '+cls}><select value={value} aria-label={title} onChange={e=>on(e.target.value)} disabled={disabled}>
 {Object.entries(choices).map(([k,v])=><option key={k} value={k}>{v}</option>)}
 </select><ChevronDown size={13}/></span>
}
export function Toggle({label,on,value,disabled=false,title}){
 return <button type="button" role="switch" aria-checked={!!value} title={title||label} disabled={disabled} className="toggle" onClick={()=>on(!value)}><span>{label}</span><i/></button>
}
export function Swatch({k}){
 return <div className="swatch">{[2,1,0,4,3,6].map(i=><div key={i} style={{background:styles[k].colors[i]}}/>)}</div>
}
export function StyleChoice({compact=false}){
 const d=doc(),k=d.bench.style
 return <div className={compact?'preset compact':'preset'}>{Object.entries(styles).filter(([id])=>id!=='clay').map(([id,p])=>
  <button type="button" key={id} className={'look '+(k===id?'chosen':'')} aria-pressed={k===id}
   onClick={()=>{if(k!==id)changeBench({style:id});viewMode('paint')}} title={p.name}>
   <Swatch k={id}/><span>{p.name}</span>{k===id&&<Check size={13}/>}
  </button>)}</div>
}
