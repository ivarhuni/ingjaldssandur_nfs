import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ArenaRound, arenaDuration, arenaRadius, arenaRate, arenaReady, arenaRoster, reentry,
  tedderRadius, trickCooldown, trickDelay } from '../src/arena-sim'
import { cars, isTractor } from '../src/cars'
import type { Car, Drive } from '../src/types'

const idle:Drive={
  throttle:0,steer:0,brake:0,clutch:0,reset:false,boost:false,handbrake:false,shiftUp:false,shiftDown:false,
}
const gas={...idle,throttle:1}
const allIdle=Array<Drive>(8).fill(idle)
function started(cars:Car['id'][]=['cx30']) {
  const game=new ArenaRound(cars)
  game.tick=arenaReady*arenaRate
  return game
}
function run(game:ArenaRound,seconds:number,inputs=allIdle,hz=60) {
  for(let i=0;i<seconds*hz;i++) game.advance(1/hz,inputs)
}

test('arena fills small rooms, keeps joins in order and permits matching cars',()=>{
  for(let n=1;n<=8;n++) {
    const humans=Array<Car['id']>(n).fill('rover')
    const roster=arenaRoster(humans)
    assert.equal(roster.length,Math.max(6,n))
    assert.deepEqual(roster.slice(0,n).map(car=>car.id),humans)
    assert.equal(new Set(roster.slice(n)).size,roster.length-n)
  }
  assert.equal(arenaRoster(Array(9).fill('cx30')).length,8)
  const tractors=arenaRoster(['cx30']).filter(isTractor)
  assert.ok(tractors.length>=2)
  for(const car of tractors) {
    const red=parseInt(car.paint.slice(1,3),16)
    assert.ok(red>parseInt(car.paint.slice(3,5),16)*3 && red>parseInt(car.paint.slice(5),16)*3)
  }
})

test('countdown freezes all cars, a stall is bounded and steering uses one fixed step',()=>{
  const a=new ArenaRound(['cx30']), b=new ArenaRound(['cx30'])
  const lineup=a.snapshot().drivers
  a.advance(Infinity,[gas])
  a.advance(-1,[gas])
  a.advance(20,[gas])
  assert.equal(a.tick,arenaRate/10)
  run(a,arenaReady-.1,[gas],60)
  assert.equal(a.time,0)
  assert.deepEqual(a.snapshot().drivers,lineup)
  run(b,arenaReady,[gas],120)
  run(a,30,[gas],30)
  run(b,30,[gas],120)
  assert.deepEqual(a.snapshot(),b.snapshot())
  assert.ok(a.field[0].score>=500)
  assert.ok(a.field.slice(1).every(driver=>driver.score>0))
})

test('driver can reverse, use boost and recharge on release',()=>{
  const game=started()
  const me=game.field[0]
  run(game,.5,[{...idle,brake:1},...allIdle])
  assert.ok(me.speed<0)
  const boost=[{...gas,boost:true},...allIdle]
  run(game,.6,boost)
  assert.ok(me.speed>0 && me.boosting && me.charge<.9)
  const previous=me.charge
  run(game,.2,allIdle)
  assert.ok(!me.boosting && me.charge>previous)
})

test('a bumper hit earns a chain and a credited ring out, followed by a safe re-entry',()=>{
  const game=started()
  game.tick+=3*arenaRate
  const [attacker,defender]=game.field
  Object.assign(attacker,{z:arenaRadius-5.4,yaw:Math.PI,vz:20})
  Object.assign(defender,{x:0,z:arenaRadius-1,yaw:0,vz:0})
  run(game,1/arenaRate,allIdle,arenaRate)
  assert.equal(attacker.score,150)
  assert.ok(defender.vz>10 && defender.impact>0)
  // A reset between contact and the boundary must not erase the ring out.
  run(game,.1,[idle,{...idle,reset:true},...allIdle])
  assert.equal(defender.score,0)
  assert.ok(defender.outUntil>game.time)
  assert.equal(attacker.chain,2)
  assert.equal(attacker.score,150+350*2)
  assert.equal(attacker.shoves,1)
  run(game,reentry+.05)
  assert.equal(defender.outUntil,0)
  assert.ok(defender.radial<=arenaRadius-6.9)
  assert.ok(game.field.every(d=>d===defender || Math.hypot(d.x-defender.x,d.z-defender.z)>6))
  run(game,4)
  assert.equal(attacker.chain,0)
  assert.equal(attacker.shoves,1)
  assert.equal(game.place(0),1)
  assert.equal(game.place(1),2)
})

test('a gentle rub or leaving the ring without contact gives no points',()=>{
  const game=started()
  const [a,b]=game.field
  Object.assign(a,{z:arenaRadius-5.4,yaw:Math.PI,vz:2})
  Object.assign(b,{x:0,z:arenaRadius-1,yaw:0,vz:0})
  run(game,.1)
  assert.ok(b.vz>0)
  b.z=arenaRadius+.1
  run(game,.1)
  assert.ok(b.outUntil>game.time)
  assert.equal(a.score,0)
  assert.equal(a.shoves,0)
  assert.ok(game.field.every(d=>game.place(d.slot)===1))
})

test('pair cooldown prevents repeated points, chain caps at four and simultaneous hits can tie',()=>{
  const game=started()
  const [a,b]=game.field
  function collide() {
    Object.assign(a,{x:0,z:2.15,yaw:0,vz:-11})
    Object.assign(b,{x:0,z:-2.15,yaw:Math.PI,vz:11})
    game.advance(1/arenaRate,allIdle)
  }
  collide()
  assert.equal(a.score,150)
  assert.equal(b.score,150)
  collide()
  assert.equal(a.score,150)
  for(let i=0;i<4;i++) { run(game,.75); collide() }
  assert.equal(a.chain,4)
  assert.equal(a.score,150*(1+2+3+4+4))
  assert.equal(a.score,b.score)
})

test('eight-driver snapshots fit in 1.5 kB, clients take only newer complete host states',()=>{
  const roster=Array<Car['id']>(8).fill('massey-max')
  const a=started(roster), b=new ArenaRound(roster)
  const inputs=Array<Drive>(8).fill(gas)
  for(let i=0;i<100;i++) {
    a.advance(1/24,inputs)
    const raw=JSON.stringify(a.snapshot())
    assert.ok(raw.length<1500)
    const state=JSON.parse(raw)
    assert.ok(b.receive(state))
    assert.deepEqual(JSON.parse(JSON.stringify(b.snapshot())),state)
    assert.equal(b.receive(state),false)
  }
  const clean=b.snapshot()
  for(const bad of [null,{}, {tick:3,drivers:[]}, ...[NaN,Infinity,1.5,33_000].map(value=>{
    const state=a.snapshot()
    state.tick++
    state.drivers[7][0]=value
    return state
  })]) assert.equal(b.receive(bad),false)
  assert.deepEqual(b.snapshot(),clean)
})

test('solo and all-bot rounds finish at 90 s and preserve the final standings',()=>{
  for(const inputs of [[gas],[]]) {
    const game=new ArenaRound(['cx30'])
    run(game,arenaDuration+arenaReady,inputs,30)
    assert.ok(game.done)
    assert.equal(game.time,arenaDuration)
    assert.ok(game.field.every(d=>d.score>0 && Number.isFinite(d.x+d.z+d.speed)))
    const final=game.snapshot()
    const guest=new ArenaRound(['cx30'])
    assert.ok(guest.receive(final))
    assert.ok(guest.done)
    assert.equal(guest.place(0),game.place(0))
    run(game,5,inputs)
    assert.deepEqual(game.snapshot(),final)
  }
})

test('twenty bot lineups score and recover within the advertised delay',()=>{
  const choices:Car['id'][]=['cx30','massey-super','rover','legacy01','lancer','massey-max','volvo','cx3','corolla']
  for(let i=0;i<20;i++) {
    const roster=Array.from({length:6},(_,slot)=>choices[(i+slot*(1+Math.floor(i/choices.length)))%choices.length])
    const game=started(roster)
    const outside=Array<number>(6).fill(0)
    for(let j=0;j<arenaDuration*arenaRate;j++) {
      game.advance(1/arenaRate,[])
      for(const driver of game.field) {
        assert.ok(Number.isFinite(driver.x+driver.z+driver.speed+driver.yaw))
        outside[driver.slot]=driver.outUntil?outside[driver.slot]+1:0
        assert.ok(outside[driver.slot]/arenaRate<=reentry)
      }
    }
    assert.ok(game.field.every(d=>d.score>0))
  }
})

test('a centred-stick driver stays in play and the guest tracks every tick within one centimetre',()=>{
  const game=new ArenaRound(['cx30'])
  const guest=new ArenaRound(['cx30'])
  let away=0
  const controls=[gas]
  for(let frame=0;frame<(arenaDuration+arenaReady)*arenaRate;frame++) {
    game.advance(1/arenaRate,controls)
    if(game.field[0].outUntil) away++
    assert.ok(guest.receive(game.snapshot()))
    for(const d of game.field) {
      const replica=guest.field[d.slot]
      assert.ok(Math.hypot(d.x-replica.x,d.z-replica.z)<.01)
      assert.equal(d.score,replica.score)
    }
  }
  assert.ok(away<.2*arenaDuration*arenaRate)
})

test('every selectable car scores on throttle alone and is knocked out at most three times',()=>{
  for(const car of cars) {
    const game=started([car.id])
    const inputs=[gas]
    let outs=0
    while(!game.done) {
      const wasOut=game.field[0].outUntil
      game.advance(1/30,inputs)
      if(!wasOut && game.field[0].outUntil) outs++
    }
    assert.ok(game.field[0].score>0 && outs<=3,car.model)
  }
})

const use={...idle,shiftUp:true}
const cycle={...idle,shiftDown:true}
const frame=1/arenaRate

test('Karmageddon starts with a ready power and consumes each tap in one tick at any refresh rate',()=>{
  const game=new ArenaRound(['cx30'])
  const me=game.field[0]
  assert.equal(arenaRadius*2,148)
  assert.equal(me.trick,0)
  game.advance(.1,[use])
  assert.equal(game.bursts.length,0)
  run(game,arenaReady-.1)
  assert.equal(me.readyAt,0)
  game.advance(frame/2,[cycle,...allIdle])
  assert.equal(me.trick,0)
  game.advance(frame/2,allIdle)
  assert.equal(me.trick,1)
  game.advance(.1,[cycle,...allIdle])
  assert.equal(me.trick,2)
  game.advance(frame/2,[use,...allIdle])
  game.advance(frame/2,allIdle)
  assert.equal(game.bursts.length,1)
  assert.equal(game.bursts[0].kind,2)
  assert.equal(me.trick,0)
  assert.equal(me.readyAt,game.time+trickCooldown)
  // Switching works while the power charges, without firing or a new reload.
  const readyAt=me.readyAt
  game.advance(.1,[{...use,shiftDown:true},...allIdle])
  assert.equal(me.trick,1)
  assert.equal(me.readyAt,readyAt)
  assert.equal(game.bursts.length,1)
  run(game,.8)
  assert.equal(game.bursts.length,1)
  run(game,.2)
  assert.equal(game.bursts.length,0)
  game.advance(.1,[use,...allIdle])
  assert.equal(game.bursts.length,0)
  assert.equal(me.readyAt,readyAt)
  run(game,trickCooldown)
  game.advance(frame,[use,...allIdle])
  assert.equal(game.bursts[0].kind,1)
  assert.equal(game.bursts[0].id,2)
})

test('foam helps on an off-centre rival, hits once on arrival and credits the push over the rim',()=>{
  const game=started()
  const [me,behind,,rival]=game.field
  Object.assign(me,{x:0,z:-arenaRadius+27})
  Object.assign(rival,{x:5,z:-arenaRadius+2})
  Object.assign(behind,{x:0,z:me.z+8})
  game.advance(frame,[use,...allIdle])
  const burst=game.bursts[0]
  assert.equal(burst.tx,rival.x)
  assert.equal(burst.tz,rival.z)
  run(game,(Math.ceil(trickDelay[0]*arenaRate)-1)*frame,allIdle,arenaRate)
  assert.equal(me.score,0)
  assert.equal(rival.impact,0)
  game.advance(frame,allIdle)
  assert.equal(me.score,90)
  assert.ok(rival.vz<0 && rival.impact>.9)
  assert.equal(behind.impact,0)
  run(game,.2)
  assert.ok(rival.outUntil>game.time)
  assert.equal(me.score,90+350*2)
  assert.equal(me.shoves,1)
})

test('a bouncing bale scatters a group while the tedder catches cars to either side and behind',()=>{
  for(const kind of [1,2] as const) {
    const game=started()
    const [me,left,right,distant]=game.field
    Object.assign(me,{x:0,z:0,trick:kind})
    const z=kind===1 ? -23 : 8
    Object.assign(left,{x:-2.7,z})
    Object.assign(right,{x:2.7,z})
    Object.assign(distant,{x:0,z:tedderRadius+3})
    game.advance(frame,[use,...allIdle])
    const burst=game.bursts[0]
    assert.equal(burst.kind,kind)
    assert.equal(burst.tz,kind===1 ? z : 0)
    run(game,trickDelay[kind],allIdle,arenaRate)
    assert.ok(left.vx<0 && right.vx>0)
    assert.equal(me.chain,2)
    assert.equal(me.score,(kind===1?100:65)*3)
    assert.equal(distant.impact,0)
    assert.equal(me.impact,0)
    run(game,.25)
    assert.equal(me.chain,2)
  }
})

test('scoring bumper contact recharges the next power without permitting immediate reuse',()=>{
  const game=started()
  const [me,rival]=game.field
  Object.assign(me,{z:2.15,yaw:0,vz:-11})
  Object.assign(rival,{x:0,z:-2.15,yaw:Math.PI,vz:11})
  game.advance(frame,[use,...allIdle])
  assert.ok(me.readyAt<game.time+trickCooldown && me.readyAt>game.time+1)
  game.advance(frame,[use,...allIdle])
  assert.equal(game.bursts.length,1)
  assert.equal(me.trick,1)
})

test('the host fits eight simultaneous powers in 1.5 kB and the guest rejects bad events atomically',()=>{
  const roster=Array<Car['id']>(8).fill('massey-max')
  const host=started(roster), guest=new ArenaRound(roster)
  host.advance(frame,Array<Drive>(8).fill(use))
  const state=host.snapshot()
  assert.equal(state.bursts.length,8)
  assert.ok(JSON.stringify(state).length<1500)
  assert.ok(guest.receive(state))
  const clean=guest.snapshot()
  assert.deepEqual(clean,state)
  const malformed=[
    (s:typeof state)=>{s.bursts[7][0]=s.bursts[0][0]},
    (s:typeof state)=>{s.bursts[7][1]=3},
    (s:typeof state)=>{s.bursts[7][2]=0},
    (s:typeof state)=>{s.bursts[7][2]=8},
    (s:typeof state)=>{s.bursts[7][3]=90_000},
    (s:typeof state)=>{s.bursts[7][6]=NaN},
    (s:typeof state)=>{s.bursts[7][7]=99},
    (s:typeof state)=>{s.bursts[7].pop()},
    (s:typeof state)=>{s.bursts.push(s.bursts[0])},
    (s:typeof state)=>{s.drivers[7][16]=-1},
    (s:typeof state)=>{s.drivers[7][17]=999_999},
  ]
  for(const modify of malformed) {
    const bad=host.snapshot()
    bad.tick++
    bad.drivers[0][9]=500
    modify(bad)
    assert.equal(guest.receive(bad),false)
    assert.deepEqual(guest.snapshot(),clean)
  }
  host.advance(.1,allIdle)
  assert.ok(guest.receive(host.snapshot()))
  assert.deepEqual(guest.snapshot(),host.snapshot())
})

test('bots use all three tricks and all replicas keep their bursts as the round advances',()=>{
  const host=started(), guest=new ArenaRound(['cx30'])
  const kinds=new Set<number>()
  const owners=new Set<number>()
  for(let i=0;i<arenaDuration*24;i++) {
    host.advance(1/24,[])
    const state=host.snapshot()
    assert.ok(guest.receive(state))
    assert.deepEqual(guest.snapshot(),state)
    for(const burst of guest.bursts) {
      kinds.add(burst.kind)
      owners.add(burst.slot)
    }
  }
  assert.equal(kinds.size,3)
  assert.equal(owners.size,host.field.length)
  assert.ok(guest.done)
})

test('a guest tap during recharge never fires later without a fresh press',()=>{
  const host=started(['cx30','rover'])
  const guest=new ArenaRound(['cx30','rover'])
  host.advance(frame,[idle,use,...allIdle])
  const ready=host.field[1].readyAt
  assert.ok(guest.receive(host.snapshot()))
  assert.equal(guest.bursts[0].slot,1)
  run(host,2)
  host.advance(frame/2,[idle,use,...allIdle])
  host.advance(frame/2,allIdle)
  assert.equal(host.field[1].readyAt,ready)
  run(host,trickCooldown-2)
  assert.ok(guest.receive(host.snapshot()))
  assert.equal(guest.bursts.length,0)
  host.advance(frame,[idle,use,...allIdle])
  assert.ok(guest.receive(host.snapshot()))
  assert.equal(guest.bursts[0].id,2)
  assert.equal(guest.bursts[0].slot,1)
})
