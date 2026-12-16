import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { StoryFeedback, storyFeedbackFrame, storyPulses, vehiclePulse, type StoryFeedbackFrame, type StoryPulse } from '../src/story-feedback'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

function pad(id='DualSense',index=0) {
  const pulses:GamepadEffectParameters[]=[]
  let resets=0
  const vibrationActuator:GamepadHapticActuator={
    async pulse(){return false},
    async playEffect(kind,parameters) {
      assert.equal(kind,'dual-rumble')
      pulses.push(parameters!)
      return 'complete'
    },
    async reset(){resets++;return 'complete'},
  }
  const gamepad={id,index,buttons:[],axes:[0,0],mapping:'standard',connected:true,
    vibrationActuator,hapticActuators:[],timestamp:0} as unknown as Gamepad
  return {gamepad,pulses,resets:()=>resets}
}
function frame(run:object={}):StoryFeedbackFrame {
  return {run,reached:0,handoff:false,impact:0,kvitta:false,page:-1}
}

test('goal, handoff, impact onset, Kvitta and page tap each fire one pulse',()=>{
  const {gamepad,pulses}=pad()
  const fx=new StoryFeedback()
  const f=frame()
  let now=0
  const tick=(change:Partial<StoryFeedbackFrame>={})=>{Object.assign(f,change);fx.update({...f},()=>gamepad,now+=400)}
  tick()
  assert.equal(pulses.length,0,'the first frame is a quiet baseline')
  tick({reached:1})
  tick()
  assert.deepEqual(pulses,[storyPulses.goal])
  tick({handoff:true})
  tick({reached:2,handoff:false})
  tick()
  assert.deepEqual(pulses.at(-1),storyPulses.handoff)
  tick({impact:.4})
  tick({impact:.5})
  tick({impact:0})
  assert.equal(pulses.length,3,'a held contact is one bump')
  assert.equal(pulses.at(-1)!.duration,storyPulses.impact.duration)
  tick({kvitta:true})
  tick({kvitta:false})
  assert.deepEqual(pulses.at(-1),storyPulses.kvitta)
  tick({page:0})
  assert.equal(pulses.length,4,'opening a page is not a tap')
  tick({page:1})
  tick({page:1})
  assert.deepEqual(pulses.at(-1),storyPulses.page)
  tick({page:-1})
  tick({page:0})
  assert.equal(pulses.length,5)
})

test('a light graze, a new chapter run and a falling count stay quiet',()=>{
  const {gamepad,pulses}=pad()
  const fx=new StoryFeedback()
  const f=frame()
  fx.update(f,()=>gamepad,0)
  fx.update({...f,impact:.05},()=>gamepad,400)
  fx.update({...frame({}),reached:6},()=>gamepad,800)
  fx.update({...frame({}),reached:0,page:3},()=>gamepad,1200)
  assert.equal(pulses.length,0)
})

test('the impact pulse grows with the hit and a bigger event replaces a small one',()=>{
  const {gamepad,pulses}=pad()
  const fx=new StoryFeedback()
  const f=frame()
  fx.update(f,()=>gamepad,0)
  fx.update({...f,impact:.2},()=>gamepad,400)
  fx.update({...f,impact:0},()=>gamepad,800)
  fx.update({...f,impact:1},()=>gamepad,1200)
  assert.ok(pulses[1].strongMagnitude!>pulses[0].strongMagnitude!)
  fx.update({...f,page:0},()=>gamepad,1600)
  fx.update({...f,page:1},()=>gamepad,1610)
  fx.update({...f,page:1,reached:1},()=>gamepad,1620)
  assert.deepEqual(pulses.slice(2),[storyPulses.page,storyPulses.goal])
  fx.update({...f,page:2,reached:1},()=>gamepad,1630)
  assert.equal(pulses.length,4,'a small tap inside the goal pulse is dropped')
})

test('a pad change on the event frame is still felt, and stop resets every motor once',()=>{
  const a=pad(),b=pad('Switch Pro',1)
  const fx=new StoryFeedback()
  const f=frame()
  fx.update(f,()=>a.gamepad,0)
  fx.update({...f,reached:1},()=>a.gamepad,400)
  fx.update({...f,reached:1,kvitta:true},()=>b.gamepad,410)
  assert.equal(a.pulses.length,1)
  assert.deepEqual(b.pulses,[storyPulses.kvitta])
  fx.stop()
  fx.stop()
  assert.deepEqual([a.resets(),b.resets()],[1,1])
  fx.update({...f,reached:2},()=>b.gamepad,800)
  assert.equal(b.pulses.length,1,'after stop the next frame is a quiet baseline')
  fx.update({...f,reached:3},()=>b.gamepad,1200)
  assert.equal(b.pulses.length,2)
})

test('a target that flips every frame between two pads loses no event',()=>{
  const a=pad(),b=pad('Switch Pro',1)
  const fx=new StoryFeedback()
  const f=frame()
  fx.update(f,()=>a.gamepad,0)
  for(let i=1;i<=6;i++)fx.update({...f,reached:i},()=>i%2?b.gamepad:a.gamepad,i*100)
  assert.deepEqual([a.pulses.length,b.pulses.length],[3,3])
})

test('events of one frame go to their own pads, the most important first',()=>{
  const driver=pad(),helper=pad('Switch Pro',1)
  const fx=new StoryFeedback()
  const route=(kind:StoryPulse)=>vehiclePulse(kind)?driver.gamepad:helper.gamepad
  const f=frame()
  fx.update(f,route,0)
  fx.update({...f,reached:1,impact:.5,kvitta:true},route,400)
  assert.equal(driver.pulses.length,1)
  assert.equal(driver.pulses[0].duration,storyPulses.impact.duration)
  assert.deepEqual(helper.pulses,[storyPulses.kvitta])
  fx.update({...f,reached:1,page:0},()=>undefined,800)
  fx.update({...f,reached:1,page:1},()=>undefined,1200)
  assert.equal(driver.pulses.length+helper.pulses.length,2,'no pad, no pulse')
})

test('a motor that rejects or lacks dual-rumble is left alone',async()=>{
  const {gamepad}=pad()
  let attempts=0
  gamepad.vibrationActuator!.playEffect=async()=>{attempts++;throw Error('unsupported')}
  const fx=new StoryFeedback()
  const f=frame()
  fx.update(f,()=>gamepad,0)
  fx.update({...f,kvitta:true},()=>gamepad,400)
  await Promise.resolve()
  fx.update({...f,kvitta:false},()=>gamepad,800)
  fx.update({...f,kvitta:true},()=>gamepad,1200)
  assert.equal(attempts,1)
  const missing={...gamepad,vibrationActuator:null} as unknown as Gamepad
  fx.update(f,()=>missing,1600)
  fx.update({...f,kvitta:false},()=>missing,2000)
  fx.update({...f,kvitta:true},()=>missing,2400)
})

test('the frame reads Kvitta from its own control or, before it exists, the recover edge',()=>{
  const story={streak:3,interact:true,game:{play:{score:2}}}
  const run={impact:.3}
  const idle:Drive={throttle:0,steer:0,brake:0,handbrake:false,reset:false,
    clutch:0,boost:false,shiftUp:false,shiftDown:false}
  assert.deepEqual(storyFeedbackFrame({story,run},{...idle,reset:true}),
    {run:story,reached:3,handoff:true,impact:.3,kvitta:true,page:2})
  assert.equal(storyFeedbackFrame({story,run},{...idle,reset:true,kvitta:false}).kvitta,false)
  assert.equal(storyFeedbackFrame({story,run},{...idle,kvitta:true}).kvitta,true)
  assert.equal(storyFeedbackFrame({story:{...story,game:undefined},run},idle).page,-1)
})

test('a pedal-only chapter pulses once per goal, once per parked handoff and never for a bump',()=>{
  const land=terrainFor(road624)
  const drive:Drive={throttle:1,steer:0,brake:0,handbrake:false,reset:false,
    clutch:0,boost:false,shiftUp:false,shiftDown:false}
  for(const id of ['wrap','rubbish','bonfire'] as const) {
    const chapter=storyBook.find(c=>c.id===id)!
    const car=cars.find(c=>c.id===chapter.car)!
    const run=new RoamDrive(land,car,makeTune(car))
    const story=new StoryPlay(chapter,false,undefined,undefined)
    story.place(run)
    for(let i=0;i<chapter.intro.length;i++)story.advance()
    const {gamepad,pulses}=pad()
    const fx=new StoryFeedback()
    const source={story,run}
    let now=0
    fx.update(storyFeedbackFrame(source,drive),()=>gamepad,now)
    for(let i=0;story.phase==='drive' && i<120*60;i++) {
      run.update(1/60,story.controls(1/60,run,drive))
      story.update(1/60,run,drive)
      fx.update(storyFeedbackFrame(source,drive),()=>gamepad,now+=1000/60)
    }
    assert.equal(story.phase,'outro',id)
    const goals=story.route.flat()
    const parked=goals.filter(g=>['stack','sort','deliver'].includes(g.action)).length
    const count=(p:GamepadEffectParameters)=>pulses.filter(q=>q.duration===p.duration).length
    assert.ok(parked>0,id)
    assert.equal(count(storyPulses.handoff),parked,id)
    assert.equal(count(storyPulses.goal),goals.length-parked,id)
    assert.ok(count(storyPulses.page)>0,id+' page taps')
    assert.equal(count(storyPulses.impact),0,id)
  }
})
