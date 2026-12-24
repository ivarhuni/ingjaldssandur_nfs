import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { fixedStep } from '../src/fixed-clock'
import { RoamDrive } from '../src/roam-drive'
import { road624 } from '../src/road-624'
import { storyBook, type StoryId } from '../src/story-book'
import { StoryChassis } from '../src/story-chassis'
import { StoryPlay } from '../src/story-play'
import { handlings, storyBody, storyProfiles, storyTop, type Kicker } from '../src/story-profiles'
import { surfaceAt } from '../src/story-surface'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const land=terrainFor(road624)
const idle:Drive={throttle:0,steer:0,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}
const pedal={...idle,throttle:1}
const chapterOf=(id:StoryId)=>storyBook.find(c=>c.id===id)!
const carOf=(id:StoryId)=>cars.find(c=>c.id===chapterOf(id).car)!

test('every chapter finishes on the pedal alone on the chassis, at 30, 60 and 120 Hz',async ()=>{
  const { default:today }=await import('./story-clock-times.json',{with:{type:'json'}})
  for(const chapter of storyBook) {
    const times:number[]=[]
    for(const hz of [30,60,120]) {
      const car=carOf(chapter.id)
      const run=storyBody(land,chapter,car,true)
      assert.ok(run instanceof StoryChassis)
      const story=new StoryPlay(chapter,false,undefined,{getItem:()=>null,setItem(){}})
      story.place(run)
      // Neither a recovery nor a long tight turn may put the vehicle back.
      let places=0
      const place=story.place.bind(story)
      story.place=body=>{places++;place(body)}
      while(story.phase==='intro')story.advance()
      let i=0,slide=0
      for(;story.phase==='drive' && i<240*hz;i++) {
        run.update(1/hz,story.controls(1/hz,run,pedal))
        assert.equal(run.impact,0,chapter.id+'@'+hz)
        assert.equal(run.recovered,false,chapter.id+'@'+hz)
        assert.equal(run.airborne,false,chapter.id+'@'+hz+' left the ground without a kicker')
        if(Math.abs(run.side)>.6)slide+=1/hz
        story.update(1/hz,run,pedal)
        if(chapter.id==='rally' && story.step===0)
          assert.ok(land.nearbyRoad(run.x,run.z)<3.5,'drifted off 624')
      }
      assert.equal(story.phase,'outro',chapter.id+'@'+hz)
      assert.equal(places,0,chapter.id+'@'+hz+' was put back')
      const seconds=i/hz,was=(today as Record<string,number>)[chapter.id+'@'+hz]
      assert.ok(seconds<=was*1.35,`${chapter.id}@${hz}: ${seconds} s against ${was} s`)
      // With the pedal held the sled carves its bends clean.
      if(chapter.id==='snowmobile')assert.ok(slide<=.2,'the snowmobile slid '+slide+' s')
      times.push(seconds)
      // It rolls to rest within a metre and then stays exactly there.
      const arrived=[run.x,run.z]
      for(let j=0;(run.speed || run.side) && j<hz;j++) {
        run.update(1/hz,story.controls(1/hz,run,pedal))
        story.update(1/hz,run,pedal)
      }
      assert.equal(run.speed,0,chapter.id)
      assert.equal(run.side,0,chapter.id)
      assert.ok(Math.hypot(run.x-arrived[0],run.z-arrived[1])<=1,chapter.id+' rolled out too far')
      const rest=[run.x,run.z]
      for(let j=0;j<hz;j++) {
        run.update(1/hz,story.controls(1/hz,run,pedal))
        story.update(1/hz,run,pedal)
      }
      assert.deepEqual([run.x,run.z],rest,chapter.id+' crept while parked')
    }
    assert.ok(Math.max(...times)-Math.min(...times)<=.5,chapter.id+' frame-rate spread '+times.join(', '))
  }
})

test('the snowmobile and the rubbish run drive the chassis; every other chapter keeps RoamDrive',()=>{
  for(const chapter of storyBook) {
    const car=carOf(chapter.id)
    const body=storyBody(land,chapter,car)
    const on=chapter.id==='snowmobile' || chapter.id==='rubbish'
    assert.equal(storyProfiles[chapter.id].chassis,on,chapter.id)
    assert.ok(on?body instanceof StoryChassis:body instanceof RoamDrive,chapter.id)
  }
})

// One input per second, so every display rate samples the same input for
// every simulated step.
const script:Drive[]=[
  {...idle,throttle:1},{...idle,throttle:1,steer:.4},{...idle,throttle:1,steer:-.6,boost:true},
  {...idle,brake:.7},{...idle,throttle:.6,steer:.2},{...idle,throttle:1,handbrake:true,steer:1},
  {...idle,throttle:1,steer:-1},{...idle},{...idle,throttle:1,boost:true},{...idle,brake:1},
  {...idle,brake:1},{...idle,throttle:1,steer:.8},
]
function snowmobile() {
  const run=storyBody(land,chapterOf('snowmobile'),carOf('snowmobile')) as StoryChassis
  run.x=64;run.z=712;run.yaw=0
  return run
}
const hash=(run:StoryChassis)=>JSON.stringify([run.state,run.speed,run.side,run.steer,run.nitro,run.braking,run.boosting,run.surface])
function drive(frames:(second:number)=>number[],run=snowmobile()) {
  for(const [second,input] of script.entries())for(const dt of frames(second))run.update(dt,input)
  return run
}
const steady=(hz:number)=>()=>Array.from({length:hz},()=>1/hz)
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

test('the chassis reaches the same state after 12 s at any display rate or under a stutter',()=>{
  const reference=hash(drive(steady(120)))
  for(const hz of [30,60,144])assert.equal(hash(drive(steady(hz))),reference,hz+' Hz')
  assert.equal(hash(drive(stutter)),reference,'stutter')
  assert.notEqual(reference,hash(snowmobile()))
})

// A flat test yard: a ramp that ends in a drop, and a wall along z = 20.
function yard(slope=0) {
  return {
    height:(x:number,_z:number)=>slope*x+(x>40 && x<60?Math.min(x-40,60-x)*.4:0),
    wet:()=>false,
    inYard:(_x:number,z:number)=>z>20,
    roadEdge:()=>Infinity,
    sand:()=>0,
  }
}
function body(ground:ReturnType<typeof yard>,kickers:readonly Kicker[]=[]) {
  const car=carOf('rubbish')
  const run=new StoryChassis(ground,car,handlings.rover,false,kickers)
  run.x=0;run.z=0;run.yaw=Math.PI/2
  return run
}

test('a wall turns the vehicle along it instead of stopping it dead',()=>{
  const run=body(yard())
  run.yaw=Math.PI*3/4
  run.speed=12
  let hit=0,slowest=Infinity
  for(let i=0;i<240;i++) {
    run.update(1/60,{...pedal,throttle:.5})
    hit=Math.max(hit,run.impact)
    if(hit)slowest=Math.min(slowest,Math.hypot(run.speed,run.side))
  }
  assert.ok(hit>0,'never reached the wall')
  assert.ok(slowest>2,'stopped dead at '+slowest)
  assert.ok(run.state.z<=20 && run.state.x>40,'kept going along the wall')
  assert.ok(Math.abs(run.yaw-Math.PI/2)<1e-9,'the nose follows the wall')
  assert.equal(run.recovered,false)
  // Driven square into it, the vehicle stops and is put back on the road.
  const square=body(yard())
  square.yaw=Math.PI
  square.speed=10
  let recovered=false,stopped=false
  for(let i=0;i<120 && !recovered;i++) {
    square.update(1/60,pedal)
    stopped ||= square.impact>0 && Math.hypot(square.speed,square.side)<1
    recovered=square.recovered
  }
  assert.ok(stopped && recovered)
})

test('over a crest the chassis hugs the ground; it flies only over a kicker',()=>{
  const flights=(kickers:readonly Kicker[])=>{
    const run=body(yard(),kickers)
    run.speed=16
    let air=0,eased=false
    for(let i=0;i<360;i++) {
      const before=run.speed
      run.update(1/120,pedal)
      if(run.airborne)air++
      if(run.state.x>50 && run.state.x<56 && run.speed<before)eased=true
    }
    return {air,eased}
  }
  const hug=flights([])
  assert.equal(hug.air,0)
  assert.ok(hug.eased,'did not ease off over the crest')
  assert.ok(flights([{x:50,z:0,r:6}]).air>0,'no air over the kicker')
})

test('braked to a stop on a slope, the chassis stays exactly where it is',()=>{
  const run=body(yard(.6))
  const parked={...idle,handbrake:true}
  run.update(1/60,parked)
  const at=[run.x,run.z,run.yaw]
  for(let i=0;i<300;i++)run.update(1/60,parked)
  assert.deepEqual([run.x,run.z,run.yaw],at)
  assert.equal(run.speed,0)
  // Off the brake it rolls back down.
  for(let i=0;i<60;i++)run.update(1/60,idle)
  assert.ok(run.speed<0 && run.x<at[0])
})

test('a placement settles the chassis and drops the time not yet simulated',()=>{
  const run=body(yard())
  for(let i=0;i<90;i++)run.update(1/144,pedal)
  run.x=5;run.z=6;run.yaw=.3;run.speed=0
  assert.deepEqual([run.x,run.z,run.yaw,run.speed,run.side],[5,6,.3,0,0])
  run.update(fixedStep/2,pedal)
  assert.deepEqual([run.x,run.z],[5,6])
})

test('surfaces come from the road, water, the season and the strand',()=>{
  const at=(road:boolean,wet:boolean,sand:number)=>({roadEdge:()=>road?-1:1,wet:()=>wet,sand:()=>sand})
  assert.equal(surfaceAt(at(true,true,0),0,0,false),'gravel','the bridge deck is road')
  assert.equal(surfaceAt(at(true,false,0),0,0,true),'packed')
  assert.equal(surfaceAt(at(false,true,1),0,0,false),'water')
  assert.equal(surfaceAt(at(false,false,0),0,0,true),'snow')
  assert.equal(surfaceAt(at(false,false,.9),0,0,false),'sand')
  assert.equal(surfaceAt(at(false,false,.1),0,0,false),'grass')
  // The rubbish run reaches the real strand at Sæból.
  const rubbish=storyBody(land,chapterOf('rubbish'),carOf('rubbish')) as StoryChassis
  const story=new StoryPlay(chapterOf('rubbish'),false,undefined,{getItem:()=>null,setItem(){}})
  story.place(rubbish)
  while(story.phase==='intro')story.advance()
  const seen=new Set<string>()
  for(let i=0;story.phase==='drive' && i<60*240;i++) {
    rubbish.update(1/60,story.controls(1/60,rubbish,pedal))
    story.update(1/60,rubbish,pedal)
    seen.add(rubbish.surface)
  }
  assert.ok(seen.has('sand') && seen.has('grass'),[...seen].join())
})

test('the sled keeps a steady pace between its flags, never past 55 km/h and never on nitro',()=>{
  const chapter=chapterOf('snowmobile')
  for(const hz of [30,60,120]) {
    const run=storyBody(land,chapter,carOf('snowmobile'))
    const story=new StoryPlay(chapter,false,undefined,{getItem:()=>null,setItem(){}})
    story.place(run)
    while(story.phase==='intro')story.advance()
    let seconds=0,top=0,slow=99
    for(;story.phase==='drive' && !story.game && seconds<120;seconds+=1/hz) {
      // Once it is up to speed it stays there, through the bends too, until it slows for the last gate.
      if(seconds>6 && !(story.arriving && story.distance<45))slow=Math.min(slow,run.speed)
      run.update(1/hz,story.controls(1/hz,run,pedal))
      assert.equal(run.boosting,false)
      top=Math.max(top,run.speed)
      story.update(1/hz,run,pedal)
    }
    assert.ok(story.game,'the drawn page opens')
    assert.ok(top*3.6>=44 && top*3.6<=55,hz+' Hz tops out at '+top*3.6+' km/h')
    assert.ok(slow*3.6>=42,hz+' Hz slows down to '+slow*3.6+' km/h between two gates')
    assert.ok(seconds>=32,hz+' Hz opens the page after '+seconds+' s')
  }
})

// Open snow with nothing to hit.
const snowfield={height:()=>0,wet:()=>false,inYard:()=>false,roadEdge:()=>Infinity,sand:()=>0}
function sled() {
  const run=new StoryChassis(snowfield,carOf('snowmobile'),handlings.sled,true)
  run.x=0;run.z=0;run.yaw=Math.PI/2
  return run
}
const cruise=storyProfiles.snowmobile.caps.guided

test('on snow the sled takes 2.5 to 5 s to reach cruise: its drive is limited by grip',()=>{
  const run=sled()
  const throttle=cruise/storyTop(carOf('snowmobile'))
  let t=0
  for(;run.speed<cruise-.1 && t<10;t+=1/120)run.update(1/120,{...idle,throttle})
  assert.equal(run.surface,'snow')
  assert.ok(t>=2.5 && t<=5,'reached cruise in '+t+' s')
})

test('nitro pushes the sled past what its grip alone can do',()=>{
  const gain=(boost:boolean)=>{
    const run=sled()
    run.speed=10
    const throttle=cruise/storyTop(carOf('snowmobile'))
    for(let i=0;i<60;i++)run.update(1/120,{...idle,throttle,boost})
    return run.speed-10
  }
  const grip=gain(false)
  assert.ok(grip<.5*handlings.sled.mu.snow*9.81,'grip alone gained '+grip)
  assert.ok(gain(true)>grip*2,'nitro gained '+gain(true)+' against '+grip)
})

test('the governor holds every turn: full stick at cruise on snow settles between 4 and 5 m/s',()=>{
  const run=sled()
  run.speed=cruise
  const throttle=storyProfiles.snowmobile.caps.hand/storyTop(carOf('snowmobile'))
  for(let i=0;i<6*120;i++) {
    run.update(1/120,{...idle,throttle,steer:1})
    assert.equal(run.impact,0)
  }
  assert.ok(run.speed>=4 && run.speed<=5,'settled at '+run.speed)
})

test('at 144 Hz every frame moves the shown chassis by an even step, cruising and sliding',()=>{
  const evenly=(moves:number[],what:string)=>{
    for(let i=1;i<moves.length-1;i++) {
      const between=(moves[i-1]+moves[i+1])/2
      assert.ok(between>.01,what)
      assert.ok(Math.abs(moves[i]-between)<between*.02,`${what}: frame ${i} moved ${moves[i]} between ${moves[i-1]} and ${moves[i+1]}`)
    }
  }
  const frames=(run:StoryChassis,input:Drive,count:number,keep:()=>boolean=()=>true)=>{
    const moves:number[]=[]
    for(let i=0,x=run.x,z=run.z;i<count;i++) {
      run.update(1/144,input)
      if(!keep())break
      moves.push(Math.hypot(run.x-x,run.z-z))
      x=run.x;z=run.z
    }
    return moves
  }
  const throttle=cruise/storyTop(carOf('snowmobile'))
  const run=sled()
  run.speed=cruise
  frames(run,{...idle,throttle},144)
  evenly(frames(run,{...idle,throttle},144),'cruising')
  // The carried pose follows the velocity, which points away from the nose
  // in a slide. A hand on the stick at speed can still throw it into one.
  const hand=storyProfiles.snowmobile.caps.hand,push={...idle,throttle:hand/storyTop(carOf('snowmobile')),steer:1}
  run.speed=hand+7
  frames(run,push,36)
  const sliding=frames(run,push,144,()=>Math.abs(run.side)>2)
  assert.ok(sliding.length>=24,'slid for '+sliding.length+' frames')
  evenly(sliding,'sliding')
})

test('a tapped pedal still brings the snowmobile and the rubbish run home',()=>{
  // A small child presses and lets go. Off the pedal the chassis coasts
  // gently, so taps add up instead of stalling the sled.
  const run=(id:StoryId,on:number)=>{
    const chapter=chapterOf(id)
    const body=storyBody(land,chapter,carOf(id),true)
    const story=new StoryPlay(chapter,false,undefined,{getItem:()=>null,setItem(){}})
    story.place(body)
    while(story.phase==='intro')story.advance()
    const hz=60
    let i=0
    for(;story.phase==='drive' && i<300*hz;i++) {
      const drive=!on || (i/hz)%(2*on)<on ? pedal : idle
      body.update(1/hz,story.controls(1/hz,body,drive))
      story.update(1/hz,body,drive)
    }
    assert.equal(story.phase,'outro',id+' tapped every '+on+' s')
    return i/hz
  }
  for(const id of ['snowmobile','rubbish'] as StoryId[]) {
    const held=run(id,0)
    for(const on of [.25,1]) {
      const seconds=run(id,on)
      assert.ok(seconds<=held*1.5,`${id} tapped ${on}/${on}: ${seconds} s against ${held} s held`)
    }
  }
})
