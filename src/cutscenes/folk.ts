import * as T from 'three'
import { FarmKit, type Frame } from '../farm-kit'
import type { SkyLight } from '../sky'
import type { Ground } from '../cutscene-camera'
import type { Glows } from './night-lights'

// Neighbours in winter coats, seen from 4 m and further. They wave, hop on the
// spot and hold up a light. Nobody here has a name or a line.
const coats=[0x5b90be,0xec6832,0x7b4485,0x116d75,0xc8ccad,0xd99121,0x9c2f45,0x3d6f4a]
const scarves=[0xffd166,0xde4145,0x5fefff,0xf4f0e2]
const skin=0xe7aa7f, dark=0x1d2634, white=0xf4f6f7, sides=[-1,1] as const

export interface Person { height:number, coat:number, scarf:number, hair?:number }
/** Everything but the raised right arm, standing on the frame, facing +z. */
export function person(p:Frame,{height:h,coat,scarf,hair}:Person) {
  for(const s of sides) {
    p.box(dark,s*.105,h*.24,0,.16,h*.48,.2)
    p.box(0x2e2f3b,s*.105,.06,.05,.18,.13,.3)
  }
  p.shape('drum',coat,0,h*.48,0,.5,h*.2,.38)
  p.shape('rock',coat,0,h*.67,0,.62,h*.46,.46)
  p.shape('drum',scarf,0,h*.835,0,.36,.12,.34)
  p.box(scarf,.11,h*.75,.2,.1,.28,.05,.15)
  p.shape('drum',skin,0,h*.865,.01,.16,.1,.16)
  p.shape('rock',skin,0,h*.93,.015,.31,.36,.32)
  for(const s of sides) {
    p.box(dark,s*.062,h*.94,.163,.032,.038,.03)
    p.box(0x713322,s*.028,h*.892,.16,.06,.02,.026,s*.32)
  }
  if(hair===undefined) {
    p.shape('rock',coat,0,h*.995,-.02,.36,.24,.37)
    p.shape('drum',scarf,0,h*.965,-.005,.36,.07,.36)
    p.shape('rock',white,0,h*1.055,-.02,.11,.1,.11)
  } else {
    p.shape('rock',hair,0,h*.985,-.045,.37,.26,.37)
    p.shape('rock',hair,-.07,h*.99,.1,.24,.1,.11,.31)
    p.shape('rock',hair,0,h*.92,-.12,.33,.3,.2)
  }
  p.beam(coat,[-.2,h*.79,0],[-.31,h*.62,.06],.15)
  p.beam(coat,[-.31,h*.62,.06],[-.27,h*.5,.18],.13)
  p.shape('rock',scarf,-.27,h*.47,.2,.14,.15,.15)
}

export interface Stand { x:number, z:number, yaw:number }
/** A crowd on the given spots. frame(t, joy) is a pure function of time. */
export function crowd(spots:readonly Stand[],ground:Ground,light:SkyLight,glows:Glows,colours:readonly number[]) {
  const root=new T.Group()
  root.name='Cutscene · neighbours'
  // Four choirs hop at their own time. Each is one set of instances.
  const choirs=[0,1,2,3].map(()=>new FarmKit(ground,light))
  const sizes=spots.map((_,i)=>i%7===3?1.18:1.56+.2*Math.abs(Math.sin(i*2.3)))
  spots.forEach(({x,z,yaw},i)=>{
    const frame=choirs[i%4].world.ground(x,z,Math.PI-yaw)
    person(frame,{height:sizes[i],coat:coats[(i*5+1)%coats.length],scarf:scarves[(i*3)%scarves.length]})
    frame.shade(.9,.8,.5,'oval')
  })
  const groups=choirs.map(kit=>{const g=kit.finish();root.add(g);return g})
  const sleeve=new T.InstancedMesh(new T.CapsuleGeometry(.075,.44,3,6).translate(0,.26,0),new T.MeshLambertMaterial(),spots.length)
  const mitten=new T.InstancedMesh(new T.SphereGeometry(.095,7,5).translate(0,.6,0),new T.MeshLambertMaterial(),spots.length)
  const tint=new T.Color()
  const lamps=spots.map((_,i)=>{
    sleeve.setColorAt(i,tint.setHex(coats[(i*5+1)%coats.length]))
    mitten.setColorAt(i,tint.setHex(scarves[(i*3)%scarves.length]))
    return i%3?glows.add(colours[i%colours.length],.34,.0032):-1
  })
  sleeve.frustumCulled=mitten.frustumCulled=false
  root.add(sleeve,mitten)
  const pose=new T.Matrix4(),turn=new T.Matrix4(),tip=new T.Vector3()
  return {root,frame(t:number,joy:number) {
    const hop=(i:number)=>joy*.1*Math.max(0,Math.sin(t*7.4+i*1.7))**2
    groups.forEach((g,i)=>{g.position.y=hop(i)})
    spots.forEach(({x,z,yaw},i)=>{
      const h=sizes[i], swing=.3+(.34+.2*joy)*Math.sin(t*(5.1+.5*(i%3))+i*2.7)
      const s=Math.sin(Math.PI-yaw),c=Math.cos(Math.PI-yaw)
      pose.makeRotationY(Math.PI-yaw).setPosition(x+.21*c,ground(x,z)+h*.79+hop(i%4),z-.21*s)
      pose.multiply(turn.makeRotationZ(-swing))
      sleeve.setMatrixAt(i,pose)
      mitten.setMatrixAt(i,pose)
      if(lamps[i]>=0)glows.move(lamps[i],tip.set(0,.74,.04).applyMatrix4(pose))
    })
    sleeve.instanceMatrix.needsUpdate=mitten.instanceMatrix.needsUpdate=true
  }}
}
