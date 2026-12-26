import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import * as T from 'three'
import { Stage } from '../src/stage'
import { impacts, type Impact } from '../src/impact-events'
import { StoryFeedback, storyFeedbackFrame, storyPulses } from '../src/story-feedback'
import { StoryImpacts, fieldLens, storyImpact } from '../src/story-impacts'
import type { Drive } from '../src/types'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { Story } from '../src/story'
import { storyBook } from '../src/story-book'

// A Stage with only what drawField, drawTour and the shared lens path touch.
// renderView records the pose and projection the frame would be drawn with.
function rig(motion:boolean) {
  const view=new T.PerspectiveCamera(60,16/9,.1,4000)
  const frames:number[][]=[]
  const stage:Stage=Object.assign(Object.create(Stage.prototype),{
    view,p:{motion,quality:'medium'},road:new T.Group(),world:new T.Group(),rainTime:0,
    resizeCount:0,still:'none',paintedRevision:-1,
    shadows:{follow(){}},sky:{update(){}},
    renderView() {
      view.updateMatrixWorld()
      frames.push([...view.matrixWorld.elements,...view.projectionMatrix.elements,view.fov])
    },
    adaptToLoad(){},
  })
  const eye=new T.Vector3(4,3,12), target=new T.Vector3(0,1,0)
  return {stage,view,frames,field:(dt=1/60)=>stage.drawField(eye,target,58,dt,undefined,9),
    tour:(dt=1/60)=>stage.drawTour(eye,target,58,dt)}
}
const body=(over:Partial<{x:number,z:number,speed:number,airborne:boolean,surface:string,recovered:boolean}>={})=>
  ({x:0,z:0,speed:8,airborne:false,surface:'grass',...over})
function heard() {
  const events:Impact[]=[]
  const stop=impacts.subscribe(e=>events.push({...e}))
  return {events,stop}
}
// Twenty frames of a big own-seat break, read through the field lens.
function shaken(motion:boolean) {
  const {stage,frames,field}=rig(motion)
  fieldLens.reset()
  const story=new StoryImpacts()
  story.step(1/60,body(),0)
  story.step(1/60,body(),0)
  impacts.emit({kind:'boom',intensity:1,cause:'break',seat:0,audio:false})
  for(let i=0;i<20;i++) field()
  story.dispose()
  return frames
}

test('with Motion off the field camera matrix is bit-identical to no trauma',()=>{
  const calm=rig(false)
  fieldLens.reset()
  for(let i=0;i<20;i++) calm.field()
  assert.deepStrictEqual(shaken(false),calm.frames)
  // The same break with Motion on does move the lens, so the comparison bites.
  assert.notDeepStrictEqual(shaken(true),calm.frames)
})

test('a field starts from rest: prepareField resets the shared lens',()=>{
  const story=new StoryImpacts()
  story.step(1/60,body(),0)
  story.step(1/60,body(),0)
  impacts.emit({kind:'boom',intensity:1,cause:'break',seat:0,audio:false})
  assert.ok(fieldLens.trauma.trauma>0)
  const scene=new T.Scene()
  const stage:Stage=Object.assign(Object.create(Stage.prototype),{
    scene,renderView(){},
    canvas:{getContext:()=>({flush(){}}),getScissorTest:()=>false,getScissor:(v:T.Vector4)=>v,setScissorTest(){},setScissor(){}},
  })
  stage.prepareField(new T.Group())
  assert.equal(fieldLens.trauma.trauma,0)
  story.dispose()
})

test('the race lens, split views, tours and fields without a Saga feed are untouched',()=>{
  fieldLens.reset()
  // A race or online-circuit contact, with no chapter open, never reaches the field lens.
  impacts.emit({kind:'crash',intensity:1,cause:'car',seat:0,audio:false})
  impacts.emit({kind:'boom',intensity:1,cause:'blast',audio:false})
  assert.equal(fieldLens.trauma.trauma,0)
  const plain=rig(true)
  for(let i=0;i<5;i++) plain.field()
  const story=new StoryImpacts()
  story.step(1/60,body(),0)
  story.step(1/60,body(),0)
  impacts.emit({kind:'boom',intensity:1,cause:'break',seat:0,audio:false})
  assert.ok(fieldLens.trauma.trauma>0)
  // Seat 1 is the lower split view's own event: the field lens never takes it.
  const before=fieldLens.trauma.trauma
  impacts.emit({kind:'crash',intensity:1,cause:'car',seat:1,audio:false})
  assert.equal(fieldLens.trauma.trauma,before)
  // A tour (and the race photo path) aims the same view without the field lens.
  const toured=rig(true), still=rig(true)
  toured.stage.drawTour(new T.Vector3(4,3,12),new T.Vector3(0,1,0),58,1/60)
  story.dispose()
  fieldLens.reset()
  still.stage.drawTour(new T.Vector3(4,3,12),new T.Vector3(0,1,0),58,1/60)
  assert.deepStrictEqual(toured.frames,still.frames)
  // Closing the last feed leaves the lens at rest for the next field.
  assert.equal(fieldLens.trauma.trauma,0)
})

test('no event is emitted while paused or in the prime frame',()=>{
  const {events,stop}=heard()
  const story=new StoryImpacts()
  try {
    const at={kind:'landing',intensity:.5,cause:'bale'} as const
    assert.equal(storyImpact(1/60,at),false,'before the first step')
    // The prime frame takes the vehicle's state as it is: no landing, no splash.
    story.step(1/60,body({airborne:true,surface:'water'}),0)
    assert.equal(storyImpact(1/60,at),false,'in the prime frame')
    story.step(1/60,body({airborne:false,surface:'water'}),0)
    assert.equal(events.length,0)
    assert.equal(storyImpact(1/60,at),true)
    assert.equal(events.length,1)
    // A paused or repainted frame advances no time and emits nothing.
    story.step(0,body(),0)
    assert.equal(storyImpact(0,at),false)
    assert.equal(storyImpact(1/60,at),false,'the chapter is paused this frame')
    assert.equal(events.length,1)
    story.step(1/60,body(),0)
    assert.equal(storyImpact(0,at),false,'a draw without time')
    assert.equal(storyImpact(1/60,at),true)
  } finally {
    story.dispose()
    stop()
  }
  assert.equal(storyImpact(1/60,{kind:'landing',intensity:.5}),false,'after the chapter ends')
})

test('a landing after real airtime and a splash into water are one own-seat event each',()=>{
  const {events,stop}=heard()
  const story=new StoryImpacts()
  try {
    story.step(1/60,body(),0)
    for(let i=0;i<6;i++) story.step(1/60,body({airborne:true}),0)
    story.step(1/60,body(),0)
    assert.equal(events.length,0,'a hop under a quarter second is no landing')
    for(let i=0;i<30;i++) story.step(1/60,body({airborne:true,x:3,z:4}),2)
    story.step(1/60,body({x:3,z:4}),2)
    story.step(1/60,body({x:3,z:4}),2)
    assert.equal(events.length,1)
    assert.deepEqual([events[0].kind,events[0].cause,events[0].seat,events[0].x,events[0].y,events[0].z],
      ['landing','landing',0,3,2,4])
    assert.ok(events[0].intensity>.2 && events[0].intensity<=1)
    story.step(1/60,body({surface:'water',speed:10}),0)
    story.step(1/60,body({surface:'water',speed:10}),0)
    story.step(1/60,body({surface:'grass',speed:.5}),0)
    story.step(1/60,body({surface:'water',speed:.5}),0)
    assert.equal(events.length,2,'one splash at speed; wading in slowly is quiet')
    assert.equal(events[1].seat,0)
  } finally {
    story.dispose()
    stop()
  }
})

test('a break produces sound, shake and a pulse from one call',()=>{
  const sounds:[string,number][]=[]
  const previous=impacts.sound
  impacts.sound=(kind,intensity)=>{sounds.push([kind,intensity])}
  const pulses:GamepadEffectParameters[]=[]
  const gamepad={id:'pad',index:0,buttons:[],axes:[0,0],mapping:'standard',connected:true,hapticActuators:[],timestamp:0,
    vibrationActuator:{async pulse(){return false},async playEffect(_kind:string,p:GamepadEffectParameters){pulses.push(p);return 'complete'},
      async reset(){return 'complete'}}} as unknown as Gamepad
  const idle:Drive={throttle:0,steer:0,brake:0,handbrake:false,reset:false,clutch:0,boost:false,shiftUp:false,shiftDown:false}
  const lens=new T.PerspectiveCamera(60,1,.1,100)
  fieldLens.reset()
  const story=new StoryImpacts()
  const chapter={story:{streak:0,interact:false},run:{impact:0},impacts:story}
  const pad=new StoryFeedback()
  try {
    let now=0
    const feel=()=>pad.update(storyFeedbackFrame(chapter,idle),()=>gamepad,now+=400)
    story.step(1/60,body({x:10,z:10}),0)
    feel()
    story.step(1/60,body({x:10,z:10}),0)
    feel()
    story.step(1/60,body({x:10,z:10}),0)
    // The breakable's own call, a few metres from the vehicle.
    impacts.emit({kind:'boom',intensity:.7,cause:'break',x:12,y:0,z:11})
    feel()
    assert.deepEqual(sounds,[['boom',.7]])
    assert.equal(pulses.length,1)
    assert.equal(pulses[0].duration,storyPulses.impact.duration)
    lens.position.set(10,3,16)
    lens.lookAt(10,0,10)
    const aimed=lens.position.clone()
    fieldLens.frame(lens,1/60,true)
    assert.ok(lens.position.distanceTo(aimed)>0,'the field lens shakes')
    // The bump is one pulse: the next update starts quiet.
    story.step(1/60,body({x:10,z:10}),0)
    feel()
    assert.equal(pulses.length,1)
    assert.equal(sounds.length,1)
  } finally {
    story.dispose()
    impacts.sound=previous
  }
})

// A small DOM for StoryHud and the illustrated page (as in test/story.test.ts):
// the chapter, its vehicle, the baler, the lens and the bus are real.
class ElementStub extends EventTarget {
  dataset:Record<string,string>={}
  style={setProperty() {}}
  hidden=true
  readonly children:ElementStub[]=[]
  private first?:ElementStub
  get firstChild():ElementStub {return this.first??=new ElementStub()}
  get firstElementChild():ElementStub {return this.firstChild}
  nodes=new Map<string,ElementStub>()
  innerHTML=''
  textContent=''
  width=960
  height=480
  get ownerDocument() {return {createElement:()=>new ElementStub()}}
  querySelector(selector:string) {
    if(!this.nodes.has(selector))this.nodes.set(selector,new ElementStub())
    return this.nodes.get(selector)!
  }
  querySelectorAll() {return []}
  setAttribute() {}
  getContext() {return context2d()}
  hasAttribute() {return false}
  toggleAttribute() {}
  append() {}
  appendChild() {}
  replaceChildren() {}
  remove() {}
}
// Every 2D-context call is a no-op; a measure returns a width.
function context2d():CanvasRenderingContext2D {
  return new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:10}):
    key==='createLinearGradient'||key==='createRadialGradient'||key==='createPattern'?()=>({addColorStop(){}}):
    key==='getImageData'?()=>({data:new Uint8ClampedArray(4)}):()=>{}}) as CanvasRenderingContext2D
}
function withDocument(t:TestContext) {
  const saved=['document','Path2D'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)] as const)
  t.after(()=>{
    for(const [key,original] of saved) {
      if(original)Object.defineProperty(globalThis,key,original)
      else Reflect.deleteProperty(globalThis,key)
    }
  })
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>new ElementStub()}})
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class {
    moveTo() {} lineTo() {} closePath() {} arc() {} ellipse() {} rect() {}
    quadraticCurveTo() {} bezierCurveTo() {} addPath() {}
  }})
}

const baleChapter=storyBook.find(c=>c.id==='bale')!
const baleCar=cars.find(c=>c.id===baleChapter.car)!
const baleGround=drivingSurface(road624)
// The bale chapter in the player's 1080p field view. Each draw aims the lens
// the way Stage.landscapeView does, applies the shared field lens and
// measures how far it moves the tractor on screen.
function baleRun(t:TestContext,motion:boolean,build?:Partial<FieldContext>) {
  withDocument(t)
  const camera=new T.PerspectiveCamera(58,1920/1080,.1,4000),still=camera.clone()
  const tractor=new T.Vector3(),shifted=new T.Vector3()
  const moved:number[]=[]
  const ctx:FieldContext={root:new T.Group(),car:baleCar,track:road624,winter:baleChapter.winter,
    light:baleChapter.light,motion,tune:makeTune,ground:baleGround,
    hud:{appendChild(){}} as unknown as HTMLElement,
    draw(eye,aim,fov,dt,model) {
      for(const lens of [camera,still]) {
        lens.position.copy(eye)
        lens.lookAt(aim)
        lens.fov=fov
      }
      fieldLens.frame(camera,dt,motion)
      for(const lens of [camera,still]) {
        lens.updateProjectionMatrix()
        lens.updateMatrixWorld()
      }
      model!.root.getWorldPosition(tractor)
      shifted.copy(tractor).project(camera)
      tractor.project(still)
      moved.push(Math.hypot((shifted.x-tractor.x)*960,(shifted.y-tractor.y)*540))
    },
    trick(){},end(){},...build}
  const mode=new Story(ctx,baleChapter,false)
  t.after(()=>mode.dispose())
  return {mode,moved}
}
// The whole drive at 60 Hz with a pad: every bale event with the sound and
// the pulses it gave on its own frame.
function driveBale(t:TestContext,motion:boolean) {
  const {mode,moved}=baleRun(t,motion)
  // Frame numbers of each bale event and impact pulse; draws index the lens.
  const sounds:string[]=[],bales:number[]=[],pulses:number[]=[],draws:number[]=[]
  let frame=0
  const previous=impacts.sound
  impacts.sound=kind=>{sounds.push(kind)}
  const stop=impacts.subscribe(e=>{
    if(e.cause!=='bale')return
    bales.push(frame)
    draws.push(moved.length)
  })
  t.after(()=>{impacts.sound=previous;stop()})
  const gamepad={id:'pad',index:0,buttons:[],axes:[0,0],mapping:'standard',connected:true,hapticActuators:[],timestamp:0,
    vibrationActuator:{async pulse(){return false},
      async playEffect(_kind:string,p:GamepadEffectParameters){if(p.duration===storyPulses.impact.duration)pulses.push(frame);return 'complete'},
      async reset(){return 'complete'}}} as unknown as Gamepad
  const pad=new StoryFeedback()
  const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false,helper:false,item:false}
  while(mode.story.phase==='intro')mode.advance()
  let now=0
  for(;frame<60*120 && mode.story.phase==='drive';frame++) {
    mode.update(1/60,input)
    pad.update(storyFeedbackFrame(mode,input),()=>gamepad,now+=1000/60)
  }
  assert.equal(mode.story.phase,'outro')
  return {mode,moved,sounds,bales,pulses,draws}
}

test('the baler drops two rolls on the stubble: each is one event with its sound and one pad bump',t=>{
  for(const motion of [true,false]) {
    const {mode,bales,sounds,pulses}=driveBale(t,motion)
    assert.equal(bales.length,2,'motion '+motion)
    assert.deepEqual(sounds,['landing','landing'],'one sound per roll')
    assert.deepEqual(pulses,bales,'one impact pulse on the frame of each roll')
    // The chapter's feed closes with it: a later event never reaches the lens.
    mode.dispose()
    fieldLens.reset()
    impacts.emit({kind:'boom',intensity:1,cause:'break',seat:0,audio:false})
    assert.equal(fieldLens.trauma.trauma,0,'motion '+motion)
  }
})

test("a roll's thunk visibly dips the 1080p field view with Motion on and never moves it with Motion off",t=>{
  const seen=[true,false].map(motion=>{
    const {moved,draws}=driveBale(t,motion)
    assert.equal(draws.length,2)
    // The lens settles within a second of each thunk.
    return draws.map(at=>Math.max(...moved.slice(at,at+60)))
  })
  for(const peak of seen[0])assert.ok(peak>=3 && peak<=12,'readable, not violent: '+peak.toFixed(2)+' px')
  assert.deepEqual(seen[1],[0,0])
})

test('a chapter that fails to build leaves no feed open',t=>{
  fieldLens.reset()
  const broken=new Error('no vehicle')
  assert.throws(()=>baleRun(t,true,{prepareVehicle(){throw broken}}),broken)
  impacts.emit({kind:'boom',intensity:1,cause:'break',seat:0,audio:false})
  assert.equal(fieldLens.trauma.trauma,0)
  assert.equal(storyImpact(1/60,{kind:'landing',intensity:.5}),false)
})

test('re-placing a vehicle that was in the air is no landing',()=>{
  const {events,stop}=heard()
  const story=new StoryImpacts()
  try {
    story.step(1/60,body(),0)
    for(let i=0;i<40;i++) story.step(1/60,body({airborne:true}),0)
    // The reset puts it on a marker at rest; the body settles on the next update.
    story.step(1/60,body({recovered:true,speed:0,airborne:true}),0)
    story.step(1/60,body({speed:0}),0)
    story.step(1/60,body({recovered:true,speed:0}),0)
    story.step(1/60,body({speed:0}),0)
    assert.equal(events.length,0)
    // The next real jump lands as usual.
    for(let i=0;i<30;i++) story.step(1/60,body({airborne:true}),0)
    story.step(1/60,body(),0)
    assert.equal(events.length,1)
  } finally {
    story.dispose()
    stop()
  }
})

test('a splash is water to the ear and at most a medium landing to the lens and the pad',()=>{
  const {events,stop}=heard()
  const story=new StoryImpacts()
  try {
    story.step(1/60,body(),0)
    for(const speed of [3,12,30]) {
      story.step(1/60,body({surface:'water',speed}),0)
      story.step(1/60,body({speed}),0)
    }
    assert.deepEqual(events.map(e=>e.intensity),[.25,.5,.5])
    assert.ok(events.every(e=>e.cause==='water'))
  } finally {
    story.dispose()
    stop()
  }
})
