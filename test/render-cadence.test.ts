import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { Race } from '../src/race'
import { FinishReplay, Motion } from '../src/replay'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'

const brekka = racingTracks.find(t => t.id === 'brekka')!
const car = cars[0], tune = makeTune(car)
const dt = 1/120
const gas = { throttle:1, steer:0, brake:0, handbrake:false, boost:false, clutch:0, shiftUp:false, shiftDown:false, reset:false }
const spin = { kind:'spin', pose:'spin', soft:false } as const
const near = (a:number,b:number) => assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)

for (const hz of [60,120,144,165]) {
  test('both seats see the grid sweep and the same rolling reaction between ticks at '+hz+' Hz', () => {
    const first = new Race(brekka,car,tune,false,'club')
    const grid = new SplitRace(first,makeTune(first.racers[1].car))
    const top = new Motion(first,true), bottom = new Motion(grid.second,true)
    let t=0, carry=0
    // The green light and the input edges belong to the tick. Only the
    // camera sweep and the pose of a car already in a spin lag by a tick.
    for (let i=0;i<3.7*hz;i++) {
      const interval=1/hz+Math.sin(i*1.36)*.001
      t+=interval
      carry+=interval
      while (carry>=dt) {
        top.beforeTick()
        bottom.beforeTick()
        grid.step(dt,gas,gas)
        if (!first.countdown && !first.time) {
          const seat=first.items.states[1]
          seat.reaction=grid.second.player.reaction=spin
          seat.react=grid.second.player.react=0
        }
        carry-=dt
      }
      const a=top.view(carry/dt), b=bottom.view(carry/dt)
      assert.equal(a.countdown,first.countdown)
      assert.equal(b.countdown,grid.second.countdown)
      if (first.countdown>0) {
        near(a.introCountdown!,Math.min(3,3-t+dt))
        near(b.introCountdown!,a.introCountdown!)
      } else {
        assert.equal(a.racers[1].reaction,spin)
        near(a.racers[1].react,Math.max(0,t-3-dt))
        assert.equal(a.racers[1].react,b.player.react)
        assert.equal(grid.second.player.react,first.items.states[1].react)
      }
    }
  })

  test('slalom camera crosses centre without a vertical kick and absorbs a speed cut at '+hz+' Hz', () => {
    const race=new Race(brekka,car,tune,false,'club',1)
    const p=race.player, chase=new Chase(), straight=brekka.at(0)
    race.countdown=0
    const tick=()=>chase.update(race,straight,straight,1/hz,true,false,false,false)
    p.speed=50
    let velocity=0, peak=0, lateral=0
    for (let i=0;i<3*hz;i++) {
      p.steer=Math.sin(2*Math.PI*i/hz)
      p.yaw=.4*p.steer
      p.sideSpeed=5*p.steer
      const last=chase.height
      tick()
      const next=(chase.height-last)*hz
      if (i>hz) {
        peak=Math.max(peak,Math.abs(next-velocity)*hz)
        lateral=Math.max(lateral,Math.abs(chase.side))
      }
      velocity=next
    }
    assert.ok(peak<30,'peak acceleration '+peak+' m/s²')
    assert.ok(lateral>.36,'the lens still leans out of the turn')
    p.speed=60
    p.yaw=p.sideSpeed=p.steer=0
    for (let i=0;i<hz;i++) tick()
    p.speed=20
    for (let i=0;i<hz/4;i++) {
      const prior=chase.zoom
      tick()
      assert.ok(chase.zoom<prior && (prior-chase.zoom)*hz<55)
    }
    assert.ok(Math.abs(chase.zoom-20/65*4.3)<.05)
  })
}

test('live reaction interpolation preserves new hits, recovery, release and the exact finish', () => {
  const race=new Race(brekka,car,tune,false,'club')
  const motion=new Motion(race), p=race.player
  p.reaction=spin
  p.react=.32
  motion.beforeTick()
  p.react+=dt
  p.brake=p.boost=true
  const pose=motion.view(.4).player
  near(pose.react,.32+.4*dt)
  assert.ok(pose.brake && pose.boost)
  motion.beforeTick()
  p.reaction={...spin}
  p.react=0
  assert.equal(motion.view(.2).player.react,0)
  motion.beforeTick()
  p.react+=dt
  p.distance+=20
  assert.equal(motion.view(.2).player.react,p.react)
  motion.beforeTick()
  p.reaction=null
  p.react=0
  assert.equal(motion.view(.4).player.reaction,null)
  p.finished=1
  assert.equal(motion.view(.4),race)
})

test('finish camera samples a continuous spin and lateral velocity between the saved frames', () => {
  const race=new Race(brekka,car,tune,false,'club',1)
  const clip=new FinishReplay(), p=race.player
  race.countdown=0
  p.distance=brekka.length*brekka.laps-100
  for (let tick=1;tick<=100;tick++) {
    race.time=tick*dt
    p.distance+=30*dt
    p.sideSpeed=5*race.time
    p.reaction=tick<6 ? null : spin
    p.react=Math.max(0,(tick-6)*dt)
    clip.record(race)
  }
  for (let i=0;i<240;i++) {
    const sample=clip.sample(i*.47/165)!
    near(sample.player.sideSpeed,5*sample.time)
    assert.equal(sample.player.reaction,sample.time<6*dt ? null : spin)
    near(sample.player.react,Math.max(0,sample.time-6*dt))
  }
  assert.equal(p.react,94*dt)
})
