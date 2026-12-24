// The light of the air itself: sunlight scattered by a clean northern
// atmosphere (air, haze and ozone), with the light that scatters again and
// again added in (Hillaire 2020). It is worked out here, not on the card, so
// the sky, the haze between two ridges, the sun on a cloud and the light in its
// shade all come from one place and agree. Lengths are kilometres, light is
// linear, and a sun of strength 1 outside the air is the unit.

export type Rgb = [number, number, number]

const ground = 6360, top = 6460
const airScatter: Rgb = [.005802, .013558, .0331], ozone: Rgb = [.00065, .001881, .000085]
const airHeight = 8, hazeHeight = 1.2

/** How much haze hangs in the air. 1 is a clear day over the open sea. */
export type AirMass = Readonly<{ haze: number, ozone: number, albedo: number }>
export const clearAir: AirMass = { haze: .5, ozone: 1, albedo: .16 }

const reach = (r: number, mu: number, to: number) => {
  const d = r * r * (mu * mu - 1) + to * to
  return d < 0 ? -1 : -r * mu + (to >= r ? Math.sqrt(d) : -Math.sqrt(d))
}

/** One atmosphere. Building it takes a few milliseconds, asking it next to nothing. */
export class Air {
  private readonly thrown: Float64Array
  private readonly again: Float64Array
  private readonly out: Rgb = [0, 0, 0]
  private readonly seen: Rgb = [0, 0, 0]
  static readonly heights = 32
  static readonly angles = 96

  constructor(readonly mass: AirMass = clearAir) {
    const { heights, angles } = Air
    this.thrown = new Float64Array(heights * angles * 3)
    for (let j = 0, k = 0; j < heights; j++) for (let i = 0; i < angles; i++, k += 3) {
      const r = ground + this.heightOf(j / (heights - 1)), mu = this.muOf(i / (angles - 1))
      const far = reach(r, mu, top), n = 40
      const sum: Rgb = [0, 0, 0]
      for (let s = 0; s < n; s++) {
        // Short steps close by, where the air is thick.
        const a = (s / n) ** 2 * far, b = ((s + 1) / n) ** 2 * far, t = (a + b) * .5
        const e = this.density(Math.sqrt(r * r + t * t + 2 * r * mu * t) - ground)
        for (let c = 0; c < 3; c++) sum[c] += (airScatter[c] * e[0] + this.hazeOut * e[1] + ozone[c] * this.mass.ozone * e[2]) * (b - a)
      }
      for (let c = 0; c < 3; c++) this.thrown[k + c] = Math.exp(-sum[c])
    }
    this.again = this.scatterAgain()
  }

  private get hazeOut() { return .00444 * this.mass.haze }
  private get hazeScatter() { return .003996 * this.mass.haze }
  private heightOf = (u: number) => u * u * (top - ground)
  private muOf = (u: number) => { const s = u * 2 - 1; return Math.sign(s) * s * s * .999 }
  private readonly e: Rgb = [0, 0, 0]
  private density(h: number) {
    h = Math.max(0, h)
    this.e[0] = Math.exp(-h / airHeight)
    this.e[1] = Math.exp(-h / hazeHeight)
    this.e[2] = Math.max(0, 1 - Math.abs(h - 25) / 15)
    return this.e
  }

  /** The share of the sun's light that reaches a height, with the sun mu = sine of its elevation. Black behind the earth. */
  sunAt(height: number, mu: number, out: Rgb = [0, 0, 0]): Rgb {
    const { heights, angles } = Air, r = ground + Math.max(0, height)
    // The sun is a disc: it sinks behind the edge of the earth, it is not cut off.
    const edge = -Math.sqrt(Math.max(0, 1 - (ground / r) ** 2)), up = Math.min(1, Math.max(0, (mu - edge) / .0093 + .5))
    if (up <= 0) { out[0] = out[1] = out[2] = 0; return out }
    const s = Math.max(mu, edge + .0005) / .999
    const x = (Math.sign(s) * Math.sqrt(Math.abs(s)) * .5 + .5) * (angles - 1), y = Math.sqrt(Math.max(0, height) / (top - ground)) * (heights - 1)
    const i = Math.min(angles - 2, Math.max(0, Math.floor(x))), j = Math.min(heights - 2, Math.floor(y)), fx = x - i, fy = y - j, t = this.thrown
    for (let c = 0; c < 3; c++) {
      const a = (j * angles + i) * 3 + c, b = a + angles * 3
      out[c] = up * ((t[a] * (1 - fx) + t[a + 3] * fx) * (1 - fy) + (t[b] * (1 - fx) + t[b + 3] * fx) * fy)
    }
    return out
  }

  // Light that has scattered twice or more, from all sides alike. By height and by the sun's elevation.
  private static readonly rows = 6
  private static readonly columns = 24
  private scatterAgain() {
    const { rows, columns } = Air, data = new Float64Array(rows * columns * 3), sun: Rgb = [0, 0, 0]
    const around = 4, over = 6, steps = 12, pi4 = 1 / (4 * Math.PI)
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < columns; i++, k += 3) {
      const r = ground + .01 + (j / (rows - 1)) ** 2 * (top - ground - .02), mu = i / (columns - 1) * 1.2 - .2, side = Math.sqrt(1 - Math.min(1, mu * mu))
      const first: Rgb = [0, 0, 0], share: Rgb = [0, 0, 0]
      for (let a = 0; a < over; a++) for (let b = 0; b < around; b++) {
        const y = 1 - 2 * (a + .5) / over, h = Math.sqrt(1 - y * y), x = h * Math.cos((b + .5) / around * Math.PI)
        const down = reach(r, y, ground), hit = y < 0 && down > 0, far = hit ? down : reach(r, y, top)
        const left: Rgb = [1, 1, 1]
        for (let s = 0; s < steps; s++) {
          const t = (s + .5) / steps * far, dt = far / steps, at = Math.sqrt(r * r + t * t + 2 * r * y * t), e = this.density(at - ground)
          this.sunAt(at - ground, (r * mu + t * (y * mu + x * side)) / at, sun)
          for (let c = 0; c < 3; c++) {
            const scatter = airScatter[c] * e[0] + this.hazeScatter * e[1], out = airScatter[c] * e[0] + this.hazeOut * e[1] + ozone[c] * this.mass.ozone * e[2]
            const pass = Math.exp(-out * dt), here = scatter * left[c] * (1 - pass) / Math.max(1e-9, out)
            first[c] += here * sun[c] * pi4
            share[c] += here
            left[c] *= pass
          }
        }
        if (hit) {
          const lit = Math.max(0, mu)
          this.sunAt(0, mu, sun)
          for (let c = 0; c < 3; c++) first[c] += left[c] * sun[c] * lit * this.mass.albedo / Math.PI
        }
      }
      const n = around * over
      for (let c = 0; c < 3; c++) data[k + c] = first[c] / n / (1 - Math.min(.97, share[c] / n))
    }
    return data
  }
  private sky(height: number, mu: number, out: Rgb) {
    const { rows, columns } = Air
    const x = Math.min(1, Math.max(0, (mu + .2) / 1.2)) * (columns - 1), y = Math.sqrt(Math.min(1, Math.max(0, height) / (top - ground))) * (rows - 1)
    const i = Math.min(columns - 2, Math.floor(x)), j = Math.min(rows - 2, Math.floor(y)), fx = x - i, fy = y - j, t = this.again
    for (let c = 0; c < 3; c++) {
      const a = (j * columns + i) * 3 + c, b = a + columns * 3
      out[c] = (t[a] * (1 - fx) + t[a + 3] * fx) * (1 - fy) + (t[b] * (1 - fx) + t[b + 3] * fx) * fy
    }
    return out
  }

  /**
   * The light of the air in one direction, up being the sine of its elevation
   * and towards the cosine of the angle to the sun, for a sun of elevation sine mu.
   * out: the light without the haze's own glare, and in [3] that glare per unit
   * of its phase function, as brightness. far ends the look at a distance.
   */
  look(up: number, towards: number, mu: number, height = .2, far = Infinity, steps = 40): [number, number, number, number] {
    const r = ground + height, end = Math.min(far, up < 0 && reach(r, up, ground) > 0 ? reach(r, up, ground) : reach(r, up, top))
    const phase = 3 / (16 * Math.PI) * (1 + towards * towards), glare: Rgb = [0, 0, 0], light: Rgb = [0, 0, 0], left: Rgb = [1, 1, 1], { out: sun, seen } = this
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) ** 2 * end, b = ((s + 1) / steps) ** 2 * end, dt = b - a, t = (a + b) * .5
      const at = Math.sqrt(r * r + t * t + 2 * r * up * t), e = this.density(at - ground), slope = (r * mu + t * towards) / at
      this.sunAt(at - ground, slope, sun)
      this.sky(at - ground, slope, seen)
      for (let c = 0; c < 3; c++) {
        const air = airScatter[c] * e[0], haze = this.hazeScatter * e[1], out = air + this.hazeOut * e[1] + ozone[c] * this.mass.ozone * e[2]
        const pass = Math.exp(-out * dt), here = left[c] * (1 - pass) / Math.max(1e-9, out)
        light[c] += here * (air * phase * sun[c] + (air + haze) * seen[c])
        glare[c] += here * haze * sun[c]
        left[c] *= pass
      }
    }
    return [light[0], light[1], light[2], .2126 * glare[0] + .7152 * glare[1] + .0722 * glare[2]]
  }
}

/** The glare of haze round the sun: how much it throws forward, by the cosine of the angle. */
export const glarePhase = (towards: number, g = .78) =>
  3 / (8 * Math.PI) * (1 - g * g) * (1 + towards * towards) / ((2 + g * g) * (1 + g * g - 2 * g * towards) ** 1.5)
