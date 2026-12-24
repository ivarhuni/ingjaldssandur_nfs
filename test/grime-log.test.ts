import assert from 'node:assert/strict'
import test from 'node:test'
import { dirtOf, dustLoad, dustOf, fordWash, gatherDust, type Dirt } from '../src/grime-log'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'

const empty = (): Dirt => ({ dust: 0, left: 0, right: 0, tail: 0 })
const airport = racingTracks.find(t => t.id === 'airport')!

test('the odometer keeps a clean start, an uninterrupted second lap and a clean retry', () => {
  const lap = tracks[0].length
  assert.equal(dustLoad(-17),0)
  assert.equal(dustLoad(0),0)
  const probes = [68,lap - 1,lap,lap + 1,2 * lap,road624.length].sort((a,b) => a - b)
  const samples = probes.map(dustLoad)
  assert.ok(samples[0] > 0 && samples[0] < .1)
  for (let i = 1; i < samples.length; i++) assert.ok(samples[i] > samples[i - 1])
  assert.ok(dustLoad(lap + 1) - dustLoad(lap - 1) < .001)
  assert.ok(samples.at(-1)! < 1)
  assert.equal(dustLoad(-4),0)
})

test('the same metres leave the same dirt, whatever was looked at before, for every seat', () => {
  for (const track of racingTracks) for (let seat = 0; seat < 12; seat++) {
    const ahead: Dirt[] = []
    for (let d = -17; d < 3 * track.length; d += 173) ahead.push({ ...dirtOf(track,{ distance: d },seat,empty()) })
    // Backwards, as a retry and a replay come upon them.
    for (let i = ahead.length - 1; i >= 0; i--) assert.deepEqual(dirtOf(track,{ distance: -17 + 173 * i },seat,empty()),ahead[i])
    for (const { dust, left, right, tail } of ahead) for (const v of [dust,left,right,tail]) assert.ok(v >= 0 && v <= 1,track.id)
    assert.deepEqual(ahead[0],empty())
    if (track.id === 'airport') for (const d of ahead) assert.deepEqual(d,empty())
  }
})

test('a grid gets dirty at its own pace, and only the player shows what the player drove through', () => {
  const track = racingTracks.find(t => t.id === 'brekka')!
  const dust = Array.from({ length: 12 },(_,seat) => dirtOf(track,{ distance: 900 },seat,empty()).dust)
  assert.ok(new Set(dust.map(v => v.toFixed(3))).size > 9)
  assert.ok(Math.max(...dust) - Math.min(...dust) > .12 && Math.min(...dust) > .3)
  const mine = dirtOf(track,{ distance: 1500, filmLeft: .7, filmRight: .2 },0,empty())
  assert.deepEqual([mine.left,mine.right,mine.tail],[.7,.2,.7])
})

test('a ford rinses a car and the road covers it again, but only once it has been there', () => {
  const track = racingTracks.find(t => raceStunts(t).fords.length > 0)!
  const [{ start, end }] = raceStunts(track).fords
  if (raceStunts(track).fords.length === 1) assert.equal(fordWash(track,start - 5),0)
  assert.ok(Math.abs(fordWash(track,end) - 1) < 1e-9)
  assert.ok(fordWash(track,end + 300) < fordWash(track,end + 30))
  assert.ok(fordWash(track,track.length + end) > .99)
  const before = dirtOf(track,{ distance: start + track.length - 1 },0,empty()).dust, after = dirtOf(track,{ distance: end + track.length },0,empty()).dust
  assert.ok(after < .5 * before)
  // No jump at the water's edge.
  assert.ok(Math.abs(dirtOf(track,{ distance: start + track.length },0,empty()).dust - before) < .02)
})

test('whoever follows a car or drives on the verge gathers more, by the metre and not by the picture', () => {
  const track = racingTracks.find(t => t.id === 'brekka')!
  const ahead = { distance: 112, lateral: 0, speed: 40 }
  assert.ok(dustOf(ahead,100,0) > .6)
  for (const [d,x] of [[70,0],[111,0],[120,0],[100,5]]) assert.ok(dustOf(ahead,d,x) < .1)
  assert.equal(dustOf({ ...ahead, speed: 0 },100,0),0)
  const one = { distance: 100, lateral: 0, speed: 40, wake: undefined as number | undefined }, many = { ...one }, alone = { ...one }, field = { ...one, lateral: track.width }
  gatherDust(track,[ahead,one],one,10)
  for (let i = 0; i < 40; i++) gatherDust(track,[ahead,many],many,.25)
  gatherDust(track,[alone],alone,10)
  gatherDust(track,[field],field,10)
  assert.ok(one.wake! > 5 && Math.abs(one.wake! - many.wake!) < 1e-9)
  assert.equal(alone.wake,undefined)
  assert.equal(field.wake,10)
  assert.ok(dirtOf(track,{ distance: 600, wake: 400 },0,empty()).dust > dirtOf(track,{ distance: 600 },0,empty()).dust + .1)
  assert.deepEqual(dirtOf(airport,{ distance: 600, wake: 400 },0,empty()),empty())
})
