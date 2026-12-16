import assert from 'node:assert/strict'
import test from 'node:test'
import { ceilingDb, clipMarginDb, compressorMakeupDb, db, defaultMusicFader, glueShape, musicFaderGain,
  musicHeadroomDb, musicLiftDb, MusicDuck, softClipCurve } from '../src/mix-bus'

test('the returned makeup matches the gain a DynamicsCompressorNode adds', () => {
  // Offline renders of a 1 kHz sine at -40 dBFS through each shape, in headless Chromium.
  assert.ok(Math.abs(compressorMakeupDb({threshold:-4, knee:0, ratio:20}) - 2.3) < .05)
  assert.ok(Math.abs(compressorMakeupDb(glueShape) - 5.5) < .05)
  assert.ok(Math.abs(compressorMakeupDb({threshold:-10, knee:8, ratio:8}) - 3.6) < .05)
  assert.ok(Math.abs(compressorMakeupDb({threshold:0, knee:0, ratio:4})) < 1e-9)
})

test('the static clip curve is transparent below its knee and tops out under the ceiling', () => {
  const curve = softClipCurve(ceilingDb - clipMarginDb)
  const at = (x:number) => curve[Math.round((x + 1) / 2 * (curve.length - 1))]
  for (const x of [-.5, -.1, 0, .1, .5, .6]) assert.ok(Math.abs(at(x) - x) < 1e-3)
  const top = db(ceilingDb - clipMarginDb)
  for (let i = 1; i < curve.length; i++) {
    assert.ok(curve[i] >= curve[i - 1], 'monotonic')
    assert.ok(Math.abs(curve[i]) <= top + 1e-6)
  }
  assert.ok(curve[curve.length - 1] > db(ceilingDb - clipMarginDb - .3))
  assert.equal(curve[0], -curve[curve.length - 1])
})

test('the music fader is unchanged up to its default and adds only the headroom above it', () => {
  for (const x of [0, .1, .4, defaultMusicFader]) assert.ok(Math.abs(musicFaderGain(x) - x) < 1e-12)
  assert.ok(Math.abs(musicFaderGain(1) - defaultMusicFader * db(musicHeadroomDb)) < 1e-12)
  assert.ok(Math.abs(musicLiftDb(1) - musicHeadroomDb) < 1e-9)
  assert.equal(musicLiftDb(.3), 0)
  let previous = -1
  for (let x = 0; x <= 1; x += .01) {
    assert.ok(musicFaderGain(x) > previous, 'monotonic')
    previous = musicFaderGain(x)
  }
  assert.equal(musicFaderGain(NaN), 0)
  assert.equal(musicFaderGain(3), musicFaderGain(1))
})

function duckRig() {
  const calls:string[] = []
  const gain = {
    cancelAndHoldAtTime(t:number) { calls.push('hold@'+t); return gain },
    cancelScheduledValues(t:number) { calls.push('cancel@'+t); return gain },
    setTargetAtTime(v:number, t:number, k:number) { calls.push(v.toFixed(3)+'@'+t+'/'+k.toFixed(3)); return gain },
  }
  return {calls, duck:new MusicDuck(gain as unknown as AudioParam)}
}

test('a smaller event inside a deeper duck never lifts the music', () => {
  const {calls, duck} = duckRig()
  duck.duck(1, 8, .4, .8)
  assert.deepEqual(calls, ['hold@1', db(-8).toFixed(3)+'@1/0.008', '1.000@1.4/0.200'])
  calls.length = 0
  duck.duck(1.1, 3, .1, .5)
  assert.deepEqual(calls, [], 'shallower and shorter: ignored')
  duck.duck(1.2, 3, .5, .5)
  assert.deepEqual(calls, ['hold@1.2', db(-8).toFixed(3)+'@1.2/0.008', '1.000@1.7/0.200'], 'keeps the depth and release, extends the hold')
  calls.length = 0
  duck.duck(1.3, 20, 0, .5)
  assert.equal(calls[1], db(-12).toFixed(3)+'@1.3/0.008', 'depth is capped')
  calls.length = 0
  duck.duck(9, 2, .1, .4)
  assert.deepEqual(calls, ['hold@9', db(-2).toFixed(3)+'@9/0.008', '1.000@9.1/0.100'], 'long after, a new event sets its own depth')
  calls.length = 0
  for (const bad of [0, -3, NaN]) duck.duck(10, bad, .1, .4)
  assert.deepEqual(calls, [])
})

test('a small event in the release of a big duck keeps the depth still applied', () => {
  const {calls, duck} = duckRig()
  duck.duck(1, 8, .4, 1.4)
  calls.length = 0
  // Debris after a boom: 50 ms into a 1.4 s release.
  const still = duck.applied(1.45)
  assert.ok(still > 6 && still < 8, String(still))
  duck.duck(1.45, 1.5, .1, .5)
  const target = +calls[1].split('@')[0]
  assert.ok(Math.abs(target - db(-still)) < 1e-3, 'no lift: '+calls.join(' '))
  assert.equal(calls[2], '1.000@1.55/0.350', 'the long release is kept')
  assert.ok(duck.applied(20) < .01)
})
