import assert from 'node:assert/strict'
import test from 'node:test'
import { itemKinds, type ItemKind } from '../src/item-core'
import { ItemBank, bankRate, bankSeconds, clipLoudness, clipNames, clipSeconds, drawClip, loops, type ClipName } from '../src/item-sound-bank'
import { boomDelay, heatBright, heatLow, hole, ItemSounds, ItemVoices, pocketRates, styleTag, voiceCap, weaponCues, type ItemCue } from '../src/item-sounds'
import { kWeighting } from '../src/loudness'
import { apart, printOf } from '../scripts/sound-lab/prints'
import type { Race } from '../src/race'

// ---- A Web Audio that only writes down what it was asked -------------------

type Call = [name: string, value: number, at: number]
class Param {
  calls: Call[] = []
  constructor(public value = 0) {}
  private log(name: string, value: number, at: number) { this.calls.push([name, value, at]); this.value = value; return this }
  setValueAtTime(v: number, t: number) { return this.log('set', v, t) }
  setTargetAtTime(v: number, t: number) { return this.log('target', v, t) }
  linearRampToValueAtTime(v: number, t: number) { return this.log('ramp', v, t) }
  cancelScheduledValues() { return this }
}
let made: Fake[] = []
class Fake {
  gain: Param; pan: Param; frequency: Param; playbackRate: Param; delayTime: Param
  buffer?: {clip: ClipName}; loop: boolean; started = -1; offset = 0; stopped = -1; to: unknown
  constructor(readonly ctx: unknown, o: Record<string, never> = {}) {
    const of = (key: string) => new Param((o[key] as number | undefined) ?? 1)
    this.gain = of('gain'); this.pan = of('pan'); this.frequency = of('frequency')
    this.playbackRate = of('playbackRate'); this.delayTime = of('delayTime')
    this.buffer = o.buffer; this.loop = !!o.loop
    made.push(this)
  }
  connect(to: unknown) { this.to = to; return to }
  disconnect() {}
  start(t: number, offset = 0) { this.started = t; this.offset = offset }
  stop(t: number) { this.stopped = t }
}
const names = ['GainNode', 'AudioBufferSourceNode', 'StereoPannerNode', 'BiquadFilterNode', 'DelayNode'] as const
Object.assign(globalThis, Object.fromEntries(names.map(name => [name, class extends Fake {}])))

function rig() {
  const ctx = {currentTime: 0}, out = {name: 'out'} as unknown as AudioNode
  const items = {ready: true, get: (clip: ClipName) => ({clip})} as unknown as ItemBank
  made = []
  const studio = {ctx: ctx as unknown as BaseAudioContext, items, duck: () => {}, duckMusic: () => {}}
  const at = (t: number) => { ctx.currentTime = t; return t }
  return {studio, out, at}
}
const sources = () => made.filter(n => n.buffer)
const heard = (clip: ClipName) => sources().filter(n => n.buffer!.clip === clip)
const clips = () => sources().map(n => n.buffer!.clip)

// ---- The strips --------------------------------------------------------------

test('every strip is finite, full scale, as loud as the table says, and the same each time', () => {
  for (const name of clipNames) {
    const pair = drawClip(name), n = pair[0].length, power = new Float64Array(n), round = loops(name)
    let top = 0
    for (const data of pair) {
      let sum = 0
      for (const v of data) { assert.ok(Number.isFinite(v), name); top = Math.max(top, Math.abs(v)); sum += v }
      assert.ok(Math.abs(sum / n) < .02, name + ' has an offset of ' + sum / n)
      // The K-weighted power of the loudest 400 ms, or of a whole loop, both ears.
      const [s, h] = kWeighting(bankRate)
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
      for (let pass = round ? 0 : 1; pass < 2; pass++) for (let i = 0; i < n; i++) {
        const v = data[i], y = s[0] * v + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2
        x2 = x1; x1 = v
        const z = h[0] * y + h[1] * y1 + h[2] * y2 - h[3] * z1 - h[4] * z2
        y2 = y1; y1 = y; z2 = z1; z1 = z
        if (pass) power[i] += z * z
      }
    }
    assert.ok(top > .97 && top <= 1.0001, name + ' peaks at ' + top)
    const width = Math.round(.4 * bankRate)
    let running = 0, best = 0
    for (let i = 0; i < n; i++) { running += power[i]; if (i >= width) running -= power[i - width]; best = Math.max(best, running) }
    const lufs = -.691 + 10 * Math.log10(round ? power.reduce((a, b) => a + b, 0) / n : best / width)
    assert.ok(Math.abs(lufs - clipLoudness[name]) < .3, name + ' measures ' + lufs.toFixed(1) + ', the table says ' + clipLoudness[name])
  }
  assert.deepEqual(drawClip('punch'), drawClip('punch'))
})

test('a loop has no seam and a blow ends in silence', () => {
  for (const name of clipNames) {
    for (const data of drawClip(name)) if (loops(name)) {
      const n = data.length
      let step = 0
      for (let i = 1; i < n; i++) step = Math.max(step, Math.abs(data[i] - data[i - 1]))
      assert.ok(Math.abs(data[0] - data[n - 1]) <= step, name + ' jumps where it turns')
    } else assert.ok(Math.abs(data[data.length - 1]) < .02, name + ' is cut off at ' + data[data.length - 1])
  }
})

test('every strip stands in both ears, with its weight in the middle', () => {
  for (const name of clipNames) {
    const [left, right] = drawClip(name)
    let mid = 0, side = 0, lowMid = 0, lowSide = 0, a = 0, b = 0
    const k = 1 - Math.exp(-2 * Math.PI * 70 / bankRate)
    for (let i = 0; i < left.length; i++) {
      const m = left[i] + right[i], s = left[i] - right[i]
      a += k * (m - a); b += k * (s - b)
      mid += m * m; side += s * s; lowMid += a * a; lowSide += b * b
    }
    assert.ok(side < .9 * mid, name + ' is hollow in the middle')
    if (lowMid + lowSide > .1 * mid) assert.ok(lowSide < .4 * lowMid, name + ' has its weight on one side')
  }
  const wide = (name: ClipName) => { const [l, r] = drawClip(name); let m = 0, s = 0; for (let i = 0; i < l.length; i++) { m += (l[i] + r[i]) ** 2; s += (l[i] - r[i]) ** 2 } return 10 * Math.log10(s / m) }
  for (const name of ['shrapnel', 'backblast', 'rollAway', 'turbine', 'crackles', 'straw', 'surfLoop', 'jetLoop'] as const) assert.ok(wide(name) > -12, name + ' ' + wide(name).toFixed(1))
})

test('the bank holds under 27 MB, fills in slices and finishes at once when asked', async () => {
  assert.ok(bankSeconds * bankRate * 8 < 27e6)
  let buffers = 0
  const drawn: Float32Array[] = []
  const ctx = {createBuffer: () => { buffers++; return {copyToChannel(data: Float32Array) { drawn.push(data) }} }} as unknown as BaseAudioContext
  const bank = new ItemBank(ctx)
  assert.ok(!bank.ready)
  bank.warm()
  assert.equal(buffers, 0, 'nothing is drawn on the frame that asks')
  // On a busy machine the first slice comes later than on a quiet one.
  for (let i = 0; i < 400 && !buffers; i++) await new Promise(done => setTimeout(done, 5))
  const early = buffers
  assert.ok(early > 0)
  bank.finish()
  assert.ok(bank.ready)
  assert.equal(buffers, clipNames.length)
  // The strip that was half drawn when the race began is the whole strip.
  for (let i = 0; i < clipNames.length; i++) if (i <= early + 1) assert.deepEqual([drawn[2 * i], drawn[2 * i + 1]], [...drawClip(clipNames[i])], clipNames[i])
  bank.finish(); bank.warm()
  await new Promise(done => setTimeout(done, 15))
  assert.equal(buffers, clipNames.length, 'each strip once')
})

// ---- Cues ----------------------------------------------------------------------

test('every weapon has its own ready and fire sound, and something of its own when it lands or ends', () => {
  const seen = new Set<string>()
  for (const kind of itemKinds) {
    const cue = weaponCues[kind]
    assert.ok(cue.ready.length && cue.fire.length, kind)
    const voice = cue.ready.concat(cue.fire).map(l => l.clip).join()
    assert.ok(!seen.has(voice), kind + ' sounds like another weapon')
    seen.add(voice)
    if (kind !== 'shield') assert.ok(cue.hit.length || cue.end?.length, kind)
  }
  // The boom waits for the same hole as the crack.
  assert.equal(boomDelay('bazooka', 'fire'), hole)
  assert.equal(boomDelay('mine', 'hit'), .08)
  assert.equal(boomDelay('ride', 'fire'), .8)
  for (const legacy of ['bale', null, undefined]) assert.equal(boomDelay(legacy, 'fire'), 0)
})

test('no two weapons can be mistaken for each other with eyes shut', () => {
  for (const phase of ['ready', 'fire', 'hit'] as const) {
    const prints = itemKinds.filter(kind => weaponCues[kind][phase].length).map(kind => [kind, printOf(weaponCues[kind][phase])] as const)
    prints.forEach(([kind, a], i) => { for (const [other, b] of prints.slice(0, i)) assert.ok(apart(a, b) > 6, phase + ' ' + kind + ' and ' + other + ': ' + apart(a, b).toFixed(1) + ' dB apart') })
  }
})

test('flames raise the bright layers and only push the thump: its pitch never goes up', () => {
  for (const kind of itemKinds) {
    const lows: number[][] = []
    for (const heat of [0, 1, 2, 3]) {
      const {studio, out} = rig(), voices = new ItemVoices(studio)
      assert.ok(voices.play(out, 0, {phase: 'fire', kind, heat, own: true}))
      const layers = weaponCues[kind].fire
      layers.forEach((layer, i) => {
        const source = sources()[i], gain = (source.to as Fake).gain.value
        assert.equal(source.buffer!.clip, layer.clip)
        const raised = source.playbackRate.value / (layer.rate ?? 1)
        if (layer.part === 'bright') assert.ok(Math.abs(raised - 2 ** (heatBright[heat] / 12)) < 1e-9, kind)
        else assert.equal(raised, 1, kind + ' ' + layer.clip)
        if (layer.part === 'low') (lows[i] ??= []).push(gain)
      })
      assert.equal(sources().length > layers.length, heat > 0, 'the flames sound only when there are any')
    }
    for (const gains of lows.filter(Boolean)) gains.forEach((gain, heat) =>
      assert.ok(Math.abs(20 * Math.log10(gain / gains[0]) - heatLow[heat]) < 1e-6, kind))
  }
})

test('two or three abreast crack two or three times, with one thump', () => {
  const count = (level: number) => {
    const {studio, out} = rig()
    new ItemVoices(studio).play(out, 0, {phase: 'fire', kind: 'bazooka', level, own: true})
    return [heard('bazookaCrack').length, heard('punch').length]
  }
  assert.deepEqual([1, 2, 3].map(count), [[1, 1], [2, 1], [3, 1]])
})

test('the pockets ring C5, E5 and G5, one note each, and no stamp ever holds a chord', () => {
  const ring = (pocket?: number) => {
    const {studio, out} = rig()
    new ItemVoices(studio).play(out, 0, {phase: 'stamp', kind: 'mine', pocket, own: true})
    return {notes: heard('note').map(n => Math.round(523.25 * n.playbackRate.value)), chords: heard('chord').length}
  }
  assert.deepEqual([0, 1, 2].map(ring), [{notes: [523], chords: 0}, {notes: [659], chords: 0}, {notes: [784], chords: 0}])
  assert.deepEqual(ring(), {notes: [523], chords: 0})
  assert.equal(pocketRates.length, 3)
})

test('distance makes a cue quieter and duller, and behind it is duller still', () => {
  const at = (cue: Partial<ItemCue>) => {
    const {studio, out} = rig()
    new ItemVoices(studio).play(out, 0, {phase: 'struck', ...cue})
    const source = sources()[0], gain = source.to as Fake, next = gain.to as Fake
    return {gain: gain.gain.value, cutoff: next.frequency.value === 1 ? Infinity : next.frequency.value}
  }
  const here = at({distance: 0}), far = at({distance: 50}), behind = at({distance: 5, behind: true})
  assert.equal(here.cutoff, Infinity)
  assert.ok(far.gain < here.gain / 2.5 && far.cutoff < 8000)
  assert.ok(behind.cutoff <= 2500)
})

test('at most 24 blows and 6 loops: what matters most always finds a voice, debris never takes one', () => {
  const {studio, out} = rig(), voices = new ItemVoices(studio)
  for (let i = 0; i < 40; i++) voices.strike(out, 0, 'rattle', .5, {rank: 2})
  assert.equal(voices.live.shots, voiceCap.shots)
  assert.equal(voices.strike(out, 0, 'shrapnel', .5, {rank: 4}), undefined)
  const before = sources().filter(s => s.stopped >= 0).length
  assert.ok(voices.strike(out, 0, 'latch', .5, {rank: 0}))
  assert.equal(voices.live.shots, voiceCap.shots)
  assert.equal(sources().filter(s => s.stopped >= 0).length, before + 1, 'one gave way')
  voices.begin()
  for (let i = 0; i < 10; i++) voices.hold(out, 0, i, 'rocketLoop', -20, 1, 10 + i)
  assert.equal(voices.live.loops, voiceCap.loops)
  voices.hold(out, 0, 99, 'rideLoop', -17)
  assert.equal(voices.live.loops, voiceCap.loops)
  assert.equal(heard('rideLoop').length, 1, 'the louder loop takes a place')
  // Nobody asked for them this frame, so they end.
  voices.begin(); voices.sweep(.1)
  assert.equal(voices.live.loops, 0)
  assert.ok(sources().filter(s => s.loop).every(s => s.stopped > 0))
})

// ---- A race ----------------------------------------------------------------------

type Loose = any // eslint-disable-line @typescript-eslint/no-explicit-any
function course({legacyDeck = false, split = false} = {}) {
  const r = rig()
  const state = () => ({held: null, rolling: 0, shield: 0, turbo: 0, immune: 0, warning: 0, active: null, activeLeft: 0})
  const racers = [0, 1, 2].map(i => ({distance: 1000 + 200 * i, lateral: 0, speed: 40, car: {id: i ? 'cx30' : 'massey'}, finished: null}))
  const items: Loose = {enabled: true, legacyDeck, playerIndex: 0, states: racers.map(state), shots: [], events: []}
  items.player = items.states[0]
  const race: Loose = {items, racers, player: racers[0], track: {length: 4000}, drifting: false}
  if (split) race.splitHost = race
  const dips: number[][] = [], hushes: number[][] = [], booms: number[][] = []
  const sounds = new ItemSounds(r.studio, race as Race, {dip: (...a) => { dips.push(a) }, hush: (...a) => { hushes.push(a) }, boom: (...a) => { booms.push(a) }})
  let id = 0
  // One event to a frame. Several in one frame: batch, then settle.
  const batch = (t: number, kind: string, more: Loose = {}) => sounds.event(r.at(t), {id: id++, kind, racer: 0, item: null, age: 0, distance: 1000, lateral: 0, ...more} as Loose, r.out)
  const settle = (t: number) => sounds.settle(r.at(t))
  const event = (t: number, kind: string, more: Loose = {}) => {
    const heard = batch(t, kind, more)
    settle(t)
    return heard
  }
  const frame = (t: number) => sounds.follow(r.at(t), r.out)
  return {...r, race, items, sounds, event, batch, settle, frame, dips, hushes, booms}
}

test('without strips, and for the Training Ground, the older cues keep the event', () => {
  const c = course({legacyDeck: true})
  for (const item of ['shield', 'turbo', 'wave', 'jet', 'magnet']) assert.equal(c.event(0, 'use', {item}), false, item)
  for (const item of ['bale', 'tyre', 'oil', 'parcel']) for (const kind of ['use', 'hit', 'block']) assert.equal(c.event(0, kind, {item}), false, kind + ' ' + item)
  for (const kind of ['pad', 'mud']) assert.equal(c.event(0, kind), false)
  const bare = new ItemSounds({duck() {}, duckMusic() {}}, course().race, {dip() {}, hush() {}})
  assert.equal(bare.event(0, {id: 1, kind: 'use', racer: 0, item: 'bazooka', age: 0, distance: 1000, lateral: 0}, {} as AudioNode), false)
  bare.follow(0, {} as AudioNode)
  bare.stop(0)
})

test('my own shot: the latch, the hole, then the crack; everything else steps back for it', () => {
  const c = course()
  assert.ok(c.event(1, 'use', {item: 'bazooka'}))
  assert.deepEqual(c.hushes, [[1, hole]])
  assert.equal(heard('latch')[0].started, 1)
  for (const clip of ['bazookaCrack', 'punch'] as const) assert.equal(heard(clip)[0].started, 1 + hole)
})

test('a crate is one strike, its window turns in silence, and the stamp brings the weapon ready', () => {
  const c = course()
  Object.assign(c.items.states[0], {held: 'homing', rolling: 1.5})
  assert.ok(c.event(1, 'pickup'))
  for (let i = 0; i < 70; i++) { c.items.states[0].rolling = 1.5 - i / 60; c.frame(1 + i / 60) }
  assert.deepEqual(clips(), ['smash'])
  c.items.states[0].rolling = 0
  assert.ok(c.event(2.5, 'reveal', {item: 'homing'}))
  assert.deepEqual([heard('note').length, heard('chord').length], [1, 0])
  assert.ok(heard('homingReady')[0].started > 2.7)
})

test('a rocket flies with its motor: it starts, bends with distance in straight lines and stops when it is gone', () => {
  const c = course(), shot = {id: 7, kind: 'bazooka.rocket', owner: 0, target: -1, distance: 1000, lateral: 0, speed: 100, sideSpeed: 0, life: 3}
  c.items.shots.push(shot)
  for (let i = 0; i <= 60; i++) { c.frame(1 + i / 60); shot.distance += 1; shot.life -= 1 / 60 }
  const [motor] = heard('rocketLoop')
  assert.equal(heard('rocketLoop').length, 1)
  assert.ok(motor.loop && motor.stopped < 0)
  const delay = made.find(n => n.delayTime.calls.length)!.delayTime.calls
  const ramps = delay.filter(([name]) => name === 'ramp').map(([, v]) => v)
  for (let i = 1; i < ramps.length; i++) {
    const step = ramps[i] - ramps[i - 1]
    assert.ok(step > 0 && step < 1.3 / 343 * 1.05, 'a metre a frame, never a jump: ' + step)
  }
  c.items.shots.length = 0
  c.frame(2.1)
  assert.ok(motor.stopped > 2.1)
  // The seeker hangs before its motor lights.
  c.items.shots.push({...shot, id: 8, kind: 'homing.rocket', life: 7, distance: 1010})
  c.frame(2.2)
  assert.equal(heard('rocketLoop').length, 1)
  c.items.shots[0].life = 6.6
  c.frame(2.3)
  assert.equal(heard('rocketLoop').length, 2)
})

test('what comes from behind is seen in the window, never rung', () => {
  const c = course(), shot = {id: 3, kind: 'homing.rocket', owner: 2, target: 0, distance: 950, lateral: -2, speed: 80, sideSpeed: 0, life: 6}
  c.items.shots.push(shot)
  c.items.states[0].warning = 1.25
  assert.equal(c.event(1, 'warning', {item: 'homing', distance: shot.distance, lateral: -2}), false)
  while (shot.distance < 998) { shot.distance += 40 / 60; shot.life -= 1 / 60; c.frame(1 + (shot.distance - 950) / 40) }
  assert.ok(clips().every(clip => clip === 'rocketLoop'), 'only its motor: ' + clips())
  assert.equal(c.hushes.length + c.dips.length, 0)
})

test('a rocket that goes by within three metres slaps the air, one a lane away does not', () => {
  const pass = (side: number) => {
    const c = course(), shot = {id: 3, kind: 'bazooka.rocket', owner: 2, target: -1, distance: 985, lateral: side, speed: 100, sideSpeed: 0, life: 3}
    c.items.shots.push(shot)
    for (let i = 0; i < 40; i++) { shot.distance += 1; c.frame(1 + i / 60) }
    return heard('past').length
  }
  assert.equal(pass(2.4), 1)
  assert.equal(pass(9), 0)
})

test('the gatling places its balls on the audio clock whatever the frame rate', () => {
  for (const rate of [30, 60, 144]) {
    const c = course(), shot = {id: 4, kind: 'gatling.stream', owner: 0, target: -1, distance: 1000, lateral: 0, speed: 0, sideSpeed: 0, life: 1.25}
    c.items.shots.push(shot)
    for (let i = 0; i < 1.3 * rate; i++) {
      if (shot.life <= 0) c.items.shots.length = 0
      c.frame(1 + i / rate)
      shot.life -= 1 / rate
    }
    const balls = sources().filter(s => s.buffer!.clip.startsWith('tonk'))
    assert.deepEqual(balls.map(ball => Math.round((ball.started - 1) * 1e4) / 1e4), [0, .3, .5, .9], rate + ' fps: four are heard, at no even beat')
    assert.equal(heard('spinDown').length, 1)
  }
})

test('a mine clicks once when it is live and then lies still, however near', () => {
  const c = course(), mine = {id: 5, kind: 'mine.mine', owner: 1, target: -1, distance: 1012, lateral: 0, speed: 0, sideSpeed: 0, life: 14.5}
  c.items.shots.push(mine)
  c.frame(1)
  assert.equal(heard('armed').length, 0)
  mine.life = 14.3
  for (let i = 0; i < 360; i++) c.frame(1.1 + i / 60)
  assert.deepEqual(clips(), ['armed'])
})

test('the New Year rocket climbs, holds its breath and falls, also when it is noticed late', () => {
  const c = course(), shot = {id: 6, kind: 'firework.rocket', owner: 2, target: 0, distance: 900, lateral: 0, speed: 60, sideSpeed: 0, life: 2.65}
  c.items.shots.push(shot)
  for (let i = 0; i < 150; i++) { c.frame(1 + i / 60); shot.life -= 1 / 60 }
  const [rise] = heard('rocketRise'), [fall] = heard('rocketFall')
  assert.ok(Math.abs(rise.offset - .6) < .02, 'joins the climb where it is: ' + rise.offset)
  assert.ok(rise.stopped > 0 && rise.stopped < fall.started + .2)
  assert.ok(Math.abs(fall.started - (1 + .9)) < .04)
  assert.ok(fall.offset < .02)
})

test('what runs on my car hums until it is over, then says so; a broken dome only breaks', () => {
  const c = course(), me = c.items.states[0]
  for (const [kind, loop, end] of [['turbo', 'turboLoop', 'sigh'], ['jet', 'jetLoop', 'jetDown'], ['wave', 'surfLoop', 'foam']] as const) {
    Object.assign(me, {active: kind, activeLeft: 1})
    c.frame(c.studio.ctx!.currentTime + .1)
    assert.equal(heard(loop).length, 1, kind)
    Object.assign(me, {active: null, activeLeft: 0})
    c.frame(c.studio.ctx!.currentTime + .1)
    assert.ok(heard(loop)[0].stopped > 0)
    assert.equal(heard(end).length, 1, kind)
  }
  me.shield = 5; c.frame(2)
  me.shield = 0
  assert.ok(c.event(2.1, 'block', {item: 'homing', owner: 2}))
  c.frame(2.12)
  assert.equal(heard('guardBreak').length, 1)
  assert.equal(heard('domeDown').length, 0)
  me.shield = .1; c.frame(4)
  me.shield = 0; c.frame(4.2)
  assert.equal(heard('domeDown').length, 1)
  // Under the rocket nothing is left of the car's own engine.
  Object.assign(me, {active: 'ride', activeLeft: 3.9}); c.frame(5)
  assert.equal(heard('rideLoop').length, 0, 'the fuse burns first')
  me.activeLeft = 3.1; c.frame(5.8)
  assert.equal(heard('rideLoop').length, 1)
  assert.ok(c.dips.some(([, level, length]) => level < .1 && length > 3))
})

test('a perfect block is an anvil, an ordinary one is glass, an assisted save keeps its own pair', () => {
  const c = course()
  c.items.shots.push({id: 9, kind: 'shield.reflect', owner: 0, target: 2, distance: 1000, lateral: 0, speed: 60, sideSpeed: 0, life: 6.99})
  c.event(1, 'block', {item: 'homing', owner: 2})
  assert.equal(heard('anvil').length, 1)
  assert.equal(heard('guardBreak').length, 0)
  assert.equal(c.event(1, 'block', {item: 'homing', owner: 2, deflected: true}), false)
})

test('my hit rings however far off it lands, a pink one booms twice, and a stranger far away is not heard', () => {
  const c = course()
  c.event(1, 'hit', {item: 'homing', racer: 1, owner: 0, distance: 1240})
  assert.deepEqual(clips(), ['landed'])
  c.event(2, 'blast', {item: 'bazooka', racer: 1, owner: 0, distance: 1030, heat: 3})
  assert.equal(c.booms.length, 1)
  assert.ok(Math.abs(c.booms[0][0] - 2.09) < 1e-9)
  made = []
  c.event(4, 'use', {item: 'bazooka', racer: 1, distance: 1300})
  c.event(4, 'hit', {item: 'bazooka', racer: 2, owner: 1, distance: 1300})
  assert.deepEqual(clips(), [])
  c.event(5, 'use', {item: 'bazooka', racer: 1, distance: 1030})
  assert.ok(clips().includes('bazookaCrack'), 'a rival close by is')
})

test('strangers are heard one at a time, .7 s apart, and my own always sounds', () => {
  const c = course()
  for (let i = 0; i < 6; i++) c.event(1 + i * .05, 'use', {item: 'mine', racer: 1, distance: 1010})
  assert.equal(heard('boink').length, 1)
  c.event(1.35, 'use', {item: 'mine'})
  assert.equal(heard('boink').length, 2, 'my own always sounds')
})

test('heat, twins, draft, tail, catch and fumble sound from their tags and states, each once', () => {
  const c = course()
  c.items.heatOf = () => 2
  Object.assign(c.items.states[0], {held: 'bazooka'})
  c.frame(1)
  assert.equal(c.sounds.voices.live.loops, 0, 'the heat of a held thing is seen, never a tone that is held under the drive')
  c.items.states[0].held = 'shield'; c.frame(1.1)
  c.event(2, 'use', {item: 'bazooka', heat: 1, tags: styleTag.slide | styleTag.air})
  assert.equal(heard('heat1').length, 1)
  assert.equal(heard('airDive').length, 1)
  c.event(2.05, 'style', {item: 'bazooka', heat: 3, tags: styleTag.release})
  assert.equal(heard('heat3').length, 1, 'a late release lights the shot')
  c.event(2.1, 'style', {item: 'bazooka', heat: 3, tags: styleTag.release})
  assert.equal(heard('heat3').length, 1)
  c.event(3, 'style', {item: 'mine', level: 3, tags: styleTag.fuse})
  assert.deepEqual([heard('clink').length, heard('mineReady').length, heard('sting').length], [2, 1, 1])
  Object.assign(c.items.states[0], {sog: .6}); c.frame(4)
  Object.assign(c.items.states[0], {sog: 1, sogReady: 4}); c.frame(4.2)
  c.event(4.25, 'style', {tags: styleTag.sog})
  assert.equal(heard('cork').length, 1, 'one cork for the state and its event')
  c.items.states[0].trail = true; c.frame(5)
  assert.deepEqual([heard('ratchet').length, heard('chain').length], [1, 1])
  c.event(6, 'block', {item: 'homing', owner: 2, tags: styleTag.tail})
  c.items.states[0].trail = false; c.frame(6.02)
  assert.deepEqual([heard('snap').length, heard('ratchet').length, heard('guardBreak').length], [1, 1, 0])
  c.event(7, 'style', {item: 'homing', tags: styleTag.catch})
  c.event(8, 'style', {tags: styleTag.fumble})
  assert.deepEqual([heard('smack').length, heard('tame').length, heard('droop').length], [1, 1, 1])
  assert.ok(c.event(9, 'full'))
  assert.equal(heard('tok').length, 1)
})

test('split screen: both seats are my own, and the shared bell stays where it was', () => {
  const c = course({split: true})
  assert.equal(c.event(1, 'warning', {item: 'homing', racer: 1}), false)
  c.event(1, 'use', {item: 'mine', racer: 1, distance: 1200})
  const thump = heard('boinkLow')[0]
  assert.equal(((thump.to as Fake).to as Fake).pan.value, 0)
  assert.equal(c.hushes.length, 1)
})

test('leaving the race stops every loop and tail', () => {
  const c = course()
  Object.assign(c.items.states[0], {active: 'jet', activeLeft: 2})
  c.frame(1)
  c.event(1, 'use', {item: 'firework'})
  c.sounds.stop(1.1)
  assert.deepEqual(c.sounds.voices.live, {shots: 0, loops: 0})
  assert.ok(sources().every(s => s.stopped > 0))
})

test('a blast that throws one car and glances off another has hit, whoever comes first', () => {
  for (const order of [['block', 'hit'], ['hit', 'block']]) {
    const c = course(), answers = () => clips().filter(name => name === 'landed' || name === 'refused')
    for (const [i, kind] of order.entries()) c.batch(1, kind, {item: 'shockwave', owner: 0, racer: i + 1, distance: 1006 + i})
    assert.deepEqual(answers(), [], 'the answer waits for the last of them')
    c.settle(1)
    assert.deepEqual(answers(), ['landed'], order.join())
  }
})

test('no animal calls out of an item, and nothing rings for a shot on its way', () => {
  for (const name of clipNames) assert.ok(!/cluck|bleat|moo|crow|bell|siren|alarm/.test(name), name)
})

test('every weapon name the race deals has cues', () => {
  const kinds: readonly ItemKind[] = itemKinds
  assert.equal(kinds.length, 22)
  assert.deepEqual(Object.keys(weaponCues).sort(), [...kinds].sort())
  for (const name of clipNames) assert.ok(clipSeconds(name) <= 2.7)
})
