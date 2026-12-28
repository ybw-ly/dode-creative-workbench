import React,{useState,useRef,useMemo,useEffect} from 'react'
import {LibraryBig,RefreshCw,FolderPlus,Search,Star,PackagePlus,Box,Info,Plus,X,ChevronRight,Shapes,Layers,SearchX,History,Filter,MousePointer2,ArrowRightLeft,Unplug,ArrowDownToLine,ChevronLeft,FilterX} from 'lucide-react'
import {MapShelf,Switch} from './MapShelf'
import {useEditor} from './base/store'
import {useSession,ui,set,lib,es,doc,stage,bank,openInput,useShelf,refreshLibrary,star,beginDrag,entry,add,replaceWith,dialog,close,guarded,selection,split,origin} from './control'
import {familyName,shelf,quick,mothers,objectFor,dataType} from './library'
import {splitOptions} from './geometry'
import {Btn,Cut,Pic,Row,Pill,fmt,sizeText,Modal,ErrorLine} from './common'
import {meshKey,locked} from './document'

const tabs={all:'全部',product:'成品架',main:'主馆',group:'组',piece:'散件',kit:'构件'}
const listTitle={all:'全部来源',product:'由实物创作入库的完整模型',main:'主馆藏品',group:'装配组',piece:'独立散件',kit:'几何构件',star:'我的收藏',own:'导入件',recent:'最近使用'}
export function Shelf(){
 const s=useSession(),{query,tab,cat,favs,recent,shelfSize}=s
 const body=useRef(null),search=useRef(null)
 const arr=useMemo(()=>[...lib.values()],[s.version])
 const matches=useMemo(()=>shelf(tab==='recent'?recent.map(k=>lib.get(k)).filter(Boolean):arr,query,tab==='recent'?'all':tab,cat,favs),[query,tab,cat,arr,favs,recent])
 const pointed=tab==='product'&&s.takeKey&&lib.get(s.takeKey)
 const rows=pointed&&pointed.product?[pointed,...matches.filter(i=>i.key!==s.takeKey)]:matches
 const cats=useMemo(()=>{
  let names={['']:tab==='group'||tab==='piece'?'全部母件':'全部分类'}
  if(tab==='product')return {'':'实物成品'}
  if(!['kit','main','own'].includes(tab))for(const [k,v]of Object.entries(mothers))if(lib.get(v))names[k]=lib.get(v).name
  if(!['group','piece'].includes(tab))for(const x of [...new Set(arr.filter(t=>tab==='all'||tab==='recent'||tab==='star'||t.family===tab).map(t=>t.cat))].sort())names[x]=x.replace(/^\d+-/,'')
  return names
 },[tab,arr])
 const shown=rows.slice(0,shelfSize)
 useEffect(()=>{if(body.current)body.current.scrollTop=0},[query,tab,cat])
 const def=tab==='all'&&!query&&!cat
 if(s.plan&&s.planShelf==='sheet')return <MapShelf/>
 return <aside className="left">
  {s.plan&&<Switch/>}
  <div className="shelfHead">
   <Row cls="space"><h2><LibraryBig size={17}/>数字博物馆</h2><Row cls="tight">
    <Btn icon={RefreshCw} title="从本机刷新馆藏索引" onClick={()=>guarded('正在读取数字博物馆',()=>refreshLibrary())}/>
    <Btn icon={FolderPlus} title="导入本机 GLB、VRM 或 OBJ" onClick={()=>openInput('modelFiles')}/>
   </Row></Row>
   <div className="finder">
    <Search size={16}/><input ref={search} id="search" autoComplete="off" placeholder="搜名称、编号或部位" value={query} onChange={e=>useShelf({query:e.target.value})}
     onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&rows.length)add(rows[0]);if(e.key==='Escape')useShelf({query:''})}} aria-label="搜索数字博物馆"/>
    {query?<Btn icon={X} size={14} title="清空搜索" onClick={()=>{useShelf({query:''});search.current?.focus()}}/>:<kbd>Ctrl F</kbd>}
   </div>
   <div className="tabs">{Object.entries(tabs).map(([k,label])=>
    <button key={k} className={tab===k?'selected':''} title={listTitle[k]} onClick={()=>{useShelf({tab:k,cat:'',...(k==='product'?{query:''}:{})});if(k==='product')refreshLibrary(false).catch(e=>console.warn(e.message))}}>{label}</button>)}
   </div>
   <Row cls="space filter"><Row cls="filterSelect"><Filter size={13}/>
     <select title="按分类或母件筛选" value={cat} aria-label="素材分类" onChange={e=>useShelf({cat:e.target.value})}>
      {Object.entries(cats).map(([key,name])=><option key={key} value={key}>{name}</option>)}
     </select>
    </Row>
    <Row cls="tight">
     <Btn icon={History} size={15} title="最近使用" active={tab==='recent'} onClick={()=>useShelf({tab:tab==='recent'?'all':'recent',cat:'',query:''})}/>
     <Btn icon={PackagePlus} size={15} title="我的导入" active={tab==='own'} onClick={()=>useShelf({tab:tab==='own'?'all':'own',cat:'',query:''})}/>
     <Btn icon={Star} size={15} title="我的收藏" active={tab==='star'} onClick={()=>useShelf({tab:tab==='star'?'all':'star',cat:'',query:''})}/>
    </Row>
   </Row>
  </div>
  {s.catalog.issues.length>0&&<ErrorLine>{s.catalog.issues.join(' ')}</ErrorLine>}
  <Row cls="space total"><span>{def?'常用与全部':listTitle[tab]}</span><strong>{fmt(rows.length)} 件</strong></Row>
  <div className="shelf scroll" ref={body} onScroll={e=>{
   const a=e.currentTarget
   if(rows.length>shelfSize&&a.scrollTop+a.clientHeight>a.scrollHeight-230)set({shelfSize:shelfSize+36})
  }}>
   <div className="tiles">{shown.map((item,i)=>
    <div className={'tile'+(pointed===item?' sdTake':'')} key={item.key} data-asset={item.key}>
     <button className="pick" draggable="true" aria-label={'加入 '+item.name}
       onDragStart={e=>{e.dataTransfer.setData(dataType,item.key);e.dataTransfer.effectAllowed='copy';beginDrag(item.key)}}
       onDragEnd={()=>{beginDrag('');stage?.clearDrop();document.querySelector('.dropactive')?.classList.remove('dropactive')}}
       onClick={()=>add(item)} title={item.name+' · '+familyName[item.family]+'  |  拖入视口定位，单击放入场景'}>
       <div className="pic">
        <Pic item={item}/>
        {item.family!=='main'&&<em>{pointed===item?'刚送入':item.product?'成品':item.family==='piece'?'#'+item.no:item.family==='group'?item.items+' 件':familyName[item.family]}</em>}
        <span className="plus"><Plus size={14}/></span>
       </div>
       <div className="tileName"><span>{item.name}</span></div>
     </button>
     <button className={'fav '+(favs.includes(item.key)?'yes':'')} aria-label={'收藏 '+item.name} title="收藏 / 取消收藏" onClick={()=>star(item.key)}><Star size={13} fill={favs.includes(item.key)?'currentColor':'none'}/></button>
     <button className="info" title={'查看来源、编号和装配操作 · '+item.name} aria-label={'详情 '+item.name} onClick={()=>dialog('details',{item})}><Info size={13}/></button>
    </div>)}</div>
   {shelfSize<rows.length&&<Btn label="显示更多" cls="full" onClick={()=>set({shelfSize:shelfSize+50})}/>}
   {!rows.length&&<div className="zero"><SearchX size={26}/><b>{tab==='star'?'收藏夹为空':tab==='own'?'尚无匹配的导入件':'没有匹配的素材'}</b>
     {tab==='own'?<Btn icon={FolderPlus} label="导入模型" onClick={()=>openInput('modelFiles')}/>:<Btn label="查看全部" onClick={()=>useShelf({query:'',tab:'all',cat:''})}/>}</div>}
  </div>
  <div className="shelfFoot"><MousePointer2 size={13}/><span>拖入视口定位 · 单击添加</span></div>
 </aside>
}
export function Details(){
 const s=useSession(),selected=useEditor(x=>x.selectedId),d=doc(),x=s.item
 if(!x)return null
 const current=d.tiles.find(t=>t.id===selected),can=current?.layer==='props'&&!locked(d,current)
 const parent=selection().at(-1),child=parent&&splitOptions(parent,lib).find(v=>v.key===x.key)
 const mother=x.object&&lib.get(mothers[x.object])
 return <Modal title="素材详情" icon={Box} cls="detailModal" footer={<>
   <Btn icon={Star} active={s.favs.includes(x.key)} label={s.favs.includes(x.key)?'已收藏':'收藏'} onClick={()=>star(x.key)}/>
   <div className="grow"/>
   {child&&<Btn cls="pale" icon={Unplug} onClick={()=>split(child)} label="从母件原位拆出"/>}
   {can&&!child&&<Btn cls="pale" icon={ArrowRightLeft} onClick={()=>replaceWith(x)} label={current.m3?'替换所选':'绑定到平面图标'}/>}
   <Btn icon={Plus} cls="prime" label="加入场景" onClick={()=>add(x)}/>
  </>}>
   <div className="detail">
    <div className="bigpic"><Pic key={x.key} item={x} original/></div>
    <div><Pill>{familyName[x.family]} · {x.kind}</Pill><h3>{x.name}</h3>
     {x.en!==x.name&&<div className="secondary">{x.en}</div>}
     <p>{x.desc||x.series||x.cat}</p>
     <div className="tags">{[...new Set([x.cat.replace(/^\d+-/,''),...(x.tags||[])])].slice(0,7).filter(Boolean).map(t=><span key={t}>{t}</span>)}</div>
     {mother&&mother.key!==x.key&&<Btn icon={Layers} title="查看母件" label={'母件 · '+mother.name} onClick={()=>set({item:mother})}/>}
     {x.group&&lib.get('g:'+x.group)&&x.family==='piece'&&<Btn icon={Shapes} label={'所属组 · '+lib.get('g:'+x.group).name} onClick={()=>set({item:lib.get('g:'+x.group)})}/>}
    </div>
   </div>
   <dl className="facts">
    <dt>馆藏编号</dt><dd>{x.id}</dd>
    {x.count>0&&<><dt>三角面</dt><dd>{fmt(x.count)}</dd></>}
    {x.path&&<><dt>原件</dt><dd>{x.path}</dd></>}
    <dt>授权记录</dt><dd>{x.license||'未标注'}{x.author?' · '+x.author:''}</dd>
   </dl>
   {can&&<p className="secondary">当前选中「{current.name}」</p>}
  </Modal>
}
export function SplitDialog(){
 const parent=selection().at(-1),options=useMemo(()=>parent?splitOptions(parent,lib):[],[parent])
 const [q,edit]=useState(''),[tab,filter]=useState(options.some(x=>x.family==='group')?'group':'piece')
 if(!parent)return null
 const matches=shelf(options,q,tab,'',[])
 return <Modal title={'原位拆件 · '+parent.name} icon={Unplug} cls="partsModal" subtitle="拆出的部位会从母件中移除，变为原位置上的独立物件。">
   <Row cls="space splitFilter">
    <Row cls="seg">{[['group','按组拆'],['piece','拆单片']].map(([k,t])=>{
     const n=options.filter(x=>x.family===k).length
     return n>0&&<Btn key={k} label={t+' '+n} active={tab===k} onClick={()=>filter(k)}/>
    })}</Row>
    <div className="finder"><Search size={15}/><input autoFocus value={q} aria-label="搜索拆件" placeholder="搜编号或部位名" onChange={e=>edit(e.target.value)}/></div>
   </Row>
   <div className="partlist scroll">{matches.map(x=>
    <button className="result" key={x.key} data-split={x.key} onClick={()=>split(x)}>
     <div><Pic item={x}/></div><span><b>{x.name}</b><small>{x.no?'#'+x.no+' · '+lib.get('g:'+x.group)?.name:x.items+' 件 · '+x.id}</small></span><ChevronRight size={15}/>
    </button>
   )}
   {!matches.length&&<div className="zero">当前范围没有可拆件</div>}</div>
 </Modal>
}
