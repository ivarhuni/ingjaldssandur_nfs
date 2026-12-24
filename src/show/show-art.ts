import * as T from 'three'
import { activeGraphics } from '../graphics'
import type { SceneState } from '../replay'
import { onGravel } from '../road-kind'
import { skyDirection, type SkyLight } from '../sky'
import type { Track, VehicleModel } from '../types'
import { CourseLight } from './course-light'
import { Fireworks } from './fireworks'
import { PodiumTrailer } from './podium-trailer'
import { ShowDust } from './show-dust'
import { StartLine } from './start-line'

// Everything the shows add to a valley. It is in the scene from the loading
// screen on, so nothing is compiled when the fireworks go up, and it costs no
// draw call while it sleeps.

export class ShowArt {
  readonly root = new T.Group()
  readonly course: CourseLight
  readonly dust: ShowDust
  readonly fireworks: Fireworks
  readonly podium: PodiumTrailer
  readonly start: StartLine
  private burst = 0
  /** The valley's own sky lamp. An open shell brightens it for a moment. */
  private dome?: { lamp: T.HemisphereLight, colour: T.Color, power: number }

  constructor(readonly track: Track, readonly light: SkyLight, readonly winter: boolean) {
    const high = activeGraphics().shader === 'high'
    this.course = new CourseLight(track, light)
    this.dust = new ShowDust(winter ? 0xe8eef6 : onGravel(track) ? 0xa3988a : 0x8d8c8a, high)
    this.fireworks = new Fireworks(skyDirection(track, light), light === 'day' ? .7 : light === 'aurora' ? .8 : 1)
    this.podium = new PodiumTrailer(light === 'aurora' || light === 'sunset')
    this.start = new StartLine(track, light, winter)
    this.root.name = 'Shows'
    this.root.add(this.course.root, this.dust.mesh, this.fireworks.root, this.podium.root, this.start.root)
  }

  update(dt: number, camera: T.PerspectiveCamera, race: SceneState, cars: readonly VehicleModel[], height: number, motion: boolean) {
    this.course.update(dt, camera, height)
    this.start.update(dt, race, cars, this.dust, motion)
    this.fireworks.update(dt, camera, height)
    // By day a shell opens as a flower of coloured powder. In the dark its sparks do the work and grey smoke drifts away.
    const powder = this.light === 'day' || this.light === 'rain'
    for (const { x, y, z } of this.fireworks.opened) {
      const own = this.burst++, lot = () => this.dust.lot() - .5, count = powder ? 26 : 7
      for (let i = 0; i < count; i++) {
        const a = i * 2.39996, up = 1 - 2 * (i + .5) / count, flat = Math.sqrt(1 - up * up), fast = powder ? 30 + 9 * this.dust.lot() : 0
        const p = { x: x + lot() * (powder ? 3 : 14), y: y + lot() * (powder ? 3 : 14), z: z + lot() * (powder ? 3 : 14), vx: Math.cos(a) * flat * fast + lot() * 9, vy: up * fast + lot() * 6, vz: Math.sin(a) * flat * fast + lot() * 9 }
        this.dust.puff(powder ? { ...p, size: 5.5 + 3.5 * this.dust.lot(), life: 3.6 + this.dust.lot(), cover: .62, powder: own + (i % 5 === 4 ? 1 : 0), rise: -.9 }
          : { ...p, size: 11 + 6 * this.dust.lot(), life: 4.5, cover: .13, smoke: 1, rise: -.4 })
      }
    }
    this.dust.update(dt)
    if (this.podium.root.visible) this.podium.update(dt)
    this.shine()
  }

  private shine() {
    const { glow } = this.fireworks, power = glow.r + glow.g + glow.b
    if (power < .01 && !this.dome) return
    if (!this.dome) {
      const lamp = this.root.parent?.children.find((o): o is T.HemisphereLight => o instanceof T.HemisphereLight)
      if (!lamp) return
      this.dome = { lamp, colour: lamp.color.clone(), power: lamp.intensity }
    }
    const { lamp, colour, power: usual } = this.dome, share = this.light === 'day' ? .1 : .42
    if (power < .01) {
      lamp.color.copy(colour)
      lamp.intensity = usual
      this.dome = undefined
      return
    }
    lamp.intensity = usual
    lamp.color.setRGB(colour.r + glow.r * share, colour.g + glow.g * share, colour.b + glow.b * share)
  }

  reset() {
    this.burst = 0
    this.course.reset()
    this.dust.reset()
    this.fireworks.reset()
    this.podium.reset()
    this.start.reset()
    if (this.dome) {
      this.dome.lamp.color.copy(this.dome.colour)
      this.dome.lamp.intensity = this.dome.power
      this.dome = undefined
    }
  }
}
