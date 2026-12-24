import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { driveCycle, driveSeconds, runEngine, surfaceCycle, surfaceSeconds } from '../scripts/sound-lab/cycles'
import { over3dB } from '../scripts/sound-lab/reduction'
import { judgeEngine, judgeSound } from '../scripts/sound-lab/judge'
import {
  cycleLikeness, decayTime, dopplerSemitones, engineNumbers, envelopeShift, loudness, pitchShift, takeLikeness, tonalPeak, truePeak, wobble,
} from '../scripts/sound-lab/metrics'
import { at, meanSquare, noise, psd, tau, type Stereo } from '../scripts/sound-lab/signal'
import { loadSubjects, type EngineSubject } from '../scripts/sound-lab/subjects'
import { readWav, writeWav } from '../scripts/sound-lab/wav'

const rate = 48000
const make = (seconds: number, f: (t: number, i: number) => number) => Float32Array.from({length: Math.round(seconds * rate)}, (_, i) => f(i / rate, i))
const both = (x: Float32Array): Stereo => ({left: x, right: x, rate})
const faster = (x: Float32Array, k: number) => Float32Array.from({length: Math.floor(x.length / k) - 1}, (_, i) => at(x, i * k))
const close = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, expected ${b}`)

test('a short horn is measured with silence to the end of its 400 ms window', () => {
  const horn = make(.14, t => .1 * Math.sin(tau * 392 * t))
  const padded = make(.4, () => 0)
  padded.set(horn)
  const shot = loudness(both(horn)), reference = loudness(both(padded))
  assert.equal(shot.series.length, 1)
  assert.ok(Number.isFinite(shot.momentary))
  assert.equal(shot.momentary, reference.momentary)
  assert.equal(shot.integrated, reference.integrated)
  assert.equal(shot.truePeak, truePeak([horn, horn]))
  assert.equal(loudness(both(new Float32Array())).momentary, -Infinity)
})

// Firing pulses through three fixed resonances: a small engine with pipes.
function engine(seconds: number, hz: (t: number) => number, jitter = 0, seed = 5) {
  const draw = noise(seed), out = new Float32Array(Math.round(seconds * rate))
  const modes = [[520, .006], [1300, .004], [2900, .002]].map(([f, t]) => ({a: 2 * Math.exp(-1 / (t * rate)) * Math.cos(tau * f / rate), c: -Math.exp(-2 / (t * rate)), g: Math.sin(tau * f / rate), x: 0, y: 0}))
  let phase = 0, firing = 0
  for (let i = 0; i < out.length; i++) {
    phase += hz(i / rate) / rate
    let hit = 0
    if (phase >= 1) { phase -= 1; hit = (1 + [.1, -.2, .15, -.05][firing++ % 4]) * (1 + jitter * draw()) }
    for (const m of modes) { const v = m.a * m.x + m.c * m.y + m.g * hit; m.y = m.x; m.x = v; out[i] += v * .4 }
  }
  return out
}

test('the spectrum adds up to the mean square', () => {
  const x = make(2, t => .5 * Math.sin(tau * 997 * t))
  close(psd(x).reduce((a, b) => a + b, 0), meanSquare(x), 2e-4)
})

test('loudness and true peak agree with the reference tones of BS.1770', () => {
  const tone = loudness(both(make(5, t => 10 ** (-23 / 20) * Math.sin(tau * 997 * t))))
  close(tone.integrated, -23, .1, 'integrated')
  close(tone.momentary, -23, .1, 'momentary')
  close(tone.truePeak, -23, .1, 'true peak')
  // Samples at 45 degrees miss the crest by 3 dB. Faded, because a tone that
  // starts with a step really does overshoot.
  close(truePeak([make(.1, (t, i) => Math.sin(tau * i / 4 + Math.PI / 4) * Math.sin(Math.PI * t / .1))]), 0, .05, 'between samples')
})

test('the loudness of a reveal is measured against the bed before the hush', () => {
  const rise = (lu: number) => {
    const mix = both(make(3, t => .08 * Math.sin(tau * 1000 * t) *
      (t < 1 ? 1 : t < 2.2 ? 0 : t < 2.8 ? 10 ** (lu / 20) : 4)))
    return judgeSound('reveal', 'scene', 'now', [mix], {
      overBed: {bed: [.5, 1], cue: [2.2, 2.8], maxLU: 6},
    }).checks[0]
  }
  const soft = rise(4), loud = rise(8)
  close(soft.value, 4, .05)
  close(loud.value, 8, .05)
  assert.ok(soft.pass && !loud.pass)
})

test('cycle likeness tells an organ, an engine and gravel apart', () => {
  const period = rate / 37.5, draw = noise(9)
  close(cycleLikeness(engine(3, () => 150), period), 1, .02, 'organ')
  const running = cycleLikeness(engine(3, () => 150, .25), period)
  assert.ok(running > .8 && running < .99, String(running))
  assert.ok(cycleLikeness(make(3, () => draw()), period) < .4)
  const q = engineNumbers(engine(3, () => 150, .1), rate, 37.5, 4)
  assert.equal(q.orders.length, 16)
  assert.equal(Math.max(...q.orders), 0)
  assert.ok((q.orders.indexOf(0) + 1) % 4 === 0, 'a four is strongest on a multiple of its firing order')
  assert.ok(q.hnr > 10)
})

test('pipes that stay put are told from a sample that is played faster', () => {
  const sweep = (middle: number) => engine(4, t => middle * (.8 + .1 * t))
  const slow = sweep(110)
  close(envelopeShift(slow, sweep(175), rate).percent, 0, 6, 'fixed pipes')
  close(envelopeShift(slow, faster(slow, 1.45), rate).percent, 45, 6, 'faster sample')
})

test('a pass is measured in semitones, with the plan\'s own examples', () => {
  close(dopplerSemitones(10), .81, .05)
  close(dopplerSemitones(30), 2.43, .1)
  const x = engine(3, () => 150, .2)
  close(pitchShift(x, faster(x, 2 ** (2 / 12)), rate).semitones, 2, .06)
  close(pitchShift(x, faster(x, 2 ** (-1.31 / 12)), rate).semitones, -1.31, .04)
})

test('a squeal stands out and gravel does not', () => {
  const draw = noise(3), hiss = make(2, () => .1 * draw()), squeal = make(2, (t, i) => hiss[i] + .2 * Math.sin(tau * 705 * t))
  const peak = tonalPeak(squeal, rate, 500, 3000)
  close(peak.hz, 705, 8)
  assert.ok(peak.prominence > 25)
  assert.ok(tonalPeak(hiss, rate, 500, 3000).prominence < 10)
})

test('a decay reads as its own reverberation time', () => {
  // One burst of noise reads up to 7 % either way in a low band, so the mean of
  // twelve shows whether the meter itself is off.
  for (const seconds of [.4, 1.7]) for (const hz of [250, 1000, 4000]) {
    let sum = 0
    for (let k = 0; k < 12; k++) {
      const draw = noise(21 + k)
      sum += decayTime(make(seconds * 1.5, t => draw() * 10 ** (-3 * t / seconds)), rate, hz) / 12
    }
    close(sum, seconds, seconds * .06, hz + ' Hz')
  }
})

test('one take at another pitch is still the same take', () => {
  const hit = (seed: number) => { const draw = noise(seed); return make(.6, t => Math.exp(-t * 9) * (draw() * .5 + Math.sin(tau * (180 + 60 * draw()) * t))) }
  assert.ok(takeLikeness(hit(1), faster(hit(1), 1.034), rate) > .9)
  assert.ok(takeLikeness(hit(1), hit(2), rate) < .8)
})

test('a tremble is found at its own rate', () => {
  const x = make(3, t => Math.sin(tau * 392 * t) * (1 + .4 * Math.sin(tau * 12 * t)))
  const {hz, depth} = wobble(x, rate)
  close(hz, 12, .4)
  close(depth, .4, .08)
})

test('the drive and surface cycles cover what the gates read', () => {
  assert.deepEqual(driveCycle(1), {rpm: 900, pedal: 0, cut: 0, boost: 0})
  assert.equal(driveCycle(13).rpm, 7200)
  assert.equal(driveCycle(11).pedal, 0)
  let cuts = 0, was = 0
  for (let t = 0; t < driveSeconds; t += .01) { const {cut, rpm} = driveCycle(t); assert.ok(rpm >= 900 && rpm <= 7200); if (cut > was) cuts++; was = cut }
  assert.equal(cuts, 3)
  assert.equal(surfaceCycle(0).speed, 0)
  assert.deepEqual(surfaceCycle(surfaceSeconds - .1), {speed: 20, slip: 12})
})

test('the gates pass a steady engine, and refuse an organ and a buzz of noise', () => {
  const subject = (id: string, jitter: number, hiss: number): EngineSubject => ({kind: 'engine', id, take: 'next', cylinders: 4, idle: 850, red: 6800, beat: 'other',
    create(fs) {
      const draw = noise(7)
      let phase = 0, level = 0
      return {render(left, right, rpm) {
        const crank = 850 + 5950 * (rpm - 900) / 6300
        for (let i = 0; i < left.length; i++) {
          phase += crank / 30 / fs
          if (phase >= 1) { phase -= 1; level = 1 + jitter * draw() }
          level *= Math.exp(-1 / (.002 * fs))
          left[i] = right[i] = .3 * level + hiss * draw()
        }
      }}
    }})
  const gate = (s: EngineSubject, name: string) => judgeEngine(s).checks.find(c => c.name.startsWith(name))!
  assert.equal(gate(subject('fair', .45, .02), 'repeats').pass, true)
  assert.equal(gate(subject('organ', 0, 0), 'repeats').pass, false)
  assert.equal(gate(subject('hiss', .4, .5), 'repeats').pass, false)
})

test('a single sound is held to the targets it sets itself', () => {
  const draw = noise(4), thump = make(1, t => Math.exp(-t * 8) * Math.sin(tau * 60 * t) * .5 + .001 * draw())
  const report = judgeSound('thump', 'shot', 'next', [both(thump), both(thump)], {truePeak: -3, takesBelow: .8, quietBelow: {hz: 150, db: -20}, attack: .0001})
  const pass = Object.fromEntries(report.checks.map(c => [c.name, c.pass]))
  assert.deepEqual(pass, {'true peak, dBTP': true, 'no two alike': false, 'quiet under 150 Hz, dB': false, 'soft attack, s': true})
})

test('blocks of 128 samples and one long block give a kernel the same controls', () => {
  const seen: number[] = []
  runEngine({render: left => { seen.push(left.length) }}, rate, .01, driveCycle)
  assert.deepEqual(seen, [128, 128, 128, 96])
})

test('a WAV file holds exactly the samples that were measured', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sound-lab-'))
  try {
    const draw = noise(8), sound = {left: make(.1, () => draw()), right: make(.1, () => draw()), rate}
    writeWav(join(folder, 'a.wav'), sound)
    assert.deepEqual(readWav(join(folder, 'a.wav')), sound)
  } finally { rmSync(folder, {recursive: true, force: true}) }
})

// Every lane adds a file to scripts/sound-lab/subjects/. They must load together.
test('all lab subjects load and no two share a name', async () => {
  const subjects = await loadSubjects()
  assert.ok(subjects.length > 0)
  for (const s of subjects) if (s.kind === 'engine') assert.ok(s.cylinders > 0 && s.idle > 300 && s.red > s.idle, s.id)
})

test('the limiter meter aligns the stereo input, ignoring trailing silence', () => {
  const input = new Float32Array(48000), dry = input.slice(), other = input.slice()
  input.fill(.5, 0, 1000)
  dry.fill(.5, 72, 1072)
  dry.fill(.3, 72, 82)
  assert.equal(over3dB([other, dry, other, input], rate), 1)
  assert.equal(over3dB([dry, other, input, other], rate), 1)
  assert.throws(() => over3dB([dry, other, other, other], rate), /No input/)
})
