// Renders a subject, measures it and holds it against the gates of the v1.5.0
// sound plan, section 15. A gate stops a regression. It does not prove that a
// sound is good.
import { driveCycle, driveSeconds, runEngine, surfaceCycle, surfaceSeconds, surfaceSteps, type Controls } from './cycles'
import { character } from './character'
import { decayTime, dopplerSemitones, engineNumbers, envelopeShift, loudness, octaves, pitchShift, takeLikeness, tonalPeak } from './metrics'
import { band, db, mono, peakOf, psd, round, type Stereo } from './signal'
import type { EngineSubject, Expect, ShotSubject, Subject, SurfaceSubject } from './subjects'

export const labRate = 48000
export interface Check { name: string; value: number; low?: number; high?: number; pass: boolean }
export interface Report {
  kind: string; id: string; take: string
  numbers: Record<string, number | number[]>
  checks: Check[]
  sound: Stereo
}

function check(name: string, value: number, low?: number, high?: number, digits = 2): Check {
  return {name, value: round(value, digits), low, high,
    pass: Number.isFinite(value) && (low === undefined || value >= low) && (high === undefined || value <= high)}
}

export function judgeEngine(s: EngineSubject, rate = labRate): Report {
  const steady = (rpm: number, pedal: number) => {
    const {left} = runEngine(s.create(rate), rate, 5, () => ({rpm, pedal, cut: 0, boost: 0}))
    const crank = s.idle + (s.red - s.idle) * (rpm - 900) / 6300
    return engineNumbers(left.subarray(rate), rate, crank / (s.twoStroke ? 60 : 120), s.cylinders)
  }
  const sweep = (middle: number) => runEngine(s.create(rate), rate, 5, (t): Controls =>
    ({rpm: 900 + 6300 * Math.min(1, middle - .2 + .4 * t / 5), pedal: 1, cut: 0, boost: 0})).left.subarray(rate / 4)
  const full = steady(4500, 1), overrun = steady(4500, 0), idle = steady(900, 0)
  const pipes = envelopeShift(sweep(.5), sweep(.85), rate)
  const sound = runEngine(s.create(rate), rate, driveSeconds, driveCycle), drive = loudness(sound)
  const n = s.cylinders, strongest = full.orders.indexOf(0) + 1
  const odd = Math.max(full.orders[1], full.orders[5])
  const checks = [
    // 23 December: an engine that stands far out of its own noise is a siren. The gates
    // that asked for clean orders and bright air now ask for a low, breathing machine.
    check('repeats like a machine', full.cycle, .4, .97),
    check('idle has a pattern', idle.cycle, .6),
    check('orders stand out, dB', full.hnr, s.twoStroke ? 0 : 3),
    check('load opens it up, ratio', full.centroid / overrun.centroid, 1.1),
    check('pedal has range, dB', full.rms - overrun.rms, 5, 18),
    check('no hiss, dB', full.air, undefined, -26),
    check('strongest order, firings', strongest / n, 1, 4),
    check('not a buzz, crest dB', full.crest, 9, s.diesel ? 21 : 16),
    check('pipes stay put, %', Math.abs(pipes.percent), 0, 25),
    check('drive cycle, LUFS', drive.integrated, -17, -15),
    check('drive cycle, dBTP', drive.truePeak, undefined, -3),
  ]
  const order = checks.find(c => c.name.startsWith('strongest'))!
  // The burble of a boxer is half its firing order.
  if (s.beat === 'boxer') { order.low = .5; order.pass = strongest / n >= .5 && strongest / n <= 4 }
  else order.pass &&= Number.isInteger(strongest / n)
  if (s.beat === 'vee') {
    // Two unequal gaps have no order that repeats with every firing alone.
    checks.splice(checks.indexOf(order), 1, check('a gallop, order 1 or 3 of the cycle, dB', Math.max(full.orders[0], full.orders[2]), -3))
  }
  const sung = character(s.create, rpm => s.idle + (s.red - s.idle) * (rpm - 900) / 6300, !!s.twoStroke, n, rate)
  checks.push(
    check('climbs from a third to the red line, LU', sung.climb, 3, 13),
    check('brighter at the red line, ratio', sung.opens, 1.05),
    check('stands in both ears, dB', sung.width, -12, -3.5),
  )
  if (s.beat === 'boxer') checks.push(check('boxer orders 1 and 3, dB', odd, -6))
  if (s.beat === 'even-four') checks.push(check('no boxer orders, dB', odd, undefined, -8))
  return {kind: s.kind, id: s.id, take: s.take, checks, sound, numbers: {
    centroid: Math.round(full.centroid), cycle: round(full.cycle, 2), hnr: round(full.hnr), air: round(full.air),
    range: round(full.rms - overrun.rms), idleCycle: round(idle.cycle, 2), crest: round(full.crest),
    opens: round(full.centroid / overrun.centroid, 2), pipes: round(pipes.percent), lufs: round(drive.integrated),
    truePeak: round(drive.truePeak), octaves: full.octaves.map(o => round(o)), orders: full.orders.map(o => round(o, 0)),
  }}
}

// The steps of the surface cycle, from a recording of the whole cycle.
export function surfaceNumbers(sound: Stereo) {
  const x = mono(sound)
  return surfaceSteps.map(({speed, slip, from, to}) => {
    // The first 400 ms belong to the change.
    const cut = (y: Float32Array) => y.subarray(Math.round((from + .4) * sound.rate), Math.round(to * sound.rate))
    const part = cut(x), power = psd(part, 8192)
    let weighted = 0, whole = 0
    for (let k = 1; k < power.length; k++) { weighted += power[k] * k * sound.rate / (2 * power.length); whole += power[k] }
    const tone = tonalPeak(part, sound.rate, 500, 3000)
    return {speed, slip, lufs: round(loudness({left: cut(sound.left), right: cut(sound.right), rate: sound.rate}).momentary),
      centroid: Math.round(weighted / Math.max(1e-20, whole)), tone: Math.round(tone.hz), prominence: round(tone.prominence),
      octaves: octaves(power, sound.rate).map(o => round(o))}
  })
}

export function surfaceChecks(steps: ReturnType<typeof surfaceNumbers>, squeals: SurfaceSubject['squeals']) {
  const slide = steps.find(s => s.slip === 4)!, rolling = steps.filter(s => !s.slip)
  return [
    ...(squeals ? [check('squeal, Hz', slide.tone, ...(squeals === true ? [620, 900] as const : squeals), 0), check('squeal stands out, dB', slide.prominence, 12)]
      : [check('never a squeal, dB', Math.max(...steps.filter(s => s.slip).map(s => s.prominence)), undefined, 12)]),
    check('rolls louder from 10 to 30 m/s, LU', rolling[3].lufs - rolling[1].lufs, 6),
    check('a slide is heard over rolling, LU', slide.lufs - rolling[2].lufs, 3),
  ]
}

function judgeSurface(s: SurfaceSubject, rate = labRate): Report {
  const n = Math.round(surfaceSeconds * rate), unit = s.create(rate)
  const sound: Stereo = {left: new Float32Array(n), right: new Float32Array(n), rate}
  for (let i = 0; i < n; i += 128) unit.render(sound.left.subarray(i, i + 128), sound.right.subarray(i, i + 128), surfaceCycle(i / rate))
  const steps = surfaceNumbers(sound)
  return {kind: s.kind, id: s.id, take: s.take, sound, checks: surfaceChecks(steps, s.squeals), numbers: surfaceTable(steps)}
}
export const surfaceTable = (steps: ReturnType<typeof surfaceNumbers>) => ({
  speed: steps.map(s => s.speed), slip: steps.map(s => s.slip), lufs: steps.map(s => s.lufs),
  centroid: steps.map(s => s.centroid), tone: steps.map(s => s.tone), prominence: steps.map(s => s.prominence),
})

function rise(x: Float32Array, rate: number) {
  const hop = Math.round(rate / 1000), envelope: number[] = []
  for (let i = 0; i + hop <= x.length; i += hop) envelope.push(peakOf(x.subarray(i, i + hop)))
  const top = envelope.indexOf(Math.max(...envelope))
  let from = top
  while (from > 0 && envelope[from] > .1 * envelope[top]) from--
  let to = from
  while (to < top && envelope[to] < .9 * envelope[top]) to++
  return (to - from) / 1000
}

// takes: the same sound made again, one after another. Takes that are not
// expected to differ still show how much they do.
export function judgeSound(id: string, kind: string, take: string, takes: readonly Stereo[], expect: Expect = {}): Report {
  const sound = takes[0], x = mono(sound), {rate} = sound, heard = loudness(sound), power = psd(x, 8192)
  let whole = 0, weighted = 0
  for (let k = 1; k < power.length; k++) { whole += power[k]; weighted += power[k] * k * rate / (2 * power.length) }
  const quiet = peakOf(x) < 1e-5
  // Seconds until the sound stays 40 dB under its peak.
  let end = x.length - 1
  const gate = peakOf(x) * .01
  while (end > 0 && Math.abs(x[end]) < gate) end--
  const attack = rise(x, rate), low = db(band(power, rate, 0, 120)) - db(whole)
  const alike = takes.length > 1 ? Math.max(...takes.slice(1).map((t, i) => takeLikeness(mono(takes[i]), mono(t), rate))) : undefined
  const checks: Check[] = []
  const within = (name: string, value: number, [a, b]: readonly [number, number]) => checks.push(check(name, value, a, b))
  if (expect.momentary) within('momentary, LUFS', heard.momentary, expect.momentary)
  if (expect.overBed) {
    const {bed, cue, maxLU} = expect.overBed
    // series[i] spans [i/10, (i+4)/10]. Keep only windows entirely inside
    // the interval so the deliberate silence before a cue stays out of both.
    const top = ([start, end]: readonly [number, number]) => {
      const first = Math.ceil(start * 10), last = Math.floor(end * 10) - 4
      if (first < 0 || last < first || last >= heard.series.length) return NaN
      return Math.max(...heard.series.slice(first, last + 1))
    }
    checks.push(check('cue above bed, LU', top(cue) - top(bed), undefined, maxLU))
  }
  if (expect.integrated) within('integrated, LUFS', heard.integrated, expect.integrated)
  if (expect.truePeak !== undefined) checks.push(check('true peak, dBTP', Math.max(...takes.map(t => loudness(t).truePeak)), undefined, expect.truePeak))
  if (expect.takesBelow !== undefined) checks.push(check('no two alike', alike ?? 1, undefined, expect.takesBelow))
  if (expect.tone) {
    const peak = tonalPeak(x, rate, 60, 12000)
    checks.push(check('tone, Hz', peak.hz, expect.tone.low, expect.tone.high, 0), check('tone stands out, dB', peak.prominence, expect.tone.prominence))
  }
  if (expect.noTone) checks.push(check('no tone, dB', tonalPeak(x, rate, expect.noTone.low, expect.noTone.high).prominence, undefined, expect.noTone.prominence))
  if (expect.quietBelow) checks.push(check('quiet under ' + expect.quietBelow.hz + ' Hz, dB',
    db(band(power, rate, 0, expect.quietBelow.hz)) - db(whole), undefined, expect.quietBelow.db))
  if (expect.attack !== undefined) checks.push(check('soft attack, s', attack, expect.attack, undefined, 3))
  for (const [hz, seconds] of Object.entries(expect.decay ?? {}))
    checks.push(check('RT60 at ' + hz + ' Hz, s', decayTime(x, rate, Number(hz)), seconds * .9, seconds * 1.1))
  if (expect.doppler) {
    const {speed, exaggeration} = expect.doppler, part = Math.floor(x.length / 4), goal = dopplerSemitones(speed, exaggeration)
    const drop = -pitchShift(x.subarray(0, part), x.subarray(x.length - part), rate).semitones
    checks.push(check('Doppler drop, semitones', drop, goal * .97, goal * 1.03))
  }
  return {kind, id, take, sound, checks, numbers: {
    lufs: round(heard.momentary), integrated: round(heard.integrated), truePeak: round(heard.truePeak), range: round(heard.range),
    crest: quiet ? 0 : round(heard.truePeak - db(power.reduce((a, b) => a + b, 0))), centroid: quiet ? 0 : Math.round(weighted / whole),
    low: quiet ? 0 : round(low), attackMs: quiet ? 0 : Math.round(attack * 1000), seconds: round(end / rate, 2),
    ...(alike === undefined ? {} : {alike: round(alike, 2)}), octaves: quiet ? [] : octaves(power, rate).map(o => round(o)),
  }}
}

async function judgeShot(s: ShotSubject, rate = labRate) {
  const takes: Stereo[] = []
  for (let i = 0; i < (s.takes ?? 1); i++) takes.push(await s.render(rate, i))
  return judgeSound(s.id, s.kind, s.take, takes, s.expect)
}

export const judge = (s: Subject, rate = labRate): Report | Promise<Report> =>
  s.kind === 'engine' ? judgeEngine(s, rate) : s.kind === 'surface' ? judgeSurface(s, rate) : judgeShot(s, rate)
