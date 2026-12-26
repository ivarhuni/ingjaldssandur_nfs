import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { RotorWash, SandSound } from './rotor-wash'
import { terrainFor } from './terrain-height'

// Þyrlubjörgun's effects (spec heli 11.3, order 11): what the rotor's wind does
// to the ground (src/rotor-wash.ts), the hiss of the sand, and the thuds of what
// is set down.

/** Lays a flat unit ring of this radius on the slope, `lift` above the ground. */
export function drapeRing(mesh:T.Mesh,ground:(x:number,z:number)=>number,x:number,z:number,radius:number,lift:number) {
  const a=mesh.geometry.getAttribute('position')
  mesh.position.set(x,0,z)
  mesh.scale.set(radius,1,radius)
  for(let i=0;i<a.count;i++)a.setY(i,ground(x+a.getX(i)*radius,z+a.getZ(i)*radius)+lift)
  a.needsUpdate=true
}

export function heliEffects(ctx:FieldContext,p:FlightPlay) {
  const land=terrainFor(ctx.track),{goals}=p
  const wash=new RotorWash({height:(x,z)=>ctx.ground(x,z),sand:(x,z)=>land.wet(x,z)?0:land.sand(x,z)})
  ctx.root.add(wash.root)
  let lastTarget=p.target,landed=false,hiss=0
  return {wash,update(time:number,dt:number) {
    const {phase}=p
    wash.update(time,dt,p.x,p.z,p.height,phase==='drive'||phase==='outro'?p.rotor:0,p.speed)
    wash.flush()
    hiss+=(wash.running-hiss)*-Math.expm1(-dt*4)
    ctx.soundKit?.('rotor-sand',(c,out)=>new SandSound(c,out))?.run(hiss<.02?0:hiss)
    if(phase==='outro'&&!landed){landed=true;ctx.impact?.('landing',.8,{pan:0,distance:6})}
    if(p.target!==lastTarget) {
      // The wheel and the basket touch down with a soft boom.
      if(goals[lastTarget]?.action==='deliver')ctx.impact?.('landing',.45,{pan:0,distance:18})
      lastTarget=p.target
    }
  }}
}
