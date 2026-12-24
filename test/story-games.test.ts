import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook, type StoryId } from '../src/story-book'
import { StoryPage } from '../src/story-games'
import { storyPageReplay } from '../src/story-hud'
import { readStory, StoryPlay } from '../src/story-play'
import { storyVoiceId } from '../src/story-voice'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
  reset:false,item:false,shiftUp:false,shiftDown:false}
const held={...idle,throttle:1}
const land=terrainFor(road624)
const page=(id:StoryId)=>new StoryPage(id,true)
// Aron starts the rally, the song follows the wood and Kolla is fed last. Every other page opens after the first drive.
const pageAt=(id:StoryId)=>id==='rally'?0:id==='bonfire'||id==='feed'?2:1

test('every page waits for a child, then plays by tapping, holding or pointing at different frame rates',()=>{
  for(const {id} of storyBook) {
    for(const [hz,mode,motion] of [[10,'hold',false],[30,'tap',true],[60,'point',false],[120,'hold',true]] as const) {
      const notes:number[]=[]
      const game=new StoryPage(id,motion,note=>notes.push(note))
      const dt=1/hz
      const {play}=game
      for(let i=0;i<12*hz;i++)game.update(dt,{...idle,steer:1})
      assert.equal(play.score,0,id+' progressed unattended')
      assert.deepEqual(notes,[])
      if(mode==='point')game.press({x:370,y:220})
      for(let i=0;!game.won && i<15*hz;i++) {
        const before:number=play.score
        game.update(dt,mode==='hold'?held:{...idle,item:mode==='tap' && i%Math.round(.65*hz)===0})
        assert.ok(play.score===before || play.score===before+1)
      }
      assert.equal(play.score,play.total,id+' / '+mode+' / '+hz)
      assert.ok(notes.length>=play.total && notes.every(hz=>hz>=90 && hz<=1800))
      const end=notes.length
      assert.equal(game.update(.1,held),false,'the last gesture has time to land')
      for(let i=0;i<13;i++)game.update(.1,held)
      assert.equal(game.update(.1,held),true)
      assert.equal(notes.length,end)
    }
  }
})

const gaps=(id:StoryId,hz=60)=>{
  const at:number[]=[],game=new StoryPage(id,true,()=>at.push(game.time))
  for(let i=0;!game.won && i<20*hz;i++)game.update(1/hz,held)
  return at.slice(1).map((t,i)=>t-at[i])
}

test('under a held pedal the bags never answer at an even beat',()=>{
  const steps=gaps('rubbish')
  assert.equal(steps.length,5)
  for(let i=1;i<steps.length;i++)assert.ok(Math.abs(steps[i]-steps[i-1])>.1,String(steps))
})

test('under a held pedal the three sheep are heard chewing once each, never alike and never as a tone',()=>{
  const heard:{pitch?:number,take?:number}[]=[],chimes:number[]=[]
  const story=new StoryPlay(storyBook.find(c=>c.id==='feed')!,false,undefined,undefined,{
    chime:hz=>chimes.push(hz),
    sceneCue:(name,at)=>{assert.equal(name,'crunch');heard.push(at!);return undefined},
  })
  story.step=pageAt('feed')
  ;(story as unknown as {openPage():void}).openPage()
  for(let i=0;i<60*12;i++)story.game!.update(1/60,held)
  assert.ok(story.game!.won)
  assert.equal(heard.length,3)
  assert.equal(new Set(heard.map(at=>at.pitch+' '+at.take)).size,3)
  assert.deepEqual(chimes,[])
})

test('the guitar sounds once for each of its eight notes, by a string of its own',()=>{
  const played:number[]=[],chimes:number[]=[]
  let ringing=0
  const story=new StoryPlay(storyBook.find(c=>c.id==='bonfire')!,false,undefined,undefined,{
    chime:hz=>chimes.push(hz),
    sceneCue:(name,at)=>{
      assert.equal(name,'strum')
      played.push(...at!.notes!)
      ringing++
      return {done:new Promise(()=>{}),move(){},stop(){ringing--}}
    },
  })
  story.step=pageAt('bonfire')
  ;(story as unknown as {openPage():void}).openPage()
  for(let i=0;i<60*12;i++)story.game!.update(1/60,held)
  assert.deepEqual(played,[67,71,74,71,76,74,71,67])
  assert.equal(ringing,1,'a new note damps the one before')
  assert.deepEqual(chimes,[])
})

test('a quick touch survives a frame and the same page can change language',()=>{
  const game=page('bonfire')
  game.press({x:569,y:294})
  game.release()
  for(let i=0;i<120;i++)game.update(1/60,idle)
  assert.equal(game.play.score,1)
  for(const {id} of storyBook) {
    const {play}=page(id)
    setLanguage('is')
    const {title,hint}=play
    setLanguage('en')
    assert.notEqual(play.title,title)
    assert.notEqual(play.hint,hint)
  }
})

test('only a paused illustration gets its pictured replay action in either language',()=>{
  assert.equal(storyPageReplay(), '')
  for(const {id} of storyBook) {
    const game=page(id)
    for(const lang of ['is','en'] as const){
      setLanguage(lang)
      const label=lang==='is'?'Spila leikinn aftur':'Play this again'
      const action=storyPageReplay(game)
      assert.ok(action.includes('aria-label="'+label+' · '+game.play.title+'"'))
      assert.match(action,/data-act="story-page-replay".*\s+<svg/)
      assert.doesNotMatch(action,/story-retry/)
    }
  }
})

test('replaying the page keeps the drive, stamps and any checkpoint earned during the cheer',()=>{
  for(const chapter of storyBook){
    const {id}=chapter, step=pageAt(id)
    const active={id,step,target:0},completed=['mow','sheep']
    let text=JSON.stringify({completed,active:{...active,game:true}})
    const store={getItem:()=>text,setItem:(_:string,next:string)=>{text=next}}
    const make=()=>new StoryPlay(chapter,true,undefined,store)
    const story=make(),car=cars.find(c=>c.id===chapter.car)!
    const run=new RoamDrive(land,car,makeTune(car))
    story.place(run)
    const original=story.game!,cue=storyVoiceId(story)
    original.press()
    for(let i=0;!original.play.score&&i<180;i++)story.update(1/30,run,idle)
    assert.ok(original.play.score>0)
    assert.equal(story.replayId,id)
    const saved=text
    assert.equal(story.replayPage(),true)
    assert.notEqual(story.game,original)
    assert.equal(text,saved)
    assert.equal(make().game?.id,id)
    assert.equal(storyVoiceId(story),cue)
    for(let i=0;i<60;i++)story.update(1/30,run,idle)
    assert.equal(story.game?.play.score,0,'no held touch from the old page')
    for(let i=0;!story.game?.won&&i<450;i++)story.update(1/30,run,held)
    assert.ok(story.game?.won)
    assert.equal(story.replayPage(),true)
    assert.equal(story.game.play.score,0)
    assert.deepEqual(readStory(store),{completed,active})
    const resumed=make()
    assert.equal(resumed.game,undefined,'reloading returns to the earned drive')
    assert.equal(resumed.replayId,id,'replay remains optional after the cheer')
  }
})

test('replaying from the road parks at speed and closes the offer at the next goal',()=>{
  for(const chapter of storyBook){
    const {id}=chapter,step=pageAt(id)
    // No road follows Kolla's page.
    if(id==='feed')continue
    const other=id==='mow'?'sheep':'mow'
    const active={id:other,step:0,target:1}
    const saved=JSON.stringify({completed:['mow','sheep'],active,checkpoints:{[id]:{id,step,target:0}}})
    let text=saved,writes=0
    const store={getItem:()=>text,setItem:(_:string,next:string)=>{text=next;writes++}}
    const resume=()=>new StoryPlay(chapter,true,undefined,store)
    const story=resume(),car=cars.find(c=>c.id===chapter.car)!
    const run=new RoamDrive(land,car,makeTune(car))
    const tick=(input:Drive)=>{
      const controls=story.controls(1/30,run,input)
      run.update(1/30,controls)
      story.update(1/30,run,input)
      return controls
    }
    story.place(run)
    for(let i=0;i<12;i++)tick(held)
    assert.ok(run.speed>0,id)
    const where=()=>[run.x,run.z,run.yaw,story.step,story.target,story.streak,story.progress,storyVoiceId(story)]
    const before=where(),goal=story.goal
    assert.equal(story.replayId,id)
    assert.equal(story.replayPage(),true)
    const all={...held,steer:1,brake:1,clutch:1,reset:true,boost:true,item:true,shiftUp:true,shiftDown:true}
    assert.deepEqual(tick(all),{...idle,handbrake:true})
    assert.equal(run.speed,0)
    assert.deepEqual(where(),before)
    for(let i=0;story.game&&i<540;i++){
      tick(held)
      assert.deepEqual(where(),before,id)
    }
    assert.equal(story.game,undefined,id)
    assert.equal(story.replayId,id)
    assert.equal(text,saved,'a replay cannot steal the other chapter’s active checkpoint')
    assert.equal(writes,0)
    for(let i=0;story.phase==='drive'&&story.goal===goal&&i<1200;i++)
      tick({...held,item:story.interact&&story.inRange&&!story.progress})
    assert.equal(story.replayId,undefined,id)
    assert.equal(story.replayPage(),false)
    assert.equal(resume().replayId,undefined)
    assert.equal(writes,1)
  }
})

test('every real chapter parks once, keeps the voice cue and saves the page before driving on',()=>{
  for(const chapter of storyBook) {
    const {id}=chapter
    let text:string|null=null
    const store={getItem:()=>text,setItem:(_:string,next:string)=>{text=next}}
    const make=()=>new StoryPlay(chapter,true,undefined,store)
    const story=make()
    const car=cars.find(car=>car.id===chapter.car)!
    const run=new RoamDrive(land,car,makeTune(car))
    const tick=(drive:Drive)=>{
      run.update(1/30,story.controls(1/30,run,drive))
      story.update(1/30,run,drive)
    }
    story.place(run)
    assert.equal(story.replayId,undefined)
    while(story.phase==='intro')story.advance()
    let pages=0
    for(let i=0;story.phase==='drive' && i<30*150;i++) {
      if(!story.game) {
        tick({...held,item:story.interact && story.inRange && !story.progress})
        continue
      }
      pages++
      const step=pageAt(id)
      const active={id,step,target:0}
      assert.deepEqual(readStory(store),{completed:[],active:{...active,game:true}})
      assert.equal(story.game.id,id)
      assert.equal(make().game?.id,id)
      const previous=step?id+'-drive-'+step:id+'-intro-'+chapter.intro.length
      assert.equal(storyVoiceId(story),previous)
      assert.equal(storyVoiceId(make()),previous)
      // The vehicle rolls to rest under the page, then stays put.
      const opened=[run.x,run.z]
      for(let j=0;run.speed && j<30;j++)tick({...held,reset:true,steer:1,boost:true})
      assert.equal(run.speed,0,id)
      assert.ok(Math.hypot(run.x-opened[0],run.z-opened[1])<=1,id)
      const position=[run.x,run.z,run.yaw]
      for(let j=0;story.game && j<30*18;j++) {
        tick({...held,reset:true,steer:1,boost:true})
        assert.deepEqual([run.x,run.z,run.yaw],position)
        if(story.game)assert.equal(storyVoiceId(story),previous)
        if(story.game?.won)assert.deepEqual(readStory(store).active,active)
      }
      assert.equal(story.game,undefined,id)
      // Kolla is fed last: her page closes on the ending, not on a road.
      if(id==='feed')break
      assert.equal(story.replayId,id)
      assert.deepEqual(readStory(store),{completed:[],active})
      assert.equal(make().game,undefined,'reloading after the cheer cannot repeat the page')
      assert.equal(storyVoiceId(story),id+'-drive-'+(step+1))
      assert.equal(story.spark,0)
    }
    assert.equal(pages,1,id)
    assert.equal(story.phase,'outro',id)
    assert.deepEqual(readStory(store),{completed:[id],active:null})
  }
})

test('old saves resume their drive and misplaced page markers are ignored',()=>{
  const chapter=storyBook[0]
  for(const active of [{id:'sheep',step:1,target:0},{id:'sheep',step:0,target:1,game:true}]) {
    const store={getItem:()=>JSON.stringify({active}),setItem(){}}
    const play=new StoryPlay(chapter,true,undefined,store)
    assert.equal(play.phase,'drive')
    assert.equal(play.game,undefined)
    assert.equal(play.step,active.step)
    assert.equal(play.target,active.target)
  }
})

test('a pedal held since the drive plays the page after one second, alone or carried by one seat of two',()=>{
  const still={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
    item:false,shiftUp:false,shiftDown:false,reset:false}
  for(const carried of [{releasePedal:true},{releasePedal:false,carriedPedal:[{seat:'driver',player:'P1'} as const]}]) {
    const page=new StoryPage('sheep',true)
    for(let i=0;i<58;i++)page.update(1/60,{...still,...carried})
    assert.equal(page.active,false,'he sees the page first')
    for(let i=0;i<60*8 && !page.play.score;i++)page.update(1/60,{...still,...carried})
    assert.equal(page.play.score,1)
  }
})

test('every point of a page sounds the same note, whatever the score',()=>{
  const still={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,
    item:false,shiftUp:false,shiftDown:false,reset:false}
  for(const id of ['rubbish','feed','snowmobile','rally'] as const) {
    const heard:number[]=[]
    const page=new StoryPage(id,true,hz=>heard.push(hz))
    for(let i=0;i<60*90 && !page.won;i++)page.update(1/60,still)
    assert.ok(page.won,id)
    // One for each sheep with her full share; a landing at each of five gates.
    assert.equal(heard.length,page.play.total,id)
    if(id==='rally')assert.ok(new Set(heard.slice(0,3)).size===1 && heard[3]>heard[0],heard.join())
    else assert.equal(new Set(heard).size,1,id+': '+heard.join())
  }
})
