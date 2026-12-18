import { strict as assert } from 'node:assert'
import test from 'node:test'
import { reelLength, reelPosition, reelSpeeds, reelStrip, reelTicks, revealTime, slam, slamFloor } from '../src/item-reveal'

test('the reel is monotone, crosses ten at the settle and lands on eleven at the stamp',()=>{
  assert.equal(revealTime,1.5)
  let last=-1
  for(let t=-.1;t<=2;t+=1/240){
    const p=reelPosition(t)
    assert.ok(p>=last-1e-12,String(t))
    last=p
  }
  assert.equal(reelPosition(0),0)
  assert.ok(Math.abs(reelPosition(1.15)-10)<1e-9)
  assert.equal(reelPosition(1.5),11)
  assert.equal(reelPosition(9),11)
  assert.ok(reelSpeeds.start>18 && reelSpeeds.start<23)
  assert.ok(Math.abs(reelSpeeds.end-3)<1e-6)
})

test('reel ticks are eleven increasing crossings of the strip',()=>{
  const ticks=reelTicks()
  assert.equal(ticks.length,11)
  for(let i=0;i<ticks.length;i++){
    if(i)assert.ok(ticks[i]>ticks[i-1])
    assert.ok(Math.abs(reelPosition(ticks[i])-(i+1))<1e-6,String(i))
  }
  assert.equal(ticks.at(-1),revealTime)
})

test('a slam never leaves a draw under 0.4 s and never lengthens it',()=>{
  for(let rolling=revealTime;rolling>0;rolling-=.01){
    const left=slam(rolling)
    const elapsed=revealTime-rolling
    assert.ok(left<=rolling+1e-12)
    assert.ok(elapsed+left>=slamFloor-1e-9 || left===rolling)
    assert.ok(left<=Math.max(.25,slamFloor-elapsed)+1e-12)
  }
  assert.ok(Math.abs(slam(1.45)-.35)<1e-9)
  assert.equal(slam(1),.25)
  assert.equal(slam(.1),.1)
})

test('the same event and seat give the same strip, ending on the result after a tease',()=>{
  const eligible=['bazooka','homing','mine','shield','turbo'] as const
  for(let id=1;id<300;id++)for(const seat of [0,3,11]){
    const result=eligible[id%eligible.length]
    const strip=reelStrip(id,seat,eligible,result)
    assert.deepEqual(reelStrip(id,seat,[...eligible],result),strip)
    assert.equal(strip.length,reelLength)
    assert.equal(strip[11],result)
    assert.notEqual(strip[10],result)
    for(const kind of strip)assert.ok(eligible.includes(kind))
  }
  assert.notDeepEqual(reelStrip(1,0,eligible,'mine'),reelStrip(2,0,eligible,'mine'))
  // A fixed prize outside the eligible list still ends the strip.
  assert.equal(reelStrip(5,0,['turbo'],'shield').at(-1),'shield')
  assert.deepEqual(reelStrip(5,0,[],'shield'),Array(12).fill('shield'))
})
