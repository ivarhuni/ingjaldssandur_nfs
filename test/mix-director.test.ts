import test from 'node:test'
import assert from 'node:assert/strict'
import { cruiseLevel } from '../src/road-sound'
import { MixDirector } from '../src/mix-director'
import { voiceCap, priority, VoicePool } from '../src/voice-pool'
import { ArenaMotors } from '../src/arena-audio'
import { ArenaDriver } from '../src/arena-sim'
import { cars, makeTune } from '../src/cars'
import { Soundtrack } from '../src/audio'
import { Race } from '../src/race'
import { tracks } from '../src/tracks'
import type { Road } from '../src/road-sound'
import { FakeNode, fakeAudio } from './fake-audio'

test('a full pool steals the quietest in the lowest class across seats, protecting warnings', () => {
  const pool = new VoicePool(), stolen: number[] = []
  for (let i = 0; i < voiceCap.shots; i++) {
    const rank = i < 20 ? priority.warning : priority.debris
    assert.ok(pool.take(1, 3, rank, i === 21 ? .01 : .5, () => stolen.push(i)))
  }
  assert.ok(!pool.take(1, 2, priority.creature, .75, () => {}))
  assert.ok(pool.take(1.5, 2, priority.speech, .25, () => {}))
  assert.deepEqual(stolen, [21])
  assert.equal(pool.size, voiceCap.shots)
  assert.ok(pool.take(5, 6, priority.creature, .05, () => {}))
  assert.equal(pool.size, 1)
})

test('a boom frees inaudible accents for a quarter second and keeps personal cues', () => {
  const pool = new VoicePool(), stopped: number[] = []
  for (const rank of Object.values(priority)) pool.take(1, 2, rank, .05, () => stopped.push(rank))
  pool.boom(1.1, .85)
  assert.deepEqual(stopped, [priority.creature, priority.debris, priority.other])
  assert.equal(pool.take(1.32, 2, priority.other, .01, () => {}), false)
  assert.ok(pool.take(1.36, 2, priority.other, .01, () => {}))
})

test('a warning inside a boom never raises the engine or the background', () => {
  const tap = () => {
    const events: number[][] = []
    const param = {setTargetAtTime(...row: number[]) {events.push(row)}, cancelScheduledValues() {}} as unknown as AudioParam
    return {events, param}
  }
  const a = tap(), b = tap(), c = tap(), d = tap()
  const director = new MixDirector(a.param, b.param, c.param, d.param)
  director.boom(5)
  director.warning(5.08)
  director.hush(5.12,.06)
  assert.equal(a.events[0][0], a.events[2][0])
  assert.deepEqual(b.events[0], [10 ** (-12 / 20),5,.004])
  assert.deepEqual(c.events, d.events)
  assert.deepEqual(c.events[0], [10 ** (-10 / 20),5.12,.002])
})

test('the arena excludes the local seat, tracks ring outs and reuses world positions', () => {
  const grid = cars.slice(0,9).map((car,i) => new ArenaDriver(car,i))
  const motors = new ArenaMotors(grid,3,true)
  const origin = {x:150,z:-185}
  const a = motors.frame(origin,1.4), slots = a.pack!, first = slots[0]
  assert.equal(slots.length,8)
  assert.ok(!slots.some(s => s.car === grid[3].car))
  Object.assign(grid[0], {x:8,z:-9,vx:3,vz:4,outUntil:10})
  const b = motors.frame(origin,.2)
  assert.equal(a,b)
  assert.equal(b.pack,slots)
  assert.equal(b.pack![0],first)
  assert.deepEqual([first.x,first.z,first.speed,first.gone], [158,-194,5,true])
  assert.equal(b.surface,'packed')
})

test('the high-speed mix leaves launch, passes and ordinary road speeds intact', () => {
  assert.equal(cruiseLevel(0,false),1)
  assert.equal(cruiseLevel(30,false),1)
  assert.equal(cruiseLevel(42,true),1)
  for (const speed of [44,54,66,72]) {
    assert.ok(cruiseLevel(speed,true) > cruiseLevel(speed,false))
    assert.ok(cruiseLevel(speed,false) <= cruiseLevel(speed-1,false))
  }
  assert.equal(cruiseLevel(110,false),cruiseLevel(66,false))
  assert.equal(cruiseLevel(70,false),10**(-3/20))
  assert.equal(cruiseLevel(70,false,true),10**(-8/20))
  assert.ok(cruiseLevel(70,true) > cruiseLevel(70,false))
})

test('restarting in race mode reopens both sets of gates without a pause or scene change', t => {
  const {ctx,audio,node} = fakeAudio(t)
  const game = new Soundtrack()
  game.mode('race')
  const road = game as unknown as {road:Road; otherRoad?:Road}
  const loading = new Promise<boolean>(()=>{})
  Object.assign(game,{studio:{
    ctx:audio, cues:node(), vehicles:node(), prizes:node(), booms:node(),
    impacts:{silence() {}}, hits:{prepare() {}}, combustion:loading, ground:loading,
    bus(out:FakeNode,gain=1) { const v=new FakeNode(ctx,{gain}); v.connect(out); return v },
  }})
  const car=cars.find(c=>c.id==='cx30')!
  const race=()=>new Race(tracks[0],car,makeTune(car),false,'club',1)
  const gates=(r:Road)=>[r.bus,r.motors,r.prizes,r.booms].map(n=>n.gain.value)
  game.primeRace(race())
  const old=road.road
  game.primeRace(race(),race())
  game.mode('race')
  assert.deepEqual(gates(old),[0,0,0,0])
  for(const seat of [road.road,road.otherRoad!]) assert.deepEqual(gates(seat),[1,Math.SQRT1_2,1,1])
  game.primeField(race())
  game.mode('race')
  assert.deepEqual(gates(road.road),[1,1,1,1])
  assert.equal(road.otherRoad,undefined)
  const quad=road.road
  game.parkMotor()
  game.parkMotor()
  assert.deepEqual(gates(quad),[0,0,0,0])
  assert.equal(road.road,undefined)
})
