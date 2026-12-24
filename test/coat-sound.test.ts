import test from 'node:test'
import assert from 'node:assert/strict'
import { WashSound } from '../src/coat-sound'

/** A desk that keeps what was made on it: every tone that was started, every gain and where it was told to go. */
function desk() {
  const tones: { type: string, freq: number[], hz(): number }[] = [], gains: { value: number, goal: number }[] = [], started: string[] = []
  const param = (value: number, seen?: number[]) => { const p = { value, goal: value, setTargetAtTime(v: number) { p.goal = v; seen?.push(v) }, setValueAtTime(v: number) { p.value = v; seen?.push(v) }, linearRampToValueAtTime(v: number) { seen?.push(v) }, exponentialRampToValueAtTime(v: number) { seen?.push(v) } }; return p }
  const node = (what: string) => { const n = { connect: (to: unknown) => to, disconnect() {}, start() { started.push(what) }, stop() {} }; return n }
  const ctx = { sampleRate: 8000, currentTime: 0,
    createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createGain: () => { const gain = param(1); gains.push(gain); return { ...node('gain'), gain } },
    createBiquadFilter: () => ({ ...node('filter'), type: '', frequency: param(350), Q: param(1) }),
    createWaveShaper: () => ({ ...node('shaper'), curve: null }),
    createBufferSource: () => ({ ...node('noise'), buffer: null, loop: false, playbackRate: param(1) }),
    createOscillator: () => { const freq: number[] = [], frequency = param(440, freq), tone = { type: 'sine', freq, hz: () => frequency.value }; tones.push(tone); return Object.assign(node('tone'), { frequency, get type() { return tone.type }, set type(v: string) { tone.type = v } }) },
  }
  return { ctx, tones, gains, started }
}
const still = { jet: 0, wall: 0, dirt: 0, foam: 0, tin: 0 }

test('washing holds no tone: the pump does not hum and the windows do not sing', () => {
  const { ctx, tones, gains, started } = desk(), sound = new WashSound(ctx as unknown as BaseAudioContext, {} as AudioNode)
  for (let i = 0; i < 120; i++) { ctx.currentTime = i / 60; sound.update({ ...still, squeak: 1, pump: 1 }) }
  assert.equal(tones.length, 0)
  assert.ok(!started.includes('tone'))
  // The first gain is the way out; everything behind it is shut.
  assert.ok(gains.slice(1).every(g => g.goal === 0))
})
test('what is done answers with two soft notes at one pitch, and several together are one', () => {
  const { ctx, tones } = desk(), sound = new WashSound(ctx as unknown as BaseAudioContext, {} as AudioNode)
  ctx.currentTime = 5
  sound.hit('ding'); sound.hit('ding', 1, 1.2)
  assert.equal(tones.length, 2)
  ctx.currentTime = 6.6
  sound.hit('ding', 1, .6)
  assert.equal(tones.length, 4)
  const hz = tones.map(t => t.hz())
  assert.deepEqual(hz.slice(2), hz.slice(0, 2))
  assert.ok(Math.abs(12 * Math.log2(hz[1] / hz[0]) - 5) < .1, 'a fourth')
  for (const { freq } of tones) assert.ok(freq.length === 0 || Math.max(...freq) / Math.min(...freq) < 1.01, 'it does not glide')
})
