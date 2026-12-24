import { Band, rng, type Rng, type Samples } from './sound-kernel'

// The animals of Ingjaldssandur as small instruments. Each call is computed
// from a pitch line, a source and a throat; nothing here is a recording, and
// nothing is a person. Six takes of every kind, so no two in a row are alike.

export type Creature = 'ewe' | 'lamb' | 'kolla' | 'plover' | 'dog'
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
                 {gain = 1, second = .08, air = .02, attack = .025, release = .05} = {}) {
  const start = Math.round(from * rate), count = Math.min(out.length - start, Math.round(seconds * rate))
  let phase = 0
  for (let i = 0; i < count; i++) {
    const t = i / rate
    phase += pitch(t) / rate
    out[start + i] += gain * hull(t, seconds, attack, release) *
      (Math.sin(tau * phase) + second * Math.sin(2 * tau * phase) + air * (random() * 2 - 1))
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
  ewe: (rate, random, take) => bleat(rate, random, [134, 178, 149, 168, 141, 158][take % 6], .48 + .1 * random(), .96 + .1 * random()),
  lamb: (rate, random, take) => bleat(rate, random, [342, 436, 378, 412, 356, 395][take % 6], .36 + .1 * random(), 1.34 + .1 * random()),
  // Higher than any other ewe, longer, and it turns up at the end, as if she asks.
  kolla: (rate, random) => bleat(rate, random, 206 + 5 * random(), .92 + .12 * random(), 1.08, 1.17),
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
// Each voice keeps the dice it has always had, so its six takes stay the same.
const lots: Readonly<Record<Creature, number>> = {ewe: 0, lamb: 1, kolla: 2, plover: 7, dog: 12}

// The loudest tenth of a second sits at -20 dBFS in every call, so a gain in the
// cast (src/ambience-places.ts) is a level and not a guess.
export function call(kind: Creature, take: number, rate = creatureRate): Samples {
  const out = recipes[kind](rate, rng(4001 + 613 * lots[kind] + 97 * take), take)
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
