import { reactionFor } from './item-core'
import { carHalf, running, spendShot, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot, ItemState } from './race-items'

// Rakettureið, the rocket ride (decision §2.2, Opus card 8). A catch-up
// item: for four seconds a giant rocket carries the car at the ride's
// speed, the driver keeps steering across the road, and the rider cannot
// be hit. Cars it touches bounce aside; mines it reaches go off harmlessly.
// src/race.ts applies the speed and the road-keeping through rideFloor,
// and ends a ride at the finish line.

export const rideTime = 4
// Immunity after the rocket detaches.
export const rideGrace = .5
// Seconds from ignition to the ride's full speed.
export const rideIgnition = .8
// The verge beside the road stays out of reach while riding: the car's
// side keeps to the road surface (Chassis.limit includes this shoulder).
export const rideShoulder = 1.19
// Target speed in m/s [design]: min(1.2 × boostTop, 100). A boosted seat
// (src/handicap.ts) lifts the ceiling too, so the rocket outruns its car.
export const rideTop = (boostTop:number, wind=1) => Math.min(1.2*boostTop, 100*wind)
// Touch and mine reach, in metres between centres. A rear bump leaves the
// two chassis about two half-lengths apart after the contact resolves.
export const rideTouch = {along:carHalf.length*2+.5, across:carHalf.width+.4} as const
export const rideMineReach = {along:carHalf.length+2.6, across:carHalf.width+2.6} as const

const rocket='ride.rocket'

// The speed the rocket holds a riding seat to, or -1 when the seat is not
// riding. A seat state from the host or from a LAN snapshot reads the same.
export function rideFloor(state:Pick<ItemState,'actives'>|undefined, boostTop:number, wind=1) {
  const run=running(state,'ride')
  if(!run || !(run.left>0)) return -1
  const elapsed=Math.max(0,rideTime+(run.level-1)*1.5-run.left)
  return rideTop(boostTop,wind)*Math.min(1,elapsed/rideIgnition)
}

// The item a shot came from, by the "<kind>.<name>" rule for weapon shots.
const itemOf=(shot:ItemShot)=>{
  const dot=shot.kind.indexOf('.')
  return (dot<0 ? shot.kind : shot.kind.slice(0,dot)) as NonNullable<ItemState['held']>
}
const wrap=(host:ItemHost, gap:number)=>gap-Math.round(gap/host.length)*host.length

interface Ride {touched:Set<number>}
const rides=(host:ItemHost)=>host.memory('ride',()=>new Map<number,Ride>())

export const ride:ItemBehaviour = {
  kind:'ride', replaces:[], shots:[rocket], aimBack:false, guard:false, duration:rideTime,
  use(host,index) {
    // The rocket rights the car: a pose still running ends at ignition, so
    // no lock outlasts the press and the ride shows no flip.
    const s=host.states[index], driver=host.racers[index]
    const run=s.actives?.find(a=>a.kind==='ride')
    if(run)run.left=rideTime+(run.level-1)*1.5
    s.reaction=null
    s.react=0
    if(driver.reaction)driver.reaction=null
    driver.react=0
    rides(host).set(index,{touched:new Set()})
  },
  tick(host,index,_dt,run) {
    const s=host.states[index], rider=host.racers[index]
    if(!run.left){
      // The rocket detaches: a sparkle, and a short grace.
      s.immune=Math.max(s.immune,rideGrace)
      rides(host).delete(index)
      host.event('blast',index,'ride',rider.distance,rider.lateral,index)
      return
    }
    const memory=rides(host).get(index) ?? {touched:new Set<number>()}
    rides(host).set(index,memory)
    for(let j=0;j<host.racers.length;j++){
      if(j===index || memory.touched.has(j) || !host.live(j))continue
      const other=host.racers[j]
      if(Math.abs(other.lateral-rider.lateral)>rideTouch.across)continue
      if(Math.abs(wrap(host,other.distance-rider.distance))>rideTouch.along)continue
      memory.touched.add(j)
      const touch:ItemShot={kind:rocket,owner:index,target:j,distance:rider.distance,lateral:rider.lateral,
        speed:rider.speed,sideSpeed:0,life:0}
      host.strike(j,touch,reactionFor('ride',0,host.helps(j),false).reaction!,{reward:false})
      host.event('blast',j,'ride',other.distance,other.lateral,index)
    }
    // A mine the rocket reaches goes off with nobody hurt, before its own
    // trigger can test the rider (shots travel after the seats tick).
    for(const shot of host.shots){
      if(!shot.kind.startsWith('mine.'))continue
      if(Math.abs(shot.lateral-rider.lateral)>rideMineReach.across)continue
      if(Math.abs(wrap(host,shot.distance-rider.distance))>rideMineReach.along)continue
      host.remove(shot)
      host.event('blast',index,'mine',shot.distance,shot.lateral,shot.owner)
    }
  },
  // The rider cannot be hit: the shot is spent on the rocket.
  block(host,index,shot) {
    const rider=host.racers[index]
    host.event('block',index,itemOf(shot),rider.distance,rider.lateral,shot.owner)
    return true
  },
  // Nothing travels: the rocket rides on the car.
  step:()=>spendShot,
  collide:()=>{},
  forecast:()=>-1,
  // A bot rides at once, while moving.
  bot:(host,index)=>host.racers[index].speed>10,
  validShot:()=>false,
}
