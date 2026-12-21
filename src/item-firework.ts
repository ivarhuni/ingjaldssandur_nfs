import { amp, blastRadius, reactionFor, shockwaveClear, type ReactionClass } from './item-core'
import { flames, keepShot, spendShot, warningTime, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Áramótaraketta, the New Year rocket (decision §2.2, Opus card 9). A
// catch-up item: it climbs over the pack, picks the leader until the last
// 1.5 s, then dives and bursts over 7 m. The leader flips (an assisted
// leader bounces) and cars near the burst bounce. Counters: a guard blocks
// it, a Hvellur set off while its gold ring is on the target pops it high
// and harmless (item-shockwave.ts; lead rule 6), and a boost running at
// impact softens the flip to a bounce.

export const fireworkFlight = 3
// The last stretch of the flight: the target is fixed and its shadow shows.
export const fireworkWindow = 1.5
// A little life past the burst so the shot never expires before it.
export const fireworkLife = fireworkFlight+.25
// Apex height in metres over the road, for the show [design].
export const fireworkApex = 34
// The cup on the roof the rocket lifts off from, in metres over the road.
export const fireworkCup = 2.2
// A Hvellur that went off within this long before the dive bursts the
// rocket harmlessly here too; its wind-up comes first [design]. The
// Hvellur's own blast already pops it anywhere under the gold ring.
export const shockwaveCounter = {window:.3, windUp:.25} as const
export const fireworkShot = 'firework.rocket'

// Seconds since launch; zero while the rocket waits on its car for the
// sky to clear (one firework in flight per race).
export const fireworkAge = (shot:Pick<ItemShot,'life'>) => Math.min(fireworkFlight,Math.max(0,fireworkLife-shot.life))
// Height over the road at an age: an eased lift-off from the cup (about
// 3 m at 0.3 s, under 10 m at 0.6 s, so the shooter sees it go), the apex
// as the window opens, then the dive onto the target. The show draws it;
// the simulation reads it only for shots meeting in the air (a rocket
// passes under it), and the wire never carries it.
export function fireworkHeight(age:number) {
  const climb=fireworkFlight-fireworkWindow
  if(age<=0) return fireworkCup
  if(age<climb){
    const u=age/climb
    return fireworkCup+(fireworkApex-fireworkCup)*u*u*u*(4-3*u)
  }
  const u=Math.min(1,(age-climb)/fireworkWindow)
  return fireworkApex*(1-u*u)
}

const started=(shot:ItemShot)=>fireworkLife-shot.life>1e-9
// The live car furthest along, other than the owner, or -1.
export function fireworkTarget(host:Pick<ItemHost,'racers'|'live'>, owner:number, rank=1) {
  if(rank>1)return host.racers.map((car,j)=>({j,d:car.distance})).filter(r=>r.j!==owner && host.live(r.j))
    .sort((a,b)=>b.d-a.d)[rank-1]?.j ?? -1
  let target=-1
  for(let j=0;j<host.racers.length;j++){
    if(j===owner || !host.live(j))continue
    if(target<0 || host.racers[j].distance>host.racers[target].distance)target=j
  }
  return target
}
const inFlight=(host:ItemHost)=>host.shots.some(shot=>shot.kind===fireworkShot)

// What the burst does to the car at this offset: the target's class, or the
// bounce within the radius.
function burstClass(host:ItemHost, shot:ItemShot, j:number, offset:number):ReactionClass|null {
  if(j===shot.target){
    // A boost running at impact softens the hit to a bounce.
    if(host.states[j].turbo>0)return 'bounce'
    return reactionFor('firework',0,host.helps(j),false,{target:true}).reaction
  }
  return reactionFor('firework',offset,host.helps(j),false,{heat:shot.heat}).reaction
}

// A Hvellur that went off near the burst point just before the dive.
function popped(host:ItemHost, distance:number, lateral:number) {
  for(const e of host.events){
    if(e.kind!=='use' || e.item!=='shockwave')continue
    const since=e.age-shockwaveCounter.windUp
    if(since<-1e-9 || since>shockwaveCounter.window+1e-9)continue
    const user=host.racers[e.racer]
    if(!user || Math.hypot(user.distance-distance,user.lateral-lateral)>shockwaveClear)continue
    return e.racer
  }
  return -1
}

function burst(host:ItemHost, shot:ItemShot) {
  const target=shot.target
  const blocker=popped(host,shot.distance,shot.lateral)
  if(blocker>=0){
    // High and harmless: sparks over the Hvellur, nobody hurt.
    host.event('block',blocker,'firework',shot.distance,shot.lateral,shot.owner)
    return
  }
  const radius=blastRadius('firework',amp(shot.heat))
  const blast=host.event('blast',target>=0 ? target : shot.owner,'firework',shot.distance,shot.lateral,shot.owner)
  blast.radius=radius
  Object.assign(blast,flames(shot.heat))
  for(let j=0;j<host.racers.length;j++){
    if(j===shot.owner || !host.live(j))continue
    const car=host.racers[j]
    const gap=car.distance-shot.distance
    const offset=Math.hypot(gap-Math.round(gap/host.length)*host.length,car.lateral-shot.lateral)
    if(j!==target && offset>radius)continue
    const reaction=burstClass(host,shot,j,offset)
    if(reaction)host.strike(j,shot,reaction,{reward:false})
  }
}

export const firework:ItemBehaviour = {
  kind:'firework', replaces:[], shots:[fireworkShot], aimBack:false, guard:false,
  use(host,index,{heat,level=1}) {
    const d=host.racers[index]
    for(let rank=1;rank<=level;rank++){
      const target=fireworkTarget(host,index,rank)
      if(rank>1 && target<0)break
      host.launch({kind:fireworkShot,owner:index,target,distance:d.distance,lateral:d.lateral,
        speed:0,sideSpeed:0,life:fireworkLife+.6*(rank-1),...flames(heat),...level===1?{}:{level,rank}})
    }
  },
  step(host,shot,dt) {
    const owner=host.racers[shot.owner]
    const before=fireworkLife-shot.life-dt
    if(shot.rank && shot.rank>1 && before<0){
      shot.distance=owner.distance
      shot.lateral=owner.lateral
      return keepShot
    }
    if(before<1e-9 && host.shots.some(other=>other!==shot && other.kind===fireworkShot && started(other) &&
       !(shot.rank && other.owner===shot.owner && other.rank))){
      // Another rocket is in the sky: wait on the car, fuse lit.
      shot.life=fireworkLife
      shot.distance=owner.distance
      shot.lateral=owner.lateral
      shot.speed=owner.speed
      return keepShot
    }
    const age=fireworkLife-shot.life
    const climb=fireworkFlight-fireworkWindow
    // Before the window the rocket follows whoever leads; then it is fixed.
    if(age<=climb+1e-9 && host.warned(shot)===undefined){
      const leader=fireworkTarget(host,shot.owner,shot.rank)
      if(leader!==shot.target)shot.target=leader
    }
    const target=shot.target
    if(target>=0 && host.live(target)){
      const car=host.racers[target]
      const left=climb-age
      if(left>1e-9){
        // Arc over the pack to arrive above the target as the window opens.
        // This tick's step began left + dt before the window.
        const remaining=left+dt
        shot.speed=Math.max(0,(car.distance+car.speed*left-shot.distance)/remaining)
        shot.distance+=shot.speed*dt
        shot.lateral+=(car.lateral-shot.lateral)*dt/remaining
      } else {
        // Hover over the target while it dives, so its shadow stays on it.
        shot.speed=car.speed
        shot.distance=car.distance
        shot.lateral=car.lateral
      }
      // The warning runs to the burst: the one-second rule holds.
      if(fireworkFlight-age<=warningTime+1e-9 && host.warned(shot)===undefined)host.alert(shot,target)
    } else {
      // Nobody left to lead (or the target finished): it bursts where it is.
      if(target>=0)host.clearWarning(shot)
      shot.target=-1
      shot.distance+=shot.speed*dt
    }
    if(age+1e-9<fireworkFlight)return keepShot
    burst(host,shot)
    return spendShot
  },
  collide:()=>{},
  height:shot=>fireworkHeight(fireworkAge(shot)),
  forecast(host,index,guarded) {
    const target=fireworkTarget(host,index)
    if(target<0)return -1
    const s=host.states[target]
    return (s.shield>0 || s.immune>0)===guarded ? target : -1
  },
  // Rookie bots never use it (Opus §5.5); an assisted child's automatic
  // use still does. Bots wait for a clear sky and an open target.
  bot(host,index) {
    if(host.difficulty==='rookie' && !host.helps(index))return false
    if(inFlight(host))return false
    const target=fireworkTarget(host,index)
    if(target<0 || host.coolingOff(target))return false
    const s=host.states[target]
    return !s.shield && !s.immune
  },
  validShot:shot=>shot.kind===fireworkShot && shot.life>0 && shot.life<=fireworkLife+.6*((shot.rank ?? 1)-1)+1e-6 && shot.speed>=0,
}
