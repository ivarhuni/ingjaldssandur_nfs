import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { FlightChain, flightPrizes, silkJump } from '../src/flight-prizes'
import { Race } from '../src/race'
import { jumpLip } from '../src/race-jumps'
import { raceStunts } from '../src/race-stunts'
import { Motion } from '../src/replay'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'

const gas = {steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,
  shiftUp:false,shiftDown:false,reset:false}

test('only three-lap family circuits use the ramp without pins for silk',()=>{
  for (const track of [...tracks,road624]) assert.equal(silkJump(track),undefined)
  for (const track of racingTracks) {
    const timed = {...track,laps:1}
    flightPrizes(timed) // Populate the shared layout with a one-lap race first.
    const silk = silkJump(track)!
    const {start,end,lip,split} = silk
    assert.ok(raceStunts(track).jumps.some(j=>j.start===start && j.end===end))
    assert.equal(lip,start+jumpLip*(end-start))
    assert.ok(split>0 && split<track.width/2)
    assert.ok(flightPrizes(track).every(p=>p.distance<start || p.distance>end))
    for (const laps of [1,2,4]) {
      const other = {...track,laps}
      assert.equal(silkJump(other),undefined)
      const chain = new FlightChain(other)
      chain.step(lip-1,0,50)
      chain.step(lip+1,0,50)
      assert.equal(chain.silkMask,0)
      assert.equal(chain.silkLane,undefined)
    }
    assert.equal(silkJump(track),silk)
  }
})

test('choose the interpolated lane strictly after takeoff and leave the pin chimes alone',()=>{
  for (const track of racingTracks) {
    const {lip,split} = silkJump(track)!
    for (const side of [-1,1]) {
      const chain = new FlightChain(track)
      chain.step(lip-1,side*(split+1),60)
      // The displayed car is in the middle, but still on the outer band at the lip.
      assert.equal(chain.step(lip+3,0,60),0)
      assert.equal(chain.silkLane,side)
      assert.equal(chain.silkMask,side===-1 ? 1 : 4)
      assert.deepEqual([chain.count,chain.pending,chain.mask],[0,0,0])
      for (const offset of [split-.001,split,track.width/2]) {
        chain.reset()
        chain.step(lip,side*offset,40)
        assert.equal(chain.silkLane,undefined)
        assert.equal(chain.silkMask,0)
        chain.step(lip+.5,0,40)
        assert.equal(chain.silkLane,offset<split ? 0 : side)
      }
    }
  }
})

test('one colour per lap survives recovery, a repeated lane, and the lap seam until retry',()=>{
  const track = racingTracks[0], chain = new FlightChain(track)
  const {lip} = silkJump(track)!
  for (const [lap,lane] of [0,0,-1].entries()) {
    const station = lap*track.length+lip
    chain.step(station-1,lane*4,50)
    assert.equal(chain.silkLane,undefined)
    chain.step(station+1,lane*4,50)
    for (const offset of [2,1,-1,1,80,-1,1]) {
      chain.step(station+offset,5,50)
      assert.equal(chain.silkLane,lane)
      assert.equal(chain.silkMask,lap===2 ? 3 : 2)
    }
    chain.step((lap+1)*track.length,0,50)
    assert.equal(chain.silkLane,undefined)
    assert.equal(chain.silkMask,lap===2 ? 3 : 2)
  }
  chain.reset()
  assert.equal(chain.silkMask,0)
  assert.equal(chain.silkLane,undefined)
})

test('all three colours accumulate in either ramp order without changing any pin awards',()=>{
  for (const track of racingTracks) {
    const chain = new FlightChain(track)
    const silk = silkJump(track)!, [first] = flightPrizes(track)
    for (const [lap,lane] of [-1,0,1].entries()) {
      const base = lap*track.length
      let count = 0
      for (const {start,end} of raceStunts(track).jumps) {
        const x = start===silk.start ? lane*4 : first.lateral
        for (let d=start;d<end;d+=2) count+=chain.step(base+d,x,50)
      }
      assert.equal(count,5)
      assert.equal(chain.silkMask,[1,3,7][lap])
      assert.equal(chain.silkLane,lane)
    }
  }
})

test('spawning above a ramp, reversing, seeking and leaving the deck never award a colour',()=>{
  const track = racingTracks[0], {lip} = silkJump(track)!
  for (const [start,lane,speed] of [[1,0,60],[-1,0,-4],[-1,0,0],[-45,0,60],[-1,track.width,60]]) {
    const chain = new FlightChain(track)
    chain.step(lip+start,lane,60)
    chain.step(lip+1,lane,speed)
    chain.step(lip-1,4,50)
    chain.step(lip+1,4,50)
    assert.equal(chain.silkMask,0)
    assert.equal(chain.silkLane,undefined)
  }
})

test('rendering a partial tick neither changes history nor anticipates a later crossing',()=>{
  const track = racingTracks[0], {lip} = silkJump(track)!
  const history = new FlightChain(track), display = new FlightChain(track)
  history.step(lip-.2,-4,55)
  history.step(lip+.2,-4,55)
  const next = track.length+lip
  history.step(next-.2,4,55)
  for (const offset of [-.1,0,.1,.1,-.1]) {
    assert.equal(display.present(history,next+offset,4,55),0)
    assert.equal(display.silkMask,offset>0 ? 5 : 1)
    assert.equal(display.silkLane,offset>0 ? 1 : undefined)
    assert.equal(history.silkMask,1)
    assert.equal(history.silkLane,undefined)
  }
  history.reset()
  display.present(history,0,0,0)
  assert.equal(display.silkMask,0)
  assert.equal(display.silkLane,undefined)
})

test('a recovery before or after the lip uses the same lane at 30, 60 and 120 Hz',()=>{
  const track = racingTracks[0], {lip} = silkJump(track)!, car = cars[0]
  for (const reset of [4,5]) {
    const race = new Race(track,car,makeTune(car),false,'club')
    for (const rival of race.racers.slice(1)) rival.finished=0
    race.countdown=0
    race.gear=5
    Object.assign(race.player,{distance:lip-1.5,lateral:-4,speed:50})
    const motion = new Motion(race)
    const displays = [1,2,4].map(interval=>({interval,chain:new FlightChain(track)}))
    for (let tick=1;tick<=32;tick++) {
      if (tick===reset) assert.equal(race.player.distance>lip,reset===5)
      motion.beforeTick()
      race.step(1/120,{...gas,reset:tick===reset})
      if (tick===reset) assert.ok(Math.abs(race.player.lateral)<.01)
      const {flight,player} = motion.view(.5)
      for (const {interval,chain} of displays) {
        if (tick%interval===0) chain.present(flight!,player.distance,player.lateral,player.speed)
      }
    }
    for (const {chain} of displays) assert.equal(chain.silkLane,reset===4 ? 0 : -1)
  }
})

test('a recovery snapping across the lip in one tick keeps earlier colours without adding one',()=>{
  const track = racingTracks[0], {lip} = silkJump(track)!, car = cars[0]
  const race = new Race(track,car,makeTune(car),false,'club')
  for (const rival of race.racers.slice(1)) rival.finished=0
  race.countdown=0
  const motion = new Motion(race), display = new FlightChain(track)
  Object.assign(race.player,{distance:lip-.2,lateral:4,speed:50})
  motion.beforeTick()
  race.player.distance=lip+.2
  motion.beforeTick()
  race.player.distance=track.length+lip-.02
  race.player.lateral=-5
  motion.beforeTick()
  race.step(1/120,{...gas,reset:true})
  assert.ok(race.player.distance>track.length+lip && Math.abs(race.player.lateral)<.01)
  const {flight,player} = motion.view(.5)
  display.present(flight!,player.distance,player.lateral,player.speed)
  motion.beforeTick()
  for (const chain of [flight!,display]) {
    assert.equal(chain.silkMask,4)
    assert.equal(chain.silkLane,undefined)
  }
})

test('Rookie corner assist can reach each colour with steering only on the approach',()=>{
  const car = cars[0]
  for (const track of racingTracks) {
    const {lip} = silkJump(track)!
    for (const lane of [-1,0,1]) {
      const race = new Race(track,car,makeTune(car),false,'rookie',0,true)
      const p = race.player
      race.countdown=0
      race.gear=5
      // Give the driver time to choose the fork before the Flugvöllur ramp.
      Object.assign(p,{distance:lip-240,speed:46,lateral:0})
      const motion = new Motion(race)
      for (let tick=0;tick<1200 && p.distance<lip+2;tick++) {
        const aim = .58*(lane*5-p.lateral)-.23*p.sideSpeed
        const steer = p.distance<lip ? Math.max(-1,Math.min(1,aim)) : 0
        motion.beforeTick()
        race.step(1/120,{...gas,steer})
      }
      const flight = motion.view(.5).flight!
      assert.equal(flight.silkLane,lane,track.id)
      assert.equal(flight.silkMask,1<<(lane+1))
    }
  }
})
