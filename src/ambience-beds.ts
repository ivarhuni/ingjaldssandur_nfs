import { addAround, Band, rng, type Rng, type Samples, type Work } from './sound-kernel'

// The long loops under the valley: surf, water, grass, wind, wires, tin, snow,
// ice, a rope on a pole, flags, tubes, a tractor and a radio. 23, 29, 31 and
// 37 s long, so the pattern of two together does not come round in a drive.
// Every event that passes the end wraps into the start: there is no seam.

export const bedRate = 24000
const tau = 2 * Math.PI
const amp = (db: number) => 10 ** (db / 20)
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }

type Fill = (loop: Samples, rate: number, random: Rng) => Generator<void, void>
export interface Bed { seconds: 23 | 29 | 31 | 37; rate?: number; fill: Fill }

// How often a loop lets the frame breathe.
const breath = 2048

// Noise that has no end: the last part is mixed over the first.
function* endless(loop: Samples, rate: number, make: () => (i: number) => number, seam = .7) {
  const step = make(), n = Math.round(seam * rate)
  const head = new Float32Array(n)
  for (let i = 0; i < loop.length + n; i++) {
    const x = step(i % loop.length)
    if (i < n) head[i] = x
    if (i < loop.length) loop[i] += x
    else {
      const k = (i - loop.length) / n
      const at = i - loop.length
      loop[at] += x * Math.cos(k * Math.PI / 2) + head[at] * (Math.sin(k * Math.PI / 2) - 1)
    }
    if (i % breath === breath - 1) yield
  }
}
// A slow line that meets itself at the end of the loop, 0 to 1.
function drift(random: Rng, seconds: number, cycles: readonly number[]) {
  const parts = cycles.map(c => ({w: tau * c / seconds, p: tau * random(), a: 1 / Math.sqrt(cycles.length)}))
  return (t: number) => clamp(.5 + .5 * parts.reduce((x, {w, p, a}) => x + a * Math.sin(w * t + p), 0))
}
// A struck or popped body: a few modes that die away.
function struck(rate: number, modes: readonly (readonly [hz: number, decay: number, gain: number])[], attack = .0008) {
  const length = Math.round(rate * Math.max(...modes.map(m => m[1])) * 5), out = new Float32Array(length)
  for (const [hz, decay, gain] of modes) {
    // A ringing filter instead of a sine and a power on every sample.
    const r = Math.exp(-1 / (decay * rate)), w = tau * hz / rate, a = 2 * r * Math.cos(w), b = -r * r
    let y = 0, before = -gain * Math.sin(w) / r
    for (let i = 0, n = Math.min(length, Math.ceil(decay * 7 * rate)); i < n; i++) {
      out[i] += y
      const next = a * y + b * before
      before = y
      y = next
    }
  }
  for (let i = 0, n = Math.ceil(attack * rate); i < n; i++) out[i] *= i / n
  return out
}
// An air bubble rings at 3.26 / radius, in hertz and metres, and turns up a
// little as it reaches the surface.
export const bubbleHz = (radius: number) => 3.26 / radius
function bubble(rate: number, radius: number, bend: number) {
  const hz = bubbleHz(radius), decay = .0045 + 6 / hz, out = new Float32Array(Math.round(rate * decay * 5))
  for (let i = 0, phase = 0; i < out.length; i++) {
    const t = i / rate
    phase += hz * (1 + bend * t / decay) / rate
    out[i] = Math.sin(tau * phase) * Math.exp(-t / decay) * Math.min(1, t / .001)
  }
  return out
}
// Sixty sizes from 15 mm to .7 mm, close enough together that no ear counts them.
export function bubbles(rate: number, random: Rng) {
  const least = .0007, steps = 60, span = Math.log2(.015 / least)
  const bank = Array.from({length: steps}, (_, i) => bubble(rate, least * 2 ** (span * i / (steps - 1)), .05 + .12 * random()))
  return (radius: number) => bank[Math.max(0, Math.min(steps - 1, Math.round(Math.log2(radius / least) / span * (steps - 1))))]
}

// One swell is a rumble that comes closer, a crash, a hiss up the sand and
// pebbles going back with the water.
function surf(gaps: readonly number[], crash: number, hiss: number): Fill {
  return function* (loop, rate, random) {
    const seconds = loop.length / rate
    let at = 0
    // A wave does not fall all at once: it breaks in four places along the beach.
    const waves = gaps.map(gap => {
      const wave = {at, size: .68 + .32 * random(), gap, breaks: Array.from({length: 4}, (_, k) =>
        ({late: k * (.22 + .5 * random()), quick: .3 + .75 * random(), size: (k ? .3 + .55 * random() : .8), fade: .7 + .9 * random()}))}
      at += gap
      return wave
    })
    const rumble = new Band(rate, 130), body = new Band(rate, 620, .55), foam = new Band(rate, 3600, .5), top = new Band(rate, 6800)
    const deep = drift(random, seconds, [2, 5])
    // The shape of the waves, 375 times a second: an envelope needs no more.
    const every = 64, steps = Math.ceil(loop.length / every) + 1
    const shape = Array.from({length: 4}, () => new Float32Array(steps + 1))
    for (let n = 0; n <= steps; n++) {
      const t = (n % (steps - 1)) * every / rate
      let near = 0, wall = 0, wash = 0, open = 0
      for (const w of waves) {
        for (const age of [t - w.at - 3, t - w.at - 3 + seconds, t - w.at - 3 - seconds]) {
          if (age < -3.2 || age > 11) continue
          const last = ease((11 - age) / 2.5)
          near += w.size * ease((age + 3.2) / 3.1) * (age > 0 ? Math.exp(-age / 1.3) : 1) * last
          if (age < -.4) continue
          for (const b of w.breaks) {
            const a = age + .4 - b.late
            if (a <= 0) continue
            const fall = Math.exp(-Math.max(0, a - b.quick) / b.fade)
            wall += .62 * w.size * b.size * ease(a / b.quick) * fall * last
            open = Math.max(open, w.size * b.size * ease(a / b.quick) * Math.exp(-Math.max(0, a - b.quick) / 1.6) * last)
          }
          wash += w.size * ease((age - .1) / 1.5) * Math.exp(-Math.max(0, age - 1.4) / 1.9) * last
        }
      }
      shape[0][n] = near
      shape[1][n] = wall
      shape[2][n] = wash
      shape[3][n] = open
      if (n % 1024 === 0) yield
    }
    yield* endless(loop, rate, () => i => {
      const x = random() * 2 - 1, n = Math.floor(i / every), k = i / every - n
      const [near, wall, wash] = [shape[0][n] + k * (shape[0][n + 1] - shape[0][n]), shape[1][n] + k * (shape[1][n + 1] - shape[1][n]), shape[2][n] + k * (shape[2][n + 1] - shape[2][n])]
      if (!k) { body.tune(430 + 900 * shape[3][n]); foam.tune(2400 + 2600 * shape[3][n]) }
      rumble.step(x)
      body.step(x)
      foam.step(x)
      return rumble.low * (.34 + .16 * deep(i / rate) + 2.3 * near) + body.band * wall * 1.5 * crash + top.step(foam.high) * (.012 + .34 * wash * hiss)
    })
    // Back down the beach: small stones, more of them than one can count.
    const drops = bubbles(rate, random)
    for (const w of waves) {
      for (let k = 0; k < 420 * crash; k++) {
        const u = random(), late = w.at + 3 + 2.2 + 3.1 * u ** .8
        const radius = .0011 + .0022 * random()
        const click = random() < .55 ? drops(radius) : struck(rate, [[2300 + 3200 * random(), .0022, 1], [1250 + 900 * random(), .0035, .6]], .0003)
        addAround(loop, late * rate, click, .085 * w.size * random() ** 2.4 * Math.sin(Math.PI * Math.min(1, u * .9 + .1)))
        if (k % 64 === 63) yield
      }
    }
  }
}

// Water over stones: some thousand bubbles that three stones blow at their own
// pace, over the rush of the water itself. ice muffles it from above.
function stream(perSecond: number, ice: boolean): Fill {
  return function* (loop, rate, random) {
    const seconds = loop.length / rate
    const stones = [[.0016, .9, 1], [.0031, .7, .85], [.0058, 1.2, .55]].map(([radius, spread, gain]) =>
      ({radius: radius * (ice ? 1.7 : 1), spread, gain, flow: drift(random, seconds, [3, 7, 11 + Math.floor(6 * random())])}))
    const drops = bubbles(rate, random)
    yield
    for (let k = 0; k < perSecond * seconds; k++) {
      const stone = stones[Math.floor(random() * 3)], t = random() * seconds
      const loud = stone.flow(t) ** 1.6
      if (random() > .25 + .75 * loud) continue
      const radius = stone.radius * 2 ** (stone.spread * (random() * 2 - 1))
      addAround(loop, t * rate, drops(radius), stone.gain * (.05 + .34 * random() ** 3) * (.35 + .65 * loud))
      if (k % 96 === 95) yield
    }
    const rush = new Band(rate, 520, .5), spray = new Band(rate, 2700, .6), lid = new Band(rate, 820)
    const pull = drift(random, seconds, [4, 9, 13])
    yield* endless(loop, rate, () => i => {
      const x = random() * 2 - 1, k = pull(i / rate)
      rush.step(x)
      spray.step(x)
      return rush.band * (.055 + .03 * k) + spray.band * (ice ? 0 : .011 + .014 * k)
    })
    if (!ice) return
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < loop.length; i++) {
      const x = lid.step(loop[i])
      if (pass) loop[i] = x
      if (i % breath === breath - 1) yield
    }
  }
}

// Blades on blades. The gust is played on the level, live, so the loop is even.
const grass: Fill = function* (loop, rate, random) {
  const blades = Array.from({length: 28}, () => {
    const n = Math.round(rate * (.004 + .02 * random())), out = new Float32Array(n), f = new Band(rate, 2300 + 4600 * random(), .9)
    for (let i = 0; i < n; i++) { f.step(random() * 2 - 1); out[i] = f.band * Math.sin(Math.PI * i / n) ** 2 }
    return out
  })
  const patch = drift(random, loop.length / rate, [5, 12, 19])
  for (let i = 0, k = 0; i < loop.length; i += 1 + Math.floor(random() * rate * .0016), k++) {
    addAround(loop, i, blades[Math.floor(random() * blades.length)], (.16 + .5 * random() ** 3) * (.45 + .55 * patch(i / rate)))
    if (k % 256 === 255) yield
  }
  const air = new Band(rate, 900, .5)
  yield* endless(loop, rate, () => () => { air.step(random() * 2 - 1); return air.band * .06 })
}

// Open wind: three hollow places in the air that wander.
const wind: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate
  const bands = [[150, 1.1, 1], [310, 2.4, .5], [560, 3.4, .22]].map(([hz, q, gain]) =>
    ({hz, gain, f: new Band(rate, hz, q), move: drift(random, seconds, [2, 5, 9]), swell: drift(random, seconds, [3, 8])}))
  const floor = new Band(rate, 90)
  yield* endless(loop, rate, () => i => {
    const x = random() * 2 - 1
    let y = floor.step(x) * .7
    for (const b of bands) {
      if (i % 64 === 0) b.f.tune(b.hz * (.78 + .5 * b.move(i / rate)))
      b.f.step(x)
      y += b.f.band * b.gain * (.4 + .6 * b.swell(i / rate))
    }
    return y
  }, 1.5)
}

// Fence wires sing: the air sheds a whirl to each side in turn, .2 times the
// wind's speed over the wire's width each second. Three wires, three widths.
const wires: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate
  const strings = [[318, 70, 1], [431, 90, .62], [652, 110, .4], [1270, 120, .1]].map(([hz, q, gain]) =>
    ({hz, gain, a: new Band(rate, hz, q), b: new Band(rate, hz, q), bend: drift(random, seconds, [2, 5]), loud: drift(random, seconds, [3, 7, 10])}))
  const air = new Band(rate, 420, .6)
  yield* endless(loop, rate, () => i => {
    const x = random() * 2 - 1
    let y = 0
    for (const s of strings) {
      if (i % 64 === 0) { const hz = s.hz * (.965 + .07 * s.bend(i / rate)); s.a.tune(hz); s.b.tune(hz * 1.004) }
      s.a.step(x)
      s.b.step(s.a.band)
      y += s.b.band * s.gain * s.loud(i / rate) ** 2 * 3.2
    }
    air.step(x)
    return y + air.band * .03
  }, 1.5)
}

// A tin roof and the gutter under it: drops that ring the sheet, a run that
// falls into the barrel and a downpipe that swallows.
const gutters: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate
  const sheet = Array.from({length: 14}, () => {
    const hz = 720 + 1500 * random()
    return struck(rate, [[hz, .022 + .02 * random(), 1], [hz * 1.62, .016, .55], [hz * 2.71, .009, .35], [hz * .42, .02, .4]], .0004)
  })
  for (let i = 0, k = 0; i < loop.length; i += 1 + Math.floor(random() * rate * .024), k++) {
    addAround(loop, i, sheet[Math.floor(random() * sheet.length)], .05 + .3 * random() ** 4)
    if (k % 64 === 63) yield
  }
  const drops = bubbles(rate, random)
  for (let at = 0; at < seconds; at += .16 + .5 * random()) {
    addAround(loop, at * rate, drops(.0026 + .0024 * random()), .34 + .2 * random())
    if (random() < .5) addAround(loop, (at + .05 + .03 * random()) * rate, drops(.0016), .16)
  }
  yield
  const gulp = drift(random, seconds, [4, 9])
  for (let k = 0; k < 34 * seconds; k++) {
    const t = random() * seconds
    addAround(loop, t * rate, drops(.005 + .006 * random()), .2 * random() ** 2 * gulp(t) ** 2)
    if (k % 96 === 95) yield
  }
}

// Dry snow running over the ground, or over asphalt: grains, and no tone at all.
const snow: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate, sheet = drift(random, seconds, [3, 8, 13]), streak = drift(random, seconds, [17, 29])
  const air = new Band(rate, 5200, .7), low = new Band(rate, 240, .6)
  let grain = 0
  yield* endless(loop, rate, () => i => {
    const t = i / rate, k = sheet(t) ** 2
    grain = random() < .06 + .16 * k ? (random() * 2 - 1) * 2 : grain * .35
    air.step(grain + .22 * (random() * 2 - 1))
    low.step(random() * 2 - 1)
    return air.band * (.12 + .88 * k) * (.6 + .4 * streak(t)) + low.band * (.05 + .07 * k)
  })
}

// New ice in the wash: thin plates that tip against each other on each swell.
const ice: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate
  for (const at of [2.5, 12.6, 22.9]) for (let k = 0; k < 92; k++) {
    const late = at + (random() + random() - 1) * 3.4, hz = 1750 + 3600 * random() ** 1.4
    addAround(loop, late * rate, struck(rate, [[hz, .05 + .07 * random(), 1], [hz * 1.58, .04, .5], [hz * 2.26, .025, .3]], .0005), .03 + .24 * random() ** 4)
    if (k % 12 === 11) yield
  }
  const slosh = new Band(rate, 330, .8), slow = drift(random, seconds, [3])
  yield* endless(loop, rate, () => i => { slosh.step(random() * 2 - 1); return slosh.band * (.02 + .07 * slow(i / rate) ** 2) })
}

// The rope of the windsock on its hollow pole: it hangs, it catches, it rattles.
const mast: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate
  const pole = (hard: number) => struck(rate, [[418, .34, .7], [1132, .22, .8 * hard], [2214, .12, .5 * hard], [3655, .06, .3 * hard], [182, .06, .5]], .0005)
  const soft = pole(.45), full = pole(1)
  for (let at = .6; at < seconds - .5; at += 1.4 + 3.6 * random()) {
    const hits = 1 + Math.floor(5 * random() ** 1.5)
    for (let k = 0, t = at; k < hits; k++) {
      addAround(loop, t * rate, k % 2 ? soft : full, (.16 + .3 * random()) * (1 - .1 * k))
      t += .13 + .14 * random()
    }
    yield
  }
  const air = new Band(rate, 300, .7)
  yield* endless(loop, rate, () => () => { air.step(random() * 2 - 1); return air.band * .035 })
}

// Cloth: it fills, and the free edge cracks.
const flags: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate
  for (let flag = 0; flag < 3; flag++) {
    const lively = drift(random, seconds, [2, 5, 7]), gain = [1, .7, .5][flag], cloth = new Band(rate, 340 * (1 + .35 * flag), .8), edge = new Band(rate, 2100, .9)
    for (let at = random() * .2; at < seconds - .1;) {
      const k = lively(at), n = Math.round(rate * (.05 + .05 * random())), out = new Float32Array(n)
      const snap = random() ** 3
      for (let i = 0; i < n; i++) {
        const x = random() * 2 - 1, u = i / n
        cloth.step(x)
        edge.step(x)
        out[i] = cloth.band * Math.sin(Math.PI * u) ** 1.5 + edge.band * snap * .8 * Math.exp(-u * 9) * Math.min(1, u * 60)
      }
      addAround(loop, at * rate, out, gain * (.1 + .5 * k * (.6 + .4 * random())))
      at += (.09 + .13 * random()) * (1.5 - .7 * k)
      yield
    }
  }
}

// Coloured bulbs on a string, and the tube over the shop: mains hum at 100 Hz,
// a buzz on top of it and, for the tube, a start that does not quite take.
function tubes(buzz: number, flicker: boolean): Fill {
  return function* (loop, rate, random) {
    const seconds = loop.length / rate
    const dips: [number, number][] = []
    if (flicker) for (let at = 3; at < seconds - 1; at += 4 + 5 * random()) for (let k = 0, t = at; k < 2 + 3 * random(); k++, t += .07 + .09 * random()) dips.push([t, .03 + .05 * random()])
    // Whole turns of 100 Hz fit in every loop length, so the hum meets itself.
    for (let i = 0; i < loop.length; i++) {
      const t = i / rate, wave = Math.sin(tau * 100 * t)
      const edge = Math.max(0, Math.abs(Math.sin(tau * 50 * t)) - .86) / .14
      const out = dips.some(([at, long]) => t > at && t < at + long) ? .12 : 1
      // Little of the 100 Hz itself: alone it sounds like a broken speaker.
      loop[i] += out * (.022 * wave + .03 * Math.sin(tau * 200 * t + .6) + .026 * Math.sin(tau * 300 * t) + .018 * Math.sin(tau * 500 * t + 1.1) + buzz * edge * edge * (.11 * Math.sin(tau * 1900 * t) + .1 * (random() * 2 - 1)))
      if (i % breath === breath - 1) yield
    }
    if (!flicker) return
    const tick = struck(rate, [[2600, .006, 1], [4100, .004, .6], [760, .012, .5]], .0003)
    for (const [at] of dips) addAround(loop, at * rate, tick, .16)
  }
}

// Somebody's old Massey, over the hill: a slow three-cylinder thud. Distance
// has already taken the rattle off it.
const tractor: Fill = function* (loop, rate, random) {
  const seconds = loop.length / rate
  // Little under 90 Hz: a hill away that is gone, and a small speaker never had it.
  const lump = struck(rate, [[94, .02, .6], [171, .016, 1], [318, .009, .6], [560, .005, .22]], .003), far = drift(random, seconds, [1, 3])
  // It pulls up the slope and eases off again, and meets itself at the end.
  const turns = Math.round(21 * seconds / 3) * 3
  for (let n = 0; n < turns; n++) {
    const u = n / turns, at = (u + .012 * Math.sin(tau * u) + .0035 * Math.sin(tau * 3 * u)) * seconds
    addAround(loop, at * rate, lump, [.42, .36, .47][n % 3] * (.55 + .45 * far(at)) * (.9 + .2 * random()))
    if (n % 48 === 47) yield
  }
}

// A radio on a windowsill: an accordion waltz that was made up for this loop,
// through a speaker the size of a saucer.
const waltz = [
  [67, 2], [71, 1], [74, 2], [71, 1], [72, 1], [71, 1], [69, 1], [67, 3],
  [69, 2], [72, 1], [76, 2], [72, 1], [74, 1], [72, 1], [71, 1], [69, 3],
  [71, 2], [74, 1], [79, 2], [76, 1], [74, 1], [72, 1], [71, 1], [72, 2], [64, 1],
  [66, 1], [69, 1], [72, 1], [71, 2], [69, 1], [67, 3], [67, 2], [0, 1],
] as const
const chords = [[43, 59, 62], [43, 59, 62], [50, 60, 66], [43, 59, 62], [45, 60, 64], [45, 60, 64], [50, 60, 66], [50, 60, 66],
  [43, 59, 62], [40, 59, 64], [43, 59, 62], [45, 60, 64], [50, 60, 66], [50, 60, 66], [43, 59, 62], [43, 59, 62]]
const radio: Fill = function* (loop, rate, random) {
  const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)
  const beat = loop.length / rate / (16 * 3 + 6) // sixteen bars and a breath
  const turn = new Float32Array(1024).map((_, i) => { let x = 0; for (let k = 1; k < 8; k++) x += Math.sin(tau * k * i / 1024) / k ** 1.2; return x })
  const reed = (n: number, length: number, gain: number) => {
    const out = new Float32Array(Math.round(length * rate)), step = hz(n) * 1024 / rate
    for (let i = 0; i < out.length; i++) {
      const t = i / rate
      // Two reeds a hair apart beat against each other.
      out[i] = gain * (turn[i * step & 1023] + .8 * turn[i * step * 1.004 & 1023]) * ease(t / .035) * ease((length - t) / .06)
    }
    return out
  }
  let at = 1
  for (const [n, beats] of waltz) {
    if (n) addAround(loop, at * beat * rate, reed(n, beats * beat * .96, .12), 1)
    at += beats
    yield
  }
  for (const [bar, [bass, ...upper]] of chords.entries()) {
    addAround(loop, (1 + bar * 3) * beat * rate, reed(bass, beat * .7, .15), 1)
    for (const k of [1, 2]) for (const n of upper) addAround(loop, (1 + bar * 3 + k) * beat * rate, reed(n, beat * .4, .05), 1)
    yield
  }
  const cone = [new Band(rate, 620, .8), new Band(rate, 2300, .8), new Band(rate, 1150, 1.6)]
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < loop.length; i++) {
    const x = loop[i] + .006 * (random() * 2 - 1)
    cone[0].step(x)
    const y = cone[1].step(cone[0].high)
    cone[2].step(y)
    if (pass) loop[i] = Math.tanh(1.5 * (y + .8 * cone[2].band))
    if (i % breath === breath - 1) yield
  }
}

export const beds = {
  // Swells of 7 to 11 s by day. In the evening they are slower and softer.
  surf: {seconds: 37, fill: surf([7.6, 10.4, 8.5, 10.5], 1, 1)},
  swell: {seconds: 31, fill: surf([10.9, 9.4, 10.7], .62, .7)},
  stream: {seconds: 23, fill: stream(190, false)},
  trickle: {seconds: 29, fill: stream(58, true)},
  grass: {seconds: 31, fill: grass},
  wind: {seconds: 37, rate: 12000, fill: wind},
  wires: {seconds: 29, rate: 12000, fill: wires},
  gutters: {seconds: 29, fill: gutters},
  snow: {seconds: 23, fill: snow},
  ice: {seconds: 31, fill: ice},
  mast: {seconds: 29, fill: mast},
  flags: {seconds: 23, fill: flags},
  bulbs: {seconds: 23, fill: tubes(.8, false)},
  neon: {seconds: 31, fill: tubes(1.4, true)},
  tractor: {seconds: 23, rate: 12000, fill: tractor},
  radio: {seconds: 37, fill: radio},
} satisfies Record<string, Bed>
export type BedId = keyof typeof beds
export const bedIds = Object.keys(beds) as BedId[]

// The mean of the 400 ms blocks that are within 10 dB of the mean of them all,
// as the standard has it, so a rope that only knocks now and then is measured
// while it knocks.
function gated(tenths: Float64Array) {
  const blocks = [...tenths].map((_, i) => (tenths[i] + tenths[(i + 1) % tenths.length] + tenths[(i + 2) % tenths.length] + tenths[(i + 3) % tenths.length]) / 4)
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const floor = mean(blocks) / 10
  return mean(blocks.filter(x => x > floor))
}

// Every bed leaves here equally loud to the ear (-23 LUFS played in both
// speakers), so the table of places holds real levels. K-weighting, BS.1770.
export const bedLufs = -23
export function* bakeBed(id: BedId, take = 0): Work<{samples: Samples; rate: number}> {
  const bed: Bed = beds[id], rate = bed.rate ?? bedRate
  const loop: Samples = new Float32Array(bed.seconds * rate)
  yield* bed.fill(loop, rate, rng(2311 + 401 * bedIds.indexOf(id) + 59 * take))
  let mean = 0
  for (let i = 0; i < loop.length; i++) mean += loop[i] / loop.length
  yield
  // A plain stand-in for the K curve: a 60 Hz high-pass and +4 dB over 1.7 kHz.
  const cut = new Band(rate, 60), head = new Band(rate, 1700)
  const tenth = rate / 10, tenths = new Float64Array(bed.seconds * 10)
  let peak = 0
  for (let i = 0; i < loop.length; i++) {
    loop[i] -= mean
    cut.step(loop[i])
    head.step(cut.high)
    const x = cut.high + .585 * head.high
    tenths[Math.floor(i / tenth)] += x * x / tenth
    peak = Math.max(peak, Math.abs(loop[i]))
    if (i % (breath * 4) === breath) yield
  }
  const gain = Math.min(.94 / peak, amp(bedLufs + .7 - 3) / Math.sqrt(gated(tenths)))
  for (let i = 0; i < loop.length; i++) loop[i] *= gain
  return {samples: loop, rate}
}
