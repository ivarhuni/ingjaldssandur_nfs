import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arenaAwardLabel, arenaEdgeTip, arenaPowerTip } from '../src/arena-guidance'
import { ArenaRound, arenaRadius, arenaRate, arenaReady, tedderRadius } from '../src/arena-sim'
import { setLanguage } from '../src/i18n'
import type { Drive } from '../src/types'

const idle:Drive={throttle:0,steer:0,brake:0,boost:false,clutch:0,handbrake:false,reset:false,shiftUp:false,shiftDown:false}

test('an outward sprint gets a turn cue 1.25 s before the rim at constant velocity',()=>{
  const [me]=new ArenaRound(['cx30']).field
  for(const speed of [16,26,36,47]) {
    Object.assign(me,{z:arenaRadius-speed*1.26,vz:speed,yaw:Math.PI-.1})
    assert.equal(arenaEdgeTip(me,'S'),'')
    me.z+=speed*.02
    assert.match(arenaEdgeTip(me,'S'),/Turn left/)
    me.yaw=-me.yaw
    assert.match(arenaEdgeTip(me,'S'),/Turn right/)
    me.vz=-speed
    assert.equal(arenaEdgeTip(me,'S'),'')
  }
})

test('a sideways push follows the circular boundary and an inward recovery clears the warning',()=>{
  const [me]=new ArenaRound(['cx30']).field
  Object.assign(me,{x:60,z:0,yaw:0,vx:1,vz:-20})
  assert.equal(arenaEdgeTip(me,'S'),'')
  me.vz=-36
  assert.match(arenaEdgeTip(me,'S'),/Turn left/)
  me.vz=-28
  assert.equal(arenaEdgeTip(me,'S'),'')
  assert.match(arenaEdgeTip(me,'S',true),/Turn left/)
  me.vx=-12
  assert.equal(arenaEdgeTip(me,'S',true),'')
})

test('following the turn cue after a short reaction delay keeps a boosted CX-30 on deck',()=>{
  const [me]=new ArenaRound(['cx30']).field
  Object.assign(me,{z:-20,yaw:.1,vx:36*Math.sin(.1),vz:-36*Math.cos(.1)})
  let turnAt=Infinity
  for(let tick=0;tick<arenaRate*2;tick++) {
    if(!Number.isFinite(turnAt) && arenaEdgeTip(me,'S')) {
      assert.match(arenaEdgeTip(me,'S'),/Turn right/)
      turnAt=tick+Math.round(arenaRate*.4)
    }
    // Isolate the cue from the separate human steering assist.
    me.move({...idle,throttle:1,boost:tick<turnAt,steer:tick>=turnAt?1:0},tick/arenaRate,undefined)
    assert.ok(me.radial<arenaRadius)
  }
  assert.ok(turnAt<arenaRate)
})

test('only a near-stop facing out at the rim needs the mapped reverse hint',()=>{
  const [me]=new ArenaRound(['cx30']).field
  assert.equal(arenaEdgeTip(me,'LT'),'')
  me.yaw=Math.PI
  assert.equal(arenaEdgeTip(me,'LT'),'Hold LT to reverse')
  me.vz=36
  assert.match(arenaEdgeTip(me,'LT'),/Turn/)
  me.yaw=0
  assert.match(arenaEdgeTip(me,'LT'),/Accelerate back/)
  me.outUntil=2
  assert.equal(arenaEdgeTip(me,'LT'),'')
  Object.assign(me,{outUntil:0,z:10,vz:0,yaw:Math.PI})
  assert.equal(arenaEdgeTip(me,'LT'),'')
})

test('each power tip matches the live reach and each score label respects shared awards',()=>{
  for(const kind of [0,1,2] as const) {
    const round=new ArenaRound(['cx30'])
    round.tick=arenaReady*arenaRate
    const [me,other]=round.field
    Object.assign(me,{x:0,z:0,trick:kind})
    const reach=Number(arenaPowerTip(kind).match(/(\d+) m/)?.[1])
    assert.ok(reach>0)
    // With no car in range each forward power travels its full reach.
    round.advance(1/arenaRate,[{...idle,shiftUp:true},idle])
    const burst=round.bursts[0]
    if(kind!==2) assert.equal(-burst.tz,reach)
    else assert.equal(tedderRadius,reach)
    Object.assign(other,{x:0,z:-reach})
    for(let i=0;i<4;i++) round.advance(.1,Array(6).fill(idle))
    assert.equal(me.award,[90,100,65][kind])
    assert.equal(arenaAwardLabel(me.award),['Foam','Hit','Tedder'][kind])
  }
  assert.equal(arenaAwardLabel(150),'Bump')
  assert.equal(arenaAwardLabel(350),'Ring out')
})

test('Icelandic guidance follows language and remapped brake controls',()=>{
  setLanguage('is')
  try {
    const [me]=new ArenaRound(['cx30']).field
    me.yaw=Math.PI
    assert.equal(arenaEdgeTip(me,'L2'),'Haltu L2 inni til að bakka')
    assert.match(arenaPowerTip(0),/Froða/)
    assert.match(arenaPowerTip(1),/Rúlla/)
    assert.match(arenaPowerTip(2),/Heyþyrla/)
    assert.equal(arenaAwardLabel(350),'Ýtt út')
  } finally {
    setLanguage('en')
  }
})
