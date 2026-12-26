import * as T from 'three'
import { Air, clearAir, glarePhase, type AirMass, type Rgb } from './sky-air'
import type { CloudMood } from './cloudscape'
import type { SkyLight } from './sky'

// The four hours of the valley, as a painter would note them down: what hangs
// in the air, how strong the sun is, and which clouds stand over the ridges.
// Everything here is a number that a race may change while it runs.

export type SkyMood = Readonly<{
  air: AirMass
  /** The strength of the sun outside the air, in the units of the picture. */
  power: number
  /** Light that is there without a sun: stars, the glow of the air. Linear. */
  floor: Rgb
  /** Colour kept of the air: 1 as it is, less for a greyer sky. And what a clean lens makes of it. */
  rich: number, tint: Rgb
  clouds: CloudMood
  /** How bright the sun makes a cloud, and how much the sky does. */
  cloudSun: number, cloudSky: number
  /** What a painter adds to those two. */
  dye?: readonly [sun: Rgb, shade: Rgb]
  /** How far one sees a cloud before the haze has it, in metres. */
  clear: number
  /** Where the wind goes, east and south, in metres a second at the height of the clouds. */
  wind: readonly [number, number]
  /** High ice: how much of it. */
  cirrus: number
  /** Clouds like lenses that stand over the ridges. */
  lenses: number
  /** The strength of the glare round the sun, and of the disc itself. */
  glare: number, disc: number
  /** Haze between the ridges: FogExp2 density, which thins with height, and the clear air of the way to a place, per metre. */
  haze: number, veil: number
  /** What the air makes of a ridge some kilometres off, away from the sun and towards it, as one would pick it from a photograph. */
  away: string, toward: string
}>

const heaps: CloudMood = { base: 1100, depth: 2500, cover: .56, thick: .05, ragged: 0, carved: .55, lean: 420, rain: 0, rainLight: 0 }

export const skyMoods: Readonly<Record<SkyLight, SkyMood>> = {
  day: { air: clearAir, power: 11, floor: [0, 0, 0], rich: 1.3, tint: [.96, 1.01, 1.13], clouds: heaps, cloudSun: 2.0, cloudSky: .95, clear: 40000, wind: [-15, -6], cirrus: .20, lenses: 0, glare: 1, disc: 1, haze: .00026, veil: .000055, away: '#a6c1da', toward: '#c6d6e2' },
  sunset: { air: { haze: .8, ozone: 1.25, albedo: .12 }, power: 13, floor: [.011, .013, .062], rich: 1.18, tint: [1, 1, 1], dye: [[1, .83, .82], [.94, .98, 1.13]],
    clouds: { ...heaps, base: 1900, depth: 1000, cover: .72, thick: .020, carved: .60, lean: 620 }, cloudSun: 2.6, cloudSky: 1.15, clear: 70000, wind: [-13, -5], cirrus: .55, lenses: 1, glare: 1, disc: 1, haze: .00026, veil: .00006, away: '#7d86ad', toward: '#d3936f' },
  aurora: { air: { haze: .3, ozone: 1, albedo: .3 }, power: .42, floor: [.0009, .0016, .0036], rich: 1, tint: [.50, .80, 1.30],
    clouds: { ...heaps, base: 1300, depth: 900, cover: .30, thick: .02, carved: .5, lean: 500 }, cloudSun: 4.2, cloudSky: 1.5, clear: 40000, wind: [-10, -4], cirrus: .12, lenses: 0, glare: .7, disc: 1, haze: .00034, veil: .00006, away: '#0f1a2c', toward: '#1b2a40' },
  rain: { air: { haze: 1.6, ozone: 1, albedo: .1 }, power: 9, floor: [.01, .014, .02], rich: .5, tint: [.93, 1, 1.09],
    clouds: { base: 820, depth: 2100, cover: .97, thick: .036, ragged: 1, carved: .62, lean: 900, rain: .0017, rainLight: .8 }, cloudSun: .45, cloudSky: 1.85, clear: 24000, wind: [-24, -10], cirrus: .3, lenses: 0, glare: .6, disc: .5, haze: .00031, veil: .0001, away: '#7e8b97', toward: '#a9a8a2' },
}
const snowy: Readonly<Record<SkyLight, Partial<SkyMood>>> = {
  day: { air: { ...clearAir, albedo: .7 }, clouds: { ...heaps, cover: .52, base: 1050 }, cirrus: .34, away: '#c3d5e8', toward: '#dfe6ea' },
  sunset: { air: { haze: .7, ozone: 1.25, albedo: .6 }, away: '#8a93b8', toward: '#d9a184' },
  aurora: { air: { haze: .3, ozone: 1, albedo: .8 }, away: '#142238', toward: '#20314a' },
  rain: { air: { haze: 1.6, ozone: 1, albedo: .6 }, away: '#8f9ca9', toward: '#b2b2ad' },
}
export const skyMood = (light: SkyLight, winter = false): SkyMood => winter ? { ...skyMoods[light], ...snowy[light] } : skyMoods[light]

/** What a shower leaves behind when it has gone over: washed air, a low sun and heaps with rain still under the last of them. */
export const afterRain = (winter = false): SkyMood => ({
  ...skyMoods.rain, air: { haze: .55, ozone: 1, albedo: winter ? .6 : .14 }, power: 11, floor: [0, 0, 0], rich: 1.22, tint: [1, 1, 1.08],
  clouds: { base: 960, depth: 2400, cover: .60, thick: .046, ragged: .12, carved: .57, lean: 620, rain: .0004, rainLight: .9 },
  cloudSun: 1.9, cloudSky: 1.05, clear: 38000, cirrus: .24, lenses: 0, glare: 1, disc: 1, haze: .00026, veil: .00006,
  away: winter ? '#b9cadf' : '#9db6d2', toward: winter ? '#e6d3bb' : '#dcc3a0',
})
type Loose = { -readonly [K in keyof SkyMood]: SkyMood[K] }
/** Half of one weather and half of the other, by number. The air itself and the wind stay what they are in the first. */
export function mixMood(a: SkyMood, b: SkyMood, t: number): SkyMood {
  const mix = (x: number, y: number) => x + (y - x) * t, out = { ...a } as Loose
  for (const key of ['cloudSun', 'cloudSky', 'clear', 'cirrus', 'lenses', 'glare', 'disc', 'haze', 'veil'] as const) out[key] = mix(a[key], b[key])
  const clouds = { ...a.clouds } as Record<string, number>
  for (const key of Object.keys(clouds) as (keyof CloudMood)[]) clouds[key] = mix(a.clouds[key], b.clouds[key])
  out.clouds = clouds as unknown as CloudMood
  return out
}

/** A sunset sinks for some five minutes and then goes out. A mission that takes longer holds it where its evening is best: seconds of the way down, and Infinity again when it leaves. */
export const evening = { latest: Infinity }

/** A calm shower. How much of the rain falls here while its light is already there; lightning far away; drops on the lens. A mode turns them down and gives them back when it leaves. */
export const showers = { falling: 1, lightning: 1, lens: 1 }
export const calmShowers = (falling = 1, lightning = falling, lens = falling) => { Object.assign(showers, { falling, lightning, lens }) }

const airs = new Map<string, Air>()
const airOf = (mass: AirMass) => {
  const key = JSON.stringify(mass)
  let air = airs.get(key)
  if (!air) airs.set(key, air = new Air(mass))
  return air
}

/** Works out the air of an hour before its light is asked for: the two together are a long piece for one frame of a menu. */
export const breathe = (light: SkyLight, winter: boolean) => { airOf(skyMood(light, winter).air) }

export const tableAcross = 32, tableUp = 48
const steps = 22
const luma = (c: readonly number[]) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2]

/** The light of one hour: the air as a small table for the sky's shader, and what it means for clouds, haze and lamps. */
export class HourLight {
  readonly table: T.DataTexture
  private readonly data = new Uint16Array(tableAcross * tableUp * 4)
  /** The same as plain numbers, for a sky between two others. */
  private readonly plain = new Float32Array(tableAcross * tableUp * 4)
  private readonly air: Air
  /** Sunlight on the clouds, and the light of the sky and of the ground in their shade. */
  readonly cloud = { sunlight: new T.Color(), dome: new T.Color(), bounce: new T.Color() }
  /** Linear colours of the haze: thin, by the skyline away from the sun, and what is added towards the sun. */
  readonly thin: Rgb = [0, 0, 0]
  readonly far: Rgb = [0, 0, 0]
  readonly warm: Rgb = [0, 0, 0]
  /** The haze of a ridge towards the sun, some kilometres off. */
  readonly toward: Rgb = [0, 0, 0]
  /** The same as they are now, over what they were when the hour began. */
  private first?: { thin: Rgb, warm: Rgb }
  /** The colour of the glare and of the sun's disc, of brightness 1. */
  readonly glare = new T.Color()
  private row = 0
  private sun: Rgb = [0, 0, 0]

  constructor(readonly mood: SkyMood, public elevation: number) {
    this.air = airOf(mood.air)
    this.table = new T.DataTexture(this.data, tableAcross, tableUp, T.RGBAFormat, T.HalfFloatType)
    this.table.name = 'Light of the air'
    this.table.minFilter = this.table.magFilter = T.LinearFilter
    this.set(elevation)
  }
  private tint(c: Rgb, power: number, out: Rgb = [0, 0, 0]) {
    const y = luma(c), { rich, floor, tint } = this.mood
    for (let i = 0; i < 3; i++) out[i] = Math.max(0, (y + (c[i] - y) * rich) * tint[i] * power + floor[i])
    return out
  }
  /** Light in a direction: elevation and the angle from the sun's bearing, both in radians. */
  radiance(up: number, round: number, far = Infinity, n = steps): [number, number, number, number] {
    const mu = this.elevation, y = Math.sin(up), to = y * mu + Math.cos(up) * Math.sqrt(1 - mu * mu) * Math.cos(round)
    const light = this.air.look(y, to, mu, .2, far, n), [r, g, b] = this.tint([light[0], light[1], light[2]], this.mood.power)
    return [r, g, b, light[3] * this.mood.power]
  }
  /** All of it at once, for a sun of this elevation (its sine). */
  set(elevation: number) {
    this.elevation = elevation
    for (let y = 0; y < tableUp; y++) this.line(y)
    this.table.needsUpdate = true
    this.sums()
  }
  /** A line at a time, for a sun that sinks while people drive. True when a round is complete. */
  follow(elevation: number) {
    if (!this.row) this.elevation = elevation
    this.line(this.row)
    this.row = (this.row + 1) % tableUp
    if (this.row) return false
    this.table.needsUpdate = true
    this.sums()
    return true
  }
  private line(y: number) {
    const up = (y / (tableUp - 1)) ** 2 * Math.PI / 2
    for (let x = 0; x < tableAcross; x++) {
      const c = this.radiance(up, x / (tableAcross - 1) * Math.PI), at = (y * tableAcross + x) * 4
      for (let i = 0; i < 4; i++) this.data[at + i] = T.DataUtils.toHalfFloat(this.plain[at + i] = c[i])
    }
  }
  /** Becomes a sky between two others: t of the second. */
  between(a: HourLight, b: HourLight, t: number) {
    const mix = (x: number, y: number) => x + (y - x) * t
    for (let i = 0; i < this.data.length; i++) this.data[i] = T.DataUtils.toHalfFloat(mix(a.plain[i], b.plain[i]))
    this.table.needsUpdate = true
    for (const key of ['sunlight', 'dome', 'bounce'] as const) this.cloud[key].lerpColors(a.cloud[key], b.cloud[key], t)
    this.glare.lerpColors(a.glare, b.glare, t)
    for (const key of ['thin', 'far', 'warm', 'toward'] as const) for (let i = 0; i < 3; i++) this[key][i] = mix(a[key][i], b[key][i])
  }
  private sums() {
    const { air, mood, elevation: mu } = this, { cloud } = this
    // The average light of the open sky, by solid angle.
    const dome: Rgb = [0, 0, 0]
    for (let e = 0; e < 4; e++) for (let a = 0; a < 3; a++) {
      const c = this.radiance(Math.asin((e + .5) / 4), (a + .5) / 3 * Math.PI, Infinity, 12)
      for (let i = 0; i < 3; i++) dome[i] += c[i] / 12
    }
    // Clouds stand high: they see a sun that has set below.
    air.sunAt(2.2, mu + .012, this.sun)
    const s = this.sun, on = air.sunAt(.2, mu)
    // Under a closed deck the light has bounced about until little is left of its colour.
    const pale = mood.clouds.ragged * .65, grey = luma(s)
    cloud.sunlight.setRGB(s[0] + (grey - s[0]) * pale, s[1] + (grey - s[1]) * pale, s[2] + (grey - s[2]) * pale).multiplyScalar(mood.power * mood.cloudSun / (4 * Math.PI))
    cloud.sunlight.setRGB(cloud.sunlight.r * mood.tint[0], cloud.sunlight.g * mood.tint[1], cloud.sunlight.b * mood.tint[2])
    cloud.dome.setRGB(dome[0], dome[1], dome[2]).multiplyScalar(mood.cloudSky)
    if (mood.dye) {
      const [lit, shade] = mood.dye
      cloud.sunlight.setRGB(cloud.sunlight.r * lit[0], cloud.sunlight.g * lit[1], cloud.sunlight.b * lit[2])
      cloud.dome.setRGB(cloud.dome.r * shade[0], cloud.dome.g * shade[1], cloud.dome.b * shade[2])
    }
    const { albedo } = mood.air, lit = Math.max(0, mu) * mood.power / Math.PI
    cloud.bounce.setRGB(...[0, 1, 2].map(i => albedo * (on[i] * lit + dome[i]) * [.95, 1.05, .8][i]) as Rgb).multiplyScalar(mood.cloudSky * .7)
    // Haze: thin air is blue, the whole depth of it is the colour of the skyline.
    const side = this.radiance(.014, 1.9), near = this.radiance(.014, 1.9, 5), toward = this.radiance(.014, 0), bright = luma(side) / Math.max(1e-6, luma(near))
    const g = Math.cos(.014) * Math.sqrt(1 - mu * mu) + .014 * mu, shine = toward[3] * glarePhase(g) * .35
    this.glare.setRGB(on[0], on[1], on[2])
    const strong = Math.max(1e-6, luma([this.glare.r, this.glare.g, this.glare.b]))
    this.glare.multiplyScalar(1 / strong)
    const haze = side[3] * glarePhase(Math.cos(1.9))
    const thin = [0, 1, 2].map(i => Math.max(1e-5, near[i] * bright * .86)) as Rgb
    for (let i = 0; i < 3; i++) this.warm[i] = toward[i] + shine * [this.glare.r, this.glare.g, this.glare.b][i] * mood.glare - side[i]
    const first = this.first ??= { thin, warm: [...this.warm] as Rgb }, away = new T.Color(mood.away).toArray(), sunward = new T.Color(mood.toward).toArray()
    // The painter's colour at the start; from there it follows the sun as the air itself does.
    for (let i = 0; i < 3; i++) {
      const now = Math.min(1.6, thin[i] / first.thin[i])
      this.thin[i] = away[i] * now
      this.toward[i] = this.thin[i] + (sunward[i] - away[i]) * Math.max(0, Math.min(1.6, this.warm[i] / Math.max(1e-5, first.warm[i])))
      this.far[i] = side[i] + haze * [this.glare.r, this.glare.g, this.glare.b][i] - this.thin[i]
    }
  }
  dispose() { this.table.dispose() }
}
