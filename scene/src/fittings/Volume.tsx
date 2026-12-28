import React,{useRef,useEffect,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {makeRig} from './anatomy'
export function Volume({shape,mode,gray,angle}){
 const element=useRef(null),store=useRef(null),[err,fail]=useState('')
 useEffect(()=>{
  const el=element.current
  let r,obs,controls,rig
  try{
   r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
   r.setPixelRatio(Math.min(2,window.devicePixelRatio||1));r.outputColorSpace=T.SRGBColorSpace
   r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.10
   r.domElement.setAttribute('aria-label','旋转查看立体蒙皮');el.appendChild(r.domElement)
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.05,200)
   camera.position.set(2.5,-4.1,11)
   const sun=new T.DirectionalLight(0xffe3c8,2.67),rim=new T.DirectionalLight(0x9ae5ff,2.91)
   rim.position.set(-2,2,-2)
   scene.add(new T.HemisphereLight(0xfff8f1,0x638394,1.47),sun,rim)
   controls=new OrbitControls(camera,r.domElement);controls.enablePan=false;controls.minDistance=3.5;controls.maxDistance=33
   const draw=()=>r.render(scene,camera)
   controls.addEventListener('change',draw)
   const resize=()=>{
    let w=el.clientWidth||360,h=el.clientHeight||360
    camera.aspect=w/h;camera.updateProjectionMatrix();r.setSize(w,h,false);draw()
   }
   store.current={set(m,a){
    if(rig){scene.remove(rig.root);rig.dispose()}
    rig=m;scene.add(rig.root)
    const k=a*Math.PI/180;sun.position.set(-Math.cos(k),Math.sin(k),1.08)
    if(!store.current.ready){
     const bounds=new T.Box3().setFromObject(rig.root),center=bounds.getCenter(new T.Vector3())
     controls.target.copy(center)
     const d=bounds.getBoundingSphere(new T.Sphere()).radius
     const ideal=(d+.28)*3.72/Math.min(1,camera.aspect)
     camera.position.normalize().multiplyScalar(ideal).add(center)
     controls.update();store.current.ready=true
    }
    draw()
   }}
   resize();obs=new ResizeObserver(resize);obs.observe(el)
  }catch(e){fail('当前窗口无法启用立体预览。二维装配仍可使用。')}
  return ()=>{obs?.disconnect();controls?.dispose();rig?.dispose();r?.dispose();if(r?.domElement.parentNode===el)el.removeChild(r.domElement);store.current=null}
 },[])
 useEffect(()=>{try{store.current?.set(makeRig(shape,mode,gray),angle)}catch(e){fail(e.message)}},[shape,mode,gray,angle])
 return <div className="jgVolume" ref={element}>{err&&<p role="alert">{err}</p>}</div>
}
