// What a hit is made of, as plain samples. Every hit has a tick (the first
// milliseconds), a body (the two materials ringing), a thump (the weight) and
// debris (what falls back). Each layer is made in several takes that differ in
// what happens, not only in pitch. No Web Audio in here: the game bakes the
// layers into buffers, and the tests and the sound lab mix the same ones in Node.

export type Random = () => number
export function rng(seed:number):Random {
  let s = seed | 0
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

const tau = 2 * Math.PI
const amp = (db:number) => 10 ** (db / 20)

// One take being drawn. Times are seconds from its start, t60 is the time a
// sound takes to fall by 60 dB.
export class Take {
  readonly d:Float32Array<ArrayBuffer>
  constructor(readonly rate:number, seconds:number, readonly random:Random) {
    this.d = new Float32Array(Math.ceil(seconds * rate))
  }
  range(low:number, high:number) { return low + (high - low) * this.random() }
  near(value:number, spread:number) { return value * (1 + spread * (2 * this.random() - 1)) }

  // A struck mode at a steady pitch.
  ring(at:number, hz:number, t60:number, level:number) {
    const {d, rate} = this, from = Math.round(at * rate), to = Math.min(d.length, from + Math.ceil(t60 * 1.2 * rate))
    if (hz > rate * .45) return
    const w = tau * hz / rate, r = 10 ** (-3 / (t60 * rate)), a = 2 * r * Math.cos(w), c = -r * r
    let x = 0, y = -level * Math.sin(w) / r
    for (let i = from; i < to; i++) {
      d[i] += x
      const v = a * x + c * y
      y = x
      x = v
    }
  }

  // A weight: it starts high, drops to its pitch and sinks a little more. The
  // harmonics that drive adds are what a small speaker can still play.
  fall(at:number, from:number, hz:number, drop:number, t60:number, level:number, drive = 0, attack = .0016) {
    const {d, rate} = this, start = Math.round(at * rate), n = Math.min(d.length - start, Math.ceil((attack + t60 * 1.15) * rate))
    const settle = Math.exp(-1 / (drop * rate)), sink = Math.exp(-1 / (t60 * .8 * rate)), k = 10 ** (-3 / (t60 * rate))
    let phase = 0, high = from - hz, low = hz * .22, e = level
    for (let i = 0; i < n; i++) {
      phase += tau * (hz * .8 + low + high) / rate
      high *= settle
      low *= sink
      let v = Math.sin(phase)
      if (drive) v = (Math.tanh(drive * (v + .22)) - Math.tanh(drive * .22)) / Math.tanh(drive)
      d[start + i] += v * e * Math.min(1, i / (attack * rate))
      e *= k
    }
  }

  // Noise through a filter that can move. q 0 is a low-pass, below 0 a high-pass.
  hiss(at:number, hz:number, q:number, t60:number, level:number, o:{attack?:number, hold?:number, to?:number, flutter?:number, flutterHz?:number} = {}) {
    const {d, rate, random} = this, {attack = .0008, hold = 0, to = hz, flutter = 0, flutterHz = 12} = o
    const from = Math.round(at * rate), n = Math.min(d.length - from, Math.ceil((attack + hold + t60 * 1.1) * rate))
    const rise = attack * rate, body = rise + hold * rate, k = 10 ** (-3 / (t60 * rate)), glide = Math.log(to / hz) / Math.max(1, n * .8)
    let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, s1 = 0, s2 = 0, e = level, shake = 1, aim = 1
    const turn = Math.round(rate / flutterHz)
    for (let i = 0; i < n; i++) {
      if (!(i & 63)) {
        const w = tau * Math.min(rate * .45, hz * Math.exp(glide * i)) / rate, cos = Math.cos(w), alpha = Math.sin(w) / (2 * (q > 0 ? q : .75)), a0 = 1 + alpha
        b0 = (q > 0 ? alpha : q < 0 ? (1 + cos) / 2 : (1 - cos) / 2) / a0
        b1 = q > 0 ? 0 : q < 0 ? -2 * b0 : 2 * b0
        b2 = q > 0 ? -b0 : b0
        a1 = -2 * cos / a0
        a2 = (1 - alpha) / a0
      }
      if (flutter) {
        if (i % turn === 0) aim = 1 + flutter * (2 * random() - 1)
        shake += (aim - shake) * 4 / turn
      }
      const x = 2 * random() - 1, y = b0 * x + s1
      s1 = b1 * x - a1 * y + s2
      s2 = b2 * x - a2 * y
      d[from + i] += y * e * shake * (i < rise ? i / rise : 1)
      if (i > body) e *= k
    }
  }

  // An air bubble of radius metres. It rises as it dies.
  bubble(at:number, radius:number, level:number) {
    const {d, rate} = this, hz = 3.26 / radius, seconds = 11 / hz + .004, n = Math.min(d.length - Math.round(at * rate), Math.ceil(seconds * 3 * rate))
    const from = Math.round(at * rate), k = Math.exp(-1 / (seconds * .5 * rate)), up = 1 + .08 / (seconds * 1.6 * rate)
    let phase = 0, step = tau * hz / rate, e = level
    for (let i = 0; i < n; i++) { d[from + i] += Math.sin(phase) * e; phase += step; step *= up; e *= k }
  }

  // Ends without a click and peaks at 1.
  done() {
    const {d, rate} = this, fade = Math.round(.012 * rate)
    let peak = 1e-9
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]))
    for (let i = 0; i < d.length; i++) d[i] /= peak
    d[0] = 0
    return d
  }
}

// Sheet metal gives way in many small buckles, closest together at first. Each
// one strikes the panel somewhere else.
function crumple(g:Take, o:{events:number, span:number, hz:readonly number[], t60:number, edge:number, snap:number}) {
  for (let i = 0; i < o.events; i++) {
    const at = .001 + (i ? o.span * g.random() ** 1.9 : 0), size = i ? amp(-3 - 17 * g.random()) * (1 - .45 * at / o.span) : 1
    const place = g.range(.84, 1.22)
    o.hz.forEach((hz, k) => g.ring(at, g.near(hz * place, .03), o.t60 * g.range(.5, 1.15) / (1 + .45 * k), size * g.range(.3, 1) / (1 + .35 * k)))
    g.hiss(at, g.range(.75, 1.4) * o.edge, .8, .02 + .02 * g.random(), size * o.snap)
  }
}

interface LayerSpec { seconds:number; rate?:number; draw(g:Take):void }
const low = 16000
const layerSpecs = {
  // ---- ticks: 0 to 8 ms, 2 to 6 kHz
  'tick-metal': {seconds:.09, draw(g) {
    g.hiss(0, g.near(3100, .12), 1.1, .022, 1, {attack:.0002})
    g.ring(0, g.near(3100, .08), .03, .5)
    g.ring(.0006, g.near(5200, .1), .018, .35)
  }},
  'tick-wood': {seconds:.08, draw(g) {
    g.hiss(0, g.near(2200, .14), 1, .016, 1, {attack:.0002})
    g.ring(0, g.near(2200, .1), .014, .6)
    g.hiss(g.range(.004, .011), g.near(3400, .2), 1.2, .01, .5)
  }},
  'tick-steel': {seconds:.11, draw(g) {
    g.hiss(0, g.near(4400, .08), 1.4, .014, .8, {attack:.0002})
    for (const hz of [4400, 6100, 7300]) g.ring(0, g.near(hz, .05), .06, .4)
  }},
  'tick-slap': {seconds:.12, draw(g) {
    g.hiss(0, g.near(1500, .15), .7, .05, 1, {attack:.0012, to:900})
    g.hiss(0, 4200, .8, .03, .5, {attack:.002})
  }},
  // The pressure front of an explosion: one sharp step, then the air tearing.
  'tick-crack': {seconds:.16, draw(g) {
    g.hiss(0, 2600, -1, g.range(.05, .08), 1, {attack:.0001})
    g.hiss(0, g.near(1100, .2), .7, .05, 1.1, {attack:.0002, to:500})
    g.hiss(g.range(.006, .016), 3600, .7, .05, .6)
  }},

  // ---- bodies: the modes of both materials
  panel: {seconds:.75, draw(g) { crumple(g, {events:15, span:.2, hz:[210, 470, 980], t60:.34, edge:2400, snap:.9}) }},
  bumper: {seconds:.4, draw(g) { crumple(g, {events:6, span:.09, hz:[165, 390, 820], t60:.16, edge:1500, snap:.8}) }},
  timber: {seconds:.5, draw(g) {
    // One clear crack, then the fibres.
    for (const [k, hz] of [180, 390, 820, 1430].entries()) g.ring(0, g.near(hz, .07), .2 / (1 + .5 * k), 1 / (1 + .3 * k))
    g.hiss(0, g.near(1300, .2), .6, .035, 1.6, {attack:.0002})
    const cracks = 4 + Math.floor(5 * g.random())
    for (let i = 0; i < cracks; i++) {
      const at = .008 + .13 * g.random() ** 1.4, size = g.range(.2, .75)
      g.hiss(at, g.range(1100, 3200), .9, g.range(.008, .022), size * 1.6, {attack:.0002})
      g.ring(at, g.range(330, 900), .06, size * .6)
    }
  }},
  rail: {seconds:1.5, draw(g) {
    // Two edges of the same rail, a hair apart, and the body chattering on it.
    const hits = 2 + Math.floor(3 * g.random())
    for (let i = 0; i < hits; i++) {
      const at = i ? g.range(.012, .085) : 0, size = i ? g.range(.2, .6) : 1
      for (const [k, hz] of [340, 1180, 2650, 4310].entries()) for (const edge of [-1, 1])
        g.ring(at, g.near(hz * (1 + edge * .0035), .012), 1.1 / (1 + .4 * k), size * g.range(.35, 1) / (1 + .45 * k))
      g.hiss(at, g.near(2600, .2), .9, .02, size)
    }
    g.ring(0, g.near(128, .08), .22, .9)
  }},
  straw: {seconds:.55, rate:low, draw(g) {
    // A bale folds in clumps. Keep the first contact soft, then let the
    // trapped air escape in uneven bursts as the layers compress.
    g.hiss(0, g.near(900, .15), 0, .3, 1.3, {attack:.004, to:240})
    g.ring(.001, g.near(92, .1), .16, .55)
    let at = g.range(.008, .025)
    for (let i = 0; i < 4; i++) {
      g.hiss(at, g.range(300, 720), .8, g.range(.11, .22), g.range(1.2, 2) / (1 + .35 * i),
        {attack:g.range(.003, .012), to:180})
      at += g.range(.015, .05)
    }
  }},
  rubber: {seconds:.75, rate:low, draw(g) {
    // The bounce is part of the sound: a second and a third contact.
    let at = 0, size = 1, gap = g.range(.12, .17)
    for (let i = 0; i < 3; i++) {
      g.fall(at, g.near(190, .06), g.near(120, .06), .016, .17, size)
      g.ring(at, g.near(260, .05), .1, size * .7)
      g.ring(at, g.near(610, .08), .045, size * .35)
      g.hiss(at, 900, .7, .035, size * .9)
      at += gap
      gap *= g.range(.6, .75)
      size *= g.range(.42, .6)
    }
  }},
  snow: {seconds:.6, rate:low, draw(g) {
    g.hiss(0, g.near(400, .12), 0, .34, 1, {attack:.006, to:150})
    g.hiss(0, g.near(950, .2), .5, .07, .45, {attack:.004})
    for (let i = 0; i < 7; i++) g.hiss(g.range(.02, .22), g.range(300, 800), 1.6, .05, g.range(.2, .6), {attack:.004})
  }},
  // The hole a car makes in water closes from below, so its pitch rises.
  cavity: {seconds:.7, rate:low, draw(g) {
    const {d, rate} = g, at = g.range(.018, .03), seconds = g.range(.2, .28), from = g.near(90, .08), to = g.near(215, .1)
    let phase = 0
    for (let i = 0, n = Math.round(seconds * 1.5 * rate); i < n; i++) {
      const u = Math.min(1, i / rate / seconds)
      phase += tau * from * (to / from) ** (u * u) / rate
      d[Math.round(at * rate) + i] += Math.sin(phase) * Math.sin(Math.PI * Math.min(1, i / n)) ** 1.5
    }
    g.hiss(0, g.near(720, .15), 0, .24, 2.6, {attack:.003, to:300})
  }},
  // One axle: tyre, spring and the frame it hangs in.
  axle: {seconds:.42, draw(g) {
    g.fall(0, g.near(210, .08), g.near(118, .08), .014, .15, 1)
    g.hiss(0, g.near(330, .12), .6, .08, 2.6, {attack:.0015})
    g.hiss(.002, g.near(1250, .2), .6, .035, 1.7)
    for (const [k, hz] of [265, 610, 1480].entries()) g.ring(.012, g.near(hz, .09), .13 / (1 + .3 * k), .6 / (1 + .3 * k))
  }},
  spring: {seconds:.42, draw(g) {
    const {d, rate} = g, from = g.near(78, .1)
    let phase = 0
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length
      phase += tau * (from + 40 * u) / rate
      d[i] += Math.sin(phase) * Math.sin(Math.PI * u) ** 2 * .8
    }
    g.hiss(.02, g.near(1700, .2), 1.2, .16, .22, {attack:.05})
    for (let i = 0; i < 3; i++) g.ring(g.range(.04, .2), g.range(420, 1150), .06, g.range(.06, .16))
  }},
  chirp: {seconds:.3, draw(g) {
    const {d, rate} = g, hz = g.near(740, .08), length = g.range(.09, .15)
    let phase = 0
    for (let i = 0, n = Math.round(length * rate); i < n; i++) {
      const u = i / n
      phase += tau * hz * (1 - .14 * u) * (1 + .02 * Math.sin(tau * 61 * i / rate)) / rate
      d[i] += Math.tanh(1.8 * Math.sin(phase)) * Math.sin(Math.PI * Math.min(1, u * 1.1)) * .5
    }
    g.hiss(0, g.near(1500, .12), 1.2, .14, .9, {attack:.004})
  }},
  // Burning gas: a low roar that closes and flutters as it rolls up.
  fireball: {seconds:2.9, rate:24000, draw(g) {
    g.hiss(0, g.near(3000, .15), 0, g.range(1, 1.3), 1, {attack:.004, to:170, flutter:.45, flutterHz:11})
    g.hiss(0, g.near(230, .12), .7, g.range(2, 2.5), 2.1, {attack:.007, hold:.06, to:75, flutter:.55, flutterHz:8})
    g.hiss(g.range(.05, .1), g.near(480, .15), .8, .7, .7, {attack:.05, to:130, flutter:.6, flutterHz:14})
  }},

  // ---- weights: 34 to 110 Hz
  thump: {seconds:.42, rate:low, draw(g) {
    const hz = g.near(75, .09)
    g.fall(g.range(0, .004), hz * g.range(2.1, 2.9), hz, g.range(.012, .024), g.range(.26, .38), 1, g.range(.7, 1.5))
  }},
  deep: {seconds:.95, rate:low, draw(g) {
    const hz = g.near(47, .09)
    g.fall(g.range(.002, .01), hz * g.range(2, 2.6), hz, g.range(.03, .05), g.range(.65, .85), 1, g.range(.4, .9), .004)
  }},
  // The punch of a boom is a kick drum, the sub is the pressure after it.
  punch: {seconds:.5, rate:low, draw(g) {
    g.fall(0, g.near(330, .12), g.near(82, .08), g.range(.02, .032), g.range(.36, .46), 1, g.range(1.6, 2.4), .001)
  }},
  sub: {seconds:1.9, rate:low, draw(g) {
    g.fall(g.range(.002, .012), g.near(104, .08), g.near(44, .07), g.range(.1, .15), g.range(1.5, 1.8), 1, g.range(.5, .9), .005)
  }},

  // ---- debris: 150 to 900 ms and what falls last
  plastic: {seconds:.95, draw(g) {
    for (let i = 0; i < 5; i++) {
      let at = .04 + .42 * g.random() ** 1.3, size = g.range(.4, 1), gap = g.range(.035, .09)
      const hz = g.range(1300, 2900)
      // A shard cartwheels. Its edge ticks, then the flat scrapes the road.
      // A train of ringing single notes here sounds like drops of water.
      for (let hop = 0; hop < 3; hop++) {
        g.hiss(at, hz * 1.7, .85, g.range(.006, .012), size * 1.8, {attack:.0001})
        g.ring(at, g.near(hz, .07), .008, size * .35)
        g.hiss(at + g.range(.001, .005), hz, .65, g.range(.01, .025), size, {attack:.00025})
        at += gap
        gap *= g.range(.48, .72)
        size *= g.range(.35, .6)
      }
    }
  }},
  splinters: {seconds:1.05, draw(g) {
    // Irregular groups of fibres shear off. Each snap is over in a few ms.
    for (let i = 0; i < 9; i++) {
      let at = .03 + .5 * g.random() ** 1.7, size = g.range(.35, 1) * (1 - .6 * at)
      const fibres = 2 + Math.floor(3 * g.random())
      for (let j = 0; j < fibres; j++) {
        g.hiss(at, g.range(1800, 4800), .7, g.range(.006, .016), size * 2, {attack:.0001})
        g.ring(at, g.range(600, 1300), .009, size * .35)
        at += g.range(.001, .009)
        size *= g.range(.45, .88)
      }
    }
    // One board lands late, striking on one end and then the other.
    let at = g.near(.62, .12)
    for (const size of [1, g.range(.45, .85)]) {
      g.hiss(at, g.range(1100, 1800), .55, .028, size * 3.6, {attack:.00015})
      g.hiss(at, 3400, 1, .009, size * 1.6, {attack:.0001})
      for (const [k, hz] of [240, 515, 1120].entries())
        g.ring(at, g.near(hz, .1), .035 / (1 + .5 * k), size * .5 / (1 + .4 * k))
      at += g.range(.012, .037)
    }
  }},
  stalks: {seconds:1.25, draw(g) {
    g.hiss(.02, 3400, .6, .9, .16, {attack:.08, to:2200, flutter:.5})
    for (let i = 0; i < 46; i++) g.hiss(.02 + 1.1 * g.random() ** 1.5, g.range(1800, 5200), 2, g.range(.004, .014), g.range(.15, .8))
  }},
  powder: {seconds:1, draw(g) {
    g.hiss(.01, 5200, .45, .8, 1, {attack:.07, to:2600, flutter:.35, flutterHz:9})
    g.hiss(.03, 1500, .6, .4, .5, {attack:.06, to:700})
  }},
  // Forty bubbles under the surface and the rain of drops coming back down.
  droplets: {seconds:1.35, draw(g) {
    for (let i = 0; i < 40; i++) {
      const u = g.random()
      g.bubble(.03 + 1.05 * u ** 1.2, .001 * 6 ** g.random(), g.range(.2, 1) * (1 - .6 * u))
    }
    for (let i = 0; i < 55; i++) g.hiss(.18 + g.random() ** .8 * .95, g.range(2200, 6500), 1.8, g.range(.004, .012), g.range(.08, .42))
  }},
  sheet: {seconds:.95, draw(g) {
    g.hiss(0, g.near(2500, .12), .45, g.range(.5, .65), 1, {attack:.018, to:1300, flutter:.4, flutterHz:16})
    g.hiss(.03, 5600, .6, .5, .5, {attack:.05, to:3600, flutter:.4, flutterHz:21})
  }},
  stones: {seconds:.8, draw(g) {
    for (let i = 0; i < 44; i++) {
      const at = .004 + .7 * g.random() ** 2, size = g.random() ** 2 * (1 - .5 * at) + .06, hz = g.range(1500, 5000)
      g.ring(at, hz, .012 * 2600 / hz + .006, size)
      g.ring(at, hz * 1.6, .008, size * .5)
    }
    g.hiss(0, 1900, .5, .13, .5, {attack:.003, to:1200})
  }},
  // Hay, planks and bolts coming down on the road again.
  rain: {seconds:1.9, draw(g) {
    for (let i = 0; i < 26; i++) {
      const at = .22 + 1.5 * g.random() ** 1.4, size = g.range(.2, 1) * (1 - .75 * at / 1.8)
      if (g.random() < .42) {
        const hz = g.range(220, 720)
        for (const [k, m] of [1, 2.2, 4.1].entries()) g.ring(at, hz * m, .07 / (1 + k), size / (1 + .5 * k))
        g.hiss(at, 1600, .9, .012, size * .7)
      } else {
        g.hiss(at, g.range(1500, 5200), 1.8, g.range(.01, .03), size * .8)
        g.ring(at, g.range(1400, 3600), .025, size * .3)
      }
    }
  }},

  // ---- what is left when the blow is over
  // A blast rolls away over the slopes: one lobe after another, each lower,
  // longer and from further off, over ground that hums along.
  roll: {seconds:6, rate:low, draw(g) {
    let at = g.range(.1, .2), size = 1
    for (let i = 0; i < 9 && at < 5; i++) {
      g.hiss(at, g.near(520 * Math.exp(-.42 * at) + 70, .2), 0, g.range(.7, 1.1) + .35 * at, size, {attack:.03 + .07 * at, to:80, flutter:.5, flutterHz:7})
      g.hiss(at + g.range(0, .06), g.near(120, .2), 1.1, g.range(.8, 1.4), size * 1.5, {attack:.05 + .05 * at, to:52, flutter:.6, flutterHz:5})
      at += g.range(.16, .5) * (1 + .4 * at)
      size *= g.range(.66, .9)
    }
  }},
  // Earth and turf thrown up come down again, big lumps first.
  clods: {seconds:2.6, draw(g) {
    for (let i = 0; i < 34; i++) {
      const at = .3 + 2.1 * g.random() ** 1.25, size = g.range(.25, 1) * (1 - .3 * at), hz = g.range(110, 300)
      g.fall(at, hz * 1.7, hz, .008, g.range(.05, .11), size)
      g.hiss(at, g.range(500, 1500), .7, g.range(.02, .06), size * 1.1)
    }
    for (let i = 0; i < 60; i++) g.hiss(.45 + 2 * g.random() ** 1.2, g.range(2200, 6500), 1.8, g.range(.005, .016), g.range(.08, .4))
    g.hiss(.3, 1900, .5, 1.7, .1, {attack:.35, to:900, flutter:.4})
  }},
  // A hubcap runs off on its own, falls over and spins to rest, faster and
  // faster and flatter and flatter. It always gets the last word.
  hubcap: {seconds:2.5, draw(g) {
    const hz = g.near(690, .09)
    const clank = (at:number, size:number, short:number) => {
      for (const [k, m] of [1, 2.32, 3.87, 5.6].entries()) g.ring(at, g.near(hz * m, .006), short / (1 + .4 * k), size * g.range(.5, 1) / (1 + .5 * k))
      g.hiss(at, g.near(3600, .2), 1, .008, size * .9, {attack:.0002})
    }
    clank(0, 1, .3)
    clank(g.range(.17, .24), .75, .28)
    let at = g.range(.44, .56), gap = g.range(.13, .16), size = .7
    while (gap > .013 && at < 2.3) {
      clank(at, size * g.range(.8, 1.1), .05 + gap)
      at += gap
      gap *= .905
      size *= .955
    }
  }},
  // Trim, a lamp and a number plate slide away over the road behind the car.
  skitter: {seconds:1.7, draw(g) {
    for (let i = 0; i < 3; i++) {
      const at = .05 + .16 * i + g.range(0, .08), length = g.range(.5, 1.1)
      g.hiss(at, g.range(1500, 3200), 1.1, length, g.range(.3, .6), {attack:.02, to:g.range(700, 1300), flutter:.85, flutterHz:g.range(24, 41)})
      for (let k = 0; k < 9; k++) {
        const when = at + length * g.random() ** 1.3, size = g.range(.3, 1) * (1 - .6 * (when - at) / length)
        g.ring(when, g.range(900, 3400), g.range(.012, .04), size * .7)
        g.hiss(when, g.range(2200, 5000), 1.2, .008, size)
      }
    }
  }},
  // The body goes on ringing and settles on its springs after the blow.
  settle: {seconds:1.3, draw(g) {
    for (const at of [g.range(.16, .22), g.range(.36, .46), g.range(.62, .78)]) {
      const size = 1.1 - at
      g.fall(at, 150, g.near(88, .1), .012, .16, size)
      for (const hz of [240, 530, 1180]) g.ring(at + .004, g.near(hz, .08), .1, size * .3)
      g.hiss(at, g.near(1500, .2), .8, .03, size * .5)
    }
    // A door creaks on its hinge.
    const {d, rate} = g, from = g.range(.3, .5), length = .5, hz = g.near(310, .15)
    let phase = 0
    for (let i = 0, n = Math.round(length * rate); i < n; i++) {
      const u = i / n
      phase += hz * (1 + .5 * u + .12 * Math.sin(tau * 5 * u)) / rate
      if (phase >= 1) { phase -= 1; g.ring(from + i / rate, g.near(1450, .05), .012, .2 * Math.sin(Math.PI * u)) }
    }
    d[0] = 0
  }},

  // ---- the valley's own answer, for a kit without a live room
  slopes: {seconds:2.6, rate:24000, draw(g) {
    // Slaps off the slopes, each later and darker, over a tail the air eats.
    for (const [at, size] of [[.118, 1], [.262, .72], [.431, .44], [.69, .22]])
      g.hiss(g.near(at, .06), 1500 - 1500 * at, .5, .09, size * 1.5, {attack:.006, to:380})
    g.hiss(.03, 1000, 0, 2.3, .62, {attack:.06, to:190, flutter:.2, flutterHz:6})
  }},
} satisfies Record<string, LayerSpec>

export type LayerName = keyof typeof layerSpecs
export const layerNames = Object.keys(layerSpecs) as LayerName[]
export const layerTakes = 6
export const layerRate = (name:LayerName) => (layerSpecs[name] as LayerSpec).rate ?? 48000
export function drawLayer(name:LayerName, take:number, seed = 0x5a17d) {
  const spec:LayerSpec = layerSpecs[name]
  const g = new Take(spec.rate ?? 48000, spec.seconds, rng(seed + layerNames.indexOf(name) * 7919 + take * 104729))
  spec.draw(g)
  return g.done()
}

// ---------------------------------------------------------------------------
// Recipes

// db: the layer's own level. at: seconds, or a span to pick from. rate: pitch.
// from: the least intensity that brings it. bright: grows with the intensity on
// top of the voice, so a harder hit is sharper and not only louder. tail: the
// valley as drawn, for a kit without a live room. open: only under open sky.
export type Part = Readonly<{layer:LayerName, db:number, at?:number|readonly [number, number], pan?:number, rate?:number, from?:number, bright?:1, tail?:1, open?:1}>

const tail = (db:number):Part[] => [{layer:'slopes', db, at:.004, pan:-.9, tail:1}, {layer:'slopes', db, at:.009, pan:.9, tail:1}]
// Two halves of the same thing, one for each ear.
const both = (layer:LayerName, db:number, pan:number, more:Partial<Part> = {}):Part[] =>
  [{layer, db, ...more, pan:-pan}, {layer, db:db - 1, ...more, pan, rate:(more.rate ?? 1) * .94}]
const weight = (hz:number, db:number, at = .002):Part => ({layer:'thump', db, at, rate:hz / 75})
// Rear wheels, front wheels, and the springs throwing the car up again.
const wheels = (db:number, body = db - 4):Part[] => [
  {layer:'axle', db:db + 2, at:0, pan:-.4}, {layer:'axle', db:db + 1, at:[.05, .11], pan:.4, rate:1.08},
  // No two landings are the same: the weight arrives anywhere in the first
  // fiftieth of a second, and the other end of the car up to an axle later.
  {layer:'thump', db:db - 1, at:[.001, .021], rate:66 / 75}, {layer:'thump', db:db - 4.5, at:[.045, .135], rate:1.02}, {layer:'deep', db:body + 1, from:.25},
  {layer:'spring', db:db - 20, at:[.24, .28], from:.25},
  ...both('settle', db - 11, .55, {from:.4}),
]

export const recipes = {
  // The fire and the roll stand in both ears. Leave the sharp attack in the
  // middle, where it hits.
  'boom-large': [{layer:'tick-crack', db:-3, bright:1}, {layer:'punch', db:2}, {layer:'sub', db:0}, ...both('fireball', 9, .85),
    ...both('roll', 4, .95, {open:1}), ...both('clods', -7, .8, {from:.6}), ...both('rain', -12, .9), ...tail(0)],
  'boom-small': [{layer:'tick-crack', db:-5, bright:1}, {layer:'punch', db:0, rate:1.15}, {layer:'sub', db:-5, rate:1.2}, ...both('fireball', 2, .7, {rate:1.35}),
    ...both('roll', -5, .9, {open:1, rate:1.2}), ...both('rain', -16, .7), ...tail(-5)],
  'crash-heavy': [{layer:'tick-metal', db:-4, bright:1}, {layer:'panel', db:4, pan:-.6}, {layer:'panel', db:7.5, at:[.05, .08], pan:.6, rate:.9}, {layer:'bumper', db:4.5, at:[.11, .15]}, weight(85, 1),
    {layer:'deep', db:0}, ...both('plastic', -5, .8, {at:.04}), ...both('skitter', -7, .9, {at:[.1, .16]}), ...both('settle', -8, .5),
    {layer:'hubcap', db:-11, at:[.3, .42], pan:.7, from:.72}, ...both('roll', -9, .9, {open:1, rate:1.15, from:.7}), ...tail(-3)],
  'crash-light': [{layer:'tick-metal', db:-8, bright:1}, {layer:'bumper', db:2}, ...both('panel', -3, .5, {at:[.02, .05], from:.2}), weight(85, -3),
    ...both('plastic', -12, .7, {at:.04, from:.25}), ...both('skitter', -15, .8, {at:.08, from:.35}), ...tail(-13)],
  'crash-fence': [{layer:'tick-wood', db:-5, bright:1}, {layer:'timber', db:3, pan:-.35}, {layer:'timber', db:0, at:[.02, .05], pan:.5, rate:.86, from:.4},
    weight(95, 0), {layer:'deep', db:-3, from:.4}, ...both('splinters', -6, .75, {from:.2}), {layer:'timber', db:-9, at:[.32, .5], pan:.8, rate:.78, from:.5},
    {layer:'timber', db:-13, at:[.6, .85], pan:-.7, rate:1.2, from:.7}, ...both('settle', -12, .5, {from:.6}), ...tail(-14)],
  'crash-steel': [{layer:'tick-steel', db:-8, bright:1}, {layer:'rail', db:-1, pan:-.5}, {layer:'rail', db:-4, at:[.02, .06], pan:.6, rate:.93, from:.25}, {layer:'bumper', db:1},
    weight(70, 0), {layer:'deep', db:-4, from:.4}, ...both('skitter', -14, .8, {at:.08, from:.5}), ...both('settle', -11, .5, {from:.5}), ...tail(-14)],
  'crash-hay': [...both('straw', 2.5, .45), weight(60, -1), {layer:'deep', db:-7, from:.4}, ...both('stalks', -6, .9), ...both('stalks', -13, .5, {at:[.35, .5], rate:.8, from:.5}), ...tail(-19)],
  'crash-tyre': [{layer:'rubber', db:4, pan:-.2}, {layer:'rubber', db:0, at:[.03, .07], pan:.6, rate:.88, from:.3}, {layer:'rubber', db:-6, at:[.4, .55], pan:-.7, rate:1.1, from:.5}, weight(75, -3), {layer:'deep', db:-9, from:.5}, ...tail(-18)],
  'crash-snow': [...both('snow', 3.5, .4), weight(50, 0), {layer:'deep', db:-5, from:.3}, ...both('powder', -8, .9), ...both('powder', -14, .6, {at:.4, rate:.8, from:.5})],
  'crash-water': [{layer:'tick-slap', db:-5, bright:1}, {layer:'cavity', db:-11}, weight(55, -2), {layer:'deep', db:-7, from:.3}, {layer:'sheet', db:-3, at:.006, pan:-.85},
    {layer:'sheet', db:-4, at:.02, pan:.85, rate:.92}, ...both('droplets', -7, .8, {at:.06}), ...both('droplets', -12, .5, {at:[.5, .7], rate:.85, from:.5}), ...tail(-19)],
  // A hard gravel landing compresses the suspension a second time.
  // Give the rebound its own body without sharpening the tyre hits.
  'landing-gravel': [...wheels(2, 3), ...both('stones', 0, .8), ...both('stones', -7, .95, {at:[.2, .3], rate:.8, from:.5}),
    {layer:'axle', db:9, at:[.16, .205], rate:.86, from:.65}, ...both('roll', -13, .8, {open:1, rate:1.4, from:.75}), ...tail(-7)],
  'landing-runway': [...wheels(2), {layer:'chirp', db:-13, at:.004, pan:-.5}, {layer:'chirp', db:-15, at:[.05, .11], pan:.5, rate:1.07}, ...tail(-15)],
  'landing-snow': [...wheels(-4), ...both('snow', 2, .5), ...both('powder', -9, .9), ...tail(-22)],
  'landing-grass': [...wheels(-1), ...both('straw', -1, .5), ...both('stalks', -12, .8), ...both('clods', -17, .8, {from:.5}), ...tail(-19)],
  'landing-water': [...wheels(-5), {layer:'tick-slap', db:-5}, {layer:'cavity', db:-10}, {layer:'sheet', db:-2, pan:-.85}, {layer:'sheet', db:-3, at:.03, pan:.85, rate:.94},
    ...both('droplets', -8, .8, {at:.06}), ...tail(-19)],
  'landing-deck': [...wheels(-1), {layer:'timber', db:-3, at:.002, rate:.72, pan:-.5}, {layer:'timber', db:-5, at:[.05, .11], rate:.8, pan:.5}, ...both('splinters', -18, .7, {from:.5}), ...tail(-16)],
} as const satisfies Record<string, readonly Part[]>
export type RecipeName = keyof typeof recipes
export const recipeNames = Object.keys(recipes) as RecipeName[]

// Which takes to play. A layer never repeats its last take, and the same layer
// twice in one hit uses two different ones.
export class Deal {
  private readonly last = new Map<string, number>()
  constructor(private readonly random:Random = Math.random) {}
  take(layer:string, count:number) {
    const previous = this.last.get(layer) ?? -1
    let index = Math.floor(this.random() * count)
    if (count > 1 && index === previous) index = (index + 1 + Math.floor(this.random() * (count - 1))) % count
    this.last.set(layer, index)
    return index
  }
  // One part of a hit, with its small differences from the last time.
  play(part:Omit<Part, 'layer'>, level:number) {
    const {random} = this, {at = 0, rate = 1} = part
    return {
      at:typeof at === 'number' ? at : at[0] + (at[1] - at[0]) * random(),
      rate:rate * (.97 + .06 * random()),
      gain:amp(part.db + 3 * random() - 1.5) * (part.bright ? .4 + .6 * level : 1),
    }
  }
}
// room: a live room plays the valley instead. shut: a roof overhead, nothing rolls.
export const partsOf = (name:RecipeName, level:number, room = false, shut = false):readonly Part[] =>
  (recipes[name] as readonly Part[]).filter(p => level >= (p.from ?? 0) && !(room && p.tail) && !(shut && p.open))

// One whole hit mixed in plain code, the way the kit plays it. For the tests,
// the sound lab and offline films.
const drawn = new Map<string, Float32Array>()
export function mixImpact(name:RecipeName, level:number, deal:Deal, rate = 48000, seconds = 3, gain = 1) {
  const left = new Float32Array(Math.round(seconds * rate)), right = new Float32Array(left.length)
  for (const part of partsOf(name, level)) {
    const take = deal.take(part.layer, layerTakes), key = part.layer + take
    let clip = drawn.get(key)
    if (!clip) drawn.set(key, clip = drawLayer(part.layer, take))
    const {at, rate:pitch, gain:own} = deal.play(part, level), step = layerRate(part.layer) * pitch / rate
    const angle = ((part.pan ?? 0) + 1) * Math.PI / 4, l = own * gain * (part.pan ? Math.cos(angle) : 1), r = own * gain * (part.pan ? Math.sin(angle) : 1)
    for (let i = Math.round(at * rate), p = 0; i < left.length && p < clip.length - 1; i++, p += step) {
      const k = Math.floor(p), v = clip[k] + (clip[k + 1] - clip[k]) * (p - k)
      left[i] += v * l
      right[i] += v * r
    }
  }
  return {left, right, rate}
}
