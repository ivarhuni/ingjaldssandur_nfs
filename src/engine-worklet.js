// Standalone module. Vite ships it as a local JavaScript asset, or inlines it
// into the offline HTML. The exact same pressure model runs in the audio tests.
//
// A short pressure front travels through two different-length exhaust paths.
// Pulse timing follows the crank. The dimensions of the pipes, inlet cavity
// and valve cover stay fixed when RPM changes, like a resonating instrument.
const tau = 2 * Math.PI
const bound = x => Math.max(0, Math.min(1, x))

class Cavity {
  constructor(rate, frequency, decay) {
    this.radius = Math.exp(-1 / (rate * decay))
    this.phase = tau * frequency / rate
    this.b = -(this.radius * this.radius)
    this.tune(1)
    this.x = 0
    this.y = 0
  }
  tune(ratio) {
    const phase = this.phase * ratio
    this.a = 2 * this.radius * Math.cos(phase)
    this.gain = Math.sin(phase)
  }
  tick(pressure) {
    const frame = this.a * this.x + this.b * this.y + this.gain * pressure
    this.y = this.x
    this.x = frame
    return frame
  }
}

class Pipe {
  constructor(rate, delay, damping) {
    this.buffer = new Float32Array(Math.round(rate * delay))
    this.damping = 1 - Math.exp(-tau * damping / rate)
    this.head = 0
    this.wave = 0
  }
  tick(inlet) {
    const older = this.buffer[this.head]
    this.wave += this.damping * (older - this.wave)
    this.buffer[this.head] = inlet - .52 * this.wave
    if (++this.head === this.buffer.length) this.head = 0
    return older
  }
}

export class Powertrain {
  constructor(rate, {pulses, color, rate: scale, idle, pipe, rasp, seed}) {
    this.rate = rate
    this.scale = scale
    this.idle = idle
    this.pulses = pulses
    this.diesel = scale < .7
    this.rasp = rasp
    this.seed = seed
    this.crank = 0
    this.next = 0
    this.rpm = idle
    this.pedal = 0
    this.charge = 0
    this.cut = 0
    this.drift = 0
    this.heat = 0
    this.valves = 0
    this.suction = 0
    this.oldGas = 0
    this.wake = 0
    this.pitch = 1
    this.chamber = new Cavity(rate, 138 * pipe, .0044)
    this.inlet = new Cavity(rate, 307 * pipe, .0025)
    this.flange = new Cavity(rate, 697 * pipe, .00165)
    // Short, broad valve clatter. Let the induction throat open with load.
    this.cover = new Cavity(rate, 1460 * Math.sqrt(color), .00027)
    this.throat = new Cavity(rate, 1160 * pipe, .00077)
    this.gust = 0
    this.nextMiss = 13
    this.main = new Pipe(rate, .00503 / pipe, 1910 * pipe)
    this.twin = new Pipe(rate, .00377 / pipe, 2640 * pipe)
    this.wall = new Pipe(rate, .01381, 1120)
    this.tail = new Pipe(rate, .02143, 940)
    // All time constants are in seconds and independent of the hardware rate.
    this.heatDecay = Math.exp(-1 / (rate * (.00104 / pipe)))
    this.valveDecay = Math.exp(-1 / (rate * (this.diesel ? .00255 : .00148)))
    this.suctionDecay = Math.exp(-1 / (rate * (.0042 / pipe)))
    this.cone = 1 - Math.exp(-tau * 110 / rate)
    this.edge = 1 - Math.exp(-tau * 2800 * pipe / rate)
    this.inject = 1 - Math.exp(-1 / (.00013 * rate))
    this.smooth = 1 - Math.exp(-1 / (.024 * rate))
    this.bore = 0
  }

  random() {
    let x = this.seed
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.seed = x
    return x / 2147483648
  }

  render(left, right, rpm, pedal, cut, boost) {
    const revs = bound((rpm - 900) / 6300)
    const target = this.idle + (this.scale * 7200 - this.idle) * revs
    const idleHunt = (1 - revs) ** 3
    const phaseScale = 1 / (120 * this.rate)
    const inv = 48000 / this.rate
    const arc = this.pulses
    for (let i = 0; i < left.length; ++i) {
      if ((i & 127) === 0) {
        this.cover.tune(.76 + revs * .46 + this.gust * .074)
        this.throat.tune(.64 + revs * .36 + this.pedal * .23 + this.gust * .11 + this.charge * .16)
      }
      const air = this.random()
      this.pedal += this.smooth * (pedal - this.pedal)
      this.charge += this.smooth * .31 * (boost - this.charge)
      this.cut += this.smooth * 2.6 * (cut - this.cut)
      this.rpm += this.smooth * (target - this.rpm)
      this.drift += .00027 * inv * (air - this.drift)
      this.crank -= phaseScale * this.rpm * (this.pitch + this.drift * (.34 + 2 * idleHunt))
      let pulse = 0
      const load = this.pedal * (1 - this.cut)
      if (this.crank <= 0) {
        const cylinder = this.next
        if (++this.next === arc.length) this.next = 0
        // Jitter is a fraction of a single firing interval, never audio time.
        const step = (this.next ? arc[this.next] : 1) - arc[cylinder]
        this.crank += step * (1 + this.random() * (.009 + .023 * idleHunt))
        this.pitch = 1 + this.random() * (.003 + .021 * idleHunt)
        const uneven = 1 - .20 * cylinder / arc.length + this.random() * (.135 + .10 * idleHunt)
        // Near the limiter the ECU occasionally misses a firing. A crank
        // count keeps those interruptions independent of render frame rate.
        const miss = revs > .993 && load > .85 && --this.nextMiss <= 0
        if (miss) this.nextMiss = 11 + Math.floor(3 * (1 + this.random()))
        const drag = (this.diesel ? .20 : .086) * (1-load) * revs
        const combustion = (.295 + drag + .142 * idleHunt + .68 * load + .128 * this.charge) *
          (1 - .64 * this.cut) * (miss ? .27 : 1)
        this.gust += (this.random() - this.gust) * .145
        pulse = uneven * combustion / Math.sqrt(.44 + revs * 1.18)
        // A freely turning engine should still have distinct valve taps on lift.
        this.valves = (this.diesel ? .85 : .36) * (.24 + pulse * .68)
        this.suction = (.19 + load * .81) * uneven
        this.heat += pulse * (1 - revs * .16)
      }

      this.heat *= this.heatDecay
      this.suction *= this.suctionDecay
      this.valves *= this.valveDecay
      this.bore += this.inject * (this.heat - this.bore)
      const front = this.bore * (1 + air * (.115 + load * .17))
      this.oldGas += this.cone * (front - this.oldGas)
      const port = front - this.oldGas
      const bankA = this.main.tick(port)
      const bankB = this.twin.tick(port + bankA * .16)
      const gas = port + .59 * bankA - .39 * bankB

      const block = this.chamber.tick(pulse)
      const intake = this.inlet.tick(pulse + air * .24 * this.suction)
      const bark = this.flange.tick(pulse * (.32 + .68 * load) + air * this.heat * .54)
      const rattle = this.cover.tick((pulse * .33 + air) * this.valves)
      const throat = this.throat.tick((.47 * pulse + this.suction * .65 * air) * load)
      const rough = .2 * intake + this.rasp * (.182 * bark + .127 * rattle +
        (.12 + .14 * this.gust + .16 * this.charge) * throat)
      const raw = gas * .78 + block * .32 + rough + air * this.suction * .082
      // Progressive soft saturation under load, followed by a warm outlet.
      const drive = raw * (1.1 + load * (.56 + .41 * this.gust))
      const compressed = drive / (1 + .82 * Math.abs(drive))
      this.wake += this.edge * (compressed - this.wake)

      // Near-centred direct sound survives mono playback. The opposite stack
      // and two quieter, asymmetrical early reflections supply the width.
      const direct = .66 * this.wake + .12 * rough
      const reflected = this.wall.tick(direct)
      const far = this.tail.tick(direct)
      left[i] = direct + .15 * reflected + .042 * bankA
      right[i] = direct + .16 * far + .04 * bankB
    }
  }
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  class EngineProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [
        {name:'rpm', defaultValue:900, minValue:0, maxValue:12000},
        {name:'pedal', defaultValue:0, minValue:0, maxValue:1},
        {name:'cut', defaultValue:0, minValue:0, maxValue:1},
        {name:'boost', defaultValue:0, minValue:0, maxValue:1},
        {name:'on', defaultValue:1, minValue:-1, maxValue:1},
      ].map(p=>({...p, automationRate:'k-rate'}))
    }
    constructor(options) {
      super()
      this.unit = new Powertrain(sampleRate, options.processorOptions)
    }
    process(_inputs, outputs, p) {
      if (p.on[0] < 0) return false
      const channels = outputs[0]
      if (p.on[0] && channels.length === 2)
        this.unit.render(channels[0], channels[1], p.rpm[0], p.pedal[0], p.cut[0], p.boost[0])
      return true
    }
  }
  registerProcessor('sandur-engine', EngineProcessor)
}
