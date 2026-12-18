import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive, roamStep } from '../src/roam-drive'
import { storyBook, type StoryId } from '../src/story-book'
import { StoryChassis } from '../src/story-chassis'
import { StoryPlay } from '../src/story-play'
import { storyBody } from '../src/story-profiles'
import type { StoryVehicle } from '../src/story-vehicle'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const land=terrainFor(road624)
const idle:Drive={throttle:0,steer:0,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}
const car=cars.find(c=>c.id==='massey')!
const body=()=>new RoamDrive(land,car,makeTune(car))
// One input per second, so every display rate samples the same input for
// every simulated step.
const script:Drive[]=[
  {...idle,throttle:1},{...idle,throttle:1,steer:.4},{...idle,throttle:1,steer:-.6,boost:true},
  {...idle,brake:.7},{...idle,throttle:.6,steer:.2},{...idle,throttle:1,handbrake:true},
  {...idle,throttle:1,steer:-1},{...idle},{...idle,throttle:1,boost:true},{...idle,brake:1},
  {...idle,brake:1},{...idle,throttle:1,steer:.8},
]
const hash=(run:RoamDrive)=>JSON.stringify([run.state,run.speed,run.steer,run.nitro,run.braking,run.boosting])

// Frames of each second as display intervals that add up to exactly one second.
function drive(frames:(second:number)=>number[]) {
  const run=body()
  for(const [second,input] of script.entries())for(const dt of frames(second))run.update(dt,input)
  return run
}
const steady=(hz:number)=>()=>Array.from({length:hz},()=>1/hz)
// A stutter: hitches, dropped frames and odd intervals, a different mix each
// second. Hitches stay under the field loop's 0.1 s clamp, where at most
// twelve steps run and the rest of the time is dropped.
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

test('the vehicle reaches the same state after 12 s at any display rate or under a stutter',()=>{
  const reference=hash(drive(steady(120)))
  for(const hz of [30,60,144])assert.equal(hash(drive(steady(hz))),reference,hz+' Hz')
  assert.equal(hash(drive(stutter)),reference,'stutter')
  assert.notEqual(reference,hash(body()))
})

test('a long frame runs at most twelve steps, and the pose moves on every frame at 144 Hz',()=>{
  const long=body(),short=body()
  for(const run of [long,short])run.update(.5,{...idle,throttle:1})
  long.update(1,{...idle,throttle:1})
  short.update(12*roamStep,{...idle,throttle:1})
  assert.equal(hash(long),hash(short))
  // Cruising in a straight line, each 144 Hz frame moves the shown pose by
  // the same distance although only five of six frames run a step.
  const run=body()
  for(let i=0;i<144*3;i++)run.update(1/144,{...idle,throttle:.5})
  const moves:number[]=[]
  for(let i=0,x=run.x,z=run.z;i<144;i++) {
    run.update(1/144,{...idle,throttle:.5})
    moves.push(Math.hypot(run.x-x,run.z-z))
    x=run.x;z=run.z
  }
  const mean=moves.reduce((a,b)=>a+b)/moves.length
  assert.ok(mean>.01)
  for(const move of moves)assert.ok(Math.abs(move-mean)<mean*.02,move+' against '+mean)
  // Placing the vehicle puts it exactly there, whatever time is carried.
  run.x=1;run.z=2;run.yaw=.3
  assert.deepEqual([run.x,run.z,run.yaw],[1,2,.3])
})

test('every chapter takes within half a second of its time before the fixed clock',async ()=>{
  const { default:before }=await import('./story-clock-times.json',{with:{type:'json'}})
  const pedal={...idle,throttle:1}
  for(const hz of [30,60,120,144])for(const chapter of storyBook) {
    const car=cars.find(c=>c.id===chapter.car)!
    const run=new RoamDrive(land,car,makeTune(car))
    const story=new StoryPlay(chapter,false,undefined,{getItem:()=>null,setItem(){}})
    story.place(run)
    while(story.phase==='intro')story.advance()
    let i=0
    for(;story.phase==='drive' && i<180*hz;i++) {
      run.update(1/hz,story.controls(1/hz,run,pedal))
      story.update(1/hz,run,pedal)
    }
    const was=(before as Record<string,number>)[chapter.id+'@'+hz]
    assert.equal(story.phase,'outro',chapter.id+'@'+hz)
    assert.ok(Math.abs(i/hz-was)<=.5,`${chapter.id}@${hz}: ${i/hz} s against ${was} s`)
  }
})

test('a frame that is not a number, or hitches up to the 0.1 s clamp, lose no time',()=>{
  const run=body()
  run.update(Number.NaN,{...idle,throttle:1})
  for(let i=0;i<60;i++)run.update(1/60,{...idle,throttle:1})
  const steady=body()
  for(let i=0;i<60;i++)steady.update(1/60,{...idle,throttle:1})
  assert.equal(hash(run),hash(steady),'NaN froze the clock')
  // 95 ms frames, beyond eleven steps each: 0.95 s of frames is 114 steps.
  const hitch=body(),smooth=body()
  for(let i=0;i<10;i++)hitch.update(.095,{...idle,throttle:1})
  for(let i=0;i<114;i++)smooth.update(roamStep,{...idle,throttle:1})
  assert.equal(hash(hitch),hash(smooth))
})

// Both total 2.2 s. The short frame's time used to be clipped with the
// hitch at the twelve-step cap, so the car fell behind the story's clock.
test('a short frame and a 99 ms hitch drive as far as two even frames, on the roam drive and the chassis',()=>{
  const cx30=cars.find(c=>c.id==='cx30')!
  const chapterOf=(id:StoryId)=>storyBook.find(c=>c.id===id)!
  const bodies:Record<string,()=>StoryVehicle>={
    'CX-30 roam drive':()=>new RoamDrive(land,cx30,makeTune(cx30)),
    'snowmobile chassis':()=>storyBody(land,chapterOf('snowmobile'),cars.find(c=>c.id===chapterOf('snowmobile').car)!),
    'rubbish chassis':()=>storyBody(land,chapterOf('rubbish'),cars.find(c=>c.id===chapterOf('rubbish').car)!),
  }
  const pedal={...idle,throttle:1}
  for(const [name,make] of Object.entries(bodies)) {
    const run=(frames:number[])=>{
      const body=make()
      for(let i=0;i<20;i++)for(const ms of frames)body.update(ms/1000,pedal)
      return body
    }
    const hitch=run([7,99,4]),even=run([55,55])
    if(name!=='CX-30 roam drive')assert.ok(hitch instanceof StoryChassis,name)
    assert.ok(Math.abs(even.speed)>5,name+' barely moved')
    assert.ok(Math.hypot(hitch.x-even.x,hitch.z-even.z)<.01,`${name}: ${hitch.x},${hitch.z} against ${even.x},${even.z}`)
    assert.ok(Math.abs(hitch.speed-even.speed)<.01,`${name}: ${hitch.speed} against ${even.speed} m/s`)
  }
})

test('a run of 99 ms frames keeps its remainder and matches the same time in fixed steps',()=>{
  // 40 frames of 99 ms are 3.96 s, 475.2 steps: 475 run and 0.2 of one is carried.
  const hitch=body(),smooth=body()
  for(let i=0;i<40;i++)hitch.update(.099,{...idle,throttle:1})
  for(let i=0;i<475;i++)smooth.update(roamStep,{...idle,throttle:1})
  assert.equal(JSON.stringify(hitch.state),JSON.stringify(smooth.state))
  assert.equal(hitch.speed,smooth.speed)
  assert.ok(hitch.x>smooth.x,'the shown pose carries the remaining fifth of a step')
})
