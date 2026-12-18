import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook, type StoryId } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const land=terrainFor(road624)
const pedal:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}
const memory=()=>{
  let value:string|null=null
  return {getItem:()=>value,setItem:(_:string,next:string)=>{value=next}}
}
function start(id:StoryId) {
  const chapter=storyBook.find(c=>c.id===id)!
  const car=cars.find(c=>c.id===chapter.car)!
  const run=new RoamDrive(land,car,makeTune(car))
  let sounds=0
  const story=new StoryPlay(chapter,false,()=>sounds++,memory())
  story.place(run)
  while(story.phase==='intro')story.advance()
  const tick=(input:Drive,dt:number)=>{
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
  }
  return {story,run,tick,sounds:()=>sounds}
}
const angle=(r:number)=>Math.atan2(Math.sin(r),Math.cos(r))
// A grown-up steering by hand: always a clear hand on the stick, aimed at
// the current goal, never a centred stick that would hand back to guidance.
function hand(story:StoryPlay,run:RoamDrive):Drive {
  const error=angle(Math.atan2(story.goal.x-run.x,run.z-story.goal.z)-run.yaw)
  const steer=Math.max(-1,Math.min(1,2.4*error))
  return {...pedal,steer:Math.abs(steer)<.12?Math.sign(error||1)*.12:steer}
}
function peak(id:StoryId,driver:(story:StoryPlay,run:RoamDrive)=>Drive,seconds:number,hz=30) {
  const {story,run,tick}=start(id)
  let top=0
  for(let i=0;i<seconds*hz && story.phase==='drive';i++) {
    tick(driver(story,run),1/hz)
    if(!story.game)top=Math.max(top,run.speed)
  }
  return top
}

test('a hand on the stick lifts the guided speed cap in the hayfield',()=>{
  const guided=peak('mow',()=>pedal,8)
  const steered=peak('mow',hand,8)
  assert.ok(guided>1)
  assert.ok(steered>=guided*1.3,`by hand ${steered} against guided ${guided}`)
})

test('stick noise around the threshold cannot make guidance flicker',()=>{
  let seed=7
  const random=()=>(seed=(seed*16807)%2147483647)/2147483647
  for(const [low,high] of [[-.12,.12],[.061,.099],[-.099,-.061]]) {
    const {story,tick}=start('mow')
    const hz=30
    let was=story.guided,last=-Infinity,flips=0
    for(let i=0;i<30*hz && story.phase==='drive';i++) {
      tick({...pedal,steer:low+(high-low)*random()},1/hz)
      if(story.guided!==was) {
        flips++
        was=story.guided
        if(was) {
          // Guidance returns at most once per 0.18 s.
          assert.ok(i/hz-last>=.18-1e-9,'guidance came back after '+(i/hz-last))
          last=i/hz
        }
      }
    }
    // Inside the dead band neither side takes over.
    if(low>0 || high<0)assert.equal(flips,0)
    else assert.ok(flips>0)
  }
})

test('pickups register when a grown-up drives at the by-hand cap',()=>{
  for(const id of ['sheep','rubbish','feed','bonfire','snowmobile'] as const) {
    const guided=peak(id,()=>pedal,60)
    const {story,run,tick,sounds}=start(id)
    let top=0
    for(let i=0;i<180*30 && story.phase==='drive';i++) {
      tick(hand(story,run),1/30)
      assert.equal(story.guided,false)
      if(!story.game)top=Math.max(top,run.speed)
    }
    assert.equal(story.phase,'outro',id)
    assert.equal(sounds(),story.route.flat().length,id)
    assert.ok(top>guided+.5,`${id}: by hand ${top} against guided ${guided}`)
  }
})

test('letting go hands back to guidance and blends in its steering',()=>{
  const {story,run,tick}=start('sheep')
  for(let i=0;i<60;i++)tick({...pedal,steer:.5},1/60)
  assert.equal(story.guided,false)
  const turn=run.steer
  let i=0
  for(;!story.guided && i<60;i++)tick(pedal,1/60)
  assert.ok(i/60>=.18 && i/60<.25,'handed back after '+i/60)
  // The wheel does not snap to the guided angle on the first guided tick.
  const steer=story.controls(1/60,run,pedal).steer
  assert.ok(Math.abs(steer)<1)
  assert.ok(Math.abs(run.steer-turn)<1.5)
})

const round=(n:number)=>Math.round(n*1e4)/1e4

test('the pedal alone keeps the recorded checkpoint order, arrives gently and loses at most a second',async ()=>{
  // Recorded with the pedal alone before the story learned to arrive.
  const { default:recorded }=await import('./story-pedal-trace.json',{with:{type:'json'}})
  const before=recorded as Record<string,{marks:number[][],end:number[]}>
  for(const hz of [30,60,120])for(const {id} of storyBook) {
    const {story,run,tick}=start(id)
    const marks:number[][]=[]
    let i=0,out=0,stopped:{x:number,z:number}|undefined,rests=0
    for(;!(story.phase!=='drive' && run.speed===0) && i<180*hz;i++) {
      const streak=story.streak,speed=run.speed,page=!!story.game,phase=story.phase
      const rolling=story.rolling
      tick(pedal,1/hz)
      // Never faster than the handbrake, and never a goal while rolling out.
      assert.ok(speed-run.speed<=21/hz+1e-9,`${id}@${hz}: ${speed} to ${run.speed}`)
      if(rolling)assert.equal(story.streak,streak,id+' consumed a goal while rolling out')
      if(story.streak!==streak)marks.push([story.step,story.target])
      if(phase==='drive' && story.phase!=='drive')out=i+1
      if((!page && story.game) || (phase==='drive' && story.phase!=='drive'))stopped={x:run.x,z:run.z}
      if(stopped && run.speed===0) {
        assert.ok(Math.hypot(run.x-stopped.x,run.z-stopped.z)<=1,`${id}@${hz} rolled ${Math.hypot(run.x-stopped.x,run.z-stopped.z)} m`)
        stopped=undefined
        rests++
      }
    }
    const was=before[id+'@'+hz]
    assert.equal(story.phase,'outro')
    assert.equal(run.speed,0)
    assert.ok(rests>=1)
    assert.deepEqual(marks,was.marks.map(m=>m.slice(0,2)),id+'@'+hz)
    // The chapter's time runs to its last goal; the roll-out plays under the ending.
    assert.equal(was.end[0],was.end[0]|0)
    assert.ok((out-was.end[0])/hz<=1,`${id}@${hz} took ${(out-was.end[0])/hz} s longer`)
  }
})
