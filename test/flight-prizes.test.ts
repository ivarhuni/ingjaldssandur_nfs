import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera } from 'three'
import { cars, makeTune } from '../src/cars'
import { FlightPrizeArt } from '../src/flight-prize-art'
import { FlightChain, flightPrizes } from '../src/flight-prizes'
import { Race } from '../src/race'
import { isAirborne, jumpLip } from '../src/race-jumps'
import { raceRows } from '../src/race-rows'
import { raceStunts } from '../src/race-stunts'
import { Motion } from '../src/replay'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import type { Track } from '../src/types'

function takeoff(track:Track) {
  const [first] = flightPrizes(track)
  const {start,end} = raceStunts(track).jumps.find(j=>j.start<first.distance && j.end>first.distance)!
  return start+(end-start)*jumpLip
}

test('eleven distinct strings occupy only the most isolated family circuit jumps',()=>{
  for (const track of [...tracks,road624]) assert.deepEqual(flightPrizes(track),[])
  const motifs = new Set(), formations = new Set()
  for (const track of racingTracks) {
    const prizes = flightPrizes(track)
    assert.equal(prizes,flightPrizes({...track,laps:1}))
    assert.equal(prizes.length,5)
    motifs.add(prizes[0].motif)
    formations.add(prizes.slice(1,4).map(p=>p.lateral).join(','))
    const {jumps,forks,fords,loops} = raceStunts(track)
    const rows = raceRows(track).map(r=>({start:r.distance,end:r.distance}))
    const obstacles = [...rows,...forks,...fords,...loops]
    const gap = (jump:typeof jumps[number])=>Math.min(...obstacles.map(o=>
      Math.max(jump.start-o.end,o.start-jump.end)))
    const best = Math.max(...jumps.map(gap))
    const jump = jumps.find(j=>gap(j)===best)!
    assert.ok(best>45,track.id)
    assert.equal(Math.sign(prizes[0].lateral),Math.sign(track.at(takeoff(track)).curvature))
    assert.equal(prizes[4].lateral,prizes[0].lateral)
    for (const [i,p] of prizes.entries()) {
      assert.equal(p.motif,prizes[0].motif)
      assert.ok(p.distance>jump.start && p.distance<jump.end && isAirborne(track,p.distance))
      assert.ok(!i || p.distance-prizes[i-1].distance>13,track.id)
      assert.ok(Math.abs(p.lateral)<track.width/2 && p.reach>0)
    }
  }
  assert.equal(motifs.size,11)
  assert.equal(formations.size,11)
})

test('the launch lane earns either three or five, even when the car changes sides in midair',()=>{
  for (const track of racingTracks) {
    const prizes = flightPrizes(track), lip = takeoff(track)
    const sign = Math.sign(prizes[0].lateral)
    for (const offset of [-track.width/2,0,1.99,2,track.width/2]) {
      const chain = new FlightChain(track)
      const lane = sign*offset
      const earned:number[] = []
      for (let d=lip-5;d<prizes[4].distance+5;d+=.5) {
        const x = d<=lip ? lane : -sign*5
        if (chain.step(d,x,60)) earned.push(chain.mask)
        if (d>lip) assert.equal(chain.pending,(offset>=2 ? 31 : 14) & ~chain.mask)
        assert.equal(chain.step(d,x,0),0)
      }
      assert.deepEqual(earned,offset>=2 ? [1,3,7,15,31] : [2,6,14],track.id)
      assert.equal(chain.count,earned.length)
    }
  }
})

for (const recovery of [4,5]) {
  const when = recovery===4 ? 'before' : 'after'
  test(`recovery ${when} takeoff respects the launch line at 30, 60 and 120 Hz`,()=>{
    const expected = recovery===4 ? 3 : 5
    const track = racingTracks.find(t=>t.id==='brekka')!, car = cars[0]
    const race = new Race(track,car,makeTune(car),false,'club')
    for (const rival of race.racers.slice(1)) rival.finished = 0
    race.countdown = 0
    race.gear = 5
    const lip = takeoff(track)
    Object.assign(race.player,{distance:lip-1.5,lateral:-3,speed:50})
    const motion = new Motion(race)
    const displays = [30,60,120].flatMap(hz=>[0,.5].map(alpha=>({
      interval:120/hz, alpha, art:new FlightPrizeArt(track,new PerspectiveCamera()), notes:[] as number[],
    })))
    for (let tick=0;tick<=400;tick++) {
      if (tick) {
        motion.beforeTick()
        race.step(1/120,{steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,
          shiftUp:false,shiftDown:false,reset:tick===recovery})
      }
      if (tick===recovery-1) {
        assert.equal(race.player.distance>lip,recovery===5)
        assert.ok(race.player.lateral < -2)
      }
      if (tick===recovery) assert.ok(Math.abs(race.player.lateral)<.01)
      for (const {interval,alpha,art,notes} of displays) {
        if (tick%interval===0 && art.update(motion.view(alpha),true)) notes.push(art.chain.count)
      }
    }
    for (const {art} of displays) assert.equal(art.chain.count,expected)
    for (const {notes} of displays) assert.deepEqual(notes,expected===5 ? [1,2,3,4,5] : [1,2,3])
  })
}

test('the pin chimes once when the interpolated car reaches it, even between ticks',()=>{
  const track = racingTracks.find(t=>t.id==='brekka')!, car = cars[0]
  const race = new Race(track,car,makeTune(car),false,'club')
  const art = new FlightPrizeArt(track,new PerspectiveCamera())
  const first = flightPrizes(track)[0]
  Object.assign(race.player,{distance:first.distance-10.25,lateral:first.lateral,speed:60})
  const motion = new Motion(race)
  for (let i=0;i<21;i++) {
    motion.beforeTick()
    race.player.distance += .5
  }
  assert.equal(art.update(motion.view(.25),false),0)
  assert.equal(art.update(motion.view(.75),false),1)
  assert.equal(art.update(motion.view(.75),false),0)
  motion.beforeTick()
  assert.equal(art.update(motion.view(0),false),0)
  assert.equal(art.chain.count,1)
})

test('interpolate the lip between frames and sweep all crossed badges exactly once per lap',()=>{
  const track = racingTracks.find(t=>t.id==='saebol')!
  const chain = new FlightChain(track), prizes = flightPrizes(track)
  for (let lap=0;lap<track.laps;lap++) {
    const base = lap*track.length, lip = base+takeoff(track)
    chain.step(lip-1,3,96)
    assert.equal(chain.mask,0)
    chain.step(lip+3,1,96) // 2.5 m right at takeoff
    const first = base+prizes[0].distance
    chain.step(first-1,0,96)
    assert.equal(chain.step(base+prizes[1].distance,0,96),2)
    for (let i=2;i<5;i++) {
      const d = base+prizes[i].distance
      assert.equal(chain.step(d,0,96),1)
      assert.equal(chain.step(d-.2,0,96),0)
      assert.equal(chain.step(d,0,96),0)
    }
    assert.equal(chain.count,5)
    assert.equal(chain.mask,31)
    for (let d=base+prizes[4].distance;d<base+track.length;d+=5) {
      assert.equal(chain.step(d,0,60),0)
      assert.equal(chain.mask,31)
    }
    assert.equal(chain.step(base+track.length,0,60),0)
    assert.equal(chain.count,0)
  }
})

test('no free badges from spawning midair, backing up, seeking or carrying a previous launch into retry',()=>{
  const track = racingTracks[0], lip = takeoff(track)
  const [first,,middle,,last] = flightPrizes(track)
  const lane = first.lateral, chain = new FlightChain(track)
  function roll(start:number,end:number,speed=50) {
    let total = 0
    for (let d=start;d<=end;d++) total += chain.step(d,lane,speed)
    return total
  }
  assert.equal(roll(lip+1,last.distance+1),0)
  assert.equal(roll(lip-1,last.distance+1),0)
  chain.reset()
  assert.equal(roll(lip-1,last.distance+1,-12),0)
  chain.reset()
  assert.equal(roll(lip-1,first.distance+1),1)
  assert.equal(roll(middle.distance,last.distance+1),0)
  assert.equal(chain.pending,0)
  assert.equal(chain.mask,0)
  chain.reset()
  assert.equal(roll(lip-1,first.distance+1),1)
  chain.step(NaN,lane,50)
  assert.equal(roll(first.distance,last.distance+1),0)
  chain.reset()
  assert.equal(roll(lip-1,first.distance+1),1)
  chain.reset()
  assert.equal(chain.count,0)
  assert.equal(roll(first.distance,last.distance+1),0)
  chain.reset()
  assert.equal(roll(lip-1,last.distance+1),5)
  assert.equal(roll(lip-1,last.distance+1),0)
})

test('throttle alone with Rookie corner assist collects the inner string on every route',()=>{
  const car = cars[0]
  const drive = {steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false}
  for (const track of racingTracks) {
    const race = new Race(track,car,makeTune(car),false,'rookie',1,true)
    const chain = new FlightChain(race.track)
    const end = flightPrizes(track)[4].distance
    for (let i=0;i<120*120 && race.player.distance<end;i++) {
      race.step(1/120,drive)
      const {distance,lateral,speed} = race.player
      chain.step(distance,lateral,speed)
    }
    assert.equal(chain.mask & 14,14,track.id)
  }
})
