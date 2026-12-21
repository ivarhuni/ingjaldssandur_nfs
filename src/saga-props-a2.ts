import { fastNormals } from './fast-normals'
import * as T from 'three'
import { clamp } from './cutscene'
import { chalkCar, chalkDrawn } from './story-acting'
import { driverPortrait } from './driver-art'
import { chalk, motorSketch } from './kappalisti-board'
import { ladder, type Rung } from './kappalisti'
import { Parts, pivot } from './story-machinery-parts'
import type { VehicleModel } from './types'

// The things chapters 2 and 3 bring into the valley: what is alive on the
// Racers' List, Snagabrettið in the barn, a cone that travels first class, the
// hook with no bell on it, and one nibbled turnip. Metres, +z towards whoever
// looks at the thing.
const smooth=T.MathUtils.smoothstep
const wobble=(n:number)=>{const s=Math.sin(n*91.7)*4375.85;return s-Math.floor(s)}

/** A flat picture from an SVG. It stands there blank until the image is decoded, and in a test. */
export function picture(svg:string,width:number,height:number,name:string,colour=0xffffff) {
  const material=new T.MeshBasicMaterial({color:colour,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide})
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),material)
  mesh.name=name
  if(typeof Image!=='undefined')new T.TextureLoader().load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),map=>{
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    material.map=map
    material.opacity=1
    material.needsUpdate=true
  })
  return mesh
}
const svg=(w:number,h:number,body:string,scale=2)=>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w*scale}" height="${h*scale}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

// ---------- chalk ----------
/**
 * Aron's wobbly car as he draws it, stroke by stroke. The middle of the
 * drawing is the origin, as heroPose measures it, and his left is -x: a hand
 * that follows the 'chalk' act is always at the end of the line.
 */
export function chalkDrawing(width:number,hex=0xffa08a) {
  const quads=chalkCar.reduce((n,s)=>n+s.length*2,0), g=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(quads*12),3).setUsage(T.DynamicDrawUsage), index:number[]=[]
  for(let i=0;i<quads;i++)index.push(4*i,4*i+1,4*i+2,4*i+1,4*i+3,4*i+2)
  g.setAttribute('position',position)
  g.setIndex(index)
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({color:hex,transparent:true,opacity:.94,side:T.DoubleSide,depthWrite:false}))
  mesh.name='Kappalistinn · bíllinn hans Arons'
  mesh.frustumCulled=false
  return {mesh,draw(u:number) {
    let n=0
    for(const line of chalkDrawn(u))for(let i=0;i+1<line.length;i++) {
      const [ax,ay]=line[i], [bx,by]=line[i+1], length=Math.hypot(bx-ax,by-ay)
      if(length<1e-4)continue
      // Two pieces a line, each a little off: chalk skips on slate.
      for(const [p,q] of [[-.04,.52],[.5,1.04]]) {
        const w=.0135*(.8+.45*wobble(n*3.1)), nx=-(by-ay)/length*w, ny=(bx-ax)/length*w
        const at=(k:number,s:number)=>[-(ax+(bx-ax)*k+s*nx-.5)*width,(ay+(by-ay)*k+s*ny-.4)*width,.0006*(n%5)] as const
        ;[at(p,1),at(p,-1),at(q,1),at(q,-1)].forEach((v,k)=>position.setXYZ(4*n+k,...v))
        n++
      }
    }
    position.needsUpdate=true
    g.setDrawRange(0,6*n)
  }}
}

const frameArt=(hex:string)=>svg(500,190,`<path d="M14 18Q120 8 250 13T486 12Q492 90 485 176 330 184 200 178T13 180Q6 100 14 18Z" fill="#173a3a" stroke="${hex}" stroke-width="7"/>
  <path d="M22 26Q180 19 478 21" stroke="#fffbe4" stroke-width="2" opacity=".5" fill="none"/>
  <path d="M192 22Q188 96 193 172" stroke="${hex}" stroke-width="4" fill="none" opacity=".7"/>
  <path d="M206 150Q340 156 474 149" stroke="#fffbe4" stroke-width="3" fill="none" opacity=".55"/>`)
/**
 * One line of the Racers' List comes alive: a chalk frame swells out of the
 * slate, the portrait sits up in it, and the machine beside it does what its
 * driver is known for. Rung 8 stands on its back wheels, rung 6 slides, rung 2
 * goes sideways into a box. The root lies on the slate, +z out of it.
 */
export function livingRung(n:Rung,width=1) {
  const root=new T.Group(), high=width*.38, id=ladder[n].drivers[0]??'aron'
  root.name='Kappalistinn · lína '+n
  const card=picture(frameArt(chalk[n]),width,high,'Rammi')
  const face=picture(driverPortrait(id).replace('<svg ','<svg width="480" height="480" '),high*.86,high*.86,'Andlit')
  face.position.set(-width*.306,0,.012)
  // The wheels of the drawing stand on y 65 of its 130 by 72.
  const wide=width*.42, unit=wide/130
  const machine=new T.Group(), car=picture(svg(130,76,motorSketch(n),5),wide,wide*76/130,'Krítarbíll')
  car.position.set(0,(65-38)*unit,0)
  machine.add(car)
  const smear=picture(svg(130,40,`<g stroke="#fffbe4" fill="none" stroke-width="5" opacity=".8"><path d="M4 12Q40 4 70 14T126 10M10 26Q50 34 90 24T122 28"/></g>`,4),wide*.9,wide*.28,'Krítarför')
  const box=picture(svg(160,90,`<g stroke="#fff395" fill="none" stroke-width="6"><path d="M8 8h26M8 8v74M8 82h26M152 8h-26M152 8v74M152 82h-26"/></g>`,4),wide*1.16,wide*.65,'Stæði')
  root.add(card,smear,box,face,machine)
  smear.visible=n===6
  box.visible=n===2
  const floor=-high*.29, middle=width*.17
  box.position.set(middle,floor+wide*.25,.006)
  smear.position.set(middle,floor+.004,.007)
  root.visible=false
  return {root,frame(age:number,length=1.35) {
    const open=smooth(age,0,.14)*(1-smooth(age,length-.12,length))
    root.visible=open>.01
    if(!root.visible)return
    root.scale.setScalar(.72+.28*open+.05*Math.sin(Math.min(1,age/.22)*Math.PI))
    root.position.z=.01+.05*open
    for(const o of [card,face,car,smear,box])(o.material as T.MeshBasicMaterial).opacity=(o.material as T.MeshBasicMaterial).map?open:0
    // He sits up, looks out and nods at his own trick.
    face.position.y=.012*Math.sin(age*9)*(1-smooth(age,.7,1.2))+high*.02
    face.rotation.z=.09*Math.sin(age*7.4)
    const u=clamp(age/1.15)
    machine.rotation.z=0
    machine.scale.set(1,1,1)
    machine.position.set(middle,floor,.018)
    if(n===8) {
      // Up on the big back wheel, a paw at the air, and down with a bounce.
      const up=smooth(u,.12,.4)*(1-smooth(u,.72,.86)), a=up*(.62+.05*Math.sin(age*26)), back=(28-65)*unit
      machine.rotation.z=a
      machine.position.x+=back-back*Math.cos(a)+width*(.05*u-.02)
      machine.position.y+=-back*Math.sin(a)+.012*Math.abs(Math.sin(smooth(u,.84,1)*Math.PI))
    } else if(n===6) {
      const go=1-(1-u)**3
      machine.position.x+=width*(.24*go-.17)
      machine.rotation.z=-.2*Math.sin(u*Math.PI)
      machine.scale.x=1-.34*Math.sin(u*Math.PI)
      smear.scale.x=Math.max(.02,go)
      smear.position.x=middle-width*.17+width*.19*go
    } else {
      // Nose first, round on its own middle, and still inside the lines.
      const go=smooth(u,0,.62), spin=smooth(u,.3,.74)
      machine.position.x+=-width*.26*(1-go)
      machine.position.y+=wide*(.17*(1-go)+.05)
      machine.scale.x=Math.cos(Math.PI*spin)||.01
      machine.rotation.z=.16*Math.sin(spin*Math.PI)
      box.scale.setScalar(1+.07*smooth(u,.74,.8)*(1-smooth(u,.84,1)))
    }
  }}
}

// ---------- Snagabrettið ----------
// One picture for each machine on the farm. It hangs on its hook until the day
// it is wanted, and a small lamp over the hook says which one is out today.
export const hooks=['mower','rake','bale','wrap','digger','quad','plough','snowmobile','heli','feed'] as const
export type Hook=typeof hooks[number]
const inked=(d:string,w=7)=>`<path d="${d}" fill="none" stroke="#26343c" stroke-width="${w}"/>`
const wheel=(x:number,y:number,r:number)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#26343c"/><circle cx="${x}" cy="${y}" r="${r*.42}" fill="#ffe9b0"/>`
const pictures:Readonly<Record<Hook,readonly [ground:string,art:string]>>={
  mower:['#ff6b4a','<path d="M20 34h60l8 16H12z" fill="#fff4d2"/>'+wheel(28,56,9)+wheel(50,56,9)+wheel(72,56,9)+inked('M14 88q2-14 8-18M32 90q0-14 6-18M52 90q0-14 6-18M72 90q0-14 6-18',6)],
  rake:['#5fd0e8',inked('M84 12 42 54M22 44 62 84M22 44l-8 12M32 54l-8 12M42 64l-8 12M52 74l-8 12M62 84l-8 12')],
  bale:['#ffd24a','<circle cx="50" cy="54" r="32" fill="#f6e29a"/>'+inked('M50 54m-32 0a32 32 0 1 0 64 0a32 32 0 1 0-64 0M50 54m-19 0a19 19 0 1 1 38 0a13 13 0 1 1-26 0',5)],
  wrap:['#a6e29a','<ellipse cx="50" cy="56" rx="34" ry="27" fill="#fffdf2"/>'+inked('M18 48Q50 34 82 48M17 60Q50 48 83 60M24 73Q50 62 76 73',4)+inked('M50 10v18M38 20l12 10 12-10',6)],
  digger:['#ffb02e','<path d="M12 60h38v18H12zM16 40h22v20H16z" fill="#fff4d2"/>'+inked('M38 48 62 22 82 44M82 44l-12 16 18 6 6-14z',7)+wheel(22,82,8)+wheel(42,82,8)],
  quad:['#c79bff',inked('M22 58q10-22 30-18l14-14h14M52 40l24 18')+wheel(24,70,15)+wheel(76,70,15)],
  plough:['#7fb6ff','<path d="M10 72Q18 34 74 26l12 20Q40 48 34 78z" fill="#fff4d2"/>'+inked('M10 72Q18 34 74 26M34 78Q40 48 86 46',6)],
  snowmobile:['#f7f3e6',inked('M14 74h52l10-10M22 66l12-20h20l18 14M54 46l8-14h12M12 86h30M60 86q22 2 28-10')],
  heli:['#ff9ec2','<path d="M20 58q4-22 32-22 20 0 24 22l-10 12H30z" fill="#fff4d2"/>'+inked('M10 24h72M46 24v12M76 54l18-10v18M24 82h48M36 70v12M60 70v12',6)],
  feed:['#e6c08a',inked('M16 74h68M24 74V52M76 74V52')+'<path d="M20 52q30-34 60 0z" fill="#ffd24a"/>'+inked('M36 48l8-16M52 44l4-18M64 48l10-12',5)],
}
/** A disc that fades to nothing at its edge, for light on wood. */
function softRing(radius:number) {
  const g=new T.RingGeometry(0,radius,30,8), at=g.attributes.position, level:number[]=[]
  for(let i=0;i<at.count;i++) {
    const u=clamp((Math.hypot(at.getX(i),at.getY(i))-.15)/(radius-.15)), v=(1-u)**2.2
    level.push(v,v,v)
  }
  return g.setAttribute('color',new T.Float32BufferAttribute(level,3))
}
/** A painted board of hooks, 2.3 m by 1.24. Hang it with its back at z 0. */
export function snagabretti() {
  const root=new T.Group(), p=new Parts(), w=2.3, h=1.24
  root.name='Snagabrettið'
  for(let i=0;i<5;i++)p.box(i%2?0x2f7d74:0x2a7169,[w,h/5-.008,.045],[0,(i-2)*h/5,.03],.008)
  for(const s of [-1,1]) {
    p.box(0xf0d9a6,[.07,h+.1,.07],[s*(w/2+.02),0,.035],.014)
    p.box(0xf0d9a6,[w+.11,.07,.07],[0,s*(h/2+.02),.035],.014)
  }
  const step=w/5.15, at=(i:number)=>new T.Vector3((i%5-2)*step,i<5?.185:-.36,.06)
  hooks.forEach((_,i)=>{
    const {x,y}=at(i)
    p.bar(0xcfd6da,.011,[x,y+.185,.05],[x,y+.17,.125],7)
    p.bar(0xcfd6da,.011,[x,y+.17,.125],[x,y+.205,.14],7)
    p.box(0x8e5b34,[.13,.05,.03],[x,y+.2,.055],.008)
  })
  p.finish(root,'Snagabrettið · tré',new T.MeshLambertMaterial({vertexColors:true}))
  const tiles=new Map<Hook,{tile:T.Group,lamp:T.MeshBasicMaterial,halo:T.MeshBasicMaterial}>()
  const halo=softRing(.31), bulb=new T.SphereGeometry(.028,10,8), tile=new T.CylinderGeometry(.165,.165,.022,26).rotateX(Math.PI/2)
  hooks.forEach((id,i)=>{
    const [ground,art]=pictures[id], hang=new T.Group(), {x,y,z}=at(i)
    // It swings from the hook, so its pivot is up there.
    hang.position.set(x,y+.17,z+.07)
    const disc=new T.Mesh(tile,new T.MeshLambertMaterial({color:0xf4e8c8}))
    disc.position.y=-.185
    const face=picture(svg(100,100,`<circle cx="50" cy="50" r="48" fill="${ground}"/><circle cx="50" cy="50" r="44" fill="none" stroke="#fff4d2" stroke-width="3"/>
      <g transform="translate(13 13) scale(.74)" stroke-linecap="round" stroke-linejoin="round">${art}</g>`,3),.32,.32,'Spjald · '+id)
    face.position.set(0,-.185,.0125)
    const glow=new T.MeshBasicMaterial({color:0xffc56a,vertexColors:true,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
    const ring=new T.Mesh(halo,glow)
    ring.position.set(0,-.185,-.004)
    hang.add(ring,disc,face)
    const lamp=new T.MeshBasicMaterial({color:0x4a3a22,toneMapped:false}), light=new T.Mesh(bulb,lamp)
    light.position.set(x,y+.262,.072)
    root.add(hang,light)
    tiles.set(id,{tile:hang,lamp,halo:glow})
  })
  const cold=new T.Color(0x4a3a22), hot=new T.Color(0xfff0b8)
  return {root,
    /** One badge at a time: 0 dark, 1 lit. It swings a little when it wakes. */
    light(id:Hook,level:number,age=9) {
      const one=tiles.get(id)!
      one.lamp.color.lerpColors(cold,hot,clamp(level))
      one.halo.opacity=.8*clamp(level)
      one.tile.rotation.z=.16*Math.exp(-2.1*age)*Math.sin(age*9)*clamp(level)
      one.tile.scale.setScalar(1+.12*clamp(level)*Math.exp(-3*age)*Math.abs(Math.cos(age*8))+.05*clamp(level))
    }}
}

// ---------- the road and the trail ----------
/** An orange cone, .72 m tall, its base at the origin. */
export function trafficCone() {
  const root=new T.Group(), p=new Parts()
  root.name='Keila'
  p.box(0x20262c,[.44,.045,.44],[0,.0225,0],.016)
  const ring=(hex:number,y0:number,y1:number,r0:number,r1:number)=>p.add(hex,new T.CylinderGeometry(r1,r0,y1-y0,18).translate(0,(y0+y1)/2,0))
  ring(0xff5a1c,.045,.25,.165,.123);ring(0xfdfbf2,.25,.38,.123,.096);ring(0xff5a1c,.38,.5,.096,.071);ring(0xfdfbf2,.5,.58,.071,.055);ring(0xff5a1c,.58,.72,.055,.027)
  p.finish(root,'Keila · plast',new T.MeshLambertMaterial({vertexColors:true}))
  return root
}
/** The cone on the tip of the roadworks digger, like a party hat. It rides with the bucket for as long as the machines are there. */
export function partyHat(world:T.Object3D) {
  const bucket=world.getObjectByName('Digging bucket and five teeth')
  if(!bucket?.parent)return
  const cone=trafficCone()
  cone.name='Keilan á skóflunni'
  // On the heel of the bucket, which is the top of it while it is curled up.
  cone.position.set(0,.05,-.34)
  cone.rotation.set(-.62,.4,.16)
  cone.scale.setScalar(1.15)
  bucket.parent.add(cone)
  return cone
}

/**
 * Jói afi in the cab of the road crew touches the peak of his hard hat. The
 * crew's bodies are one mesh each, so the vertices of his outer arm are bent
 * from the shoulder and the elbow. 0 is his hand where the crew keeps it.
 */
export function capSalute(joi:T.Object3D) {
  const mesh=joi.getObjectByName('Hi-vis and hard hat'), s=Math.sign(joi.position.x)||1
  if(!(mesh instanceof T.Mesh))return ()=>{}
  const g=mesh.geometry as T.BufferGeometry, at=g.attributes.position as T.BufferAttribute, normal=g.attributes.normal as T.BufferAttribute
  const V=(x:number,y:number,z:number)=>new T.Vector3(x*s,y,z)
  const shoulder=V(.2,.54,.06), elbow=V(.25,.36,-.06), wrist=V(.17,.36,-.3), peak=V(.135,.885,-.135)
  const upper=shoulder.distanceTo(elbow), lower=elbow.distanceTo(wrist), v=new T.Vector3(), w=new T.Vector3()
  // Arms end the body, each a sleeve, a forearm and a hand, and the neck after them.
  const bar=new T.CylinderGeometry(1,1,1,10).attributes.position.count, hand=new T.SphereGeometry(1,16,10).attributes.position.count
  const arm=2*bar+hand, start=at.count-bar-arm*(s>0?1:2)
  const bones=[{first:start,count:bar,from:shoulder,to:elbow},{first:start+bar,count:bar+hand,from:elbow,to:wrist}].map(({first,count,from,to})=>
    ({from,way:to.clone().sub(from).normalize(),points:Array.from({length:count},(_,i)=>({i:first+i,p:v.fromBufferAttribute(at,first+i).clone().sub(from),n:w.fromBufferAttribute(normal,first+i).clone()}))}))
  // Not the body this was measured on: leave him alone.
  if(start<0||bones[0].points.some(({p})=>p.length()>.3))return ()=>{}
  const q=new T.Quaternion(), reach=new T.Vector3(), pole=new T.Vector3(), joint=new T.Vector3(), out=elbow.clone().sub(shoulder), up=V(.5,.1,.02), way=new T.Vector3()
  let was=0
  return (k:number)=>{
    if(k===was)return
    was=k
    reach.lerpVectors(wrist,peak,k)
    // The hand swings out in front of him on the way, not through his beard.
    reach.z-=.1*Math.sin(Math.PI*k);reach.x+=.05*s*Math.sin(Math.PI*k)
    way.copy(reach).sub(shoulder)
    const d=Math.min(way.length(),(upper+lower)*.998), along=(upper*upper-lower*lower+d*d)/(2*d)
    way.normalize()
    pole.lerpVectors(out,up,k)
    pole.addScaledVector(way,-pole.dot(way)).normalize()
    joint.copy(shoulder).addScaledVector(way,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)))
    reach.copy(shoulder).addScaledVector(way,d)
    bones.forEach((bone,n)=>{
      const a=n?joint:shoulder, b=n?reach:joint
      q.setFromUnitVectors(bone.way,v.copy(b).sub(a).normalize())
      for(const {i,p,n:face} of bone.points) {
        v.copy(p).applyQuaternion(q).add(a)
        at.setXYZ(i,v.x,v.y,v.z)
        w.copy(face).applyQuaternion(q)
        normal.setXYZ(i,w.x,w.y,w.z)
      }
    })
    at.needsUpdate=normal.needsUpdate=true
  }
}

/** Kolla's mark in soft ground: two slim drops, 5 cm long, the points ahead. */
export function hoofprints(steps:readonly {x:number,z:number,yaw:number}[],ground:(x:number,z:number)=>number,hex=0x2b1d12,size=1.45) {
  const half=new T.Shape()
  half.moveTo(.006,-.026);half.quadraticCurveTo(.024,-.024,.022,-.002);half.quadraticCurveTo(.018,.02,.005,.03);half.quadraticCurveTo(.002,.004,.006,-.026)
  const one=new T.ShapeGeometry(half,5).rotateX(-Math.PI/2).rotateY(Math.PI), g=one.attributes.position
  const corners=[...one.index!.array], v:number[]=[], index:number[]=[], p=new T.Vector3(), up=new T.Vector3(0,1,0)
  steps.forEach(({x,z,yaw},n)=>{
    // Trotting feet land either side of the line.
    const s=(n%2?1:-1)*.1, cx=x+s*Math.cos(yaw), cz=z-s*Math.sin(yaw)
    for(const m of [1,-1]) {
      const from=v.length/3
      for(let i=0;i<g.count;i++) {
        p.fromBufferAttribute(g,i).multiplyScalar(size)
        p.x*=m
        p.applyAxisAngle(up,yaw)
        const px=cx+p.x, pz=cz+p.z
        v.push(px,ground(px,pz)+.022,pz)
      }
      for(let i=0;i<corners.length;i+=3)index.push(...(m>0?[0,1,2]:[0,2,1]).map(k=>from+corners[i+k]))
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:hex,transparent:true,opacity:.72,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}))
  mesh.name='Klaufför'
  mesh.renderOrder=1
  return mesh
}
/** Prints from one place to another, at a trot. Yaw as the cast has it: 0 faces +z. */
export function trail(from:readonly [number,number],to:readonly [number,number],stride=.42,sway=.12) {
  const dx=to[0]-from[0], dz=to[1]-from[1], n=Math.max(1,Math.round(Math.hypot(dx,dz)/stride)), yaw=Math.atan2(dx,dz)
  return Array.from({length:n+1},(_,i)=>{
    const u=i/n, off=sway*Math.sin(u*5+1)
    return {x:from[0]+dx*u+off*Math.cos(yaw),z:from[1]+dz*u-off*Math.sin(yaw),yaw}
  })
}
/** The last post of the bell trail: a hook that is still swinging and nothing on it. */
export function emptyHook() {
  const root=new T.Group(), p=new Parts()
  root.name='Tómur krókur'
  p.bar(0x8d6440,.062,[0,-.4,0],[0,1.62,0],9,.055)
  p.bar(0xa67a4f,.056,[0,1.6,0],[0,1.66,0],9,.02)
  p.box(0x8d6440,[.07,.075,.52],[0,1.42,.2],.012)
  p.bar(0x8d6440,.026,[0,1.12,.04],[0,1.39,.33],6)
  // The coral ribbon the bells of the trail are tied with, loose at one end.
  p.box(0xff5b43,[.085,.04,.07],[0,1.44,.41],.008)
  p.finish(root,'Tómur krókur · staur',new T.MeshLambertMaterial({vertexColors:true}))
  const swing=pivot(root,'Krókur',0,1.385,.41), q=new Parts()
  q.bar(0xd8dfe3,.0085,[0,0,0],[0,-.13,0],6)
  const bend=Array.from({length:9},(_,i)=>{const a=-Math.PI/2+i*Math.PI*1.25/8;return [0,-.185+.055*Math.sin(-a),.055*Math.cos(a)] as [number,number,number]})
  q.pipe(0xd8dfe3,.0095,[[0,-.12,0],...bend],22)
  q.finish(swing,'Krókur · stál',new T.MeshStandardMaterial({vertexColors:true,metalness:.6,roughness:.32}))
  const ribbon=new Parts()
  ribbon.box(0xff5b43,[.032,.2,.004],[.03,-.1,.012],.001)
  ribbon.box(0xe8472f,[.03,.13,.004],[-.034,-.07,.01],.001)
  ribbon.finish(swing,'Krókur · borði',new T.MeshLambertMaterial({vertexColors:true}))
  return {root,frame(age:number) {
    const a=.62*Math.exp(-age*.22)
    swing.rotation.x=a*Math.sin(age*4.6)
    swing.rotation.z=.4*a*Math.sin(age*3.7+1)
  }}
}

// ---------- Una's patch ----------
const bites=[...([[.104,.062,.052,.062],[.112,-.004,.078,.05]] as const),
  // Teeth: a row across each bite, close together.
  ...Array.from({length:9},(_,i)=>{const a=.35+i*.42;return [.098+.012*Math.cos(a*1.7),.034+.066*Math.cos(a),.072-.052*Math.sin(a)*(i%2?.9:1.02),.017] as const})]
export function turnip(k=1,bitten=false) {
  const root=new T.Group(), p=new Parts()
  root.name=bitten?'Nörtuð rófa':'Rófa'
  const skin=new T.SphereGeometry(.115*k,...bitten?[96,72] as const:[18,14] as const).scale(1,.88,1), at=skin.attributes.position, colour:number[]=[], c=new T.Color()
  const purple=new T.Color(0x9c3f86), cream=new T.Color(0xf6ead2), flesh=new T.Color(0xfff6d8), rind=new T.Color(0xe6cfa0), v=new T.Vector3()
  for(let i=0;i<at.count;i++) {
    v.fromBufferAttribute(at,i)
    c.lerpColors(cream,purple,bitten?smooth(v.y/k,-.055,-.015):smooth(v.y/k,-.02,.05))
    if(bitten) {
      // Two bites out of one shoulder, hollow like the inside of a spoon, and
      // along their edges the marks of small teeth.
      const full=v.length(), ray=v.clone().divideScalar(full)
      let left=full
      for(const [bx,by,bz,r] of bites) {
        const along=(ray.x*bx+ray.y*by+ray.z*bz)*k, inside=along*along-((bx*bx+by*by+bz*bz)-r*r)*k*k
        if(along>0&&inside>0)left=Math.min(left,along-Math.sqrt(inside))
      }
      if(left<full-.0005*k) {
        c.lerpColors(rind,flesh,smooth((full-left)/k,.001,.006))
        v.copy(ray).multiplyScalar(left)
      }
      at.setXYZ(i,v.x,v.y,v.z)
    }
    colour.push(c.r,c.g,c.b)
  }
  skin.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  fastNormals(skin)
  const ball=new T.Mesh(skin,new T.MeshLambertMaterial({vertexColors:true}))
  ball.name='Rófa · hnýði'
  root.add(ball)
  p.bar(0xf6ead2,.016*k,[0,-.09*k,0],[.012*k,-.19*k,.006*k],7,.003*k)
  for(let i=0;i<5;i++) {
    const a=i*1.257+.3, r=.1*k, stub=bitten&&i<3?.34:1
    // A whole stalk ends inside its leaf.
    const tip=stub===1?[(.095*Math.cos(a)+.022*Math.sin(a))*k,.19*k,(.095*Math.sin(a)-.022*Math.cos(a))*k] as const
      :[r*.5*Math.cos(a)*stub,(.09+.11*stub)*k,r*.5*Math.sin(a)*stub] as const
    p.bar(0x7fb04c,.011*k,[0,.085*k,0],[...tip],6,.008*k)
    if(stub===1)p.add(0x4f9a3c,new T.SphereGeometry(1,8,6).scale(.028*k,.082*k,.012*k).rotateX(.35).rotateY(-a).translate(r*.95*Math.cos(a),.25*k,r*.95*Math.sin(a)))
  }
  p.finish(root,'Rófa · kál',new T.MeshLambertMaterial({vertexColors:true}))
  return root
}
/** A row of six in dark soil along x, their shoulders showing. Number three has been tasted. */
export function turnipRow(ground:(x:number,z:number)=>number,at:{x:number,z:number,yaw:number},count=6) {
  const root=new T.Group(), g=new T.BufferGeometry(), v:number[]=[], colour:number[]=[], index:number[]=[]
  root.name='Rófugarðurinn hennar Unu'
  const c=Math.cos(at.yaw), s=Math.sin(at.yaw), point=(x:number,z:number)=>({x:at.x+c*x+s*z,z:at.z-s*x+c*z})
  const long=count*.42+.5, nx=36, nz=8, dark=new T.Color(0x3a2618), light=new T.Color(0x6a4a30), mix=new T.Color()
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++) {
    const x=(i/nx-.5)*long, z=(j/nz-.5)*.86, w=point(x,z), edge=smooth(Math.abs(x),long/2-.12,long/2), side=Math.abs(z)/.43
    v.push(w.x,ground(w.x,w.z)+.02+.13*Math.cos(side*Math.PI/2)*(1-edge)+.016*wobble(i*7+j),w.z)
    mix.lerpColors(dark,light,.25+.6*wobble(i*3+j*11))
    colour.push(mix.r,mix.g,mix.b)
    if(i&&j) {const k=j*(nx+1)+i;index.push(k-nx-2,k-1,k,k,k-nx-1,k-nx-2)}
  }
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  g.setIndex(index)
  fastNormals(g)
  const soil=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}))
  soil.name='Moldarbeð'
  root.add(soil)
  for(let i=0;i<count;i++) {
    const one=turnip(.95+.2*wobble(i),i===2), w=point((i-(count-1)/2)*.42,.02)
    one.position.set(w.x,ground(w.x,w.z)+(i===2?.2:.15),w.z)
    one.rotation.set(i===2?.25:.06*wobble(i+3),at.yaw+(i===2?-.5:i*1.7),i===2?-.4:0)
    root.add(one)
  }
  return root
}

// ---------- Mummi's workshop ----------
/**
 * Mummi's green Legacy with a workshop where the luggage goes: spanners in a
 * row on the inside of the lid, a red chest of drawers and a tray of lamps that
 * come up out of the boot as it opens. Hang nothing yourself: it is added to
 * the car's own root and rides with it. `snow` caps the roof and the lid.
 */
export function bootWorkshop(model:VehicleModel,snow=false) {
  const root=new T.Group(), p=new Parts(), metal=()=>new T.MeshStandardMaterial({vertexColors:true,metalness:.25,roughness:.5})
  root.name='Verkstæðið í skottinu'
  const deck=.905, hinge=1.63, back=2.27, half=.6, paint=0x127459
  // The hole in the deck: a dark well with a pale rubber lip.
  p.box(0x0a0e10,[half*2,.02,back-hinge],[0,deck,(back+hinge)/2],.006)
  for(const s of [-1,1])p.box(0x23292d,[.035,.035,back-hinge+.03],[s*half,deck+.012,(back+hinge)/2],.01)
  p.box(0x23292d,[half*2+.03,.035,.035],[0,deck+.012,back],.01)
  p.finish(root,'Verkstæðið · brúnin',metal())
  const lid=pivot(root,'Skottlok',0,deck+.03,hinge), q=new Parts(), long=back-hinge
  // Shut it lies along the deck; open it stands up and a little forward.
  q.box(paint,[half*2+.04,.035,long],[0,.02,long/2],.014)
  q.box(0xe9dcb8,[half*2-.06,.012,long-.07],[0,-.004,long/2],.004)
  for(let i=0;i<7;i++) {
    const x=-.48+i*.16, reach=.36-.028*i
    q.bar(0xb9c4cb,.0115,[x,-.022,long/2-reach/2],[x,-.022,long/2+reach/2],6)
    for(const s of [-1,1])q.add(0xb9c4cb,new T.TorusGeometry(.025,.0105,6,12).translate(x,0,0).rotateX(Math.PI/2).translate(0,-.022,long/2+s*(reach/2+.02)))
  }
  q.finish(lid,'Skottlok · lyklar',new T.MeshStandardMaterial({vertexColors:true,metalness:.3,roughness:.42}))
  if(snow) {
    const cap=new Parts()
    cap.box(0xf2f7ff,[half*2-.02,.075,long-.05],[0,.068,long/2],.035)
    cap.finish(lid,'Snjór á skottloki',new T.MeshLambertMaterial({vertexColors:true}))
    const roof=new Parts()
    roof.box(0xf2f7ff,[1.08,.12,.98],[0,1.395,.3],.055)
    roof.oval(0xffffff,[.46,.075,.4],[.04,1.45,.26])
    roof.finish(root,'Snjór á þaki',new T.MeshLambertMaterial({vertexColors:true}))
  }
  // What comes up out of the well.
  const bench=pivot(root,'Verkfæri',0,0,0), r=new Parts()
  r.box(0xc9241f,[.56,.4,.34],[-.27,deck+.2,hinge+.36],.014)
  for(let i=0;i<4;i++) {
    const out=i===2?.11:0
    r.box(0xe23a30,[.51,.078,.03+out],[-.27,deck+.065+i*.096,hinge+.54+out/2],.006)
    r.box(0xd9dee2,[.18,.013,.02],[-.27,deck+.073+i*.096,hinge+.565+out],.004)
  }
  r.box(0x3f6f9a,[.1,.08,.17],[-.38,deck+.44,hinge+.36],.012);r.box(0x3f6f9a,[.11,.07,.04],[-.38,deck+.51,hinge+.43],.008);r.box(0x3f6f9a,[.11,.07,.04],[-.38,deck+.51,hinge+.34],.008)
  // Six lamps in a tray for eggs, each in its own nest.
  r.box(0xb79b76,[.5,.06,.36],[.3,deck+.2,hinge+.38],.02)
  r.box(0x59626a,[.52,.17,.38],[.3,deck+.085,hinge+.38],.01)
  const bulbs=[0xf2c24b,0x5fc4ff,0x59c96b,0x9d7cff,0xffa31a,0xe8452f]
  for(let i=0;i<6;i++)r.bar(0xaab4ba,.034,[.14+.16*(i%3),deck+.22,hinge+.29+.18*Math.floor(i/3)],[.14+.16*(i%3),deck+.265,hinge+.29+.18*Math.floor(i/3)],12)
  for(let i=0;i<4;i++)r.add(0xff7a14,new T.TorusGeometry(.09,.011,6,20).rotateX(Math.PI/2).translate(-.12,deck+.415+i*.02,hinge+.33))
  r.finish(bench,'Verkfæri · skúffur og krani',metal())
  const glass=new Parts()
  bulbs.forEach((hex,i)=>glass.oval(hex,[.052,.06,.052],[.14+.16*(i%3),deck+.31,hinge+.29+.18*Math.floor(i/3)]))
  glass.finish(bench,'Eggjabakki · perur',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const lamp=new T.Mesh(new T.SphereGeometry(.05,12,10),new T.MeshBasicMaterial({color:0xffe9b8,toneMapped:false}))
  lamp.name='Vinnuljós'
  lamp.position.set(.02,-.07,long-.07)
  lid.add(lamp)
  model.root.add(root)
  return {root,lid,lamp,
    /** Where its light falls, in the car's own frame. */
    glow:new T.Vector3(0,deck+.5,hinge+.42),
    /** 0 shut, 1 open. */
    open(k:number) {
      const u=clamp(k), over=u+.07*Math.sin(u*Math.PI)*(u>.5?1:0)
      lid.rotation.x=-1.72*over
      bench.position.y=-.46*(1-smooth(u,.35,1))
      bench.visible=u>.3
      lamp.visible=u>.2
    }}
}
