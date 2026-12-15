import {strict as assert} from 'node:assert'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import type {Drive} from '../src/types'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const {SplitClock}=await import('../src/split-session')
const pedal=(partial:Partial<Drive>={}):Drive=>({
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

test('pause discards queued item, reset and fractional time for both seats',()=>{
  const clock=new SplitClock()
  let steps=0
  const tick=(a:Drive,b:Drive)=>{steps++;assert.ok(!a.reset && !b.item)}
  clock.advance(1/240,[pedal({reset:true}),pedal({item:true})],tick)
  clock.clear()
  clock.advance(1/240,[pedal(),pedal()],tick)
  assert.equal(steps,0)
  clock.advance(1/240,[pedal(),pedal()],tick)
  assert.equal(steps,1)
})
