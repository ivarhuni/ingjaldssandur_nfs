import { MathUtils, Vector3 } from 'three'
import type { FieldContext } from './field'
import type { terrainFor } from './terrain-height'
import type { VehicleModel } from './types'
import { PrintStep, fieldLayers, holdTrail, layPrints, printTrail } from './spray'

type Surface=Pick<ReturnType<typeof terrainFor>,'stripOffset'|'nearbyRoad'|'roadEdge'|'wet'|'inYard'>
type Conditions=Pick<FieldContext,'root'|'track'|'ground'|'light'|'motion'|'winter'>

function patch() {
  return {x:0,y:0,z:0,rx:0,rz:0,opacity:0,odometer:0,clouds:0,stones:0,print:printTrail()}
}

// Tread prints last half a minute in the open valley.
const printLife=30

// Drift stays on one surface for a full sprint. Free Roam samples the
// material at each tyre, even while crossing from gravel onto the grass.
export function fieldSpray(ctx:Conditions, land:Surface | {sediment:number}) {
  if(ctx.motion===false || (ctx.light!=='rain' && (ctx.winter || 'sediment' in land))) return
  const {haze,gravel,lamps,trackingVelocity,seconds,rain,dust,random,detail,marks,plume}=
    fieldLayers(ctx.root,ctx.light,ctx.track,ctx.ground,!('sediment' in land))
  const vehicles:VehicleModel[]=[]
  const ahead=new Vector3(),right=new Vector3()
  const wheels=[patch(),patch()]
  const last=new Vector3()
  const smooth=MathUtils.smoothstep

  function sediment(x:number,z:number) {
    if('sediment' in land) return land.sediment
    const road=1-smooth(land.nearbyRoad(x,z),2.6,6)
    return smooth(land.stripOffset(x,z),0,3)*(.53+.4*road)*(ctx.winter ? .44 : 1)
  }

  // In the open valley the axle can cross several surfaces in one tick.
  // Space births by distance and sample the actual patch inside each tread.
  function throwGravel(wheel:ReturnType<typeof patch>, dx:number,dy:number,dz:number,
    rx:number,rz:number,travel:number,side:number,width:number,speed:number,dt:number) {
    if(!dust || speed<=4 || 'sediment' in land || land.roadEdge(wheel.x,wheel.z)>travel+width) return
    const fast=Math.min(1,speed/43), heavy=width>.4
    const slide=(dx*right.x+dz*right.z)/travel
    const slip=smooth(Math.abs(slide),.05,.53)
    const strength=smooth(speed,4,14)
    const churn=travel*(heavy?1.2:1)*(1+.56*slip)
    for(let pass=0;pass<2;pass++) {
      const mist=pass===0
      const rate=churn*(mist?1.26:(2.15+1.96*fast)*detail.density)
      const total=rate+(mist?wheel.clouds:wheel.stones)
      const count=Math.floor(total)
      if(mist) wheel.clouds=total-count
      else wheel.stones=total-count
      for(let j=1;j<=count;j++) {
        const t=1-(total-j)/rate, u=2*random()-1
        const x=wheel.x+dx*t+u*(wheel.rx+(rx-wheel.rx)*t)
        const z=wheel.z+dz*t+u*(wheel.rz+(rz-wheel.rz)*t)
        const edge=land.roadEdge(x,z)
        if(edge>=0 || land.stripOffset(x,z)<=0 || land.inYard(x,z)) continue
        const y=wheel.y+dy*t
        if(land.wet(x,z,y)) continue
        const along=mist?speed*(.12+.36*random()):speed*(.025+.24*random())-2.4*random()
        const across=side*(1.4+3.7*fast+1.75*slip)*(heavy?1.32:1)*(.6+random())
          +slide*speed*.29+(random()-.5)*(mist?5.2:10.5)
        dust(mist,x,y,z,seconds.value-dt*(1-t),
          ahead.x*along+right.x*across,ahead.y*along,ahead.z*along+right.z*across,
          ahead,fast,slip,strength*(1-smooth(edge,-.45,0)),heavy,0,detail.width)
      }
    }
  }

  function axle(model:VehicleModel, speed:number, dt:number, slipAngle=0) {
    const tyre=model.axles.rearTyre
    if(!tyre) return
    const fresh=vehicles[0]!==model
    vehicles[0]=model
    // Each contact follows its own terrain height through a banked turn.
    model.root.updateMatrix()
    const m=model.root.matrix.elements
    const sign=speed<0?-1:1
    ahead.set(-m[8]*sign,-m[9]*sign,-m[10]*sign)
    right.set(m[0]*sign,m[1]*sign,m[2]*sign)
    // In a slide the body points across the direction of travel. Project
    // the speed onto both chassis axes for the droplets and their streaks.
    const sideways=-Math.abs(speed)*Math.sin(slipAngle)
    const slip=smooth(Math.abs(slipAngle),.06,.6)
    trackingVelocity.copy(ahead).multiplyScalar(Math.abs(speed)*Math.cos(slipAngle))
      .addScaledVector(right,sideways)
    for(let i=0;i<(tyre.x ? 2 : 1);i++) {
      const wheel=wheels[i], side=tyre.x ? 2*i-1 : 0
      const x=m[12]+m[0]*tyre.x*side+m[8]*model.axles.rear
      const z=m[14]+m[2]*tyre.x*side+m[10]*model.axles.rear
      const y=ctx.ground(x,z)+.015
      const rx=m[0]*tyre.width*.5, rz=m[2]*tyre.width*.5
      const dx=x-wheel.x,dy=y-wheel.y,dz=z-wheel.z
      const travel=Math.hypot(dx,dy,dz)
      let mark=0
      if(fresh || travel>Math.abs(speed)*dt+1) {
        wheel.clouds=wheel.stones=0
        if(marks) holdTrail(wheel.print,x,y,z,rx,rz,0,wheel.odometer,seconds.value)
      } else if(travel>0 && Math.abs(speed)>3 && dt>0) {
        if(rain) {
          rain(wheel,dx,dy,dz,travel,ahead,right,side*sign,tyre.width,
            Math.abs(speed),slip,sideways,sediment(x,z),rx,rz,0,0,true,true,seconds.value,dt)
        } else throwGravel(wheel,dx,dy,dz,rx,rz,travel,side*sign,tyre.width,Math.abs(speed),dt)
        if(marks && !('sediment' in land)) {
          // Slides print anywhere on the road; loose gravel takes a light
          // scuff even in a straight line. Grass and yards keep none.
          const fast=Math.min(1,Math.abs(speed)/43)
          const loose=smooth(land.stripOffset(x,z),0,3)
          const onRoad=land.roadEdge(x,z)<0 && !land.inYard(x,z)
          mark=onRoad ? MathUtils.clamp((Math.abs(speed)-1)/8,0,1)*MathUtils.clamp(.89*slip+loose*(.096+.054*fast),0,1) : 0
          wheel.odometer+=travel
          layPrints(marks,wheel.print,wheel,wheel.odometer-travel,x,y,z,rx,rz,mark,wheel.odometer,travel,.45,
            seconds.value,dt,printLife,plume ? PrintStep.Time : PrintStep.Distance)
        }
      } else if(marks) holdTrail(wheel.print,x,y,z,rx,rz,0,wheel.odometer,seconds.value)
      wheel.opacity=mark
      wheel.x=x
      wheel.y=y
      wheel.z=z
      wheel.rx=rx
      wheel.rz=rz
    }
  }

  return (dt:number,main:VehicleModel,speed:number,reset=false,slipAngle=0)=>{
    const jumped=last.distanceTo(main.root.position)>Math.abs(speed)*dt+1
    if(vehicles.length && (reset || jumped || main!==vehicles[0])) {
      haze.reset()
      gravel.reset()
      vehicles.length=0
    }
    seconds.value+=dt
    last.copy(main.root.position)
    axle(main,speed,dt,slipAngle)
    lamps.update(vehicles)
    haze.flush()
    gravel.flush()
    marks?.flush()
  }
}
