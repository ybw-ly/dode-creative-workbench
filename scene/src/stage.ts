import * as T from 'three'
import {ensureSections} from './solid'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import {exportUVTT} from './base/lib/uvtt'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {terrain,gridGeo} from './surfaces'
import {RAD,kit} from './kit'
import {applyPose,applyPaint,instance,makeMaterials,surface,v3,releaseObject,outfit} from './geometry'
import {clamp,round,readPose,setPose,meshKey,snapAt,locked,visible,snapshot} from './document'
import {colorTable,styles} from './library'
import {heightAt} from './quay'
import {studio,lights} from './lighting'

const up=v3(0,1,0)
function wire(group,color){
 const g=new T.EdgesGeometry(new T.BoxGeometry(1,1,1)),m=new T.LineBasicMaterial({color,transparent:true,opacity:.89,depthTest:false,depthWrite:false})
 const obj=new T.LineSegments(g,m);obj.renderOrder=990;obj.visible=false;group.add(obj);return obj
}
function bbox(objects){
 const box=new T.Box3()
 for(const o of objects)if(o.visible)box.expandByObject(o)
 return box
}
function mark(o,b){
 o.visible=!b.isEmpty();if(!o.visible)return
 o.position.copy(b.getCenter(v3()));o.scale.copy(b.getSize(v3())).addScalar(.044)
}
const png=canvas=>new Promise<Blob>((res,rej)=>canvas.toBlob(v=>v?res(v):rej(Error('图像生成失败')),'image/png'))
const cleanPose=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,round(Number(v),6)]))
const signature=t=>JSON.stringify([meshKey(t),t.m3.omit,t.m3.bands,t.m3.bandPos,t.m3.bandWidth,t.m3.accent])
export class Stage{
 host;gl;fx;illum;events;bank
 world=new T.Scene();objects=new T.Group();deco=new T.Group();base=new T.Group()
 perspective=new T.PerspectiveCamera(34,1,.023,3500);ortho=new T.OrthographicCamera(-1,1,1,-1,.008,3500)
 cam:any=this.perspective;span=16;orbit;gizmo;proxy=new T.Group();selector;dropTarget
 w=1;h=1;raf=0;dead=false;generation=0;fading=0;lastCamera=null
 ray=new T.Raycaster();pointer=new T.Vector2();plane=new T.Plane()
 doc:any;ui:any={ids:[],tool:'select',snap:'.25',mode:'clay',grid:true,cast:true}
 instances=new Map<string,any>();palette;style='clay';grid;horizon;lastTerrain='';lastGrid='';loaded=false
 errors=[];drag:any=null;tap:any;guard=false;busy=false;restore=false;frame=0;ro;contextLost=false
 constructor(el,bank,events){
  this.host=el;this.bank=bank;this.events=events
  const gl=this.gl=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:false,powerPreference:'high-performance',premultipliedAlpha:false})
  gl.outputColorSpace=T.SRGBColorSpace;gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false
  gl.domElement.setAttribute('aria-label','三维搭景视口');gl.domElement.tabIndex=0
  gl.domElement.dataset.testid='world'
  el.appendChild(gl.domElement)
  const canvas=gl.domElement
  this.fx=studio(gl);this.illum=lights(this.world)
  this.world.add(this.base,this.objects,this.deco);this.deco.add(this.proxy)
  this.selector=wire(this.deco,0xffb563);this.dropTarget=wire(this.deco,0x70f3ce)
  this.palette=makeMaterials('clay')
  this.orbit=new OrbitControls(this.cam,canvas)
  this.orbit.enableDamping=false;this.orbit.minDistance=.17;this.orbit.maxDistance=1500;this.orbit.minZoom=.03;this.orbit.maxZoom=320
  this.orbit.maxPolarAngle=Math.PI*.993;this.orbit.minPolarAngle=.00001
  this.orbit.zoomToCursor=true;this.orbit.rotateSpeed=.76;this.orbit.panSpeed=.9
  this.orbit.addEventListener('change',()=>{this.redraw();this.compass()})
  this.orbit.addEventListener('end',()=>{if(this.loaded&&!this.guard)this.events.camera(this.capture())})
  this.gizmo=new TransformControls(this.cam,canvas)
  this.gizmo.setSize(.84);this.deco.add(this.gizmo.getHelper())
  this.gizmo.addEventListener('dragging-changed',e=>{
   this.orbit.enabled=!e.value
   if(e.value)this.begin('gizmo')
   else this.finish()
  })
  this.gizmo.addEventListener('objectChange',()=>this.handles())
  this.gizmo.addEventListener('change',()=>this.redraw())
  canvas.addEventListener('pointerdown',ev=>this.down(ev),true)
  canvas.addEventListener('pointermove',ev=>this.move(ev),true)
  canvas.addEventListener('pointerup',ev=>this.up(ev),true)
  canvas.addEventListener('pointercancel',()=>this.abort(),true)
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('dblclick',e=>{if(this.hit(e)?.o)this.view('focus')})
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.contextLost=true;this.events.note('显卡上下文暂时中断，工程可正常保存。')})
  canvas.addEventListener('webglcontextrestored',()=>{this.contextLost=false;this.redraw(true)})
  this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(el)
  this.resize()
 }
 destroy(){
  this.dead=true
  cancelAnimationFrame(this.raf);this.ro.disconnect()
  this.orbit.dispose();this.gizmo.dispose();this.fx.dispose()
  this.world.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose?.()})
  this.gl.dispose();this.gl.domElement.remove()
 }
 resize(){
  if(this.dead||this.busy||this.host.clientWidth<8||this.host.clientHeight<8)return
  this.w=this.host.clientWidth;this.h=this.host.clientHeight
  const dpr=Math.min(devicePixelRatio||1,1.6,1850/Math.max(this.w,this.h))
  this.gl.setPixelRatio(dpr);this.gl.setSize(this.w,this.h,false)
  this.projection(this.w/this.h);this.redraw()
 }
 projection(aspect){
  this.perspective.aspect=aspect;this.perspective.updateProjectionMatrix()
  Object.assign(this.ortho,{left:-this.span*aspect/2,right:this.span*aspect/2,top:this.span/2,bottom:-this.span/2})
  this.ortho.updateProjectionMatrix()
 }
 spanNow(){return this.cam.isOrthographicCamera?this.span/this.cam.zoom:2*this.cam.position.distanceTo(this.orbit.target)*Math.tan(this.perspective.fov*RAD*.5)}
 capture(){
  return {pos:this.cam.position.toArray(),target:this.orbit.target.toArray(),type:this.cam===this.ortho?'ortho':'perspective',span:this.spanNow(),fov:this.perspective.fov}
 }
 apply(c,notify=true){
  if(!c)return
  this.guard=true
  const target=v3().fromArray(c.target),pos=v3().fromArray(c.pos)
  this.span=c.span||16;this.ortho.zoom=1;this.perspective.fov=c.fov||34
  this.cam=c.type==='ortho'?this.ortho:this.perspective
  this.orbit.object=this.cam;this.gizmo.camera=this.cam
  this.cam.position.copy(pos);this.cam.up.copy(up);this.orbit.target.copy(target)
  this.projection(this.w/this.h)
  this.cam.lookAt(target);this.cam.updateMatrixWorld(true)
  this.orbit.update()
  this.guard=false;this.redraw();this.compass()
  if(notify)this.events.camera(this.capture())
 }
 compass(){
  if(!this.events.axes)return
  const matrix=this.cam.matrixWorldInverse.clone()
  this.events.axes([v3(1,0,0),up.clone(),v3(0,0,1)].map(v=>v.transformDirection(matrix).toArray()))
 }
 view(type,aspect=this.w/this.h,notify=true,focusIds?:string[]){
  const d=this.doc,margin=1.17
  const W=d.width/d.grid.size,H=d.height/d.grid.size
  if(type==='home'&&this.lastCamera){this.apply(this.lastCamera,notify);return}
  const all=[this.base,...this.instances.values()]
  const selected=focusIds?focusIds.map(id=>this.instances.get(id)).filter(o=>o?.visible):this.chosen()
  const focus=type==='focus'&&!!selected.length
  const exp=type==='export'
  let box=exp?new T.Box3():bbox(focus?selected:all)
  if(box.isEmpty())box=new T.Box3(v3(-W/2,0,-H/2),v3(W/2,0,H/2))
  const current=this.capture()
  const dirs={north:[0,0,1],side:[1,0,0],top:[0,1,.00001],export:[0,1,.00001],home:[.56,.665,1],iso:[1,.932,1],frame:[.56,.665,1]}
  const vector=dirs[type]?v3(...dirs[type]):this.cam.position.clone().sub(this.orbit.target)
  const direction=vector.normalize()
  const center=box.getCenter(v3()),size=box.getSize(v3())
  const front=type==='side'||type==='north',top=type==='top'||exp
  const orth=top||front||type==='iso'||(focus&&current.type==='ortho')
  let span=Math.max(.115,size.length()*margin/Math.min(1,aspect))
  if(top)span=Math.max(size.z,size.x/aspect)*(exp?1:1.085)
  if(front)span=Math.max(size.y,(type==='side'?size.z:size.x)/aspect)*1.21
  if(!top&&!front){
   const frame=new T.PerspectiveCamera(current.fov,aspect,.01,5000)
   frame.position.copy(center).add(direction);frame.lookAt(center)
   const q=frame.quaternion.clone().invert()
   let v=.08
   for(let x of [-.5,.5])for(let y of [-.5,.5])for(let z of [-.5,.5]){
    const p=v3(x*size.x,y*size.y,z*size.z).applyQuaternion(q)
    v=Math.max(v,Math.max(Math.abs(p.x)/aspect,Math.abs(p.y))+(orth?0:p.z*Math.tan(current.fov*RAD/2)))
   }
   span=2*v*(focus?1.29:1.112)
  }
  const distance=orth?Math.max(9,span*1.78,size.y*1.3):span/(2*Math.tan(current.fov*RAD/2))
  this.apply({target:center.toArray(),pos:center.clone().addScaledVector(direction,distance).toArray(),type:orth?'ortho':'perspective',span,fov:current.fov},notify)
 }
 projectionSwap(){
  let q=this.capture()
  if(q.type==='ortho'){
   const t=v3(...q.target),delta=v3(...q.pos).sub(t).normalize()
   q.type='perspective';q.pos=t.addScaledVector(delta,q.span/(2*Math.tan(q.fov*RAD/2))).toArray()
  }else q.type='ortho'
  this.apply(q)
 }
 redraw(shadow=false){
  if(shadow)this.gl.shadowMap.needsUpdate=true
  if(this.raf||this.dead||this.busy||this.contextLost)return
  this.raf=requestAnimationFrame(()=>{
   this.raf=0
   if(!this.dead&&this.doc&&!this.busy&&this.host.clientWidth>0&&this.host.offsetParent!==null)this.draw()
  })
 }
 draw(alpha=false){
  const gl=this.gl
  this.cam.updateMatrixWorld()
  const size=gl.getDrawingBufferSize(new T.Vector2())
  const s=this.style==='clay'
  this.fx.render(this.world,this.cam,size.x,size.y,{bg:colorTable(this.style).bg,alpha,ao:s?1.39:1.16,scale:this.spanNow()*.051,crisp:s?1.05:1})
 }
 paint(key){
  if(key!==this.style){
   const old=this.palette;this.palette=makeMaterials(key);this.style=key
   Object.values(old).forEach(m=>m.dispose())
   applyPaint(this.base,this.palette)
   for(let t of this.doc.tiles)if(t.m3&&this.instances.has(t.id))applyPaint(this.instances.get(t.id),this.palette,t.m3.role)
  }
  this.illum.adjust(this.doc,key,this.ui.cast)
 }
 configure(ui){
  const old=this.ui
  this.ui={...old,...ui}
  if(!this.doc)return
  const key=this.ui.mode==='clay'?'clay':this.doc.bench.style
  const rep=key!==this.style||this.ui.cast!==old.cast
  if(rep)this.paint(key)
  if(this.grid)this.grid.visible=this.ui.grid
  this.mark();this.redraw(rep)
 }
 async sync(d,reset=false){
  this.doc=d;this.errors=[];this.loaded=false
  const gen=++this.generation
  const list=d.tiles.filter(t=>!!t.m3)
  ensureSections(list,this.bank.library)
  const token=JSON.stringify([d.width,d.height,d.grid,d.rooms,d.walls,d.tokens,d.layers,d.bench.stage,d.pier3d])
  if(token!==this.lastTerrain){
   this.lastTerrain=token
   releaseObject(this.base,true)
   this.base=surface(terrain(d),this.palette,d.deckImages,()=>this.redraw(true))
   this.world.add(this.base)
   if(this.grid){this.grid.geometry.dispose();this.grid.material.dispose();this.grid.removeFromParent()}
   this.grid=gridGeo(d)
   this.grid.visible=this.ui.grid
   if(d.bench.stage==='void'){this.grid.material.color.setHex(0x8396a6);this.grid.material.opacity=.45}
   this.deco.add(this.grid)
  }
  this.paint(this.ui.mode==='clay'?'clay':d.bench.style)
  if(reset){
   this.lastCamera=d.bench.camera
   this.apply(this.lastCamera,false)
   if(!this.lastCamera)this.view('frame',this.w/this.h,false)
  }
  const want=new Set(list.map(t=>t.id)),needed=new Set(list.map(meshKey))
  for(let [id,o]of this.instances)if(!want.has(id)){releaseObject(o);this.instances.delete(id)}
  if(list.some(t=>!this.bank.loaded.has(meshKey(t))))this.events.status({loading:true,ready:0,all:list.length,errors:[]})
  let count=0
  await Promise.all(list.map(async t=>{
   const key=meshKey(t)
   try{
    const model=await this.bank.get(key)
    if(this.dead||gen!==this.generation)return
    let o=this.instances.get(t.id)
    if(!o||o.userData.signature!==signature(t)){
     if(o)releaseObject(o)
     o=instance(model,t,d,this.palette)
     o.userData.signature=signature(t)
     this.instances.set(t.id,o);this.objects.add(o)
    }
    o.name=t.name;o.visible=visible(d,t);applyPose(o,readPose(d,t));applyPaint(o,this.palette,t.m3.role)
   }catch(e){
    if(gen!==this.generation)return
    const stale=this.instances.get(t.id)
    if(stale){releaseObject(stale);this.instances.delete(t.id)}
    this.errors.push({name:t.name,id:t.id,message:e.message})
   }finally{
    if(gen===this.generation&&++count%6===0&&!this.dead)this.events.status({ready:count})
   }
  }))
  if(gen!==this.generation||this.dead)return
  if(reset&&!this.lastCamera){this.view('frame',this.w/this.h,false);this.lastCamera=this.capture()}
  let triangles=0,amount=0
  for(const group of [this.base,this.objects])group.traverseVisible(o=>{if(o.isMesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3})
  for(const o of this.instances.values())if(o.visible)amount++
  this.bank.release(needed)
  this.loaded=true
  this.mark();this.redraw(true)
  this.events.status({loading:false,ready:count,all:list.length,amount,triangles,errors:this.errors})
 }
 chosen(){return this.ui.ids.map(id=>this.instances.get(id)).filter(o=>o?.visible)}
 editable(){return this.chosen().filter(o=>!locked(this.doc,this.doc.tiles.find(t=>t.id===o.userData.id)))}
 box(id){const o=this.instances.get(id);return o&&bbox([o])}
 mark(){
  if(this.drag)return
  const boxes=this.chosen(),options=this.ui
  const box=bbox(boxes)
  mark(this.selector,box)
  const edit=this.editable()
  if(edit.length===0||!['translate','scale','rotate'].includes(options.tool)){
   if(this.gizmo.object)this.gizmo.detach()
   return
  }
  if(edit.length===1){
   this.proxy.position.copy(edit[0].position)
   this.proxy.quaternion.copy(edit[0].quaternion)
  }else{
   this.proxy.position.copy(bbox(edit).getCenter(v3()));this.proxy.quaternion.identity()
  }
  this.proxy.scale.setScalar(1);this.proxy.updateMatrixWorld(true)
  const step=Number(options.snap)||0
  this.gizmo.setMode(options.tool);this.gizmo.setSpace(options.tool==='scale'||options.local?'local':'world')
  this.gizmo.setTranslationSnap(step||null);this.gizmo.setRotationSnap(options.angle?options.angle*RAD:null)
  this.gizmo.setScaleSnap(null);this.gizmo.attach(this.proxy)
 }

 rayAt(event){
  const area=this.gl.domElement.getBoundingClientRect()
  this.pointer.set(2*(event.clientX-area.left)/area.width-1,1-2*(event.clientY-area.top)/area.height)
  this.cam.updateMatrixWorld()
  this.ray.setFromCamera(this.pointer,this.cam)
 }
 hit(event,exclude=[],includeBase=false){
  this.rayAt(event)
  const content=[...this.instances.values()].filter(o=>o.visible&&!exclude.includes(o.userData.id))
  if(includeBase)content.push(this.base)
  const it=this.ray.intersectObjects(content,true)[0]
  if(it){
   let o=it.object
   while(o&&!o.userData.id)o=o.parent
   return {o,point:it.point,face:it.face,object:it.object}
  }
 }
 planeAt(e,y=0){
  this.rayAt(e)
  this.plane.set(up,-y)
  return this.ray.ray.intersectPlane(this.plane,v3())
 }
 landing(e,{exclude=[],height=0,fixed=false}={}){
  const isSurface=!fixed&&(this.ui.surface!==!!e.altKey)
  const it=isSurface?this.hit(e,exclude,true):null
  const p=it?.point||this.planeAt(e,height)
  if(!p||Math.max(Math.abs(p.x),Math.abs(p.z))>1000)return
  const [x,z]=snapAt(this.doc,p.x,p.z,e.ctrlKey?'0':this.ui.snap)
  const d=this.doc,g=d.grid.size
  let y=it?p.y:fixed?height:heightAt(d,x*g+d.width/2,z*g+d.height/2)
  if(it&&(Math.abs(x-p.x)>.00001||Math.abs(z-p.z)>.00001)){
   const ray=new T.Raycaster(v3(x,it.point.y+.13,z),v3(0,-1,0))
   const test=ray.intersectObject(it.o||this.base,true)[0]
   if(test)y=test.point.y
  }
  return {x,y:round(y),z,hit:it?.o?.name||'地面'}
 }
 preview(item,e){
  const pos=this.landing(e)
  if(!pos)return this.clearDrop()
  const m=this.bank.loaded.get(item?.key)
  const half=m?m.size.clone().multiplyScalar(.5*item.w/m.width):v3(.5,.44,.5).multiplyScalar(item?.w||1)
  const b=new T.Box3().setFromCenterAndSize(v3(pos.x,pos.y+half.y,pos.z),half.multiplyScalar(2))
  mark(this.dropTarget,b);this.redraw()
  this.events.cursor(pos)
 }
 clearDrop(){
  this.dropTarget.visible=false;this.redraw()
 }
 begin(kind){
  const obs=this.editable()
  if(!obs.length)return false
  const prev=this.doc
  this.drag={kind,start:obs.map(o=>({o,pose:readPose(prev,prev.tiles.find(t=>t.id===o.userData.id)),pos:o.position.clone(),q:o.quaternion.clone(),scale:o.scale.clone()})),pivot:this.proxy.position.clone(),q:this.proxy.quaternion.clone(),changed:false}
  return true
 }
 handles(){
  const ctx=this.drag
  if(!ctx||ctx.kind!=='gizmo')return
  const delta=this.proxy.quaternion.clone().multiply(ctx.q.clone().invert())
  const scl=this.proxy.scale.clone().clampScalar(.02,100)
  for(const t of ctx.start){
   const o=t.o
   const r=t.pos.clone().sub(ctx.pivot).multiply(scl).applyQuaternion(delta)
   o.position.copy(this.proxy.position).add(r)
   o.quaternion.copy(delta).multiply(t.q)
   o.scale.copy(t.scale).multiply(scl)
   if(this.ui.snap==='cell'&&this.ui.tool==='translate'){
    const [x,z]=snapAt(this.doc,o.position.x,o.position.z,'cell')
    o.position.x=x;o.position.z=z
   }
   o.updateMatrixWorld(true)
  }
  ctx.changed=true;mark(this.selector,bbox(this.chosen()));this.redraw(true)
 }
 finish(){
  const ctx=this.drag
  this.drag=null;this.orbit.enabled=true
  if(!ctx)return
  if(ctx.changed){
   const changes={}
   for(const {o,pose}of ctx.start){
    const rot=new T.Euler().setFromQuaternion(o.quaternion,'YXZ')
    const {x,y,z}=o.position,s=o.scale.clone().multiplyScalar(o.userData.native/pose.w)
    const p={...pose,x,y,z,tilt:rot.x/RAD,yaw:-rot.y/RAD,roll:rot.z/RAD,sx:clamp(s.x,.002,100),sy:clamp(s.y,.002,100),sz:clamp(s.z,.002,100)}
    if(Object.values(p).every(Number.isFinite))changes[o.userData.id]=cleanPose(p)
   }
   this.events.move(changes)
  }
  this.mark();this.redraw()
 }
 abort(){
  const ctx=this.drag
  this.tap=null;this.drag=null;this.orbit.enabled=true
  if(ctx){
   if(this.gizmo.dragging){this.gizmo.reset();this.gizmo.dragging=false;this.gizmo.axis=null}
   for(const t of ctx.start)applyPose(t.o,t.pose)
   this.mark();this.redraw(true)
  }
 }
 down(ev){
  if(!this.doc||!this.loaded||this.busy||ev.button!==0)return
  if(this.gizmo.object&&this.gizmo.axis!==null)return
  const tool=this.ui.tool
  this.tap={x:ev.clientX,y:ev.clientY,pointer:ev.pointerId}
  if(tool==='orbit')return
  const picked=this.hit(ev)
  if(!picked?.o)return
  const id=picked.o.userData.id
  const next=this.events.pick(id,ev.shiftKey||ev.metaKey)
  this.configure({ids:next})
  this.tap.hit=true
  if(tool!=='select'||ev.shiftKey||ev.metaKey||!next.includes(id)||!this.editable().includes(picked.o))return
  if(Math.abs(this.ray.ray.direction.y)<.016)return
  const start=this.planeAt(ev,picked.o.position.y)
  if(!start||!this.begin('free'))return
  this.drag.at=start;this.drag.reference=this.drag.start.find(x=>x.o===picked.o)
  this.orbit.enabled=false
  ev.stopImmediatePropagation()
  this.gl.domElement.setPointerCapture(ev.pointerId)
 }
 move(ev){
  if(!this.loaded||this.busy)return
  if(this.tap&&Math.hypot(ev.clientX-this.tap.x,ev.clientY-this.tap.y)>3)this.tap.moved=true
  const ctx=this.drag
  if(ctx?.kind==='free'){
   ev.stopImmediatePropagation()
   if(!this.tap?.moved)return
   const ref=ctx.reference
   const p=this.planeAt(ev,ref.pos.y)
   if(!p)return
   let x=p.x-ctx.at.x+ref.pos.x,z=p.z-ctx.at.z+ref.pos.z,y=ref.pos.y
   if(this.ui.surface!==!!ev.altKey){
    const hit=this.hit(ev,this.ui.ids,true)
    if(hit){y=hit.point.y;x=hit.point.x;z=hit.point.z}
   }
   if(Math.abs(x)+Math.abs(z)>2500)return
   ;[x,z]=snapAt(this.doc,x,z,ev.ctrlKey?'0':this.ui.snap)
   const delta=v3(x,y,z).sub(ref.pos)
   for(const t of ctx.start){t.o.position.copy(t.pos).add(delta);t.o.updateMatrixWorld(true)}
   ctx.changed=true;mark(this.selector,bbox(this.chosen()))
   this.events.cursor({x,y,z});this.redraw(true)
  }else if(!this.tap&&!ctx){
   const t=performance.now()
   if(t-this.frame>47){
    const q=this.planeAt(ev)
    if(q)this.events.cursor(q)
    this.frame=t
   }
  }
 }
 up(ev){
  const tap=this.tap
  this.tap=null
  if(this.drag?.kind==='free'){
   this.finish()
   if(this.gl.domElement.hasPointerCapture(ev.pointerId))this.gl.domElement.releasePointerCapture(ev.pointerId)
   ev.stopImmediatePropagation()
   return
  }
  if(tap&&!tap.hit&&!tap.moved&&!this.gizmo.dragging&&this.ui.tool!=='orbit'&&!ev.shiftKey)this.events.pick(null,false)
 }
 project(v){
  const p=v.clone().project(this.cam)
  return {x:(p.x+1)*this.w/2,y:(1-p.y)*this.h/2}
 }
 topY(id){
  const a=this.box(id)
  return a?.max.y||0
 }
 thumbnail(opts){
  if(!this.loaded||this.busy||this.contextLost)return ''
  const orig=this.capture(),gl=this.gl,key=this.style,top=opts.kind==='top',ratio=opts.width/opts.height
  if(!Number.isFinite(ratio)||ratio<=0)return ''
  const W=Math.max(36,Math.min(620,Math.round(400*ratio))),H=Math.max(36,Math.min(400,Math.round(W/ratio)))
  let helper
  this.busy=true
  try{
   this.deco.visible=false;this.paint(opts.clay?'clay':this.doc.bench.style)
   if(top)this.view('export',ratio,false)
   if(opts.kind==='iso')this.view('iso',ratio,false)
   if(top&&opts.grid){helper=gridGeo(this.doc,{over:true,metal:!opts.clay});this.world.add(helper)}
   this.projection(ratio)
   gl.setPixelRatio(1);gl.setSize(W,H,false);gl.shadowMap.needsUpdate=true
   this.draw(!!opts.alpha)
   return gl.domElement.toDataURL('image/png')
  }finally{
   if(helper){helper.removeFromParent();helper.geometry.dispose();helper.material.dispose()}
   this.deco.visible=true;this.paint(key);this.busy=false
   this.apply(orig,false);this.resize();this.redraw(true)
  }
 }
 async output(opts){
  if(!this.loaded||this.contextLost)throw Error('请等待模型就绪')
  if(this.busy||this.drag)throw Error('请先结束当前操作')
  const d=this.doc,tiles=d.tiles.filter(t=>t.m3)
  if(this.errors.some(e=>tiles.some(t=>t.id===e.id&&visible(d,t))))throw Error('有可见模型未加载。补齐来源或隐藏缺失件后再导出。')
  const originalCam=this.capture(),gl=this.gl,originalStyle=this.style
  const key=opts.clay?'clay':d.bench.style,colors=colorTable(key),top=opts.kind==='top'
  let width=opts.width,height=opts.height
  if(top){
   width=Math.round(d.width/d.grid.size*opts.ppg);height=Math.round(d.height/d.grid.size*opts.ppg)
  }
  if(width>8192||height>8192||height<64||width<64||width*height>33000000)throw Error('输出尺寸过大或过小，请调整格尺')
  const aspect=width/height
  const project=snapshot(d,originalCam,this.ui.mode,this.ui.grid,this.ui.cast)
  project.bench.tab='3d'
  const gridBackup=this.grid,clean=new T.Scene()
  let result,grid
  this.busy=true
  try{
   this.deco.visible=false;this.paint(key)
   if(top)this.view('export',aspect,false)
   this.projection(aspect)
   this.cam.updateMatrixWorld(true)
   const camera={...this.capture(),world:this.cam.matrixWorld.toArray()}
   const radius=Math.max(.5,this.spanNow()*.67)
   const meta={kind:opts.kind,width,height,style:key,colors,project,camera,radius,objects:outfit(d,tiles,this.bank.library),samples:opts.samples,azimuth:d.bench.azimuth,power:d.bench.power,finish:d.bench.finish,alpha:opts.alpha}
   if(opts.kind==='view'||top){
    if(top&&opts.grid){
     grid=gridGeo(d,{over:true,metal:key!=='clay'})
     this.world.add(grid)
    }
    gl.setPixelRatio(1);gl.setSize(width,height,false);gl.shadowMap.needsUpdate=true
    this.draw(!!opts.alpha);result=await png(gl.domElement)
    if(top&&d.grid.type==='square'){
     const ratio=width/d.width
     const walls=d.layers.walls.visible?d.walls.map(w=>({...w,points:w.points.map(x=>x*ratio)})):[]
     const raw=await exportUVTT({...d,walls,tiles:[],width,height,grid:{...d.grid,size:d.grid.size*ratio},background:null})
     const payload=JSON.parse(raw);delete payload.image;meta.vtt=payload
    }
   }else{
    const e=new GLTFExporter()
    if(this.base.children.length){
     const copy=this.base.clone()
     clean.add(copy)
    }
    for(let t of tiles){
     if(!visible(d,t))continue
     const model=this.bank.loaded.get(meshKey(t))
     if(!model)throw Error('仍有藏品未读完')
     const o=instance(model,t,d,this.palette,true)
     o.userData={id:t.id,key:meshKey(t)}
     o.children[0].name='绕底面中心'
     // Place each individual pivot at its own geometry, not at the mother object.
     for(const child of o.children[0].children){
      const ctr=child.geometry.boundingBox.getCenter(v3())
      const geo=child.userData.owned?child.geometry:child.geometry.clone()
      child.geometry=geo.translate(-ctr.x,-ctr.y,-ctr.z)
      child.position.copy(ctr);child.userData={role:child.userData.slot,part:true,...(child.userData.msSlot?{slot:child.userData.msSlot,schema:'scene.surface/1',isInk:child.userData.isInk}:{})}
     }
     clean.add(o)
    }
    if(!clean.children.length)throw Error('请先放一个可见几何件')
    clean.updateMatrixWorld(true)
    const glb=await e.parseAsync(clean,{binary:true,trs:true,onlyVisible:true,includeCustomExtensions:false})
    result=new Blob([glb],{type:'model/gltf-binary'})
   }
   const info=new TextEncoder().encode(JSON.stringify(meta))
   const len=new DataView(new ArrayBuffer(4));len.setUint32(0,info.length,true)
   return new Blob([len,info,result],{type:'application/octet-stream'})
  }finally{
   if(grid){grid.removeFromParent();grid.geometry.dispose();grid.material.dispose()}
   clean.traverse(o=>{if(o.userData?.part===true)o.geometry.dispose()})
   this.deco.visible=true;this.paint(originalStyle);this.busy=false
   this.apply(originalCam,false);this.resize();this.redraw(true)
  }
 }
}
