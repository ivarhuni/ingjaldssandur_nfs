import assert from 'node:assert/strict'
import test from 'node:test'
import { build, fit, stow, stowed } from '../src/item-models'
import { mountFor } from '../src/item-mounts'
import { haste, hold, landing, perform, rest, type Act, type Cue } from '../src/item-models/stagecraft'

// How a machine on the roof moves (item-models/stagecraft.ts): the clock of
// the picture in, a pose out. Nothing here may ever reach the race.
const idle:Omit<Cue,'time'>={carried:true,running:false,wait:false}
function play(act:Act, from:number, seconds:number, cue:(t:number)=>Partial<Cue>, rate=60) {
  let shows=false, most=0
  const n=Math.round(seconds*rate)
  for(let i=1;i<=n;i++){
    const t=i/rate
    shows=perform(act,{...idle,...cue(t),time:from+t})
    most=Math.max(most,act.open)
  }
  return {shows,most}
}
const carried=()=>{
  const act=rest()
  assert.ok(perform(act,{...idle,time:10}))
  return act
}

test('carried it lies folded; fired it is open within .18 s, a little beyond its stop, and folds away again',()=>{
  const act=carried()
  assert.equal(act.open,0)
  play(act,10,.18,t=>({shot:t}))
  assert.ok(act.open>.9,String(act.open))
  const {most}=play(act,10.18,.3,t=>({shot:.18+t}))
  assert.ok(most>1 && most<1.15,'overshoot '+most)
  play(act,10.48,1,t=>({shot:.48+t}))
  assert.ok(act.open<.02,'folded '+act.open)
})

test('every shot throws it back once and the spring takes it up',()=>{
  const act=carried()
  play(act,10,.034,t=>({shot:t}))
  assert.ok(act.kick>.6,String(act.kick))
  play(act,10.034,.4,t=>({shot:.034+t}))
  assert.ok(act.kick<.05,String(act.kick))
  // The next one, .3 s after the last.
  play(act,10.434,.034,t=>({shot:t}))
  assert.ok(act.kick>.6)
})

test('it moves the same at 30 and at 240 pictures a second',()=>{
  const slow=carried(), fast=carried()
  play(slow,10,.2,t=>({shot:t}),30)
  play(fast,10,.2,t=>({shot:t}),240)
  assert.ok(Math.abs(slow.open-fast.open)<.12,slow.open+' '+fast.open)
})

test('a paused clock holds it, a second view of the same moment too, and a rewind puts it where it belongs',()=>{
  const act=carried()
  play(act,10,.1,t=>({shot:t}))
  const {open,kick,arrive}=act
  for(let i=0;i<5;i++)perform(act,{...idle,shot:.1,time:10.1})
  assert.deepEqual([act.open,act.kick,act.arrive],[open,kick,arrive])
  assert.ok(perform(act,{...idle,time:2}))
  assert.deepEqual([act.open,act.kick,act.arrive],[0,0,1])
})

test('after the last shot it folds and goes; the next machine waits for its place, and hurries it',()=>{
  const gone=(rush:boolean)=>{
    const act=carried()
    for(let i=1;i<240;i++)if(!perform(act,{carried:false,running:false,shot:i/60,wait:false,rush,time:10+i/60}))return i/60
    return Infinity
  }
  assert.ok(gone(false)>hold && gone(false)<1.4,String(gone(false)))
  assert.ok(gone(true)>haste && gone(true)<.8,String(gone(true)))
  const next=rest()
  perform(next,{carried:false,running:false,wait:false,time:10})
  assert.ok(!perform(next,{...idle,wait:true,time:10.02}))
  assert.ok(perform(next,{...idle,wait:false,time:10.04}))
  assert.ok(next.arrive<.2,'it lands from nothing')
  assert.ok(perform(next,{...idle,wait:true,time:10.06}),'once there it stays')
  // Fired at once, it does not wait.
  const quick=rest()
  perform(quick,{carried:false,running:false,wait:false,time:10})
  assert.ok(perform(quick,{...idle,wait:true,shot:.01,time:10.02}))
})

test('what flies off itself leaves nothing behind',()=>{
  const act=rest()
  act.leaves=true
  perform(act,{carried:false,running:true,wait:false,time:10})
  assert.ok(!perform(act,{carried:false,running:false,wait:false,time:10.02}))
})

test('it lands a little too big, then is itself',()=>{
  assert.ok(landing(0)<.05)
  assert.equal(landing(1),1)
  const most=Math.max(...Array.from({length:50},(_,i)=>landing(i/50)))
  assert.ok(most>1.03 && most<1.2,String(most))
})

test('on his own car a folded machine stands small, and at its full size in the moment it is open',()=>{
  const model=build('bazooka'), place=mountFor('cx30')
  fit(model,place)
  const size=(own:boolean, open:number, on=place)=>{
    model.act!.open=open
    stow(model,on,own)
    assert.equal(model.anchors.left!.scale.x,model.anchors.right!.scale.x)
    return model.anchors.left!.scale.x
  }
  assert.equal(size(true,0),stowed)
  assert.ok(size(true,.5)>stowed && size(true,.5)<1)
  assert.equal(size(true,1.08),1)
  assert.equal(size(false,0),1)
  // Side cases hang beside the rider, out of his sight.
  const bike=mountFor('motorbike')
  fit(model,bike)
  const before=model.anchors.left!.scale.x
  assert.equal(size(true,0,bike),before)
  model.dispose()
})
