import assert from 'node:assert/strict'
import test from 'node:test'
import { ContactOnset, LandingOnset, heard, impacts, type Impact } from '../src/impact-events'

// The racing foley's own rule, on its audio clock (src/racing-foley.ts).
function foley(envelope:readonly number[], dt:number) {
  let impact = 0, collisionAt = -1, t = 0
  const out:number[] = []
  for (const value of envelope) {
    t += dt
    let hit = 0
    if (value - impact > .055 && t - collisionAt > .14) {
      collisionAt = t
      hit = Math.sqrt(value)
    }
    impact = value
    out.push(hit)
  }
  return out
}

// A race-like envelope: hits set a new peak and decay as Race.impact does.
function envelope(hz:number, hits:readonly [number, number][]) {
  const out:number[] = []
  let impact = 0
  for (let i = 0; i < hz * 3; i++) {
    impact *= Math.exp(-6 / hz)
    for (const [at, size] of hits) if (Math.round(at * hz) === i && size > impact) impact = size
    out.push(impact)
  }
  return out
}

test('contact onset reproduces the audio rule on recorded envelopes', () => {
  const cases:[number, number][][] = [
    [[.2, .5]],
    [[.2, .5], [.25, .9], [.5, .3]],     // a second hit inside the refractory
    [[.1, .06], [.4, .04], [.7, .3]],    // glancing touches below the rise
    [[.3, .2], [.32, .8], [1.2, 1], [1.33, 1]],
  ]
  for (const hz of [30, 60, 120, 240]) for (const hits of cases) {
    const values = envelope(hz, hits)
    const onset = new ContactOnset()
    const ours = values.map(v => onset.step(v, 1 / hz))
    assert.deepEqual(ours, foley(values, 1 / hz), hz + ' Hz ' + JSON.stringify(hits))
  }
  const onset = new ContactOnset()
  assert.equal(onset.step(.5, 1 / 60), Math.sqrt(.5))
  assert.equal(onset.step(.49, 1 / 60), 0, 'decay is not an onset')
  assert.equal(onset.step(.9, 1 / 60), 0, 'refractory')
  assert.equal(onset.step(0, 1 / 60), 0)
  onset.reset()
  assert.equal(onset.step(.3, 1 / 60), Math.sqrt(.3), 'reset clears the last level and the refractory clock')
})

test('landing onset weighs airtime and height and ignores short hops', () => {
  const landing = new LandingOnset()
  const fly = (seconds:number, lift:number, hz = 120) => {
    let out = 0
    for (let i = 0; i < seconds * hz; i++) out = Math.max(out, landing.step(lift, 1 / hz))
    return out
  }
  assert.equal(fly(.2, 2), 0)
  assert.equal(landing.step(0, 1 / 120), 0, 'under 0.25 s is not a landing')
  assert.equal(fly(.6, 1.5), 0)
  const weight = landing.step(.01, 1 / 120)
  assert.ok(Math.abs(weight - (.2 + .22 * 1.5 + .25 * .6)) < 1e-9, String(weight))
  assert.equal(landing.step(0, 1 / 120), 0, 'one event per touchdown')
  fly(2, 6)
  assert.equal(landing.step(0, 1 / 60), 1)
  fly(1, 1)
  landing.reset()
  assert.equal(landing.step(0, 1 / 60), 0, 'reset forgets the flight')
})

test('emit fills one clamped record, in subscription order, and the sound hook sees only audible events', t => {
  t.after(() => {
    impacts.sound = undefined
    impacts.reset()
  })
  impacts.reset()
  impacts.listen(10, 1, 0, 0, 0, 2)
  const seen:string[] = []
  const records:Readonly<Impact>[] = []
  const first = impacts.subscribe(e => {
    seen.push('a:' + e.kind)
    records.push(e)
  })
  const second = impacts.subscribe(e => seen.push('b:' + e.kind + ':' + e.intensity))
  const sounds:[string, number, number, number][] = []
  impacts.sound = (kind, intensity, position) => sounds.push([kind, intensity, position.pan, position.distance])
  impacts.emit({ kind: 'boom', intensity: 4, x: 10, y: 1, z: 5 })
  impacts.emit({ kind: 'crash', intensity: -1, seat: 0, audio: false, cause: 'fence', shake: 3, kick: .25, punch: 3 })
  impacts.emit({ kind: 'landing', intensity: Number.NaN })
  assert.deepEqual(seen, ['a:boom', 'b:boom:1', 'a:crash', 'b:crash:0', 'a:landing', 'b:landing:0'])
  assert.equal(records[0], records[1], 'the record is reused')
  assert.deepEqual(sounds, [['boom', 1, 1, 5], ['landing', 0, 0, 0]])
  const e = records[2]
  assert.deepEqual({ ...e }, { kind: 'landing', intensity: 0, x: 10, y: 1, z: 0, cause: 'solid', seat: -1,
    audio: true, shake: 0, kick: 0, punch: 0, delay: 0 })
  first()
  impacts.emit({ kind: 'crash', intensity: .5, seat: 1, shake: 3, kick: .25, punch: 3, cause: 'steel' })
  assert.equal(seen.at(-1), 'b:crash:0.5')
  assert.equal(seen.length, 7)
  second()
  impacts.emit({ kind: 'crash', intensity: .5 })
  assert.equal(seen.length, 7)
})

test('explicit seat fields pass through and a nested emit keeps the outer record', t => {
  t.after(() => impacts.reset())
  const log:string[] = []
  let shake = 0, kick = 0, punch = 0
  const off = [
    impacts.subscribe(e => {
      if (e.cause === 'break') impacts.emit({ kind: 'boom', intensity: .4, cause: 'blast' })
      log.push(e.cause)
    }),
    impacts.subscribe(e => {
      if (e.cause === 'break') ({ shake, kick, punch } = e)
    }),
  ]
  impacts.emit({ kind: 'crash', intensity: .7, cause: 'break', seat: 0, shake: .5, kick: .25, punch: 3 })
  assert.deepEqual(log, ['blast', 'break'])
  assert.deepEqual([shake, kick, punch], [.5, .25, 3])
  for (const unsubscribe of off) unsubscribe()
})

test('pan follows the listener right vector and distance is in metres', () => {
  impacts.reset()
  const out = { pan: 0, distance: 0 }
  assert.deepEqual(heard(0, 0, 0, out), { pan: 0, distance: 0 })
  impacts.listen(1, 2, 3, 0, 0, -4)
  assert.deepEqual(heard(1, 2, -1, out), { pan: 1, distance: 4 })
  heard(4, 6, 3, out)
  assert.equal(out.distance, 5)
  assert.equal(out.pan, 0)
  impacts.reset()
})

test('emit does not allocate after the first event', () => {
  const off = impacts.subscribe(() => {})
  const event = { kind: 'crash' as const, intensity: .5, seat: 0 }
  impacts.emit(event)
  const record:Readonly<Impact>[] = []
  const peek = impacts.subscribe(e => record.push(e))
  for (let i = 0; i < 5; i++) impacts.emit(event)
  assert.equal(new Set(record).size, 1)
  peek()
  off()
})
