import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { storyBook, type StoryId } from '../src/story-book'
import { finishPage, readStory, readStoryJournal, StoryPlay, storyKey, storyRoute } from '../src/story-play'
import { storyBody } from '../src/story-profiles'
import { storyVoiceId } from '../src/story-voice'
import { storyVoiceClips } from '../src/story-voices'
import { terrainFor } from '../src/terrain-height'
import { FarmKit } from '../src/farm-kit'
import { fieldFences } from '../src/ground/field-fences'
import type { Drive } from '../src/types'

const land=terrainFor(road624)
const drive:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}
function memory(value:string|null=null) {
  return {
    getItem(key:string) {assert.equal(key,storyKey);return value},
    setItem(key:string,next:string) {assert.equal(key,storyKey);value=next},
  }
}
// The body each chapter drives in the game, on its stock spec.
function start(id:StoryId,storage=memory(),resume=true) {
  const chapter=storyBook.find(c=>c.id===id)!
  const car=cars.find(c=>c.id===chapter.car)!
  const run=storyBody(land,chapter,car)
  let sounds=0,notes=0
  const story=new StoryPlay(chapter,resume,()=>sounds++,storage,{chime:()=>notes++})
  story.place(run)
  const tick=(input:Drive,dt=1/60)=>{
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
  }
  return {story,run,tick,sounds:()=>sounds,notes:()=>notes}
}
test('begun anew is begun anew, also for whoever leaves in the introduction, and the other chapters stay',()=>{
  for(const {id} of storyBook) {
    const other=id==='mow'?'wrap':'mow', at=(id:StoryId)=>({id,step:1,target:0})
    const s=memory(JSON.stringify({completed:[id,'rally'],active:at(id),checkpoints:{[other]:at(other),[id]:at(id)}}))
    assert.equal(start(id,s).story.step,1,id)
    start(id,s,false)
    const left=readStoryJournal(s)
    assert.deepEqual(left.checkpoints,{[other]:at(other)},id)
    assert.deepEqual(left.active,at(other))
    assert.deepEqual(left.completed,[...new Set([id,'rally'])])
    assert.equal(start(id,s).story.phase,'intro')
  }
})
function begin(story:StoryPlay) {
  for(const line of story.chapter.intro) {
    assert.equal(story.line,line)
    story.advance()
  }
  assert.equal(story.phase,'drive')
}

test('every chapter drives on real terrain with the throttle alone or optional helper grabs',()=>{
  const deck=road624.at(bridge).position
  for(const [hz,helper] of [[30,false],[60,false],[120,false],[30,true]] as const) {
    const store=memory()
    for(const chapter of storyBook) {
      const {story,run,tick,sounds}=start(chapter.id,store,true)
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
        const rolling=story.pickup && !story.game,arriving=story.arriving
        tick(input,1/hz)
        // A load rolls aboard; only the last before a page or the ending
        // may brake, and then only to arrive slowly.
        if(rolling && story.phase==='drive' && !story.game) {
          assert.ok(run.speed>0 && (!run.braking || arriving),chapter.id+' pickup stopped the vehicle')
        }
        assisted ||= run.boosting
        if(story.streak!==before) {
          assert.equal(story.streak,before+1)
          assert.equal(story.spark,1)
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
      assert.equal(story.phase,'outro',chapter.id+'@'+hz)
      assert.equal(story.cargo,0)
      // In the hayfield each row is one piece of work.
      assert.equal(sounds(),chapter.id==='mow'||chapter.id==='rake'?4:story.route.flat().length)
      assert.ok(readStory(store).completed.includes(chapter.id),'save before dismissing the ending')
      assert.equal(readStory(store).active,null)
      // The vehicle rolls to rest within a metre while the ending begins.
      const arrived=[run.x,run.z]
      for(let i=0;run.speed && i<hz;i++)tick(drive,1/hz)
      assert.equal(run.speed,0)
      assert.ok(Math.hypot(run.x-arrived[0],run.z-arrived[1])<=1,chapter.id+' rolled out too far')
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

test('snow on the road to the bridge takes nothing from a child who only holds the pedal',()=>{
  // The page lies in winter. What is under the wheels is heard there, and must not cost him a gate or the road.
  const page=storyBook.find(c=>c.id==='rally')!, car=cars.find(c=>c.id===page.car)!
  const ways=[true,false].map(winter=>{
    const chapter={...page,winter}, run=storyBody(land,chapter,car), story=new StoryPlay(chapter,true,()=>{},memory())
    story.place(run)
    begin(story)
    const way:number[]=[]
    let edge=-Infinity
    for(let i=0;story.phase==='drive' && !story.step && i<60*200;i++) {
      run.update(1/60,story.controls(1/60,run,drive))
      assert.equal(run.recovered,false)
      story.update(1/60,run,drive)
      if(!story.game){edge=Math.max(edge,land.roadEdge(run.x,run.z));way.push(run.x,run.z)}
    }
    assert.equal(story.step,1,'all seven gates')
    assert.ok(edge<-1.5,'he stays '+(-edge).toFixed(2)+' m inside the edge')
    return way
  })
  assert.ok(page.winter)
  assert.deepEqual(ways[0],ways[1])
})

test('with the pedal alone nobody drives through the fences of the fields',()=>{
  const posts:{x:number,z:number}[]=[], kit=new FarmKit(land.height,'day')
  for(const _ of fieldFences(land,(x,z,yaw)=>kit.world.ground(x,z,yaw),p=>{posts.push(p.origin);return true}));
  assert.ok(posts.length>1000)
  const met=new Set<string>()
  for(const {id} of storyBook) {
    const {story,run,tick}=start(id)
    begin(story)
    for(let i=0;story.phase==='drive'&&i<60*200;i++) {
      tick(drive)
      for(const p of posts)if(Math.hypot(p.x-run.x,p.z-run.z)<4)met.add(id+' passes the post at '+p.x.toFixed(0)+' '+p.z.toFixed(0))
    }
  }
  // The posts stand 4.2 m apart: whoever goes between two of them comes nearer than this.
  assert.deepEqual([...met],[])
})

test('the hayfield sounds once a row and once at the barn, never at each mark',()=>{
  for(const id of ['mow','rake'] as const) {
    const {story,tick,sounds}=start(id)
    begin(story)
    for(let i=0;i<120*60 && !story.step;i++) {
      tick(drive)
      assert.equal(sounds(),story.step?3:Math.floor(story.target/5))
    }
    assert.equal(story.step,1)
    for(let i=0;i<120*60 && story.phase==='drive';i++)tick(drive)
    assert.equal(story.phase,'outro')
    assert.equal(sounds(),4)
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
  assert.ok(run.speed>6 && !run.braking)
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
    for(let i=0;i<120*60 && story.phase==='drive';i++)tick(drive)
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
  assert.deepEqual(storyRoute('rubbish').flat().map(g=>g.action),['collect','collect','collect','collect','collect','sort'])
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
  for(let i=0;i<60 && run.speed;i++)tick(drive)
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
  for(let i=0;i<90;i++) {
    assert.equal(resumed.story.quietLeg,true,'the jingle of the lookout rings out first')
    resumed.tick(drive)
  }
  resumed.tick(drive)
  assert.equal(resumed.story.quietLeg,false)
  assert.deepEqual(resumed.story.cue,{phase:'drive',index:2})
  for(let i=0;i<60 && resumed.run.speed;i++)resumed.tick(drive)
  assert.equal(resumed.run.speed,0)
  assert.deepEqual(resumed.story.cue,{phase:'drive',index:2})
  resumed.story.advance()
  assert.deepEqual(resumed.story.cue,{phase:'outro',index:0})
})

test('unknown ids, corrupt checkpoints and blocked storage cannot strand the driver',()=>{
  const record={completed:['rally','missing','rally','__proto__'],active:{id:'feed',target:0,step:3},
    checkpoints:{mow:{id:'mow',step:1,target:1.1},rake:{id:'rake',step:0,target:-1}}}
  const bad=memory(JSON.stringify(record))
  assert.deepEqual(readStory(bad),{completed:['rally'],active:null})
  assert.equal(start('mow',bad).story.phase,'intro')
  assert.equal(start('rake',bad).story.phase,'intro')
  assert.deepEqual(readStory(memory('[')),{completed:[],active:null})
  const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}
  const {story,tick}=start('mow',blocked)
  begin(story)
  for(let i=0;i<120*60 && story.phase==='drive';i++)tick(drive)
  assert.equal(story.phase,'outro')
  assert.deepEqual(readStory(blocked),{completed:['mow'],active:null})
})

test('Kvitta honks without moving the car, answers spoken lines and never re-places the car',()=>{
  const plain=start('sheep'),honking=start('sheep')
  for(const {story} of [plain,honking]) {
    assert.equal(story.phase,'intro')
  }
  // On a spoken line Kvitta advances it, just like the item button.
  honking.tick({...drive,throttle:0,kvitta:true} as Drive)
  assert.equal(honking.story.lineIndex,1)
  for(const {story} of [plain,honking])while(story.phase==='intro')story.advance()
  for(let i=0;i<400;i++) {
    const kvitta=i%7===0
    plain.tick(drive)
    honking.tick({...drive,kvitta} as Drive)
    assert.deepEqual([honking.run.x,honking.run.z,honking.run.yaw,honking.run.speed],
      [plain.run.x,plain.run.z,plain.run.yaw,plain.run.speed])
    assert.equal(honking.story.target,plain.story.target)
    if(kvitta)assert.deepEqual(honking.story.honk,{x:honking.run.x,z:honking.run.z,at:honking.story.clock})
  }
  assert.equal(plain.story.honk,undefined)
  // The pause menu's single reset still brings the car back to its mark.
  const {story,run,tick}=honking
  const mark=story.goals[story.target-1] ?? story.route[story.step-1]?.at(-1)
  assert.ok(mark)
  tick({...drive,reset:true})
  assert.deepEqual([run.x,run.z,run.speed],[mark.x,mark.z,0])
  for(let i=0;i<5000 && story.phase==='drive';i++)tick(drive)
  assert.equal(story.phase,'outro')
  // The last call of the road is still being spoken: he answers that one first, then the line of the ending.
  if(story.cue.phase==='drive')tick({...drive,kvitta:true} as Drive)
  assert.equal(story.cue.phase,'outro')
  const line=story.lineIndex
  tick({...drive,kvitta:true} as Drive)
  assert.equal(story.lineIndex,line+1)
})

test('a fresh pedal press starts the drive at once, and on the road the lines come one at a time with air between them',()=>{
  const seconds=(id:string)=>storyVoiceClips[id]?.duration ?? 3
  for(const hz of [30,60])for(const chapter of storyBook) {
    const {story,run,tick}=start(chapter.id), parked=chapter.id==='rally'
    tick({...drive,go:true} as Drive,1/hz)
    // The first step of the rally opens a page: they talk before it.
    const begun=():string=>story.phase
    assert.equal(begun(),parked?'intro':'drive',chapter.id)
    assert.equal(story.carried,!parked)
    assert.equal(story.line,chapter.intro[0])
    const heard:{id:string,at:number,end:number,road:boolean}[]=[]
    let now:string|undefined,time=0,moving=-1,finish=0,told=false
    for(let i=0;story.phase!=='done' && i<200*hz;i++) {
      tick(drive,1/hz)
      time+=1/hz
      if(moving<0 && run.speed>0)moving=time
      if(!finish && story.phase==='outro')finish=time
      const id=story.quietLeg?undefined:storyVoiceId(story)
      if(id!==now) {
        if(now)assert.ok(time>=heard.at(-1)!.end-1/hz,now+' is cut off at '+time)
        if(id)heard.push({id,at:time,end:time+seconds(id),road:story.phase==='drive'})
        now=id
        told=false
      }
      // The voice reports each natural end once.
      if(id && !told && time>=heard.at(-1)!.end) {told=true;story.lineEnded()}
    }
    assert.equal(story.phase,'done',chapter.id)
    if(!parked)assert.ok(moving>=0 && moving<1 && heard[0].at>=3-1/hz,chapter.id+' speaks at '+heard[0].at)
    const ids=heard.map(h=>h.id)
    assert.equal(new Set(ids).size,ids.length,'nobody says a thing twice: '+ids)
    const intro=ids.filter(id=>id.includes('-intro-'))
    assert.deepEqual(intro,chapter.intro.map((_,i)=>chapter.id+'-intro-'+(i+1)).slice(0,intro.length),'in their order')
    for(const [i,h] of heard.entries())if(i && h.road)assert.ok(h.at-heard[i-1].end>=8-2/hz,h.id+' after '+(h.at-heard[i-1].end))
    // The jingle of the finish rings out first.
    const last=heard.find(h=>h.at>=finish)!
    assert.ok(last.at-finish>=1.5-2/hz && last.at-finish<4,last.id+' after '+(last.at-finish))
  }
})

test('nobody speaks on the flight down, and who drives off at the landing hears the first line on the road',()=>{
  for(const {id,intro,steps} of storyBook)for(const pedal of [true,false]) {
    const {story,tick}=start(id)
    story.flying=true
    // The chapter stands while the lens comes down.
    for(let i=0;i<120;i++)tick({...drive,throttle:0},1e-4)
    story.flying=false
    if(pedal && id!=='rally') {
      tick({...drive,go:true} as Drive)
      assert.equal(story.phase,'drive',id)
      let seconds=1/60
      for(;story.quietLeg && seconds<9;seconds+=1/60)tick(drive)
      // Kolla's hay lies before the wheel. With it on, nobody asks any more where it is.
      assert.ok(seconds>=3-1/60 && seconds<5,id+' speaks after '+seconds)
      assert.equal(story.line,id==='feed'?steps[1].line:intro[0],id)
    } else {
      tick({...drive,throttle:0})
      assert.equal(story.quietLeg,false,id)
      assert.equal(story.line,intro[0],id)
    }
  }
})

test('a held pedal or the do button never skips a line; the last line ending starts the drive',()=>{
  for(const chapter of storyBook) {
    const {story,tick}=start(chapter.id)
    for(let i=0;i<30;i++)tick(drive)
    assert.equal(story.phase,'intro')
    assert.equal(story.lineIndex,0,'a pedal held since before the intro skips nothing')
    for(let i=0;i+1<chapter.intro.length;i++) {
      assert.equal(story.voiceAdvances,true)
      story.lineEnded()
    }
    assert.equal(story.lineIndex,chapter.intro.length-1)
    assert.equal(story.voiceAdvances,true)
    story.lineEnded()
    assert.equal(story.phase,'drive')
    assert.equal(story.carried,false)
    assert.equal(!!story.game,chapter.id==='rally','the start page opens by itself')
    story.phase='outro'
    story.game=undefined
    for(let i=0;i+1<chapter.outro.length;i++)story.lineEnded()
    assert.equal(story.phase,'outro')
    story.lineEnded()
    assert.equal(story.phase,'done','the last ending line closes the chapter by itself')
    const other=start(chapter.id)
    other.tick({...drive,go:true} as Drive)
    if(chapter.id==='rally')continue
    // During the drive the item button is the helper's tool, never "next line".
    other.tick({...drive,item:true})
    assert.equal(other.story.line,chapter.intro[0])
    other.story.advance()
    assert.equal(other.story.line,chapter.intro[0])
  }
})

test('the rally of the book ends on its own two closing lines',()=>{
  const store=memory(),{story,tick}=start('rally',store,false)
  begin(story)
  for(let i=0;i<60*120&&story.phase==='drive';i++)tick(drive)
  assert.equal(story.phase,'outro')
  assert.deepEqual(readStory(store).completed,['rally'])
  assert.equal(story.line,story.chapter.outro[0])
  story.advance()
  assert.equal(story.line,story.chapter.outro[1])
})

test('a page finished on another drive keeps every other page as it was, also without storage',()=>{
  const store=memory(JSON.stringify({completed:['sheep'],checkpoints:{rally:{id:'rally',step:0,target:4},mow:{id:'mow',step:0,target:2}},
    active:{id:'rally',step:0,target:4}}))
  finishPage('rally',store)
  const {completed,active,checkpoints}=readStoryJournal(store)
  assert.deepEqual(completed,['sheep','rally'])
  assert.deepEqual(Object.keys(checkpoints),['mow'])
  assert.equal(active?.id,'mow')
  finishPage('rally',store)
  assert.deepEqual(readStory(store).completed,['sheep','rally'])
  const full={getItem:()=>null,setItem(){throw Error('full')}}
  finishPage('rally',full)
  assert.deepEqual(readStory(full).completed,['rally'],'it is done for this sitting')
  assert.doesNotThrow(()=>finishPage('rally',undefined))
})

test('three hundred metres off the way the car is set back at its last mark, and never on the way',()=>{
  const {story,run,tick}=start('rally')
  while(story.phase==='intro')story.advance()
  story.game=undefined
  const grid={x:run.x,z:run.z}
  // The bend 400 m back up the road.
  run.x=417;run.z=506;run.speed=0
  tick({...drive,throttle:0})
  assert.ok(Math.hypot(run.x-grid.x,run.z-grid.z)<1)
  assert.equal(story.target,0)
  for(let i=0;i<60*150 && story.phase==='drive';i++) {
    tick(drive)
    assert.equal(run.recovered,false)
  }
  assert.equal(story.phase,'outro')
})
