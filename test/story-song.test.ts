import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { StorySong } from '../src/story-song'
import { terrainFor } from '../src/terrain-height'

const chapter=storyBook.find(c=>c.id==='bonfire')!
const car=cars.find(c=>c.id===chapter.car)!
const ground=terrainFor(road624)
const hold=[0,1,2,1,3,2,1,0]
const picked=[3,0,3,0,3,0,3,0]
const tones=[392,493.88,587.33,659.26]

function ride(start:'wood'|'page'|'road',hz=60,motion=true,helper=false,mute=false) {
  const active={id:chapter.id,step:2,target:0,game:start==='page'}
  let saved=JSON.stringify({active}),time=0
  const store={getItem:()=>saved,setItem:(_:string,value:string)=>{saved=value}}
  const sounds:number[]=[],times:number[]=[],stars:number[]=[]
  let pattern:readonly number[]|undefined
  const effects={motion,chime:mute?undefined:(hz:number)=>{sounds.push(hz);times.push(time)}}
  const story=new StoryPlay(chapter,start!=='wood',undefined,store,effects)
  const song=new StorySong(effects,(keys,index)=>{pattern=keys;stars.push(index)})
  const run=new RoamDrive(ground,car,{...makeTune(car),kit:start==='wood'?'rally':'turbo',
    nitrous:'shot',tyres:'slick',spoiler:'gt',wing:start==='wood'})
  story.place(run)
  while(story.phase==='intro')story.advance()
  const tick=(throttle=1,reset=false,dt=1/hz)=>{
    const page=story.game
    const input={throttle,steer:0,brake:0,handbrake:false,reset,clutch:0,
      boost:helper,helper,item:helper&&story.canHelp,shiftUp:false,shiftDown:false}
    time+=dt
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
    song.update(dt,story,run,page)
  }
  const play=(keys?:number[])=>{
    assert.ok(story.game)
    for(let i=0;i<hz*10&&story.game;i++) {
      if(keys&&!story.game.won) {
        story.game.press({x:429+112*keys[story.game.play.score],y:243})
        story.game.release()
      }
      tick(keys?0:1)
    }
    assert.equal(story.game,undefined)
    assert.ok(story.quietLeg)
    sounds.length=times.length=0
  }
  return {story,tick,play,sounds,times,stars,get keys(){return pattern},get time(){return time}}
}

test('only the eight frets travel to the lookout, with time for the last chime to decay',()=>{
  for(const hz of [30,60,120])for(const helper of [false,true])for(const start of ['wood','page'] as const) {
    const r=ride(start,hz,true,helper)
    for(let i=0;!r.story.game&&i<45*hz;i++)r.tick()
    r.play()
    assert.deepEqual(r.keys,hold)
    for(let i=0;i<hz;i++)r.tick(0)
    assert.deepEqual(r.stars,[-1])
    assert.deepEqual(r.sounds,[])
    for(let i=0;r.story.phase==='drive'&&i<hz*10;i++)r.tick()
    assert.equal(r.story.phase,'outro')
    assert.deepEqual(r.sounds,hold.map(k=>tones[k]))
    assert.deepEqual(r.stars,[-1,0,1,2,3,4,5,6,7,8])
    assert.ok(r.time-r.times.at(-1)!-.54>=.5)
  }
})

test('rapid taps replace a cheer, mute keeps the lights and reduced motion keeps the sound',()=>{
  for(const motion of [false,true])for(const mute of [false,true]) {
    const r=ride('page',60,motion,false,mute)
    r.tick()
    assert.equal(r.story.game?.play.melody,undefined)
    for(let i=0;i<420&&!r.story.game?.won;i++)r.tick()
    assert.deepEqual(r.story.game?.play.melody,hold)
    assert.equal(r.keys,undefined)
    assert.ok(r.story.replayPage())
    r.play(picked)
    for(let i=0;i<240;i++)r.tick()
    assert.deepEqual(r.keys,picked)
    assert.deepEqual(r.sounds,mute?[]:picked.map(k=>tones[k]))
    assert.deepEqual(r.stars,motion?[-1,0,1,2,3,4,5,6,7,8]:[8])
  }
})

test('a paused echo freezes, recovery settles it silently, and a new song can start at the stop',()=>{
  const r=ride('page')
  r.play()
  for(let i=0;i<30;i++)r.tick()
  assert.equal(r.sounds.length,3)
  for(let i=0;i<120;i++)r.tick(0,false,0)
  assert.equal(r.stars.at(-1),2)
  r.tick(0,true)
  assert.equal(r.stars.at(-1),8)
  assert.deepEqual(r.keys,hold)
  for(let i=0;i<60;i++)r.tick(0)
  assert.equal(r.sounds.length,3)
  assert.ok(r.story.replayPage())
  r.tick(0)
  assert.equal(r.keys,undefined)
  r.play(picked)
  for(let i=0;i<180;i++)r.tick()
  assert.deepEqual(r.sounds,picked.map(k=>tones[k]))
})

test('a won checkpoint invents no song and a replay down the road returns lit and silent',()=>{
  for(const start of ['road','page'] as const) {
    const r=ride(start)
    if(start==='page')r.play()
    for(let i=0;i<60;i++)r.tick()
    if(start==='road')assert.deepEqual([r.keys,r.sounds,r.stars],[undefined,[],[]])
    assert.ok(r.story.replayPage())
    r.play(picked)
    assert.deepEqual(r.keys,picked)
    assert.equal(r.stars.at(-1),8)
    for(let i=0;i<240;i++)r.tick()
    assert.equal(r.story.phase,'outro')
    assert.deepEqual(r.sounds,[])
  }
})
