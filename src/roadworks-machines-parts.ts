import * as T from 'three'
import { door, ink, lamp, ladder, workSeat } from './machine-details'
import { cabGlass } from './machine-finish'
import { Machined as Parts, workWheel } from './machine-parts'
import { pivot, type Point, dark, steel, ivory, tau, yellow } from './story-machinery-parts'
import { paintPlateFace, plateNames, plateStyle } from './plates'

export { ink }
export const orange=0xf4700d, worn=0x627482, charcoal=0x3e4854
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
// A cab that protects whoever sits in it: tube pillars, a raised roof with
// lamps, doors with a gap and a handle, one pane all round, a seat and levers.
export function cabin(parent:T.Group, shell:Parts, x:number, base:number, z:number,
  width:number, length:number, height:number, color:number, owner?:T.Group) {
  if(owner)owner.userData.cab={parent,x,base,z,width,length,height} satisfies Cab
  const a=length*.5, w=width*.5, low=base+height*.22, top=base+height
  const front=z-a, back=z+a, rake=Math.min(.21,a*.24)
  const first=front+rake,last=back-.062
  const span=top-low, lean=rake/span
  // One prism of glass behind the pillars. It mirrors the sky and lets the crew be seen.
  const glass=new Parts(0)
  glass.profile(0xffffff,width-.052,x,[[front+.012,low],[first+.012,top-.01],[last-.012,top-.01],[back-.012,low]],.008)
  glass.finish(parent,'Polarised cab windows',cabGlass()).renderOrder=2

  // Below the glass: a pressed sill, corner posts and a door on each side.
  shell.box(ink,[width+.05,.082,length+.025],[x,base+.041,z],.02)
  shell.box(color,[width,low-base-.024,length],[x,(base+low)/2+.027,z],.040)
  for(const s of sides) {
    const side=x+s*w
    door(shell,color,side,s,[base+.10,low-.018],[front+.10,z+.15])
    shell.box(ink,[.05,.035,length-.05],[side,low+.012,z],.010)
    shell.bar(ink,.040,[side,low,front],[side,top,first],14)
    shell.bar(ink,.040,[side,low,back],[side,top,last],14)
    shell.bar(ink,.021,[side,low,z+.17],[side,top,z+.17],10)
    // Rubber round the door's window, and the bar to climb in by.
    shell.box(0x131722,[.012,.018,z+.13-first],[side+s*.006,top-.075,(first+z+.13)/2],.004)
    shell.pipe(yellow,.015,[[side+s*.012,low+.10,z+.215],[side+s*.062,low+.14,z+.215],[side+s*.062,top-.30,z+.215],[side+s*.012,top-.26,z+.215]],16)
    // The mirror hangs on two arms.
    const mx=side+s*.235, mz=front+.02
    for(const d of [0,.20])shell.bar(ink,.009,[side,top-.16-d,first-.02-lean*(.1+d)],[mx,top-.24-d*.6,mz],9)
    shell.box(ink,[.150,.270,.050],[mx,top-.32,mz],.022)
    shell.box(0xdce8ef,[.122,.236,.008],[mx,top-.32,mz+.027],.003)
    lamp(shell,[x+s*w*.68,top+.075,first-.105],-1,.060)
    lamp(shell,[x+s*w*.74,top+.075,last+.075],1,.050)
  }
  // Frames above and below the front and back panes.
  for(const [edge,offset] of [[back,-.062],[front,rake]]) {
    const out=edge===front?-1:1
    shell.box(ink,[width+.03,.040,.050],[x,low+.012,edge],.010)
    shell.box(ink,[width+.03,.050,.050],[x,top-.030,edge+offset],.012)
    // Wiper: a motor, a thin arm and a blade that lies on the pane.
    const at=(across:number,up:number):Point=>[x+across,low+up,edge+offset*up/span+out*.022]
    shell.bar(ink,.024,[x+w*.10,low+.03,edge],[x+w*.10,low+.03,edge+out*.035],12)
    shell.bar(ink,.006,at(w*.10,.03),at(-w*.36,span*.56),7)
    shell.bar(0x131722,.008,at(-w*.62,span*.24),at(-w*.13,span*.86),7)
  }
  // Roof: a deep pressing with a gutter, two ribs and a peak over the windscreen.
  const mid=(first+last)/2, roof=last-first
  shell.box(0x141c26,[width-.02,.030,roof],[x,top-.010,mid],.008)
  shell.box(ink,[width+.10,.036,roof+.20],[x,top+.016,mid-.02],.012)
  shell.box(color,[width+.08,.115,roof+.17],[x,top+.082,mid-.02],.048)
  for(const s of sides)shell.box(color,[width*.20,.022,roof*.72],[x+s*width*.22,top+.142,mid],.010)
  shell.profile(ink,width+.02,x,[[first-.05,top+.055],[first-.21,top-.030],[first-.21,top-.052],[first-.04,top+.010]],.004)

  // Inside: a mat, a console under the windscreen, a wheel, a screen and the seat.
  shell.box(0x131722,[width-.12,.03,length-.14],[x,low-.04,z],.008)
  shell.box(ink,[width*.80,.13,.16],[x,low+.03,front+.16],.035)
  shell.bar(ink,.022,[x,low-.03,front+.30],[x,low+.20,front+.36],12)
  shell.add(0x141c26,new T.TorusGeometry(.150,.013,8,34).rotateX(-1.18).translate(x,low+.215,front+.372))
  shell.bar(ink,.034,[x,low+.196,front+.360],[x,low+.226,front+.376],14)
  shell.box(0x141c26,[.018,.15,.20],[x+w*.70,low+.27,front+.32],.006)
  shell.box(0x2c5a72,[.006,.125,.17],[x+w*.70-.011,low+.27,front+.32],.002)
  // Two sit here (roadworks-crew.ts): a seat each, levers on the outer arm rest.
  const room=Math.min(.24,width*.27)
  for(const s of sides)workSeat(shell,x+s*room,base+.36,z+length*.12,Math.min(.42,room*1.72),s)

  const bx=x+w*.72, bz=back-.24
  shell.bar(ink,.080,[bx,top+.12,bz],[bx,top+.175,bz],22)
  const lampShade=new T.Mesh(new T.LatheGeometry([[.074,-.07],[.074,.035],[.062,.066],[.034,.084],[0,.088]].map(([r,y])=>new T.Vector2(r,y)),22),
    new T.MeshBasicMaterial({color:0xffa600,toneMapped:false}))
  lampShade.name='Rotating amber beacon'
  lampShade.position.set(bx,top+.245,bz)
  parent.add(lampShade)
  return (time:number,active=true)=>{
    // Flash bright at the two mirror angles without an extra scene light.
    // A parked machine's beacon glows dimly.
    if(active)lampShade.material.color.setRGB(1,.225+.61*Math.cos(time*4.74)**12,.012)
    else lampShade.material.color.setRGB(.55,.16,.01)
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

// Red and white boards on a black plate, with a reflector's rim.
export function guards(g:Parts, x:number, y:number, z:number, size=.48, direction=1) {
  for(const s of sides) {
    g.box(ink,[size+.075,.225,.030],[s*x,y,z],.008)
    g.box(0xe13623,[size,.175,.014],[s*x,y,z+direction*.020],.003)
    for(let i=-1;i<=1;i++)g.add(0xffedca,new T.BoxGeometry(.061,.192,.006)
      .rotateZ(-.52*s).translate(s*x+i*size*.33,y,z+direction*.028))
    for(const d of sides)g.bar(steel,.010,[s*x+d*(size/2+.018),y,z+direction*.012],[s*x+d*(size/2+.018),y,z+direction*.024],6)
  }
}

export function stairs(g:Parts,x:number,base:number,z:number,height:number){
  for(const s of sides)ladder(g,s*x,base,base+height,z,.50,4,s)
}

// The silencer in its perforated guard, a pipe and a flap that never quite shuts.
export function stack(g:Parts,x:number,base:number,z:number,height:number) {
  const top=base+height
  g.bar(ink,.115,[x,base+.10,z],[x,base+height*.66,z],24)
  for(const t of [.10,.66])g.bar(worn,.122,[x,base+(t<.5?.10:height*.66)-.018,z],[x,base+(t<.5?.10:height*.66)+.018,z],24)
  for(let i=0;i<14;i++){
    const a=tau*i/14
    g.box(worn,[.012,height*.66-.16,.026],[x+.128*Math.cos(a),base+.05+height*.33,z+.128*Math.sin(a)],.003)
  }
  g.bar(worn,.052,[x,base,z],[x,top-.03,z],18)
  g.pipe(steel,.054,[[x,top-.05,z],[x,top+.03,z+.012],[x,top+.10,z+.07],[x,top+.13,z+.13]],10)
  g.box(ink,[.11,.008,.11],[x,top+.165,z+.115],.002,-.75)
}

// Both rear wheels turn around a single axle. Steerable front wheels each
// have an independent kingpin but share all of the same tread geometry.
export function axle(parent:T.Group,g:Parts,z:number,x:number,r:number,width:number,steers:boolean,color=yellow) {
  // A cast banjo with its nose ahead, and the brake drums.
  g.bar(charcoal,r*.13,[-x,r,z],[x,r,z],20)
  g.oval(charcoal,[r*.34,r*.34,r*.32],[0,r,z])
  g.bar(charcoal,r*.17,[0,r,z],[0,r+.02,z-r*.56],18,r*.12)
  for(const s of sides)g.bar(charcoal,r*.28,[s*(x-width*.62),r,z],[s*(x-width*.30),r,z],24,r*.34)
  const hub=pivot(parent,'Axle',0,r,z)
  const faces=new Parts(.8)
  workWheel(faces,r,width,color)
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
  const r=.413,y=r+.052,n=48,run=half*2,loop=run*2+tau*r,pitch=loop/n
  const transform=new T.Matrix4()
  // One shoe: a rolled plate with three grousers, four bolts, and the two links of the chain behind it.
  const plate=new Parts(1.1), holder=new T.Group()
  plate.box(worn,[width,.026,pitch*.93],[0,.006,0],.006)
  for(const d of [-.40,-.02,.36])plate.add(worn,new T.BoxGeometry(width-.02,.052,.020).translate(0,-.022,d*pitch))
  for(const s of sides) {
    plate.box(charcoal,[.045,.075,pitch*1.05],[s*.085,.052,0],.012)
    plate.add(steel,new T.CylinderGeometry(.022,.022,.09,10).rotateZ(Math.PI/2).translate(s*.085,.056,pitch*.46))
  }
  const pattern=plate.finish(holder,'Shoe').geometry
  const shoe=pattern.attributes.bake as T.BufferAttribute, height=pattern.attributes.above as T.BufferAttribute
  for(let i=0;i<shoe.count;i++) {
    // The links lie in the dark between the wheels. All of it has been in the mud.
    shoe.setX(i,pattern.attributes.position.getY(i)>.024?.34:.86)
    height.setX(i,.62)
  }
  holder.clear()
  parent.add(holder)
  const belt=new T.InstancedMesh(pattern,plate.coat(parent),2*n)
  parent.remove(holder)
  belt.name='Crawler shoes'
  belt.instanceMatrix.setUsage(T.DynamicDrawUsage)
  belt.boundingSphere=new T.Sphere(new T.Vector3(0,y,0),half+1.28)
  parent.add(belt)
  for(const s of sides) {
    const xc=x*s, face=xc+s*width*.30
    // The frame is a welded box that sheds mud; its outside carries the paint.
    g.profile(ink,width*.44,xc,[[-half+.20,.30],[-half+.16,.60],[-half+.42,.71],[half-.42,.71],[half-.16,.60],[half-.20,.30]],.014)
    g.profile(color,.030,face-s*.02,[[-half+.34,.34],[-half+.31,.58],[-half+.46,.665],[half-.46,.665],[half-.31,.58],[half-.34,.34]],.008)
    g.box(ink,[.020,.09,run*.42],[face+s*.002,.50,0],.008)
    for(let i=-3;i<=3;i++)g.bar(steel,.014,[face,.385,i*half*.16],[face+s*.012,.385,i*half*.16],6)
    // Sprocket with teeth behind, idler with its fork ahead.
    for(const end of sides) {
      const rz=end*half, big=end>0
      g.bar(ink,r-.075,[xc-s*.055,y,rz],[xc+s*.055,y,rz],36)
      if(big)for(let i=0;i<19;i++) {
        const t=tau*i/19
        g.add(worn,new T.BoxGeometry(.045,.070,.052).translate(0,r-.055,0).rotateX(t).translate(xc,y,rz))
      } else g.bar(worn,r-.035,[xc-s*.028,y,rz],[xc+s*.028,y,rz],40)
      g.bar(color,r*.62,[xc+s*.050,y,rz],[xc+s*(width*.30),y,rz],32,r*.54)
      g.bar(charcoal,r*.34,[xc+s*(width*.30),y,rz],[xc+s*(width*.40),y,rz],26,r*.28)
      for(let i=0;i<8;i++) {
        const t=tau*i/8
        g.bar(steel,.016,[xc+s*width*.296,y+r*.44*Math.cos(t),rz+r*.44*Math.sin(t)],[xc+s*(width*.296+.016),y+r*.44*Math.cos(t),rz+r*.44*Math.sin(t)],6)
      }
      if(!big)g.box(ink,[width*.50,.10,.30],[xc,y,rz+.30],.02)
    }
    for(let i=0;i<7;i++) {
      const rz=(half-.40)*(i/3-1)
      g.bar(charcoal,.135,[xc-s*.13,.216,rz],[xc+s*.13,.216,rz],22)
      for(const d of sides)g.bar(worn,.160,[xc+d*.115,.216,rz],[xc+d*.145,.216,rz],22)
      g.bar(steel,.045,[xc-s*.20,.216,rz],[xc+s*.20,.216,rz],12)
    }
    for(const d of sides)g.bar(charcoal,.085,[xc-s*.10,.80,d*half*.36],[xc+s*.10,.80,d*half*.36],18)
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
// local frame. The barrel keeps its length, and the bright rod runs in and out
// of it once joint angles are applied.
export function ram(parent:T.Group,base:Point,target:T.Group,tip:Point,r=.065) {
  const arm=pivot(parent,'Hydraulic cylinder',...base)
  const barrel=new Parts(), rod=new Parts()
  const to=new T.Vector3(),up=new T.Vector3(0,1,0)
  const reach=()=>to.set(...tip).applyQuaternion(target.quaternion).add(target.position).sub(arm.position).length()
  const long=reach()*.56
  barrel.bar(ink,r,[0,r*.3,0],[0,long,0],22)
  barrel.bar(orange,r*1.13,[0,long-r*.95,0],[0,long+.006,0],22)
  barrel.bar(ink,r*1.12,[0,r*.3,0],[0,r*1.0,0],22)
  barrel.bar(ink,r*1.15,[-r*1.1,0,0],[r*1.1,0,0],20)
  // Oil goes in at both ends, through a steel pipe along the barrel.
  barrel.pipe(steel,r*.16,[[r*.9,r*1.5,0],[r*1.38,r*1.7,0],[r*1.38,long*.5,0],[r*1.38,long-r*1.7,0],[r*.9,long-r*1.4,0]],14)
  for(const t of [.33,.70])barrel.box(ink,[r*.55,r*.34,r*.5],[r*1.18,long*t,0],.004)
  for(let i=0;i<8;i++)barrel.bar(steel,r*.12,[r*.86*Math.cos(tau*i/8),long,r*.86*Math.sin(tau*i/8)],[r*.86*Math.cos(tau*i/8),long+r*.22,r*.86*Math.sin(tau*i/8)],6)
  rod.bar(0xdce8ef,r*.58,[0,0,0],[0,.96,0],20)
  barrel.finish(arm,'Cylinder')
  const piston=rod.finish(arm,'Piston')
  const eye=new Parts()
  eye.bar(ink,r*1.0,[-r*1.05,0,0],[r*1.05,0,0],20)
  eye.bar(ink,r*.72,[0,-r*1.5,0],[0,-r*.4,0],18,r*.62)
  const end=eye.finish(arm,'Rod eye')
  return ()=>{
    const length=reach()
    end.position.y=length
    piston.position.y=long*.55
    piston.scale.y=(length-long*.55)/.96
    arm.quaternion.setFromUnitVectors(up,to.normalize())
  }
}
