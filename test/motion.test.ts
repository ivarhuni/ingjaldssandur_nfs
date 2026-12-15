import assert from 'node:assert/strict'
import test from 'node:test'
import { Race } from '../src/race'
import { cars, makeTune } from '../src/cars'
import { Motion } from '../src/replay'
import { tracks } from '../src/tracks'

for(const hz of [60,90,120,144,165,240]) {
  test('smooth 120 Hz simulation on a '+hz+' Hz display with uneven frame delivery',()=>{
    const race=new Race(tracks[0],cars[0],makeTune(cars[0]),false,'club')
    const motion=new Motion(race)
    const origin=race.racers.map(d=>d.distance)
    let elapsed=0,carry=0
    for(let i=0;i<10*hz;i++) {
      const delta=1/hz+Math.sin(i*1.36)*.001
      elapsed+=delta
      carry+=delta
      while(carry>=1/120) {
        motion.beforeTick()
        for(const driver of race.racers) driver.distance+=50/120
        carry-=1/120
      }
      const frame=motion.view(carry*120)
      for(const [index,driver] of frame.racers.entries()){
        const expected=origin[index]+50*Math.max(0,elapsed-1/120)
        assert.ok(Math.abs(driver.distance-expected)<.000001)
      }
    }
  })
}
for(const hz of [144,165,240]) {
  test('speed and the race clock change on every '+hz+' Hz render, not only on ticks',()=>{
    const race=new Race(tracks[0],cars[0],makeTune(cars[0]),false,'club')
    const motion=new Motion(race)
    race.countdown=0
    let carry=0,lastSpeed:number|undefined,lastTime:number|undefined
    const speedSteps:number[]=[],timeSteps:number[]=[]
    for(let i=0;i<2*hz;i++) {
      carry+=1/hz
      while(carry>=1/120) {
        motion.beforeTick()
        // Constant 10 m/s² for every car, advanced the way Race.step does.
        for(const driver of race.racers) driver.speed+=10/120
        race.time+=1/120
        carry-=1/120
      }
      const frame=motion.view(carry*120)
      if(lastSpeed!==undefined && i>hz/10) {
        speedSteps.push(frame.player.speed-lastSpeed)
        timeSteps.push(frame.time-lastTime!)
      }
      lastSpeed=frame.player.speed
      lastTime=frame.time
    }
    // Each render should see the same change: no zero then double.
    for(const step of speedSteps) assert.ok(Math.abs(step-10/hz)<1e-6,'speed step '+step)
    for(const step of timeSteps) assert.ok(Math.abs(step-1/hz)<1e-9,'clock step '+step)
    // The live race is untouched by rendering.
    assert.ok(Math.abs(race.time-Math.floor(2*hz*120/hz+1e-6)/120)<1/120+1e-9)
  })
}
test('the interpolated clock holds during the countdown and after a recovery jump',()=>{
  const race=new Race(tracks[0],cars[0],makeTune(cars[0]),false,'club')
  const motion=new Motion(race)
  motion.beforeTick()
  race.countdown-=1/120
  assert.equal(motion.view(.5).time,race.time)
  motion.beforeTick()
  race.time+=1
  assert.equal(motion.view(.5).time,race.time)
})
test('rendering preserves the real race and jumps instantly on recovery',()=>{
  const race=new Race(tracks[0],cars[0],makeTune(cars[0]),false,'club')
  const motion=new Motion(race)
  motion.beforeTick()
  race.player.lateral=-4
  race.player.brake=true
  const shown=motion.view(.35)
  assert.equal(shown.player.lateral,-4)
  assert.equal(shown.player.brake,true)
  shown.player.distance=1000
  assert.equal(race.player.distance,-17)
})
