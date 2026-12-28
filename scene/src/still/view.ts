import * as T from 'three'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import {safePaint,vec,vc,unit,matrices,showPart,down,decompose,carrierFrame,applyState} from './assembly'
import {finish} from './finish'
import {gear} from './hardware'
import {guides} from './mate/guides'
export function viewport(el,{item=true,pick=()=>{},commit=()=>{},pivot=()=>{},feature=()=>{}}={}){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 const canvas=renderer.domElement
 renderer.setPixelRatio(Math.min(1.8,window.devicePixelRatio||1));el.appendChild(canvas)
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 const sky=new T.Scene(),model=new T.Group(),stage=new T.Group()
 const room=new RoomEnvironment()
 const gen=new T.PMREMGenerator(renderer),env=gen.fromScene(room,.035)
 sky.environment=env.texture;sky.environmentIntensity=.78
 room.dispose?.();gen.dispose()
 const cam=new T.PerspectiveCamera(item?29:34,1,item?.0015:.056,1000);cam.position.set(.81,.76,1.63)
 const orbit=new OrbitControls(cam,canvas)
 orbit.enableDamping=false;orbit.minDistance=.016;orbit.maxDistance=150
 const sun=new T.DirectionalLight(0xffebcd,2.47);sun.position.set(-2,3,2)
 sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.00026;sun.shadow.normalBias=.0007
 const rim=new T.DirectionalLight(0xbaddff,2.02);rim.position.set(.4,1,-1.3)
 sky.add(model,stage,new T.HemisphereLight(0xe9f7ff,0x808e97,1),sun,sun.target,rim)
 const ground=new T.Mesh(new T.PlaneGeometry(400,400),new T.ShadowMaterial({opacity:.24,transparent:true}))
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true
 const helper=new T.GridHelper(item?2:60,item?40:60,0x63888b,0x44656a)
 helper.material.opacity=.28;helper.material.transparent=true;helper.material.depthWrite=false
 if(item)stage.add(ground,helper)
 const proxy=new T.Object3D(),gizmo=item?new TransformControls(cam,canvas):null
 if(gizmo){stage.add(proxy,gizmo.getHelper());gizmo.setSize(.66)}
 const outline=new T.Box3Helper(new T.Box3(),0x75ebce)
 outline.material.transparent=true;outline.material.opacity=.75;outline.visible=false;stage.add(outline)
 const guide=new T.Group()
 const arrow=new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(),.11,0xffbd73,.023,.012)
 const dot=new T.Mesh(new T.SphereGeometry(.009,14,12),new T.MeshBasicMaterial({color:0xffbf77,depthTest:false}))
 dot.renderOrder=20;guide.add(dot,arrow);guide.visible=false;stage.add(guide)
 let markers=null,over=0
 const draw=()=>{renderer.render(sky,cam);markers?.layout()}
 if(item)markers=guides(el,stage,cam,draw)
 function size(){
  const w=el.clientWidth||600,h=el.clientHeight||500
  cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);draw()
 }
 const ro=new ResizeObserver(size);ro.observe(el)
 orbit.addEventListener('change',draw)
 const all=new Map(),edges=new Map(),mats=new Map()
 const edgeMat=new T.LineBasicMaterial({color:0x293f46,transparent:true,opacity:.63})
 const material=k=>{if(!mats.has(k))mats.set(k,finish(k));return mats.get(k)}
 const selectMat=new T.MeshStandardMaterial({color:'#959fa3',roughness:.78,metalness:0,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})
 let selected=null,visible=null,assembly=null,stock=null,settings={},ms=new Map(),grab=null,p0=null,seq=0,dead=false,once=false
 function setupLight(target,b){
  const r=Math.max(.32,b*1.7)
  sun.position.copy(target).add(new T.Vector3(-.98,1.77,1.22).multiplyScalar(r));sun.target.position.copy(target)
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.001,far:r*6})
  sun.shadow.normalBias=r*.00073;sun.shadow.camera.updateProjectionMatrix()
 }
 // Use a single framing volume for poses belonging to one drive. A changing
 // object size must be visible, not cancelled by a camera dolly between poses.
 function span(docs,lib){
  const b=new T.Box3()
  for(const doc of docs){
   const ms=matrices(doc.parts)
   for(const q of doc.parts){
    const a=lib.get(q)
    if(a&&showPart(doc.parts,q))b.union(a.box.clone().applyMatrix4(ms.get(q.id)))
   }
   for(const f of gear(doc,lib,ms)){
    if(!f.geo.boundingBox)f.geo.computeBoundingBox()
    b.union(f.geo.boundingBox.clone().applyMatrix4(f.matrix))
   }
  }
  return b
 }
 function series(d,lib){
  const f=d.poses?.find(p=>p.name===d.pos)
  if(!f||(!f.drive&&!f.motion))return null
  const rows=d.poses.filter(p=>f.drive?p.drive===f.drive:p.motion)
  return span(rows.map(p=>applyState(d,p)),lib)
 }
 function focus(direction=null,sel=false,envelope=null){
  const scene=sel&&selected&&all.get(selected.id)?.visible?all.get(selected.id):model
  const b=envelope?envelope.clone():new T.Box3()
  scene.traverseVisible(o=>{if(o.isMesh){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))}})
  if(b.isEmpty())b.set(vec([-.23,0,-.23]),vec([.23,.41,.23]))
  const center=b.getCenter(new T.Vector3()),size=b.getSize(new T.Vector3())
  const dir=(direction?vec(direction):cam.position.clone().sub(orbit.target)).normalize()
  const R=size.length()/2
  cam.position.copy(center).addScaledVector(dir,Math.max(.056,R)*4.04)
  cam.lookAt(center);cam.updateMatrixWorld()
  let d=0
  const half=Math.tan(cam.fov*Math.PI/360)
  for(let i of [0,1])for(let j of [0,1])for(let k of [0,1]){
   const v=vec([i?b.max.x:b.min.x,j?b.max.y:b.min.y,k?b.max.z:b.min.z]).sub(center).applyQuaternion(cam.quaternion.clone().invert())
   d=Math.max(d,Math.max(Math.abs(v.y),Math.abs(v.x)/cam.aspect)/half+v.z)
  }
  cam.position.copy(center).addScaledVector(dir,Math.max(.034,d*(item?1.09:1.16)))
  orbit.target.copy(center);orbit.update();if(!sel)setupLight(center,R);draw()
 }
 const fittings=new T.Group()
 model.add(fittings)
 function fitGear(d,lib,opts){
  const specs=opts.explode?[]:gear(d,lib,ms,opts.lone)
  while(fittings.children.length>specs.length)fittings.remove(fittings.children.at(-1))
  specs.forEach((s,i)=>{
   let a=fittings.children[i]
   if(!a){a=new T.Mesh(s.geo,selectMat);a.matrixAutoUpdate=false;a.castShadow=a.receiveShadow=true;fittings.add(a)}
   a.userData={id:s.id,rest:s.matrix};a.geometry=s.geo;a.material=opts.mode==='paint'?material(s.slot):selectMat
   a.matrix.copy(s.matrix);a.matrixWorldNeedsUpdate=true
  })
 }
 function clean(){
  for(const x of all.values())model.remove(x)
  all.clear()
 }
 function build(d,lib){
  clean()
  for(const part of d.parts){
   const unit=new T.Group()
   unit.name=part.name;unit.matrixAutoUpdate=false
   for(const a of lib.get(part).list){
    const mesh=new T.Mesh(a.geo,selectMat);mesh.userData={id:part.id,a,mi:unit.children.length}
    mesh.receiveShadow=true;mesh.castShadow=true;unit.add(mesh)
   }
   all.set(part.id,unit);model.add(unit)
  }
 }
 function show(d,lib,opts){
  const k=opts.selected
  if(dead||grab)return
  const changed=!assembly||d.parts.length!==assembly.parts.length||d.parts.some((p,i)=>lib.index(p)!==lib.index(assembly.parts[i])||p.id!==assembly.parts[i].id)
  if(changed)build(d,lib)
  assembly=d;stock=lib;settings=opts;selected=d.parts.find(q=>q.id===k)
  sky.environmentIntensity=opts.mode==='paint'?.70:.32
  renderer.toneMappingExposure=opts.mode==='paint'?1.0:.94
  ms=matrices(d.parts,opts.explode||0)
  const bounds=new T.Box3()
  for(const q of d.parts){
   const group=all.get(q.id),m=ms.get(q.id);group.visible=showPart(d.parts,q,opts.lone)
   group.matrix.copy(m);group.matrixWorldNeedsUpdate=true
   if(group.visible)bounds.union(lib.get(q).box.clone().applyMatrix4(m))
   for(const child of group.children){
    const {a}=child.userData
    const slot=safePaint(q.palette[a.slot]||a.slot)
    child.material=opts.mode==='paint'?material(slot):selectMat
    const film=slot==='glass'||slot==='fluid'
    child.visible=opts.mode==='paint'||(!a.ink&&(!film||opts.skin))
    child.castShadow=!film
    if(opts.mode==='lines'&&group.visible&&child.visible&&!child.children.length){
     if(!edges.has(a.geo))edges.set(a.geo,new T.EdgesGeometry(a.geo,39))
     const contour=new T.LineSegments(edges.get(a.geo),edgeMat)
     contour.raycast=()=>{};child.add(contour)
    }
    if(child.children.length)child.children[0].visible=opts.mode==='lines'
   }
  }
  fitGear(d,lib,opts)
  model.updateMatrixWorld(true)
  markers?.set(opts.mating,all,ms,d)
  ground.position.y=bounds.isEmpty()?-.001:bounds.min.y-.0006
  helper.position.y=ground.position.y;helper.visible=!!opts.grid
  outline.visible=false;guide.visible=false
  if(gizmo?.object)gizmo.detach()
  if(selected&&all.get(k).visible&&!opts.clear&&!opts.mating){
   const a=lib.get(selected),wm=ms.get(k)
   outline.visible=!!opts.box;outline.box.copy(a.box).applyMatrix4(wm)
   if(['hinge','slide'].includes(selected.kind)&&opts.axis){
    const ref=selected.kind==='hinge'?vec(selected.origin).divide(vec(selected.s)):a.box.getCenter(new T.Vector3())
    guide.visible=true;guide.position.copy(ref.applyMatrix4(wm))
    const dir=unit(selected.axis).transformDirection(wm);arrow.setDirection(dir)
   }
   if(gizmo&&!opts.explode&&opts.tool!=='orbit'&&selected.kind==='free'){
    proxy.position.copy(a.box.getCenter(new T.Vector3()).applyMatrix4(wm));proxy.quaternion.setFromRotationMatrix(new T.Matrix4().extractRotation(wm));proxy.scale.set(1,1,1)
    gizmo.setMode(opts.tool);gizmo.setSpace(opts.tool==='scale'?'local':'world');gizmo.setTranslationSnap(opts.snap?.005:null)
    gizmo.setRotationSnap(opts.snap?Math.PI/12:null);gizmo.attach(proxy)
   }
  }
  if(!once||opts.fit){
   const envelope=opts.frameOfGroup||(!opts.lone&&!opts.explode?series(d,lib):null)
   focus(opts.dir||(once&&opts.fit==='pose'?null:[.48,.337,1]),false,envelope)
   once=true
  }
  else draw()
 }
 if(gizmo){
  gizmo.addEventListener('change',draw)
  gizmo.addEventListener('dragging-changed',e=>{
   orbit.enabled=!e.value
   if(e.value&&selected){
    proxy.updateMatrixWorld()
    grab={part:selected,ids:down(assembly.parts,selected.id),inverse:proxy.matrixWorld.clone().invert(),matrix:ms.get(selected.id)}
    outline.visible=false
   }else if(grab){
    const {part}=grab
    const a=all.get(part.id).matrix.clone()
    const result=decompose(part.parent?ms.get(part.parent).clone().invert().multiply(a):a)
    grab=null;commit(part.id,result)
   }
  })
  gizmo.addEventListener('objectChange',()=>{
   if(!grab)return
   proxy.updateMatrixWorld()
   let a=proxy.matrixWorld.clone().multiply(grab.inverse)
   for(const x of fittings.children)if(grab.ids.has(x.userData.id)){x.matrix.multiplyMatrices(a,x.userData.rest);x.matrixWorldNeedsUpdate=true}
   for(const k of grab.ids){const x=all.get(k);x.matrix.multiplyMatrices(a,ms.get(k));x.matrixWorldNeedsUpdate=true}
   draw()
  })
 }
 const hit=e=>{
  const b=canvas.getBoundingClientRect(),point=new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height)
  const ray=new T.Raycaster();ray.setFromCamera(point,cam)
  return ray.intersectObject(model,true).find(a=>a.object.isMesh&&a.object.visible&&a.object.parent.visible&&(!settings?.mating||a.object.userData.a))
 }
 canvas.addEventListener('pointerdown',e=>{cancelAnimationFrame(over);markers?.noHover();p0=e.button||gizmo?.object&&gizmo.axis?null:[e.clientX,e.clientY]})
 canvas.addEventListener('pointermove',e=>{
  if(!settings?.mating?.slot||e.buttons||dead)return
  cancelAnimationFrame(over)
  over=requestAnimationFrame(()=>{if(!dead&&settings?.mating?.slot)markers.hint(hit(e),e.shiftKey)})
 })
 canvas.addEventListener('pointerleave',()=>{cancelAnimationFrame(over);markers?.noHover()})
 canvas.addEventListener('pointerup',e=>{
  if(!item||!p0||grab||Math.hypot(e.clientX-p0[0],e.clientY-p0[1])>4)return
  p0=null
  if(settings?.mating&&!settings.mating.slot)return
  const a=hit(e)
  if(settings?.mating){if(a)feature(a,e.shiftKey);return}
  if(settings.pivot&&selected&&a){
   const q=selected,parent=q.parent?carrierFrame(ms.get(q.parent),q):new T.Matrix4()
   const frame=parent.clone().multiply(new T.Matrix4().compose(vec(q.p),new T.Quaternion().setFromEuler(new T.Euler(...q.rot.map(r=>r*Math.PI/180))),vec([1,1,1])))
   pivot(q.id,vc(a.point.clone().applyMatrix4(frame.invert())))
  }else if(!settings.pivot)pick(a?.object.userData.id||'')
 })
 function cards(docs,lib){
  // Always frame the real assembly. The user's inspection, camera, solo and exploded
  // views must not be baked into the saved miniature or move the editing camera.
  if(!settings||grab||dead||!docs.length)return []
  const [saved,db,prefs]=[assembly,stock,settings],eye=cam.position.clone(),center=orbit.target.clone()
  const oldSize=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio()
  const near=cam.near,far=cam.far,shadow=renderer.shadowMap.enabled
  try{
   renderer.setPixelRatio(1);renderer.setSize(216,178,false);cam.aspect=216/178;cam.updateProjectionMatrix()
   renderer.shadowMap.enabled=false;stage.visible=false
   const frameOfGroup=span(docs,lib)
   return docs.map(doc=>{
    show(doc,lib,{clear:true,tool:'orbit',fit:true,mode:'paint',frameOfGroup})
    return canvas.toDataURL('image/webp',.87)
   })
  }finally{
   stage.visible=true;renderer.shadowMap.enabled=shadow
   renderer.setPixelRatio(ratio);renderer.setSize(oldSize.x,oldSize.y,false)
   cam.aspect=oldSize.x/Math.max(1,oldSize.y);cam.near=near;cam.far=far;cam.updateProjectionMatrix()
   show(saved,db,{...prefs,fit:true});settings=prefs
   orbit.target.copy(center);cam.position.copy(eye);orbit.update();draw()
  }
 }
 function capture(){
  stage.visible=false;draw();const pic=canvas.toDataURL('image/png');stage.visible=true;draw();return pic
 }
 function close(){
  dead=true;cancelAnimationFrame(over);markers?.close();markers=null;ro.disconnect();orbit.dispose();gizmo?.dispose()
  for(const g of edges.values())g.dispose()
  for(const m of mats.values())m.dispose()
  for(const m of [edgeMat,selectMat])m.dispose()
  for(const o of [ground,helper,outline,dot,arrow.line,arrow.cone]){o.geometry?.dispose();o.material?.dispose()}
  sun.shadow.dispose();env.dispose();renderer.dispose();canvas.remove()
 }
 size()
 const land=(e)=>{
  const b=canvas.getBoundingClientRect(),r=new T.Raycaster()
  r.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),cam)
  const a=r.intersectObject(model,true).find(v=>v.object.isMesh&&v.object.visible&&v.object.parent.visible)
  if(a)return a.point
  return r.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())
 }
 return {show,cam,model,focus,draw,capture,cards,close,land}
}
