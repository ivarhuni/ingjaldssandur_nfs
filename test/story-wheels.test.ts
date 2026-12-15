import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Inputs } from '../src/input'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { StoryControls, type StoryInput } from '../src/story-controls'
import { readStory, storyGateAxis, StoryPlay } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'

const chapter=storyBook.find(c=>c.id==='rally')!
const car=cars.find(c=>c.id===chapter.car)!
const land=terrainFor(road624)
const gas:StoryInput={throttle:1,steer:0,brake:0,reset:false,boost:false,
  clutch:0,handbrake:false,shiftUp:false,shiftDown:false}

function trip(active?:object) {
  let raw=JSON.stringify({active}),sounds=0
  const store={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value}}
  const open=(resume=true)=>new StoryPlay(chapter,resume,()=>sounds++,store)
  const story=open(),run=new RoamDrive(land,car,makeTune(car))
  story.place(run)
  function tick(input:StoryInput,dt=1/60) {
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
  }
  return {story,run,tick,store,open,sounds:()=>sounds}
}

test('five optional wheels leave the assisted drive, boost, voice cues and gate chimes intact',()=>{
  for(const hz of [30,60,120]) {
    const a=trip(),b=trip(),{story,run,store,open}=a
    for(const _ of chapter.intro) {story.advance();b.story.advance()}
    const drive={...gas,boost:true,helper:true}
    for(let f=0;f<120*hz && story.phase==='drive';f++) {
      const before=story.streak
      assert.equal(story.wheelGate,story.step===0 && story.target>=2)
      const item=story.distance<=180 && !story.wheelCaught && !story.game
      a.tick({...drive,item},1/hz)
      b.tick(drive,1/hz)
      assert.equal(story.line,b.story.line)
      assert.equal(run.speed,b.run.speed)
      assert.equal(run.nitro,b.run.nitro)
      assert.equal(run.x,b.run.x)
      assert.equal(run.z,b.run.z)
      if(story.streak!==before) {
        assert.equal(story.wheelCaught,false)
        assert.equal(story.wheels,Math.min(5,Math.max(0,story.streak-2)))
        if(story.phase==='drive')assert.equal(open().wheels,story.wheels)
      }
    }
    assert.equal(story.phase,'outro')
    assert.equal(story.wheels,5)
    assert.equal(b.story.wheels,0)
    assert.equal(a.sounds(),8)
    assert.equal(b.sounds(),8)
    assert.deepEqual(readStory(store),{completed:['rally'],active:null})
    assert.equal(open(false).wheels,0)
  }
})

test('a catch survives a missed post and banks once on a reverse crossing, including a last-frame tap',()=>{
  for(const late of [false,true]) {
    const {story,run,open}=trip({id:'rally',step:0,target:6,wheels:3})
    const gate=story.goal,axis=storyGateAxis(gate),length=Math.hypot(axis.x,axis.z)
    const move=(along:number,across=0)=>{
      run.x=gate.x+(axis.x*along-axis.z*across)/length
      run.z=gate.z+(axis.z*along+axis.x*across)/length
    }
    const pass=(start:number,end:number,across:number,item:boolean)=>{
      move(start,across)
      story.controls(1/60,run,gas)
      move(end,across)
      run.recovered=false
      story.update(1/60,run,{...gas,item})
    }
    pass(-190,-181,0,true)
    assert.equal(story.wheelReady,false)
    assert.equal(story.wheelCaught,false)
    pass(-181,-179,0,!late)
    assert.equal(story.wheelCaught,!late)
    pass(-1,1,gate.radius+1,!late)
    assert.equal(story.target,6)
    assert.equal(story.wheelCaught,!late)
    assert.equal(open().wheelCaught,false)
    assert.equal(open().wheels,3)
    pass(1,-1,0,true)
    assert.equal(story.wheels,4)
    assert.equal(story.wheelCaught,false)
    assert.equal(story.wheelGate,false)
    assert.equal(open().step,1)
    assert.equal(open().wheels,4)
  }
})

test('invalid catches never remove a valid chapter checkpoint or award an unearned wheel',()=>{
  for(const wheels of [undefined,-1,1.5,'1',true,2,5,99]) {
    const {story}=trip({id:'rally',step:0,target:3,wheels})
    assert.equal(story.target,3)
    assert.equal(story.wheels,0)
  }
  assert.equal(trip({id:'rally',step:1,target:0,wheels:6}).story.wheels,0)
  assert.equal(trip({id:'rally',step:1,target:0,wheels:5}).story.wheels,5)
  const {store}=trip({id:'snowmobile',step:0,target:4,wheels:2})
  assert.deepEqual(readStory(store).active,{id:'snowmobile',step:0,target:4})
})

test('only a fresh road Item catches after a pause, seat swap or recovery, even with Boost held',()=>{
  for(const coop of [false,true]) {
    const pads=Array.from({length:coop?2:1},(_,index)=>({
      index,id:'DualSense Wireless Controller',connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({value:0,pressed:false})),
    }))
    const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null}})
    const input=new Inputs(host as unknown as Window)
    input.poll()
    const crew=new StoryControls(input,'joi',coop)
    const {story,run,tick}=trip({id:'rally',step:0,target:3,wheels:1})
    function sample() {
      input.poll()
      input.actions(true)
      const drive=crew.frame(input.drive(),true).drive
      tick(drive)
      return drive
    }
    const tool=pads[0].buttons[4]
    tool.value=1
    sample()
    input.clear()
    crew.swap()
    crew.resume()
    input.clear(true)
    const approach=()=>{
      const gate=story.goal
      run.x=gate.x+100
      run.z=gate.z
      sample()
      assert.equal(story.wheelReady,true)
    }
    approach()
    tool.value=0
    pads[0].buttons[7].value=1
    sample()
    assert.equal(story.wheelCaught,false)
    tool.value=pads[0].buttons[0].value=1
    assert.equal(sample().boost,true)
    assert.equal(story.wheelCaught,true)
    crew.resume()
    sample()
    assert.equal(story.wheelCaught,true)
    tick({...gas,reset:true,item:true})
    assert.equal(story.wheels,1)
    assert.equal(story.wheelCaught,false)
    approach()
    assert.equal(story.wheelCaught,false)
    tool.value=0
    sample()
    tool.value=1
    sample()
    assert.equal(story.wheelCaught,true)
    crew.dispose()
  }
})
