import * as T from 'three'
import { airstrip } from './airstrip'
import { windsock } from './farm-airfield'
import { FarmKit } from './farm-kit'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { runway, runwayYaw, type FlightAction } from './flight-routes'
import { flightCargo } from './flight-world-cargo'
import { heliCargo } from './flight-heli-cargo'
import { heliCast } from './flight-heli-cast'
import { heliEffects } from './flight-heli-effects'
import { flightEffects } from './flight-world-effects'
import { Parts, ivory, pivot, red, tau } from './story-machinery-parts'
import { raceBeacons } from './terrain-airfield'
import { terrainFor } from './terrain-height'

const aqua=0x55ffed, gold=0xffd22b, ink=0x092945
const unlit=()=>new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})

// The 624 stage already grades and textures the strip, but the removable
// edge lights and fabric normally only exist on the closed airport race.
function airfield(ctx:FieldContext,p:FlightPlay) {
  const land=terrainFor(ctx.track)
  const kit=new FarmKit(ctx.ground,ctx.light,land.time)
  const site=runway.at(airstrip.start+63,22)
  const cloth=windsock(kit.world.ground(site.x,site.z,Math.atan2(.39,-.92)),land.time)
  const field=pivot(ctx.root,'Flight · gravel airstrip')
  field.add(kit.finish(),cloth,...raceBeacons(land,ctx.light))
  if(p.id==='heli'){
    // A temporary canvas H, conforming to the longitudinal slope.
    const goal=p.goals[p.goals.length-1]
    const parts=new Parts()
    parts.add(ivory,new T.RingGeometry(6.15,6.76,64).rotateX(-Math.PI/2))
    for(const s of [-1,1])parts.box(ivory,[1,.035,7.2],[2.02*s,.03,0])
    parts.box(ivory,[4,.035,1],[0,.03,0])
    const pad=parts.finish(field,'Flight · helipad',unlit())
    const a=pad.geometry.getAttribute('position')
    pad.geometry.rotateY(-runwayYaw)
    for(let i=0;i<a.count;i++)a.setY(i,a.getY(i)+ctx.ground(goal.x+a.getX(i),goal.z+a.getZ(i))+.09)
    pad.position.set(goal.x,0,goal.z)
  }
}

function badge(root:T.Group,action:FlightAction){
  const parts=new Parts()
  parts.bar(ink,1,[0,0,-.12],[0,0,.07],36)
  parts.add(gold,new T.TorusGeometry(.97,.066,6,40))
  switch(action) {
    case 'mail':
      parts.box(ivory,[1.34,.88,.1],[0,0,.137])
      for(const s of [-1,1])parts.bar(0xffad11,.06,[s*.66,.44,.2],[0,-.12,.2])
      parts.oval(red,[.19,.19,.045],[0,-.09,.24])
      break
    case 'search':
      parts.bar(gold,.19,[-.28,.34,.13],[.4,-.33,.13],9,.46)
      parts.bar(ivory,.32,[-.5,.58,.13],[-.28,.34,.13])
      break
    case 'deliver':case 'lift':{
      parts.box(0xeb9519,[.83,.72,.1],[.11,-.22,.14])
      for(const s of [-1,1]){
        parts.box(ivory,[.107,.72,.1],[.11+s*.24,-.22,.18])
        parts.bar(ivory,.044,[.11+s*.36,.15,.16],[.11,.53,.16])
      }
      const d=action==='lift'?1:-1
      parts.bar(gold,.071,[-.57,-.27,.21],[-.57,.31,.21])
      for(const s of [-1,1])parts.bar(gold,.07,[-.57,d*.31,.21],[-.57+s*.19,d*.11,.21])
      break
    }
    case 'gust':case 'streamer':
      for(let i=-1;i<=1;i++){
        const y=i*.33
        if(action==='gust'){
          const x=i?.19:.48
          parts.pipe(i?aqua:ivory,.06,[[-.64,y,.16],[x,y,.16],[x+.15,y+.08,.16],[x+.11,y+.24,.16],[x-.055,y+.21,.16]])
        }else parts.pipe([aqua,gold,0xff68ac][i+1],.086,[[-.68,y-.055,.17],[-.4,y+.074,.17],[.33,y-.067,.17],[.67,y+.052,.17]])
      }
      break
    default:{
      const d=action==='takeoff'?1:-1
      parts.bar(ivory,.105,[0,-.57,.18],[0,.57,.18])
      for(const s of [-1,1])parts.bar(ivory,.105,[0,d*.6,.18],[s*.4,d*.18,.18])
    }
  }
  return parts.finish(root,'Flight · '+action,unlit())
}

function hoop(root:T.Group,color:number) {
  const parts=new Parts()
  for(let i=0;i<4;i++) {
    const angle=i*tau/4+.066
    for(const [r,c,z] of [[.056,ink,-.04],[.035,color,0]]){
      parts.add(c,new T.TorusGeometry(1,r,6,24,tau*.25-.132).rotateZ(angle).translate(0,0,z))
    }
  }
  for(const s of [-1,1])for(const offset of [1.01,1.16])for(const d of [-1,1]){
    parts.bar(color,.034,[s*offset,0,.035],[s*(offset+.14),d*.14,.035],5)
  }
  return parts.finish(root,'Flight · air gate',unlit())
}

function course(ctx:FieldContext,p:FlightPlay) {
  const active=pivot(ctx.root,'Flight · active station')
  const ring=hoop(active,aqua),task=hoop(active,gold)
  const badges=new Map<FlightAction,T.Mesh>()
  for(const {action} of p.goals)if(action!=='ring'&&!badges.has(action))badges.set(action,badge(active,action))
  const preview=new T.Mesh(new T.TorusGeometry(1,.024,5,64),
    new T.MeshBasicMaterial({color:aqua,toneMapped:false,transparent:true,depthWrite:false,opacity:.5}))
  ctx.root.add(preview)
  return (time:number)=>{
    const {goal,target,goals,phase}=p
    const action=goal.action,landing=action==='land'
    const work=action==='lift'||action==='deliver'||action==='search'
    const distance=Math.hypot(goal.x-p.x,goal.z-p.z)
    const on=phase==='drive' && p.progress===0 && (work?distance>24:landing?distance>92:true)
    active.visible=on
    const next=goals[target+1]
    preview.visible=!!next && phase==='drive'&&p.progress===0&&!work&&next.action!=='land'&&next.action!=='lift'&&distance<185
    if(preview.visible){
      preview.position.set(next.x,next.y,next.z)
      preview.rotation.y=-next.yaw
      preview.scale.setScalar(next.radius)
    }
    if(!on)return
    ring.visible=action==='ring'
    task.visible=!ring.visible
    active.position.set(goal.x,goal.y+(landing?14:0),goal.z)
    active.rotation.y=distance<28?-goal.yaw:-Math.atan2(goal.x-p.x,p.z-goal.z)
    const radius=Math.max(11,goal.radius,distance*.037)
    active.scale.setScalar(radius*(1+.046*p.signal*Math.sin(time*10)))
    for(const [id,mesh] of badges){
      mesh.visible=id===action
      if(!mesh.visible)continue
      const size=T.MathUtils.clamp(distance*.047/radius,.22,.51)
      mesh.position.set(0,1+.26*size+.03*Math.sin(time*2.3),.06)
      mesh.scale.setScalar(size)
    }
  }
}

export function makeFlightWorld(ctx:FieldContext,p:FlightPlay,craft:T.Group) {
  airfield(ctx,p)
  const gates=course(ctx,p)
  const cargo=p.id==='plane'?flightCargo(ctx,p,craft):undefined
  // Þyrlubjörgun: Gummi's Massey, the wheel, the puffin, the lamb and Kolla.
  const rescue=p.id==='heli'?{cast:heliCast(ctx,p),load:heliCargo(ctx,p,craft),fx:heliEffects(ctx,p)}:undefined
  const effects=flightEffects(ctx,p,craft)
  return (time:number,dt:number)=>{
    gates(time)
    cargo?.(time)
    if(rescue) {
      rescue.load.update(time,dt,rescue.cast.hub)
      rescue.cast.update(time,rescue.load.basket)
      rescue.fx(time)
    }
    effects(time,dt)
  }
}
