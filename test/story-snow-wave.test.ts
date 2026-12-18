import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Inputs } from '../src/input'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { StoryControls, type StoryInput } from '../src/story-controls'
import { StoryPlay, storyGateAxis } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'

const chapter=storyBook.find(c=>c.id==='snowmobile')!
const car=cars.find(c=>c.id===chapter.car)!
const land=terrainFor(road624)
const gas:StoryInput={throttle:1,steer:0,brake:0,clutch:0,boost:false,item:false,
  reset:false,handbrake:false,shiftDown:false,shiftUp:false}

function ride(step:0|1|'intro'=0) {
  const active=step==='intro'?null:{id:chapter.id,step,target:0}
  let raw=JSON.stringify({active}),chimes=0
  const store={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value}}
  const open=()=>new StoryPlay(chapter,true,()=>chimes++,store)
  const story=open(),run=new RoamDrive(land,car,makeTune(car))
  story.place(run)
  function tick(input:StoryInput=gas,dt=1/60) {
    const controls=story.controls(dt,run,input)
    run.update(dt,controls)
    story.update(dt,run,input)
    return controls
  }
  return {story,run,tick,open,store,chimes:()=>chimes}
}

test('a snow gate answers immediately for 1.1 seconds without queuing a second tap',()=>{
  for(const hz of [30,60,120]) {
    const {story,tick,open}=ride(),tap={...gas,item:true},dt=1/hz
    tick(tap,0)
    assert.equal(story.wave,0)
    tick(tap,dt)
    assert.equal(story.wave,1)
    tick(gas,0)
    assert.equal(story.wave,1)
    assert.equal(open().wave,0)
    for(let i=1;i<=1.1*hz;i++) {
      tick(i===3?tap:gas,dt)
      assert.ok(Math.abs(story.wave-(1-i*dt/1.1))<1e-8)
    }
    assert.equal(story.wave,0)
    tick(tap,dt)
    assert.equal(story.wave,1)
    tick({...tap,reset:true},dt)
    assert.equal(story.wave,0)
  }
})

test('every assisted gate, boost, chime and checkpoint is identical with and without waving',()=>{
  for(const hz of [30,60,120])for(const helper of [false,true]) {
    const a=ride(),b=ride(),drive={...gas,helper,boost:helper}
    let taps=0
    for(let i=0;i<40*hz && !a.story.step;i++) {
      // The sled slows for the last gate before the page, so wave closer.
      const gate=a.story.target,item=gate===taps && a.story.distance<(a.story.arriving?8:16)
      const pressed=a.tick({...drive,item},1/hz),plain=b.tick(drive,1/hz)
      assert.deepEqual({...pressed,item:false},plain)
      if(item) {
        taps++
        assert.equal(a.story.wave,1)
      }
      for(const key of ['x','z','yaw','speed','nitro','boosting'] as const)
        assert.equal(a.run[key],b.run[key])
      for(const key of ['target','step','spark','haste'] as const)
        assert.equal(a.story[key],b.story[key])
      assert.equal(a.store.getItem(),b.store.getItem())
      if(a.story.target!==gate) {
        assert.ok(a.story.wave>0 && a.story.wave<1)
        assert.equal(a.story.waveGate,gate)
      }
    }
    assert.equal(taps,5)
    assert.equal(a.chimes(),5)
    assert.equal(b.chimes(),5)
    assert.ok(a.story.game)
    const remaining=a.story.wave
    a.tick({...gas,item:true})
    assert.ok(a.story.wave<remaining)
    for(let i=0;i<hz;i++)a.tick(gas,1/hz)
    assert.equal(a.story.wave,0)
    assert.equal(a.story.waveGate,-2)
  }
})

test('a last-frame tap stays with the passed pair and never transfers to the next one',()=>{
  const {story,tick,run}=ride('intro')
  assert.equal(story.phase,'intro')
  const tap={...gas,item:true}
  for(const _ of chapter.intro)tick(tap)
  assert.equal(story.phase,'drive')
  assert.equal(story.wave,0)
  tick(tap)
  assert.equal(story.wave,1)
  run.recovered=true
  story.update(1/60,run,tap)
  assert.equal(story.wave,0)
  const gate=story.goal,axis=storyGateAxis(gate),scale=1/Math.hypot(axis.x,axis.z)
  run.x=gate.x-axis.x*scale
  run.z=gate.z-axis.z*scale
  story.controls(1/60,run,tap)
  run.x=gate.x+axis.x*scale
  run.z=gate.z+axis.z*scale
  run.recovered=false
  story.update(1/60,run,tap)
  assert.equal(story.target,1)
  assert.equal(story.wave,1)
  assert.equal(story.waveGate,0)
  tick(tap,.55)
  assert.ok(Math.abs(story.wave-.5)<1e-8)
  assert.equal(story.waveGate,0)
  tick(gas,.55)
  assert.equal(story.wave,0)
  tick(tap)
  assert.equal(story.waveGate,1)
  const home=ride(1)
  home.tick(tap)
  assert.equal(home.story.goal.action,'home')
  assert.equal(home.story.wave,0)
})

test('only fresh solo or helper Item presses wave after pause and a seat swap',()=>{
  for(const coop of [false,true]) {
    const pads=Array.from({length:coop?2:1},(_,index)=>({
      index,id:'DualSense Wireless Controller',connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({value:0,pressed:false})),
    }))
    const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null}})
    const input=new Inputs(host as unknown as Window)
    input.poll()
    const crew=new StoryControls(input,'joi',coop)
    const {story,tick}=ride()
    function sample() {
      input.poll()
      input.actions(true)
      tick(crew.frame(input.drive(),true).drive)
    }
    sample()
    if(coop) {
      pads[0].buttons[4].value=1
      sample()
      assert.equal(story.wave,0)
    }
    pads.at(-1)!.buttons[4].value=1
    sample()
    assert.equal(story.wave,1)
    input.clear()
    crew.swap()
    crew.resume()
    input.clear(true)
    for(let i=0;i<75;i++)sample()
    assert.equal(story.wave,0)
    pads[0].buttons[4].value=0
    sample()
    pads[0].buttons[4].value=1
    sample()
    assert.equal(story.wave,1)
    crew.dispose()
  }
})
