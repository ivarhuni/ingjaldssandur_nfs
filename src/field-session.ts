import { Race, gears, idle, redline } from './race'
import { terrainFor } from './terrain-height'
import { bridge, descentWidth, isDescent } from './descent'
import type { Footing } from './ground-sound'
import { surfaceAt } from './story-surface'
import { heaped } from './ground-map'
import type { Soundtrack } from './audio'
import type { FieldContext } from './field'
import type { Stage } from './stage'
import type { Car, Track, Tune } from './types'

// Terrain sits below the road and below the deck over Áin. Interpolate
// the nearest section in a small bin around the wheels, even off route.
export function drivingSurface(track:Track) {
  const land=terrainFor(track)
  const open=isDescent(track)
  const grid=new Map<number,number[]>()
  const key=(x:number,z:number)=>Math.floor(x/16)*65536+Math.floor(z/16)
  const count=Math.ceil(track.length/4)
  const length=track.length/count
  const samples=Array.from({length:count+1},(_,i)=>track.at(length*i).position)
  for(let i=0;i<count;i++) {
    const {x,z}=samples[i]
    for(let a=-16;a<=16;a+=16) for(let b=-16;b<=16;b+=16) {
      const k=key(x+a,z+b)
      if(!grid.has(k)) grid.set(k,[])
      grid.get(k)!.push(i)
    }
  }
  const plain=(x:number,z:number)=>{
    const ground=land.height(x,z)
    const nearby=grid.get(key(x,z))
    if(!nearby) return ground
    let best=Infinity,y=ground,at=0
    for(const i of nearby) {
      const a=samples[i],b=samples[i+1],dx=b.x-a.x,dz=b.z-a.z
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)))
      const d=(x-a.x-dx*t)**2+(z-a.z-dz*t)**2
      if(d<best) {best=d;y=a.y+(b.y-a.y)*t;at=(i+t)*length}
    }
    const edge=Math.sqrt(best)-(open?descentWidth(at):track.width)*.5
    const blend=open && Math.abs(at-bridge)<8?.2:1.2
    const w=Math.max(0,Math.min(1,1-edge/blend)),low=ground+(y+.016-ground)*w*w*(3-2*w)
    if(!open || edge<=0 || edge>=2.4)return low
    // The gravel has shoulders of two metres that lie higher than the heath beside them (road-surface.ts):
    // a wheel runs on what one sees. At its foot it comes down over forty centimetres.
    const deck=1-Math.min(1,Math.max(0,(Math.abs(at-bridge)-4)/8)),wide=2-1.8*deck
    const drop=(edge<.45*wide?-.06*edge/(.45*wide):-.06-.22*(edge-.45*wide)/(.55*wide))*(1-deck)
    const out=Math.max(0,1-Math.max(0,edge-wide)/.4)
    return edge<wide?Math.max(low,y+drop):low+Math.max(0,y-.28*(1-deck)-low)*out
  }
  // Earth that a mission has heaped over the land carries everybody, too.
  return (x:number,z:number)=>heaped.over ? heaped.over(x,z,plain) : plain(x,z)
}

type FieldAudio=Pick<Soundtrack,'update'|'prepareDrive'|'primeField'>

// The Cup owns the points and seats for its whole run. Only the stage
// changes between rounds. Stage.field disposes the previous world's meshes.
// Defer the warm-up until the new vehicles and scenery have been added.
export function circuitChanges(ctx:FieldContext,stage:Pick<Stage,'field'|'prepareField'>,
    audio:FieldAudio & Pick<Soundtrack,'weather'>,active:()=>boolean) {
  const draw=ctx.draw
  let prepare=false
  ctx.nextCircuit=(track,light,winter=false)=>{
    if(!active())return
    ctx.root=stage.field(track,light,false,winter,undefined)
    ctx.track=track
    ctx.light=light
    ctx.winter=winter
    ctx.sagaOpening=undefined
    ctx.ground=drivingSurface(track)
    const motor=fieldMotor(audio,track,ctx.car,ctx.tune(ctx.car),winter)
    ctx.motor=motor
    audio.weather(light==='rain',winter,light)
    motor.prepare()
    prepare=true
  }
  ctx.draw=(...args)=>{
    if(!active())return
    if(prepare) {
      prepare=false
      stage.prepareField(ctx.root)
    }
    draw(...args)
  }
}

// Where a free vehicle is. One that keeps its own surface passes it along.
export interface FieldPlace {
  x:number, z:number, airborne?:boolean, surface?:Footing['surface']
  pack?: readonly import('./engine-pack').PackSource[]
  heading?: number
  /** The rider got off: the engine is out, also after a pause. */
  parked?:boolean
}

// Feed the production motor, boost, shift and tyre voices from a free
// vehicle's telemetry. No simulation ticks or AI opponents are needed here.
export function fieldMotor(audio:FieldAudio,track:Track,car:Car,tune:Tune,winter=false) {
  // The tyres hear what the terrain is made of under the vehicle, twenty times
  // a second. A mode with its own floor passes no place and keeps the road.
  const land=terrainFor(track), footing:Footing={surface:'gravel'}
  let clock=0
  function voice(ride:Car,setup:Tune) {
    const engine=new Race(track,ride,setup,false,'rookie',1)
    engine.countdown=0
    // Only Free Roam uses the open 624 stage here. Leave the short-course
    // gearing in Drift and Karmageddon alone.
    const driveLimit=isDescent(track) ? ride.topSpeed/3.6*engine.spec.top*engine.spec.boost.top : 0
    return {engine,driveLimit,setup}
  }
  let active=voice(car,tune)
  // A machine is the same machine by what it is, whoever holds the object: a mission
  // that hands over a new copy every frame must not get a new engine every frame.
  const same=(a:Car&{voice?:string},b:Car&{voice?:string})=>a===b || a.id===b.id && a.voice===b.voice && a.topSpeed===b.topSpeed
  const alike=(a:Tune,b:Tune)=>a===b || JSON.stringify(a)===JSON.stringify(b)
  function motor(dt:number,speed:number,throttle:number,sliding:boolean,impact:number,boost:boolean,
          ride=car,setup=tune,at?:FieldPlace) {
    // Soundtrack changes its engine graph when the Race changes. The two
    // trail rigs share a motorbike ID but have different speed ranges.
    if(!same(active.engine.player.car,ride) || !alike(active.setup,setup)) active=voice(ride,setup)
    const {engine,driveLimit}=active
    const v=Math.abs(speed)
    engine.time+=dt
    engine.player.speed=v
    engine.player.distance+=v*dt
    engine.player.boost=boost
    engine.player.brake=sliding
    engine.drifting=sliding
    engine.throttle=Math.min(1,Math.abs(throttle))
    engine.impact=impact
    if(driveLimit) {
      // Use the current ride's full speed range, including room for nitro.
      // A slightly lower downshift point prevents chatter near each change.
      const ratio=v/driveLimit
      // A belt pulls the sled, with no gears: the revs come up as it sets off
      // and then stay almost where they are, whatever the bends do.
      const belt=ride.voice==='sled'
      while(!belt && engine.gear<gears.length && ratio>gears[engine.gear-1]*.94) engine.gear++
      while(engine.gear>1 && ratio<gears[engine.gear-2]*.90) engine.gear--
      const target=belt?idle+(redline-idle)*(.24*Math.min(1,v/8)+.12*ratio+.06*engine.throttle):
        Math.max(idle+engine.throttle*1400,redline*ratio/gears[engine.gear-1])
      engine.rpm+=(Math.min(redline,target)-engine.rpm)*(1-Math.exp(-dt*(belt?3:15)))
    } else {
      engine.gear=Math.max(1,Math.min(6,Math.floor(v/11)+1))
      engine.rpm=Math.min(7200,Math.max(900,900+v*490/(1+(engine.gear-1)*.91)+engine.throttle*700))
    }
    // This odometer is distance travelled in the field, never a station on
    // Road 624. Driving 6,102 m in circles must not trigger a bridge joint.
    if(at && (clock-=dt)<=0) {
      clock=.05
      footing.surface=at.surface ?? surfaceAt(land,at.x,at.z,winter)
    }
    footing.airborne=at?.airborne ?? false
    audio.update(dt,engine,false,at && footing,undefined,at)
  }
  // Both this callback and the first drive frame use the same synthetic race.
  // The loading card knows the arena roster before its opponents start moving.
  motor.prepare = (rivals: readonly Car[] = []) => {
    audio.prepareDrive(track, car, rivals)
    audio.primeField(active.engine, rivals.length)
  }
  return motor
}
