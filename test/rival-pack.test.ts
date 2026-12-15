import test from 'node:test'
import assert from 'node:assert/strict'
import { RivalPack } from '../src/road-acoustics'
import { cars } from '../src/cars'
import { tracks } from '../src/tracks'
import type { Race } from '../src/race'

test('rivals reuse three voices and switch exhausts only after fading on the audio clock', t => {
  const changes:PeriodicWave[]=[]
  const gains:number[][]=[]
  let started=0, stopped=0
  class AudioStub {
    frequency={setTargetAtTime(){}}
    pan={setTargetAtTime(){}}
    connect(n:AudioStub){return n}
    setPeriodicWave(wave:PeriodicWave){changes.push(wave)}
    start(){started++}
    stop(){stopped++}
  }
  for (const name of ['OscillatorNode','BiquadFilterNode','StereoPannerNode']) {
    const saved=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value:AudioStub,configurable:true})
    t.after(()=>{
      if(saved) Object.defineProperty(globalThis,name,saved)
      else Reflect.deleteProperty(globalThis,name)
    })
  }
  const studio={
    ctx:{} as AudioContext,noise:{} as AudioBuffer,burst(){},
    bus:()=>({gain:{setTargetAtTime(...args:number[]){gains.push(args)}}} as unknown as GainNode),
  }
  const original={} as PeriodicWave, next={} as PeriodicWave
  const pack=new RivalPack(studio,{} as AudioNode,7,car=>({
    wave:car===cars[0]?original:next,idle:950,rate:1,pipe:1,
  }))
  const driver=(distance:number,car=cars[0])=>({car,distance,speed:15,lateral:0}) as Race['racers'][number]
  const player=driver(0)
  const race={track:tracks[0],player,racers:[player,driver(1)]} as Race
  assert.equal(started,3)
  pack.update(race,1)
  assert.equal(changes.length,1)
  assert.equal(changes[0],original)
  race.racers[1]=driver(2)
  pack.update(race,2)
  assert.equal(changes.length,1)
  assert.ok(gains.at(-1)![0]>0)
  race.racers[1]=driver(3,cars[1])
  pack.update(race,3)
  assert.deepEqual(gains.at(-1),[0,3,.003])
  const muted=gains.length
  // Repeated UI ticks with frozen audio time cannot skip the envelope.
  pack.update(race,3)
  pack.update(race,3.023)
  assert.equal(gains.length,muted)
  assert.equal(changes.length,1)
  pack.update(race,3.025)
  assert.equal(changes.length,2)
  assert.equal(changes[1],next)
  assert.ok(gains.at(-1)![0]>0)
  // A driver disappearing mid-fade must not introduce a slower gain ramp.
  race.racers[1]=driver(2)
  pack.update(race,4)
  race.racers[1].distance=90
  pack.update(race,4.01)
  assert.deepEqual(gains.at(-1),[0,4,.003])
  race.racers[1].distance=1
  pack.update(race,4.03)
  assert.equal(changes.length,3)
  assert.equal(changes[2],original)
  pack.stop(5)
  assert.equal(stopped,3)
})
