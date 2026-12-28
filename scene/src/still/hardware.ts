import * as T from 'three'
import {vec,showPart,safePaint,unit,local,clip,own,carrierFrame,sizes} from './assembly'
import {motions} from './motions'
// Instanced local solids. No topology or thumbnails are stored in the scene document.
const forms={
 bar:new T.BoxGeometry(1,1,1),
 round:new T.CylinderGeometry(1,1,1,22),
 head:new T.CylinderGeometry(.83,1,1,8)
}
const basis=k=>unit(k)
const spin=axis=>axis==='X'?new T.Quaternion().setFromAxisAngle(unit('Z'),-Math.PI/2):axis==='Z'?new T.Quaternion().setFromAxisAngle(unit('X'),Math.PI/2):new T.Quaternion()
const surface=(p,slot)=>safePaint(p.palette[slot]||slot)
export function gear(d,stock,mats,lone=''){
 const parts=[]
 if(lone||!d.parts.some(q=>q.device))return parts
 for(const q of d.parts){
  if(!q.device||q.device.off||!q.parent||!own(motions,q.device.rig)||!showPart(d.parts,q))continue
  const host=d.parts.find(x=>x.id===q.parent),ref=stock.get(host),mobile=stock.get(q)
  if(!ref||!mobile)continue
  const tag=q.device.rig,spec=motions[tag]
  if(spec.hinge&&(q.kind!=='hinge'||spec.hinge!==q.axis)||spec.slide&&(q.kind!=='slide'||spec.slide!==q.axis))continue
  const mesh=(name,base,pos,dim,rot,form,slot)=>{
   const matrix=base.clone().multiply(new T.Matrix4().compose(pos,rot,dim))
   parts.push({id:q.id,name,geo:forms[form],matrix,slot:surface(q,slot)})
  }
  const pin=(name,base,pos,axis,r,length,slot='steel',form='round')=>mesh(name,base,pos,vec([r,Math.max(.00001,length),r]),spin(axis),form,slot)
  const block=(name,base,pos,dim,slot='iron')=>mesh(name,base,pos,dim,new T.Quaternion(),'bar',slot)
  const hostScale=q.atScale?sizes(mats.get(q.parent)):vec([1,1,1])
  const size=ref.box.getSize(new T.Vector3()).multiply(hostScale).min(mobile.box.getSize(new T.Vector3()).multiply(vec(q.s)))
  const gain=clip(Number(q.device.gauge)||1,.45,1.7)
  const anchor=carrierFrame(mats.get(q.parent),q).multiply(local({...q,value:0,s:[1,1,1]}))
  if(spec.hinge){
   const axis=q.axis,A=basis(axis),B=basis(tag==='lid'?'Y':tag==='wing'?'X':'Z'),C=tag==='lid'?basis('Z'):tag==='door'?basis('X'):basis('Y').multiplyScalar(tag==='wing'?-1:1)
   const sizeAt=v=>Math.abs(size.dot(v))
   const w=sizeAt(A)*.59,r=Math.max(.0002,Math.min(w*.076,sizeAt(B)*.27,sizeAt(C)*.12))*gain
   const gap=clip(Number(q.device.gap)||0,-2,2)
   const root=anchor.multiply(new T.Matrix4().makeTranslation(...q.origin))
   const moving=root.clone().multiply(new T.Matrix4().makeRotationAxis(A,q.value*Math.PI/180))
   const pt=(a,b,c)=>A.clone().multiplyScalar(a).addScaledVector(B,b).addScaledVector(C,c)
   const dim=(a,b,c)=>{const s=pt(a,b,c);return s.set(Math.abs(s.x),Math.abs(s.y),Math.abs(s.z))}
   pin('贯穿轴销',root,pt(0,0,0),axis,r*.62,w*1.13,'brass')
   pin('活动轴套',moving,pt(0,0,0),axis,r,w*.434,'steel')
   block('活动舌片',moving,pt(0,r*1.49,r*.48),dim(w*.39,2.67*r,1.8*r),'iron')
   block('舌片底脚',moving,pt(0,r*.59,1.73*r),dim(w*.33,r,2.4*r),'iron')
   for(const t of [-1,1]){
    const a=t*w*.365
    pin('固定轴套',root,pt(a,0,0),axis,r*1.015,w*.257,'iron')
    pin('锁圈',root,pt(t*w*.51,0,0),axis,r*1.04,w*.028,'brass')
    pin('销帽',root,pt(t*w*.55,0,0),axis,r*.77,w*.055,'steel','head')
    block('固定支座',root,pt(a,-r*1.95-gap/2,r*.6),dim(w*.248,3.4*r+Math.max(0,gap),2.3*r),'iron')
    const cap=tag==='lid'?'Z':tag==='door'?'X':'Y'
    pin('座螺栓',root,pt(a,-r*2.59-gap,-r*.65),cap,r*.52,r*.31,'steel','head')
    pin('舌片螺栓',moving,pt(w*t*.105,r*1.89,-r*.49),cap,r*.44,r*.22,'brass','head')
   }
  }else if(tag==='drawer'&&q.device.pocket&&q.source==='tray'&&host.source==='sleeve'){
   // The tray, shoes and handle travel together. Rails are part of the sleeve.
   const moving=mats.get(q.id),frame=new T.Matrix4().extractRotation(moving)
   frame.setPosition(new T.Vector3().setFromMatrixPosition(moving))
   const half=mobile.box.getSize(new T.Vector3()).multiply(vec(q.s)).multiplyScalar(.5)
   const center=mobile.box.getCenter(new T.Vector3()).multiply(vec(q.s))
   const {x:w,y:h,z:t}=hostScale
   const lip=center.z+half.z,mid=center.y-half.y
   const grip=.077*w,lever=.014*t*gain
   const pt=(x,y,z)=>vec([x,y,z])
   block('托盘滑座',frame,pt(center.x,mid-.00097*h,center.z),pt(.2604*w,.00208*h,1.975*half.z),'iron')
   block('抽屉前板',frame,pt(center.x,mid+.0325*h,lip+.004*t),pt(.279*w,.196*h,.008*t),'steel')
   const at=mid+.0325*h
   for(const u of [-1,1]){
    const a=center.x+u*grip*.5
    pin('拉手支脚',frame,pt(a,at,lip+.0076*t+lever/2),'Z',.0047*Math.min(w,h)*gain,lever+.001*t,'iron')
    pin('嵌头',frame,pt(a,at,lip+.0083*t),'Z',.007*Math.min(w,h)*gain,.0025*t,'brass')
   }
   pin('横拉手',frame,pt(center.x,at,lip+.0076*t+lever),'X',.0048*Math.min(h,t,w)*gain,grip*1.2,'brass')
  }else{
   const axis=q.axis,V=basis(axis),flat=axis==='Y'
   const face=mobile.box.getCenter(new T.Vector3()).multiply(vec(q.s))
   face[axis.toLowerCase()]=mobile.box.min[axis.toLowerCase()]*q.s[flat?1:2]
   face.addScaledVector(V,q.value/100)
   const length=q.value/100+(Number(q.device.gap)||0)
   const r=Math.max(.0003,Math.min(size.x,flat?size.z:size.y))*(flat?.153:.071)*gain
   for(const u of (flat?[0]:[-.255,.255])){
    const joint=(l)=>face.clone().addScaledVector(V,l).addScaledVector(unit('X'),u*size.x)
    const L=Math.max(0,length)
    pin('下法兰',anchor,joint(-length+r*.06),axis,r*1.43,r*.44,'iron')
    pin('上法兰',anchor,joint(-r*.04),axis,r*1.24,r*.33,'iron')
    if(L>r*.16){
     pin('导套',anchor,joint(-L*.71),axis,r,L*.59+r*.1,'iron')
     pin('收口环',anchor,joint(-L*.43),axis,r*1.07,Math.min(L*.14,r*.32),'brass')
     pin('滑杆',anchor,joint(-L*.226),axis,r*.674,L*.47,'steel')
    }
   }
  }
 }
 return parts
}
export function gearTriangles(d,stock,mats){
 return gear(d,stock,mats).reduce((n,a)=>n+a.geo.index.count/3,0)
}
