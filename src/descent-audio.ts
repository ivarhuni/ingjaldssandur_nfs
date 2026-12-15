import { bridge } from './descent'
import type { Car, Racer } from './types'

const clamp = (x: number) => Math.max(0, Math.min(1, x))

// Metres ahead of and behind the body origin, matching vehicle.ts and
// tractor.ts. The two axles reach each end of the 8 m deck separately.
const axles: Record<Car['id'], [number, number]> = {
  motorbike: [.735, .735],
  lundi: [1.10, 1.10], toggi: [1.25, 1.26],
  rover: [1.1176, 1.1176],
  cx30: [1.30, 1.36], cx3: [1.23, 1.34], volvo: [1.41, 1.24],
  lancer: [1.27, 1.23], corolla: [1.20, 1.20], legacy01: [1.36, 1.29],
  legacy03: [1.35, 1.32], massey: [1.43, 1.18], 'massey-rally': [1.43, 1.18],
  'massey-rod': [1.652, 1.18], 'massey-super': [1.77, 1.10], 'massey-max': [1.43, 1.18],
}

// Synthesize a loop of individual stone contacts in one pass at load time.
// Each hit has an irregular, short tick and a lower thud through the tyre.
// The tail can straddle the buffer boundary without a gap or click.
export function gravelStrip(out: Float32Array, noise: Float32Array, rate: number, offset: number) {
  let seed = offset
  const draw = () => .5 + .5 * noise[seed++ % noise.length]
  for (let start = 0; start < out.length; start += 1 + Math.floor(rate * .0034 * draw())) {
    const strength = .05 + .39 * draw() ** 3
    const size = Math.round(rate * (.003 + .005 * draw()))
    const step = 2 * Math.PI * (150 + 780 * draw()) / rate
    // The pitch is constant for each contact. Advance the sinusoid by
    // recurrence to avoid a transcendental call for every audio sample.
    const twiceCos = 2 * Math.cos(step)
    let wave = 0, previous = -Math.sin(step), j = start
    for (let i = 0; i < size; i++) {
      const fade = 1 - i / size
      out[j] += strength * fade * fade * (wave + noise[j] * fade)
      const next = twiceCos * wave - previous
      previous = wave
      wave = next
      if (++j === out.length) j = 0
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = out[i] / (1 + Math.abs(out[i]))
}

type WheelState = Pick<Racer, 'distance' | 'speed' | 'brake' | 'lateral'> & {
  // A recorded driving pass can omit lateral velocity and road bounds.
  sideSpeed?: number
  yaw?: number
  limit?: number
}

export class DescentTyres {
  private readonly contacts?: number[]
  private previous?: number
  rate = 0
  gain = 0
  pan = 0
  deck = 0

  constructor(car: Car, private readonly knock: (when: number, force: number, rear: boolean) => void,
              crossesDeck = true) {
    if (!crossesDeck) return
    const [front, rear] = axles[car.id]
    this.contacts = [bridge - 4 - front, bridge - 4 + rear, bridge + 4 - front, bridge + 4 + rear]
  }

  private crossing(contacts: number[], distance: number, speed: number, fast: number, dt: number, now: number) {
    const last = this.previous ?? distance
    this.previous = distance
    const moved = distance - last
    // Interpolate crossings within a display interval. A low frame rate can
    // put both axles over a seam in one frame. Ignore seeks and recoveries.
    if (moved > 0 && speed > 0 && dt > 0 && dt <= .15 && moved <= speed * dt * 1.5 + 1) {
      for (let i = 0; i < contacts.length; i++) {
        const edge = contacts[i]
        if (last < edge && distance >= edge) {
          this.knock(now + dt * (edge - last) / moved, Math.sqrt(fast), i % 2 === 1)
        }
      }
    }
    this.deck = .5 * (Number(distance >= contacts[0] && distance < contacts[2]) +
      Number(distance >= contacts[1] && distance < contacts[3]))
  }

  update(p: WheelState, drifting: boolean, dt: number, now: number) {
    const { distance, speed, lateral, limit = Infinity } = p
    const fast = clamp(speed / 54)
    if (this.contacts) this.crossing(this.contacts, distance, speed, fast, dt, now)
    // Match the shoulder band used by Race. Only the descent narrows the
    // band as the rails close in. A long circuit never crosses the 624 deck.
    const shoulder = this.contacts ? Math.min(.96, .42 * limit) : 1.05
    const edge = clamp(1 - (limit - Math.abs(lateral)) / shoulder)
    const slip = clamp(Math.abs((p.sideSpeed ?? 0) - speed * Math.sin(p.yaw ?? 0)) / 6)
    const scrub = Math.max(slip, drifting ? 1 : p.brake ? .57 : 0)
    this.rate = .36 + fast * 1.04 + scrub * .18
    this.gain = Math.sqrt(fast) * (.27 + .21 * edge + .32 * scrub) * (1 - this.deck)
    this.pan = .54 * edge * Math.sign(lateral)
  }
}
