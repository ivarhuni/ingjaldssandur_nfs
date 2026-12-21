import { amp, blastRadius, exposedSeat, reactionFor } from './item-core'
import { carHalf, flames, keepShot, warningTime, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Tundurdufl, the mine (decision §2.1, §2.2; Opus card 4). A press lobs it
// ahead on the parcel's arc, Back drops it at the rear bumper. It arms after
// landing, goes off when a car comes within reach and throws the cars round
// it: a front flip over the core, a bounce to the edge of the blast. It
// fizzles harmlessly at the end of its life or when its owner lays a fourth.
// Everything a guest needs follows from the shot's life and speed: a lobbed
// mine flies while its speed is above zero and its life above mineTime.life.
export const mineShot='mine.mine'
export const mineTime={cast:.85, arm:.6, life:15, fizzle:.5} as const
export const mineCaps={driver:3, race:10} as const
// A car's centre line within this many metres sets it off, more when hot.
export const mineTrigger=2.6
export const triggerOf=(shot:Pick<ItemShot,'heat'>)=>mineTrigger*amp(shot.heat)
export const lobSpeed=(speed:number, reach=1)=>Math.max(72,speed+51)*reach

const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const wrap=(delta:number,length:number)=>delta-Math.round(delta/length)*length

// Metres from the mine to a car's centre line: lateral distance, plus the
// part of the gap along the road beyond the car's half length.
export function mineOffset(host:Pick<ItemHost,'racers'|'length'>, shot:Pick<ItemShot,'distance'|'lateral'>, index:number) {
  const d=host.racers[index]
  const along=Math.max(0,Math.abs(wrap(d.distance-shot.distance,host.length))-carHalf.length)
  return Math.hypot(d.lateral-shot.lateral,along)
}
export const armed=(shot:ItemShot)=>shot.speed<=0 && shot.life<=mineTime.life-mineTime.arm && shot.life>mineTime.fizzle
// Seconds of flight left for a lobbed mine, zero once it has landed.
export const flightLeft=(shot:ItemShot)=>shot.speed>0 ? Math.max(0,shot.life-mineTime.life) : 0

interface MineMemory {
  // A bot that chose to drop rather than lob; use() reads it.
  back:boolean[]
}
const freshMemory=():MineMemory=>({back:[]})
const memory=(host:ItemHost)=>host.memory<MineMemory>('mine',freshMemory)

// Fizzles: the mine disarms and fades over its last half second.
function fizzle(host:ItemHost, shot:ItemShot) {
  host.clearWarning(shot)
  shot.life=Math.min(shot.life,mineTime.fizzle)
}

// Three per driver and ten per race: the oldest fizzles first.
function cap(host:ItemHost, owner:number) {
  const live=host.shots.filter(s=>s.kind===mineShot && s.life>mineTime.fizzle)
  const own=live.filter(s=>s.owner===owner)
  if(own.length>=mineCaps.driver)fizzle(host,own[0])
  else if(live.length>=mineCaps.race)fizzle(host,live[0])
}

// The car that would reach this mine first within the warning time, once
// it is armed: the oil rule, at the mine's own reach.
function crossing(host:ItemHost, shot:ItemShot, prime:number, at:number) {
  const trigger=triggerOf(shot)
  let soonest:number=warningTime, target=-1
  for(let j=0;j<host.racers.length;j++){
    if(j===shot.owner || !host.live(j))continue
    const d=host.racers[j]
    const lateral=Math.abs(d.lateral-shot.lateral)
    if(lateral>trigger || d.speed<=0)continue
    const reach=carHalf.length+Math.sqrt(trigger*trigger-lateral*lateral)
    const gap=wrap(at-d.distance,host.length)
    const t=(gap-reach)/d.speed
    // Already past it, too far off, or through it before it arms.
    if(gap< -reach || t>soonest || (gap+reach)/d.speed<prime)continue
    soonest=Math.max(0,t)
    target=j
  }
  return target
}

function warn(host:ItemHost, shot:ItemShot, prime:number, at=shot.distance) {
  if(shot.target>=0){
    const d=host.racers[shot.target]
    if(host.live(shot.target) && wrap(at-d.distance,host.length)>=-carHalf.length-triggerOf(shot))return
    host.clearWarning(shot)
  }
  const target=crossing(host,shot,prime,at)
  if(target>=0)host.alert(shot,target)
}

export const mine:ItemBehaviour={
  kind:'mine', replaces:['oil'], shots:[mineShot], aimBack:true, guard:false,
  use(host,index,{back,heat,air,level=1}) {
    const m=memory(host)
    back=back || !!m.back[index]
    m.back[index]=false
    const d=host.racers[index]
    const target=air && !back ? host.next(index,180) : -1
    for(let k=0;k<level;k++){
      cap(host,index)
      const fraction=1-k*(level===2?.4:.3)
      host.launch({kind:mineShot,owner:index,target:-1,distance:d.distance+(back?-3-6*k:2.4),
        lateral:host.racers[target]?.lateral ?? d.lateral,speed:back?0:lobSpeed(d.speed,amp(heat))*fraction,
        sideSpeed:0,life:mineTime.life+(back?0:mineTime.cast),...flames(heat),...level===1?{}:{level,fraction}})
    }
  },
  step(host,shot,dt) {
    if(shot.speed>0){
      // In the air: forecast the landing spot, as the parcel does.
      const flight=shot.life-mineTime.life
      shot.distance+=shot.speed*clamp(flight+dt,0,dt)
      if(flight>1e-8){
        warn(host,shot,flight+mineTime.arm,shot.distance+flight*shot.speed)
        return keepShot
      }
      shot.speed=0
      const edge=host.edgeAt(shot.distance,shot.lateral)
      shot.lateral=clamp(shot.lateral,-edge,edge)
    }
    if(shot.life<=mineTime.fizzle){
      host.clearWarning(shot)
      return keepShot
    }
    const prime=Math.max(0,mineTime.arm-(mineTime.life-shot.life))
    warn(host,shot,prime)
    if(prime>0)return keepShot
    let nearest=triggerOf(shot), struck=keepShot
    for(let j=0;j<host.racers.length;j++){
      if(j===shot.owner || !host.live(j))continue
      const offset=mineOffset(host,shot,j)
      if(offset<=nearest){nearest=offset;struck=j}
    }
    return struck
  },
  // The blast: one boom at the mine, then each car in reach by its offset.
  collide(host,shot,racer) {
    const blast=host.event('blast',racer,'mine',shot.distance,shot.lateral,shot.owner)
    blast.radius=blastRadius('mine',amp(shot.heat))
    Object.assign(blast,flames(shot.heat))
    for(let j=0;j<host.racers.length;j++){
      if(j===shot.owner || !host.live(j))continue
      const {reaction}=reactionFor('mine',mineOffset(host,shot,j),host.helps(j),exposedSeat(host.racers[j].car?.id ?? ''),{heat:shot.heat})
      if(reaction)host.strike(j,shot,reaction,{reward:j===racer})
    }
  },
  // Forward: a rival that reaches the landing spot after the mine arms.
  forecast(host,index,guarded) {
    const target=host.next(index,180)
    if(target<0)return -1
    const s=host.states[target], d=host.racers[index], rival=host.racers[target]
    if((s.shield>0 || s.immune>0)!==guarded)return -1
    const gap=rival.distance-d.distance-2.4
    const eta=(lobSpeed(d.speed)*mineTime.cast-gap)/Math.max(.1,rival.speed)
    const lane=rival.lateral+clamp((rival.sideSpeed ?? 0)*.45,-2,2)
    return eta>=mineTime.cast+mineTime.arm && eta<mineTime.life && Math.abs(lane-d.lateral)<=mineTrigger ? target : -1
  },
  // Drop for a pursuer in the wake; lob when two cars are 50 to 90 m ahead;
  // never hoard it longer than 700 m.
  bot(host,index) {
    const m=memory(host), d=host.racers[index]
    let ahead=0
    for(let j=0;j<host.racers.length;j++){
      if(j===index || !host.live(j))continue
      const rival=host.racers[j]
      const behind=d.distance-rival.distance-3-carHalf.length
      if(behind>Math.max(7,rival.speed*(mineTime.arm+.1)) && behind<Math.max(35,rival.speed*1.4) &&
        Math.abs(d.lateral-rival.lateral)<2.2){
        m.back[index]=true
        return true
      }
      const gap=rival.distance-d.distance
      if(gap>=50 && gap<=90)ahead++
    }
    if(ahead>=2)return true
    if(d.distance-(host.states[index].rack[0]?.drawnAt ?? d.distance)>700){
      m.back[index]=true
      return true
    }
    return false
  },
  validShot:shot=>shot.kind===mineShot && shot.speed>=0 && shot.speed<=300 && shot.life<=mineTime.life+mineTime.cast+1e-6,
}
