import { itemKinds, itemTime, type ItemEvent, type ItemShot, type ItemState, type RaceItems } from './race-items'

// Gate geometry comes from the shared circuit seed. Only occupied gates need
// to travel over the wire. Positions and timers use mm and ms precision so
// twelve seats plus a busy pack of shots and impacts fit the 24 KiB envelope.
// Send the last cog per driver so even a delayed frame hides it for the
// right driver while leaving it available for everyone else.
type SeatPower = ItemState & { queued?:boolean, turboDuration?:number, autoTimer?:number, pickup?:number }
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
const effectNames=['pickup','use','hit','block','pad','mud','warning']
const timers=['rolling','shield','magnet','turbo','pad','slow','slip','hit','immune','warning'] as const

export function validPowers(f:PowerFrame,count:number,gates:RaceItems['gates'],
  available:RaceItems['availableKinds']=itemKinds) {
  const known=(item:ItemState['held'])=>item===null || available.includes(item)
  return !!f && Array.isArray(f.states) && f.states.length===count &&
    f.states.every(s=>s && known(s.held) && timers.every(k=>duration(s[k])) &&
      (s.pickup===undefined || slot(s.pickup,gates.length) && gates[s.pickup].kind==='crate') &&
      (s.queued===undefined || typeof s.queued==='boolean') &&
      (s.autoTimer===undefined || (duration(s.autoTimer) && s.autoTimer<=itemTime.autoUse)) &&
      (s.turboDuration===undefined || (duration(s.turboDuration) && s.turboDuration>0))) &&
    Array.isArray(f.cooling) && f.cooling.length<=128 &&
    f.cooling.every(c=>Array.isArray(c) && c.length===2 && slot(c[0],gates.length) && duration(c[1])) &&
    Array.isArray(f.shots) && f.shots.length<=32 &&
    f.shots.every(s=>s && available.includes(s.kind) &&
      (s.kind==='tyre' || s.kind==='bale' || (s.kind==='oil' && s.speed===0) || (s.kind==='parcel' && s.speed>=0)) &&
      slot(s.owner,count) && (s.target===-1 || slot(s.target,count)) && lane(s) &&
      finite(s.speed,300) && finite(s.sideSpeed,100) && duration(s.life)) &&
    Array.isArray(f.events) && f.events.length<=32 &&
    f.events.every(e=>e && Number.isSafeInteger(e.id) && e.id>=0 && effectNames.includes(e.kind) &&
      (e.traded===undefined || (e.kind==='pickup' && e.traded!==null && known(e.traded))) &&
      (e.owner===undefined || ((e.kind==='hit' || e.kind==='block') && slot(e.owner,count))) &&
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
      const copy:SeatPower={...s}
      for(const k of timers) copy[k]=roundForWire(s[k])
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
      if(e.traded!==undefined) event.traded=e.traded
      if(e.owner!==undefined) event.owner=e.owner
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
    target.held=source.held
    for(const k of timers) target[k]=source[k]
    items.showChoice(i,source.queued===true,source.turboDuration??itemTime.turbo,source.autoTimer,
      source.pickup===undefined ? undefined : items.gates[source.pickup])
  }
  for(const gate of items.gates) gate.cooldown=0
  for(const [index,remaining] of frame.cooling) items.gates[index].cooldown=remaining
  items.shots.length=0
  items.events.length=0
  for(const s of frame.shots) items.shots.push({...s,owner:order.indexOf(s.owner),target:order.indexOf(s.target)})
  for(const e of frame.events) items.events.push({...e,racer:order.indexOf(e.racer),
    owner:e.owner===undefined?undefined:order.indexOf(e.owner)})
}

// The host sends at 24 Hz. Put moving items on the same display clock as
// the cars. Match by owner and expiry, not array position: another shot may
// have landed since the previous packet. No client-side hit prediction.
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
    for(const a of older.shots) {
      if(a.owner!==b.owner || a.kind!==b.kind || Math.abs(a.life-b.life-seconds)>.002) continue
      shot.distance=a.distance+(b.distance-a.distance)*mix
      shot.lateral=a.lateral+(b.lateral-a.lateral)*mix
      shot.life=b.life+lag
      // A parcel can land between packets. Keep its arc until it reaches
      // the host's resting spot, then leave the hazard fixed on the road.
      if(b.kind==='parcel' && a.speed>0 && b.speed===0) {
        shot.distance=Math.min(b.distance,a.distance+a.speed*seconds*mix)
        if(shot.distance<b.distance) shot.speed=a.speed
      }
      break
    }
  }
}
