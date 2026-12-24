import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cars } from '../src/cars'
import { turboSeconds } from '../src/circuit-drift'
import { kits } from '../src/race'
import { standingsMarkup } from '../src/network-standings'
import {
  CircuitHost, CircuitPlayback, circuitOrder, lapPercent, snapshotTicks, tickRate, validCircuitFrame,
} from '../src/network-circuit-sim'
import { racingTracks as tracks } from '../src/tracks'
import { revealStrip } from '../src/hud-item-art'
import { itemTime } from '../src/race-items'
import type { Drive } from '../src/types'
import { onTodaysDeck } from './item-roster'

const track=tracks[0]
const pair=cars.slice(0,2)
// Keep the original six tractor/bike slots, including the two whose
// launch speeds decide the fractional-finish fixture's trailing order.
const fleet=[cars[0],...cars.filter(c=>c.id.startsWith('massey')||c.id==='motorbike'),...cars.slice(1,6)]
const drive:Drive={
  steer:0, throttle:1, brake:0, clutch:0,
  shiftUp:false, shiftDown:false, boost:false, reset:false, handbrake:false,
}

function launch(count=2) {
  const models=fleet.slice(0,count)
  const host=new CircuitHost(track,models)
  const online=models.map(()=>true)
  const pedals=models.map(()=>({...drive}))
  for(let i=0;i<24;i++) host.advance(1/8,pedals,online)
  return {host,online,pedals}
}

test('only 2–12 drivers, with individual grid slots and no AI or pre-green movement',()=>{
  assert.throws(()=>new CircuitHost(track,[pair[0]]),RangeError)
  assert.throws(()=>new CircuitHost(track,[...fleet,pair[0]]),RangeError)
  assert.throws(()=>new CircuitPlayback(track,[pair[0]],0),RangeError)
  assert.throws(()=>new CircuitPlayback(track,[...fleet,pair[0]],0),RangeError)
  for(const invalid of [-1,1.5,12]) assert.throws(()=>new CircuitPlayback(track,fleet,invalid),RangeError)
  for(let n=2;n<=12;n++) {
    const {host,online,pedals}=launch(n)
    assert.equal(host.tick,3*tickRate)
    const grid=host.snapshot().seats
    assert.equal(new Set(grid.map(p=>p.distance+','+p.lateral)).size,n)
    assert.ok(grid.every(p=>p.distance<0 && p.speed===0 && p.rpm>5000))
    assert.ok(host.drivers.every(r=>r.racers.length===1 && r.track.laps===1))
    pedals[1].throttle=0
    host.advance(1/tickRate,pedals,online)
    assert.ok(host.drivers[0].player.speed>0)
    assert.equal(host.drivers[1].player.speed,0)
  }
})

test('driver input, contact and a queued reset stay deterministic across render rates',()=>{
  const a=launch(), b=launch()
  for(const {host,pedals} of [a,b]) {
    const [front,rear]=host.drivers.map(r=>r.player)
    front.distance=120
    front.speed=5
    rear.distance=116
    rear.lateral=front.lateral
    rear.speed=25
    pedals[1].boost=true
  }
  for(let i=0;i<60;i++) {
    a.host.advance(1/60,a.pedals,a.online)
    for(let j=0;j<2;j++) b.host.advance(1/120,b.pedals,b.online)
    if(i===0) assert.ok(a.host.drivers.every(r=>r.impact>.9))
    if(i===0) assert.ok(a.host.drivers.every(r=>r.impactKind==='car'))
  }
  assert.deepEqual(a.host.snapshot(),b.host.snapshot())
  const [p,q]=a.host.drivers.map(r=>r.player)
  p.distance=q.distance
  q.lateral=0
  p.lateral=4
  a.host.advance(1/240,[{...drive,reset:true},drive],a.online)
  assert.equal(p.lateral,4)
  a.host.advance(1/240,[drive,drive],a.online)
  assert.ok(p.speed<=10 && Math.abs(p.lateral-q.lateral)>p.halfWidth+q.halfWidth)
  assert.notEqual(p.lateral,4)
})

test('a guest sees their own catch timer and the host pays the same turbo at 30 and 120 Hz',()=>{
  const bend={...track,at(distance:number,out?:ReturnType<typeof track.at>){
    const frame=track.at(distance,out)
    frame.curvature=1/72
    return frame
  }}
  function run(rate:number) {
    const host=new CircuitHost(bend,pair,[false,false])
    const guest=new CircuitPlayback(bend,pair,1,false)
    const online=[true,true]
    const coast={...drive,throttle:0}
    for(let i=0;i<24;i++)host.advance(.125,[coast,coast],online)
    Object.assign(host.drivers[1].player,{speed:40,distance:10,lateral:0})
    host.drivers[1].gear=5
    for(let i=0;i<rate*.7;i++)host.advance(1/rate,[coast,{...drive,steer:.5,handbrake:true}],online)
    for(let i=0;i<rate*.2;i++)host.advance(1/rate,[coast,coast],online)
    const held=host.snapshot()
    const wait=held.seats[1].driftExit
    assert.ok(wait && wait.stage==='catch' && wait.tier===1)
    assert.equal(wait.fill,Math.round(host.drivers[1].driftExit!.fill*1000)/1000)
    assert.equal(held.seats[0].driftExit,undefined)
    for(const invalid of [{stage:'boost'},{tier:0},{tier:4},{fill:NaN},{fill:2}]) {
      held.seats[1].driftExit={...wait,...invalid} as typeof wait
      assert.equal(validCircuitFrame(held,2,host.items.gates),false)
    }
    held.seats[1].driftExit=wait
    assert.ok(guest.accept(JSON.parse(JSON.stringify(held))))
    guest.sample(.05)
    assert.deepEqual(guest.driftExit,wait)
    const before=wait.fill
    host.advance(1/tickRate,[coast,coast],online)
    assert.ok(host.drivers[1].driftExit!.fill<before)
    host.advance(1/tickRate,[coast,drive],online)
    assert.equal(wait.fill,before)
    assert.ok(guest.accept(host.snapshot()))
    guest.sample(.05)
    assert.equal(guest.driftExit,undefined)
    assert.equal(guest.miniTurbo,turboSeconds[1])
    return host.snapshot()
  }
  assert.deepEqual(run(30),run(120))
})

test('a tiny remaining spark stays valid on the wire and clears on finish or departure',()=>{
  const {host,online,pedals}=launch()
  for(const d of host.drivers)d.driftExit={stage:'banked',tier:2,fill:1e-7}
  assert.equal(host.snapshot().seats[0].driftExit?.fill,.001)
  host.drivers[0].player.finished=1
  online[1]=false
  host.advance(1/tickRate,pedals,online)
  assert.ok(host.snapshot().seats.every(s=>!s.driftExit))
})

test('all twelve viewers agree on one-lap results on every mapped circuit',()=>onTodaysDeck(()=>{
  for(const route of tracks) {
    const host=new CircuitHost(route,fleet)
    const players=fleet.map((_,i)=>new CircuitPlayback(route,fleet,i))
    const controls=fleet.map((_,i)=>({...drive,boost:i%2===1}))
    const online=fleet.map(()=>true)
    while(!host.done) {
      host.advance(snapshotTicks/tickRate,controls,online)
      const state=host.snapshot()
      assert.ok(validCircuitFrame(state,12,host.items.gates),route.id)
      if(!state.done && host.tick%tickRate!==0) continue
      const packet=JSON.stringify(state)
      assert.ok(Buffer.byteLength(packet)<24*1024)
      const order=circuitOrder(state)
      for(const [slot,player] of players.entries()) {
        assert.ok(player.accept(JSON.parse(packet)))
        player.sample(1/60)
        assert.equal(player.player,player.bySlot[slot])
        assert.equal(player.racers[0].car,fleet[slot])
        assert.equal(player.racers.length,12)
        assert.equal(player.position,order.indexOf(slot)+1)
        if(state.done) {
          assert.ok(state.seats[slot].finished!==null,route.id)
          assert.equal(player.player.finished,state.seats[slot].finished)
          assert.ok(player.player.distance>=route.length)
        }
      }
    }
  }
}))

test('camera interpolation tolerates missed packets and rejects stale or malformed state',()=>{
  const {host,online,pedals}=launch()
  host.advance(.125,pedals,online)
  const guest=new CircuitPlayback(track,fleet.slice(0,2),1)
  const first=host.snapshot()
  assert.ok(guest.accept(first))
  guest.sample(1/60)
  host.advance(snapshotTicks/tickRate,pedals,online)
  const next=host.snapshot()
  assert.ok(guest.accept(next))
  guest.sample(1/60)
  assert.ok(guest.player.distance>first.seats[1].distance && guest.player.distance<next.seats[1].distance)
  assert.ok(!guest.accept(first) && !guest.accept(next) && !guest.accept(null))
  const invalid=structuredClone(next)
  invalid.tick++
  invalid.seats[0].speed=Infinity
  assert.ok(!guest.accept(invalid))
  invalid.seats.pop()
  assert.ok(!guest.accept(invalid))
  guest.sample(1.1)
  assert.equal(guest.player.distance,next.seats[1].distance)
  assert.ok(guest.stalled)
  host.advance(.1,pedals,online)
  assert.ok(guest.accept(host.snapshot()) && !guest.stalled)
})

test('fractional timing decides close finishes and disconnects preserve earned places',()=>{
  const {host,online,pedals}=launch(4)
  for(let i=0;i<2;i++) {
    const car=host.drivers[i].player
    car.distance=track.length-(i?.04:.16)
    car.speed=30
  }
  host.advance(1/tickRate,pedals,online)
  assert.deepEqual(circuitOrder(host.snapshot()),[1,0,2,3])
  assert.equal(host.deadline,host.tick+Math.max(125,Math.ceil(track.length/70))*tickRate)
  assert.ok(!host.done)
  online[1]=online[2]=false
  host.advance(1/tickRate,pedals,online)
  assert.deepEqual(circuitOrder(host.snapshot()),[1,0,3,2])
  online[3]=false
  host.advance(1/tickRate,pedals,online)
  assert.ok(host.done)
  const final=host.snapshot()
  host.advance(.1,pedals,online)
  assert.deepEqual(host.snapshot(),final)
})

test('network rounding preserves a sub-millimetre lead and sub-millisecond finish',()=>{
  const {host}=launch()
  const [a,b]=host.drivers.map(driver=>driver.player)
  a.distance=100.0001
  b.distance=100.0002
  a.speed=23.123654
  a.lateral=-2.456789
  const moving=JSON.parse(JSON.stringify(host.snapshot()))
  assert.equal(moving.seats[0].speed,23.124)
  assert.equal(moving.seats[0].lateral,-2.457)
  assert.equal(a.speed,23.123654)
  assert.deepEqual(circuitOrder(moving),[1,0])
  a.finished=60.0002
  b.finished=60.0001
  const finish=JSON.parse(JSON.stringify(host.snapshot()))
  assert.equal(finish.seats[1].finished,b.finished)
  assert.deepEqual(circuitOrder(finish),[1,0])
})

test('each driver chooses corner assist independently, with assist on by default',()=>{
  const mixed=new CircuitHost(track,pair,[false,true])
  assert.deepEqual(mixed.drivers.map(r=>r.assisted),[false,true])
  assert.equal(new CircuitPlayback(track,pair,0,false).assisted,false)
  assert.equal(new CircuitPlayback(track,pair,1).assisted,true)
})

test('P1 sees the next driver behind, P2 through P12 see the driver ahead',()=>{
  const {host}=launch(12)
  const frame=host.snapshot()
  for(let slot=0;slot<12;slot++) {
    const player=new CircuitPlayback(track,fleet,slot)
    player.accept(frame)
    const rival=player.rivalGap!
    assert.equal(rival.ahead,slot>0)
    assert.equal(rival.slot,slot===0?1:slot-1)
    assert.equal(rival.position,rival.slot+1)
  }
  assert.equal(lapPercent(-12,track.length),0)
  assert.equal(lapPercent(track.length*.755,track.length),75)
  assert.equal(lapPercent(track.length-.001,track.length),99)
})

test('whole lap percentages survive the round trip to metres on every circuit',()=>{
  for(const {length} of tracks) for(let percent=1;percent<=99;percent++){
    const at=length*(percent/100)
    assert.equal(lapPercent(at,length),percent)
    assert.equal(lapPercent(at-.001,length),percent-1)
  }
})

test('a parent can follow a child home 60 seconds after winning and both receive a time',()=>{
  const {host,online}=launch()
  const viewer=new CircuitPlayback(track,fleet.slice(0,2),0)
  const [p,q]=host.drivers.map(d=>d.player)
  p.distance=track.length-.1
  p.speed=25
  host.advance(1/tickRate,[],online)
  viewer.accept(host.snapshot())
  viewer.sample(1/60)
  assert.equal(viewer.watching,0)
  for(let i=0;i<480;i++) host.advance(.125,[],online)
  assert.equal(host.done,false)
  viewer.accept(host.snapshot())
  viewer.sample(1/60)
  assert.equal(viewer.watching,1)
  q.distance=track.length-.1
  q.speed=25
  host.advance(1/tickRate,[],online)
  assert.equal(host.done,true)
  assert.ok(p.finished!==null && q.finished!==null && q.finished-p.finished>=60)
})

test('an assisted half-throttle tractor with a late start can finish Háls after a motorcycle wins',()=>{
  const route=tracks.find(t=>t.id==='hals')!
  const bike=cars.find(c=>c.id==='motorbike')!
  const tractor=cars.find(c=>c.id==='massey')!
  const host=new CircuitHost(route,[bike,tractor],[false,true],624)
  const [leader,child]=host.drivers
  const p=leader.player, turn=kits.street.grip*bike.grip*22
  const controls=[{...drive},{...drive,throttle:.5}]
  const connected=[true,true]
  while(!host.done) {
    // The faster rider looks through the bend, then brakes or boosts
    // and steers in keyboard taps. The other seat starts 75 seconds late.
    controls[1].throttle=host.tick<(3+75)*tickRate?0:.5
    const bend=route.at(p.distance+p.speed*.18).curvature
    let limit=Infinity
    for(let ahead=0;ahead<140;ahead+=7) {
      const curve=Math.abs(route.at(p.distance+ahead+3).curvature)
      limit=Math.min(limit,Math.sqrt(turn/.64/curve+26*ahead))
    }
    const apex=Math.max(-1.7,Math.min(1.7,bend*170))
    const aim=limit>p.speed+2?leader.items.line(0,p.distance,p.lateral,apex):apex
    const steer=.64*bend*p.speed**2/turn+.2*(aim-p.lateral)-.115*p.sideSpeed
    controls[0].steer=Math.abs(steer)>.48?Math.sign(steer):0
    controls[0].brake=+(p.speed>limit)
    controls[0].throttle=+(p.speed<=limit)
    controls[0].boost=p.speed>15 && limit>p.speed+5
    controls[0].item=!!leader.items.player.held && !leader.items.player.rolling
    host.advance(.1,controls,connected)
  }
  assert.ok(p.finished!==null && child.player.finished!==null)
  assert.ok(child.player.finished-p.finished>75,'exercise the longer family finish window')
})

test('no indefinite waiting for idle players with or without a finisher',()=>{
  for(const winner of [true,false]) {
    const {host,online}=launch()
    if(winner) {
      const p=host.drivers[0].player
      p.distance=track.length-.1
      p.speed=20
    }
    const limit=Math.max(360,Math.ceil(track.length/12))
    for(let i=0;i<=limit*8 && !host.done;i++) host.advance(.125,[],online)
    assert.ok(host.done)
    const grace=Math.max(125,Math.ceil(track.length/70))
    assert.equal(host.tick,winner?(grace+3)*tickRate+1:(limit+3)*tickRate)
    assert.equal(host.drivers[1].player.finished,null)
  }
})

test('each assisted seat gets its own countdown and uses a prize without changing manual seats',()=>onTodaysDeck(()=>{
  const assist=fleet.map((_,i)=>i%2===1)
  const host=new CircuitHost(track,fleet,assist)
  const views=fleet.map((_,i)=>new CircuitPlayback(track,fleet,i,assist[i]))
  // Isolate the timers by holding everyone behind the first pickup row.
  const controls=fleet.map(()=>({...drive,throttle:0})), online=fleet.map(()=>true)
  for(let i=0;i<24;i++)host.advance(.125,controls,online)
  for(const state of host.items.states)state.held='magnet'
  host.items.states[11].rolling=.5
  for(let i=0;i<8;i++)host.advance(.125,controls,online)
  const frame=JSON.parse(JSON.stringify(host.snapshot()))
  for(const [i,view] of views.entries()){
    assert.ok(view.accept(frame))
    const expected=!assist[i]?0:i===11?3.5:3
    assert.ok(Math.abs(view.items.autoUseIn-expected)<=1/tickRate)
  }
  for(let i=0;i<25;i++)host.advance(.125,controls,online)
  for(const [i,view] of views.entries()){
    assert.ok(view.accept(host.snapshot()))
    assert.equal(view.items.player.magnet>0,assist[i] && i!==11)
    assert.equal(view.items.player.held,assist[i] && i!==11?null:'magnet')
    assert.equal(view.items.autoUseIn>0,i===11)
  }
}))

test('a guest gets wider pickups and automatic defence only with their own assist enabled',()=>onTodaysDeck(()=>{
  for(const enabled of [false,true]){
    const host=new CircuitHost(track,pair,[!enabled,enabled])
    const car=host.drivers[1].player, gate=host.items.gates[0]
    Object.assign(car,{distance:gate.distance,lateral:gate.lateral-gate.width/2-.5})
    host.items.stepAll(1/tickRate,[drive,drive])
    const guest=host.items.states[1]
    assert.equal(!!guest.held,enabled)
    Object.assign(guest,{held:'shield',rolling:.4,warning:1})
    host.items.stepAll(1/tickRate,[drive,drive])
    assert.equal(guest.shield>0,enabled)
    assert.equal(guest.held,enabled?null:'shield')
  }
}))

test('an assisted guest keeps a missed shot and takes the next prize in a free pocket',()=>onTodaysDeck(()=>{
  const host=new CircuitHost(track,pair,[false,true])
  const [front,back]=host.drivers.map(d=>d.player)
  const [manual,child]=host.items.states
  const gate=host.items.gates[0]
  Object.assign(front,{distance:gate.distance+60,lateral:gate.lateral})
  Object.assign(back,{distance:gate.distance-10,lateral:gate.lateral})
  manual.held='shield'
  child.held='bale'
  const advance=()=>host.items.stepAll(1/tickRate,[drive,drive])
  for(let i=0;i<490;i++)advance()
  assert.equal(child.held,'bale')
  back.distance=gate.distance
  advance()
  const guest=new CircuitPlayback(track,pair,1,true)
  assert.ok(guest.accept(JSON.parse(JSON.stringify(host.snapshot()))))
  assert.equal(guest.items.events.at(-1)?.racer,0)
  assert.equal(guest.items.events.at(-1)?.traded,undefined)
  assert.deepEqual(guest.items.player.rack.map(p=>p.kind),child.rack.map(p=>p.kind))
  assert.equal(guest.items.player.rack.length,2)
  assert.equal(guest.items.player.held,'bale')
  manual.held=null
  // Clear the other prize to isolate the guest's aim after the shield falls.
  child.rack.length=1
  for(let i=0;i<490 && child.held;i++)advance()
  assert.equal(child.held,null)
  assert.ok(host.items.events.some(e=>e.kind==='use' && e.racer===1 && e.item==='bale'))
}))

test('a network pickup belongs to one seat, remains in sync and consumes one tap between ticks',()=>{
  const {host,online,pedals}=launch(3)
  const guest=new CircuitPlayback(track,fleet.slice(0,3),2)
  const car=host.drivers[2].player
  const gateIndex=host.items.gates.findIndex(g=>g.kind==='crate')
  const gate=host.items.gates[gateIndex]
  car.distance=gate.distance
  car.lateral=gate.lateral
  host.advance(1/tickRate,pedals,online)
  const frame=host.snapshot()
  assert.ok(guest.accept(JSON.parse(JSON.stringify(frame))))
  guest.sample(0)
  assert.ok(guest.items.player.held)
  assert.equal(guest.items.player.held,host.items.states[2].held)
  assert.equal(guest.items.states[1].held,null)
  assert.ok(guest.items.collected(guest.items.gates[gateIndex]))
  assert.equal(guest.items.gates[gateIndex].cooldown,0)
  const following=new CircuitPlayback(track,fleet.slice(0,3),1)
  assert.ok(following.accept(frame))
  following.sample(0)
  assert.equal(following.items.collected(following.items.gates[gateIndex]),false)
  assert.equal(guest.items.events[0].racer,0)
  // A deliberate press early in the draw survives a second input before
  // the physics tick. Only the driver who queued it should see the cue.
  host.advance(snapshotTicks/tickRate,pedals,online)
  host.advance(.5/tickRate,[drive,drive,{...drive,item:true}],online)
  host.advance(.5/tickRate,pedals,online)
  const drawing=JSON.parse(JSON.stringify(host.snapshot()))
  assert.ok(guest.accept(drawing))
  // The press slammed the reel; it still turns until the stamp.
  assert.ok(guest.items.player.rolling>0 && guest.items.player.rolling<=.4)
  assert.equal(guest.items.itemQueued,true)
  const spectator=new CircuitPlayback(track,fleet.slice(0,3),1)
  assert.ok(spectator.accept(drawing))
  assert.equal(spectator.items.itemQueued,false)
  for(let i=0;i<6;i++) host.advance(.125,pedals,online)
  assert.ok(guest.accept(host.snapshot()))
  assert.equal(guest.items.itemQueued,false)
  assert.equal(guest.items.player.held,null)
  assert.equal(guest.items.gates[gateIndex].cooldown,0)
  assert.equal(guest.items.events.filter(e=>e.kind==='use' && e.racer===0).length,1)
  assert.ok(frame.powers.states[2].held,'snapshots must not alias mutable host state')
})

test('a late snapshot hides only the cog collected by the viewing driver, including seat twelve',()=>{
  const {host,online,pedals}=launch(12)
  const views=[0,11].map(slot=>new CircuitPlayback(track,fleet,slot))
  const index=host.items.gates.findIndex(g=>g.kind==='crate')
  const gate=host.items.gates[index]
  for(const input of pedals) input.throttle=0
  for(const slot of [11,0]) {
    // Both drivers can take this cog independently. Let each animation
    // expire before the guest receives the next snapshot.
    Object.assign(host.drivers[slot].player,{distance:gate.distance,lateral:gate.lateral})
    // The pickup and its reveal 1.5 s later both age out.
    for(let i=0;i<20;i++) host.advance(.125,pedals,online)
    const frame=host.snapshot()
    assert.equal(frame.powers.events.length,0)
    for(const [i,view] of views.entries()) {
      assert.ok(view.accept(frame))
      view.sample(1)
      assert.equal(view.items.collected(view.items.gates[index]),i===1 || slot===0)
    }
    host.drivers[slot].player.distance+=12
  }
})

test('guest meters follow the actual boost length and clear missing hints on the next packet',()=>{
  const {host,online,pedals}=launch(12)
  const guest=new CircuitPlayback(track,fleet,11)
  host.items.states[11].turbo=1.75
  host.items.showChoice(11,false,3.5)
  const first=host.snapshot()
  assert.ok(guest.accept(JSON.parse(JSON.stringify(first))))
  assert.equal(guest.items.player.turbo/guest.items.turboDuration,.5)
  host.advance(snapshotTicks/tickRate,pedals,online)
  const legacy=host.snapshot()
  delete legacy.powers.states[11].turboDuration
  assert.ok(guest.accept(legacy))
  assert.equal(guest.items.turboDuration,2.2)
  assert.equal(first.powers.states[11].turboDuration,3.5)
})

test('a blind item tap at the start of a network shuffle cannot fire later',()=>{
  const {host,online,pedals}=launch()
  const guest=host.items.states[1]
  guest.held='shield'
  guest.rolling=itemTime.rolling
  host.advance(1/tickRate,[drive,{...drive,item:true}],online)
  for(let i=0;i<14;i++) host.advance(.125,pedals,online)
  assert.equal(guest.rolling,0)
  assert.equal(guest.held,'shield')
  assert.equal(guest.shield,0)
})

test('a queued rear throw survives a sub-tick release and leaves the next press facing forward',()=>onTodaysDeck(()=>{
  for(const kind of ['tyre','bale','parcel'] as const) {
    const {host,online,pedals}=launch()
    const view=new CircuitPlayback(track,pair,1)
    const local=host.items.states[1]
    local.held=kind
    local.rolling=.04
    host.advance(.5/tickRate,[drive,{...drive,item:true,itemBack:true}],online)
    host.advance(.5/tickRate,pedals,online)
    assert.ok(view.accept(host.snapshot()))
    assert.equal(view.items.itemQueued,true)
    host.advance(snapshotTicks/tickRate,pedals,online)
    assert.ok(view.accept(JSON.parse(JSON.stringify(host.snapshot()))))
    assert.equal(view.items.shots.length,1)
    const back=view.items.shots[0]
    assert.equal(back.kind,kind)
    assert.equal(back.owner,0)
    assert.ok(back.distance<host.drivers[1].player.distance)
    assert.ok(kind==='parcel'?back.speed===0:back.speed<0)
    local.held=kind
    host.advance(1/tickRate,[drive,{...drive,item:true}],online)
    assert.ok(view.accept(host.snapshot()))
    assert.equal(view.items.itemQueued,true,'the next pocket observes the half-second gap')
    for(let i=0;i<4;i++)host.advance(.125,pedals,online)
    assert.ok(view.accept(host.snapshot()))
    assert.equal(view.items.shots.length,2)
    assert.ok(view.items.shots[1].speed>0)
  }
}))

test('guests see the host’s circuit prizes, use events and precise boost lengths',()=>onTodaysDeck(()=>{
  for(const [route,kind] of [['brekka','spring'],['brekka','wool'],['saebol','wave'],['airport','jet']] as const) {
    const course=tracks.find(t=>t.id===route)!
    const host=new CircuitHost(course,pair)
    const view=new CircuitPlayback(course,pair,1)
    const online=[true,true]
    for(let i=0;i<24;i++)host.advance(.125,[],online)
    const local=host.items.states[1]
    local.held=kind
    const frame=host.snapshot()
    const other=kind==='wave'?'wool':'wave'
    frame.powers.states[1].held=other
    assert.equal(view.accept(frame),false)
    frame.powers.states[1].held=kind
    const pickup={id:1,kind:'pickup' as const,racer:1,item:kind,traded:other,distance:0,lateral:0,age:0}
    assert.equal(view.accept({...frame,powers:{...frame.powers,events:[pickup]}}),false)
    assert.ok(view.accept(frame))
    assert.equal(view.items.player.held,kind)
    host.advance(1/tickRate,[drive,{...drive,item:true}],online)
    const used=host.snapshot()
    assert.ok(view.accept(JSON.parse(JSON.stringify(used))))
    assert.ok(view.items.events.some(e=>e.kind==='use' && e.item===kind && e.racer===0))
    assert.equal(view.items.player.held,null)
    assert.ok(view.items.player.turbo>0)
    assert.equal(view.items.turboDuration,host.items.choiceAt(1).turboDuration)
    assert.equal(view.items.player.shield,used.powers.states[1].shield)
    assert.equal(view.items.player.magnet,used.powers.states[1].magnet)
  }
}))

test('all viewers place the right shot, target, boost lane and drift charge on the right seat',()=>onTodaysDeck(()=>{
  const {host,online,pedals}=launch(3)
  const guest=new CircuitPlayback(track,fleet.slice(0,3),1)
  const gate=host.items.gates.find(g=>g.kind==='pad')!
  const [leader,local]=host.drivers
  leader.player.distance=gate.distance+70
  local.player.distance=gate.distance
  local.player.lateral=gate.lateral
  host.items.states[1].held='bale'
  host.advance(1/tickRate,[drive,{...drive,item:true},drive],online)
  const frame=host.snapshot()
  Object.assign(frame.seats[1],{driftCharge:.72,driftTier:2,autoDrift:true,hop:.5,grass:.2})
  frame.powers.events.push({id:500,kind:'block',owner:1,racer:0,item:'bale',age:0,distance:100,lateral:0})
  assert.ok(guest.accept(frame))
  guest.sample(.05)
  assert.equal(guest.items.shots[0].owner,0)
  assert.equal(guest.items.shots[0].target,1)
  assert.equal(guest.items.events.at(-1)?.owner,0)
  assert.equal(guest.items.events.at(-1)?.racer,1)
  assert.ok(guest.items.player.pad>0)
  assert.equal(guest.driftTier,2)
  assert.equal(guest.driftCharge,.72)
  assert.equal(guest.autoDrift,true)
  assert.equal(guest.hop,.5)
  assert.equal(guest.grass,.2)
  online[0]=false
  host.advance(.125,pedals,online)
  assert.ok(guest.accept(host.snapshot()))
  assert.equal(guest.items.shots[0].target,-1)
}))

test('guests interpolate a moving item even when a previous item expires between packets',()=>onTodaysDeck(()=>{
  const {host}=launch()
  const guest=new CircuitPlayback(track,pair,1)
  const a=host.snapshot()
  const b=host.snapshot()
  b.tick+=snapshotTicks
  const tyre={kind:'tyre' as const,owner:0,target:-1,distance:15,lateral:1,speed:72,sideSpeed:0,life:4}
  a.powers.shots.push({...tyre,distance:83,life:.01},tyre)
  b.powers.shots.push({...tyre,distance:18,life:3.958})
  assert.ok(guest.accept(a))
  guest.sample(0)
  assert.ok(guest.accept(b))
  guest.sample(snapshotTicks/tickRate/2)
  assert.equal(guest.items.shots.length,1)
  assert.equal(guest.items.shots[0].distance,16.5)
  assert.equal(b.powers.shots[0].distance,18)
  guest.sample(snapshotTicks/tickRate)
  assert.equal(guest.items.shots[0].distance,18)
}))

test('a guest sees the parcel land before its stationary hazard appears',()=>onTodaysDeck(()=>{
  const {host}=launch()
  const guest=new CircuitPlayback(track,pair,1)
  const a=host.snapshot(), b=host.snapshot()
  b.tick+=snapshotTicks
  const parcel={kind:'parcel' as const,owner:0,target:-1,distance:60,lateral:1,speed:72,sideSpeed:0,life:8.175}
  a.powers.shots.push(parcel)
  b.powers.shots.push({...parcel,speed:0,distance:61.8,life:8.133})
  assert.ok(guest.accept(a))
  assert.ok(guest.accept(b))
  const shot=guest.items.shots[0]
  guest.sample(1/tickRate)
  assert.equal(shot.speed,72)
  assert.equal(shot.distance,60.6)
  guest.sample(3/tickRate)
  assert.equal(shot.speed,0)
  assert.equal(shot.distance,61.8)
  assert.equal(b.powers.shots[0].speed,0)
}))

test('reject malformed item state before a bad packet can change a client HUD or scene',()=>{
  const {host}=launch()
  const guest=new CircuitPlayback(track,pair,1)
  const frame=host.snapshot()
  for(const patch of [
    {cooling:[[host.items.gates.length,.2]]}, {cooling:[[0,-1]]},
    ...[-1,.5,host.items.gates.length,host.items.gates.findIndex(g=>g.kind==='pad')].map(pickup=>({
      states:[{...frame.powers.states[0],pickup},frame.powers.states[1]],
    })),
    {states:[{...frame.powers.states[0],held:'unknown'},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],warning:NaN},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],queued:'true'},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],autoTimer:5},frame.powers.states[1]]},
    {events:[{id:1,kind:'pickup',racer:1,item:'tyre',traded:'unknown',distance:30,lateral:1,age:0}]},
    {states:[{...frame.powers.states[0],turboDuration:0},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],turboDuration:Infinity},frame.powers.states[1]]},
    {events:[{id:1,kind:'pickup',racer:2,item:'tyre',distance:30,lateral:1,age:0}]},
    {events:[{id:2,kind:'hit',owner:2,racer:0,item:'bale',distance:30,lateral:1,age:0}]},
    {events:[{id:3,kind:'stamp',racer:0,item:'bale',distance:30,lateral:1,age:0}]},
    {events:[{id:4,kind:'pickup',racer:0,item:'bale',bucket:'jackpot',distance:30,lateral:1,age:0}]},
    {events:[{id:5,kind:'reveal',racer:0,item:'bale',bucket:'pack',distance:30,lateral:1,age:0}]},
    {events:[{id:6,kind:'hit',racer:0,item:'bale',reaction:'tumble',distance:30,lateral:1,age:0}]},
    {events:[{id:7,kind:'use',racer:0,item:'bale',reaction:'flip',distance:30,lateral:1,age:0}]},
    {events:[{id:8,kind:'hit',racer:0,item:'bale',count:13,distance:30,lateral:1,age:0}]},
    {events:[{id:9,kind:'pickup',racer:0,item:'bale',count:1,distance:30,lateral:1,age:0}]},
    {events:[{id:10,kind:'blast',racer:0,item:'bale',radius:25,distance:30,lateral:1,age:0}]},
    {events:[{id:11,kind:'blast',racer:0,item:'bale',radius:0,distance:30,lateral:1,age:0}]},
    {events:[{id:12,kind:'hit',racer:0,item:'bale',radius:4,distance:30,lateral:1,age:0}]},
    {states:[{...frame.powers.states[0],reaction:{kind:'flip',pose:'cartwheel',soft:false}},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],reaction:{kind:'flip',pose:'spin'}},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],react:-1},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],charges:1.5},frame.powers.states[1]]},
    {states:[{...frame.powers.states[0],active:'rocket'},frame.powers.states[1]]},
    {shots:[{kind:'parcel',owner:1,target:0,distance:2,lateral:0,life:1,sideSpeed:0,speed:-1}]},
    {shots:[{kind:'spring',owner:1,target:0,distance:2,lateral:0,life:1,sideSpeed:0,speed:0}]},
    {shots:[{kind:'tyre',owner:1,target:0,distance:2,lateral:0,life:1,sideSpeed:0,speed:Infinity}]}
  ]) {
    const invalid={...frame,powers:{...frame.powers,...patch}}
    assert.ok(!validCircuitFrame(invalid,2,host.items.gates))
    assert.ok(!guest.accept(invalid))
  }
  assert.equal(guest.latest,undefined)
  // An idle seat leaves the reaction and charge fields out; a frame without them is valid.
  for(const key of ['reaction','react','charges','active'])assert.ok(!(key in frame.powers.states[0]),key)
  assert.ok(guest.accept(frame))
})

test('a full room with all 32 shots and 32 fresh effects fits one server packet',()=>{
  const {host}=launch(12)
  for(const gate of host.items.gates) if(gate.kind==='crate')gate.cooldown=.1234567
  for(const [i,state] of host.items.states.entries()) {
    Object.assign(state,{held:'magnet',rolling:.1234567,shield:6.987654,magnet:5.231546,turbo:1.123456,
      pad:1.1723,slow:.51234,slip:.72345,hit:.22222,immune:1.23456,warning:1.23999,
      reaction:{kind:'bounce',pose:'barrelRoll',soft:true},react:1.1234567,charges:3,active:'magnet'})
    host.items.showChoice(i,true,3.2999,2.91234,host.items.gates[0])
    host.drivers[i].driftExit={stage:'banked',tier:3,fill:.8912345678901234}
    Object.assign(host.drivers[i].player,{distance:1234.1234567891234,lateral:-2.1234567,speed:50.123456789,
      sideSpeed:-12.3456789,steer:.512345678,yaw:.33456789})
  }
  for(let i=0;i<32;i++) {
    host.items.shots.push({kind:i%2?'parcel':'tyre',owner:i%12,target:-1,distance:12413.983123,lateral:-5.312345,
      speed:134.535513,sideSpeed:-17.51248,life:4.12344})
    host.items.events.push(i%3===0 ? {id:i+6000,kind:'pickup',racer:i%12,item:'shield',traded:'magnet',bucket:'frontRun',
      distance:12413.983123,lateral:-5.312345,age:.83251} : i%3===1 ? {id:i+6000,kind:'hit',racer:i%12,owner:(i+1)%12,
      item:'parcel',reaction:'bounce',count:12,distance:12413.983123,lateral:-5.312345,age:.83251} :
      {id:i+6000,kind:'blast',racer:i%12,item:'parcel',radius:12.345678,distance:12413.983123,lateral:-5.312345,age:.83251})
  }
  const frame=host.snapshot()
  assert.ok(validCircuitFrame(frame,12,host.items.gates))
  const packet=JSON.stringify({type:'state',round:10,state:frame})
  assert.ok(Buffer.byteLength(packet)<24*1024)
})

test('LAN standings include each seat once, personal plates, times, DNF and departures',()=>{
  const {host}=launch(12)
  const results=host.snapshot()
  const players=fleet.map((car,slot)=>({car:car.id,slot,name:'Seat '+slot,plate:'Bettý '+slot}))
  players[2].name='A & B <test>'
  const link={players,slot:3,mode:'circuit' as const,trackId:track.id,results}
  assert.equal(standingsMarkup(), '')
  assert.equal(standingsMarkup(link), '')
  results.done=true
  results.seats[3].finished=119.345
  results.seats[6].finished=128.891
  results.seats[1].distance=track.length*.55
  results.seats[7].distance=track.length*.87
  results.seats[7].left=true
  const list=standingsMarkup(link)
  assert.equal(list.split('<li').length,13)
  assert.equal(list.split('aria-current').length,2)
  assert.match(list,/A &amp; B &lt;test&gt;/)
  assert.match(list,/1:59\.345/)
  assert.match(list,/2:08\.891/)
  assert.match(list,/55%/)
  assert.match(list,/87%/)
  assert.ok(list.indexOf('Bettý 3')<list.indexOf('Bettý 6'))
  assert.ok(list.indexOf('Bettý 1')<list.indexOf('Bettý 7'))
  assert.equal(standingsMarkup({...link,mode:'arena'}),'')
})

test('every view of a pickup builds the host\'s reel, and the reveal crosses the wire',()=>{
  const {host,online,pedals}=launch(3)
  const guest=new CircuitPlayback(track,fleet.slice(0,3),2)
  const car=host.drivers[2].player
  const gate=host.items.gates.find(g=>g.kind==='crate')!
  Object.assign(car,{distance:gate.distance,lateral:gate.lateral})
  host.advance(1/tickRate,pedals,online)
  const frame=JSON.parse(JSON.stringify(host.snapshot()))
  assert.ok(validCircuitFrame(frame,3,host.items.gates,host.items.availableKinds))
  assert.ok(guest.accept(frame))
  guest.sample(0)
  const hostEvent=host.items.events.find(e=>e.kind==='pickup' && e.racer===2)!
  const guestEvent=guest.items.events.find(e=>e.kind==='pickup' && e.racer===0)!
  assert.equal(guestEvent.id,hostEvent.id)
  assert.equal(guestEvent.bucket,hostEvent.bucket)
  const held=host.items.states[2].held!
  const hostStrip=revealStrip(hostEvent,host.items.availableKinds,held)
  assert.deepEqual(revealStrip(guestEvent,guest.items.availableKinds,guest.items.player.held!),hostStrip)
  assert.equal(hostStrip.at(-1),held)
  for(let i=0;i<14;i++) host.advance(.125,pedals,online)
  const revealed=JSON.parse(JSON.stringify(host.snapshot()))
  assert.ok(validCircuitFrame(revealed,3,host.items.gates,host.items.availableKinds))
  assert.ok(guest.accept(revealed))
  guest.sample(0)
  const reveal=guest.items.events.filter(e=>e.kind==='reveal' && e.racer===0)
  assert.equal(reveal.length,1)
  assert.equal(reveal[0].item,held)
})

test('a reaction, its event fields and a blast reach every guest in its own seat order',()=>onTodaysDeck(()=>{
  const {host}=launch(3)
  const items=host.items
  items.states[2].reaction={kind:'flip',pose:'hopSpin',soft:false}
  items.states[2].react=.4
  items.states[2].charges=2
  items.states[2].active='turbo'
  items.events.push({id:900,kind:'hit',racer:2,owner:0,item:'bale',reaction:'flip',count:3,distance:30,lateral:1,age:0},
    {id:901,kind:'blast',racer:0,item:'bale',radius:6,distance:40,lateral:0,age:0})
  const packet=JSON.parse(JSON.stringify(host.snapshot()))
  for(const slot of [0,1,2]) {
    const guest=new CircuitPlayback(track,fleet.slice(0,3),slot)
    assert.ok(guest.accept(packet))
    guest.sample(1/60)
    const local=guest.order.indexOf(2)
    assert.deepEqual(guest.items.states[local].reaction,{kind:'flip',pose:'hopSpin',soft:false})
    assert.equal(guest.items.states[local].react,.4)
    assert.equal(guest.items.states[local].charges,2)
    assert.equal(guest.items.states[local].active,'turbo')
    const hit=guest.items.events.find(e=>e.id===900)!
    assert.equal(hit.racer,local)
    assert.equal(hit.reaction,'flip')
    assert.equal(hit.count,3)
    assert.equal(guest.items.events.find(e=>e.id===901)?.radius,6)
  }
}))

test('a seat that finishes or leaves mid-pose is sent upright',()=>{
  const track=tracks[0], models=[cars[0],cars[1],cars[2]]
  const host=new CircuitHost(track,models,[false,false,false])
  const gas:Drive={steer:0,throttle:1,brake:0,clutch:0,shiftUp:false,shiftDown:false,boost:false,reset:false,handbrake:false}
  const pedals=models.map(()=>({...gas}))
  const online=models.map(()=>true)
  for(let i=0;i<32;i++)host.advance(1/8,pedals,online)
  const finisher=host.drivers[1].player
  finisher.distance=track.length*track.laps-9
  finisher.speed=30
  for(const seat of [1,2]){
    host.items.states[seat].reaction={kind:'flip',pose:'barrelRoll',soft:false}
    host.items.states[seat].react=0
  }
  host.advance(1/8,pedals,online)
  online[2]=false
  for(let i=0;i<10;i++)host.advance(1/8,pedals,online)
  const snap=JSON.parse(JSON.stringify(host.snapshot()))
  assert.notEqual(snap.seats[1].finished,null)
  assert.equal(snap.powers.states[1].reaction ?? null,null)
  assert.equal(snap.powers.states[2].reaction ?? null,null)
})
