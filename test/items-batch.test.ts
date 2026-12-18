import assert from 'node:assert/strict'
import test from 'node:test'
import { firework, fireworkAge, fireworkFlight, fireworkLife, fireworkShot, fireworkWindow } from '../src/item-firework'
import { guard } from '../src/item-guard'
import { mine, mineShot } from '../src/item-mine'
import { rocketBehaviours, rocketShots, rocketTime } from '../src/item-rocket'
import { shockwave, windUp } from '../src/item-shockwave'
import { cars } from '../src/cars'
import { CircuitHost, CircuitPlayback, snapshotTicks, tickRate } from '../src/network-circuit-sim'
import { RaceItems, type ItemDriver, type ItemEvent, type ItemShot } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onRoster } from './item-roster'

// The items batch: rules that only show once several slices meet on one
// road, run on the real behaviours rather than another slice's stub.

const dt=1/120
const brekka=racingTracks.find(t=>t.id==='brekka')!
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const driver=(distance:number,lateral=0,speed=0):ItemDriver=>({distance,lateral,speed,finished:null})
const roster=<T,>(run:()=>T)=>onRoster([...rocketBehaviours,mine,shockwave,guard,firework],[],run)
const launch=(items:RaceItems,shot:ItemShot)=>(items as unknown as {launch(shot:ItemShot):void}).launch(shot)
const choices=(items:RaceItems)=>(items as unknown as {choices:{delay:number}[]}).choices
const events=(items:RaceItems,kind:ItemEvent['kind'],item?:string)=>items.events.filter(e=>e.kind===kind && (item===undefined || e.item===item))
const rocket=(owner:number,distance:number):ItemShot=>
  ({kind:rocketShots.bazooka,owner,target:-1,distance,lateral:0,speed:100,sideSpeed:0,life:rocketTime.life})
// A New Year rocket this many seconds after its lift-off.
const newYear=(owner:number,target:number,distance:number,age:number):ItemShot=>
  ({kind:fireworkShot,owner,target,distance,lateral:0,speed:0,sideSpeed:0,life:fireworkLife-age})
function steps(items:RaceItems, seconds:number, until=()=>false) {
  for(let i=0;i<Math.round(seconds/dt) && !until();i++)items.step(dt,go)
}

// Lead rule 5: a rocket meets another shot only within 2.5 m of its height.
test('a Basúka passes under a climbing New Year rocket and still flips the car it was fired at',()=>roster(()=>{
  // Car 2 launched the New Year rocket at the leader (car 1); 0.8 s into its
  // climb it is about 14 m up, 40 m short of the leader. Car 0's rocket
  // overtakes it in plan view on the way to the leader.
  const cars=[driver(400),driver(600),driver(50)]
  const items=new RaceItems(brekka,cars)
  const sky=newYear(2,1,560,.8)
  ;(items.shots as ItemShot[]).push(sky)
  launch(items,rocket(0,540))
  steps(items,1,()=>events(items,'hit').length>0)
  assert.deepEqual(events(items,'hit').map(e=>[e.racer,e.item,e.reaction]),[[1,'bazooka','flip']],'the leader takes the rocket')
  assert.equal(events(items,'blast').length,1,'one blast, on the leader')
  assert.ok(items.shots.includes(sky),'the New Year rocket flies on')
  assert.ok(fireworkAge(sky)<fireworkFlight-fireworkWindow,'still climbing when the rocket passed')
}))

test('a Basúka passing over a mine on the road clears it with one blast',()=>roster(()=>{
  const cars=[driver(400),driver(1500),driver(50)]
  const items=new RaceItems(brekka,cars)
  // Car 2's mine, armed on the road.
  const laid:ItemShot={kind:mineShot,owner:2,target:-1,distance:700,lateral:.4,speed:0,sideSpeed:0,life:14}
  ;(items.shots as ItemShot[]).push(laid)
  launch(items,rocket(0,650))
  steps(items,1,()=>!items.shots.length)
  assert.ok(!items.shots.includes(laid),'the mine is gone')
  assert.equal(items.shots.length,0,'and so is the rocket')
  const blasts=events(items,'blast')
  assert.equal(blasts.length,1)
  assert.equal(blasts[0].item,'bazooka')
  assert.ok(Math.abs(blasts[0].distance-700)<3,String(blasts[0].distance))
  assert.equal(events(items,'hit').length,0,'no car near it')
}))

// Lead rule 6: the leader's Hvellur pops the real New Year rocket once its
// gold ring (the warning) is on the leader, and not before.
function hvellurUnder(age:number) {
  // The player (car 0) leads by far; car 1 fired the New Year rocket, which
  // hovers over the player from the window on.
  const cars=[driver(2000),driver(300)]
  const items=new RaceItems(brekka,cars)
  choices(items).forEach(c=>c.delay=0)
  const sky=newYear(1,0,2000,age)
  ;(items.shots as ItemShot[]).push(sky)
  items.states[0].held='shockwave'
  items.step(dt,press)
  steps(items,windUp+.05)
  assert.ok(events(items,'blast','shockwave').length>0,'the Hvellur went off')
  const ringOn=items.states[0].warning>0 || events(items,'block','shockwave').length>0
  return {items,sky,ringOn}
}

test('the leader\'s Hvellur pops the New Year rocket under its gold ring, a second before the burst too, and spares it before',()=>roster(()=>{
  // Before the ring: the blast lands about 1.6 s before the burst.
  const early=hvellurUnder(fireworkFlight-windUp-1.6-dt)
  assert.ok(early.items.shots.includes(early.sky),'spared before the ring')
  assert.equal(events(early.items,'block','shockwave').length,0)
  steps(early.items,2,()=>events(early.items,'blast','firework').length>0)
  assert.equal(events(early.items,'blast','firework').length,1,'it bursts on the leader')
  assert.ok(events(early.items,'hit','firework').some(e=>e.racer===0),'and the leader takes it')
  // Under the ring: blasts 1, 0.6 and 0.2 s before the burst all pop it.
  for(const before of [1,.6,.2]){
    const late=hvellurUnder(fireworkFlight-windUp-before-dt)
    assert.ok(!late.items.shots.includes(late.sky),`a Hvellur ${before} s before the burst pops it`)
    assert.ok(events(late.items,'block','shockwave').length>0)
    steps(late.items,1.5)
    assert.equal(events(late.items,'blast','firework').length,0,'no burst after the pop')
    assert.equal(events(late.items,'hit').length,0,'and nobody flips')
  }
}))

// A two-peer LAN item round on the merged roster: both seats hold and fire
// every batch item on its circuit, and every snapshot the host sends passes
// the guest's validator and draws (lead rule 1: one lan-rules bump).
test('two LAN peers fire every batch item and the guest accepts every host packet',()=>{
  const pair=cars.slice(0,2)
  const drive:Drive={steer:0,throttle:1,brake:0,clutch:0,shiftUp:false,shiftDown:false,boost:false,reset:false,handbrake:false}
  const rounds=[['brekka',['bazooka','homing','gatling','mine','shockwave','shield','turbo','ride','firework','balebomb']],
    ['saebol',['wave']],['airport',['jet']]] as const
  const seen=new Set<string>()
  for(const [route,kinds] of rounds){
    const course=racingTracks.find(t=>t.id===route)!
    const host=new CircuitHost(course,pair)
    const guest=new CircuitPlayback(course,pair,1)
    const online=[true,true]
    for(let i=0;i<24;i++)host.advance(.125,[drive,drive],online)
    for(const kind of kinds){
      for(const s of host.items.states){s.held=kind;s.charges=kind==='bazooka' ? 3 : 0;s.rolling=0}
      for(let t=0;t<Math.round(2.5*tickRate);t++){
        const press=t%30===0
        host.advance(1/tickRate,[{...drive,item:press},{...drive,item:press,itemBack:t===60}],online)
        if(t%snapshotTicks)continue
        const packet=JSON.parse(JSON.stringify(host.snapshot()))
        assert.ok(guest.accept(packet),route+' '+kind+' tick '+t)
        guest.sample(1/60)
        for(const e of guest.items.events)if(e.item)seen.add(e.kind+':'+e.item)
        for(const shot of guest.items.shots)seen.add('shot:'+shot.kind)
      }
    }
  }
  for(const want of ['use:bazooka','use:homing','use:gatling','use:mine','use:shockwave','use:shield','use:ride','use:firework',
    'use:balebomb','use:wave','use:jet','shot:bazooka.rocket','shot:gatling.stream','shot:mine.mine','shot:firework.rocket','shot:balebomb.bale'])
    assert.ok(seen.has(want),want+' reached the guest: '+[...seen].sort().join(' '))
})
