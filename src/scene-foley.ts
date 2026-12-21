import { engineSpecs } from './engine-specs'
import { EngineCore } from './engine-core-worklet.js'
import { ghosts } from './ghost-voice'
import { blastGap, hornSignatures, type BedName, type HornWho, type SceneCueName, type SceneRoom, type Signature } from './scene-cues'
import { renderSong, rooms, stings, type Recipe, type Shape, type Sounding } from './scene-score'
import type { Car } from './types'
import { brass, clamp, click, dice, Filter, fold, loud, midi, place, ring, rush, soft, Strip, stripRate, tailOf, tau, tone, type Modes } from './strip'

// Every sound a scene can ask for, made from arithmetic: what feet, hands,
// doors, lamps, animals and machines do. Aron and Jói make no voice sound, so
// their boots, jackets and horn do the acting.
export const foleyRate = stripRate

/** Small hard things, scattered: stones, crumbs, straw. */
function grains(s:Strip, t:number, length:number, count:number, {low, high, ring:t60 = .02, gain, env = () => 1, seed = 1}:
    {low:number, high:number, ring?:number, gain:number, env?:(u:number) => number, seed?:number}) {
  const draw = dice(seed + t)
  for (let i = 0; i < count; i++) {
    const u = (i + .5 + .5 * draw()) / count, size = .5 + .5 * draw(), hz = low * (high / low) ** (.5 + .5 * draw())
    ring(s, t + u * length, [[hz, 1, t60 * (1.3 - .6 * size)], [hz * 1.63, .5, t60 * .6]], gain * env(u) * (.25 + .75 * size * size))
  }
}
/** A dull blow on something: a low bump and the air it moves. */
function bump(s:Strip, t:number, hz:number, gain:number, length = .16, dark = 420) {
  let phase = 0
  s.add(t, length, (age, u) => { phase += hz * (1 + .7 * Math.exp(-age * 40)) / s.rate; return gain * Math.sin(tau * phase) * (1 - u) ** 2 * Math.min(1, age * 600) })
  rush(s, t, length * .8, {from:dark, q:.6, gain:gain * .6, seed:hz, part:'low', env:u => Math.min(1, u * 30) * (1 - u) ** 2})
}
const burst = (s:Strip, t:number, length:number, hz:number, gain:number, seed = 5, q = .8) =>
  rush(s, t, length, {from:hz, q, gain, seed, env:u => Math.min(1, u * 24) * (1 - u) ** 2.4})
/** Something that sticks and slips: a hinge, ice, new snow. */
function creak(s:Strip, t:number, length:number, from:number, to:number, gain:number, body:Modes, seed = 1) {
  const draw = dice(seed), boxes = body.map(([hz, level]) => [new Filter(hz, 9, s.rate), level] as const)
  let phase = 0, jitter = 1
  s.add(t, length, (age, u) => {
    phase += from * (to / from) ** u * jitter / s.rate
    let x = .05 * draw()
    if (phase >= 1) { phase -= 1; jitter = 1 + .16 * draw(); x += 1 + .4 * draw() }
    let v = 0
    for (const [f, level] of boxes) v += level * f.tick(x).band
    return gain * 14 * v * soft(u * 9) * soft((1 - u) * 7) * (.75 + .25 * Math.sin(age * 21))
  })
}

// ---------------------------------------------------------------- engines

// The engine of the race, turned by a script. The sound unit that replaces the
// engine model has one line to change here.
const engineOf = (car:Car['id'], rate:number) => new EngineCore(rate, engineSpecs[car])
type Turn = {rpm:number, pedal:number, level:number}
function engine(car:Car['id'], seconds:number, pitch:number, turn:(t:number) => Turn, rate = stripRate) {
  // A lower pitch is the same machine heard slower: a bigger one.
  const unit = engineOf(car, rate / pitch), n = Math.ceil(seconds * rate), block = 128
  const out = new Float32Array(n), left = new Float32Array(block), right = new Float32Array(block)
  let was = turn(0).level, still = 0, before = 0
  for (let i = 0; i < n; i += block) {
    const {rpm, pedal, level} = turn(i / rate)
    unit.render(left, right, rpm, pedal, 0, 0)
    for (let k = 0; k < block && i + k < n; k++) {
      const x = .5 * (left[k] + right[k])
      // Nothing stands still in a pipe: the offset of the model goes.
      still = .9955 * still + x - before
      before = x
      out[i + k] = still * (was + (level - was) * k / block)
    }
    was = level
  }
  return out
}
const carOf = ({car, pitch}:Shape):Car['id'] => car as Car['id'] ?? (pitch < .75 ? 'massey' : pitch > 1.2 ? 'corolla' : pitch < .95 ? 'volvo' : 'cx30')
// A tractor asked for by its pitch is already the low one.
const pitchOf = ({car, pitch}:Shape) => car || pitch >= .75 ? clamp(pitch, .5, 2) : 1
/** The starter turns the machine over until it catches. */
function cranking(s:Strip, t:number, length:number, pitch:number, gain:number) {
  const beats = Math.max(2, Math.round(length / .14)), beat = length / beats
  for (let i = 0; i < beats; i++) rush(s, t + i * beat, beat, {from:250 * pitch, to:165 * pitch, q:1.1, gain:gain * 1.1, seed:i + 11, env:u => Math.sin(Math.PI * u) ** 2})
  // The gear whines down into every compression.
  tone(s, t, length, {hz:age => (900 - 200 * age / length) * pitch * (1 + .07 * Math.cos(tau * age / beat)), gain:gain * .1, voice:'reed', attack:.02, release:.02, open:.4, pair:0})
  tone(s, t, length, {hz:age => 92 * pitch * (1 + .12 * Math.cos(tau * age / beat)), gain:gain * .32, voice:'reed', attack:.02, release:.03, open:.5, pair:0,
    env:(_, age) => .6 + .4 * Math.cos(tau * age / beat)})
}
/** Seconds from the key to the catch. A scene lights the lamps on it. */
export const crankSeconds = .42
function starting(shape:Shape, tries:number) {
  const pitch = pitchOf(shape), car = carOf(shape), crank = tries > 1 ? .9 : crankSeconds
  const caught = tries > 1 ? 1.1 + .45 + crank : crank, whole = Math.max(caught + 1.1, Math.min(12, shape.seconds ?? caught + 2))
  const s = new Strip(whole)
  if (tries > 1) { // It coughs, gives up, and is asked again.
    click(s, 0, .3, 2100)
    cranking(s, .02, 1.05, pitch * .9, .42)
    bump(s, 1.06, 74, .3, .2)
    click(s, 1.52, .3, 2100)
    cranking(s, 1.55, crank, pitch, .5)
  } else cranking(s, 0, crank, pitch, .5)
  const run = engine(car, whole - caught, pitch, t => ({
    rpm:950 + 2600 * Math.exp(-(((t - .22) / .17) ** 2)) + 60 * Math.sin(t * 3.1 + pitch * 4), pedal:t < .3 ? .85 : .06,
    level:Math.min(1, t * 40) * soft((whole - caught - t) / .4)}))
  // The flare opens the throttle; an idle beside it would be lost.
  let peak = 0
  for (const v of run) peak = Math.max(peak, Math.abs(v))
  return s.mix(run, caught, .8 / (peak + 1e-9)).shape((x, t) => t < caught ? x : Math.tanh(x * 2.2) * .62)
}
function leaving(shape:Shape) {
  const seconds = clamp(shape.seconds ?? 4, 1.5, 6), s = new Strip(seconds)
  for (const [i, [car, pitch]] of ([['cx30', 1], ['volvo', .92], ['lancer', 1.06], ['massey-rally', .9]] as const).entries()) {
    const delay = i * .07, gear = .95 + .13 * i
    const run = engine(car, seconds - delay, pitch, t => {
      const g = Math.floor(t / gear), u = t / gear - g
      return {rpm:2600 + 300 * g + (3700 - 200 * g) * u ** .7, pedal:u < .06 && g ? .1 : 1, level:Math.min(1, t * 25) * Math.exp(-t * .55) * soft((seconds - delay - t) / .5)}
    })
    let peak = 0
    for (const v of run) peak = Math.max(peak, Math.abs(v))
    s.mix(run, delay, .42 / (peak + 1e-9))
  }
  // Gravel off the rear wheels, before the cars have gone anywhere.
  rush(s, .02, 1.3, {from:1500, to:700, q:.6, gain:.22, seed:23, env:u => Math.min(1, u * 14) * (1 - u) ** 2})
  grains(s, .03, 1.1, 90, {low:1800, high:5200, ring:.016, gain:.09, env:u => (1 - u) ** 1.5, seed:8})
  return s
}

// ---------------------------------------------------------------- feet

type Ground = 'gravel'|'grass'|'snow'|'timber'
function boots({pitch, take}:Shape, ground:Ground) {
  // Heel, then toe. Big boots are slow and low; small ones come in hops.
  // No two steps of one boot are alike: a little faster, a little deeper.
  const size = clamp(pitch, .5, 1.6) * (1 + .03 * (take * 3 % 5 - 2)), hop = size > 1.15, steps = hop ? [0, .19 / size, .4 / size] : [0]
  const s = new Strip(.5 + .5 / size)
  for (const [n, start] of steps.entries()) for (const [i, [at, g]] of ([[0, 1], [(.1 + .006 * (take * 2 % 5)) / size, .6 + .05 * (take % 4)]] as const).entries()) {
    const t = start + at, gain = g * (n ? .8 : 1), seed = take * 31 + n * 7 + i
    if (ground === 'timber') {
      ring(s, t, [[141 * size, .9, .09], [312 * size, .55, .06], [524 * size, .35, .04]], .55 * gain)
      burst(s, t, .03, 1500 * size, .22 * gain, seed)
    } else bump(s, t, 104 * size, .1 * gain, .1, ground === 'snow' ? 340 : 480)
    if (ground === 'gravel') {
      grains(s, t, .085 / size, 16, {low:1700, high:5000, gain:.24 * gain, env:u => 1 - .7 * u, seed})
      burst(s, t, .1, 820, .5 * gain, seed, .6)
    } else if (ground === 'grass') rush(s, t, .13, {from:1500, to:3000, q:.6, gain:.42 * gain, seed, env:u => Math.sin(Math.PI * u) ** 1.4})
    else if (ground === 'snow') {
      creak(s, t, .15 / size, 64, 38, .1 * gain, [[430 * size, 1, 0], [690 * size, .7, 0]], seed)
      rush(s, t, .16 / size, {from:950, to:520, q:.6, gain:.46 * gain, seed, env:u => Math.sin(Math.PI * u) * (1 - .5 * u)})
    }
  }
  return s
}

// ---------------------------------------------------------------- horns and animals

// The same two tones as Soundtrack.horn, so a horn in a scene is the horn of the drive.
const hornTones = {car:[392, 494], bike:[587, 740], tractor:[196, 247]} as const
function honk(s:Strip, t:number, length:number, {horn, pitch = 1}:Pick<Signature, 'horn'|'pitch'>) {
  for (const [i, hz] of hornTones[horn].entries())
    tone(s, t, length + .05, {hz:hz * pitch, gain:i ? .34 : .4, voice:'reed', attack:.014, release:.05, open:horn === 'tractor' ? .95 : .7, pair:horn === 'tractor' ? 9 : 4})
  // A trumpet of tin: it barks a little as it starts.
  rush(s, t, .03, {from:1900 * pitch, gain:.06, env:u => 1 - u})
}
function signature(who:HornWho) {
  const sign = hornSignatures[who], s = new Strip(sign.blasts.reduce((sum, b) => sum + b + blastGap, .12))
  let t = 0
  for (const length of sign.blasts) { honk(s, t, length, sign); t += length + blastGap }
  return s
}
function bleat({pitch, take}:Shape) { // "Me-e-e": a nose, then an open throat that shakes.
  const length = .82 + .07 * (take % 3), s = new Strip(length + .05), draw = dice(take + 40)
  const throat = [[640, 6, 1], [1420, 9, .62], [2620, 10, .34]].map(([hz, q, level]) => [new Filter(hz * pitch ** .4, q), level] as const), nose = new Filter(270, 2.4)
  let phase = 0, loose = 0
  return s.add(0, length, (age, u) => {
    const shake = Math.sin(tau * 8 * age + .6)
    loose += .004 * (draw() - loose)
    phase += 168 * pitch * (1.1 - .2 * u + .045 * shake + .5 * loose) / s.rate
    const p = phase % 1, air = draw()
    // The throat closes quickly: that edge is the voice.
    const pulse = (p < .62 ? Math.sin(Math.PI * p / .62) ** 2 : 0) - .31, x = pulse + (p > .5 && p < .66 ? .9 * (p - .5) / .16 : 0) + .1 * air
    const open = soft((age - .07) / .09)
    let v = 1.1 * (1 - .75 * open) * nose.tick(x).band
    for (const [f, level] of throat) v += open * level * f.tick(x).band
    return .8 * v * soft(age / .03) * soft((length - age) / .16) * (1 - open * .42 * (.5 - .5 * shake))
  })
}

// ---------------------------------------------------------------- the two jokes

// A lip reed that shuts on every turn. Nothing else in the game uses it.
function reed({take}:Shape) {
  const inside = take !== 2, s = new Strip(inside ? 2.55 : 6.75)
  const speak = (out:Strip, t:number, length:number, pitch:(age:number) => number, level:(age:number) => number, seed:number) => {
    const draw = dice(seed), low = new Filter(240, 2.6), high = new Filter(720, 3.4), lid = new Filter(1900, .7), floor = new Filter(48, .7)
    let phase = 0, jitter = 1, size = 1
    out.add(t, length, (age, u) => {
      phase += pitch(age) * jitter / out.rate
      if (phase >= 1) { phase -= 1; jitter = 1 + .06 * draw(); size = 1 + .22 * draw() }
      // Noise only while the lips are open.
      const open = phase < .44 ? Math.sin(Math.PI * phase / .44) ** .8 : 0, x = size * (open * (1 + .3 * draw()) - .24)
      const v = 1.15 * low.tick(x).band + .62 * high.tick(x).band + .25 * x
      return .7 * floor.tick(lid.tick(v).low).high * level(age) * Math.min(1, age * 70) * soft((1 - u) * length / .03)
    })
  }
  if (inside) {
    // "Vaktin": it climbs like a question, sags, and trembles to a stop.
    speak(s, 0, 2.5, t => t < 1.6 ? 110 * (190 / 110) ** soft(t / 1.6) : 190 * (80 / 190) ** soft((t - 1.6) / .75),
      t => (.55 + .45 * soft(t / 1.1)) * (t > 2.35 ? (Math.sin(tau * 22 * t) > -.1 ? .7 : .04) : 1), 62)
    return s
  }
  // "Hver ertu?": a pop, a held breath, and then the same question with a long answer.
  speak(s, 0, .5, t => 120 - 14 * t, t => soft((.5 - t) / .2), 63)
  const roll = (t:number) => t < 1 ? 110 * (190 / 110) ** soft(t) : 190 * (70 / 190) ** soft((t - 1) / 1.8)
  speak(s, 1, 3, roll, t => (.6 + .4 * soft(t / .8)) * (t > 1.4 ? 1 - .28 * (.5 - .5 * Math.sin(tau * 11 * t)) : 1) * (t > 2.8 ? Math.sin(tau * 18 * t) > 0 ? .8 : .1 : 1), 64)
  // The mountain answers 1.75 s later, a fifth lower, 12 dB down and dull.
  const far = new Strip(.95), dull = new Filter(1000, .6)
  speak(far, 0, .9, t => roll(.35 + t * 1.5) / 1.5, t => soft(t / .05) * soft((.9 - t) / .3), 65)
  return s.mix(far.shape(x => dull.tick(x).low).data, 5.75, .28)
}

// ---------------------------------------------------------------- the air of a place

/** A noise that comes round without a seam. */
function seam(s:Strip, whole:number) {
  const n = Math.round(whole * s.rate), over = s.data.length - n, out = new Strip(whole, s.rate)
  for (let i = 0; i < n; i++) {
    const u = i / over
    out.data[i] = i < over ? s.data[i] * Math.sqrt(u) + s.data[n + i] * Math.sqrt(1 - u) : s.data[i]
  }
  return out
}
const overlap = .6
function air(whole:number, fill:(s:Strip, length:number) => void) {
  const s = new Strip(whole + overlap)
  fill(s, whole + overlap)
  return seam(s, whole)
}
// Whole turns of a slow wave, so a gust is back where it began.
const gusts = (t:number, whole:number) => .5 + .25 * Math.sin(tau * t / whole) + .17 * Math.sin(tau * 2 * t / whole + 1.9) + .08 * Math.sin(tau * 5 * t / whole + .7)

const panel:Modes = [[149, 1, .1], [287, .75, .08], [560, .45, .05], [1240, .2, .03]]
const tin:Modes = [[312, 1, .2], [868, .6, .13], [2290, .3, .07]]
const board:Modes = [[141, 1, .11], [318, .6, .08], [520, .35, .05]]

// [from, for, level] in seconds. The dying letter of the unlit sign burns in the
// same steps (tubeLevel in src/cutscene-timeline.ts, half a second into its card).
const tube = [[0, .07, .5], [.22, .1, .75], [.52, .05, .4], [.7, 1.02, 1], [1.84, .06, .5], [1.96, .09, .9]] as const, tubeSeconds = 2.05

export const foley = {
  felt:{lufs:-31, room:'none', make() { // Two bars of black cloth meeting their stops.
    const s = new Strip(.5)
    bump(s, 0, 88, .34, .3, 260)
    rush(s, 0, .2, {from:620, to:260, q:.7, gain:.5, env:u => Math.sin(Math.PI * Math.min(1, u * 3)) * (1 - u) ** 2})
    return s
  }},
  boots:{lufs:-31, varied:true, make:shape => boots(shape, 'gravel')},
  'boots-grass':{lufs:-34, varied:true, make:shape => boots(shape, 'grass')},
  'boots-snow':{lufs:-32, varied:true, make:shape => boots(shape, 'snow')},
  'boots-timber':{lufs:-30, varied:true, make:shape => boots(shape, 'timber')},
  jacket:{lufs:-36, varied:true, make({take}) { // The arm goes out and comes back.
    const s = new Strip(.46)
    rush(s, 0, .2, {from:1300, to:2900, q:.7, gain:.4, seed:take, env:u => Math.sin(Math.PI * u) ** 2})
    rush(s, .17 + .02 * (take % 3), .22, {from:2500, to:1200, q:.7, gain:.26, seed:take + 9, env:u => Math.sin(Math.PI * u) ** 2})
    return s
  }},
  paper:{lufs:-33, varied:true, make({take}) {
    const s = new Strip(.9), draw = dice(take + 3)
    rush(s, 0, .75, {from:3100, to:4200, q:.5, gain:.12, seed:take, env:(u, age) => Math.sin(Math.PI * u) ** 2 * (.6 + .4 * Math.sin(age * 37 + 2 * Math.sin(age * 11)))})
    for (let i = 0; i < 16; i++) burst(s, .05 + .04 * i + .02 * draw(), .012, 2400 + 1500 * draw(), .22 + .15 * draw(), i + take)
    return s
  }},
  rope:{lufs:-32, varied:true, make({take}) {
    const s = new Strip(.8)
    creak(s, 0, .7, 34, 58, .16, [[260, 1, 0], [610, .6, 0], [1180, .3, 0]], take)
    rush(s, 0, .7, {from:1500, q:.6, gain:.05, seed:take, env:u => Math.sin(Math.PI * u)})
    return s
  }},
  cloth:{lufs:-25, varied:true, make({take}) { // A flag snaps once and flutters twice.
    const s = new Strip(.66)
    rush(s, 0, .13, {from:700, to:3400, q:.9, gain:.9, seed:take, env:u => Math.sin(Math.PI * u) ** .6 * (1 - u)})
    burst(s, .075, .05, 1900, 1, take + 3, .6)
    for (const [i, t] of [.17, .26, .345].entries()) rush(s, t, .075, {from:1500, to:700, q:.9, gain:.34 - .08 * i, seed:take + i, env:u => Math.sin(Math.PI * u) * (1 - u)})
    return s
  }},
  sheet:{lufs:-28, rise:.3, loop:3.2, make() { // A duvet cover in a fresh wind.
    return air(3.2, (s, whole) => {
      rush(s, 0, whole, {from:520, q:.5, gain:.34, env:(_, t) => .5 + .5 * gusts(t, 3.2)})
      for (let i = 0; i < 9; i++) {
        const t = .12 + i * .37 + .05 * (i % 3), g = .5 + .4 * ((i * 5) % 7) / 7
        rush(s, t, .11, {from:600, to:2400, q:.8, gain:g, seed:i, env:u => Math.sin(Math.PI * u) ** .7 * (1 - u)})
        burst(s, t + .06, .04, 1500, g * .9, i + 20, .6)
      }
    })
  }},
  chalk:{lufs:-30, varied:true, make({take}) { // Three strokes on a board.
    const s = new Strip(.95)
    for (const [i, [t, length]] of ([[0, .2], [.27, .13], [.5, .34]] as const).entries()) {
      burst(s, t, .015, 2600, .4, take + i)
      rush(s, t, length, {from:3300 + 300 * i, to:3800, q:1.4, gain:.3, seed:take + i, env:(u, age) => soft(u * 8) * soft((1 - u) * 5) * (.6 + .4 * Math.sin(tau * 62 * age))})
      ring(s, t, board, .05)
    }
    return s
  }},
  keys:{lufs:-29, varied:true, make({take}) {
    const s = new Strip(.7), draw = dice(take + 11)
    for (let i = 0; i < 10; i++) { const hz = 3100 + 2100 * (.5 + .5 * draw()); ring(s, .03 + .045 * i + .02 * draw(), [[hz, 1, .09], [hz * 1.47, .6, .06], [hz * 2.09, .3, .03]], .25 * (1 - i / 13)) }
    return s
  }},
  switch:{lufs:-31, make() { const s = new Strip(.14); click(s, 0, .7, 2300); click(s, .035, .5, 3000); ring(s, .035, board, .12); return s }},
  torch:{lufs:-30, make() { const s = new Strip(.5); for (const t of [0, .32]) { click(s, t, .7, 1900); click(s, t + .028, .4, 2600) } return s }},
  key:{lufs:-30, make() { // The handset's key, and the squelch behind it.
    const s = new Strip(.24)
    click(s, 0, .6, 2100)
    click(s, .035, .35, 2700)
    rush(s, .045, .13, {from:2300, q:.6, gain:.24, seed:9, env:u => Math.min(1, u * 20) * (1 - u)})
    return s
  }},
  spoon:{lufs:-30, make() { // It settles against the bowl.
    const s = new Strip(1.1)
    for (const [i, t] of [0, .16, .28, .37, .435, .48].entries()) ring(s, t, [[2680, 1, .16], [4410, .55, .1], [6150, .25, .05]], .4 * .68 ** i)
    return s
  }},
  pour:{lufs:-30, make() { // Bubbles rise in pitch as the cup fills.
    const s = new Strip(1.9), draw = dice(77)
    rush(s, 0, 1.6, {from:900, to:1500, q:.7, gain:.1, env:u => soft(u * 9) * soft((1 - u) * 6)})
    for (let i = 0; i < 70; i++) {
      const u = (i + .5 * draw()) / 70, hz = (560 + 900 * u) * (1 + .3 * draw())
      let phase = 0
      s.add(.04 + 1.5 * u, .035, (age, v) => { phase += hz * (1 + .25 * v) / s.rate; return .2 * Math.sin(tau * phase) * Math.sin(Math.PI * v) * (1 - v) })
    }
    return s
  }},
  plip:{lufs:-27, make() { // One finger in the hot tub.
    const s = new Strip(.5)
    burst(s, 0, .03, 2300, .2)
    for (const [t, hz, g] of [[.015, 820, .8], [.16, 1350, .3], [.235, 1120, .16]] as const) {
      let phase = 0
      s.add(t, .09, (_, u) => { phase += hz * (1 + .45 * u * u) / s.rate; return g * Math.sin(tau * phase) * Math.min(1, u * 14) * (1 - u) ** 2 })
    }
    return s
  }},
  glint:{lufs:-33, make() { const s = new Strip(1.1); ring(s, 0, [[3520, 1, .7], [5274, .5, .5], [7040, .2, .3]], .4, .004); ring(s, .06, [[4699, .6, .6]], .3, .004); return s }},
  file:{lufs:-31, make() { // Three strokes on an axle.
    const s = new Strip(1.5)
    for (const [i, t] of [0, .46, .94].entries()) {
      rush(s, t, .34, {from:2500, to:3700, q:1.1, gain:.5, seed:i, env:(u, age) => Math.sin(Math.PI * u) * (.55 + .45 * Math.sin(tau * 190 * age))})
      ring(s, t + .05, [[1870, .3, .4], [2960, .2, .3]], .14)
    }
    return s
  }},
  door:{lufs:-26, make() { // A latch, the panel, and the air it pushes out.
    const s = new Strip(.7)
    click(s, 0, .5, 2600)
    bump(s, .05, 92, .16, .2, 420)
    ring(s, .05, panel, .5)
    burst(s, .05, .09, 640, .5, 7, .6)
    click(s, .062, .4, 1700)
    return s
  }},
  'tin-door':{lufs:-25, make() { // Twenty-five-year-old doors need a second go.
    const s = new Strip(1.2)
    for (const [t, g] of [[0, .75], [.46, 1]] as const) {
      click(s, t, .4 * g, 2400)
      bump(s, t + .03, 104, .5 * g, .16, 500)
      ring(s, t + .03, tin, .5 * g)
      for (const r of [.07, .11, .135]) ring(s, t + r, tin, .1 * g)
    }
    return s
  }},
  hatch:{lufs:-25, make() { const s = new Strip(.6); bump(s, 0, 88, .16, .24, 360); ring(s, 0, panel, .6); burst(s, 0, .1, 520, .6, 3, .6); click(s, .02, .5, 2000); return s }},
  'barn-door':{lufs:-26, make() {
    const s = new Strip(2.1)
    creak(s, 0, 1.45, 19, 34, .9, [[230, 1, 0], [470, .9, 0], [1150, .6, 0]], 5)
    rush(s, 0, 1.45, {from:420, q:.6, gain:.16, env:u => Math.sin(Math.PI * u)})
    bump(s, 1.5, 96, .34, .22, 460)
    ring(s, 1.5, board, .6)
    burst(s, 1.5, .05, 1300, .4, 2, .6)
    ring(s, 1.62, board, .18)
    return s
  }},
  seat:{lufs:-29, make() { // A tractor seat takes a grandfather.
    const s = new Strip(.75)
    bump(s, 0, 90, .5, .14, 300)
    tone(s, .04, .5, {hz:t => 268 + 46 * Math.sin(tau * 5.4 * t) * Math.exp(-t * 4), gain:.2, voice:'reed', attack:.02, release:.3, open:.3, pair:22, env:(_, t) => Math.exp(-t * 5)})
    creak(s, .03, .3, 70, 44, .06, [[880, 1, 0], [1930, .6, 0]], 3)
    return s
  }},
  ratchet:{lufs:-28, varied:true, make({take}) {
    const s = new Strip(.42)
    for (let i = 0; i < 4; i++) { click(s, i * .052, .42 + .12 * i, 2500 + 180 * (take % 3)); ring(s, i * .052, [[3400, .4, .05]], .2) }
    return s
  }},
  thunk:{lufs:-21, peak:.95, make() { // Wood on wood with the post behind it, then nothing.
    const s = new Strip(.5)
    bump(s, 0, 84, .18, .22, 620)
    ring(s, 0, [[141, 1, .16], [318, .8, .1], [522, .5, .07], [1180, .25, .04]], .7)
    burst(s, 0, .03, 1700, .8, 5, .6)
    // The post is heavy: it leans on the blow instead of letting it spike.
    return s.shape(x => Math.tanh(1.5 * x))
  }},
  creak:{lufs:-28, varied:true, make({pitch, take}) { // Timber at 1, ice at 2.
    const s = new Strip(1.2)
    creak(s, 0, .5, 26 * pitch, 41 * pitch, .4, [[330 * pitch, 1, 0], [760 * pitch, .6, 0], [1640 * pitch, .35, 0]], take)
    creak(s, .62, .42, 38 * pitch, 24 * pitch, .32, [[300 * pitch, 1, 0], [820 * pitch, .6, 0]], take + 4)
    return s
  }},
  windows:{lufs:-28, make() { // Two window motors, not quite together.
    const s = new Strip(1.5)
    for (const [t, k] of [[0, 1], [.07, 1.06]] as const) {
      click(s, t, .2, 1900)
      tone(s, t + .02, 1.16, {hz:a => (208 - 16 * a) * k * (1 - .5 * Math.exp(-a * 26)), gain:.2, voice:'reed', attack:.03, release:.05, open:.6, pair:0})
      tone(s, t + .02, 1.16, {hz:a => (1190 - 90 * a) * k, gain:.035, voice:'reed', attack:.05, release:.05, open:.2, pair:0})
      rush(s, t + .02, 1.16, {from:2600, q:.8, gain:.05, seed:k * 9, env:u => soft(u * 12) * soft((1 - u) * 14)})
      bump(s, t + 1.18, 120, .25, .08)
    }
    return s
  }},
  chirp:{lufs:-25, make() { // An elbow on a key: two chirps and frightened hazard lamps.
    const s = new Strip(1.7)
    for (const t of [0, .13]) tone(s, t, .07, {hz:1760, gain:.4, voice:'reed', attack:.006, release:.02, open:.35, pair:8})
    for (let i = 0; i < 7; i++) click(s, .3 + i * .19, .16, i % 2 ? 1500 : 2100)
    return s
  }},
  slide:{lufs:-24, make() { // A handbrake on gravel, and the stones that arrive after it.
    const s = new Strip(1.9)
    rush(s, 0, 1.35, {from:950, to:420, q:.5, gain:.62, env:(u, t) => soft(u * 14) * (1 - u) ** .8 * (.72 + .28 * Math.sin(tau * 9 * t))})
    grains(s, 0, 1.6, 190, {low:1800, high:5200, ring:.015, gain:.2, env:u => (1 - u) ** .9, seed:4})
    bump(s, 1.3, 70, .4, .2)
    return s
  }},
  rotor:{lufs:-31, rise:.5, loop:2.4, make() { // Four small propellers that never quite agree.
    return air(2.4, (s, whole) => {
      for (const [i, hz] of [184, 191, 203, 211].entries()) tone(s, 0, whole, {hz:t => hz * (1 + .02 * Math.sin(tau * (i + 2) * t / 2.4 + i)), gain:.13, voice:'reed', attack:.002, release:.002, open:.75, pair:0})
      rush(s, 0, whole, {from:3100, q:.6, gain:.16, env:(_, t) => .7 + .3 * Math.sin(tau * 14 * t / 2.4 * 5)})
    })
  }},
  start:{lufs:-25, reach:9, ends:'whole', make:shape => starting(shape, 1)},
  'start-twice':{lufs:-24, reach:9, ends:'whole', make:shape => starting(shape, 2)},
  launch:{lufs:-22, reach:9, ends:'whole', make:leaving},
  bark:{lufs:-23, reach:9, make(shape) { // One stab at the pedal.
    const s = new Strip(.85), run = engine(carOf(shape), .8, pitchOf(shape), t => ({rpm:1100 + 4300 * Math.exp(-(((t - .2) / .13) ** 2)), pedal:t < .2 ? 1 : 0, level:Math.min(1, t * 40) * soft((.8 - t) / .25)}))
    return s.mix(run, 0, 1.4)
  }},
  pop:{lufs:-28, varied:true, room:'valley', reach:40, make({take}) { const s = new Strip(.9); spark(s, 0, take * 3, .6); return s }},
  pops:{lufs:-25, room:'valley', reach:40, make() { // Twenty-four lamps let go, each a step higher than the last.
    const s = new Strip(3.6)
    for (let i = 0; i < 24; i++) spark(s, 2.5 * (i / 23) ** .8, i, .5 - .009 * i)
    return s
  }},
  winddown:{lufs:-24, room:'valley', reach:60, make() { // The valley's motor runs down while the signs go out.
    const s = new Strip(3.6)
    tone(s, 0, 3.2, {hz:t => 218 * Math.exp(-((t / 1.55) ** 1.5)) + 24, gain:.5, voice:'reed', attack:.02, release:.8, open:u => .7 * (1 - u), pair:16, env:u => (1 - u) ** .7})
    tone(s, 0, 2.4, {hz:t => 1240 * Math.exp(-((t / 1.2) ** 1.5)) + 60, gain:.06, voice:'reed', attack:.02, release:.5, open:.2, pair:0, env:u => (1 - u) ** 1.2})
    // One relay for each sign, a third of a second apart.
    for (let i = 0; i < 8; i++) { click(s, i * .35, .3, 1500 - 70 * i); ring(s, i * .35, board, .12) }
    return s
  }},
  buzz:{lufs:-29, ends:'dry', make({seconds = tubeSeconds}) { // A tube that catches three times, nearly holds, and dies with a tick.
    const length = clamp(seconds, .5, 5), s = new Strip(length + .2), k = tubeSeconds / length
    const on = Float32Array.from({length:256}, (_, i) => { const t = (i + .5) / 256 * tubeSeconds; return tube.find(([at, last]) => t >= at && t < at + last)?.[2] ?? 0 })
    const burn = (u:number) => on[Math.min(255, (u * 256) | 0)]
    for (const [at] of tube) click(s, at / k, .16, 3100)
    tone(s, 0, length, {hz:100, gain:.34, voice:'reed', attack:.004, release:.01, open:.95, pair:0, env:burn})
    tone(s, 0, length, {hz:300, gain:.12, voice:'bow', attack:.004, release:.01, open:.9, pair:0, env:burn})
    rush(s, 0, length, {from:4300, q:1, gain:.24, env:burn})
    click(s, length, .5, 2900)
    return s
  }},
  hum:{lufs:-37, rise:.06, loop:2, make:() => air(2, (s, whole) => tone(s, 0, whole, {hz:100, gain:.4, voice:'reed', attack:.001, release:.001, open:(_, t) => .5 + .1 * Math.sin(tau * t), pair:0}))},
  tick:{lufs:-34, make() { const s = new Strip(.12); click(s, 0, .7, 3400); ring(s, 0, [[5200, .3, .06]], .3); return s }},
  thump:{lufs:-24, make() { // A bale takes a car, softly.
    const s = new Strip(1.3)
    bump(s, 0, 76, .5, .3, 620)
    rush(s, 0, .3, {from:820, to:360, q:.5, gain:1.1, env:u => Math.min(1, u * 16) * (1 - u) ** 2})
    grains(s, .06, 1.05, 60, {low:2100, high:5600, ring:.01, gain:.2, env:u => (1 - u) ** 2, seed:6})
    return s
  }},
  clatter:{lufs:-31, make() { // Small split hooves, a trot across the road.
    const s = new Strip(1.8), draw = dice(44)
    for (let i = 0; i < 9; i++) {
      const t = .03 + i * .185 + .012 * draw(), g = .5 + .35 * Math.sin(Math.PI * i / 8)
      ring(s, t, [[760 + 90 * draw(), .8, .03], [1490, .5, .02]], g * .5)
      bump(s, t, 150, g * .3, .06, 700)
      grains(s, t + .006, .05, 5, {low:2000, high:5200, gain:.1 * g, seed:i})
    }
    return s
  }},
  crunch:{lufs:-24, varied:true, make({take}) { // One turnip, one bite, and two thoughtful chews.
    const s = new Strip(1.5)
    const bite = (t:number, g:number, length:number) => {
      burst(s, t, .02, 1500, g, take, .6)
      grains(s, t, length, Math.round(length * 190), {low:900, high:4300, ring:.013, gain:.5 * g, env:u => (1 - u) ** 1.3, seed:take + t * 9})
      rush(s, t, length, {from:1900, to:1100, q:.7, gain:.3 * g, seed:take, env:(u, age) => (1 - u) ** 2 * (.5 + .5 * Math.sin(tau * 47 * age) ** 2)})
    }
    bite(0, 1, .19); bite(.5, .32, .14); bite(.86, .26, .13)
    return s
  }},
  bell:{lufs:-27, reach:60, make() { // Kolla's: dull, two strokes, the pace of a walk.
    const s = new Strip(1.3)
    for (const [t, g] of [[0, 1], [.3, .62]] as const) { ring(s, t, [[1240, 1, .55], [2210, .5, .34], [3480, .22, .16], [618, .18, .3]], .4 * g, .001); click(s, t, .1 * g, 3100) }
    return s
  }},
  bleat:{lufs:-24, reach:40, varied:true, make:bleat},
  cheer:{lufs:-27, rise:.35, loop:4, reach:12, make() { // Forty people a little way off. No single voice in it.
    return air(4, (s, whole) => {
      const draw = dice(404)
      for (let i = 0; i < 44; i++) {
        const length = .45 + .3 * (.5 + .5 * draw()), t = (.5 + .5 * draw()) * (whole - length), hz = (i % 3 ? 300 : 165) * (1 + .22 * draw()), lift = 1 + .22 * draw()
        const mouth = [new Filter(i % 2 ? 720 : 520, 4), new Filter(i % 2 ? 1180 : 1900, 6)], g = .1 + .05 * draw()
        let phase = 0
        s.add(t, length, (age, u) => {
          phase += hz * (1 + (lift - 1) * u) * (1 + .012 * Math.sin(age * 34 + i)) / s.rate
          phase -= phase | 0
          const x = 1 - 2 * phase
          return g * Math.sin(Math.PI * u) ** .7 * (mouth[0].tick(x).band + .6 * mouth[1].tick(x).band)
        })
      }
      rush(s, 0, whole, {from:950, q:.5, gain:.05, env:() => 1})
      for (let i = 0; i < 46; i++) burst(s, (.5 + .5 * draw()) * (whole - .05), .016, 1250 + 350 * draw(), .3, i, .9)
    })
  }},
  wind:{lufs:-34, rise:.6, room:'none', loop:9, make:() => air(9, (s, whole) => {
    const body = new Filter(190, .5), edge = new Filter(1250, 1.1), w = dice(5)
    let i = 0
    s.add(0, whole, t => {
      const g = gusts(t, 9), x = w()
      if (!(i++ & 31)) { body.tune(130 + 190 * g); edge.tune(800 + 900 * g) }
      return .8 * (.35 + g) * body.tick(x).band + .14 * g * g * edge.tick(x).band
    })
  })},
  gust:{lufs:-29, room:'none', make() {
    const s = new Strip(2.4)
    rush(s, 0, 2.4, {from:220, to:340, q:.6, gain:.8, env:u => Math.sin(Math.PI * u ** .7) ** 2})
    rush(s, .1, 2.1, {from:900, to:1700, q:1.2, gain:.16, seed:6, env:u => Math.sin(Math.PI * u ** .7) ** 3})
    return s
  }},
  surf:{lufs:-35, rise:.8, room:'none', loop:9.5, make:() => air(9.5, (s, whole) => { // A swell far below the road.
    for (const [t, length, g] of [[0, whole, .16], [.4, 5.2, .5], [4.9, 4.7, .42]] as const) {
      rush(s, t, length, {from:260, to:190, q:.5, gain:g, seed:t + 2, env:u => length === whole ? 1 : Math.sin(Math.PI * u ** .8) ** 1.5})
      rush(s, t + (length === whole ? 0 : 1.1), length === whole ? length : length - 1.2, {from:2100, to:3000, q:.5, gain:g * .14, seed:t + 3, env:u => length === whole ? .4 : Math.sin(Math.PI * u ** .55) ** 2})
    }
  })},
  snowfall:{lufs:-42, rise:.8, room:'none', loop:6, make:() => air(6, (s, whole) => { // The hush itself, and a flake here and there.
    rush(s, 0, whole, {from:420, q:.6, gain:.4, part:'low', env:(_, t) => .8 + .2 * gusts(t, 6)})
    grains(s, 0, whole, 26, {low:3200, high:6200, ring:.012, gain:.012, seed:8})
  })},
  meadow:{lufs:-33, rise:.8, room:'none', loop:11, make:() => air(11, (s, whole) => { // Áin over stones, a plover, and a snipe drumming above.
    rush(s, 0, whole, {from:780, q:.5, gain:.16, env:(_, t) => .8 + .2 * gusts(t, 11)})
    const draw = dice(17)
    for (let i = 0; i < 260; i++) {
      const hz = 620 * (1 + .5 * draw()) * (i % 3 ? 1 : 1.9), t = (.5 + .5 * draw()) * (whole - .05)
      let phase = 0
      s.add(t, .03, (_, u) => { phase += hz * (1 + .2 * u) / s.rate; return .035 * Math.sin(tau * phase) * Math.sin(Math.PI * u) * (1 - u) })
    }
    for (const [t, g] of [[2.1, 1], [8.3, .7]] as const) for (const [d, from, to, length] of [[0, 2350, 2050, .26], [.3, 2020, 1920, .34]] as const)
      tone(s, t + d, length, {hz:a => from + (to - from) * a / length, gain:.05 * g, voice:'flute', attack:.05, release:.12, open:.1, pair:0})
    for (const t of [4.4, 9.1]) rush(s, t, 1.8, {from:285, to:350, q:6, gain:1.3, seed:t, env:(u, a) => Math.sin(Math.PI * u) ** 2 * (.5 + .5 * Math.sin(tau * 11 * a)) ** 1.5})
  })},
  steam:{lufs:-35, rise:.4, loop:3, make:() => air(3, (s, whole) => {
    rush(s, 0, whole, {from:3600, q:.5, gain:.3, env:(_, t) => .75 + .25 * gusts(t, 3)})
    grains(s, 0, whole, 40, {low:420, high:980, ring:.05, gain:.05, seed:3})
  })},
  hiss:{lufs:-30, room:'none', ends:'dry', make({seconds = 1.4}) { // A station being looked for.
    const length = clamp(seconds, .4, 14), s = new Strip(length + .1)
    rush(s, 0, length, {from:2400, to:3300, q:.5, gain:.3, env:(u, t) => soft(t * 12) * soft((1 - u) * length / .12) * (.72 + .28 * Math.sin(t * 47) * Math.sin(t * 13))})
    tone(s, .08, length - .12, {hz:t => 1500 - 900 * Math.min(1, t / 1.6) + 170 * Math.sin(t * 9), gain:.05, voice:'flute', attack:.1, release:.1, open:0, pair:0, env:(_, t) => .2 + .8 * Math.exp(-t * 1.1)})
    const draw = dice(23)
    for (let i = 0; i < length * 5; i++) burst(s, (.5 + .5 * draw()) * length, .01, 1800 + 900 * draw(), .2 + .15 * draw(), i)
    return s
  }},
  // Individual blasts on a rival's card have a hard end on the scene clock.
  horn:{lufs:-20, reach:30, room:'none', make({pitch,seconds=.15}) {
    const s=new Strip(seconds)
    honk(s,0,Math.max(.01,seconds-.05),{horn:'car',pitch})
    return s
  }},
  'horn-tractor':{lufs:-22, reach:30, make({pitch}) { const s = new Strip(.7); honk(s, 0, .42, {horn:'tractor', pitch}); return s }},
  beep:{lufs:-23, reach:30, make() { const s = new Strip(.25); honk(s, 0, .07, {horn:'car', pitch:1.04}); return s }},
  reed:{lufs:-24, make:reed},
} satisfies Record<string, Recipe>
function spark(s:Strip, t:number, step:number, gain:number) {
  // Up the five notes of D, over and over, as the lamp flies off.
  const note = 74 + [0, 2, 4, 7, 9][step % 5] + 12 * Math.min(2, (step / 10) | 0)
  burst(s, t, .03, 2600, gain * .7, step, .6)
  bump(s, t, 190, gain * .35, .05, 900)
  ring(s, t + .004, [[midi(note), 1, .34], [midi(note) * 2.76, .3, .14]], gain * .5, .002)
}
const signatures = Object.fromEntries((Object.keys(hornSignatures) as HornWho[]).map(who =>
  ['horn-' + who, {lufs:-22, reach:30, make:() => signature(who)}])) as unknown as Record<`horn-${HornWho}`, Recipe>

/** Everything that makes a sound. hush makes none: the player quiets the rest. */
export const recipes:Readonly<Record<Exclude<SceneCueName, 'hush'>, Recipe>> = {...stings, ...ghosts, ...foley, ...signatures}

// With the faders of a new player (src/profile.ts) the effects leave this much
// lower than they were made. The levels in the table are what is heard.
export const faderLoss = 4.5
export interface CueShape extends Partial<Shape> { room?:SceneRoom }
/** One cue, finished: in its place, at its level, in two ears. */
export function renderScene(name:SceneCueName, {room = 'yard', ...shape}:CueShape = {}):Sounding {
  if (name === 'hush') return {left:new Float32Array(1), right:new Float32Array(1)}
  const recipe = recipes[name], where = recipe.room ?? room, tail = where === 'none' ? 0 : tailOf(rooms[where])
  const seconds = shape.seconds && recipe.ends === 'whole' ? shape.seconds - tail : shape.seconds
  const s = recipe.make({pitch:1, take:1, ...shape, seconds})
  const loop = recipe.loop
  let left = s.data, right = s.data
  if (where !== 'none') ({left, right} = place(s, rooms[where]))
  else right = left.slice()
  if (loop) {
    left = fold(left, loop); right = fold(right, loop)
    if (recipe.rise) ({left, right} = turned(left, right))
  }
  else {
    // Whatever still sounds at the end closes within 20 ms.
    const n = left.length, close = Math.min(n, Math.round(.02 * stripRate))
    for (let i = 0; i < close; i++) { left[n - 1 - i] *= i / close; right[n - 1 - i] *= i / close }
  }
  loud([left, right], recipe.lufs + faderLoss, recipe.peak ?? .8)
  return {left, right, loop}
}
/** Air has no first beat, so its turn begins where it is quietest: it starts and stops without a click. */
function turned(left:Float32Array, right:Float32Array) {
  const n = left.length, size = (i:number) => Math.abs(left[(i + n) % n]) + Math.abs(right[(i + n) % n])
  let at = 0, best = Infinity
  for (let i = 0; i < .1 * stripRate; i++) { const v = size(i - 1) + size(i); if (v < best) { best = v; at = i } }
  const turn = (x:Float32Array) => { const y = new Float32Array(n); y.set(x.subarray(at)); y.set(x.subarray(0, at), n - at); return y }
  return {left:turn(left), right:turn(right)}
}
const both = ({left, right}:Sounding) => left.map((v, i) => .5 * (v + right[i]))
/** The same in one ear, for a test or a tool. */
export const renderCue = (name:SceneCueName, shape?:CueShape):Float32Array => both(renderScene(name, shape))
export function renderBed(name:BedName, seconds:number):Float32Array {
  const song = renderSong(name, seconds), once = both(song)
  if (!song.loop) return once
  const out = new Float32Array(Math.ceil(seconds * stripRate))
  for (let i = 0; i < out.length; i++) out[i] = once[i % once.length]
  return out
}
