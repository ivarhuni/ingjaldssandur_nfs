import { makePocket, type Pocket, type Running } from './item-rack'
import type { Heat } from './item-core'
import { itemBehaviours } from './item-behaviours'
import { itemBuckets, reactionClasses, reactionPoses } from './item-core'
import { isFlight } from './item-flight'
import { maxBlastRadius, maxPelts } from './item-seam'
import { itemKinds, itemTime, type ItemEvent, type ItemShot, type ItemState, type RaceItems } from './race-items'

// Gate geometry comes from the shared circuit seed. Only occupied gates need
// to travel over the wire. Positions and timers use mm and ms precision so
// twelve seats plus a busy pack of shots and impacts fit the 24 KiB envelope.
// Send the last cog per driver so even a delayed frame hides it for the
// right driver while leaving it available for everyone else.
// Reaction and charge fields are left out at their defaults, like the other
// optional fields, so an idle seat costs no extra bytes.
// Keep held and charges in place. Back pockets travel as compact rows,
// with the host's event id so the two reels of a twin never alias.
type Back=[Pocket['kind'],Pocket['level'],number,Pocket['hot'],number,Pocket['lane'],number]
type Active=[Running['kind'],number,Heat,Running['level']]
type Wired = 'reaction'|'react'|'charges'|'active'|'activeLeft'|'trail'|'fumble'|'sog'|'sogReady'|'wake'
type SeatPower = Omit<ItemState,Wired|'rack'|'actives'> & Partial<Pick<ItemState,Wired>> &
  { queued?:boolean, turboDuration?:number, autoTimer?:number, pickup?:number,
    level?:2|3, hot?:1, front?:[Pocket['lane'],number], rack?:Back[], actives?:Active[], preview?:Heat }
export interface PowerFrame {
  states:SeatPower[]
  shots:ItemShot[]
  events:ItemEvent[]
  cooling:[number,number][]
}

export const roundForWire=(value:number)=>Math.round(value*1000)/1000
const finite=(value:number,limit:number)=>Number.isFinite(value) && Math.abs(value)<=limit
const duration=(value:number)=>value>=0 && finite(value,60)
const lane=(v:ItemShot|ItemEvent)=>finite(v.distance,100000) && finite(v.lateral,100)
const slot=(value:number,count:number)=>Number.isInteger(value) && value>=0 && value<count
const level=(v:number)=>v===1 || v===2 || v===3
const entry=(v:{heat?:number,level?:number})=>(v.heat===undefined || level(v.heat)) &&
  (v.level===undefined || v.level===2 || v.level===3)
const ticket=(lane:number,id:number)=>slot(lane+1,3) && Number.isSafeInteger(id) && id>=-1
const effectNames=['pickup','reveal','use','hit','block','pad','mud','warning','blast','style','full','switch']
// Any event may name the seat behind it. A pelt count rides on a hit or a
// block; a blast without a radius takes its item's own size in the scene.
const struck=(e:ItemEvent)=>e.kind==='hit' || e.kind==='block'
const timers=['rolling','shield','magnet','turbo','pad','slow','slip','hit','immune','warning'] as const
// A flight carries its side, its strength and its lot, and nothing else ever travels with a mark.
const markKeys=['kind','pose','soft','side','power','seed']
const mark=(m:ItemState['reaction'])=>m===null || (!!m && typeof m==='object' &&
  reactionClasses.includes(m.kind) && typeof m.soft==='boolean' && Object.keys(m).every(k=>markKeys.includes(k)) &&
  (isFlight(m.pose) ? (m.side===-1 || m.side===1) && finite(m.power!,1.6) && m.power!>=.4 && slot(m.seed!,256)
    : reactionPoses.includes(m.pose) && Object.keys(m).length===3))

export function validPowers(f:PowerFrame,count:number,gates:RaceItems['gates'],
  available:RaceItems['availableKinds']=itemKinds) {
  const known=(item:ItemState['held'])=>item===null || available.includes(item)
  return !!f && Array.isArray(f.states) && f.states.length===count &&
    f.states.every(s=>s && known(s.held) && timers.every(k=>duration(s[k])) &&
      entry(s) && (s.hot===undefined || s.hot===1) &&
      (s.front===undefined || (Array.isArray(s.front) && s.front.length===2 && ticket(s.front[0],s.front[1]))) &&
      (s.preview===undefined || slot(s.preview,4)) &&
      (s.rack===undefined || (s.held!==null && Array.isArray(s.rack) && s.rack.length<=2 &&
        s.rack.every(p=>Array.isArray(p) && p.length===7 && available.includes(p[0]) && level(p[1]) &&
          slot(p[2],9) && slot(p[3],2) && duration(p[4]) && ticket(p[5],p[6])))) &&
      (s.actives===undefined || (Array.isArray(s.actives) && s.actives.length>0 && s.actives.length<=3 &&
        s.actives.every(a=>Array.isArray(a) && a.length===4 && available.includes(a[0]) && duration(a[1]) &&
          slot(a[2],4) && level(a[3])) && s.actives[0][0]===s.active)) &&
      (s.trail===undefined || typeof s.trail==='boolean') &&
      (s.sog===undefined || duration(s.sog) && s.sog<=1) &&
      (s.sogReady===undefined || duration(s.sogReady) && s.sogReady<=4) &&
      (s.wake===undefined || slot(s.wake,count)) &&
      (s.fumble===undefined || duration(s.fumble) && s.fumble<=.5) &&
      (s.reaction===undefined || mark(s.reaction)) && (s.react===undefined || duration(s.react)) &&
      (s.charges===undefined || (Number.isInteger(s.charges) && s.charges>=0 && s.charges<=8)) &&
      (s.active===undefined || known(s.active)) &&
      (s.activeLeft===undefined || (s.active!==undefined && duration(s.activeLeft))) &&
      (s.pickup===undefined || slot(s.pickup,gates.length) && gates[s.pickup].kind==='crate') &&
      (s.queued===undefined || typeof s.queued==='boolean') &&
      (s.autoTimer===undefined || (duration(s.autoTimer) && s.autoTimer<=itemTime.autoUse)) &&
      (s.turboDuration===undefined || (duration(s.turboDuration) && s.turboDuration>0))) &&
    Array.isArray(f.cooling) && f.cooling.length<=128 &&
    f.cooling.every(c=>Array.isArray(c) && c.length===2 && slot(c[0],gates.length) && duration(c[1])) &&
    Array.isArray(f.shots) && f.shots.length<=32 &&
    f.shots.every(s=>s && entry(s) && itemBehaviours.validShot(s,available) &&
      (s.air===undefined || s.air===true) && (s.pierced===undefined || s.pierced===true) &&
      (s.fraction===undefined || s.fraction>0 && finite(s.fraction,1)) &&
      (s.rank===undefined || slot(s.rank,count)) &&
      (s.id===undefined || (Number.isSafeInteger(s.id) && s.id>0)) &&
      slot(s.owner,count) && (s.target===-1 || slot(s.target,count)) && lane(s) &&
      finite(s.speed,300) && finite(s.sideSpeed,100) && duration(s.life)) &&
    Array.isArray(f.events) && f.events.length<=32 &&
    f.events.every(e=>e && Number.isSafeInteger(e.id) && e.id>=0 && effectNames.includes(e.kind) &&
      entry(e) && (e.tags===undefined || slot(e.tags,512)) &&
      (e.auto===undefined || e.kind==='switch' && e.auto===true) &&
      (e.traded===undefined || (e.kind==='pickup' && e.traded!==null && known(e.traded))) &&
      (e.bucket===undefined || (e.kind==='pickup' && itemBuckets.includes(e.bucket))) &&
      (e.owner===undefined || slot(e.owner,count)) &&
      (e.reaction===undefined || (e.kind==='hit' && reactionClasses.includes(e.reaction))) &&
      (e.count===undefined || (struck(e) && Number.isInteger(e.count) && e.count>=1 && e.count<=maxPelts)) &&
      (e.radius===undefined || (e.kind==='blast' && e.radius>0 && finite(e.radius,maxBlastRadius))) &&
      slot(e.racer,count) && known(e.item) && lane(e) && duration(e.age))
}

export function readPowers(items:RaceItems):PowerFrame {
  const cooling:[number,number][]=[]
  for(let i=0;i<items.gates.length;i++) {
    const remaining=items.gates[i].cooldown
    if(remaining>0) cooling.push([i,roundForWire(remaining)])
  }
  return {
    states:items.states.map((s,i)=>{
      const {reaction,react,charges,active,activeLeft}=s
      const copy={held:s.held} as SeatPower
      for(const k of timers) copy[k]=roundForWire(s[k])
      if(reaction){copy.reaction=reaction;copy.react=roundForWire(react)}
      if(charges)copy.charges=charges
      const front=s.rack[0]
      if(front){
        if(front.level!==1)copy.level=front.level
        if(front.hot)copy.hot=front.hot
        if(front.lane || front.event>=0)copy.front=[front.lane,front.event]
        const heat=items.heatOf(i)
        if(heat)copy.preview=heat
      }
      if(s.rack.length>1)copy.rack=s.rack.slice(1).map(p=>[p.kind,p.level,p.charges,p.hot,roundForWire(p.rolling),p.lane,p.event])
      if(s.trail)copy.trail=true
      if(s.sog>0)copy.sog=roundForWire(s.sog)
      if(s.sogReady>0)copy.sogReady=roundForWire(s.sogReady)
      if(s.wake>=0)copy.wake=s.wake
      if(s.fumble>0)copy.fumble=roundForWire(s.fumble)
      if(s.actives.length>1 || s.actives[0]?.heat || s.actives[0]?.level>1)
        copy.actives=s.actives.map(a=>[a.kind,roundForWire(a.left),a.heat,a.level])
      if(active)copy.active=active
      if(active && activeLeft)copy.activeLeft=roundForWire(activeLeft)
      const choice=items.choiceAt(i)
      if(choice.pickup) copy.pickup=items.gates.indexOf(choice.pickup)
      if(choice.autoTimer && s.held) copy.autoTimer=roundForWire(choice.autoTimer)
      if(choice.queue && s.held) copy.queued=true
      if(s.turbo>0 && choice.turboDuration!==itemTime.turbo) copy.turboDuration=roundForWire(choice.turboDuration)
      return copy
    }),
    shots:items.shots.slice(-32).map(s=>({
      ...s, distance:roundForWire(s.distance), lateral:roundForWire(s.lateral), life:roundForWire(s.life),
      speed:roundForWire(s.speed), sideSpeed:roundForWire(s.sideSpeed)
    })),
    events:items.events.slice(-32).map(e=>{
      // The desktop bridge rejects undefined values before JSON encoding.
      const event:ItemEvent={id:e.id,kind:e.kind,racer:e.racer,item:e.item,
        distance:roundForWire(e.distance),lateral:roundForWire(e.lateral),age:roundForWire(e.age)}
      if(e.tags)event.tags=e.tags
      if(e.heat)event.heat=e.heat
      if(e.level)event.level=e.level
      if(e.auto)event.auto=true
      if(e.traded!==undefined) event.traded=e.traded
      if(e.owner!==undefined) event.owner=e.owner
      if(e.bucket!==undefined) event.bucket=e.bucket
      if(e.reaction!==undefined) event.reaction=e.reaction
      // Only the shapes the validator takes, so a weapon's event can never
      // drop a whole frame on the guest.
      if(e.count!==undefined && struck(e)) event.count=Math.min(maxPelts,Math.max(1,Math.round(e.count)))||1
      const radius=e.kind==='blast' && e.radius!==undefined ? Math.min(maxBlastRadius,roundForWire(e.radius)) : 0
      if(radius>0) event.radius=radius
      return event
    }),
    cooling,
  }
}

// Network slot numbers never change during a round. The renderer, however,
// always puts the local driver first. Remap effects as well as inventories.
export function showPowers(items:RaceItems, frame:PowerFrame, order:readonly number[]) {
  for(let i=0;i<order.length;i++) {
    const target=items.states[i], source=frame.states[order[i]]
    const old=target.rack.slice()
    target.rack.length=0
    const add=([kind,level,charges,hot,rolling,lane,event]:Back)=>{
      const previous=old.findIndex(p=>p.event===event && p.kind===kind)
      const pocket=previous<0?makePocket(kind):old.splice(previous,1)[0]
      target.rack.push(Object.assign(pocket,{level,charges,hot,rolling,lane,event}))
    }
    if(source.held)add([source.held,source.level ?? 1,source.charges ?? 0,source.hot ?? 0,
      source.rolling,source.front?.[0] ?? 0,source.front?.[1] ?? -1])
    source.rack?.forEach(add)
    target.sog=source.sog ?? 0
    target.sogReady=source.sogReady ?? 0
    target.wake=source.wake===undefined ? -1 : order.indexOf(source.wake)
    target.trail=source.trail ?? false
    target.fumble=source.fumble ?? 0
    for(const k of timers) target[k]=source[k]
    target.reaction=source.reaction ?? null
    target.react=source.react ?? 0
    target.charges=source.charges ?? 0
    target.actives.length=0
    if(source.actives){
      for(const [kind,left,heat,level] of source.actives)target.actives.push({kind,left,heat,level})
    }else if(source.active)target.actives.push({kind:source.active,left:source.activeLeft ?? 0,heat:0,level:1})
    items.showChoice(i,source.queued===true,source.turboDuration??itemTime.turbo,source.autoTimer,
      source.pickup===undefined ? undefined : items.gates[source.pickup],source.preview ?? 0)
  }
  for(const gate of items.gates) gate.cooldown=0
  for(const [index,remaining] of frame.cooling) items.gates[index].cooldown=remaining
  items.shots.length=0
  items.events.length=0
  for(const s of frame.shots) items.shots.push({...s,owner:order.indexOf(s.owner),target:order.indexOf(s.target)})
  for(const e of frame.events) items.events.push({...e,racer:order.indexOf(e.racer),
    owner:e.owner===undefined?undefined:order.indexOf(e.owner)})
}

// The same shot in the previous packet: by the host's shot id, or for a
// sender without ids by owner, kind and expiry.
function earlier(shots:readonly ItemShot[], b:ItemShot, seconds:number) {
  for(const a of shots) {
    if(b.id!==undefined && a.id!==undefined ? a.id===b.id :
      a.owner===b.owner && a.kind===b.kind && Math.abs(a.life-b.life-seconds)<=.002) return a
  }
}

// The host sends at 24 Hz. Put moving items on the same display clock as
// the cars. Match by shot identity, not array position: another shot may
// have landed since the previous packet. No client-side hit prediction.
// A weapon's own sample hook replaces the straight blend for its shots.
export function samplePowers(items:RaceItems, older:PowerFrame, newer:PowerFrame, seconds:number, mix:number) {
  const lag=(1-mix)*seconds
  for(let i=0;i<items.events.length;i++) items.events[i].age=Math.max(0,newer.events[i].age-lag)
  for(let i=0;i<items.shots.length;i++) {
    const shot=items.shots[i], b=newer.shots[i]
    if(b.kind==='oil') continue
    shot.distance=b.distance
    shot.lateral=b.lateral
    shot.life=b.life
    shot.speed=b.speed
    if(!lag) continue
    const a=earlier(older.shots,b,seconds)
    if(!a) continue
    const entry=itemBehaviours.forShot(b.kind)
    if(entry?.sample && !itemBehaviours.isLegacy(entry)) {
      entry.sample(shot,a,b,mix,seconds)
      continue
    }
    shot.distance=a.distance+(b.distance-a.distance)*mix
    shot.lateral=a.lateral+(b.lateral-a.lateral)*mix
    shot.life=b.life+lag
    // A parcel can land between packets. Keep its arc until it reaches
    // the host's resting spot, then leave the hazard fixed on the road.
    if(b.kind==='parcel' && a.speed>0 && b.speed===0) {
      shot.distance=Math.min(b.distance,a.distance+a.speed*seconds*mix)
      if(shot.distance<b.distance) shot.speed=a.speed
    }
  }
}
