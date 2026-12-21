import * as T from 'three'
import { Parts, pivot, type Point, dark, rubber, steel, ivory, tau, yellow } from './story-machinery-parts'
import { paintPlateFace, plateNames, plateStyle } from './plates'

export const orange=0xf4700d, ink=0x202833, worn=0x627482, charcoal=0x3e4854
export const sides=[-1,1]
export const ease=T.MathUtils.smoothstep

// One transparent draw for the belly, continuous shoes and individual
// ground contacts. This remains visible when projected shadows are disabled.
export function contactShade(parent:T.Group,centre:number,length:number,patches:[number,number,number,number][]) {
  const points:number[]=[],colors:number[]=[],indices:number[]=[]
  function patch(x:number,z:number,w:number,d:number,ink:number) {
    const offset=points.length/3,n=14
    for(const r of [.52,.833,1])for(let i=0;i<n;i++){
      const a=tau*i/n,c=Math.cos(a),s=Math.sin(a)
      points.push(x+w*r*Math.sign(c)*Math.sqrt(Math.abs(c)),.029,z+d*r*Math.sign(s)*Math.sqrt(Math.abs(s)))
      colors.push(.006,.009,.014,r===1?0:r===.52?ink:ink*.42)
    }
    for(let i=1;i<n-1;i++)indices.push(offset,offset+i+1,offset+i)
    for(let j=0;j<2;j++)for(let i=0;i<n;i++){
      const a=offset+j*n+i,b=offset+j*n+(i+1)%n
      indices.push(a,b,b+n,a,b+n,a+n)
    }
  }
  patch(0,centre,1.48,length*.58,.61)
  for(const [x,z,w,d] of patches) {
    patch(x,z,w,d,.87)
    if(x)patch(-x,z,w,d,.87)
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  const shade=new T.Mesh(geometry,new T.MeshBasicMaterial({
    transparent:true,vertexColors:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
  }))
  shade.name='Machine contact patches'
  parent.add(shade)
}

// Where the crew sits: the cab's frame and size, in its parent's space.
export type Cab={parent:T.Group,x:number,base:number,z:number,width:number,length:number,height:number}
// Clear tinted glass, so the pair inside can be seen from every camera.
export const cabGlass=()=>new T.MeshPhysicalMaterial({vertexColors:true,roughness:.06,metalness:0,
  transparent:true,opacity:.3,depthWrite:false,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.4})

// Black pillars above the beltline frame one continuous windscreen. A
// second, pale diagonal reflection crosses the side glazing only.
export function cabin(parent:T.Group, shell:Parts, x:number, base:number, z:number,
  width:number, length:number, height:number, color:number, owner?:T.Group) {
  if(owner)owner.userData.cab={parent,x,base,z,width,length,height} satisfies Cab
  const a=length*.5, w=width*.5, low=base+height*.22, top=base+height
  const front=z-a, back=z+a, rake=Math.min(.21,a*.24)
  const first=front+rake,last=back-.062
  const glass=new Parts()
  glass.profile(0x8fc4dc,width-.052,x,[[front,low],[first,top],[last,top],[back,low]],.015)
  const span=top-low
  // A light sky band sits under the visor, with a dark edge under the sill.
  for(const [edge,offset] of [[back,-.062],[front,rake]]) {
    const frontSign=edge===front?-1:1
    const slope=-Math.atan(offset/span)
    glass.box(0x2c5a72,[width-.086,span*.12,.013],
      [x,low+span*.812,edge+offset*.812+frontSign*.014],0,-slope)
    shell.box(dark,[width+.086,.086,.077],[x,low+.014,edge])
    shell.box(worn,[width-.12,.023,.024],[x,low+.067,edge+frontSign*.052])
  }
  for(const s of sides) {
    const side=x+s*w
    glass.profile(0xd6eef6,.008,side,[[first+.013,top-.067],[z+.07,top-.067],[z-.02,top-height*.16],[front+.12,top-height*.16]],0)
    shell.bar(dark,.065,[side,low,front],[side,top,first],7)
    shell.bar(dark,.07,[side,low,back],[side,top,last],7)
    shell.bar(ink,.038,[side,low,z+.17],[side,top,z+.17],6)
    shell.box(dark,[.091,.08,length],[side,low+.027,z])
    shell.box(steel,[.04,.047,.17],[side+s*.023,low-.122,z+.108])
    shell.bar(dark,.023,[side,top-.11,first],[side+s*.205,top-.22,front+.04])
    shell.box(rubber,[.135,.248,.083],[side+s*.205,top-.29,front+.043],.032)
    shell.box(steel,[.112,.21,.011],[side+s*.205,top-.29,front+.087])
    shell.box(ink,[.237,.119,.101],[x+s*w*.67,top+.083,first-.034],.02)
    shell.box(ivory,[.183,.072,.022],[x+s*w*.67,top+.083,first-.09])
    // The orange footrail makes the outline clear from behind.
    shell.bar(color,.021,[side+s*.057,low-.07,back-.04],[side+s*.057,top-.15,last-.08])
    shell.box(orange,[.123,.062,.024],[x+s*w*.78,top+.065,last+.061])
  }
  glass.finish(parent,'Polarised cab windows',cabGlass()).renderOrder=2
  // A dark floor, seat backs and a dash so the open cab reads as a cab.
  shell.box(dark,[width-.12,.05,length-.14],[x,low-.02,z])
  shell.box(ink,[width*.86,.16,.2],[x,low+.02,front+.18])
  shell.box(0x2a3440,[width*.84,.42,.09],[x,low+.36,back-.14],.03)
  shell.box(ink,[width+.05,.082,length+.025],[x,base+.041,z],.027)
  shell.box(color,[width,low-base-.024,length],[x,(base+low)/2+.027,z],.051)
  shell.box(dark,[width+.13,.075,last-first+.23],[x,top-.018,z+rake*.5-.037],.03)
  shell.box(color,[width+.11,.098,last-first+.204],[x,top+.04,z+rake*.5-.037],.039)
  shell.box(ink,[width*.59,.06,length*.42],[x,top+.107,z+.05],.015)
  for(const s of [-1,1]) {
    const p=s<0?front:back, dz=s<0?rake:-.062
    shell.bar(ink,.019,[x+w*.15,low+.02,p+s*.06],[x-w*.49,low+.48,p+dz*.48/span+s*.05])
    shell.bar(ink,.026,[x-w*.72,low+.216,p+dz*.216/span+s*.062],[x-w*.22,low+.78,p+dz*.78/span+s*.062])
  }
  const bx=x+w*.83, bz=back-.21
  shell.bar(ink,.113,[bx,top+.07,bz],[bx,top+.18,bz])
  const lamp=new T.Mesh(new T.CylinderGeometry(.071,.092,.159,12),new T.MeshBasicMaterial({color:0xffa600,toneMapped:false}))
  lamp.name='Rotating amber beacon'
  lamp.position.set(bx,top+.25,bz)
  parent.add(lamp)
  return (time:number,active=true)=>{
    // Flash bright at the two mirror angles without an extra scene light.
    // A parked machine's beacon glows dimly.
    if(active)lamp.material.color.setRGB(1,.225+.61*Math.cos(time*4.74)**12,.012)
    else lamp.material.color.setRGB(.55,.16,.01)
  }
}

// The two tippers use the same personalised plate and finish as the
// driver's roadworks seat. The rear lettering travels with the tailboard.
export function truckPlates(front:T.Group,gate:T.Group) {
  if(typeof document==='undefined')return
  const face=document.createElement('canvas')
  paintPlateFace(face,plateNames.rover,plateStyle('rover'))
  const map=new T.CanvasTexture(face)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const rear=new T.Mesh(new T.PlaneGeometry(.862,.216),new T.MeshBasicMaterial({map,toneMapped:false}))
  rear.name='Tailboard number plate'
  rear.position.set(0,-.317,.155)
  gate.add(rear)
  const nose=rear.clone()
  nose.name='Front number plate'
  nose.position.set(0,.817,-3.809)
  nose.rotation.y=Math.PI
  front.add(nose)
}

export function guards(g:Parts, x:number, y:number, z:number, size=.48, direction=1) {
  for(const s of sides) {
    g.box(ink,[size+.115,.247,.074],[s*x,y,z],.023)
    g.box(0xe13623,[size,.175,.03],[s*x,y,z+direction*.046])
    for(let i=-1;i<=1;i++)g.add(0xffedca,new T.BoxGeometry(.061,.192,.013)
      .rotateZ(-.52*s).translate(s*x+i*size*.33,y,z+direction*.066))
  }
}

export function stairs(g:Parts,x:number,base:number,z:number,height:number){
  for(const s of sides) {
    for(const end of sides)g.bar(ink,.032,[s*x,base,z+end*.255],[s*x,base+height,z+end*.255],7)
    for(let i=0;i<4;i++)g.box(i===0?yellow:steel,[.18,.06,.543],[s*x,base+height*i/3,z])
  }
}

export function stack(g:Parts,x:number,base:number,z:number,height:number) {
  g.bar(ink,.081,[x,base,z],[x,base+height,z],12)
  g.bar(worn,.12,[x,base+.18,z],[x,base+height*.7,z],12)
  g.bar(dark,.088,[x,base+height-.011,z],[x,base+height+.14,z+.125])
  for(let i=0;i<4;i++)g.bar(ink,.122,[x,base+.241+i*.1,z],[x,base+.26+i*.1,z],12)
}

// Both rear wheels turn around a single axle. Steerable front wheels each
// have an independent kingpin but share all of the same tread geometry.
export function axle(parent:T.Group,g:Parts,z:number,x:number,r:number,width:number,steers:boolean,color=yellow) {
  g.bar(dark,.118,[-x,r,z],[x,r,z])
  const hub=pivot(parent,'Axle',0,r,z)
  const faces=new Parts()
  faces.bar(rubber,r*.94,[-width*.48,0,0],[width*.48,0,0],24)
  faces.bar(ink,r*.825,[-width*.5,0,0],[width*.5,0,0],24)
  for(let i=0;i<20;i++) {
    const a=i*tau/20
    for(const s of sides)faces.add(i%2?0x272933:0x30343b,
      new T.BoxGeometry(width*.515,r*.119,r*.184).rotateY(.29*s)
        .translate(width*.247*s,r*.94,0).rotateX(a))
  }
  for(const s of sides) {
    const edge=width*.5*s
    faces.bar(color,r*.58,[edge,0,0],[edge+s*.028,0,0],24)
    faces.bar(worn,r*.431,[edge+s*.028,0,0],[edge+s*.041,0,0],20)
    faces.bar(color,r*.277,[edge+s*.041,0,0],[edge+s*.094,0,0],16)
    faces.bar(ink,r*.121,[edge+s*.094,0,0],[edge+s*.119,0,0],12)
    for(let i=0;i<8;i++) {
      const a=tau*i/8,y=r*.35*Math.cos(a),z=r*.35*Math.sin(a)
      faces.bar(steel,.029,[edge+s*.037,y,z],[edge+s*.063,y,z],6)
    }
  }
  const wheel=faces.finish(hub,'Block tread')
  const wheels=sides.map((s,i)=>{
    const knuckle=pivot(hub,'Kingpin',x*s,0,0)
    const tire=i?wheel.clone():wheel
    knuckle.add(tire)
    return {knuckle,tire}
  })
  return (distance:number,steer:number)=>{
    for(const {knuckle,tire} of wheels) {
      tire.rotation.x=-distance/r
      if(steers)knuckle.rotation.y=-steer*.36
    }
  }
}

// Straight runs and semicircular returns share one continuous pitch. The
// visible lower plates move backwards at ground speed, even when reversing.
export function tracks(parent:T.Group,g:Parts,x:number,half:number,width:number,color:number) {
  const r=.413,y=r+.052,n=48,run=half*2,loop=run*2+tau*r
  const transform=new T.Matrix4()
  const belt=new T.InstancedMesh(new T.BoxGeometry(width,.097,loop/n*.865),
    new T.MeshStandardMaterial({color:0x394251,roughness:.78,metalness:.38}),2*n)
  belt.name='Crawler shoes'
  belt.instanceMatrix.setUsage(T.DynamicDrawUsage)
  belt.boundingSphere=new T.Sphere(new T.Vector3(0,y,0),half+1.28)
  parent.add(belt)
  for(const s of sides) {
    const xc=x*s
    g.box(ink,[width*.9,.79,run],[xc,y,0],.045)
    g.box(color,[width*.97,.13,run-.19],[xc,.667,0])
    for(let i=0;i<7;i++){
      const big=i===0||i===6,rz=half*(i/3-1),rad=big?r-.02:.177,ry=big?y:.254
      const edge=xc+s*width*.5
      g.bar(ink,rad,[xc-s*width*.46,ry,rz],[edge,ry,rz],18)
      g.bar(big?color:worn,rad*.79,[edge,ry,rz],[edge+s*.025,ry,rz],16)
      g.bar(charcoal,rad*.5,[edge+s*.025,ry,rz],[edge+s*.055,ry,rz],14)
      g.bar(steel,rad*.22,[edge+s*.055,ry,rz],[edge+s*.068,ry,rz],10)
    }
  }
  let last=0, differential=0
  return (distance:number,steer:number)=>{
    differential=(differential+(distance-last)*steer*.16)%loop
    last=distance
    for(let i=0;i<2*n;i++) {
      const side=i<n?-1:1
      const u=T.MathUtils.euclideanModulo(distance-side*differential+i*loop/n,loop)
      const top=u>=loop/2,t=top?u-loop*.5:u
      const a=Math.max(0,t-run)/r
      const dz=t<=run?t:run+Math.sin(a)*r,dy=r*Math.cos(a)
      transform.makeRotationX(top?Math.PI-a:-a).setPosition(x*side,y+(top?dy:-dy),-half+(top?run-dz:dz))
      belt.setMatrixAt(i,transform)
    }
    belt.instanceMatrix.needsUpdate=true
  }
}

// Each hydraulic ram has its own moving anchor, described in that panel's
// local frame. Piston length is resolved after joint angles are applied.
export function ram(parent:T.Group,base:Point,target:T.Group,tip:Point,r=.065) {
  const arm=pivot(parent,'Hydraulic cylinder',...base)
  const pieces=new Parts()
  pieces.bar(steel,r*.61,[0,0,0],[0,1,0])
  pieces.bar(ink,r,[0,0,0],[0,.53,0])
  pieces.bar(orange,r*1.12,[0,.48,0],[0,.532,0])
  pieces.finish(arm,'Piston')
  const to=new T.Vector3(),up=new T.Vector3(0,1,0)
  return ()=>{
    to.set(...tip).applyQuaternion(target.quaternion).add(target.position).sub(arm.position)
    arm.scale.y=to.length()
    arm.quaternion.setFromUnitVectors(up,to.normalize())
  }
}
