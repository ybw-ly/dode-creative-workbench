'use strict'
// Y-up, meters, seconds. From cannon-es example patterns. See vendor/cannon-es.LICENSE.txt.
// The recording is animation data, no simulation library or JS in the output.
const C=require('cannon-es'), G=require('@gltf-transform/core')
const {stage}=require('./shapes.cjs'),{accessor}=require('./clip.cjs')
const vec=a=>new C.Vec3(...a), xaxis=[1,0,0],zaxis=[0,0,1]
const palette=['#348882','#eda759','#5294ae','#bd6041','#83b7a4']
function simulate(o,model){
 const {doc,scene,root,node,box,sphere,mesh,mat,createTrack}=stage(model)
 const world=new C.World({gravity:new C.Vec3(0,-o.gravity,0),allowSleep:false})
 const dt=1/120, link=[],forces=[],reports=[],h=o.power
 world.solver.iterations=24
 world.defaultContactMaterial.friction=o.friction
 world.defaultContactMaterial.restitution=o.restitution
 world.defaultContactMaterial.contactEquationStiffness=2e7
 world.defaultContactMaterial.contactEquationRelaxation=4
 let collisions=0
 world.addEventListener('beginContact',()=>collisions++)
 function body(name,shape,mass,p,m,custom){
  const b=new C.Body({mass,shape,position:vec(p),linearDamping:.04,angularDamping:.06})
  const n=custom||node(name,m,p)
  link.push({b,n,t:[],q:[]});world.addBody(b);return b
 }
 function rect(name,mass,p,size,c=palette[0]){return body(name,new C.Box(vec(size.map(v=>v/2))),mass,p,box(size,c))}
 function ball(name,mass,p,r,c=palette[3]){return body(name,new C.Sphere(r),mass,p,sphere(r,c))}
 function joint(a,b,pa,pb){
  const j=new C.PointToPointConstraint(a,vec(pa),b,vec(pb))
  j.collideConnected=false;world.addConstraint(j)
 }
 function line(a,b,len){world.addConstraint(new C.DistanceConstraint(a,b,len))}
 function marker(a,b,r,name,c){
  const n=node(name,box([r,1,r],c)),q=new C.Quaternion(),t=[],v=[],s=[]
  reports.push({n,t,q:v,s,update:()=>{
   const dir=b.position.vsub(a.position),l=dir.normalize()
   q.setFromVectors(new C.Vec3(0,1,0),dir)
   t.push(...a.position.vadd(b.position).scale(.5).toArray());s.push(1,l,1);v.push(...q.toArray())
  }})
 }
 const originalChildren=scene.listChildren().slice()
 const floor=new C.Body({mass:0,shape:new C.Plane()})
 floor.quaternion.setFromAxisAngle(vec(xaxis),-Math.PI/2);world.addBody(floor)
 if(o.ground)node('地面',box([10,.1,6],'#9eabaa'),[0,-.05,0])
 switch(o.preset){
 case 'bounce':{
   const b=ball('弹跳',1,[-1.5,3.3,.1],.43)
   b.velocity.set(1.8*h,.3*h,0); break
 }
 case 'friction':{
   const ramp=rect('斜面',0,[0,1.35,0],[6,.16,2.6],'#80705b')
   ramp.quaternion.setFromAxisAngle(vec(zaxis),-.4)
   const b=rect('滑块',1,[-2.1,2.87,0],[.65,.65,.65])
   b.quaternion.copy(ramp.quaternion);b.velocity.set(h*.9,-.38*h,0);break
 }
 case 'spring':{
   const a=ball('固定点',0,[0,4,0],.12,palette[1]),b=ball('配重',1,[1.5,1.2,0],.36)
   const spring=new C.Spring(a,b,{restLength:1.5,stiffness:17+20*h,damping:1})
   forces.push(()=>spring.applyForce());marker(a,b,.046,'弹性连接',palette[2]);break
 }
 case 'chain':{
   let a=ball('挂点',0,[0,4.5,0],.12,palette[1])
   for(let i=0;i<8;i++){
    let b=ball('链节'+(i+1),1,[(i+1)*.45,4.5,0],i===7?.23:.11,palette[i%3])
    line(a,b,.45);marker(a,b,.04,'拉索','#e09455');a=b
   }
   a.velocity.set(0,0,h*1.8);break
 }
 case 'hinge':{
   const a=rect('门框轴',0,[-1.16,1.26,0],[.16,2.52,.2],palette[1])
   const b=rect('门扇',3,[0,1.26,0],[2.16,2.4,.15])
   const j=new C.HingeConstraint(a,b,{pivotA:vec([.08,0,0]),pivotB:vec([-1.08,0,0]),axisA:vec([0,1,0]),axisB:vec([0,1,0]),collideConnected:false})
   world.addConstraint(j);b.applyImpulse(vec([0,0,-6*h]),vec([1,0,0]));b.angularDamping=.83;break
 }
 case 'tower':{
   for(let i=0;i<9;i++)for(let j=-1;j<2;j++){
    const x=.425*j
    rect('积木'+i+'-'+j,.48,[i%2?x:0,.154+i*.305,i%2?0:x],i%2?[.4,.3,1.25]:[1.25,.3,.4],palette[(i+j+2)%5])
   }
   const ball1=ball('撞击球',5,[-3.8,1.35,.12],.39,'#bc4929')
   ball1.velocity.set(10.7*h,1.7,0);break
 }
 case 'domino':{
   for(let i=0;i<15;i++){
    const b=rect('骨牌'+i,1,[-3.5+i*.48,.62,0],[.1,1.23,.72],palette[i%3])
    if(!i)b.angularVelocity.z=-3*h
   }
   break
 }
 case 'pile':{
   for(let i=0;i<24;i++){
    const b=rect('堆叠块'+i,.8,[((i%4)-1.5)*.72,1+Math.floor(i/4)*.84,(i%3-1)*.25],[.61,.61,.61],palette[i%5])
    b.angularVelocity.set(.5*h,Math.sin(i)*h,Math.cos(i)*h)
   }
   break
 }
 case 'cloth':{
   // Pin the top edge, solve horizontal, vertical and diagonal distance constraints.
   const u=10,v=8,stride=u+1,a=.32,points=[],pos=[],normal=[],faces=[],jointIds=[],weights=[]
   ball('障碍球',0,[0,2.05,-.4],.76,palette[1])
   for(let y=0;y<=v;y++)for(let x=0;x<=u;x++){
     const k=y*stride+x,p=[a*(x-u/2),4-a*y,.52],b=new C.Body({mass:y?.054:0,position:vec(p),shape:new C.Particle(),linearDamping:.4,collisionFilterGroup:2,collisionFilterMask:1})
     world.addBody(b)
     const n=node('布点'+k,null,p)
     link.push({b,n,t:[],q:[]});points.push(b)
     if(x)line(points[k-1],b,a)
     if(y)line(points[k-stride],b,a)
     if(x&&y){line(points[k-stride-1],b,a*Math.SQRT2);line(points[k-stride],points[k-1],a*Math.SQRT2)}
     pos.push(...p);normal.push(0,0,1);jointIds.push(k,0,0,0);weights.push(1,0,0,0)
     if(x<u&&y<v)faces.push(k,k+stride,k+1,k+1,k+stride,k+stride+1)
   }
   const cloth=mesh('布面',pos,normal,faces,mat(palette[0]).setDoubleSided(true))
   const prim=cloth.listPrimitives()[0]
   prim.setAttribute('JOINTS_0',doc.createAccessor().setType('VEC4').setArray(Uint16Array.from(jointIds)).setBuffer(root.listBuffers()[0]))
   prim.setAttribute('WEIGHTS_0',accessor(doc,'',weights,'VEC4'))
   const anchor=node('布料骨架'),skin=doc.createSkin('布料').setSkeleton(anchor)
   const matrices=[]
   for(const b of points){
    const n=link.find(e=>e.b===b).n
    anchor.addChild(n);skin.addJoint(n)
    const [x,y,z]=b.position.toArray()
    matrices.push(1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1)
   }
   skin.setInverseBindMatrices(accessor(doc,'',matrices,'MAT4'))
   node('风动布帘',cloth).setSkin(skin)
   forces.push(time=>{
    for(const b of points)if(b.mass)b.applyForce(vec([.065*h*Math.sin(time*3+b.position.x),0,-h*(.24+.26*Math.sin(time*4+b.position.x))]))
   });break
 }
 case 'ragdoll':{
   const torso=rect('躯干',2,[0,2.9,0],[.58,.9,.35])
   const head=ball('头',.7,[0,3.69,0],.28,palette[1])
   joint(torso,head,[0,.48,0],[0,-.31,0])
   for(const s of [-1,1]){
    const leg=rect('大腿'+s,1,[.17*s,2,0],[.25,.78,.29],palette[2])
    const shin=rect('小腿'+s,.6,[.17*s,1.16,0],[.22,.78,.23],palette[1])
    joint(torso,leg,[.17*s,-.46,0],[0,.44,0]);joint(leg,shin,[0,-.42,0],[0,.42,0])
    const arm=rect('上臂'+s,.6,[.69*s,3.22,0],[.66,.22,.23],palette[2])
    const fore=rect('前臂'+s,.5,[1.41*s,3.22,0],[.66,.2,.21],palette[1])
    joint(torso,arm,[.33*s,.32,0],[-.36*s,0,0]);joint(arm,fore,[.36*s,0,0],[-.36*s,0,0])
   }
   torso.applyImpulse(vec([5*h,0,-4*h]),vec([0,.2,0]));break
 }
 case 'object':{
   if(!model||root.listSkins().length||root.listAnimations().length||root.listScenes().length!==1)throw Error('物件碰撞需要一个静态、无骨架、单场景的 GLB')
   const {min,max}=G.getBounds(scene),size=max.map((v,i)=>v-min[i]),scale=1.4/Math.max(...size)
   if(!Number.isFinite(scale)||scale<1e-5||scale>10000)throw Error('物件包围盒无效')
   const parent=node('刚体'),center=doc.createNode('偏移').setTranslation(max.map((v,i)=>-(min[i]+v)*.5*scale)).setScale([scale,scale,scale])
   for(const child of originalChildren)center.addChild(child)
   parent.addChild(center)
   const b=body('抛落物件',new C.Box(vec(size.map(x=>Math.max(.04,x*scale/2)))),1,[-1,3.4,0],null,parent)
   b.velocity.set(1.8*h,0,0);b.angularVelocity.set(h,1.3*h,2.1*h);break
 }
 default:throw Error('没有这个模拟场景')
 }
 const count=Math.round(o.seconds*o.fps), time=Array.from({length:count+1},(_,i)=>i/o.fps)
 for(let i=0;i<=count;i++){
   if(i)for(let k=0;k<120/o.fps;k++){
     for(const f of forces)f(world.time);world.step(dt)
   }
   for(const e of link){e.t.push(...e.b.position.toArray());e.q.push(...e.b.quaternion.toArray())}
   for(const m of reports)m.update()
 }
 const animation=doc.createAnimation(o.preset)
 const input=accessor(doc,'',time,'SCALAR')
 for(const e of [...link,...reports]){
   const record=createTrack(e.n,animation,input)
   record('translation',e.t);record('rotation',e.q)
   if(e.s)record('scale',e.s)
 }
 if(!animation.listChannels().length)throw Error('条件下物体没有运动，请调整重力或强度')
 const metrics={engine:'cannon-es 0.20.0',preset:o.preset,objects:link.filter(e=>e.b.mass).length,contacts:collisions,frames:count+1,dt}
 animation.setExtras(metrics)
 return doc
}
module.exports={simulate}
