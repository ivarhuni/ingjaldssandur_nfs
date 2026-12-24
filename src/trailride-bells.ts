import * as T from 'three'
import { Glows } from './cutscenes/night-lights'
import { wrappedRoll } from './farm-bales'
import { FarmKit, type Frame } from './farm-kit'
import type { FieldContext } from './field'
import { shrub } from './shrub-models'
import { Parts, dark, yellow } from './story-machinery-parts'
import type { TrailDrive } from './trailride-drive'

// Langamma's bells hang where the wind left them: on a fence post, a hay bale,
// a gate, the wall of the fold and a rowan, each with a small warm light. A
// bell swings when the quad comes, rings as it passes and lands in the rack
// behind the seat, where it stays all the way home.

const gold=0xffcf30, timber=0xc9c4b0
/** Size of a bell out there, and in the rack. */
const wide=.42, packed=.14
/** Seconds from the hook into the rack, and how far off a bell feels the quad come. */
const flight=.75, near=34

function bell(hook:T.Group) {
  const parts=new Parts()
  parts.add(yellow,new T.TorusGeometry(.26,.075,7,20).translate(0,-.26,0))
  parts.bar(gold,.78,[0,-1.46,0],[0,-.57,0],32,.5)
  parts.bar(dark,.774,[0,-1.44,0],[0,-1.326,0],32,.744)
  parts.add(gold,new T.TorusGeometry(.8,.087,8,32).rotateX(-Math.PI/2).translate(0,-1.47,0))
  parts.oval(gold,[.51,.28,.51],[0,-.58,0])
  parts.oval(yellow,[.2,.22,.2],[0,-1.62,0])
  return parts.finish(hook,'Bjalla',new T.MeshStandardMaterial({
    vertexColors:true,roughness:.47,metalness:.24,emissive:0x6c4206,
  }))
}

/** A berry tree from the valley's own models, in the plain light of a field. */
function rowan(p:Frame) {
  const {geometry:from}=shrub('rowan',0),tint=from.getAttribute('tint'),n=from.getAttribute('normal')
  const geometry=new T.BufferGeometry(),count=tint.count
  const colour=new Float32Array(count*3),normal=new Float32Array(count*3),c=new T.Color()
  for(let i=0;i<count;i++) {
    c.setRGB(tint.getX(i),tint.getY(i),tint.getZ(i),T.SRGBColorSpace)
    c.toArray(colour,i*3)
    normal.set([n.getX(i),n.getY(i),n.getZ(i)],i*3)
  }
  geometry.setAttribute('position',from.getAttribute('position'))
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3))
  geometry.setAttribute('color',new T.BufferAttribute(colour,3))
  geometry.setIndex(from.index)
  const tree=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  tree.name='Reynir'
  tree.position.copy(p.origin)
  tree.rotation.y=p.yaw
  tree.scale.setScalar(1.25)
  p.kit.add(tree)
  p.shade(2.6,2.6,.5,'oval')
}

type Hook=readonly [x:number,y:number,z:number]
const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
export function post(p:Frame,h:number,w=.13) {
  p.shape('post',timber,0,h/2-.2,0,w,h+.4,w)
  p.shade(.6,.5,.5)
  return p
}
export function rail(a:Frame,b:Frame,h:number,to=h,colour=timber,thick=.03) {
  const p=a.point(0,h,0),q=b.point(0,to,0)
  a.kit.world.beam(colour,[p.x,p.y,p.z],[q.x,q.y,q.z],thick)
}
// Each stands beside the way: z runs along it towards whoever comes, x away
// from it. m is -1 where the way has them on its other side. Every one gives
// back the hook its bell is on.
const hosts:readonly ((f:Frame,m:1|-1)=>Hook)[]=[
  (f,m)=>{
    let last:Frame|undefined
    for(const z of [6.4,3.2,0,-3.2,-6.4]) {
      const p=post(f.ground(0,z),z?1.2:2.05,z?.13:.17)
      if(last)for(const h of [.4,.72,1.05])rail(last,p,h,h,0x777972,.024)
      last=p
    }
    f.ground(0,0).beam(timber,[m*.05,1.86,0],[-m*.62,1.86,0],.09)
    return [-m*.5,1.82,0]
  },
  (f,m)=>{
    for(const [x,z,turn] of [[.5,0,.05],[2.05,-.35,-.12]]) {
      const p=f.ground(m*x,z,turn),roll=new T.Mesh(wrappedRoll(),new T.MeshLambertMaterial({vertexColors:true,color:0xf1f3ea}))
      roll.name='Heyrúlla'
      roll.position.copy(p.origin)
      roll.rotation.y=p.yaw
      f.kit.add(roll)
      p.shade(1.7,1.7,.6)
    }
    f.ground(m*.5,0).beam(0xb98a4a,[0,1.36,-.72],[0,1.36,1.12],.05)
    return [m*.5,1.34,1.06]
  },
  (f,m)=>{
    const a=post(f.ground(-m*1.1,0),1.5,.2),b=post(f.ground(m*1.9,0),1.5,.2)
    for(const h of [.3,.6,.9,1.2])rail(a,b,h,h,0xd9dbcf,.075)
    rail(a,b,.3,1.2,0xd9dbcf,.06)
    let last=b
    for(const x of [4.9,7.9]) {
      const p=post(f.ground(m*x,0),1.2)
      for(const h of [.4,.72,1.05])rail(last,p,h,h,0x777972,.024)
      last=p
    }
    a.beam(timber,[0,1.1,0],[0,1.86,0],.12)
    a.beam(timber,[0,1.74,-.06],[0,1.74,.62],.08)
    return [-m*1.1,1.7,.52]
  },
  (f,m)=>{
    for(let i=0;i<15;i++)for(let row=0;row<4;row++) {
      const k=i*7+row*31,p=f.ground(m*(.35+.1*(hash(k)-.5)),3.2-i*.48+.24*(row%2))
      const tone=[0xa8ada6,0x969c95,0xb5b8ae,0x9aa08f][Math.floor(hash(k+3)*4)]
      p.shape('rock',tone,0,.16+row*.27,0,.66-.07*row+.1*hash(k+1),.36+.08*hash(k+2),.62,.3*(hash(k+4)-.5),.3*(hash(k+5)-.5))
    }
    f.ground(m*.35,-.2).shade(1.1,7.4,.6)
    post(f.ground(m*.1,3.5),2,.15).beam(timber,[m*.04,1.8,0],[-m*.6,1.8,0],.085)
    return [-m*.4,1.76,3.5]
  },
  (f,m)=>{
    // The tree stands back, so that its branches stay out of the lens; one of them reaches out.
    const p=f.ground(m*2,-.4)
    rowan(p)
    p.beam(0x7d746a,[0,1.62,0],[-m*2.45,1.95,.5],.07)
    return [-m*.35,1.88,.05]
  },
]

/** The quad's own bell, on a short post by the rack, where whoever rides behind sees it swing. */
function ownBell(rack:T.Object3D) {
  const stand=new Parts(),pivot=new T.Group(),frame=new T.Group()
  stand.bar(dark,.021,[-.49,.9,.68],[-.49,1.63,.68])
  stand.bar(dark,.017,[-.49,1.62,.68],[-.63,1.62,.68])
  stand.finish(frame,'Bjölluhengi')
  pivot.name='Bjalla fjórhjólsins'
  bell(pivot)
  pivot.position.set(-.61,1.62,.68)
  pivot.scale.setScalar(.15)
  rack.add(frame,pivot)
  let stroke=9
  return (dt:number,rung:boolean)=>{
    if(rung)stroke=0
    if(stroke>2.4)return
    stroke+=dt
    pivot.rotation.z=1.05*Math.exp(-1.9*stroke)*Math.sin(12.5*stroke)
  }
}

export function trailBells({root,ground,light,motion,onTrail}:FieldContext,play:TrailDrive,quad:T.Object3D) {
  const {path,stops}=play.route
  const kit=new FarmKit(ground,light),lamps=new Glows(hosts.length)
  const rack=quad.getObjectByName('Trail chassis')??quad
  const at=new T.Vector3(),from=new T.Vector3(),turned=new T.Quaternion(),still=new T.Quaternion()
  const seat=(i:number)=>new T.Vector3((i-2)*.25,1.22,.9)
  const bells=hosts.map((host,i)=>{
    const stop=stops[i],here=path[stop],before=path[stop-3],after=path[stop+3]
    const ax=here.x-before.x,az=here.z-before.z,bx=after.x-here.x,bz=after.z-here.z
    // Outside the bend, where nobody cuts the corner through it.
    const side=ax*bz-az*bx>0?1:-1
    const dx=ax+bx,dz=az+bz,l=Math.hypot(dx,dz)||1,reach=3.3
    const x=here.x+side*dz/l*reach,z=here.z-side*dx/l*reach
    const f=kit.world.ground(x,z,Math.atan2(-dx,-dz))
    const [hx,hy,hz]=host(f,side>0?-1:1),hook=f.ground(hx,hz).point(0,hy,0)
    lamps.add(0xffc35a,.8,.006,hook.x,hook.y+.16,hook.z,.8,.35)
    const pivot=new T.Group()
    pivot.name='Bjalla '+(i+1)
    bell(pivot)
    pivot.position.copy(hook)
    pivot.rotation.y=f.yaw
    pivot.scale.setScalar(wide)
    root.add(pivot)
    return {pivot,hook,yaw:f.yaw,time:i<play.target?flight:-1,packed:false}
  })
  const places=kit.finish()
  places.name='Bjöllurnar'
  root.add(places,lamps.mesh)
  const own=ownBell(rack)
  let clock=0
  return (dt:number,rung=false)=>{
    const {run}=play
    clock+=dt
    own(dt,rung)
    const taken=play.phase==='outro'||play.phase==='done'?bells.length:play.target
    bells.forEach((b,i)=>{
      const {pivot,hook}=b
      // The first one hangs on Kolla's neck now. In the story hers is still missing.
      if(!i)pivot.visible=!!onTrail||play.phase!=='outro'&&play.phase!=='done'
      if(b.packed)return
      if(i>=taken) {
        // It feels him come: still far off, wide when he is there.
        const close=Math.max(0,1-Math.hypot(run.x-hook.x,run.z-hook.z)/near)
        pivot.rotation.x=motion===false?0:.75*close*Math.sin(clock*7.2)
        return
      }
      b.time=b.time<0?0:Math.min(flight,b.time+dt)
      const u=motion===false?1:b.time/flight,e=u*u*(3-2*u)
      if(u>=1) {
        b.packed=true
        rack.add(pivot)
        pivot.position.copy(seat(i))
        pivot.rotation.set(0,0,0)
        pivot.scale.setScalar(packed)
        return
      }
      rack.updateWorldMatrix(true,false)
      at.copy(seat(i)).applyMatrix4(rack.matrixWorld)
      pivot.position.copy(from.copy(hook)).lerp(at,e)
      pivot.position.y+=Math.sin(Math.PI*e)*1.1
      rack.getWorldQuaternion(turned)
      still.setFromAxisAngle(T.Object3D.DEFAULT_UP,b.yaw)
      pivot.quaternion.copy(still).slerp(turned,e)
      pivot.scale.setScalar(T.MathUtils.lerp(wide,packed,e))
    })
  }
}
