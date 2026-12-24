import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { extraRoom } from '../src/open-verges'
import { withOpenSides } from '../src/open-track'
import { Race } from '../src/race'
import { raceStunts } from '../src/race-stunts'
import { FinishReplay, Motion } from '../src/replay'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'
import { collectVergeFilm } from '../src/verge-film'

const car = cars.find(c => c.id === 'cx30')!
const astun = racingTracks.find(t => t.id === 'astun')!
const gas = { throttle: 1, steer: 0, brake: 0, boost: false, clutch: 0, handbrake: false, reset: false, shiftUp: false, shiftDown: false }
const open = (t: Track) => withOpenSides(t, true)
function field(t: Track, side: -1 | 1) {
  for (let d = 0; d < t.length; ++d) if (extraRoom(t, d, side) > 10 && extraRoom(t, d + 15, side) > 10) return d
  throw Error(t.id)
}

function rig(t = open(astun)) {
  const race = new Race(t, car, makeTune(car), false, 'club', 0, false)
  race.countdown = 0
  race.gear = 2
  return race
}

test('the outside tyre picks up soil first, using metres and the yawed contact patch', () => {
  const t = open(astun)
  const wheel = { car, distance: field(t,-1), lateral: -t.width/2, speed: 20, yaw: 0,
    sideSpeed: 0, filmLeft: 0, filmRight: 0 }
  const other = { ...wheel, lateral: -wheel.lateral, distance: field(t,1) }
  const split = { ...wheel }
  collectVergeFilm(t, wheel, 22)
  collectVergeFilm(t, other, 22)
  for (let i=0; i<120; ++i) collectVergeFilm(t, split, 22/120)
  assert.ok(wheel.filmLeft > .85 && wheel.filmRight === 0)
  assert.equal(wheel.filmLeft, other.filmRight)
  assert.equal(other.filmLeft, 0)
  assert.ok(Math.abs(split.filmLeft - wheel.filmLeft) < 1e-12)
  const yawed = { ...wheel, yaw: .78, filmLeft: 0 }
  collectVergeFilm(t, yawed, 4)
  assert.ok(yawed.filmRight > 0 && yawed.filmLeft > 0)
  const paused = { ...wheel }
  collectVergeFilm(t, wheel, 0)
  assert.deepEqual(wheel, paused)
})

test('water washes the film faster than road travel, and airborne sections hold the load', () => {
  for (const kind of ['fords','jumps','loops'] as const) {
    // Brekka's ford lies under a leap, so it washes nobody.
    const t = racingTracks.find(t=>raceStunts(t)[kind].length && (kind!=='fords' || t.id!=='brekka'))!
    const p = raceStunts(t)[kind][0]
    const probe = { car, distance: (p.start+p.end)/2, lateral: 0, yaw: 0, speed: 36,
      sideSpeed: 0, filmLeft: 1, filmRight: .5 }
    collectVergeFilm(open(t), probe, 16)
    if (kind==='fords') {
      assert.ok(probe.filmLeft < .4 && probe.filmRight < .2)
    } else assert.deepEqual([probe.filmLeft,probe.filmRight],[1,.5])
  }
})

test('an open field paints the live view and a finish recording while a new grid starts clean', () => {
  for (const t of [astun, racingTracks.find(t=>t.id==='airport')!]) {
    const race=rig(open(t)), motion=new Motion(race)
    const p=race.player
    for(const d of race.racers.slice(1)) d.finished=0
    Object.assign(p,{distance:field(t,-1),lateral:-t.width/2-5,speed:20})
    for(let i=0;i<50;i++){
      motion.beforeTick()
      race.step(1/120,gas)
    }
    assert.ok(p.filmLeft!>.4 && p.filmRight!>.4)
    assert.equal(motion.view(.4).player.filmLeft,p.filmLeft)
    const clip=new FinishReplay()
    p.distance=t.length*t.laps-60
    for(let i=0;i<4;i++) clip.record(race)
    const load=p.filmLeft
    p.filmLeft=0
    assert.equal(clip.sample(0)!.player.filmLeft,load)
    assert.equal(rig(open(t)).player.filmLeft,0)
    assert.ok(!('filmLeft' in rig(withOpenSides(t,false)).player))
  }
})

test('split views keep the two drivers’ marks separate, and rendering never changes the drive', () => {
  function run(views:number) {
    const race=rig(), pair=new SplitRace(race,makeTune(race.racers[1].car))
    const a=new Motion(race,true), b=new Motion(pair.second,true)
    for (const r of [race,pair.second]) { r.countdown=0; r.gear=2 }
    for(const d of race.racers.slice(2)) d.finished=0
    race.items.setSeed(624)
    const distance=field(race.track,1)
    Object.assign(race.player,{distance,lateral:0,speed:18})
    Object.assign(pair.second.player,{distance,lateral:race.track.width/2+4,speed:18})
    for(let i=0;i<48;i++){
      if(views){a.beforeTick();b.beforeTick()}
      pair.step(1/120,gas,gas)
      for(let j=0;j<views;j++) {
        assert.equal(a.view(j/views).racers[1].filmRight,b.view(j/views).player.filmRight)
      }
    }
    assert.equal(race.player.filmRight,0)
    assert.ok(pair.second.player.filmRight!>.38)
    return race.racers.map(p=>[p.distance,p.lateral,p.speed,p.yaw,p.filmLeft,p.filmRight])
  }
  const control=run(0)
  assert.deepEqual(run(1),control)
  assert.deepEqual(run(3),control)
})
