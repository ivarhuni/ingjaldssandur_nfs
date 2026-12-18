import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { fixedStep } from '../src/fixed-clock'
import { RoamDrive } from '../src/roam-drive'
import { road624 } from '../src/road-624'
import { storyBook } from '../src/story-book'
import { StoryChassis } from '../src/story-chassis'
import { storyBody } from '../src/story-profiles'
import type { StoryStep, StoryVehicle } from '../src/story-vehicle'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const land=terrainFor(road624)
const idle:Drive={throttle:0,steer:0,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}
const massey=cars.find(c=>c.id==='massey')!
const snowmobile=storyBook.find(c=>c.id==='snowmobile')!
const bodies:[string,()=>StoryVehicle][]=[
  ['RoamDrive',()=>new RoamDrive(land,massey,makeTune(massey))],
  ['StoryChassis',()=>{
    const run=storyBody(land,snowmobile,cars.find(c=>c.id===snowmobile.car)!,true)
    assert.ok(run instanceof StoryChassis)
    return run
  }],
]
// One input per second, so every display rate samples the same input for
// every simulated step.
const script:Drive[]=[
  {...idle,throttle:1},{...idle,throttle:1,steer:.4},{...idle,throttle:1,steer:-.6,boost:true},
  {...idle,brake:.7},{...idle,throttle:.6,steer:.2},{...idle,throttle:1,handbrake:true},
  {...idle,throttle:1,steer:-1},{...idle},{...idle,throttle:1,boost:true},{...idle,brake:1},
  {...idle,brake:1},{...idle,throttle:1,steer:.8},
]
const steady=(hz:number)=>()=>Array.from({length:hz},()=>1/hz)
// Hitches, dropped frames and odd intervals, a different mix each second,
// all under the field loop's 0.1 s clamp.
const stutter=(second:number)=>{
  const out:number[]=[]
  let left=1
  for(let i=0;left>1e-12;i++) {
    const dt=Math.min(left,[1/144,1/60,.09,1/90,1/30,.004,1/240][(i+second)%7])
    out.push(dt)
    left-=dt
  }
  return out
}
const line=(s:Readonly<StoryStep>)=>[s.tick,s.x,s.z,s.yaw,s.vx,s.vz,s.side,s.airborne].join(' ')

// Drive the script and log every fed step. After each frame the stepped
// pose must be the feed's last step, and the shown pose may lead it by no
// more than one step's travel.
function drive(make:()=>StoryVehicle,frames:(second:number)=>number[]) {
  const run=make()
  const log:string[]=[]
  let record:Readonly<StoryStep>|undefined
  run.onStep=step=>{
    record??=step
    assert.equal(step,record,'the feed hands over one record')
    log.push(line(step))
  }
  let lead=0
  for(const [second,input] of script.entries())for(const dt of frames(second)) {
    run.update(dt,input)
    const s=run.stepped
    if(log.length)assert.equal(line(s),log.at(-1))
    const ahead=Math.hypot(run.x-s.x,run.z-s.z)
    lead=Math.max(lead,ahead)
    assert.ok(ahead<=Math.hypot(s.vx,s.vz)*fixedStep+1e-9,'the shown pose leads by '+ahead+' m')
  }
  assert.equal(run.stepped,record,'stepped is the fed record')
  return {log,lead}
}

for(const [name,make] of bodies) {
  test(name+' feeds one step per fixed tick, the same steps at any display rate or under a stutter',()=>{
    const reference=drive(make,steady(120))
    assert.equal(reference.log.length,12*120)
    reference.log.forEach((entry,i)=>assert.equal(Number(entry.split(' ')[0]),i+1,'tick'))
    assert.equal(reference.lead,0,'at 120 Hz nothing is carried')
    for(const hz of [30,60]) {
      const {log,lead}=drive(make,steady(hz))
      assert.deepEqual(log,reference.log,hz+' Hz')
      assert.equal(lead,0,hz+' Hz carries nothing')
    }
    const fast=drive(make,steady(144))
    assert.deepEqual(fast.log,reference.log,'144 Hz')
    assert.ok(fast.lead>0,'at 144 Hz the shown pose runs ahead of the step')
    assert.deepEqual(drive(make,stutter).log,reference.log,'stutter')
    // The listener only reads: without it the body ends in the same state.
    const quiet=make()
    for(const input of script)for(let i=0;i<60;i++)quiet.update(1/60,input)
    assert.equal(line(quiet.stepped),reference.log.at(-1))
  })

  test(name+' feeds nothing on a reset or a placement, and the stepped pose shows a placement at once',()=>{
    const run=make()
    let fed=0
    run.onStep=()=>{fed++}
    run.update(1/144,{...idle,throttle:1})
    assert.equal(fed,0,'less than a step runs nothing')
    run.update(1/144,{...idle,throttle:1})
    assert.equal(fed,1)
    // A hitch past the clamp runs twelve steps, not more.
    run.update(1,{...idle,throttle:1})
    assert.equal(fed,13)
    assert.equal(run.stepped.tick,13)
    run.update(1/60,{...idle,reset:true})
    assert.equal(fed,13,'a reset runs no step')
    assert.equal(run.stepped.tick,13)
    run.x=40;run.z=-5;run.yaw=.5;run.speed=0
    const s=run.stepped
    assert.deepEqual([s.x,s.z,s.yaw,s.vx,s.vz,s.tick],[40,-5,.5,0,0,13])
    assert.equal(fed,13,'a placement runs no step')
    run.onStep=undefined
    run.update(1/60,{...idle,throttle:1})
    assert.equal(run.stepped.tick,15,'ticks count on without a listener')
  })
}

test('the stepped velocity is the travel of the next step',()=>{
  for(const [name,make] of bodies) {
    const run=make()
    for(let i=0;i<240;i++)run.update(1/120,{...idle,throttle:1,steer:i>120?.5:0})
    const {x,z,vx,vz}=run.stepped
    run.onStep=step=>{
      assert.ok(Math.abs(step.x-(x+vx*fixedStep))<.01,name+' x')
      assert.ok(Math.abs(step.z-(z+vz*fixedStep))<.01,name+' z')
    }
    run.update(1/120,{...idle,throttle:1,steer:.5})
  }
})
