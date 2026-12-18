import assert from 'node:assert/strict'
import test from 'node:test'
import { FixedClock, fixedStep, maxSteps } from '../src/fixed-clock'

// Run frames of the given intervals in seconds; return the steps per frame
// and the clock, so a test can read what is carried.
function frames(dts:number[],clock=new FixedClock()) {
  const steps:number[]=[]
  for(const dt of dts) {
    clock.add(dt)
    let n=0
    while(clock.step())n++
    clock.settle()
    steps.push(n)
  }
  return {clock,steps}
}
const repeat=(dts:number[],times:number)=>Array.from({length:times},()=>dts).flat()
const total=(dts:number[])=>dts.reduce((a,b)=>a+b,0)

test('frames up to the field clamp are all simulated: steps plus carry equal the elapsed time',()=>{
  // A small deterministic generator, so the mix is the same on every run.
  let seed=7
  const random=()=>(seed=(seed*16807)%2147483647)/2147483647
  const mixes:Record<string,number[]>={
    'a short frame before a hitch':repeat([.007,.099,.004],20),
    '99 ms frames':repeat([.099],40),
    'frames at the clamp':repeat([maxSteps*fixedStep],30),
    'a random mix':Array.from({length:400},()=>random()*maxSteps*fixedStep),
  }
  for(const [name,dts] of Object.entries(mixes)) {
    const clock=new FixedClock()
    let stepped=0,elapsed=0
    for(const dt of dts) {
      elapsed+=dt
      stepped+=frames([dt],clock).steps[0]
      assert.ok(clock.carry>=0 && clock.carry<fixedStep,name+': carried '+clock.carry)
      assert.ok(Math.abs(stepped*fixedStep+clock.carry-elapsed)<1e-9,
        `${name}: ${stepped} steps and ${clock.carry} s carried against ${elapsed} s`)
    }
  }
})

test('a run of 99 ms frames keeps its remainder',()=>{
  const {clock,steps}=frames(repeat([.099],8))
  // 0.099 s is 11.88 steps: the first frame runs eleven, then the carried
  // fraction lets each later frame run the full twelve while it shrinks.
  assert.deepEqual(steps,[11,12,12,12,12,12,12,12])
  assert.ok(Math.abs(clock.carry-(8*.099-95*fixedStep))<1e-12,String(clock.carry))
})

test('a short frame before a hitch is not lost at the twelve-step cap',()=>{
  const {clock,steps}=frames([.007,.099,.004])
  assert.deepEqual(steps,[0,12,1])
  assert.ok(Math.abs(clock.carry-(.11-13*fixedStep))<1e-12,String(clock.carry))
})

test('steady 30, 60, 120 and 144 Hz frames step exactly as before',()=>{
  assert.deepEqual(frames(repeat([1/30],60)).steps,repeat([4],60))
  assert.deepEqual(frames(repeat([1/60],120)).steps,repeat([2],120))
  assert.deepEqual(frames(repeat([1/120],240)).steps,repeat([1],240))
  const hz144=frames(repeat([1/144],144*2))
  assert.equal(total(hz144.steps),240)
  for(const n of hz144.steps)assert.ok(n===0 || n===1)
  for(const hz of [30,60,120])assert.equal(frames(repeat([1/hz],hz)).clock.carry,0,hz+' Hz')
})

test('a frame beyond the clamp, a negative frame or one that is not a number adds no extra time',()=>{
  assert.deepEqual(frames([.5]).steps,[maxSteps])
  assert.equal(frames([.5]).clock.carry,0)
  assert.deepEqual(frames([Number.NaN,-.05,1/60]).steps,[0,0,2])
  // Placing a body drops the time not yet simulated.
  const {clock}=frames([.004])
  clock.drop()
  assert.equal(clock.carry,0)
})
