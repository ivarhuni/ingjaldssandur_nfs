import { Band, rng, type Rng, type Samples } from './sound-kernel'

// The animals of Ingjaldssandur as small instruments. Each call is computed
// from a pitch line, a source and a throat; nothing here is a recording, and
// nothing is a person. Six takes of every kind, so no two in a row are alike.

export type Creature = 'ewe' | 'lamb' | 'kolla' | 'bell' | 'snipe' | 'eider' | 'tern' | 'plover' | 'oystercatcher' | 'raven' | 'ptarmigan' | 'door' | 'dog'
export const takesEach = 6
export const creatureRate = 24000

const tau = 2 * Math.PI
const amp = (db: number) => 10 ** (db / 20)
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }
// In over the first part, out over the last, both in seconds.
const hull = (t: number, length: number, attack: number, release: number) => ease(t / attack) * ease((length - t) / release)
// A line through points [seconds, value].
function line(points: readonly (readonly [number, number])[]) {
  return (t: number) => {
    let i = 1
    while (i < points.length - 1 && t > points[i][0]) i++
    const [a, from] = points[i - 1], [b, to] = points[i]
    return from + (to - from) * ease((t - a) / (b - a))
  }
}
const samples = (seconds: number, rate: number): Samples => new Float32Array(Math.ceil(seconds * rate))

interface Throat { hz: number; q: number; gain: number }
interface Voice {
  seconds: number; attack: number; release: number
  pitch(t: number): number
  // How far the throat has opened: closed is the m of meh.
  open?(t: number): number
  shake?: {rate: number; loud: number; pitch: number}
  rough?: number    // pitch noise from one pulse to the next
  breath: number
  throat: readonly Throat[]
}
// Breath through a slit makes a pulse a cycle. The throat colours it.
function sing(out: Samples, rate: number, from: number, v: Voice, random: Rng, gain = 1) {
  const start = Math.round(from * rate), count = Math.min(out.length - start, Math.round(v.seconds * rate))
  const formants = v.throat.map(f => new Band(rate, f.hz, f.q)), nose = new Band(rate, 250, 3)
  let phase = 0, off = 1, size = 1, last = 0
  for (let i = 0; i < count; i++) {
    const t = i / rate, wobble = v.shake ? Math.sin(tau * v.shake.rate * t) : 0
    phase += v.pitch(t) * off * (1 + (v.shake?.pitch ?? 0) * wobble) / rate
    if (phase >= 1) {
      phase -= 1
      off = 1 + (v.rough ?? .01) * (random() * 2 - 1)
      size = 1 - (v.rough ?? .01) * 3 * random()
    }
    // The slit opens slowly and snaps shut. The snap is what rings the throat.
    const flow = phase < .42 ? .5 - .5 * Math.cos(Math.PI * phase / .42) : phase < .56 ? Math.cos(Math.PI / 2 * (phase - .42) / .14) : 0
    const source = (flow - last) * rate / 9000 * size + v.breath * (random() * 2 - 1) * (.35 + flow)
    last = flow
    const open = v.open?.(t) ?? 1
    let x = 0
    nose.step(source)
    for (let k = 0; k < formants.length; k++) { formants[k].step(source); x += formants[k].band * v.throat[k].gain }
    x = x * open + nose.band * (1 - open) * .9
    out[start + i] += gain * x * hull(t, v.seconds, v.attack, v.release) * (1 - (v.shake?.loud ?? 0) * (.5 - .5 * wobble))
  }
}

// A whistle: one line of pitch, a little of its octave, a little air.
function whistle(out: Samples, rate: number, from: number, seconds: number, pitch: (t: number) => number, random: Rng,
                 {gain = 1, second = .08, third = 0, air = .02, attack = .025, release = .05, buzz = 0, buzzHz = 100} = {}) {
  const start = Math.round(from * rate), count = Math.min(out.length - start, Math.round(seconds * rate))
  let phase = 0
  for (let i = 0; i < count; i++) {
    const t = i / rate
    phase += pitch(t) / rate
    const rasp = buzz ? 1 - buzz * (.5 + .5 * Math.sin(tau * buzzHz * t + 2 * Math.sin(tau * 17 * t))) : 1
    out[start + i] += gain * hull(t, seconds, attack, release) * rasp *
      (Math.sin(tau * phase) + second * Math.sin(2 * tau * phase) + third * Math.sin(3 * tau * phase) + air * (random() * 2 - 1))
  }
}

function bleat(rate: number, random: Rng, base: number, seconds: number, size: number, turn = 0): Samples {
  const out = samples(seconds + .05, rate)
  sing(out, rate, 0, {
    seconds, attack: .05, release: .16, breath: .05, rough: .022,
    pitch: line([[0, base * .9], [.16, base * 1.08], [seconds * .7, base], [seconds, base * (turn || .86)]]),
    open: line([[0, .05], [.1 + .05 * random(), 1], [seconds, 1]]),
    // Meh-eh-eh: the shake is in the loudness more than in the pitch.
    shake: {rate: 7.6 + .9 * random(), loud: .74, pitch: .035},
    throat: [{hz: 650 * size, q: 6, gain: 1}, {hz: 1400 * size, q: 8, gain: .62}, {hz: 2600 * size, q: 9, gain: .3}],
  }, random)
  return out
}

const recipes: Readonly<Record<Creature, (rate: number, random: Rng, take: number) => Samples>> = {
  ewe: (rate, random, take) => bleat(rate, random, [134, 178, 149, 168, 141, 158][take % 6], .72 + .5 * random(), .96 + .1 * random()),
  lamb: (rate, random, take) => bleat(rate, random, [342, 436, 378, 412, 356, 395][take % 6], .4 + .28 * random(), 1.34 + .1 * random()),
  // Higher than any other ewe, longer, and it turns up at the end, as if she asks.
  kolla: (rate, random) => bleat(rate, random, 206 + 5 * random(), .92 + .12 * random(), 1.08, 1.17),

  // A small iron bell on a collar: dull, quickly over, never twice as hard.
  bell(rate, random) {
    const out = samples(.5, rate), hard = .75 + .25 * random()
    for (const [hz, decay, gain] of [[1240, .115, 1], [2210, .072, .5 * hard], [3480, .041, .28 * hard], [612, .05, .22]]) {
      const bent = hz * (1 + .003 * (random() - .5)), phase = .3 * random()
      for (let i = 0; i < out.length; i++) {
        const t = i / rate
        out[i] += gain * Math.sin(tau * bent * t + phase) * Math.exp(-t / decay) * Math.min(1, t / .0012)
      }
    }
    for (let i = 0, last = 0; i < rate * .006; i++) { last += (random() * 2 - 1 - last) * .5; out[i] += .35 * last * (1 - i / (rate * .006)) }
    return out
  },

  // Hrossagaukur: not a voice but two tail feathers in the dive. A hum near
  // 300 Hz that beats eleven times a second and swells as the bird comes down.
  snipe(rate, random) {
    const seconds = 1.8, out = samples(seconds + .15, rate), beat = 10.6 + .8 * random(), top = 336 + 14 * random()
    const hum = new Band(rate, 280, 7), over = new Band(rate, 560, 8), soft = new Band(rate, 900)
    const pitch = line([[0, 275], [1.25, top], [seconds, 290]])
    for (let i = 0; i < out.length; i++) {
      const t = i / rate, hz = pitch(t)
      if (i % 32 === 0) { hum.tune(hz); over.tune(hz * 2) }
      const x = random() * 2 - 1
      hum.step(x)
      over.step(x)
      const pulse = .5 + .5 * Math.sin(tau * beat * t - 1.2)
      out[i] = soft.step(hum.band + .3 * over.band) * (.08 + .92 * pulse ** 1.4) * ease(t / 1.1) ** 1.5 * ease((seconds + .1 - t) / .4)
    }
    return out
  },

  // Æðarbliki: a soft, astonished ah-OOO. Now and then only the OOO.
  eider(rate, random, take) {
    const seconds = [1.2, .74, 1.02, .86, 1.36, .62][take % 6], out = samples(seconds + .05, rate), base = 372 + 118 * random()
    const top = .2 + .34 * random(), leap = 1.2 + .28 * random()
    sing(out, rate, 0, {seconds, attack: .13, release: .34, breath: .025, rough: .004,
      pitch: line([[0, base * (take % 2 ? 1.02 : .78)], [top * .5, base * .94], [top, base * leap], [seconds, base * (.76 + .16 * random())]]),
      throat: [{hz: 520, q: 2.2, gain: 1}, {hz: 900, q: 4, gain: .22}]}, random)
    // Lips closing: the top goes first.
    const lips = new Band(rate, 1500)
    for (let i = 0; i < out.length; i++) {
      if (i % 32 === 0) lips.tune(1500 - 900 * ease((i / rate - top * .5) / .3))
      out[i] = lips.step(out[i])
    }
    return out
  },

  // Kría says her own name: a hard krii and a falling a. Every third take scolds.
  tern(rate, random, take) {
    const out = samples(.62, rate), top = 3750 + 420 * random()
    if (take % 3 === 2) {
      for (let i = 0; i < 4; i++) whistle(out, rate, i * .105 + .02 * random(), .052, t => top * (1.04 - 2.2 * t), random,
        {second: .34, third: .12, air: .25, attack: .006, release: .02, buzz: .5, buzzHz: 140, gain: .8 + .2 * random()})
      return out
    }
    whistle(out, rate, 0, .15 + .03 * random(), line([[0, top * .9], [.05, top], [.16, top * .95]]), random,
      {second: .4, third: .16, air: .22, attack: .012, release: .03, buzz: .62, buzzHz: 118})
    whistle(out, rate, .17, .3 + .08 * random(), line([[0, top * .98], [.1, top * .86], [.36, top * .62]]), random,
      {second: .46, third: .2, air: .3, attack: .012, release: .16, buzz: .72, buzzHz: 92})
    return out
  },

  // Heiðlóa: a sad tlui on the odd takes, dirrin-dí on the even ones.
  plover(rate, random, take) {
    const out = samples(1.15, rate), f = 1690 + 170 * random(), soft = {second: .05, air: .012}
    if (take % 2) {
      whistle(out, rate, 0, .44, line([[0, f * 1.07], [.16, f * 1.12], [.44, f * .86]]), random, {...soft, attack: .05, release: .12})
      return out
    }
    whistle(out, rate, 0, .13, t => f * (1 + .035 * Math.sin(tau * 21 * t)), random, {...soft, gain: .8})
    whistle(out, rate, .17, .1, line([[0, f * 1.02], [.1, f * 1.1]]), random, {...soft, gain: .75})
    whistle(out, rate, .31, .5, line([[0, f * 1.3], [.12, f * 1.36], [.5, f * 1.14]]), random, {...soft, attack: .04, release: .2})
    return out
  },

  // Tjaldur: a row of bright peeps that hurries.
  oystercatcher(rate, random, take) {
    const count = 3 + take % 4, out = samples(1.5, rate), f = 2480 + 260 * random()
    for (let i = 0, at = 0; i < count; i++) {
      whistle(out, rate, at, .115, line([[0, f * .86], [.035, f * 1.16], [.115, f]]), random,
        {second: .2, third: .07, air: .04, attack: .009, release: .04, gain: .7 + .3 * (i / count)})
      at += .25 - .022 * i + .02 * random()
    }
    return out
  },

  // Hrafn: krunk, from deep in the chest.
  raven(rate, random, take) {
    const calls = 1 + take % 3, out = samples(.1 + calls * .46, rate), base = 178 + 42 * random()
    for (let i = 0; i < calls; i++) sing(out, rate, i * (.41 + .05 * random()), {
      seconds: .24 + .08 * random(), attack: .016, release: .1, breath: .28, rough: .13,
      pitch: line([[0, base * .9], [.06, base * 1.12], [.3, base * .74]]),
      throat: [{hz: 820 + 90 * random(), q: 4, gain: 1}, {hz: 1390, q: 5, gain: .85}, {hz: 2350, q: 6, gain: .32}]}, random, 1 - .12 * i)
    return out
  },

  // Rjúpa: a dry croak that runs down like a coin on a table.
  ptarmigan(rate, random) {
    const out = samples(1.5, rate), hz = 1080 + 140 * random()
    let gap = .031
    for (let at = .01, i = 0; at < 1.35; i++) {
      const start = Math.round(at * rate), hard = .5 + .5 * Math.min(1, i / 8), bent = hz * (.96 + .08 * random())
      for (let k = 0; k < rate * .03 && start + k < out.length; k++) {
        const t = k / rate
        out[start + k] += hard * Math.exp(-t / .0068) * (Math.sin(tau * bent * t) + .55 * Math.sin(tau * bent * 1.83 * t) + .3 * (random() * 2 - 1))
      }
      gap *= i < 10 ? 1.01 : 1.085
      at += gap * (.94 + .12 * random())
    }
    return out
  },

  // A byre door across the yard: the hinge, then the latch.
  door(rate, random) {
    const swing = .5 + .55 * random(), out = samples(swing + .75, rate), hinge = .85 + .4 * random()
    sing(out, rate, 0, {seconds: swing, attack: .1, release: .12, breath: .02, rough: .09,
      pitch: line([[0, 46], [swing * (.3 + .4 * random()), 88 + 50 * random()], [swing, 52 + 24 * random()]]),
      throat: [{hz: 610 * hinge, q: 9, gain: 1}, {hz: 1130 * hinge, q: 12, gain: .7}, {hz: 1870 * hinge, q: 14, gain: .3}]}, random, .9)
    // Shut, and the latch a moment after. Wood on wood, not a drum.
    const latch = .09 + .16 * random()
    for (const [late, hz, decay, gain] of [[0, 138, .05, .5], [0, 262, .04, .55], [0, 590, .02, .4], [latch, 1260, .012, .34], [latch, 2140, .008, .2]]) {
      const at = Math.round((swing + .1 + late) * rate), bent = hz * (.93 + .14 * random())
      for (let k = 0; at + k < out.length; k++) out[at + k] += gain * Math.sin(tau * bent * k / rate) * Math.exp(-k / rate / decay) * Math.min(1, k / 20)
    }
    return out
  },

  // The sheepdog: high, hard and quickly over, often two in a breath. Voff.
  dog(rate, random, take) {
    const twice = take % 3 !== 0, out = samples(twice ? .46 : .24, rate), base = 430 + 90 * random()
    for (let i = 0; i < (twice ? 2 : 1); i++) {
      const long = .13 + .04 * random(), up = base * (1 + .06 * i)
      sing(out, rate, i * (.2 + .03 * random()), {seconds: long, attack: .008, release: .06, breath: .30, rough: .07,
        pitch: line([[0, up * .8], [long * .28, up * 1.55], [long, up * .72]]), open: line([[0, .3], [long * .25, 1], [long, .35]]),
        throat: [{hz: 880, q: 3.2, gain: 1}, {hz: 1650, q: 4.5, gain: .8}, {hz: 3100, q: 6, gain: .32}]}, random, i ? .85 : 1)
    }
    return out
  },
}
export const creatures = Object.keys(recipes) as Creature[]

// The loudest tenth of a second sits at -20 dBFS in every call, so a gain in the
// cast (src/ambience-places.ts) is a level and not a guess.
export function call(kind: Creature, take: number, rate = creatureRate): Samples {
  const out = recipes[kind](rate, rng(4001 + 613 * creatures.indexOf(kind) + 97 * take), take)
  const window = Math.round(rate * .1)
  let sum = 0, most = 0, mean = 0
  for (const x of out) mean += x / out.length
  for (let i = 0; i < out.length; i++) {
    out[i] -= mean
    sum += out[i] * out[i] - (i >= window ? out[i - window] ** 2 : 0)
    most = Math.max(most, sum)
  }
  const gain = amp(-20) / Math.sqrt(most / window)
  const end = Math.min(120, out.length >> 2)
  for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, i / 24, (out.length - i) / end)
  return out
}
