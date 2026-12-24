// The engine of every car, and the five rivals you can hear. One file without
// imports: the audio thread loads it as it is, the single-file page inlines it,
// and the tests and the sound lab run the same classes in Node.
//
// Each cylinder opens its exhaust valve into a pipe of its own. The pipes meet
// in one collector, and the gas leaves through a down pipe, a silencer and a
// tail pipe. Every pipe is two delay lines, one for each direction, so its
// resonances stay where the metal is while the revs climb through them.
const tau = 2 * Math.PI
const clamp = (x, low, high) => x < low ? low : x > high ? high : x
// One-pole smoothing: the share of the way covered in one sample.
const pole = (rate, hz) => 1 - Math.exp(-tau * hz / rate)
const lag = (rate, seconds) => 1 - Math.exp(-1 / (rate * seconds))

// The longest pipe, 3 m of warm gas, with room to spare.
const longestPipe = .0085
const cylinders = 6, modes = 5
// Delay lines after the two of each cylinder.
const down = 12, box = 14, tail = 16, snorkel = 18, wall = 20, lines = 21
// Slow things are worked out once in this many samples, counted by the engine
// itself so that the size of the audio block never shows.
const stride = 16
// How much air rides on the beats, against the beats themselves.
const breath = 19
// How much of what an engine is by nature louder at one speed than at another is
// taken away, and the level it is drawn to. Without this the pipes made some machines
// 15 dB louder flat out than in an even cruise.
const evened = .5, middle = .06
// The reflections that stand an engine in both ears reach back 30 ms.
const echoes = [.0047, .0113, .0191]

export class EngineCore {
  constructor(rate, spec) {
    this.rate = rate
    let size = 4
    while (size < rate * longestPipe + 4) size <<= 1
    this.mask = size - 1
    this.size = size
    this.ring = new Float32Array(size * lines)
    this.whole = new Int32Array(lines)
    this.part = new Float64Array(lines)
    // One entry a cylinder.
    this.fire = new Float64Array(cylinders)
    this.trim = new Float64Array(cylinders)
    this.last = new Float64Array(cylinders)
    this.blow = new Float64Array(cylinders)
    this.front = new Float64Array(cylinders)
    this.skin = new Float64Array(cylinders)
    this.valve = new Float64Array(cylinders)
    this.open = new Float64Array(cylinders)
    this.sip = new Float64Array(cylinders)
    this.charge = new Float64Array(cylinders)
    this.lit = new Float64Array(cylinders)
    // The block's ringing modes: two coefficients, a gain and two samples each.
    this.mode = new Float64Array(modes * 5)
    let long = 4
    while (long < rate * .03) long <<= 1
    this.yard = new Float32Array(long)
    this.load(spec)
  }

  // Another engine in the same memory. The audio thread never allocates.
  load(s) {
    const {rate} = this
    this.spec = s
    this.ring.fill(0)
    for (const part of [this.last, this.blow, this.front, this.skin, this.valve, this.mode]) part.fill(0)
    this.charge.fill(1)
    this.lit.fill(1)
    this.open.fill(s.evo)
    this.sip.fill(1)
    this.yard.fill(0)
    this.yardHead = this.sideLow = this.sideBase = this.hot = this.crackle = 0
    const n = this.n = s.fire.length
    for (let c = 0; c < n; c++) {
      this.fire[c] = s.fire[c]
      this.trim[c] = s.trim[c % s.trim.length]
      const seconds = s.runner[c % s.runner.length] / s.gas
      this.pipe(2 * c, seconds)
      this.pipe(2 * c + 1, seconds)
    }
    for (const [line, seconds] of [[down, s.down / s.gas], [box, s.box / 460], [tail, s.tail / 420], [snorkel, s.snorkel / 343]]) {
      this.pipe(line, seconds)
      this.pipe(line + 1, seconds)
    }
    s.block.forEach(([hz, ring, level], i) => {
      const r = Math.exp(-6.91 / (ring * rate)), k = i * 5
      this.mode[k] = 2 * r * Math.cos(tau * hz / rate)
      this.mode[k + 1] = -r * r
      this.mode[k + 2] = level * Math.sin(tau * hz / rate)
    })
    const airbox = Math.exp(-6.91 / (.045 * rate))
    this.airA = 2 * airbox * Math.cos(tau * s.airbox / rate)
    this.airB = -airbox * airbox
    this.airGain = .02 * 48000 / rate * Math.sin(tau * s.airbox / rate)
    const valve = Math.exp(-6.91 / (.0016 * rate))
    this.dumpA = 2 * valve * Math.cos(tau * 1700 / rate)
    this.dumpB = -valve * valve
    this.dumpGain = Math.sin(tau * 1700 / rate)

    this.kRevs = lag(rate, .023); this.kGas = lag(rate, .012); this.kCut = lag(rate, .0055)
    this.kUp = lag(rate, .045); this.kDown = lag(rate, .022); this.kBoost = lag(rate, .05)
    this.kView = lag(rate, .06)
    this.kSkin = pole(rate, s.wall); this.kTip = pole(rate, s.tip); this.kFlow = pole(rate, 900)
    this.kJet = pole(rate, 3200); this.kRumble = pole(rate, 420); this.kMouth = pole(rate, 2600); this.kBreath = pole(rate, 1500)
    this.kDc = pole(rate, 14); this.kRoad = pole(rate, 2300); this.kSide = pole(rate, 3600); this.kBase = pole(rate, 170)
    this.kCalm = lag(rate, .3); this.kSwell = pole(rate, 60); this.kHushD = pole(rate, 110)
    this.knockFade = Math.exp(-1 / (rate * s.knockTime)); this.tapFade = Math.exp(-1 / (rate * .00022))
    this.popFade = Math.exp(-1 / (rate * .0011)); this.dumpFade = Math.exp(-stride / (rate * (s.flutter ? .2 : .14)))
    this.step48 = rate / 48000

    this.seed = s.seed | 0 || 1
    this.count = this.head = 0
    this.phase = 0
    this.crank = s.idle
    this.gas = this.burn = this.cut = this.kick = this.camera = this.stall = 0
    this.spool = this.wander = 0
    this.box = this.tip = this.flow = this.jet = this.rumble = this.mouth = this.breath = 0
    this.airX = this.airY = this.intakeWas = 0
    this.knock = this.tap = this.pop = this.popFront = 0
    this.dump = this.dumpX = this.dumpY = this.dumpPhase = 0
    this.dc = this.roadL = this.roadR = 0
    this.calm = middle * middle
    this.lowA = this.lowB = this.lowC = this.swell = this.hushA = this.hushB = this.hushC = this.hushD = 0
    this.limiter = this.window = this.popsLeft = this.popWait = this.worked = this.cutWas = 0
    this.popDue = false
    this.slow(0, 0)
  }

  // The crank's speed for the simulation's rpm.
  speed(rpm) {
    const {idle, red} = this.spec
    return rpm < 900 ? idle * rpm / 900 : idle + (red - idle) * (rpm - 900) / 6300
  }

  pipe(line, seconds) {
    const samples = Math.max(1.01, seconds * this.rate)
    this.whole[line] = Math.floor(samples)
    this.part[line] = samples - Math.floor(samples)
  }

  random() {
    let x = this.seed
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.seed = x
    return x / 2147483648
  }

  // What changes slower than the sound itself.
  slow(target, pedal) {
    const {spec: s, rate} = this, dt = stride / rate
    const revs = this.revs = clamp(this.crank / s.red, 0, 1.1)
    const load = this.burn * (1 - this.cut), kick = this.kick
    this.push = load * (1 + .22 * kick)
    // The governor hunts: the idle wanders slowly, a cruising engine hardly at all.
    this.wander += (this.random() * s.hunt * (.07 + (1 - revs) ** 2) - this.wander) * lag(rate / stride, .045)
    this.turn = this.crank * (1 + this.wander * .42) / ((s.twoStroke ? 60 : 120) * rate)
    // Fuel stops when the engine is only being dragged along.
    this.fuel = Math.max(Math.min(1, this.push), clamp(1.6 - 3 * revs, 0, 1))
    // A harder charge leaves faster, so the front of the pulse is sharper.
    this.rise = lag(rate, .0003 - .00018 * Math.min(1.2, this.push))
    // What is left leaks past the valves, even when nothing turns.
    this.fall = 1 - this.turn * s.fall - 40 / rate
    this.hump = s.push * revs * (.35 + .65 * load) * (1 - .5 * this.cut)
    this.steep = s.steep * (.35 + .65 * Math.min(1.25, this.push)) * this.step48
    // The wool is a low-pass. High flow blows through it, and flow is both pedal and revs.
    this.kBox = pole(rate, s.wool * clamp(1 + s.open * (Math.min(1.25, this.push) - .35) + 1.1 * (revs - .7) * (.3 + .7 * load), .35, 3))
    // Twice the revs move twice the gas: an engine shouts at the top and mutters at the bottom.
    const view = this.camera, level = this.loudness = s.level * (1 + .2 * kick) * 10 ** (s.climb * (Math.max(.24, revs) - .72) / 20)
    this.gExhaust = s.exhaust * 10 ** (-.47 * view) * level
    this.gIntake = s.intake * 10 ** (.33 * view) * level
    this.gBlock = s.engine * 10 ** (.38 * view) * level
    this.torn = s.tear * (.55 + .75 * revs)
    this.drive = s.drive * this.push * (.5 + .75 * revs)
    // The open end radiates the fast part of the flow, and more of it is fast at the top.
    this.edge = s.bright * (.62 + .62 * revs)
    this.body = s.body * (1.25 - .45 * revs)
    this.hiss = s.jet * (1 + kick)
    // The computer shuts the plate too while the gears change.
    this.throttle = .06 + .94 * (this.gas * (1 - .8 * this.cut)) ** 2
    this.draw = (.4 + .6 * revs) * this.throttle
    this.sigh = s.hiss * .22 * revs * this.throttle
    // Bonnet, wool and floor stand between the pipes and the ear. What climbs with the
    // revs stays low, and the pedal opens it: an engine breathes, it never sings.
    this.kVoice = pole(rate, 215 + 180 * Math.min(1.25, this.push) * (.4 + .6 * revs))
    this.kHushA = pole(rate, 600 + 330 * Math.min(1.25, this.push) * (.3 + .7 * revs))
    // Full pedal is heard over an even cruise without a shout, and an idle is a purr.
    this.make = 1.75 * 10 ** ((5 * Math.max(0, 1 - this.push) - 2 * kick + (revs < .55 ? -(s.purr + (14 - s.purr) * Math.min(1, this.push)) * (1 - revs / .55) ** 1.6 : 2 * (revs - .55) / .45)) / 20)
    this.even = clamp((this.calm / (middle * middle) + 1e-6) ** (-evened / 2), .3, 2.2)
    // The compressor needs both gas and revs, and takes its time.
    const want = s.turbo ? Math.min(1, load * clamp((revs - .16) / .62, 0, 1) * (1 + .15 * kick)) : 0
    this.spool += (want - this.spool) * lag(rate / stride, want > this.spool ? .55 : .25)

    // A lift after hard work: the pipes are hot and fuel still reaches them.
    // The blip of a downshift neither ends this nor starts it again.
    this.worked = Math.max(this.worked - dt / .4, load)
    if (pedal > .7) this.window = 0
    else if (this.gas < .22 && this.worked > .62 && this.window <= 0 && this.popsLeft >= 0) {
      this.window = 1.4
      this.popsLeft = revs > .5 ? 9 : 0
      this.popWait = 0
      if (s.turbo && this.spool > .4) this.dump = 1
    }
    this.popWait -= dt
    if (this.window > 0) {
      this.window -= dt
      if (this.window <= 0) this.popsLeft = -1
    } else if (load > .7) this.popsLeft = 0
    // One bang as a rally car's ignition comes back between two gears.
    if (this.cut > .5 && this.cutWas <= .5 && this.gas > .5 && s.pops > .3) {
      this.popDue = true
      if (s.turbo && this.dump < .3) this.dump = .4 * this.spool
    }
    this.cutWas = this.cut
    // The bottle closes: what was sprayed in last burns in the pipes, in any car.
    if (kick > .75) this.hot = 1
    else if (this.hot && kick < .5) { this.hot = 0; this.crackle = 1 }
    this.crackle = Math.max(0, this.crackle - dt / .75)
    this.dump = this.dump < .002 ? 0 : this.dump * this.dumpFade
    if (s.flutter) this.dumpPhase = (this.dumpPhase + (14 + 16 * this.dump) * dt) % 1
    this.puff = !this.dump ? 0 : (s.flutter ? Math.max(0, Math.sin(tau * this.dumpPhase)) : 1) * this.dump * .42 * s.turbo * s.level
  }

  // Top dead centre: this cylinder has drawn its own charge and lights it.
  spark(c) {
    const {spec: s, revs} = this
    let lit = 1
    if (this.gas > .9 && this.crank > s.red * .992) {
      // The limiter: four firings live and three cut, in crank order.
      this.limiter = (this.limiter + 1) % 7
      if (this.limiter < 3) lit = 0
    }
    if (this.stall > .05 && .5 + .5 * this.random() < this.stall * .55) lit *= .12
    this.lit[c] = lit
    this.charge[c] = 1 + this.random() * s.spread * (1 + 5 * (1 - revs) ** 3) + this.trim[c]
    // The flame never travels at quite the same speed twice, least of all when idling.
    this.open[c] = s.evo + this.random() * s.jitter * (1 + 3 * (1 - revs) ** 3)
    this.sip[c] = 1 + this.random() * s.spread * 1.5 - 1.4 * this.trim[c]
    this.knock += lit * (1 - .9 * this.cut) * s.knock * (.15 + .2 * this.fuel + .65 * this.push) * (1 + .35 * this.random())
  }

  // The exhaust valve opens and the burnt charge leaves at once.
  release(c) {
    const s = this.spec
    this.blow[c] += this.charge[c] * this.lit[c] * (1 - .88 * this.cut) *
      (s.rest + (1 - s.rest) * this.push + s.turbo * .3 * this.spool * this.push)
    if (this.window > 0 && this.popsLeft > 0 && this.popWait <= 0 && .5 + .5 * this.random() < s.pops) {
      this.popsLeft--
      // Two or three in a row, then a breath: a crackle, not a burp.
      this.popWait = this.random() > .1 ? .016 : .07 + .13 * Math.abs(this.random())
      this.pop += s.bang * (.6 + .4 * Math.abs(this.random()))
    } else if (this.crackle > 0 && this.popWait <= 0 && Math.abs(this.random()) < this.crackle) {
      this.popWait = this.random() > -.2 ? .021 : .09
      this.pop += (.7 + .9 * this.crackle) * Math.max(1.1, s.bang)
    } else if (this.popDue) {
      this.popDue = false
      this.pop += s.bang * .8
    }
    this.tap += s.taps * (.5 + .5 * this.revs)
  }

  // rpm is the simulation's, 900 to 7200 for every vehicle, and under 900 while
  // a starter turns it. view: 0 behind the car, 1 on the bumper. stall: a knock
  // that makes the engine miss. Without a right channel the result is mono and
  // skips the road's reflections.
  render(left, right, rpm, pedal, cut, boost, view = 0, stall = 0) {
    const s = this.spec, {ring, mask, size, whole, part, fire, last, blow, front, skin, valve, mode, n} = this
    const target = this.speed(rpm)
    const plates = s.area, r = (1 - plates) / (1 + plates), damp = s.damp
    const runA = 1, downA = s.downArea, meet = 2 / (runA * n + downA)
    const {evo, shut, opened, collector} = s, {open, sip, yard} = this
    const yardMask = yard.length - 1, [one, two, three] = echoes, echoA = Math.round(one * this.rate), echoB = Math.round(two * this.rate), echoC = Math.round(three * this.rate)
    const width = s.width, {kSide, kBase} = this
    const {kRevs, kGas, kCut, kUp, kDown, kBoost, kView, kSkin, kTip, kFlow, kJet, kRumble, kMouth, kBreath, kDc, kRoad} = this
    const tapped = .8, injector = s.injector, rate = this.rate
    const road = wall * size, roadLeft = Math.round(.0021 * rate), roadRight = Math.round(.0034 * rate)
    let head = this.head
    for (let i = 0; i < left.length; i++) {
      const white = this.random()
      this.crank += kRevs * (target - this.crank)
      this.gas += kGas * (Math.min(1.15, pedal) - this.gas)
      this.burn += (this.gas > this.burn ? kUp : kDown) * (this.gas - this.burn)
      this.cut += kCut * (cut - this.cut)
      if (this.count === 0) {
        this.kick += kBoost * stride * (boost - this.kick)
        this.camera += kView * stride * (view - this.camera)
        this.stall += kBoost * stride * (stall - this.stall)
        this.slow(target, pedal)
      }
      if (++this.count === stride) this.count = 0

      this.phase += this.turn
      if (this.phase >= 1) this.phase -= 1
      const phase = this.phase, rise = this.rise, fall = this.fall, hump = this.hump
      let sum = 0, suck = 0
      for (let c = 0; c < n; c++) {
        let p = phase - fire[c]
        if (p < 0) p += 1
        const was = last[c]
        last[c] = p
        if (p < was) this.spark(c)
        if (was < open[c] && p >= open[c]) this.release(c)
        if (was < tapped && p >= tapped) this.tap += s.taps * .7 * (.5 + .5 * this.revs)
        if (injector && was < .985 && p >= .985) this.tap += injector * (.12 + .88 * this.fuel)
        blow[c] *= fall
        front[c] += rise * (blow[c] - front[c])
        let gas = front[c]
        // The piston pushes the rest out.
        if (p > .25 && p < .5) {
          const x = (p - .25) * 4, h = 4 * x * (1 - x)
          gas += h * h * hump
        }
        // The noise of a torn flow rides on the flow, never beside it.
        gas += gas * white * this.torn
        if (p > .486 && p < .806) {
          const x = (p - .486) / .32, h = 4 * x * (1 - x)
          suck += h * h * sip[c]
        }
        const out = 2 * c * size, back = out + size
        let k = head - whole[2 * c], a = ring[back + (k & mask)]
        a += (ring[back + (k - 1 & mask)] - a) * part[2 * c]
        skin[c] += kSkin * (a - skin[c])
        ring[out + head] = gas + (p > evo && p < .53 ? opened : shut) * skin[c]
        a = ring[out + (k & mask)]
        a += (ring[out + (k - 1 & mask)] - a) * part[2 * c]
        valve[c] = a
        sum += a
      }

      // Where the pipes meet nothing is lost: what does not go on goes back.
      let k = head - whole[down], at = (down + 1) * size
      let up = ring[at + (k & mask)]
      up += (ring[at + (k - 1 & mask)] - up) * part[down]
      const joint = meet * (runA * sum + downA * up)
      for (let c = 0; c < n; c++) ring[(2 * c + 1) * size + head] = (joint - valve[c]) * collector
      this.popFront += .35 * (this.pop - this.popFront)
      this.pop *= this.popFade
      at = down * size
      ring[at + head] = joint - up + this.popFront * (1 + white * .8)
      // A crest travels faster than a trough. The front leans over: the rasp of load.
      let crest = ring[at + (k & mask)]
      const ahead = Math.max(1, whole[down] + part[down] - this.steep * clamp(crest, -3, 3))
      const aheadWhole = Math.floor(ahead)
      k = head - aheadWhole
      crest = ring[at + (k & mask)]
      crest += (ring[at + (k - 1 & mask)] - crest) * (ahead - aheadWhole)

      // The silencer: a step out, wool, a step in, and a tail pipe with an open end.
      k = head - whole[box]
      at = (box + 1) * size
      let b = ring[at + (k & mask)]
      b += (ring[at + (k - 1 & mask)] - b) * part[box]
      ring[(down + 1) * size + head] = (r * crest + (1 - r) * b) * .97
      at = box * size
      ring[at + head] = (1 + r) * crest - r * b
      let e = ring[at + (k & mask)]
      e += (ring[at + (k - 1 & mask)] - e) * part[box]
      this.box += this.kBox * (e - this.box)
      k = head - whole[tail]
      at = (tail + 1) * size
      let t = ring[at + (k & mask)]
      t += (ring[at + (k - 1 & mask)] - t) * part[tail]
      ring[(box + 1) * size + head] = (-r * this.box + (1 + r) * t) * damp
      at = tail * size
      ring[at + head] = (1 - r) * this.box + r * t
      let z = ring[at + (k & mask)]
      z += (ring[at + (k - 1 & mask)] - z) * part[tail]
      this.tip += kTip * (z - this.tip)
      ring[(tail + 1) * size + head] = -.93 * this.tip
      this.flow += kFlow * (Math.abs(z) - this.flow)
      this.jet += kJet * (white - this.jet)
      this.rumble += kRumble * (this.jet - this.rumble)
      const torn = this.jet - this.rumble, {flow} = this
      let exhaust = (z - .93 * this.tip) * this.edge + z * this.body + torn * flow * flow * this.hiss / (.4 + flow)
      exhaust *= s.loud
      const loud = Math.abs(exhaust)
      exhaust *= (1 + this.drive) / (1 + (.6 * this.drive + .12) * loud)

      // The throttle plate joins the valves to the air box and its snorkel.
      const pull = -suck * this.draw
      k = head - whole[snorkel]
      at = (snorkel + 1) * size
      let mouth = ring[at + (k & mask)]
      mouth += (ring[at + (k - 1 & mask)] - mouth) * part[snorkel]
      this.mouth += kMouth * (mouth - this.mouth)
      this.breath += kBreath * (white - this.breath)
      at = snorkel * size
      ring[at + head] = pull * (1 + this.breath * .16) - .62 * this.mouth
      let air = ring[at + (k & mask)]
      air += (ring[at + (k - 1 & mask)] - air) * part[snorkel]
      ring[(snorkel + 1) * size + head] = -.86 * air
      const cavity = this.airA * this.airX + this.airB * this.airY + this.airGain * pull
      this.airY = this.airX
      this.airX = cavity
      // An open mouth is heard by how fast its flow changes.
      const intake = (air - this.intakeWas) * this.step48 * 8.4 + cavity * .5 + suck * this.sigh * torn
      this.intakeWas = air

      // Combustion, valves and injectors strike the block.
      this.knock *= this.knockFade
      this.tap *= this.tapFade
      const hit = this.knock * (.6 + .4 * white) + this.tap * (.45 + .55 * white)
      let block = 0
      for (let m = 0; m < modes * 5; m += 5) {
        const v = mode[m] * mode[m + 3] + mode[m + 1] * mode[m + 4] + mode[m + 2] * hit
        mode[m + 4] = mode[m + 3]
        mode[m + 3] = v
        block += v
      }

      // No compressor sings here and no gear: over the engine there is only air.
      let extra = 0
      if (this.puff > 0) {
        const v = this.dumpA * this.dumpX + this.dumpB * this.dumpY + this.dumpGain * white
        this.dumpY = this.dumpX
        this.dumpX = v
        extra += v * this.puff
      }
      const front2 = this.gIntake * intake
      let y = this.gExhaust * exhaust + front2 + this.gBlock * block + extra
      this.dc += kDc * (y - this.dc)
      y -= this.dc
      this.lowA += this.kVoice * (y - this.lowA)
      this.lowB += this.kVoice * (this.lowA - this.lowB)
      this.lowC += this.kVoice * (this.lowB - this.lowC)
      this.calm += this.kCalm * (this.lowC * this.lowC - this.calm)
      // The breath rides on every beat and hides what would stand alone above 400 Hz.
      this.swell += this.kSwell * (Math.abs(this.lowC) - this.swell)
      this.hushA += this.kHushA * (this.random() - this.hushA)
      this.hushB += this.kHushA * (this.hushA - this.hushB)
      this.hushC += this.kHushA * (this.hushB - this.hushC)
      this.hushD += this.kHushD * (this.hushC - this.hushD)
      y = this.make * this.even * (this.lowC + breath * this.swell * (this.hushC - this.hushD))
      if (right) {
        // The road sends the sound back a little later, on two sides.
        ring[road + head] = y
        this.roadL += kRoad * (ring[road + (head - roadLeft & mask)] - this.roadL)
        this.roadR += kRoad * (ring[road + (head - roadRight & mask)] - this.roadR)
        // What the ground, the walls and the car's own flanks send back, in one ear
        // with its sign turned: wide to two ears, gone when both become one. The
        // lowest octaves stay in the middle, where they push hardest.
        const at = this.yardHead
        yard[at] = y
        this.yardHead = at + 1 & yardMask
        const back = yard[at - echoA & yardMask] - .7 * yard[at - echoB & yardMask] + .5 * yard[at - echoC & yardMask]
        this.sideLow += kSide * (back - this.sideLow)
        this.sideBase += kBase * (this.sideLow - this.sideBase)
        const side = width * (this.sideLow - this.sideBase) + .12 * front2
        left[i] = ceiling(y + .22 * this.roadL + side)
        right[i] = ceiling(y + .22 * this.roadR - side)
      } else left[i] = ceiling(y)
      head = head + 1 & mask
    }
    this.head = head
  }
}

// Cars around the ear. Each sounds through a delay of its distance, and a delay
// that changes is the Doppler shift: of the whole sound, its noise and pops too.
// A little less than in the world, so that a pass never bends like a howl.
const stretch = .8 / 343, farthest = 150
export const packVoices = 3
const packFields = ['car', 'rpm', 'pedal', 'gap', 'side', 'hidden']

class PackVoice {
  constructor(rate, specs) {
    this.rate = rate
    this.specs = specs
    // Half the rate is half the work, and distance takes the top octave anyway.
    this.engine = new EngineCore(rate / 2, specs[0])
    let size = 4
    while (size < (farthest * stretch * 1.2 + .02) * rate / 2) size <<= 1
    this.ring = new Float32Array(size)
    this.mask = size - 1
    this.scratch = new Float32Array(16)
    this.car = -1
    this.head = this.odd = this.fade = this.silence = 0
    this.kNear = lag(rate / 32, .03); this.kHide = lag(rate / 32, .07)
    this.kAir = pole(rate, 5000)
    this.place(0, 0)
  }

  // The delay may only jump while the voice is silent.
  place(gap, side) {
    this.gap = this.gapNear = gap
    this.side = this.sideNear = side
    this.back = gap < 0 ? 1 : 0
    this.level = this.low = this.dull = this.hide = 0
    this.slap = this.slapTone = this.slapLow = this.slapLower = this.slapFront = this.thump = this.thumpAt = 0
    this.late = this.wait(Math.hypot(gap, side))
  }

  wait(away) { return 2 + Math.min(farthest, away) * stretch * this.rate / 2 }

  // car picks the machine; a new number is a new car, even with the same
  // machine. pedal: 0 to 1, up to 2 with nitro, under 0 while the gears change.
  render(left, right, send, car, rpm, pedal, gap, side, hidden) {
    if (this.car < 0 && car < 0) return
    const {ring, mask, engine, scratch, rate} = this
    for (let from = 0; from < left.length; from += 32) {
      const n = Math.min(32, left.length - from)
      if (car !== this.car && this.fade < .01) {
        this.car = car
        this.fade = 0
        if (car < 0) return
        // It was running before it came within earshot.
        engine.load(this.specs[car % 32])
        engine.crank = engine.speed(rpm)
        engine.gas = engine.burn = clamp(pedal, 0, 1)
        ring.fill(0)
        this.place(gap, side)
        this.hide = hidden
        // Its sound is still on the way, and the pipes need a moment to fill.
        this.silence = this.late + rate * .02
      }
      this.silence -= n / 2
      const want = car === this.car && this.silence < 0 ? 1 : 0
      this.fade += (want ? .06 : .2) * (want - this.fade)

      const made = n + this.odd >> 1
      this.odd = n + this.odd & 1
      // Behind the ear its nose points this way: more intake, less exhaust.
      engine.render(made === 16 ? scratch : scratch.subarray(0, made), undefined, rpm,
        clamp(pedal, 0, 1), pedal < 0 ? 1 : 0, clamp(pedal - 1, 0, 1), this.gap < 0 ? .45 : 0)
      const base = this.head
      for (let i = 0; i < made; i++) ring[base + i & mask] = scratch[i]
      this.head = base + made & mask

      // Two smoothers in a row: the speed is smooth too, and with it the pitch.
      const was = this.gap
      this.gapNear += this.kNear * (gap - this.gapNear)
      this.gap += this.kNear * (this.gapNear - this.gap)
      this.sideNear += this.kNear * (side - this.sideNear)
      this.side += this.kNear * (this.sideNear - this.side)
      this.hide += this.kHide * (hidden - this.hide)
      const away = Math.hypot(this.gap, this.side), late = this.wait(away), hide = this.hide
      // A slap of air at the door as a car goes by.
      if (was * this.gap < 0 && away < 9) {
        const speed = Math.abs(this.gap - was) * rate / 32
        if (speed > 6) { this.slap = Math.min(2.6, (speed / 22) ** 2); this.slapTone = 2900; this.slapFront = 0; this.thump = this.slap; this.thumpAt = 0 }
      }
      // In its wake the exhaust stands 3 dB closer.
      const wake = this.gap > 6 && this.gap < 24 && Math.abs(this.side) < 1.6 ? 1.41 : 1
      this.back += this.kHide * ((this.gap < 0 ? 1 : 0) - this.back)
      // 10 dB from 8 to 30 m: a little less than in the open, where nothing else is loud.
      // Door to door it is no louder than at four metres: one's own engine leads.
      const near = (6 / Math.max(4, away)) ** .87, level = near * wake * 10 ** (-.35 * hide) * this.fade
      const bright = 10 ** (-Math.min(30, .1 * away + 4 * this.back) / 20)
      const open = hide < .01 ? 1 : pole(rate, 18000 * (1200 / 18000) ** hide)
      const pan = (clamp(this.side / (away * .73 + 1), -.9, .9) + 1) * Math.PI / 4
      const toLeft = Math.cos(pan), toRight = Math.sin(pan)
      const levelStep = (level - this.level) / n, lateStep = (late - this.late) / n
      for (let i = 0; i < n; i++) {
        this.level += levelStep
        this.late += lateStep
        // Four points around the moment it left the tail pipe.
        const at = base + i * .5 - this.late, whole = Math.floor(at), f = at - whole
        const a = ring[whole - 1 & mask], b = ring[whole & mask], c = ring[whole + 1 & mask], d = ring[whole + 2 & mask]
        const p = c - a, q = 2 * a - 5 * b + 4 * c - d, r = 3 * (b - c) + d - a
        const heard = b + .5 * f * (p + f * (q + f * r))
        this.low += this.kAir * (heard - this.low)
        const airy = this.low + (heard - this.low) * bright
        this.dull += open * (airy - this.dull)
        let y = this.dull * this.level
        if (send) send[from + i] += this.dull * Math.sqrt(this.level) * .5
        if (this.slap > .001) {
          this.slapTone *= 1 - 17 / rate
          this.slapFront += (1 - this.slapFront) * 110 / rate
          if (this.slapFront > .8) this.slap *= 1 - 24 / rate
          const k = tau * this.slapTone / rate
          this.slapLow += k * (engine.random() - this.slapLow)
          this.slapLower += k * (this.slapLow - this.slapLower)
          y += this.slapLower * this.slap * this.slapFront * 1.15
          // The bow wave itself: a shove of air under the hiss.
          this.thumpAt += tau * (46 + 40 * this.thump / 2.6) / rate
          this.thump *= 1 - 11 / rate
          y += Math.sin(this.thumpAt) * this.thump * this.slapFront * .085
        }
        left[from + i] += y * toLeft
        right[from + i] += y * toRight
      }
    }
  }
}

export class EnginePack {
  constructor(rate, specs) {
    this.voices = Array.from({length: packVoices}, () => new PackVoice(rate, specs))
  }
  // controls: for each voice car, rpm, pedal, gap, side and hidden in a row.
  // gap is metres ahead of the ear, side metres to its right. send is a mono
  // feed for a room. The channels are written over.
  render(left, right, send, controls) {
    left.fill(0)
    right.fill(0)
    send?.fill(0)
    for (let i = 0, k = 0; i < this.voices.length; i++, k += packFields.length)
      this.voices[i].render(left, right, send, controls[k], controls[k + 1], controls[k + 2], controls[k + 3], controls[k + 4], controls[k + 5])
  }
}

// Untouched up to -8.4 dBFS, then bent towards -3.9.
function ceiling(x) {
  const size = Math.abs(x)
  if (size < .38) return x
  const bent = .38 + .26 * Math.tanh((size - .38) / .26)
  return x < 0 ? -bent : bent
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  // on: 1 running, 0 held, under 0 gone for good.
  const parameter = (name, defaultValue, minValue, maxValue) => ({name, defaultValue, minValue, maxValue, automationRate: 'k-rate'})
  registerProcessor('sandur-engine-core', class extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [parameter('rpm', 900, 0, 12000), parameter('pedal', 0, 0, 1.2), parameter('cut', 0, 0, 1), parameter('boost', 0, 0, 1),
        parameter('view', 0, 0, 1), parameter('stall', 0, 0, 1), parameter('on', 1, -1, 1)]
    }
    constructor(options) {
      super()
      this.engine = new EngineCore(sampleRate, options.processorOptions)
    }
    process(_inputs, [[left, right]], p) {
      if (p.on[0] < 0) {
        // The host can retain a stopped processor. Release its synthesis state at the end of the fade.
        this.engine = null
        return false
      }
      if (p.on[0] && right) this.engine.render(left, right, p.rpm[0], p.pedal[0], p.cut[0], p.boost[0], p.view[0], p.stall[0])
      return true
    }
  })
  const names = Array.from({length: packVoices}, (_, i) => packFields.map(name => name + i)).flat()
  const ranges = {car: [-1, -1, 1e6], rpm: [0, 0, 12000], pedal: [0, -1, 2], gap: [0, -300, 300], side: [0, -300, 300], hidden: [0, 0, 1]}
  registerProcessor('sandur-engine-pack', class extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [...names.map(name => parameter(name, ...ranges[name.slice(0, -1)])), parameter('on', 1, -1, 1)]
    }
    constructor(options) {
      super()
      this.pack = new EnginePack(sampleRate, options.processorOptions)
      this.controls = new Float32Array(names.length)
    }
    process(_inputs, [[left, right], [send]], p) {
      if (p.on[0] < 0) {
        this.pack = this.controls = null
        return false
      }
      if (p.on[0] && right) {
        for (let i = 0; i < names.length; i++) this.controls[i] = p[names[i]][0]
        this.pack.render(left, right, send, this.controls)
      }
      return true
    }
  })
}
