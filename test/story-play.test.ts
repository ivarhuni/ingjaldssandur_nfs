import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook, type StoryId } from '../src/story-book'
import { readStory, StoryPlay, storyKey, storyRoute } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'
import type { Drive, Tune } from '../src/types'

const land=terrainFor(road624)
const drive:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}
function memory(value:string|null=null) {
  return {
    getItem(key:string) {assert.equal(key,storyKey);return value},
    setItem(key:string,next:string) {assert.equal(key,storyKey);value=next},
  }
}
function start(id:StoryId,storage=memory(),resume=true,kit:Tune['kit']='street') {
  const chapter=storyBook.find(c=>c.id===id)!
  const car=cars.find(c=>c.id===chapter.car)!
  const run=new RoamDrive(land,car,{...makeTune(car),kit})
  let sounds=0,notes=0
  const story=new StoryPlay(chapter,resume,()=>sounds++,storage,{chime:()=>notes++})
  story.place(run)
  const tick=(input:Drive,dt=1/60)=>{
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
  }
  return {story,run,tick,sounds:()=>sounds,notes:()=>notes}
}
function begin(story:StoryPlay) {
  for(const line of story.chapter.intro) {
    assert.equal(story.line,line)
    story.advance()
  }
  assert.equal(story.phase,'drive')
}

test('every chapter drives on real terrain with the throttle alone or optional helper grabs',()=>{
  const deck=road624.at(bridge).position
  for(const [hz,kit,helper] of [[30,'street',false],[60,'rally',false],[120,'turbo',false],
      [30,'turbo',true]] as const) {
    const store=memory()
    for(const chapter of storyBook) {
      const {story,run,tick,sounds}=start(chapter.id,store,true,kit)
      assert.equal(story.route.length,chapter.steps.length)
      begin(story)
      let crossed=false,assisted=false
      // Drive the actual vehicle, including the unsurveyed links and the sharp
      // turn above the bridge. Never reposition it or skip a missed target.
      for(let i=0;story.phase==='drive' && i<120*hz;i++) {
        const cue=story.game?chapter.steps[story.step-1]?.line??chapter.intro.at(-1):chapter.steps[story.step].line
        assert.equal(story.line,cue)
        const input={...drive,helper,boost:helper,item:helper && story.canHelp}
        const before=story.streak
        const rolling=story.pickup && !story.game
        tick(input,1/hz)
        if(rolling && story.phase==='drive' && !story.game) {
          assert.ok(run.speed>0 && !run.braking,chapter.id+' pickup stopped the vehicle')
        }
        assisted ||= run.boosting
        if(story.streak!==before) {
          assert.equal(story.streak,before+1)
          assert.equal(story.spark,1)
          assert.equal(story.haste,story.phase==='drive' && ['snowmobile','rally'].includes(chapter.id))
        }
        assert.equal(run.impact,0,chapter.id)
        assert.equal(run.recovered,false,chapter.id)
        if(chapter.id==='rally' && story.step===0) {
          crossed ||= Math.hypot(run.x-deck.x,run.z-deck.z)<1
          assert.ok(land.nearbyRoad(run.x,run.z)<3.5,'drifted off 624')
        }
      }
      if(chapter.id==='rally')assert.ok(crossed,'missed the bridge')
      if(helper && chapter.id==='rubbish')assert.ok(assisted,'passenger nitro unavailable')
      assert.equal(story.phase,'outro',chapter.id+' / '+kit)
      assert.equal(story.cargo,0)
      assert.equal(sounds(),story.route.flat().length)
      assert.ok(readStory(store).completed.includes(chapter.id),'save before dismissing the ending')
      assert.equal(readStory(store).active,null)
      const finish=[run.x,run.z]
      const closing=chapter.id==='bonfire'?[chapter.steps[2].line,...chapter.outro]:chapter.outro
      for(const line of closing) {
        tick(drive)
        assert.equal(story.line,line,'held throttle cannot dismiss a line')
        assert.deepEqual([run.x,run.z],finish)
        tick({...drive,item:true})
      }
      assert.equal(story.phase,'done')
    }
    assert.deepEqual(readStory(store).completed,storyBook.map(c=>c.id))
  }
})

test('the first sheep joins at cruising speed, without parking or spending a button',()=>{
  const {story,run,tick}=start('sheep')
  tick(drive)
  assert.equal(run.speed,0)
  begin(story)
  tick({...drive,item:true})
  assert.equal(story.progress,0,'pressing early cannot call across the field')
  for(let i=0;i<600 && !story.target;i++)tick(drive)
  assert.equal(story.target,1)
  assert.ok(run.speed>8 && !run.braking)
  assert.equal(story.helped,false)
  assert.equal(story.cargo,1)
  assert.equal(story.progress,0)
  const manual={...drive,steer:-.7,boost:true}
  const actual=story.controls(1/60,run,manual)
  assert.equal(actual.steer,manual.steer)
  assert.equal(actual.boost,false,'no nitro by sheep')
  assert.equal(manual.boost,true,'the original driver input is unchanged')
})

test('a solo driver can call a sheep early without playing the helper note',()=>{
  const {story,tick,sounds,notes}=start('sheep')
  begin(story)
  for(let i=0;i<600 && !story.canHelp;i++)tick(drive)
  assert.ok(story.canHelp && !story.inRange)
  tick({...drive,item:true})
  assert.ok(story.progress>0 && !story.inRange)
  for(let i=0;i<60 && !story.target;i++)tick(drive)
  assert.equal(story.target,1)
  assert.equal(sounds(),1)
  assert.equal(notes(),0)
})

test('one early co-op tap prepares a bale without changing speed, pickup timing or the following row',()=>{
  for(const hz of [30,60,120]){
    const early=start('bale'), normal=start('bale')
    for(const {story} of [early,normal])begin(story)
    const team={...drive,helper:true}
    let pressed=false, winding=false, prompts=0
    for(let i=0;i<15*hz && early.story.target===0;i++) {
      const now=early.story.distance<=19 && !pressed
      if(early.story.baleCue==='bale')prompts++
      const expected=normal.story.distance<=16
      early.tick({...team,item:now},1/hz)
      // Give the comparison tractor the helper edge on the same tick it
      // crosses 16 m. Both use the real vehicle and normal steering aid.
      normal.tick({...team,item:!winding && (expected || early.story.distance<=16)},1/hz)
      if(now) {
        pressed=true
        assert.equal(early.story.baleCue,'tied')
        assert.equal(early.notes(),1)
        assert.equal(early.story.progress,0)
        assert.equal(early.story.helped,false)
      }
      assert.equal(early.run.speed,normal.run.speed)
      assert.equal(early.story.progress,normal.story.progress)
      if(!winding && early.story.progress>0) {
        winding=true
        assert.ok(early.story.distance<=16 && early.story.distance>9)
        assert.ok(early.story.helped && normal.story.helped)
        assert.equal(early.story.baleReady,false)
      }
    }
    assert.ok(pressed && winding && prompts>0)
    assert.equal(early.story.target,1)
    assert.notEqual(early.story.baleCue,'tied')
    assert.equal(early.notes(),1)
    assert.equal(early.sounds(),1)
    for(let i=0;i<18*hz && early.story.target===1;i++)early.tick(team,1/hz)
    assert.equal(early.story.target,2)
    assert.equal(early.story.helped,false)
    assert.equal(early.notes(),1)
  }
})

test('only a new helper press gets twine, with one note per row and no queued press after recovery',()=>{
  const {story,run,tick,notes}=start('bale')
  begin(story)
  const pull={...drive,item:true,helper:true}
  tick(drive)
  assert.ok(story.distance>23)
  story.update(0,run,pull)
  assert.equal(story.baleReady,false)
  tick({...drive,item:true})
  assert.equal(story.baleReady,false)
  tick(pull)
  assert.equal(story.baleReady,false)
  assert.equal(notes(),0)
  for(let i=0;i<900 && story.distance>22;i++)tick(drive)
  assert.equal(story.baleCue,'bale')
  story.update(0,run,pull)
  assert.equal(story.baleReady,false)
  tick({...drive,item:true})
  assert.equal(story.baleReady,false)
  tick(pull);tick(pull)
  assert.ok(story.baleReady)
  assert.equal(notes(),1)
  story.place(run)
  assert.equal(story.baleReady,false)
  tick(drive)
  assert.notEqual(story.baleCue,'tied')
})

test('clipping the ring starts one pickup even when the tyres cross between frames',()=>{
  const store=memory()
  const {story,run,tick,sounds}=start('rubbish',store)
  begin(story)
  const {x,z,radius}=story.goal
  const skim=(offset:number)=>{
    run.x=x-1
    run.z=z+radius+offset
    run.recovered=false
    story.controls(.1,run,drive)
    run.x=x+1
    story.update(.1,run,drive)
  }
  skim(1.1)
  assert.equal(story.progress,0)
  skim(.98)
  assert.ok(story.progress>0)
  assert.equal(readStory(store).active?.target,0)
  tick({...drive,reset:true})
  assert.equal(story.progress,0)
  assert.equal(sounds(),0)
  skim(.98)
  for(let i=0;i<30;i++)tick(drive)
  assert.equal(sounds(),1)
  assert.equal(story.cargo,1)
  assert.equal(readStory(store).active?.target,1)
})

test('handoffs work alone and one optional tap speeds up unloading',()=>{
  for(const help of [false,true]) {
    const {story,tick,run}=start('wrap',memory(JSON.stringify({active:{id:'wrap',step:1,target:0}})))
    for(let i=0;i<1200 && !story.progress;i++)tick(drive)
    assert.equal(story.goal.action,'stack')
    assert.ok(story.canHelp)
    tick({...drive,item:help})
    for(let i=0;i<30;i++)tick(drive)
    assert.equal(run.speed,0)
    assert.equal(story.phase,help?'outro':'drive')
    if(!help)for(let i=0;i<30;i++)tick(drive)
    assert.equal(story.phase,'outro')
  }
})

test('changing chapters, resetting and replaying preserve completed jobs and partial loads',()=>{
  const store=memory()
  const feed=start('feed',store)
  begin(feed.story)
  // Include the feeding page between loading at the barn and the first rack.
  for(let i=0;i<25*60 && feed.story.target<1;i++)
    feed.tick(drive)
  const saved={id:'feed',step:1,target:1}
  assert.deepEqual(readStory(store).active,saved)
  assert.equal(feed.story.cargo,2)
  const previous=feed.story.goals[0]
  feed.tick({...drive,reset:true})
  assert.deepEqual([feed.run.x,feed.run.z,feed.run.speed],[previous.x,previous.z,0])
  assert.equal(feed.story.cargo,2)
  for(let replay=0;replay<2;replay++) {
    const {story,tick}=start('snowmobile',store,false)
    begin(story)
    for(let i=0;i<60*60 && story.phase==='drive';i++)tick(drive)
    assert.deepEqual(readStory(store),{active:saved,completed:['snowmobile']})
  }
  const restored=start('feed',store)
  assert.equal(restored.story.phase,'drive')
  assert.equal(restored.story.goal,feed.story.goal)
  assert.equal(restored.story.cargo,2)
  assert.equal(restored.run.x,previous.x)
  // Let go of the wheel after steering sharply off a strip. The assist
  // must be able to find that strip again even inside the turning circle.
  for(const id of ['mow','rake'] as const) {
    const next=start(id)
    begin(next.story)
    const at=id==='mow'?6:20
    for(let i=0;i<90*30 && next.story.phase==='drive';i++)
      next.tick(i>=30*at && i<30*(at+1)?{...drive,steer:-1}:drive,1/30)
    assert.equal(next.story.phase,'outro')
  }
  const retry=start('feed',store,false)
  begin(retry.story)
  assert.equal(retry.story.cargo,0)
  assert.deepEqual(readStory(store),{completed:['snowmobile'],active:{id:'feed',step:0,target:0}})
})

test('the clean wood and the rubbish never share a destination or a fire control',()=>{
  assert.deepEqual(storyRoute('rubbish').flat().map(g=>g.action),['collect','collect','collect','sort'])
  const {story,tick,run}=start('bonfire')
  begin(story)
  const cargo:number[]=[]
  for(let i=0;i<60*60 && story.phase==='drive';i++) {
    if(cargo.at(-1)!==story.cargo)cargo.push(story.cargo)
    if(story.goal.action==='watch')assert.equal(story.interact,false)
    tick(drive)
  }
  assert.deepEqual(cargo,[0,1,2,0])
  assert.equal(story.goal.action,'watch')
  assert.equal(story.phase,'outro')
  assert.equal(run.speed,0)
})

test('the thanks wait for delivery and the cocoa waits for the lookout, even on replay',()=>{
  const store=memory()
  const {story,tick}=start('bonfire',store)
  begin(story)
  for(let i=0;i<1200 && !story.step;i++)tick(drive)
  assert.equal(story.step,1)
  assert.equal(story.quietLeg,true)
  assert.equal(start('bonfire',store).story.quietLeg,true)
  for(let i=0;i<900 && !story.progress;i++)tick(drive)
  assert.ok(story.inRange && story.progress>0)
  assert.equal(story.quietLeg,false)
  assert.equal(story.line,story.chapter.steps[1].line)
  for(let i=0;i<120 && !story.game;i++)tick(drive)
  assert.ok(story.game)
  assert.equal(story.quietLeg,false)
  assert.equal(story.line,story.chapter.steps[1].line)
  for(let i=0;i<1200 && story.game;i++)tick(drive)
  assert.equal(story.quietLeg,true)
  const resumed=start('bonfire',store)
  assert.equal(resumed.story.quietLeg,true)
  assert.equal(resumed.story.replayPage(),true)
  for(let i=0;i<1200 && resumed.story.game;i++) {
    assert.equal(resumed.story.quietLeg,true)
    resumed.tick(drive)
  }
  assert.equal(resumed.story.game,undefined)
  for(let i=0;i<900 && resumed.story.phase==='drive';i++) {
    assert.equal(resumed.story.quietLeg,true)
    resumed.tick(drive)
  }
  assert.equal(resumed.story.phase,'outro')
  assert.equal(resumed.story.quietLeg,false)
  assert.deepEqual(resumed.story.cue,{phase:'drive',index:2})
  assert.equal(resumed.run.speed,0)
  resumed.story.advance()
  assert.deepEqual(resumed.story.cue,{phase:'outro',index:0})
})

test('unknown ids, corrupt checkpoints and blocked storage cannot strand the driver',()=>{
  const record={completed:['rally','missing','rally','__proto__'],active:{id:'feed',target:0,step:2},
    checkpoints:{mow:{id:'mow',step:1,target:1.1},rake:{id:'rake',step:0,target:-1}}}
  const bad=memory(JSON.stringify(record))
  assert.deepEqual(readStory(bad),{completed:['rally'],active:null})
  assert.equal(start('mow',bad).story.phase,'intro')
  assert.equal(start('rake',bad).story.phase,'intro')
  assert.deepEqual(readStory(memory('[')),{completed:[],active:null})
  const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}
  const {story,tick}=start('mow',blocked)
  begin(story)
  for(let i=0;i<60*60 && story.phase==='drive';i++)tick(drive)
  assert.equal(story.phase,'outro')
  assert.deepEqual(readStory(blocked),{completed:['mow'],active:null})
})
