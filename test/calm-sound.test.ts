// The guard of 23 December: "its like a siren sound or something, makes the game
// insanely hard to play and focus". What made it was a mission that started a new
// engine and its horn sixty times a second, and crowds that nobody ever stopped.
import assert from 'node:assert/strict'
import test from 'node:test'
import { psd } from '../scripts/sound-lab/signal'
import { lines, sirenLines, tell } from '../scripts/sound-lab/siren'
import { Soundtrack } from '../src/audio'
import { cars, makeTune } from '../src/cars'
import { drawDrive, driveClips, driveRate, takesOf } from '../src/drive-bank'
import { EngineCore } from '../src/engine-core-worklet.js'
import { engineSpecs, engineVoices } from '../src/engine-specs'
import { fieldMotor } from '../src/field-session'
import { Deal, mixImpact, recipeNames, rng } from '../src/impact-layers'
import { bankRate, clipNames, drawClip, loops } from '../src/item-sound-bank'
import { menuCues, playMenuCue, type MenuVoices } from '../src/menu-sound'
import type { Race } from '../src/race'
import { recipes, renderScene } from '../src/scene-foley'
import { strayCue } from '../src/scene-sound'
import type { SceneCueName } from '../src/scene-cues'
import { stripRate } from '../src/strip'
import { drawStrip, stripRate as stripBankRate, type StripRecipe } from '../src/strip-bank'
import { toyStrips } from '../src/toy-strips'
import { racingTracks } from '../src/tracks'
import { TrickSound } from '../src/trick-sound'
import type { TrickRun } from '../src/race-tricks'
import type { Studio } from '../src/sound-studio'
import type { Car } from '../src/types'
import { roadStrips, showStrips, valleyStrips } from '../src/valley-strips'

// Says yes to everything a sound asks of the studio, and does nothing.
const nothing: unknown = new Proxy(() => {}, {get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : nothing, set: () => true, apply: () => nothing})

// A game with its sound on, and a list of everything that sounds in it.
function game() {
  type Source = {loop: boolean, buffer?: {duration: number}, end: number, onended?: () => void}
  const live = new Set<Source>()
  const param = () => ({value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}})
  const node = () => ({connect: (to: unknown) => to, disconnect() {}, gain: param(), pan: param(), frequency: param(), Q: param()})
  const ctx = {currentTime: 1, sampleRate: 48000, createGain: node, createStereoPanner: node, createBiquadFilter: node,
    createBuffer: (_: number, length: number, rate: number) => ({duration: length / rate, getChannelData: () => new Float32Array(length)}),
    createBufferSource() {
      const source: Source = {loop: false, end: Infinity}
      return Object.assign(source, {connect: (to: unknown) => to, disconnect() {},
        start: () => { live.add(source); if (!source.loop) source.end = ctx.currentTime + source.buffer!.duration },
        stop: (at = ctx.currentTime) => { source.end = Math.min(source.end, at) }})
    }}
  const audio = new Soundtrack()
  const studio = new Proxy({ctx, bus: node, roadLevel: node()}, {get: (own, key) => key in own ? own[key as keyof typeof own] : nothing})
  Object.assign(audio, {studio, world: nothing, music: 0})
  audio.mode('race')
  const wait = async (seconds: number) => {
    ctx.currentTime += seconds
    for (const s of live) if (s.end <= ctx.currentTime) { live.delete(s); s.onended?.() }
    await null
  }
  return {audio, live, wait, ctx}
}
const crowds = (Object.keys(recipes) as SceneCueName[]).filter(name => recipes[name as keyof typeof recipes].loop)

test('a crowd, a wind or a rotor that nobody holds ends by itself, whatever starts it', async () => {
  assert.ok(crowds.includes('cheer'))
  const {audio, live, wait} = game()
  // Three stars, the finish and a second race, the way the show asks for them.
  for (const at of [0, .3, .3, 1, 8, 8]) { await wait(at); audio.sceneCue('cheer', {gain: .8}) }
  await wait(strayCue.seconds + .01)
  assert.equal(live.size, 0, 'after the show nobody cheers')
  for (const name of crowds) { audio.sceneCue(name); await wait(strayCue.seconds + .01); assert.equal(live.size, 0, name) }
})

test('what is held sounds while it is held, and never leaves its screen or comes back', async () => {
  for (const [way, leave] of [
    ['the results', (a: Soundtrack) => a.mode('finish')], ['the menu', (a: Soundtrack) => a.mode('menu')],
    ['Effects at nothing', (a: Soundtrack) => a.settings(.8, 0, 0)],
  ] as const) {
    const {audio, live, wait} = game()
    const held = audio.sceneCue('cheer', {hold: true})!
    audio.sceneCue('wind', {hold: true})
    await wait(9)
    assert.equal(live.size, 2, 'held')
    leave(audio)
    await wait(.3)
    assert.equal(live.size, 0, way)
    audio.settings(.8, 0, .85); audio.mode('race')
    await wait(.3)
    assert.equal(live.size, 0, 'and nothing comes back after ' + way)
    held.stop()
  }
})

test('one sound asked for every frame is one sound, and there are never more than three alike', async () => {
  const {audio, live, wait} = game()
  for (let i = 0; i < 60; i++) { audio.sceneCue('winddown'); await wait(1 / 60) }
  assert.equal(live.size, 1)
  for (let i = 0; i < 9; i++) { audio.sceneCue('thump'); await wait(.13) }
  assert.ok(live.size <= 4)
})

test('a mission that hands over a new copy of its machine every frame keeps the one engine', () => {
  const heard = new Set<Race>(), track = racingTracks.find(t => t.id === 'brekka')!, tune = makeTune(cars[0])
  const motor = fieldMotor({update: (_: number, race: Race) => { heard.add(race) }, prepareDrive() {}, primeField() {}} as never, track, cars[0], tune)
  for (let i = 0; i < 120; i++) motor(1 / 60, 9, .5, false, 0, false, {...cars[0]}, {...tune})
  assert.equal(heard.size, 1, 'it was a new engine and a new horn sixty times a second')
  motor(1 / 60, 9, .5, false, 0, false, cars[1], tune)
  assert.equal(heard.size, 2, 'another machine is another engine')
})

test('a new race every frame still starts its engine at most twice a second', async () => {
  const {audio, wait, ctx} = game()
  let started = 0
  const prime = (race: Race) => { started++; Object.assign(audio, {primed: ctx.currentTime, road: new Proxy({race}, {get: (own, key) => key === 'race' ? own.race : nothing})}) }
  Object.assign(audio, {primeRace: prime, primeField: prime})
  for (let frame = 0; frame < 120; frame++) { audio.update(1 / 60, {racers: [], player: {car: cars[0] as Car}} as unknown as Race, false); await wait(1 / 60) }
  assert.ok(started <= 5, started + ' engines in two seconds')
})

const mono = (left: ArrayLike<number>, right: ArrayLike<number>) => Float32Array.from({length: left.length}, (_, i) => .5 * (left[i] + right[i]))
const siren = (name: string, x: Float32Array, rate: number) => sirenLines(x, rate).slice(0, 2).map(l => name + ' ' + tell(l))

test('no item, no nitro and no warning of the races has a line of a siren in it', () => {
  const found: string[] = []
  for (const name of clipNames) {
    const pair = drawClip(name), one = mono(pair[0], pair[1])
    // A loop is heard across its own seam.
    const x = loops(name) ? Float32Array.from({length: 2 * one.length}, (_, i) => one[i % one.length]) : one
    found.push(...siren(name, x, bankRate))
  }
  for (const name of driveClips) for (let take = 0; take < takesOf(name); take++) {
    const {left, right} = drawDrive(name, take)
    found.push(...siren(name, mono(left, right), driveRate))
  }
  for (const [set, strips] of [['heath', toyStrips], ['road', valleyStrips]] as const) for (const [i, name] of Object.keys(strips).entries()) {
    // The drivers' own horns are heard in the garage and in a story, never in a race.
    if (set === 'road' && !([...roadStrips, ...showStrips] as string[]).includes(name)) continue
    const {left, right} = drawStrip((strips as Record<string, StripRecipe>)[name], 1 + i * 6007)
    found.push(...siren(set + ' ' + name, mono(left, right), stripBankRate))
  }
  assert.deepEqual(found, [])
})

test('no engine sings: idling, cruising, pulling, with nitro or let go, it stays low and nothing stands alone over 400 Hz', () => {
  const rate = 24000, found: string[] = []
  for (const id of engineVoices) for (const [state, at] of [
    ['idle', () => [900, 0, 0]], ['cruise', () => [3200, .45, 0]], ['flat out', () => [6200, 1, 0]],
    ['pulling', t => [2400 + 2100 * t, 1, 0]], ['nitro', () => [5600, 1, 1]], ['let go', t => [6000 - 1500 * t, 0, 0]],
  ] as [string, (t: number) => [number, number, number]][]) {
    const unit = new EngineCore(rate, engineSpecs[id]), x = new Float32Array(2 * rate), [first, pedal, nitro] = at(0)
    unit.render(new Float32Array(rate / 2), undefined, first, pedal, 0, nitro)
    for (let i = 0; i < x.length; i += 100) { const [rpm, gas, boost] = at(i / rate); unit.render(x.subarray(i, i + 100), undefined, rpm, gas, 0, boost) }
    // More than 16 dB over the noise round it is a voice of its own. It was 19 to 31.
    for (const l of lines(x, rate, {low: 400, over: 16}).filter(l => l.long > .5)) found.push(id + ' ' + state + ' ' + tell(l))
    const power = psd(x, 4096), bin = rate / (2 * power.length)
    let low = 0, whole = 0
    power.forEach((p, k) => { whole += p; if (k * bin < 800) low += p })
    assert.ok(low / whole > .85, id + ' ' + state + ': only ' + Math.round(100 * low / whole) + ' % lies below 800 Hz')
  }
  // Held at one speed, the second beat of an even four stood alone at 350 to 450 Hz.
  for (const id of engineVoices) for (const revs of [.65, .8, .95]) {
    const unit = new EngineCore(rate, engineSpecs[id]), x = new Float32Array(1.4 * rate), rpm = 900 + 6300 * revs
    unit.render(new Float32Array(rate / 2), undefined, rpm, 1, 0, 0)
    for (let i = 0; i < x.length; i += 100) unit.render(x.subarray(i, i + 100), undefined, rpm, 1, 0, 0)
    for (const l of lines(x, rate, {low: 290, over: 13}).filter(l => l.long > .5)) found.push(id + ' held at ' + rpm.toFixed(0) + ' ' + tell(l))
  }
  // The Land Rover fetches the bags on the beach at one pace for a minute and a half: its third beat stood alone at 265 Hz.
  const rover = new EngineCore(rate, engineSpecs.rover), beach = new Float32Array(16 * rate)
  rover.render(new Float32Array(rate / 2), undefined, 3415, .8, 0, 0)
  for (let i = 0; i < beach.length; i += 100) rover.render(beach.subarray(i, i + 100), undefined, 3415, .8, 0, 0)
  for (const l of lines(beach, rate, {low: 240, over: 11}).filter(l => l.long > .4)) found.push('rover on the beach ' + tell(l))
  assert.deepEqual(found, [])
})

test('no loop of a mission has a line of a siren in it', () => {
  const found: string[] = []
  // Music is music: the chase and the plan are songs of the story's own band.
  for (const name of crowds) if (name !== 'chase' && name !== 'plan') {
    const {left, right} = renderScene(name), one = mono(left, right)
    found.push(...siren(name, Float32Array.from({length: 2 * one.length}, (_, i) => one[i % one.length]), stripRate))
  }
  assert.deepEqual(found, [])
})

test('the beat of a trick knocks on one pitch, and what the press was worth is one soft chord', () => {
  for (const grade of [1, 2, 3] as const) {
    const heard: {at: number, pitch: number, length: number, gain: number}[] = []
    const studio = {ctx: {currentTime: 0}, cues: {},
      note: (_out: unknown, at: number, _voice: string, pitch: number, length: number, gain: number) => heard.push({at, pitch, length, gain})}
    const sound = new TrickSound(), run = {bars: 0, until: 2, grade: undefined, count: 0}
    const step = (time: number, now: object) => {
      studio.ctx.currentTime = time
      const from = heard.length
      for (let twice = 0; twice < 2; twice++) sound.step(Object.assign(run, now) as unknown as TrickRun, studio as unknown as Studio, true)
      return heard.slice(from)
    }
    step(0, {})
    const knocks = [1, 2, 3].map(bars => step(bars / 2, {bars}))
    assert.ok(knocks.every(k => k.length > 0 && k.every(n => n.pitch < 200 && n.length < .2)), 'dull knocks')
    assert.equal(new Set(knocks.map(k => k.map(n => n.pitch).join())).size, 1, 'they do not climb')
    const flash = step(2, {until: .01}), chord = step(2.1, {grade, count: 1})
    assert.equal(flash.length, 1)
    assert.equal(chord.length, grade)
    assert.equal(new Set(chord.map(n => n.at)).size, 1, 'one chord and no scale')
    for (const n of [...flash, ...chord]) assert.ok(n.pitch >= 390 && n.pitch <= 1050 && n.length < .4 && n.gain <= .2, JSON.stringify(n))
  }
})

test('a hit, a landing and a splash leave no note behind: no hubcap that rings, no rail, no drops that chirp', () => {
  const found: string[] = []
  for (const name of recipeNames) for (let take = 0; take < 3; take++) {
    const {left, right, rate} = mixImpact(name, 1, new Deal(rng(41 + take)), 24000)
    found.push(...siren(name, mono(left, right), rate))
    // What falls down afterwards is soft and dull: the sharp part is the blow itself.
    const whole = mono(left, right), late = whole.subarray(.3 * rate), power = psd(late, 2048), bin = rate / (2 * power.length)
    let high = 0, all = 0, blow = 0, after = 0
    for (let k = 1; k < power.length; k++) { all += power[k]; if (k * bin > 3000) high += power[k] }
    for (const v of whole) blow += v * v
    for (const v of late) after += v * v
    const sharp = 10 * Math.log10(high / all * after / blow)
    if (sharp > -20) found.push(`${name} ${sharp.toFixed(1)} dB over 3 kHz after the blow`)
  }
  assert.deepEqual(found, [])
})

test('in the menu a door, a driver or a slider is one soft touch or two notes, never a run, a glide or a glitter', () => {
  const globals = ['GainNode', 'AudioBufferSourceNode', 'BiquadFilterNode', 'StereoPannerNode', 'OscillatorNode']
  const before = globals.map(name => Object.getOwnPropertyDescriptor(globalThis, name))
  for (const name of globals) Object.defineProperty(globalThis, name, {value: function () { return nothing }, configurable: true})
  try {
    for (const cue of menuCues) for (const value of [0, .5, 1]) {
      const notes = new Set<number>()
      const studio = {ctx: {currentTime: 0}, noise: nothing, glass: 'glass', reed: 'reed', osc: () => nothing, hold() {},
        hits: {play() {}}, valley: {play() {}},
        note(_out: unknown, _t: number, _voice: unknown, pitch: number, length: number, _gain: number, _pan = 0, _attack = 0, end = pitch) {
          if (Math.max(pitch, end) < 250) return
          notes.add(Math.round(pitch))
          assert.ok(pitch <= 1050 && length <= .6 && Math.abs(12 * Math.log2(end / pitch)) <= 2, `${cue}: ${pitch.toFixed(0)} to ${end.toFixed(0)} Hz for ${length} s`)
        },
        burst(_out: unknown, _t: number, pitch: number, q: number) { assert.ok(pitch <= 1500 && q <= 3, `${cue}: a puff at ${pitch} Hz, Q ${q}`) }}
      playMenuCue({studio, out: nothing, exhaust: nothing} as unknown as MenuVoices, 0, cue, value)
      assert.ok(notes.size <= 4, `${cue}: ${[...notes].join(', ')} Hz`)
      const run = [...notes].filter(n => n > 450)
      assert.ok(run.length <= 2 || cue.startsWith('garage'), `${cue}: ${run.join(', ')} Hz`)
    }
  } finally {
    globals.forEach((name, i) => before[i] ? Object.defineProperty(globalThis, name, before[i]!) : Reflect.deleteProperty(globalThis, name))
  }
})
