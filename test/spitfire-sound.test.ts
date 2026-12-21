import test from 'node:test'
import assert from 'node:assert/strict'
import { Merlin, EngineMemory, merlinRpm } from '../src/spitfire-sound'
import type { Frame, Rig } from '../src/flight-sound'

// A stand-in for the Web Audio graph: every parameter records what it was asked.
class Param {
  value = 0
  readonly calls: [string, number, number][] = []
  setValueAtTime(v: number, t: number) { this.calls.push(['set', v, t]); this.value = v; return this }
  setTargetAtTime(v: number, t: number) { this.calls.push(['target', v, t]); this.value = v; return this }
  linearRampToValueAtTime(v: number, t: number) { this.calls.push(['ramp', v, t]); return this }
}
const node = () => ({gain: new Param(), frequency: new Param(), detune: new Param(), pan: new Param(), Q: new Param(), connect() { return this }})
function fakeRig() {
  const hits: {gain: Param, pan: Param}[] = []
  const rig = {
    a: node(), b: node(), out: node(),
    gain: () => node(), scale: () => node(), pan: () => node(), band: () => node(), osc: () => node(), pulse: () => node(), drive: () => node(),
    hit: () => { const h = {gain: new Param(), pan: new Param()}; hits.push(h); return h },
  }
  return {rig: rig as unknown as Rig, hits}
}
let clock = 0
const frame = (power: number, extra: Partial<Frame> = {}): Frame => ({t: clock += 1 / 60, dt: 1 / 60, first: false, pace: .5, power, load: power,
  boost: 0, rising: false, settle: 1, wander: 0, gust: .5, ...extra})
const strikes = (hits: {gain: Param}[]) => hits.reduce((n, h) => n + h.gain.calls.filter(c => c[0] === 'ramp').length, 0)

test('rpm: idle 650, full power 2,650, boost 3,000; firing rpm / 10 and blade pass rpm x .028', () => {
  assert.equal(merlinRpm(0, 0), 650)
  assert.equal(merlinRpm(1, 0), 2650)
  assert.equal(merlinRpm(1, 1), 3000)
  assert.ok(Math.abs(3000 / 10 - 300) < 1e-9 && Math.abs(3000 * .028 - 84) < 1e-9)
})

test('the Merlin is silent until start, runs through the start sequence, and runs down on stop', () => {
  const {rig, hits} = fakeRig()
  const m = new Merlin(rig)
  for (let i = 0; i < 30; i++) m.update(frame(0))
  assert.equal(m.state, 'off')
  assert.ok(m.rpm < 1, 'no engine while Bettý speaks')
  m.cue('start', clock)
  m.update(frame(0))
  assert.equal(m.state, 'starting')
  assert.equal(strikes(hits), 3, 'the cartridge and two coughs')
  for (let i = 0; i < 100; i++) m.update(frame(0))
  assert.equal(m.state, 'running')
  for (let i = 0; i < 120; i++) m.update(frame(.8))
  assert.ok(Math.abs(m.rpm - merlinRpm(.8, 0)) < 20)
  m.cue('stop', clock)
  for (let i = 0; i < 120; i++) m.update(frame(0))
  assert.equal(m.state, 'off')
  assert.ok(m.rpm < 30)
})

test('run snaps to a running engine without the start sequence; mechanical cues strike once each', () => {
  const {rig, hits} = fakeRig()
  const m = new Merlin(rig)
  m.cue('run', clock)
  m.update(frame(.85))
  assert.equal(m.state, 'running')
  assert.equal(strikes(hits), 0)
  assert.ok(m.rpm > 2000)
  for (const cue of ['gear', 'flaps', 'canopy', 'touchdown']) m.cue(cue, clock)
  m.update(frame(.85))
  assert.equal(strikes(hits), 2 + 2 + 1 + 2)
})

test('the engine memory survives a voice rebuild: start and run set it, stop and a new mission clear it', () => {
  const memory = new EngineMemory()
  memory.note('gear')
  assert.equal(memory.running, false)
  memory.note('start')
  assert.equal(memory.running, true)
  memory.note('stop')
  assert.equal(memory.running, false)
  memory.note('run')
  memory.reset()
  assert.equal(memory.running, false)
})
