import * as T from 'three'
import {v3} from './geometry'
import {RAD} from './kit'

/** Single depth pass in grid units. The screen-space occlusion is a preview.
 * Offline rendering is lit by areas with real bounce light. */
export function studio(gl){
 const target=new T.WebGLRenderTarget(128,128,{type:T.UnsignedByteType,depthBuffer:true,stencilBuffer:false,samples:gl.capabilities.maxSamples>=4?4:0})
 target.texture.colorSpace=T.SRGBColorSpace
 target.depthTexture=new T.DepthTexture(128,128,T.UnsignedIntType)
 target.depthTexture.format=T.DepthFormat
 const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,6)
 ortho.position.z=1
 const uniforms={
  rgb:{value:target.texture},zbuf:{value:target.depthTexture},
  inv:{value:new T.Matrix4()},dims:{value:new T.Vector2()},scale:{value:1},
  ambient:{value:1},back:{value:new T.Color()},top:{value:new T.Color()},alpha:{value:false},
  isOrtho:{value:false},sharpness:{value:1}
 }
 const shader=new T.ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 tex; void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:[
   'varying vec2 tex; uniform sampler2D rgb,zbuf; uniform mat4 inv; uniform vec2 dims;',
   'uniform float scale,ambient,sharpness;uniform vec3 back,top;uniform bool alpha,isOrtho;',
   'vec3 eye(vec2 u,float d){vec4 v=inv*vec4(u*2.-1.,d*2.-1.,1.);return v.xyz/v.w;}',
   'vec3 pos(vec2 u){return eye(u,texture2D(zbuf,u).r);}',
   'float n2(vec2 p){return fract(52.982*fract(dot(p,vec2(0.06711,0.0058388))));}',
   'vec3 mask(vec2 p,vec3 c,vec2 d){vec3 a=pos(p+d)-c,b=c-pos(p-d);return abs(a.z)<abs(b.z)?a:b;}',
   'float sampleAO(vec3 c,vec2 p,vec3 n,float radius){',
   '  vec3 d=pos(clamp(p,.001,.999))-c; float l=length(d);',
   '  float weight=1.-smoothstep(.02*radius,radius,l);',
   '  return weight*max(0.,dot(n,d)/max(.000001,l)-.065);',
   '}',
   'void main(){',
   ' vec4 col=texture2D(rgb,tex);float z=texture2D(zbuf,tex).r;',
   ' float rng=n2(gl_FragCoord.xy);',
   ' vec3 bg=mix(back,top,tex.y*(1.-.33*distance(tex,vec2(.5,.62))));',
   ' bg*=1.09-.42*dot(tex-vec2(.5,.5),tex-vec2(.5,.5));',
   ' if(z<.9999999&&ambient>.01){',
   '  vec3 c=eye(tex,z);vec2 delta=1./dims;',
   '  vec3 n=normalize(cross(mask(tex,c,vec2(delta.x,0.)),mask(tex,c,vec2(0.,delta.y))));',
   '  float rr=clamp(scale/(isOrtho?1.:-c.z),.003,.15);',
   '  float r=rr*2.*inv[1][1]*(isOrtho?1.:-c.z);',
   '  vec2 ss=vec2(rr*dims.y/dims.x,rr);',
   '  float a=rng*6.283185;vec2 v=vec2(cos(a),sin(a));float sum=0.;',
   '  for(int i=0;i<18;i++){',
   '   v=mat2(-.7373689,.6754903,-.6754903,-.7373689)*v;',
   '   float dist=(float(i)+1.+rng*.4)/18.;',
   '   vec2 off=v*(dist*dist*ss+delta*1.32);',
   '   sum+=sampleAO(c,tex+off,n,r);',
   '  }',
   '  col.rgb*=max(.29,1.-ambient*sum*.146);',
   ' }',
   ' col.rgb=pow(max(col.rgb,vec3(.0)),vec3(sharpness));',
   ' if(alpha){col.rgb/=max(.03,col.a);}else{col.rgb+=bg*(1.-col.a);col.a=1.;}',
   ' gl_FragColor=col;',
   ' #include <colorspace_fragment>',
   ' gl_FragColor.rgb+=(rng-.5)/255.;',
   '}'].join('\n')
 })
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader)
 scene.add(quad)
 function render(world,camera,w,h,{bg,alpha=false,ao=1,scale=.66,crisp=1}){
  const W=Math.floor(w),H=Math.floor(h)
  if(W!==target.width||H!==target.height)target.setSize(W,H)
  uniforms.inv.value.copy(camera.projectionMatrixInverse)
  uniforms.dims.value.set(W,H);uniforms.scale.value=scale
  uniforms.isOrtho.value=!!camera.isOrthographicCamera
  uniforms.back.value.set(bg).multiplyScalar(.72)
  uniforms.top.value.set(bg).multiplyScalar(1.56)
  uniforms.ambient.value=ao;uniforms.alpha.value=alpha;uniforms.sharpness.value=crisp
  gl.setClearColor(0,0)
  gl.setRenderTarget(target);gl.render(world,camera)
  gl.setRenderTarget(null);gl.render(scene,ortho)
 }
 return {render,dispose(){target.dispose();target.depthTexture?.dispose();shader.dispose();quad.geometry.dispose()}}
}

export function lights(world){
 const sky=new T.HemisphereLight(0xf0f6ff,0x8693a8,1.13)
 const key=new T.DirectionalLight(0xffedd7,1.93)
 const rim=new T.DirectionalLight(0xc7e7ff,1.21)
 const fill=new T.DirectionalLight(0xc0d5ff,.46)
 key.castShadow=true;key.shadow.mapSize.set(2048,2048)
 key.shadow.bias=-.00017;key.shadow.normalBias=.008;key.shadow.radius=3
 world.add(sky,key,key.target,rim,fill,rim.target,fill.target)
 function adjust(d,style,shadow){
  const w=d.width/d.grid.size,h=d.height/d.grid.size
  const r=Math.max(3,Math.hypot(w,h)*.564),cfg=d.bench,phi=cfg.azimuth*RAD,power=cfg.power
  const set=(l,delta,y)=>l.position.set(Math.sin(phi+delta)*r*1.42,y*r,Math.cos(phi+delta)*r*1.42)
  const cam=key.shadow.camera
  key.castShadow=shadow
  set(key,0,2.08);set(rim,215*RAD,1.3);set(fill,116*RAD,.69)
  cam.near=.05;cam.far=r*6;cam.left=cam.bottom=-r;cam.right=cam.top=r
  cam.updateProjectionMatrix()
  key.intensity=power*1.94
  rim.intensity=power*(style==='clay'?.91:1.34)
  fill.intensity=power*.36
  sky.intensity=style==='clay'?1.01:1.33
 }
 return {adjust,key}
}
