// Standalone module, like engine-worklet.js: Vite ships it as a local asset or
// inlines it into the offline page, and the tests and the sound lab run the same
// code in Node. It may not import anything, so src/ground-specs.ts hands the
// surface table in as plain data.
//
// Four contact patches on up to two surfaces, the wind round the car and a body
// dragging along a wall. Every gain moves at audio rate, so a surface can change
// under one side of the car without a click.
const tau = 2 * Math.PI
const bound = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x))
const amp = db => 10 ** (db / 20)
const rise = x => { x = bound(x); return x * x * (3 - 2 * x) }
// Control runs every 32 samples, counted across calls: the block size never matters.
const grid = 31
const smoothing = (rate, seconds) => 1 - Math.exp(-1 / (rate * seconds))

// A band-pass, or with low a low-pass.
class Band {
  constructor(rate, hz, q, low) {
    const w = tau * Math.min(hz, rate * .45) / rate, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha
    this.b0 = (low ? (1 - Math.cos(w)) / 2 : alpha) / a0
    this.b1 = low ? 2 * this.b0 : 0
    this.b2 = low ? this.b0 : -this.b0
    this.a1 = -2 * Math.cos(w) / a0
    this.a2 = (1 - alpha) / a0
    this.s1 = this.s2 = 0
  }
  tick(x) {
    const y = this.b0 * x + this.s1
    this.s1 = this.b1 * x - this.a1 * y + this.s2
    this.s2 = this.b2 * x - this.a2 * y
    return y
  }
}
// A resonance that can slide. bw is its width in Hz.
class Mode {
  constructor(rate, hz, bw, gain) {
    this.w = tau * hz / rate
    this.r = Math.exp(-Math.PI * bw / rate)
    this.c = -this.r * this.r
    this.gain = gain
    this.x = this.y = 0
    this.tune(1)
  }
  tune(ratio) {
    const w = Math.min(2.8, this.w * ratio)
    this.a = 2 * this.r * Math.cos(w)
    this.s = Math.sin(w) * this.gain
  }
  tick(u) {
    const v = this.a * this.x + this.c * this.y + this.s * u
    this.y = this.x
    this.x = v
    return v
  }
}

// A stone, a stalk, a plank or a creak: two short modes struck once. Both start
// from zero, so the hit is sharp and never a click.
class Chips {
  constructor(rate, size) {
    this.rate = rate
    this.size = size
    this.used = 0
    this.at = new Float64Array(size * 8)
    this.left = new Int32Array(size)
  }
  // ms: until the hit is 30 dB down.
  strike(hz, partner, ms, level) {
    let i = this.used
    // A full pool drops the hit that has least left to say.
    if (i === this.size) { i = 0; for (let k = 1; k < this.size; k++) if (this.left[k] < this.left[i]) i = k }
    else this.used++
    const {rate, at} = this, o = i * 8, n = ms * .001 * rate
    const r = Math.exp(-3.454 / n), r2 = r * r
    const w = tau * Math.min(hz, rate * .4) / rate, w2 = tau * Math.min(hz * partner, rate * .42) / rate
    at[o] = 0; at[o + 1] = -level * Math.sin(w) / r; at[o + 2] = 2 * r * Math.cos(w); at[o + 3] = -r2
    at[o + 4] = 0; at[o + 5] = -level * .55 * Math.sin(w2) / r; at[o + 6] = 2 * r * Math.cos(w2); at[o + 7] = -r2
    this.left[i] = Math.ceil(n * 2.2)
  }
  tick() {
    const {at, left} = this
    let sum = 0
    for (let i = 0; i < this.used; i++) {
      const o = i * 8
      const u = at[o + 2] * at[o] + at[o + 3] * at[o + 1], v = at[o + 6] * at[o + 4] + at[o + 7] * at[o + 5]
      at[o + 1] = at[o]; at[o] = u
      at[o + 5] = at[o + 4]; at[o + 4] = v
      sum += u + v
      if (--left[i] <= 0) {
        const last = --this.used
        if (last !== i) { at.copyWithin(o, last * 8, last * 8 + 8); left[i] = left[last]; i-- }
      }
    }
    return sum
  }
}

// Air bubbles under water. A bubble of radius r metres rings at 3.26 / r Hz and
// rises as it dies, which is what makes water sound like water.
class Bubbles {
  constructor(rate, size) {
    this.rate = rate
    this.size = size
    this.used = 0
    this.at = new Float64Array(size * 5)
  }
  blow(radius, level) {
    if (this.used === this.size) return
    const {rate, at} = this, o = this.used++ * 5, hz = 3.26 / radius, seconds = 11 / hz + .004
    at[o] = 0
    at[o + 1] = tau * hz / rate
    at[o + 2] = 1 + .08 / (seconds * 1.6 * rate)
    at[o + 3] = level
    at[o + 4] = Math.exp(-1 / (seconds * .5 * rate))
  }
  tick() {
    const {at} = this
    let sum = 0
    for (let i = 0; i < this.used; i++) {
      const o = i * 5
      sum += Math.sin(at[o]) * at[o + 3]
      at[o] += at[o + 1]
      at[o + 1] *= at[o + 2]
      at[o + 3] *= at[o + 4]
      if (at[o + 3] < 2e-5) {
        const last = --this.used
        if (last !== i) { at.copyWithin(o, last * 5, last * 5 + 5); i-- }
      }
    }
    return sum
  }
}

// One surface under one side of the car.
class Bed {
  constructor(rate, row, random, side) {
    this.rate = rate
    this.row = row
    this.random = random
    this.side = side
    const band = b => ({f: new Band(rate, b.hz, b.q, b.low), level: amp(b.db), sparse: b.sparse || 0, g: 0, to: 0})
    this.roll = row.roll.map(band)
    this.slide = (row.slide ? row.slide.bands : []).map(band)
    this.bands = this.roll.concat(this.slide)
    this.spray = row.spray ? band(row.spray) : undefined
    this.grains = (row.grains || []).map(g => ({...g, level: amp(g.db), due: -Math.log(1 - .5 * (1 + random())), hits: 0, strength: 0}))
    this.planks = row.planks ? {...row.planks, level: amp(row.planks.db), phase: [.2, .7]} : undefined
    this.waves = row.waves ? {...row.waves, level: amp(row.waves.db), phase: [.1, .61], force: [1, 1], long: [1, 1], left: 0, patch: .4, goal: .6, step: 0, g: 0, to: 0} : undefined
    this.dark = row.dark ? [new Band(rate, row.dark, .62, 1), new Band(rate, row.dark, 1.1, 1)] : undefined
    this.ease = smoothing(rate, .014)
    this.rough = 1
    this.slow = this.fast = this.shake = 0
    this.turn = random() * tau
    this.metres = 0
    this.chips = new Chips(rate, 40)
    this.bubbles = new Bubbles(rate, 24)
  }

  // pace: m/s. front, rear: slip in m/s. load: 1 is an even share of the car.
  // ripple: how deep the washboard is here, or under 0 when nobody knows.
  control(pace, front, rear, load, wet, seconds, ripple) {
    const {row, random} = this
    const roll = pace > .04 ? (pace / 30) ** ((pace > 30 ? row.slope * .72 : row.slope) / 20) : 0
    const push = Math.sqrt(load), slip = Math.sqrt(front * front + rear * rear)
    // The road is never even: two slow wanders, one by the metre and one faster.
    const step = bound(seconds * (1.5 + pace / 5))
    this.slow += step * .5 * (random() - this.slow)
    this.fast += bound(step * 6) * (random() - this.fast)
    this.rough = Math.max(.25, 1 + row.rough * (1.5 * this.slow + .5 * this.fast))
    for (const b of this.roll) b.to = b.level * roll * push * this.rough
    if (this.spray) this.spray.to = this.spray.level * wet * Math.min(1.4, pace / 30) ** 2 * push
    if (row.slide) {
      const {full, shake, depth, surge = 0} = row.slide
      const on = rise((slip - .5) / (full - .5)) * (.82 + .18 * Math.min(2, slip / full))
      // A slide digs in and lets go. The beat itself wanders, so it is no siren.
      this.turn += tau * shake * seconds * (1 + .45 * this.fast)
      const beat = 1 - depth * (.5 + .5 * Math.sin(this.turn)) + surge * this.slow
      for (const b of this.slide) b.to = b.level * on * push * Math.max(.1, beat)
    }
    for (const g of this.grains) {
      const window = g.until ? 1 - rise((pace - g.until * .55) / (g.until * .45)) : 1
      const moving = Math.max(pace, slip * 2)
      const hits = Math.min(g.cap, g.per * moving) * Math.min(3, 1 + (g.slip || 0) * slip) * window
      g.hits = moving > .15 ? hits / this.rate : 0
      g.strength = g.level * push * Math.min(1.3, (moving / 20) ** (g.until ? .25 : .45)) * (1 + .05 * Math.min(8, slip))
    }
    if (this.planks) {
      this.planks.step = pace / this.planks.pitch / this.rate
      this.planks.strength = this.planks.level * push * Math.min(1.3, (pace / 20) ** .55)
    }
    if (this.waves) {
      // Traffic presses a loose road into even waves, a stretch here and there.
      // The wheels drum over them: the shake a gravel road puts in your chest.
      const v = this.waves, moved = pace * seconds
      if (ripple >= 0) v.goal = ripple
      else if ((v.left -= moved) <= 0) { v.left = 9 + 11 * (1 + random()); v.goal = bound(.5 + .75 * random()) }
      v.patch += bound(moved / 5) * (v.goal - v.patch)
      v.step = pace / v.pitch / this.rate
      v.to = v.level * v.patch * push * bound((pace - 4) / 12) * Math.min(1.25, Math.sqrt(pace / 25))
    }
  }

  strike(g) {
    const {random} = this, u = .5 * (1 + random()), v = .5 * (1 + random())
    // Many small ones and now and then a big one.
    const size = .1 + .9 * u * u * u
    if (g.kind === 'bubble') return this.bubbles.blow(g.lo * (g.hi / g.lo) ** v, g.strength * size)
    // Three stones in a hundred fly up into the wheel arch.
    if (g.arch && .5 * (1 + random()) < g.arch)
      return this.chips.strike(210 * 2 ** v, 2.3, 14 + 10 * u, g.strength * (1.1 + 1.3 * u))
    this.chips.strike(g.lo * (g.hi / g.lo) ** v, 1.35 + .5 * u, g.ms[0] + (g.ms[1] - g.ms[0]) * (1 - v) , g.strength * size)
  }

  tick(w) {
    let y = 0
    const ease = this.ease, burr = w * w * w * 2.65
    for (let i = 0; i < this.bands.length; i++) {
      const b = this.bands[i]
      b.g += ease * (b.to - b.g)
      y += b.f.tick(b.sparse ? burr : w) * b.g
    }
    if (this.spray) {
      this.spray.g += ease * (this.spray.to - this.spray.g)
      y += this.spray.f.tick(burr) * this.spray.g
    }
    for (const g of this.grains) if (g.hits > 0 && (g.due -= g.hits) <= 0) {
      g.due += -Math.log(1 - .4999 * (1 + this.random()))
      if (g.due <= 0) g.due = 1
      this.strike(g)
    }
    const p = this.planks
    if (p && p.step) for (let axle = 0; axle < 2; axle++) if ((p.phase[axle] += p.step) >= 1) {
      // No two boards are cut alike, and none lies at exactly the same gap.
      const r = this.random()
      p.phase[axle] = .22 * r
      const r2 = this.random(), hard = p.strength * (.7 + .5 * r2 * r2)
      const {hz, ms} = p
      this.chips.strike(hz[0] * (1 + .16 * r), 1.68 + .2 * r2, ms[0], hard)
      this.chips.strike(hz[1] * (1 + .14 * r2), 2.02, ms[1], hard)
      this.chips.strike(hz[2] * (1 + .3 * r), 1.6, ms[2], hard * .3)
    }
    const v = this.waves
    if (v && (v.g += ease * (v.to - v.g)) > 1e-5) for (let axle = 0; axle < 2; axle++) {
      if ((v.phase[axle] += v.step * v.long[axle]) >= 1) {
        // No two waves are alike, or a steady speed would play a note.
        v.phase[axle] -= 1; v.force[axle] = .55 + .9 * this.random(); v.long[axle] = .74 + .52 * this.random()
      }
      const x = v.phase[axle] / .42
      y += ((x < 1 ? (4 * x * (1 - x)) ** 2 : 0) - .224) * v.force[axle] * v.g
    }
    if (this.chips.used) y += this.chips.tick()
    if (this.bubbles.used) y += this.bubbles.tick()
    return this.dark ? this.dark[1].tick(this.dark[0].tick(y)) : y
  }
}

// A body held against a rail: the metal catches, loads up and lets go, some
// hundred times a second and never evenly. Each release strikes the rail's own
// modes; the grinding between them is noise through the same modes.
class Scrape {
  constructor(rate, kinds, random) {
    this.rate = rate
    this.random = random
    this.kinds = kinds.map(k => ({modes: k.hz.map(([hz, bw, g]) => new Mode(rate, hz, bw, g)), level: amp(k.db), grind: k.grind, hop: k.hop}))
    this.level = this.want = this.load = this.kick = 0
    this.limit = 1
    this.speed = 0
    this.kind = this.kinds[0]
    // The last touch is gone 90 ms after the car has left the rail.
    this.on = smoothing(rate, .012)
    this.off = smoothing(rate, .022)
    this.decay = Math.exp(-1 / (rate * .0011))
  }
  control(force, kind, speed) {
    const next = this.kinds[bound(Math.round(kind), 0, this.kinds.length - 1)]
    if (force > 0 && this.level < .02) this.kind = next
    const moving = bound((speed - 1.5) / 5)
    this.want = force > .01 ? bound(.35 + .65 * force) * moving : 0
    this.step = (28 + 4.4 * Math.min(45, speed)) * this.kind.hop / this.rate
  }
  tick(w) {
    this.level += (this.want > this.level ? this.on : this.off) * (this.want - this.level)
    if (this.level < 1e-4) return 0
    if ((this.load += this.step * (1 + .5 * w)) >= this.limit) {
      this.kick += this.limit * (.75 + .5 * Math.abs(w))
      this.load = 0
      const r = this.random()
      this.limit = .55 + .45 * r * r + .5 * Math.abs(this.random())
    }
    this.kick *= this.decay
    const u = (this.kick * (.45 + .55 * w) + w * this.kind.grind * (.4 + this.load)) * this.level
    let y = 0
    for (const m of this.kind.modes) y += m.tick(u)
    return y * this.kind.level
  }
}

// Air: the body of the rush and the hiss of mirrors and edges, each ear its own.
class Wind {
  constructor(rate, spec, open, random) {
    this.random = random
    this.spec = spec
    this.open = open ? amp(spec.open) : 1
    this.ears = [0, 1].map(() => ({body: new Band(rate, spec.body.hz, spec.body.q), edge: new Band(rate, spec.edge.hz, spec.edge.q),
      helmet: open ? new Band(rate, spec.helmet.hz, spec.helmet.q) : undefined, g: 0, e: 0, to: 0, toEdge: 0, flap: 0}))
    this.body = amp(spec.body.db)
    this.edge = amp(spec.edge.db)
    this.helmet = open ? amp(spec.helmet.db) : 0
    this.ease = smoothing(rate, .03)
    this.slow = this.mid = 0
  }
  control(speed, shelter, gust, lean, seconds) {
    // 55 dB for ten times the speed, easing off where the game is faster than life.
    const pace = speed / 30, flow = (pace < 1 ? pace ** 2.75 : Math.min(2, pace) ** 1.9) * this.open * amp(-12 * shelter)
    this.slow += bound(seconds * 1.1) * (this.random() * 2.4 - this.slow)
    this.mid += bound(seconds * 9) * (this.random() - this.mid)
    const air = Math.max(.35, 1 + .36 * gust + .42 * this.slow + .4 * this.mid)
    this.ears.forEach((ear, i) => {
      ear.flap += bound(seconds * 40) * (this.random() - ear.flap)
      // A cross-wind leans at most 4 dB to its side.
      const side = amp(2 * lean * (i ? 1 : -1))
      ear.to = flow * air * side * (1 + .35 * ear.flap)
      ear.toEdge = ear.to * Math.sqrt(air)
    })
  }
  tick(i, w) {
    const ear = this.ears[i]
    ear.g += this.ease * (ear.to - ear.g)
    ear.e += this.ease * (ear.toEdge - ear.e)
    if (ear.g < 1e-6) return 0
    let y = ear.body.tick(w) * this.body * ear.g + ear.edge.tick(w) * this.edge * ear.e
    if (ear.helmet) y += ear.helmet.tick(w) * this.helmet * ear.g
    return y
  }
}

export class Ground {
  // spec: the plain table of src/ground-specs.ts. open: a rider or an open cab.
  constructor(rate, {surfaces, wind, scrape, open = false, seed = 77}) {
    this.rate = rate
    this.rows = surfaces
    this.first = 0
    this.end = 0
    this.gravel = surfaces.findIndex(s => s.id === 'gravel')
    this.wetGravel = surfaces.findIndex(s => s.id === 'wet-gravel')
    this.seed = seed | 0 || 1
    this.random = () => {
      let x = this.seed
      x ^= x << 13
      x ^= x >>> 17
      x ^= x << 5
      this.seed = x
      return x / 2147483648
    }
    this.sides = [-1, 1].map(side => ({side, weights: new Float64Array(surfaces.length), gains: new Float64Array(surfaces.length),
      beds: [], now: -1}))
    this.wind = new Wind(rate, wind, open, this.random)
    this.scrape = new Scrape(rate, scrape, this.random)
    this.clock = 0
    this.speed = this.front = this.rear = this.steer = this.angle = 0
    this.load = .5
    this.touch = 1
    this.contact = 1
    this.step = (grid + 1) / rate
    // 95 % of the way across a surface change in 120 ms.
    this.blend = smoothing(rate, .04) * (grid + 1)
    this.glide = smoothing(rate, .03) * (grid + 1)
    this.land = smoothing(rate, .012)
    this.pan = 0
  }

  control(c) {
    const {glide, step} = this
    this.speed += glide * (Math.max(0, c.speed) - this.speed)
    this.front += glide * (Math.abs(c.front) - this.front)
    this.rear += glide * (Math.abs(c.rear) - this.rear)
    this.load += glide * (bound(c.load) - this.load)
    this.steer += glide * (c.steer - this.steer)
    this.angle += glide * (Math.abs(c.angle ?? 0) - this.angle)
    this.contact = bound(c.contact)
    const wet = bound(c.wet)
    // Weights change only here. Include both sides and every fading surface,
    // visiting rows in order since both sides share the random stream.
    this.first = this.rows.length
    this.end = 0
    for (const s of this.sides) {
      const under = bound(Math.round(s.side < 0 ? c.left : c.right), 0, this.rows.length - 1)
      const load = 2 * (s.side < 0 ? this.load : 1 - this.load)
      // The first surface is there at once. Later ones fade in.
      const blend = s.now < 0 ? 1 : this.blend
      s.now = under
      for (let i = 0; i < this.rows.length; i++) {
        let goal = i === under ? 1 : 0
        if (under === this.gravel) goal = i === this.gravel ? 1 - wet : i === this.wetGravel ? wet : 0
        s.weights[i] += blend * (goal - s.weights[i])
        if (Math.abs(goal - s.weights[i]) < .001) s.weights[i] = goal
        const w = s.weights[i]
        s.gains[i] = Math.sqrt(w)
        if (w <= 0) continue
        if (i < this.first) this.first = i
        if (i >= this.end) this.end = i + 1
        const bed = s.beds[i] ??= new Bed(this.rate, this.rows[i], this.random, s.side)
        bed.control(this.speed, this.front, this.rear, load, wet, step, c.ripple ?? -1)
      }
    }
    this.wind.control(this.speed, bound(c.shelter), bound(c.gust, -1, 1), bound(c.lean, -1, 1), step)
    this.scrape.control(bound(c.scrape), c.rub, this.speed)
    this.pan += glide * (bound(c.side, -1, 1) - this.pan)
  }

  render(left, right, c) {
    const [a, b] = this.sides
    for (let i = 0; i < left.length; i++) {
      if ((this.clock++ & grid) === 0) this.control(c)
      const w = this.random(), v = this.random()
      this.touch += this.land * (this.contact - this.touch)
      let l = 0, r = 0
      for (let k = this.first; k < this.end; k++) {
        if (a.weights[k] > 0) l += a.beds[k].tick(w) * a.gains[k]
        if (b.weights[k] > 0) r += b.beds[k].tick(v) * b.gains[k]
      }
      const drag = this.scrape.tick(w)
      // Each side leans to its own ear and is still there in the other one.
      left[i] = (.86 * l + .42 * r) * this.touch + this.wind.tick(0, w) + drag * (1 - .62 * Math.max(0, this.pan))
      right[i] = (.86 * r + .42 * l) * this.touch + this.wind.tick(1, v) + drag * (1 + .62 * Math.min(0, this.pan))
    }
  }
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  const inputs = [['speed', 0, 0, 200], ['front', 0, -100, 100], ['rear', 0, -100, 100], ['load', .5, 0, 1], ['left', 0, 0, 32],
    ['right', 0, 0, 32], ['wet', 0, 0, 1], ['shelter', 0, 0, 1], ['gust', 0, -1, 1], ['lean', 0, -1, 1], ['contact', 1, 0, 1],
    ['steer', 0, -1, 1], ['scrape', 0, 0, 1], ['side', 0, -1, 1], ['rub', 0, 0, 8], ['ripple', -1, -1, 1], ['angle', 0, 0, 2], ['on', 1, -1, 1]]
  class GroundProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return inputs.map(([name, defaultValue, minValue, maxValue]) => ({name, defaultValue, minValue, maxValue, automationRate: 'k-rate'}))
    }
    constructor(options) {
      super()
      this.unit = new Ground(sampleRate, options.processorOptions)
      this.now = {}
    }
    process(_inputs, outputs, p) {
      if (p.on[0] < 0) {
        // The host can retain a stopped processor. Release its synthesis state at the end of the fade.
        this.unit = this.now = null
        return false
      }
      const [left, right] = outputs[0]
      if (!p.on[0] || !right) return true
      for (const [name] of inputs) this.now[name] = p[name][0]
      this.unit.render(left, right, this.now)
      return true
    }
  }
  registerProcessor('sandur-ground', GroundProcessor)
}
