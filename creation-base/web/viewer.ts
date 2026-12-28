import * as THREE from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
// Self-contained viewer. Only validated, embedded GLB bytes reach the loader.
export async function show(host,raw,index=0,config={}){
 const canvas=host.querySelector('canvas'),play=host.querySelector('[data-player=play]'),bar=host.querySelector('[data-player=seek]'),clock=host.querySelector('output'),note=host.querySelector('[data-player=note]')
 if(!canvas||!canvas.isConnected)return
 const gltf=await new GLTFLoader().parseAsync(raw,'')
 if(!canvas.isConnected)return
 const renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:true})
 const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
 const slow=info&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
 renderer.setPixelRatio(Math.min(devicePixelRatio,slow?1:1.6))
 renderer.outputColorSpace=THREE.SRGBColorSpace
 const world=new THREE.Scene(),model=gltf.scene,camera=new THREE.PerspectiveCamera(35,1,.001,1e4)
 world.background=new THREE.Color(config.dark?0x26393f:0xdfe6e1)
 world.add(model,new THREE.HemisphereLight(0xfffef9,0x8e9aa5,2.0))
 const key=new THREE.DirectionalLight(0xffefd7,2.4);key.position.set(4,7,5);world.add(key)
 const fill=new THREE.DirectionalLight(0xd5eaff,1.45);fill.position.set(-3,4,-3);world.add(fill)
 const controls=new OrbitControls(camera,canvas)
 controls.enableDamping=true;controls.dampingFactor=.14
 const mixer=new THREE.AnimationMixer(model),clips=gltf.animations
 let at=0,length=0,action=null,active=false,cancel=false,screen=0,last=0,dirty=true
 const pts=new THREE.Box3(),count={n:0}
 model.traverse(t=>{if(t.isMesh){t.frustumCulled=false;count.n+=t.geometry.attributes.position?.count||0}})
 function seek(t){
  at=Math.min(length,Math.max(0,t))
  if(action){action.paused=false;action.time=at;mixer.update(0);action.paused=true}
  if(bar)bar.value=length?String(Math.round(at/length*1000)):'0'
  if(clock)clock.textContent=length?at.toFixed(2)+' / '+length.toFixed(2)+' s':clips.length?'固定姿势':'静态模型'
  dirty=true
 }
 function toggle(v){
  active=!!v&&length>0
  if(play){play.disabled=!length;play.textContent=active?'暂停':'播放'}
 }
 function bounds(){
   pts.makeEmpty()
   const many=count.n<220000,steps=length?(many?14:4):0
   for(let i=0;i<=steps;i++){
     seek(steps?length*i/steps:0)
     model.updateMatrixWorld(true)
     model.traverse(n=>{if(n.isSkinnedMesh){n.skeleton.update();n.computeBoundingBox()}})
     pts.union(new THREE.Box3().setFromObject(model,false))
   }
   if(pts.isEmpty())pts.setFromCenterAndSize(new THREE.Vector3(),new THREE.Vector3(1,1,1))
 }
 function resize(){
   const w=Math.round(canvas.clientWidth),h=Math.round(canvas.clientHeight)
   if(!w||!h)return
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true
 }
 function frame(){
   resize()
   const center=pts.getCenter(new THREE.Vector3()),size=pts.getSize(new THREE.Vector3()),r=Math.max(.001,size.length()*.5)
   const direction=new THREE.Vector3(config.straight?0:.55,config.dark?.12:.43,1).normalize()
   const dir=direction.clone(),side=new THREE.Vector3().crossVectors(camera.up,dir).normalize(),up=new THREE.Vector3().crossVectors(dir,side)
   let dist=0
   for(let x of [-1,1])for(let y of [-1,1])for(let z of [-1,1]){
     const corner=new THREE.Vector3(x*size.x,y*size.y,z*size.z).multiplyScalar(.5)
     const radius=Math.max(Math.abs(corner.dot(side))/camera.aspect,Math.abs(corner.dot(up)))
     dist=Math.max(dist,corner.dot(dir)+radius*1.06/Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))
   }
   if(clips.length&&count.n<40000&&model.getObjectByProperty('isSkinnedMesh',true))dist*=.94
   dist=Math.max(dist,r*.8)
   camera.near=Math.max(.000001,r/300);camera.far=r*350;camera.updateProjectionMatrix()
   camera.position.copy(center).addScaledVector(direction,dist)
   controls.target.copy(center);controls.minDistance=.1*r;controls.maxDistance=45*r
   controls.update();controls.saveState();dirty=true
 }
 function choose(i){
   if(action){action.stop();action=null}
   const clip=clips[i]||clips[0];length=clip?.duration||0
   if(clip){action=mixer.clipAction(clip);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.reset().play()}
   if(bar)bar.disabled=!length
   bounds();frame();seek(0);toggle(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   if(note)note.textContent=''
 }
 function loop(time){
   if(cancel)return
   if(!canvas.isConnected){dispose();return}
   if(!dirty&&last&&time-last<(slow?85:30)){screen=requestAnimationFrame(loop);return}
   const dt=last?Math.min(.2,(time-last)/1000):0
   last=time
   if(active&&!document.hidden&&canvas.closest('dialog')?.open!==false)seek((at+dt)%length)
   if(controls.update())dirty=true
   if(dirty){renderer.render(world,camera);dirty=false}
   screen=requestAnimationFrame(loop)
 }
 function dispose(){
   if(cancel)return
   cancel=true;cancelAnimationFrame(screen);ro.disconnect();controls.dispose()
   mixer.stopAllAction();mixer.uncacheRoot(model)
   const textures=new Set()
   model.traverse(o=>{
     if(o.geometry)o.geometry.dispose()
     if(o.skeleton)o.skeleton.dispose()
     if(o.material)for(const m of [o.material].flat()){for(const obj of Object.values(m))if(obj?.isTexture)textures.add(obj);m.dispose()}
   })
   for(const t of textures){t.dispose();t.image?.close?.()}
   renderer.dispose();renderer.forceContextLoss()
 }
 const ro=new ResizeObserver(()=>resize());ro.observe(canvas)
 if(play)play.onclick=()=>toggle(!active)
 if(bar)bar.oninput=()=>{toggle(false);seek(+bar.value/1000*length)}
 const home=host.querySelector('[data-player=reset]')
 if(home)home.onclick=()=>frame()
 choose(index);screen=requestAnimationFrame(loop)
 return {choose,dispose,seek:t=>{toggle(false);seek(t)},pause:()=>toggle(false)}
}
window.CreationViewer={show}
