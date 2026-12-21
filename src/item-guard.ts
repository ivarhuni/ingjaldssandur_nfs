import { exposedSeat, reactionFor, type ItemKind as WeaponKind } from './item-core'
import { carHalf, keepShot, running, spendShot, warningTime, type ItemBehaviour, type ItemHost } from './item-seam'
import type { ItemShot } from './race-items'

// Vörn, the guard (decision §2.1, §2.2; Opus card 6). A 7 s bubble that
// blocks one hit. A bazooka or homing rocket that reaches it in its first
// 0.3 s goes back as a homing rocket at the car that fired it. Pelts are
// soaked, and the eighth pops the bubble without harm. Only Pro bots try
// the perfect block, on 40 % of their chances.
export const guardTime=7
export const perfectWindow=.3
export const peltsToPop=8
export const proPerfectChance=.4
export const reflectShot='shield.reflect'
export const reflectTime={life:7, minimum:26, maximum:55, side:9, dodge:.5} as const
// The rockets a perfect block sends back: the decision narrows it to these.
const reflectable=(kind:string)=>kind.startsWith('bazooka.') || kind.startsWith('homing.') || kind===reflectShot

const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
const wrap=(delta:number,length:number)=>delta-Math.round(delta/length)*length

interface Seat {
  // Seconds since use, and since the bubble went up (-1 while a bot waits).
  age:number
  raised:number
  // A Pro bot's timed try: seconds left before it raises the bubble.
  wait:number
  pelts:number
  seen:number
}
interface GuardMemory {
  seats:(Seat|undefined)[]
  // The rocket each reflected shot came from, for its boom.
  origin:WeakMap<ItemShot,WeaponKind>
}
const freshMemory=():GuardMemory=>({seats:[],origin:new WeakMap()})
const memory=(host:ItemHost)=>host.memory<GuardMemory>('shield',freshMemory)
const lastEvent=(host:ItemHost)=>host.events.reduce((id,e)=>Math.max(id,e.id),0)

// Seconds until the nearest shot aimed at this seat reaches it, or Infinity.
function threat(host:ItemHost, index:number, only=(_:ItemShot)=>true) {
  const d=host.racers[index]
  let soonest=Infinity
  for(const shot of host.shots){
    if(shot.target!==index || !only(shot))continue
    const gap=wrap(d.distance-shot.distance,host.length)
    const closing=Math.sign(gap)*(shot.speed-d.speed)
    if(closing>0)soonest=Math.min(soonest,Math.max(0,Math.abs(gap)-carHalf.length)/closing)
  }
  return soonest
}

function raise(host:ItemHost, index:number, seat:Seat) {
  const run=running(host.states[index],'shield')
  const duration=run?.level===3?12:run?.level===2?10:guardTime
  host.guard(index,duration)
  seat.raised=seat.age
  seat.wait=0
  if(run){run.left=duration;run.stops=run.level}
}

function reflect(host:ItemHost, index:number, shot:ItemShot) {
  if(shot.owner===index || !host.live(shot.owner))return
  const d=host.racers[index]
  const back:ItemShot={kind:reflectShot,owner:index,target:shot.owner,distance:d.distance,lateral:d.lateral,
    speed:d.speed,sideSpeed:0,life:reflectTime.life}
  const m=memory(host)
  m.origin.set(back,shot.kind===reflectShot ? m.origin.get(shot) ?? 'homing' : shot.kind.split('.')[0] as WeaponKind)
  host.launch(back)
}

export const guard:ItemBehaviour={
  kind:'shield', replaces:['shield'], shots:[reflectShot], aimBack:false, guard:true, duration:guardTime,
  use(host,index) {
    const m=memory(host)
    const seat:Seat={age:0,raised:-1,wait:0,pelts:0,seen:lastEvent(host)}
    m.seats[index]=seat
    // A Pro bot holds the press until the rocket is nearly there, but never
    // for an assisted child's rocket: it only blocks that one.
    const eta=threat(host,index,shot=>reflectable(shot.kind) && !host.helps(shot.owner))
    if(host.difficulty==='pro' && index>=host.localCount && eta<Infinity && eta>perfectWindow &&
      host.roll()<proPerfectChance){
      seat.wait=Math.min(2,eta-perfectWindow*.5)
      return
    }
    raise(host,index,seat)
  },
  tick(host,index,dt,run) {
    const seat=memory(host).seats[index]
    const s=host.states[index]
    if(!seat){run.left=0;return}
    seat.age+=dt
    if(seat.raised<0){
      seat.wait-=dt
      if(seat.wait<=0)raise(host,index,seat)
      return
    }
    // Pelts soaked since the bubble went up; the eighth pops it.
    for(const e of host.events){
      if(e.id<=seat.seen)continue
      seat.seen=e.id
      if(e.kind==='block' && e.racer===index && e.item==='gatling')seat.pelts+=e.count ?? 1
      if(seat.pelts>=peltsToPop && s.shield>0){
        seat.pelts=0
        // The strike path spends a stop on the last pelt. This fallback
        // covers hosts that report only soak events.
        if(run.level>1)continue
        s.shield=0
        s.immune=Math.max(s.immune,1)
        host.event('block',index,'shield',undefined,undefined,e.owner)
        seat.seen=lastEvent(host)
        break
      }
    }
    if(s.shield<=0)run.left=0
  },
  // A rocket inside the first 0.3 s goes back; the bubble then blocks as usual.
  block(host,index,shot) {
    const seat=memory(host).seats[index]
    if(!seat || seat.raised<0)return false
    if(index>=host.localCount && host.helps(shot.owner))return false
    if(host.states[index].shield>0 && seat.age-seat.raised<=(running(host.states[index],'shield')?.level===3?.45:perfectWindow)+1e-9 && reflectable(shot.kind))
      reflect(host,index,shot)
    return false
  },
  // The reflected rocket chases its target, as the homing rocket does.
  step(host,shot,dt) {
    if(shot.kind!==reflectShot)return spendShot
    const target=shot.target
    if(target<0 || !host.live(target)){
      host.move(shot,dt)
      return keepShot
    }
    const d=host.racers[target]
    const gap=wrap(d.distance-shot.distance,host.length)
    const direction=Math.sign(gap) || 1
    const closing=clamp(Math.abs(gap)*.34,reflectTime.minimum,reflectTime.maximum)
    shot.speed=d.speed+direction*closing
    shot.sideSpeed=clamp((d.lateral-shot.lateral)*3,-reflectTime.side,reflectTime.side)
    if(host.warned(shot)===undefined && Math.abs(gap)<closing*warningTime)host.alert(shot,target)
    host.move(shot,dt)
    const j=host.contact(shot,carHalf.width,target)
    const warned=host.warned(shot)
    return j>=0 && warned!==undefined && warned+1e-8>=reflectTime.dodge ? j : keepShot
  },
  collide(host,shot,racer) {
    const origin=memory(host).origin.get(shot) ?? 'homing'
    const blast=host.event('blast',racer,origin,shot.distance,shot.lateral,shot.owner)
    blast.radius=4
    const {reaction}=reactionFor('homing',0,host.helps(racer),exposedSeat(host.racers[racer].car?.id ?? ''))
    if(reaction)host.strike(racer,shot,reaction)
  },
  forecast:()=>-1,
  // The shared gates raise it under a warning. Otherwise clear mud and slick
  // at once, and never hoard it longer than 600 m.
  bot(host,index) {
    const s=host.states[index], d=host.racers[index]
    if(s.slow>0 || s.slip>0)return true
    return d.distance-(s.rack[0]?.drawnAt ?? d.distance)>600
  },
  validShot:shot=>shot.kind===reflectShot && shot.life<=reflectTime.life+1e-6,
}
