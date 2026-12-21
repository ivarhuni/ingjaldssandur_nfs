import { amp, blastRadius, exposedSeat, reactionFor, type ItemKind as WeaponKind } from './item-core'
import { carHalf, flames, keepShot, spendShot, warningTime, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// The Basúka and the Eltiflaug (decision §2.1, §2.2; Opus cards 1 and 2).
// The Basúka holds three straight rockets, one per press; the Eltiflaug is
// one rocket that chases the next car ahead with the hay bale's chase,
// commit and cut-in maths (ItemHost.chase). Both burst on the first car
// they reach, on the road edge, on another projectile (the Basúka), and
// end their life as a harmless pop the show draws. Every detonation is one
// blast event, so the scene booms once however many cars it reaches.

export const rocketShots = {bazooka:'bazooka.rocket', homing:'homing.rocket'} as const
export const rocketTime = {life:3, spacing:.25, homingLife:7, homingLaunch:.35} as const
// Forward speed in m/s from the shooter's speed and its flames (amp); Back
// fires at a fixed speed.
export const rocketSpeed = (speed:number, reach=1) => Math.max(speed+60*reach,100*reach)
export const rocketBackSpeed = -45
// Sideways m/s per unit of steering at the press, like today's tyre.
export const rocketSteer = 10
// A car within this many metres of the rocket's line takes it.
export const rocketReach = carHalf.width+.35
// Two projectiles this close burst together, if their heights are this
// close too: a rocket flies under a New Year rocket in the sky and still
// clears a mine on the road (lead rule 5).
export const rocketClash = 1.2
export const rocketClashHeight = 2.5
// The homing rocket looks this far ahead for its car; a straight rocket's
// forecast looks as far as its life carries it past traffic.
export const homingRange = 260
export const rocketRange = 180
// The homing launch: today's bale throw.
export const homingLaunchSpeed = (speed:number) => Math.max(speed+30,56)
// Help for a child: up to 3 m/s of sideways correction for an assisted
// shooter's rocket, a homing rocket that steers 20 % harder, and bots that
// take only 35 % of their chances at an assisted driver.
export const assistedAim = 3
export const assistedHoming = 1.2
export const assistedChance = .35
// A pursuer this far behind is worth a rocket fired backwards.
export const backWindow = {near:7, far:35, lane:2.2} as const
// A rocket leaves this far inside the item road edge, which it keeps for
// the first launchClear metres, so one fired from the verge flies on.
export const launchMargin = .1
const launchClear = 30

const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
// The kinds that can answer a rocket before it lands: a guard bubble and
// the Hvellur, plus today's guards while they are still dealt.
const answers:readonly string[] = ['shield','shockwave','wool','spring']

interface Memory {
  // A bot's decision to fire its next charge backwards.
  back:boolean[]
  // Bot ticks so far, per bot.
  ticks:number[]
  // One seeded roll per chance at an assisted driver, kept per bot and
  // target (chanceKey): whether the bot takes it, and the bot tick it last
  // had that car in its sights. Looking at another car leaves it alone.
  chances:Map<number,{take:boolean, seen:number}>
  // Homing rockets that lost their car and fly straight.
  loose:WeakSet<ItemShot>
}
const freshMemory=():Memory=>({back:[],ticks:[],chances:new Map(),loose:new WeakSet()})
const memory=(host:ItemHost)=>host.memory<Memory>('bazooka',freshMemory)
// One key per bot and target; a race has at most 64 seats.
const chanceKey=(bot:number, target:number)=>bot*64+target

// Road-space gap along the course, wrapped to the nearest lap.
const along=(host:ItemHost, delta:number)=>delta-Math.round(delta/host.length)*host.length

// Whether a car can answer a rocket: a bubble, immunity, or a held answer
// that has time to work (a close straight rocket beats a held one).
function covered(host:ItemHost, index:number, time:boolean) {
  const s=host.states[index]
  return s.shield>0 || s.immune>0 || (time && !s.rolling && !!s.held && answers.includes(s.held))
}

// The car this seat's rocket would reach if fired now, or -1. guarded asks
// about a car that can answer it. It counts a plain rocket: a hot one only
// reaches further.
export function rocketTarget(host:ItemHost, index:number, guarded:boolean, kind:'bazooka'|'homing', aim=host.helps(index) ? assistedAim : 0) {
  const d=host.racers[index]
  const target=host.next(index,kind==='homing' ? homingRange : rocketRange)
  if(target<0)return -1
  const rival=host.racers[target]
  const gap=rival.distance-d.distance-2.4
  if(covered(host,target,kind==='homing' || gap>15)!==guarded)return -1
  const across=rival.sideSpeed ?? 0
  if(kind==='homing'){
    // Today's bale forecast: the chase closes the lane while it travels.
    const aim=Math.max(0,gap/Math.max(23,Math.min(53,gap*.34))-.5)
    const lane=rival.lateral+clamp(across*.32,-1.7,1.7)
    return Math.abs(lane-d.lateral)<carHalf.width+aim*6 ? target : -1
  }
  const speed=rocketSpeed(d.speed), relative=speed-rival.speed
  if(relative<=0)return -1
  const t=Math.max(0,gap)/relative
  if(t>rocketTime.life)return -1
  const lane=rival.lateral+clamp(across*Math.min(.45,t),-2,2)
  const path=d.lateral+(d.steer ?? 0)*rocketSteer*t
  if(Math.abs(path)>host.edgeAt(d.distance+gap,path))return -1
  const reach=rocketReach+aim*t
  return Math.abs(path-lane)<=reach ? target : -1
}

// A bot takes a shot at an assisted driver on 35 % of its chances: one
// seeded roll each time that car comes into its sights. A chance ends once
// that car has been out of the bot's sights for two seconds of bot ticks.
const chanceEnds=240
function fair(host:ItemHost, index:number, target:number) {
  if(host.coolingOff(target))return false
  if(!host.helps(target))return true
  const m=memory(host), key=chanceKey(index,target), now=m.ticks[index] ?? 0
  let chance=m.chances.get(key)
  if(!chance || now-chance.seen>chanceEnds)m.chances.set(key,chance={take:host.roll()<assistedChance,seen:now})
  chance.seen=now
  return chance.take
}
// Each bot decision is one bot tick.
function botTick(host:ItemHost, index:number) {
  const ticks=memory(host).ticks
  ticks[index]=(ticks[index] ?? 0)+1
}

// The launch lateral: within the item road edge over the first metres of
// flight, so a rocket fired from the verge never bursts at its own nose.
function launchLateral(host:ItemHost, lateral:number, distance:number, direction:number) {
  let edge=host.edgeAt(distance,lateral)
  // The end of a field can be tens of metres narrower than the launch
  // point. Keep the rocket at the bumper and let it meet the bank in flight.
  if(edge===host.edgeAt(distance)){
    for(let k=10;k<=launchClear;k+=10)edge=Math.min(edge,host.edgeAt(distance+direction*k,lateral))
  }
  edge-=launchMargin
  return clamp(lateral,-edge,edge)
}

// The car nearest a point, the owner included, for the blast event's seat:
// its word is hidden in that car's own view, so a burst by the shooter's
// nose never shows over the shooter's car. With no live car, the owner.
function nearest(host:ItemHost, distance:number, lateral:number, owner:number) {
  let best=owner, closest=Infinity
  for(let j=0;j<host.racers.length;j++){
    if(!host.live(j))continue
    const r=host.racers[j]
    const gap=Math.hypot(along(host,r.distance-distance),r.lateral-lateral)
    if(gap<closest){closest=gap;best=j}
  }
  return best
}

function burst(host:ItemHost, kind:WeaponKind, racer:number, {owner,heat}:ItemShot, distance:number, lateral:number) {
  const event=host.event('blast',racer,kind,distance,lateral,owner)
  event.radius=blastRadius(kind,amp(heat))
  return Object.assign(event,flames(heat))
}

function reaction(host:ItemHost, kind:WeaponKind, index:number, offset:number, heat?:number, edge=false) {
  const car=host.racers[index].car?.id ?? ''
  return reactionFor(kind,offset,host.helps(index),exposedSeat(car),{edge,heat}).reaction
}

// A rocket that reaches the road edge bursts there and bounces the cars
// within 2.5 m, further when hot; the owner is never caught by their own burst.
function edgeBurst(host:ItemHost, shot:ItemShot, kind:WeaponKind) {
  burst(host,kind,nearest(host,shot.distance,shot.lateral,shot.owner),shot,shot.distance,shot.lateral)
  for(let j=0;j<host.racers.length;j++){
    if(j===shot.owner || !host.live(j))continue
    const r=host.racers[j]
    const class_=reaction(host,'bazooka',j,Math.hypot(along(host,r.distance-shot.distance),r.lateral-shot.lateral),shot.heat,true)
    if(class_)host.strike(j,shot,class_,{reward:false})
  }
  return spendShot
}

// Another projectile this rocket meets in this tick, if any. A slick on
// the road is not a projectile; the closing speed sweeps the window.
function clash(host:ItemHost, shot:ItemShot, dt:number) {
  for(const other of host.shots){
    if(other===shot || other.kind==='oil' || other.owner===shot.owner && other.kind===shot.kind && shot.level)continue
    if(Math.abs(other.lateral-shot.lateral)>rocketClash)continue
    if(Math.abs(host.height(other)-host.height(shot))>=rocketClashHeight)continue
    if(Math.abs(along(host,other.distance-shot.distance))<=rocketClash+Math.abs(shot.speed-other.speed)*dt)return other
  }
}

// A straight rocket: warn on its line, meet projectiles, burst on the edge,
// then the first car on its line.
function straight(host:ItemHost, shot:ItemShot, dt:number, kind:WeaponKind):number {
  host.warnPath(shot,0)
  const other=clash(host,shot,dt)
  if(other){
    if(other.kind==='balebomb.bale' && other.level===2 && !other.pierced)other.pierced=true
    else host.remove(other)
    const distance=shot.distance+along(host,other.distance-shot.distance)/2, lateral=(shot.lateral+other.lateral)/2
    burst(host,'bazooka',nearest(host,distance,lateral,shot.owner),shot,distance,lateral)
    return spendShot
  }
  if(host.move(shot,dt))return edgeBurst(host,shot,kind)
  return host.contact(shot,Math.min(4,rocketReach*amp(shot.heat)+.9*((shot.level ?? 1)-1)))
}

function hit(host:ItemHost, shot:ItemShot, racer:number, kind:WeaponKind) {
  const r=host.racers[racer]
  burst(host,kind,racer,shot,shot.distance,shot.lateral)
  // A direct homing hit always takes its class; a straight rocket flips
  // only near the car's centre line.
  host.strike(racer,shot,reaction(host,kind,racer,kind==='homing' ? 0 : Math.abs(r.lateral-shot.lateral),shot.heat) ?? 'spin')
}

// A bot fires backwards at a pursuer in its wake (never on Rookie), and on
// Pro at a homing rocket closing on it from behind.
function backChance(host:ItemHost, index:number) {
  if(host.difficulty==='rookie')return false
  const d=host.racers[index]
  for(let j=0;j<host.racers.length;j++){
    if(j===index || !host.live(j))continue
    const r=host.racers[j]
    const gap=along(host,d.distance-r.distance)-3-carHalf.length
    if(gap>=backWindow.near && gap<=backWindow.far && Math.abs(d.lateral-r.lateral)<backWindow.lane &&
      !covered(host,j,true) && fair(host,index,j))return true
  }
  if(host.difficulty!=='pro')return false
  for(const shot of host.shots){
    if(shot.kind!==rocketShots.homing || shot.target!==index)continue
    const gap=along(host,d.distance-shot.distance)
    if(gap>3 && gap<60 && Math.abs(d.lateral-shot.lateral)<backWindow.lane)return true
  }
  return false
}

export const bazooka:ItemBehaviour = {
  kind:'bazooka', replaces:['tyre'], shots:[rocketShots.bazooka], aimBack:true, guard:false,
  charges:3, spacing:rocketTime.spacing,
  use(host,index,{back,heat,air,level=1}) {
    const m=memory(host), speed=rocketSpeed(host.racers[index].speed,amp(heat))
    back||=!!m.back[index]
    m.back[index]=false
    const d=host.racers[index]
    let side=back ? 0 : (d.steer ?? 0)*rocketSteer
    const aim=assistedAim*(Number(host.helps(index))+Number(!!air))
    if(!back && aim){
      // Nudge an assisted child's rocket towards the car it would reach.
      const target=air ? host.next(index,rocketRange) : rocketTarget(host,index,false,'bazooka',aim)
      if(target>=0){
        const rival=host.racers[target]
        const t=Math.max(.05,(rival.distance-d.distance-2.4)/Math.max(1,speed-rival.speed))
        side+=clamp((rival.lateral-d.lateral)/t-side,-aim,aim)
      }
    }
    const distance=d.distance+(back ? -3 : 2.4)
    host.launch({kind:rocketShots.bazooka,owner:index,target:-1,distance,lateral:launchLateral(host,d.lateral,distance,back ? -1 : 1),
      speed:back ? rocketBackSpeed : speed,sideSpeed:side,life:rocketTime.life,...level===1?{}:{level},...flames(heat),...air ? {air} : {}})
  },
  step:(host,shot,dt)=>straight(host,shot,dt,'bazooka'),
  collide:(host,shot,racer)=>hit(host,shot,racer,'bazooka'),
  forecast:(host,index,guarded)=>rocketTarget(host,index,guarded,'bazooka'),
  bot(host,index) {
    botTick(host,index)
    const target=rocketTarget(host,index,false,'bazooka')
    if(target>=0 && fair(host,index,target))return true
    if(!backChance(host,index))return false
    memory(host).back[index]=true
    return true
  },
  validShot:shot=>shot.kind===rocketShots.bazooka && shot.life<=rocketTime.life+.01,
}

export const homing:ItemBehaviour = {
  kind:'homing', replaces:['bale'], shots:[rocketShots.homing], aimBack:true, guard:false,
  use(host,index,{back,heat,level=1}) {
    const d=host.racers[index]
    // A rear rocket flies straight down this lane, like today's rear bale.
    const distance=d.distance+(back ? -3 : 2.4)
    const targets=level>1 && !back ? host.racers.map((r,j)=>({j,gap:r.distance-d.distance}))
      .filter(({j,gap})=>host.live(j) && gap>0 && gap<=homingRange*amp(heat)).sort((a,b)=>a.gap-b.gap) : []
    for(let k=0;k<level;k++){
      const target=back ? -1 : level===1 ? host.next(index,homingRange*amp(heat)) : targets[k]?.j ?? -1
      const lane=d.lateral+(k-(level-1)*.5)*1.4
      host.launch({kind:rocketShots.homing,owner:index,target,distance,lateral:launchLateral(host,lane,distance,back ? -1 : 1),
        speed:back ? rocketBackSpeed : homingLaunchSpeed(d.speed),sideSpeed:0,life:rocketTime.homingLife,
        ...level===1?{}:{level},...flames(heat)})
    }
  },
  step(host,shot,dt) {
    const loose=memory(host).loose
    const airborne=shot.life-rocketTime.homingLife+rocketTime.homingLaunch
    if(shot.speed<0)return straight(host,shot,dt,'homing')
    if(shot.target>=0 && !loose.has(shot)){
      host.chase(shot,dt,airborne)
      if(host.helps(shot.owner))shot.sideSpeed*=assistedHoming
    }
    // With no car left to chase it flies on as a straight rocket.
    if(shot.target<0 && !loose.has(shot)){
      loose.add(shot)
      shot.sideSpeed=0
    }
    if(loose.has(shot)){
      if(airborne>0){host.move(shot,dt);return keepShot}
      return straight(host,shot,dt,'homing')
    }
    if(host.move(shot,dt) && airborne<=0)return edgeBurst(host,shot,'homing')
    if(airborne>0 || shot.target<0)return keepShot
    const j=host.contact(shot,carHalf.width,shot.target)
    // Only a warned car takes it, and a last-second cut-in cannot take an
    // unannounced hit: today's bale rule.
    if(j>=0){
      const warned=host.warned(shot)
      if(warned===undefined || warned+1e-8<.5 || warned>warningTime)return keepShot
    }
    return j
  },
  collide:(host,shot,racer)=>hit(host,shot,racer,'homing'),
  forecast:(host,index,guarded)=>rocketTarget(host,index,guarded,'homing'),
  bot(host,index) {
    botTick(host,index)
    const target=rocketTarget(host,index,false,'homing')
    return target>=0 && fair(host,index,target)
  },
  validShot:shot=>shot.kind===rocketShots.homing && shot.life<=rocketTime.homingLife+.01,
}

export const rocketBehaviours:readonly ItemBehaviour[] = [bazooka,homing]
