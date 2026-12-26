import assert from 'node:assert/strict'
import test from 'node:test'
import { aerialUniforms } from '../src/aerial-fog'
import { bowTimes } from '../src/rain-front'
import { showers } from '../src/sky-mood'
import { first, over, pass, round, showerAt, showerSecond, showerSubject, ValleyWeather } from '../src/valley-weather'

test('the first shower begins 52 seconds into a visit and the next every 354, the same second the same shower',()=>{
  assert.deepEqual([first,round],[52,354])
  assert.equal(showerSecond(0),-52)
  assert.equal(showerSecond(62),10)
  assert.equal(showerSecond(62+354*3),10)
  // The first sign of the next one: its veil comes over eight seconds and never at once.
  assert.equal(showerSecond(52+354-8),346);assert.ok(Math.abs(showerSecond(52+354-4)+4)<1e-9)
  for(let age=0,last=showerAt(-52).strong;age<354*3;age+=.05) {
    const {strong}=showerAt(showerSecond(age))
    assert.ok(Math.abs(strong-last)<.02,'the veil at '+age);last=strong
  }
  for(let t=-60;t<360;t+=.5)assert.deepEqual(showerAt(t),showerAt(t))
  // A second one never begins within ninety seconds of the end of the first.
  assert.ok(round-over>=90)
})

test('the bow stands in the sun that comes out behind the shower',()=>{
  for(let k=0;k<4;k++) {
    const begins=first+k*round+pass,clock=(begins-bowTimes.first)%bowTimes.round
    assert.ok(Math.abs(clock)<1e-9||Math.abs(clock-bowTimes.round)<1e-9)
    for(let s=8;s<bowTimes.stand;s++) {
      const {strong,to,falling}=showerAt(pass+s)
      assert.ok(strong===1&&to<1200&&falling<1,'the shower is still behind it')
    }
  }
  assert.equal(showerSubject(pass+15)! >2,true)
  assert.equal(showerSubject(80),undefined)
  assert.ok(showerSubject(10)!<0)
})

test('dry before, dry afterwards, never the whole of the rain, and no step in between',()=>{
  let last=showerAt(-20)
  for(let t=-20;t<round-52;t+=.1) {
    const now=showerAt(t)
    assert.ok(now.light<=.85&&now.falling>=0&&now.falling<=1)
    assert.ok(Math.abs(now.light-last.light)<.01&&Math.abs(now.falling-last.falling)<.03,'at '+t)
    if(t<49||t>pass+31)assert.equal(now.falling,0)
    last=now
  }
  assert.equal(showerAt(0).dry,1)
  assert.equal(showerAt(80).dry,0)
  assert.equal(showerAt(pass+50).dry,1)
})

test('it calls the weather and nothing else, once for every change, and gives everything back',()=>{
  const said:[number,number|undefined][]=[],w=new ValleyWeather({weather:(shower,seconds)=>{said.push([shower,seconds])}})
  assert.deepEqual(said,[[0,undefined]])
  assert.deepEqual({...showers},{falling:0,lightning:0,lens:0})
  // What the sky makes of it, as sky-show.ts counts.
  let now=0,aim=0,pace=0,n=0
  for(let i=0;i<(first+round+19)*30;i++) {
    w.update(1/30)
    for(;n<said.length;n++)if(said[n][1]) {aim=said[n][0];pace=1/said[n][1]!}
    now+=Math.sign(aim-now)*Math.min(Math.abs(aim-now),pace/30)
    assert.ok(Math.abs(now-showerAt(w.second).light)<.02,'at '+w.second+': '+now)
  }
  assert.deepEqual(said.map(s=>s[0]),[0,.55,.85,.31,0])
  w.update(10)
  w.dispose()
  assert.deepEqual({...showers},{falling:1,lightning:1,lens:1})
  assert.deepEqual({...aerialUniforms.aerialFront.value},{x:0,y:0,z:0,w:0})
})
