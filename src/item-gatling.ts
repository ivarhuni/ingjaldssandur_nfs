import { amp, reactionFor, reactionSpec, type ReactionClass } from './item-core'
import { hitCost } from './item-flight'
import { flames, keepShot, running, spendShot, type ItemBehaviour, type ItemHost, type StrikeOptions } from './item-seam'
import type { ItemDriver, ItemShot } from './race-items'

// Boltabyssa: one press fires the whole burst. The host tests a cone every
// tick of the burst; each tick that finds a car is one pelt. The balls on
// screen are drawn from the stream shot (item-gatling-show.ts), so the wire
// carries one shot per firing car and aggregated hit events.

export const gatlingTime = {
  ticks:12, tick:.1,
  // Pelts on one target are struck together at most this often.
  batch:.3,
  // The stream outlives its last tick by a little, so every tick runs.
  life:1.25,
} as const
// A hot burst fires more balls at the same beat: 14, 17 or 19 of them. Its
// stream lives as much longer.
export const burstTicks = (heat?:number,level=1) => Math.round((gatlingTime.ticks+8*(level-1))*amp(heat))
export const streamLife = (heat?:number,level=1) => gatlingTime.life+(burstTicks(heat,level)-gatlingTime.ticks)*gatlingTime.tick
// Metres: the cone reaches this far ahead; Back reaches this share of it.
export const gatlingReach = {ahead:35, back:.6, bot:30} as const
// A bot fires on this share of its chances at an assisted human.
export const botAssistedShare = .35
// Pelts a guard soaks before it pops.
export const guardPelts = 8
export const streamShot = 'gatling.stream'
// The muzzle sits this far ahead of (or behind) the car's centre.
const muzzle = 2.4

// Half the cone's width at a gap, for a plain or an assisted shooter.
export const coneHalfWidth = (gap:number, assisted:boolean) => assisted ? 2.2+.05*gap : 1.4+.04*gap

interface Burst {
  back:boolean
  fired:number
  // Pelts per target in this burst, and pelts not yet struck.
  pelts:Map<number,number>
  waiting:Map<number,number>
  spun:Set<number>
}
interface Memory {
  bursts:WeakMap<ItemShot,Burst>
  // Pelts a target's guard has soaked since it went up.
  soaked:Map<number,number>
  // A bot's last decision on an assisted human: target and verdict.
  spare:Map<number,{target:number, fire:boolean}>
}
const memory = (host:ItemHost) => host.memory<Memory>('gatling',()=>({bursts:new WeakMap(),soaked:new Map(),spare:new Map()}))

// The car's heading relative to the road. Steering aims the cone.
const heading = (driver:ItemDriver) => {
  const yaw=(driver as {yaw?:number}).yaw
  if(Number.isFinite(yaw)) return yaw!
  const across=driver.sideSpeed ?? 0
  return across ? Math.atan2(across,Math.max(1,driver.speed)) : 0
}

// The nearest live car in the cone, ahead (or behind for Back), or -1. wide
// is the share a hot burst adds to the cone's width (amp).
export function coneTarget(host:Pick<ItemHost,'racers'|'live'|'helps'>, index:number, back=false,
  reach:number=gatlingReach.ahead*(back ? gatlingReach.back : 1), wide=1, air=false) {
  const owner=host.racers[index]
  const slope=Math.tan(heading(owner))
  const assisted=air || host.helps(index)
  let best=-1, nearest=Infinity
  for(let j=0;j<host.racers.length;j++){
    if(j===index || !host.live(j)) continue
    const other=host.racers[j]
    const gap=(other.distance-owner.distance)*(back ? -1 : 1)
    if(gap<=0 || gap>reach || gap>=nearest) continue
    const line=owner.lateral+slope*gap*(back ? -1 : 1)
    if(Math.abs(other.lateral-line)>coneHalfWidth(gap,assisted)*wide) continue
    best=j
    nearest=gap
  }
  return best
}

// The least speed a stream carries, so its sign tells Back fire even from a
// stopped car, after the wire's rounding to a thousandth.
export const streamCrawl = .01
// The stream rides the firing car, nose along its fire direction.
function follow(shot:ItemShot, owner:ItemDriver, back:boolean) {
  const direction=back ? -1 : 1
  shot.distance=owner.distance+direction*muzzle
  shot.lateral=owner.lateral
  shot.speed=direction*Math.max(streamCrawl,Math.min(owner.speed,299))
  shot.sideSpeed=0
}

// A guard that is up, not yet popped.
const guarding = (state:{shield:number, immune:number}) => state.shield>0 && !(state.immune>0)

// The pelts waiting for one target go as one strike: a wobble per pelt, or
// the spin once the burst's count reaches the target's limit. A guard soaks
// pelts until the guardPelts-th pops it. Pelts on a car that is immune with
// no guard up (spun, or its guard just popped) drop: a block there would
// read as a guard the car does not have.
function strike(host:ItemHost, shot:ItemShot, burst:Burst, victim:number) {
  const count=burst.waiting.get(victim) ?? 0
  if(!count) return
  burst.waiting.delete(victim)
  const immune=host.states[victim]
  if(immune.immune>0 && !(immune.shield>0)) return
  const assisted=host.helps(victim)
  const pelts=burst.pelts.get(victim) ?? 0
  const spin=!burst.spun.has(victim) && reactionFor('gatling',0,assisted,false,{pelts}).reaction==='spin'
  const reaction:ReactionClass=spin ? 'spin' : 'wobble'
  if(spin) burst.spun.add(victim)
  const state=host.states[victim], soaked=memory(host).soaked
  if(!(state.shield>0)) soaked.delete(victim)
  const guarded=guarding(state)
  const options:StrikeOptions={count,reward:spin}
  if(guarded){
    const total=(soaked.get(victim) ?? 0)+count
    soaked.set(victim,total)
    options.soak=total<guardPelts
    if(!options.soak) soaked.delete(victim)
  }
  const driver=host.racers[victim], before=driver.speed, last=host.events.at(-1)
  host.strike(victim,shot,reaction,options)
  const event=host.events.at(-1)
  const struck=event!==last && event?.kind==='hit' && event.racer===victim
  // strike costs one pelt (or the spin) at the hit's severity; the other
  // pelts in the batch cost a wobble each at the same severity.
  if(struck && count>1 && before>0){
    const severity=(1-driver.speed/before)/(1-(spin ? hitCost.spin.blow : reactionSpec.wobble.speed))
    driver.speed*=(1-(1-reactionSpec.wobble.speed)*severity)**(count-1)
  }
}

function fire(host:ItemHost, shot:ItemShot, burst:Burst) {
  const k=amp(shot.heat)
  const victim=coneTarget(host,shot.owner,burst.back,gatlingReach.ahead*(burst.back ? gatlingReach.back : 1)*k,k,shot.air)
  burst.fired++
  // The stream names the car it pelted last, for the show and the HUD.
  if(victim!==shot.target){
    if(host.warned(shot)!==undefined) host.clearWarning(shot)
    shot.target=victim
  }
  if(victim<0) return
  const pelts=(burst.pelts.get(victim) ?? 0)+1
  // A longer stream may find new rivals, but a driver using assist pays
  // at most the cost of the ordinary twelve-pelt burst.
  if(pelts>gatlingTime.ticks && host.helps(victim))return
  burst.pelts.set(victim,pelts)
  burst.waiting.set(victim,(burst.waiting.get(victim) ?? 0)+1)
  // A child in assisted Rookie is warned at the first pelt: the host lands
  // a hit on them only after a second of warning, and the twelfth pelt
  // comes 1.1 s after the first.
  if(pelts===1 && host.helps(victim) && host.difficulty==='rookie' && victim<host.localCount &&
    host.warned(shot)===undefined) host.alert(shot,victim)
  if(reactionFor('gatling',0,host.helps(victim),false,{pelts}).reaction==='spin' && !burst.spun.has(victim))
    strike(host,shot,burst,victim)
  // The pelt that pops a guard strikes at once, whatever the batch.
  else if(guarding(host.states[victim]) &&
    (memory(host).soaked.get(victim) ?? 0)+(burst.waiting.get(victim) ?? 0)>=guardPelts) strike(host,shot,burst,victim)
}

function settle(host:ItemHost, shot:ItemShot, burst:Burst) {
  for(const victim of [...burst.waiting.keys()]) if(host.live(victim)) strike(host,shot,burst,victim)
  burst.waiting.clear()
}

export const gatling:ItemBehaviour = {
  kind:'gatling',
  replaces:[],
  shots:[streamShot],
  aimBack:true,
  guard:false,
  // The drum runs for the whole burst: the HUD drains the icon.
  duration:gatlingTime.tick*(gatlingTime.ticks-1)+gatlingTime.tick,
  use(host, index, {back,heat,air,level=1}) {
    const owner=host.racers[index]
    const shot:ItemShot={kind:streamShot,owner:index,target:-1,distance:owner.distance,lateral:owner.lateral,
      speed:0,sideSpeed:0,life:streamLife(heat,level),...level===1 ? {} : {level},...flames(heat),...air ? {air} : {}}
    const run=running(host.states[index],'gatling')
    if(run) run.left=burstTicks(heat,level)*gatlingTime.tick
    follow(shot,owner,back)
    memory(host).bursts.set(shot,{back,fired:0,pelts:new Map(),waiting:new Map(),spun:new Set()})
    host.launch(shot)
  },
  step(host, shot) {
    const bursts=memory(host).bursts
    let burst=bursts.get(shot)
    if(!burst) bursts.set(shot,burst={back:shot.speed<0,fired:0,pelts:new Map(),waiting:new Map(),spun:new Set()})
    if(!host.live(shot.owner)){settle(host,shot,burst);return spendShot}
    follow(shot,host.racers[shot.owner],burst.back)
    const elapsed=streamLife(shot.heat,shot.level)-shot.life, ticks=burstTicks(shot.heat,shot.level)
    const batch=Math.round(gatlingTime.batch/gatlingTime.tick)
    while(burst.fired<ticks && elapsed+1e-9>=burst.fired*gatlingTime.tick){
      fire(host,shot,burst)
      if(burst.fired%batch===0) settle(host,shot,burst)
    }
    if(burst.fired<ticks) return keepShot
    settle(host,shot,burst)
    return spendShot
  },
  // The stream never touches a car itself; its ticks strike.
  collide() {},
  forecast(host, index, guarded) {
    const target=coneTarget(host,index)
    if(target<0) return -1
    const state=host.states[target]
    return (state.immune>0 || state.shield>0)===guarded ? target : -1
  },
  // Fire while a car sits in the cone within 30 m, never at a guarded or
  // immune car, and at an assisted human on 35 % of chances.
  bot(host, index) {
    const target=coneTarget(host,index,false,gatlingReach.bot)
    if(target<0) return false
    const state=host.states[target]
    if(state.shield>0 || state.immune>0) return false
    if(!host.helps(target) || target>=host.localCount) return true
    const spare=memory(host).spare
    let verdict=spare.get(index)
    if(verdict?.target!==target) spare.set(index,verdict={target,fire:host.roll()<botAssistedShare})
    return verdict.fire
  },
  validShot(shot) {
    return shot.kind===streamShot && shot.life>=0 && shot.life<=streamLife(shot.heat,shot.level)+1e-6 && shot.sideSpeed===0
  },
}
