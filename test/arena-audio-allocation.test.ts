import assert from 'node:assert/strict'
import test from 'node:test'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { ArenaAudio, ArenaEventDigest, type ArenaListener } from '../src/arena-audio'

// Its own file, so the measurement runs in a fresh process (method:
// camera-trauma-allocation.test.ts). The town's sound path runs every frame:
// fold the frame's events, then hear what they make.
test('the town sound path allocates nothing on a quiet frame and only call arguments per event', () => {
  setFlagsFromString('--expose_gc')
  const gc = runInNewContext('gc') as () => void
  // Doubles live in a typed array: a captured number would box on every write.
  const state = new Float64Array(2)
  const audio = new ArenaAudio((_kind, intensity, position) => { state[0] += intensity + position.pan }, (_k, level) => { state[0] += level })
  const digest = new ArenaEventDigest()
  const listener:ArenaListener = { x:0, z:0, azimuth:0 }
  const quiet = (i:number) => {
    state[1] += 1 / 60
    listener.x = Math.sin(i * .01) * 10
    digest.reset()
    for (let s = 0; s < digest.stackCount; s++) audio.hear('topple', 1, 1, digest.stackUnits[s], state[1], listener)
  }
  const busy = (i:number) => {
    const time = state[1] += 1 / 60
    digest.reset()
    digest.break('touch', 4, 3, 2, true)
    digest.tower(2, i % 2 === 0)
    digest.break('topple', 2, 0, 0, false)
    const { crates } = digest
    audio.hear('break', crates.x / crates.n, crates.z / crates.n, crates.n, time, listener, crates.own)
    for (let s = 0; s < digest.stackCount; s++) audio.hear('topple', 1, 1, digest.stackUnits[s], time, listener, digest.stackOwn[s] === 1)
  }
  const measure = (frame:(i:number) => void) => {
    for (let i = 0; i < 300000; i++) frame(i)
    let quietest = Infinity
    for (let window = 0; window < 5; window++) {
      gc()
      const before = process.memoryUsage().heapUsed
      for (let i = 0; i < 20000; i++) frame(i)
      quietest = Math.min(quietest, process.memoryUsage().heapUsed - before)
    }
    return quietest
  }
  // One small object a frame would add about 0.5 MB to a window.
  const still = measure(quiet)
  assert.ok(still < 64 * 1024, 'quiet frames: ' + still)
  // With events, only the double arguments handed to the bus callbacks box
  // (three per heard event here); the digest, caps and cue allocate nothing.
  const loud = measure(busy)
  assert.ok(loud / 20000 / 2 <= 64, 'per heard event: ' + (loud / 40000).toFixed(1) + ' B')
  assert.ok(Number.isFinite(state[0]))
})
