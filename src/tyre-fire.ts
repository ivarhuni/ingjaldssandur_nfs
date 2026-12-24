import * as T from 'three'
import type { Flames } from './flames'
import type { GlowLights } from './glow-lights'
import type { Sparks } from './sparks'

// What comes off the rear tyres and out of the pipes when a driver earns speed.
// The charge of a drift climbs in steps anybody can tell apart without reading:
//
//   1  steel: a shower off the outer tyre that skips over the road
//   2  heat:  both tyres shower, and small flames lick round the rubber
//   3  fire:  the tyres burn. Ribbons of flame stream off them and curl,
//             embers rise, and the road and the car itself are lit
//
// Letting go blows the whole charge out: a burst at both tyres and a jet from
// every pipe, longer for each step, with the shock diamonds of a real one.
// High only. Colours come from whoever calls: they are the HUD's.

/** One tyre on the road, in the valley's own metres. Unit vectors. */
export type Tread = { at: T.Vector3, back: T.Vector3, out: T.Vector3 }

export interface Charge {
  /** Steps earned, 0 to 3. */ tier: number
  /** 0 to 1 inside the whole meter. */ power: number
  /** 1 at the moment of letting go, gone after a third of a second. */ kick: number
  /** Metres a second along the road. */ speed: number
  /** How much of its way is sideways, to the right above zero. */ slip: number
  color: number
  /** The burst runs: the slide is over. */ launch: boolean
}

const way = new T.Vector3(), from = new T.Vector3(), tint = new T.Color(), up = new T.Vector3(0, 1, 0)
const wave = (t: number, n: number) => Math.sin(t * (17 + 3 * n) + n * 2.4) * .5 + Math.sin(t * (31 + 5 * n) + n * 5.1) * .5
const hot = new T.Color(0xfff0d8)
/** The HUD's pastel as something burns it: added light washes out, so it starts out deeper. */
const deeper = new Map<number, number>()
function deep(color: number) {
  let own = deeper.get(color)
  if (own === undefined) {
    const c = tint.setHex(color), most = Math.max(c.r, c.g, c.b)
    deeper.set(color, own = c.setRGB((c.r / most) ** 2.1, (c.g / most) ** 2.1, (c.b / most) ** 2.1).getHex())
  }
  return own
}

/** What a stone tears off a rim: hot steel, with a hint of the colour that was earned. */
const steels = new Map<number, number>()
function steel(color: number) {
  let own = steels.get(color)
  if (own === undefined) steels.set(color, own = new T.Color(0xffa23a).lerp(tint.setHex(color), .30).getHex())
  return own
}
/** From the colour that was earned to the blue of a flame that has all the air it wants. */
const mantle = new T.Color(0x4f97ff), mixed = new T.Color()
const blue = (color: number, share: number) => mixed.copy(mantle).lerp(tint.setHex(deep(color)), share).getHex()

export class TyreFire {
  private readonly owed = new Float32Array(8)
  /** The step each tyre showed last: reaching the next one is an event. */
  private readonly reached = new Uint8Array(8)
  private seed = 1
  constructor(private readonly sparks: Sparks, private readonly flames: Flames, private readonly glow: GlowLights, private readonly density = 1) {}

  reset() { this.owed.fill(0); this.reached.fill(0); this.seed = 1 }
  private lot() { return (this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0) / 4294967296 }

  /** Sparks off a tread, rate a second. They keep some of the car's speed, so they stay with it for a moment. */
  shower(slot: number, rate: number, { at, back, out }: Tread, dt: number, speed: number, slip: number, color: number,
    fan: number, lift: number, keep: number, life: number, white: number, size = 1) {
    const { sparks } = this, now = sparks.seconds.value
    tint.setHex(color)
    let owed = this.owed[slot] + rate * this.density * dt
    for (; owed >= 1; owed--) {
      const early = dt * this.lot(), a = this.lot(), b = this.lot(), c = this.lot()
      // Most stay close to the tyre and a few fly wide. That is what gives a
      // shower its shape.
      const sideways = fan * (.10 + 1.7 * a * a * a) * (this.lot() < .82 ? 1 : -.7) + slip * speed * .30, forward = speed * (keep + .40 * b), high = lift * (.10 + 1.25 * c * c)
      const px = at.x - back.x * speed * early * .9 + out.x * .12 * (this.lot() - .5), pz = at.z - back.z * speed * early * .9 + out.z * .12 * (this.lot() - .5)
      sparks.add(px, at.y + .02, pz, now - early, out.x * sideways - back.x * forward, -back.y * forward, out.z * sideways - back.z * forward,
        life * (.35 + 1.1 * this.lot()), (.0036 + .0040 * this.lot() ** 3) * size, high, .04, 6.28 * this.lot(), tint.r, tint.g, tint.b, white * (.3 + .7 * this.lot()))
    }
    this.owed[slot] = owed
  }

  /** One rear tyre of a drifting or launching car. slot keeps its own count of sparks. */
  tyre(slot: number, tread: Tread, dt: number, time: number, { tier, power, kick, speed, slip, color, launch }: Charge, outer: boolean) {
    const { flames, glow } = this, { at, back, out } = tread
    // The tyre that carries the car does the work.
    const share = launch ? 1 : outer ? 1 : tier < 2 ? .22 : .62
    if (dt > 0) {
      // A step reached throws a burst. Between the steps the tyre only spits.
      if (!launch && tier > this.reached[slot]) this.owed[slot] += (30 + 40 * tier) * share * this.density
      this.reached[slot] = launch ? 0 : tier
      if (!launch || kick > .04) this.shower(slot, (launch ? 1500 * kick : (40 + 85 * tier) * (.35 + .65 * power)) * share, tread, dt, speed, slip, steel(color),
        launch ? 2.2 + 2.6 * kick : 1.5 + .5 * tier, launch ? 1.3 + 2 * kick : 1.2 + .45 * tier, launch ? .42 : .55, launch ? .34 : .28 + .05 * tier, .85, .85 + .1 * tier)
    }
    const flicker = 1 + .16 * wave(time, slot)
    if (launch ? kick > .04 : tier >= 1 && power > .1) {
      // Flame in the wheel arch: three, five, eight tenths of a metre. It climbs
      // the back of the tyre and is torn away by the wind of the car. The tongues
      // are as broad as the tread and stand in one another, so they are one fire
      // and never a row of candles.
      const big = launch ? .30 + .65 * kick : [0, .26, .55, 1][tier], n = tier === 3 || kick > .2 ? 4 : tier === 2 ? 3 : 2, own = deep(color)
      for (let i = 0; i < n; i++) {
        const w = wave(time * 1.3 + i * 1.7, slot + i), l = big * share * (.80 + .36 * w) * (1 - .16 * i), row = (i % 2 ? 1 : -1) * (i ? .5 : .1)
        way.copy(back).multiplyScalar(.62 + .25 * w).addScaledVector(up, .84 - .08 * i).addScaledVector(out, (outer || launch ? .42 : .06) + .20 * row + .12 * w).normalize()
        from.copy(at).addScaledVector(back, .05 + .05 * i).addScaledVector(out, .08 * row).addScaledVector(up, .05 + .04 * i)
        flames.burn(from, way, .16 + .98 * l, .048 + .040 * l, own, (.60 + .40 * power) * (launch ? 1.5 * kick : 1), { lot: slot * 7 + i * 13, ragged: 1.75, white: .42 })
      }
    }
    // The contact itself is the brightest place: rubber and stone at white heat.
    const heat = (launch ? 2.2 * kick : .20 + .34 * tier * power) * share * flicker
    tint.setHex(color).lerp(hot, .25)
    glow.add(at.x + out.x * .22 + back.x * .25, at.y + .20, at.z + out.z * .22 + back.z * .25, 1.0 + .55 * tier + 1.3 * kick, tint, 1.7 * heat)
  }

  /** The jet of one pipe. push is how hard it burns, 0 to 1, and surge the thump as it lights. */
  pipe(at: T.Vector3, back: T.Vector3, lot: number, push: number, surge: number, tier: number, color: number, radius: number, time: number, light = true) {
    if (push < .02 && surge < .02) return
    const beat = 1 + .07 * wave(time, lot), long = (.62 + .26 * tier) * (.45 + .55 * push) * beat + .45 * surge
    // It lights in the colour that was earned and then burns blue, like any clean flame.
    const own = blue(color, Math.min(1, surge * 1.6))
    this.flames.burn(at, back, long, radius * (1.65 + .10 * tier + .35 * surge), own, (.50 + .08 * tier) * push + .7 * surge, { lot, diamonds: 1, ragged: .34, white: .80 })
    if (light) this.glow.add(at.x + back.x * long * .5, at.y + back.y * long * .5, at.z + back.z * long * .5, 2.3 + .3 * tier + 1.2 * surge, own, (.75 + .15 * tier) * push * beat + 1.6 * surge, false)
  }
}
