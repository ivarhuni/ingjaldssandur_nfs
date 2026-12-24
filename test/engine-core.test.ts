import assert from 'node:assert/strict'
import test from 'node:test'
import { motors } from '../src/motors'
import { cars } from '../src/cars'
import { EngineCore, EnginePack, packVoices } from '../src/engine-core-worklet.js'
import { engineSpecs, engineVoices, voiceOf, type EngineSpec, type EngineVoice } from '../src/engine-specs'

const spec = (id:EngineVoice):EngineSpec => engineSpecs[id]
function voice(id:EngineVoice, pedal:number, cut:number, rate=48000, rpm=6110, boost=0) {
  const unit = new EngineCore(rate, spec(id))
  const left = new Float32Array(rate/2), right = left.slice()
  unit.render(left, right, rpm, pedal, cut, boost)
  return {left, right, ...heard(left, right)}
}
// After the crank and the load have settled.
function heard(left:Float32Array, right:Float32Array) {
  let energy=0, width=0, peak=0
  for (let i=0; i<left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    if (i<left.length/2) continue
    energy += left[i]**2
    width += (left[i]-right[i])**2
  }
  return {rms:Math.sqrt(energy/(left.length/2)), peak, width:Math.sqrt(width/energy)}
}

test('every car and borrowed ride has an engine of its own, near the pitch the family knows', () => {
  for (const {id} of cars) {
    const {idle, red} = spec(id), old = motors[id]
    assert.ok(Math.abs(idle/old.idle-1) < .1, id+' idle')
    assert.ok(Math.abs(red/(7200*old.rate)-1) < .1, id+' red')
    assert.equal(voiceOf({id}), id)
  }
  assert.equal(voiceOf({id:'motorbike', voice:'sled'}), 'sled')
  assert.equal(new Set(engineVoices.map(id => { const s=spec(id); return [s.idle,s.red,...s.runner,s.airbox].join('/') })).size, engineVoices.length)
})

test('all engines produce audible stereo PCM at 44.1 and 48 kHz, with load and shift dynamics', () => {
  for (const id of engineVoices) {
    const load=voice(id,1,0), coast=voice(id,0,0), cut=voice(id,1,1)
    const cd=voice(id,1,0,44100), red=voice(id,1,0,48000,7200,1)
    for (const [name,sample] of Object.entries({load,coast,cut,cd,red})) {
      assert.ok(sample.rms>.0025 && sample.rms<.47, id+' '+name+' rms '+sample.rms)
      assert.ok(sample.peak<.71 && sample.peak>.01, id+' '+name+' peak '+sample.peak)
      assert.ok(sample.width>.05 && sample.width<1.5, id+' '+name+' width '+sample.width)
    }
    assert.ok(load.rms>coast.rms*1.8, id)
    assert.ok(coast.rms>cut.rms*1.15, id+' coast '+coast.rms+' cut '+cut.rms)
    assert.ok(Math.abs(cd.rms/load.rms-1)<.3, id)
  }
})

test('the sound does not depend on the size of the audio block', () => {
  for (const [id,rpm,pedal] of [['motorbike',7200,1],['lancer',5200,0]] as const) {
    const whole=new EngineCore(48000,spec(id)), parts=new EngineCore(48000,spec(id))
    const a=new Float32Array(24000), b=a.slice(), c=a.slice(), d=a.slice()
    whole.render(a,b,6500,1,0,1)
    parts.render(c,d,6500,1,0,1)
    whole.render(a,b,rpm,pedal,0,1)
    const steps=[128,1,77,16,509]
    for (let i=0,k=0; i<c.length; i+=steps[k++%5]) parts.render(c.subarray(i,i+steps[k%5]),d.subarray(i,i+steps[k%5]),rpm,pedal,0,1)
    assert.deepEqual(a,c,id)
    assert.deepEqual(b,d,id)
  }
})

test('one engine can become another without a trace of the first', () => {
  const reused=new EngineCore(48000,spec('massey-max')), fresh=new EngineCore(48000,spec('lundi'))
  const a=new Float32Array(12000), b=a.slice()
  reused.render(a,undefined,7200,1,0,1,1,1)
  reused.load(spec('lundi'))
  reused.render(a,undefined,5000,1,0,0)
  fresh.render(b,undefined,5000,1,0,0)
  assert.deepEqual(a,b)
})

test('boost opens the engine a little and is louder, without a tone of its own', () => {
  const brightness=(x:Float32Array)=>{
    let motion=0, volume=0
    for (let i=x.length/2; i<x.length; i++) { motion+=(x[i]-x[i-1])**2; volume+=x[i]**2 }
    return motion/volume
  }
  for (const id of engineVoices) {
    const normal=voice(id,1,0,48000,6000), charged=voice(id,1,0,48000,6000,1)
    assert.ok(charged.rms>normal.rms*1.03, id+' '+charged.rms/normal.rms)
    assert.ok(brightness(charged.left)>1.05*brightness(normal.left), id+' '+brightness(charged.left)/brightness(normal.left))
  }
})

const peak=(x:Float32Array) => x.reduce((a,v) => Math.max(a,Math.abs(v)),0)
// Pops stand far over the engine that coasts under them.
function pops(id:EngineVoice, seconds=2) {
  const unit=new EngineCore(48000,spec(id)), run=new Float32Array(48000)
  unit.render(run,undefined,6600,1,0,0)
  const lift=new Float32Array(48000*seconds)
  unit.render(lift,undefined,6000,0,0,0)
  const at:number[]=[]
  let last=-1e9
  for (let i=4800; i<lift.length; i++) if (Math.abs(lift[i])>.2) {
    if (i-last>480) at.push(i)
    last=i
  }
  return at.map(i => i/48000)
}
test('a lift after hard work crackles on rally cars, at most nine times, and never on a family car', () => {
  const rally=pops('lancer')
  assert.ok(rally.length>2 && rally.length<=9, 'lancer '+rally.join(' '))
  assert.ok(rally.at(-1)!<1.5 && rally.at(-1)!-rally[0]>.25, 'spread over the lift: '+rally.join(' '))
  assert.equal(pops('cx30').length, 0)
  assert.equal(pops('toggi').length, 0)
})

test('any engine shouts at the red line and mutters low down, at the same pedal', () => {
  for (const id of engineVoices) {
    const low=voice(id,1,0,48000,3000), top=voice(id,1,0,48000,7200)
    assert.ok(top.rms>low.rms*1.25, id+' '+top.rms/low.rms)
  }
})

test('the bottle closing leaves a crackle in the pipes of any car, and then none', () => {
  for (const id of ['cx30','volvo','toggi'] as const) {
    const quiet=(boost:number) => {
      const unit=new EngineCore(48000,spec(id)), warm=new Float32Array(24000), after=new Float32Array(48000)
      unit.render(warm,undefined,5200,1,0,boost)
      unit.render(after,undefined,5200,0,0,0)
      return {soon:peak(after.subarray(6000,30000)), late:peak(after.subarray(42000))}
    }
    const plain=quiet(0), charged=quiet(1)
    assert.ok(charged.soon>plain.soon*1.6, id+' '+charged.soon/plain.soon)
    assert.ok(Math.abs(charged.late/plain.late-1)<.65, id+' '+charged.late/plain.late)
  }
})

test('the motorbike is a big V-twin: two beats and a gap', () => {
  const {fire}=spec('motorbike')
  assert.equal(fire.length,2)
  assert.notEqual(fire[1]-fire[0],.5)
  assert.deepEqual(motors.motorbike.pulses,fire)
})

const blank=() => new Float32Array(packVoices*6).fill(-1)
function pack(seconds:number, specs:readonly EngineSpec[], controls:(t:number, to:Float32Array) => void, rate=48000, block=128) {
  const unit=new EnginePack(rate,specs), n=Math.round(seconds*rate)
  const left=new Float32Array(n), right=left.slice(), send=left.slice(), to=blank()
  for (let i=0; i<n; i+=block) {
    controls(i/rate,to)
    unit.render(left.subarray(i,i+block),right.subarray(i,i+block),send.subarray(i,i+block),to)
  }
  return {left,right,send}
}
const rms=(x:Float32Array, from=0, to=x.length) => Math.sqrt(x.subarray(from,to).reduce((a,b) => a+b*b,0)/(to-from))
const fleet=engineVoices.map(spec)

test('an empty pack is silent, and a car is heard on its own side, quieter with distance', () => {
  const none=pack(.1,fleet,()=>{})
  assert.equal(rms(none.left)+rms(none.right)+rms(none.send),0)
  const at=(gap:number, side:number, hidden=0) => pack(1.2,fleet,(_,to)=>to.set([0,5000,1,gap,side,hidden]))
  const near=at(4,5), far=at(60,5), leftward=at(4,-5), masked=at(4,5,1)
  assert.ok(rms(near.right,36000)>rms(near.left,36000)*1.5)
  assert.ok(Math.abs(rms(leftward.left,36000)/rms(near.right,36000)-1)<.05)
  const level=(x:{left:Float32Array,right:Float32Array}) => Math.hypot(rms(x.left,36000),rms(x.right,36000))
  const drop=20*Math.log10(level(near)/level(far))
  assert.ok(drop>15 && drop<20, 'from 6.4 to 60 m: '+drop)
  assert.ok(level(masked)<level(near)*.6)
  assert.ok(rms(near.send,36000)>.005)
})

test('a pass bends the pitch by its speed, a little less than the world does, with no jump anywhere', () => {
  // One clean tone in place of a car: a lone order of an engine is enough to count cycles on.
  const drive=pack(6,fleet,(t,to)=>to.set([fleet.indexOf(spec('sled')),5000,1,30*(t-3),2.5,0]))
  const mid=(x:Float32Array,y:Float32Array)=>x.map((v,i)=>v+y[i]), sound=mid(drive.left,drive.right)
  // The lag at which a stretch of sound matches itself best: one firing.
  const period=(from:number)=>{
    let best=0, score=-Infinity
    for (let lag=160; lag<420; lag++) {
      let s=0, e=0
      for (let i=from; i<from+9600; i++) { s+=sound[i]*sound[i+lag]; e+=sound[i+lag]**2 }
      const v=s/Math.sqrt(e+1e-9)
      if (v>score) { score=v; best=lag }
    }
    return best
  }
  const ratio=period(259200)/period(57600), c=343, v=30*.8
  assert.ok(Math.abs(ratio/((1+v/c)/(1-v/c))-1)<.05, 'drop '+ratio)
  let jump=0
  for (let i=1; i<sound.length; i++) jump=Math.max(jump,Math.abs(sound[i]-sound[i-1]))
  assert.ok(jump<.35, 'largest step '+jump)
})

test('a voice changes cars only after a fade, and the new car arrives without the old one', () => {
  const both=pack(2,fleet,(t,to)=>to.set(t<1 ? [2,5000,1,8,1,0] : [32+5,5000,1,20,-1,0]))
  const alone=pack(1,fleet,(_,to)=>to.set([5,5000,1,20,-1,0]))
  // 6 ms out, then silence until its sound arrives.
  assert.ok(rms(both.left,48000+1200,48000+2400)<.002)
  assert.ok(Math.abs(rms(both.left,72000)/rms(alone.left,24000)-1)<.15)
})

test('the pack sounds the same at 44.1 kHz and keeps within the ceiling with three cars close', () => {
  const three=(_:number,to:Float32Array)=>{ for (let i=0;i<packVoices;i++) to.set([i,6800,1,2+i,i%2?3:-3,0],i*6) }
  const a=pack(1.5,fleet,three), b=pack(1.5,fleet,three,44100)
  assert.ok(Math.abs(rms(a.left,48000)/rms(b.left,44100)-1)<.2)
  assert.ok(a.left.every(v=>Math.abs(v)<2))
})
