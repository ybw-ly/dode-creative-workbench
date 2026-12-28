/* Scene-independent pose math for the catalogue of measured mating planes.
   Coordinates are grid units, with Y up and a clockwise yaw. */
export const rounded=x=>Math.round(x*1000)/1000
export function dimensions(model,pose){
  if(!model||!pose||!(model.width>0)||!(pose.w>0))return null
  const k=pose.w/model.width,s=model.size
  const out={x:s.x*k*(pose.sx??1),y:s.y*k*(pose.sy??1),z:s.z*k*(pose.sz??1)}
  return Object.values(out).every(x=>Number.isFinite(x)&&x>0)?out:null
}
export function seat(join,parent,child,pose,bounds){
  if(!join||join.face!=='x+'||join.front!=='z+'||pose.tilt||pose.roll)return
  if(![pose.sx,pose.sy,pose.sz].every(x=>x===1))return
  const p=dimensions(parent,pose)
  if(!p||!(child.size.y>0&&child.width>0))return
  // A changed orientation or pivot invalidates the measured rear plane.
  if(Math.abs(child.anchor.z-join.centerZ)>.0002)return
  const distance=child.anchor.z-join.backPlane
  if(!(distance>0&&distance<=child.size.z/2&&join.inset>=0))return
  const w=rounded(p.y*child.width/child.size.y)
  const offset=p.x/2+distance*w/child.width-join.inset
  const angle=pose.yaw*Math.PI/180
  const at={x:rounded(pose.x+Math.cos(angle)*offset),y:pose.y,z:rounded(pose.z+Math.sin(angle)*offset),w,yaw:rounded(pose.yaw-90)}
  if(!Object.values(at).every(Number.isFinite)||w<=0)return
  const d=dimensions(child,at)
  if(!d||Math.abs(d.y-p.y)>.002)return
  if(bounds){
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
    if(Math.abs(at.x)+(c*d.z+s*d.x)/2>bounds.x||Math.abs(at.z)+(s*d.z+c*d.x)/2>bounds.z)return
  }
  return at
}

