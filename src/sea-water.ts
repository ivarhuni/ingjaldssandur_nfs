import * as T from 'three'
import { aerialUniforms } from './aerial-fog'
import { activeGraphics } from './graphics'
import { SeaFoam } from './sea-foam'
import { SeaRipples, rippleCell, rippleCells, rippleSize } from './sea-ripples'
import { seaColours, seaSurface, type SeaSurface } from './sea-surface'
import { seaPoint, seaWeather, SeaWaves, type SeaPoint } from './sea-waves'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'
import type { Track } from './types'

// The sea of a valley: its waves, its rings, its foam and its skin, and the few
// questions everybody else asks of it. There is one for every valley that
// shows the bay. seaOf(track) finds it.

type Land = ReturnType<typeof terrainFor>
const encode = (c: number) => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055

export class Sea {
  readonly waves: SeaWaves
  readonly rings?: SeaRipples
  readonly foam?: SeaFoam
  readonly surface: SeaSurface
  /** Where the lively part of the sea is: the player, or whatever the lens follows. */
  readonly focus = { x: 0, z: 0, held: false }
  private readonly ringAt = { value: new T.Vector3(0, 0, 1 / rippleSize) }
  private readonly deep: T.Vector3
  private seen = 0
  private ready = false
  private disposed = false
  private readonly point = seaPoint()

  constructor(readonly land: Land, readonly light: SkyLight, private readonly time: { value: number }, sky?: T.CubeTexture) {
    const lively = activeGraphics().shader !== 'low'
    this.waves = new SeaWaves(land.shoreline, seaWeather[light])
    if (lively) {
      this.rings = new SeaRipples((x, z) => -land.height(x, z))
      this.foam = new SeaFoam(this.waves)
    }
    const none = { seaRings: { value: null }, seaFoam: { value: null }, seaFoamAt: { value: new T.Vector3(1e7, 1e7, 1) } }
    if (!lively) this.ringAt.value.set(1e7, 1e7, 1)
    this.surface = seaSurface(land, light, this.waves, { ...none, ...this.foam?.uniforms, ...(this.rings ? { seaRings: { value: this.rings.texture } } : {}), seaRingAt: this.ringAt }, sky)
    const { deep, shoal } = seaColours[light]
    this.deep = new T.Vector3(...deep.map((v, i) => encode(v * .62 + shoal[i] * .38)) as [number, number, number])
    this.surface.mesh.geometry.addEventListener('dispose', () => this.dispose())
    this.waves.at(time.value)
  }

  /** The clock the picture shows. */
  get now() { return this.time.value }

  /** Is this place in the sea? Not the river, not the strand. */
  covers(x: number, z: number) { return this.waves.offshore(x, z) > 0 && this.land.height(x, z) < -.02 }
  /** Metres off the tide line, below zero on land. */
  offshore(x: number, z: number) { return this.waves.offshore(x, z) }
  /** How deep the bottom lies under the resting sea. */
  depth(x: number, z: number) { return this.waves.offshore(x, z) > 330 ? 8 : -this.land.height(x, z) }

  /** Height of the water over a place, with every wake and ring in it. t is a second of now. */
  height(x: number, z: number, t = this.now) { return this.waves.height(x, z, t) + (this.rings?.at(x, z) ?? 0) + this.surface.level.value }

  /** Height, slope, rise, the way the water goes and whether it breaks here. */
  read(x: number, z: number, t = this.now, out: SeaPoint = this.point) {
    this.waves.read(x, z, t, out)
    out.y += this.surface.level.value
    const { rings } = this
    if (rings) {
      const a = rings.at(x, z), e = rippleCell
      if (a) {
        out.y += a
        out.sx += (rings.at(x + e, z) - rings.at(x - e, z)) / (2 * e)
        out.sz += (rings.at(x, z + e) - rings.at(x, z - e)) / (2 * e)
      }
    }
    return out
  }

  /** Something falls in or shoots out: radius in metres, much in m/s, down when below zero. White water comes with it. */
  splash(x: number, z: number, radius: number, much: number) {
    this.rings?.push(x, z, radius, much)
    this.foam?.lay(x, z, x, z, radius * 1.35, Math.min(1, Math.abs(much) * .16), Math.min(1.1, Math.abs(much) * .22), .6)
  }
  /** A hull on its way: it presses the water down, and foam stays behind it. */
  hull(x: number, z: number, fx: number, fz: number, halfLength: number, halfWidth: number, draught: number, dt: number) {
    this.rings?.hull(x, z, fx, fz, halfLength, halfWidth, draught, dt)
  }

  /** Once a frame, before the world is drawn. */
  step(renderer: T.WebGLRenderer, camera: T.Camera) {
    const t = this.now, dt = Math.min(.1, Math.max(0, t - this.seen))
    this.seen = t
    this.waves.at(t)
    const { rings, foam, focus } = this, e = camera.matrixWorld.elements
    if (!focus.held) { focus.x = e[12] - e[8] * 22; focus.z = e[14] - e[10] * 22 }
    if (!this.ready) { this.ready = true; foam?.prepare(renderer) }
    const off = this.waves.offshore(focus.x, focus.z), near = off > -260
    // On the way there the rings read the bottom, a few rows with every picture.
    if (rings && !near && off > -460) rings.follow(focus.x, focus.z, 8)
    if (rings && near) {
      rings.follow(focus.x, focus.z)
      rings.run(dt)
      this.ringAt.value.set((rings.corner.x + rippleCells / 2) * rippleCell, (rings.corner.z + rippleCells / 2) * rippleCell, 1 / rippleSize)
    }
    if (foam && near) foam.step(renderer, focus.x - e[8] * 40, focus.z - e[10] * 40, dt)
    aerialUniforms.aerialSea.value.y = t
    this.look(camera)
  }
  /** Is this lens over the water or under it? */
  look(camera: T.Camera) {
    const e = camera.matrixWorld.elements
    this.surface.under.value = e[13] < 6 && e[13] < this.height(e[12], e[14], this.now) ? 1 : 0
    this.claim()
  }

  private claim() {
    const { aerialSea, aerialDeep } = aerialUniforms, v = aerialSea.value
    v.x = this.surface.level.value - .10
    v.z = this.light === 'day' ? 1 : this.light === 'sunset' ? .75 : this.light === 'rain' ? .22 : .12
    v.w = 1
    aerialDeep.value.x = this.deep.x; aerialDeep.value.y = this.deep.y; aerialDeep.value.z = this.deep.z
    owner = this
  }
  /** The tide: metres above the chart. */
  set level(v: number) { this.surface.level.value = v }
  get level() { return this.surface.level.value }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.waves.dispose()
    this.rings?.dispose()
    this.foam?.dispose()
    if (owner === this) { owner = undefined; aerialUniforms.aerialSea.value.w = 0 }
    if (seas.get(this.land) === this) seas.delete(this.land)
  }
}

let owner: Sea | undefined
const seas = new Map<Land, Sea>()

/** Puts the sea of a valley into its world. */
export function makeSea(land: Land, light: SkyLight, time: { value: number }, sky?: T.CubeTexture) {
  const sea = new Sea(land, light, time, sky)
  seas.set(land, sea)
  return sea
}
/** The sea of the valley this track lies in, once its world stands. */
export function seaOf(track: Track): Sea | undefined {
  for (const [land, sea] of seas) if (land.track === track || land.track.id === track.id) return sea
}
/** Which sea the picture about to be drawn has. Called by the stage before every picture: the second one of a frame only looks. */
export function stepSea(renderer: T.WebGLRenderer, camera: T.Camera, world: T.Object3D | undefined, seat: 0 | 1 = 0) {
  let mine: Sea | undefined
  if (world) for (const sea of seas.values()) if (sea.surface.root.parent === world) { mine = sea; break }
  if (mine && seat) mine.look(camera)
  else if (mine) mine.step(renderer, camera)
  else if (owner) { owner = undefined; aerialUniforms.aerialSea.value.w = 0 }
}
