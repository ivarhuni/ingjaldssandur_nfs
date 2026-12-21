import {strict as assert} from 'node:assert'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import type {SplitDrive} from '../src/split-controls'
import type {Drive} from '../src/types'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const {SplitClock}=await import('../src/split-session')
const pedal=(partial:Partial<SplitDrive>={}):SplitDrive=>({
  throttle:0,steer:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,
  shiftUp:false,shiftDown:false,...partial,
})

test('split inputs bridge zero-step frames once and keep aim paired with the press',()=>{
  const clock=new SplitClock()
  const frames:[Drive,Drive][]=[]
  const tick=(a:Drive,b:Drive)=>frames.push([{...a},{...b}])
  clock.advance(1/240,[pedal({item:true,itemBack:true}),pedal({reset:true})],tick)
  assert.equal(frames.length,0)
  clock.advance(1/40,[pedal({steer:.7}),pedal({throttle:1,item:true})],tick)
  assert.equal(frames.length,3)
  assert.equal(frames[0][0].itemBack,true)
  assert.ok(!frames[0][1].itemBack)
  for(const [index,[a,b]] of frames.entries()) {
    assert.equal(!!a.item,index===0)
    assert.equal(!!b.item,index===0)
    assert.equal(b.reset,index===0)
    assert.equal(a.reset,false)
    assert.equal(a.steer,.7)
    assert.equal(b.throttle,1)
  }
})

test('a switch press is bridged once and leaves idle drives as they were',()=>{
  const clock=new SplitClock()
  const frames:[Drive,Drive][]=[]
  const tick=(a:Drive,b:Drive)=>frames.push([{...a},{...b}])
  clock.advance(1/240,[pedal({itemNext:true}),pedal()],tick)
  clock.advance(1/40,[pedal(),pedal()],tick)
  assert.deepEqual(frames.map(([a])=>!!a.itemNext),[true,false,false])
  assert.ok(frames.every(([,b])=>!('itemNext' in b)))
})

test('a released handbrake tap lasts one tick, while a held slide uses the current level',()=>{
  const clock=new SplitClock()
  const ticks:boolean[][]=[]
  const tick=(a:Drive,b:Drive)=>ticks.push([a.handbrake,b.handbrake])
  const press=()=>pedal({handbrakeTap:true,handbrake:true})
  clock.advance(1/480,[press(),pedal()],tick)
  assert.deepEqual(clock.handbrakes,[false,false])
  clock.advance(1/480,[pedal(),pedal()],tick)
  clock.advance(1/40,[pedal(),press()],tick)
  assert.deepEqual(ticks,[[true,true],[false,true],[false,true]])
  assert.deepEqual(clock.handbrakes,[false,true])
  ticks.length=0
  clock.advance(0,[pedal(),pedal({handbrake:true})],tick)
  clock.advance(1/60,[pedal({handbrakeTap:true}),pedal()],tick)
  assert.deepEqual(ticks,[[true,false],[false,false]],'a zero-tick hold cannot extend the slide')
  ticks.length=0
  clock.advance(1/120,[press(),pedal()],tick)
  clock.advance(1/120,[pedal({handbrakeTap:true}),pedal()],tick)
  assert.deepEqual(ticks,[[true,false],[false,false]],'no extra hold from a second tap without a release tick')
})

test('reset consumes a pending hop only for the recovering driver',()=>{
  const clock=new SplitClock()
  const ticks:boolean[][]=[]
  const tick=(a:Drive,b:Drive)=>ticks.push([a.handbrake,a.reset,b.handbrake,b.reset])
  clock.advance(0,[pedal({handbrakeTap:true}),pedal({reset:true})],tick)
  clock.advance(1/60,[pedal({reset:true}),pedal({handbrakeTap:true})],tick)
  assert.deepEqual(ticks,[[false,true,false,true],[false,false,false,false]])
  clock.advance(0,[pedal({handbrakeTap:true}),pedal({handbrakeTap:true})],tick)
  clock.advance(1/120,[pedal(),pedal({reset:true})],tick)
  assert.deepEqual(ticks.at(-1),[true,false,false,true])
})

test('pause discards queued handbrake, item, reset and fractional time for both seats',()=>{
  const clock=new SplitClock()
  let steps=0
  const tick=(a:Drive,b:Drive)=>{steps++;assert.ok(!a.reset && !b.item && !b.handbrake)}
  clock.advance(1/240,[pedal({reset:true}),pedal({item:true,handbrakeTap:true})],tick)
  clock.clear()
  clock.advance(1/240,[pedal(),pedal()],tick)
  assert.equal(steps,0)
  clock.advance(1/240,[pedal(),pedal()],tick)
  assert.equal(steps,1)
})
