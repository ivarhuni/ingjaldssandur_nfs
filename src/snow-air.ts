import * as T from 'three'
import { AirShells } from './air-shells'
import type { SkyLight } from './sky'

// Winter air on High: flakes of every size at every distance, the near ones out
// of focus, that wander as they fall and catch the sun as they turn. Takes the
// place of the drawn streaks (speed-streaks.ts).

const hours: Record<SkyLight, { ambient: T.Color, thin: number }> = {
  day: { ambient: new T.Color(.86, .95, 1.10), thin: .78 },
  sunset: { ambient: new T.Color(.80, .58, .60), thin: .66 },
  aurora: { ambient: new T.Color(.26, .44, .52), thin: .66 },
  rain: { ambient: new T.Color(.55, .62, .72), thin: .80 },
}

export class SnowAir {
  readonly mesh: T.Object3D
  private readonly shells: AirShells
  constructor(light: SkyLight) {
    this.shells = new AirShells('Falling snow', { fall: new T.Vector3(-2.5, -1.25, -1.05), ...hours[light], open: .55, near: '.34', flakes: true })
    this.mesh = this.shells.mesh
  }
  get drawn() { return this.mesh.visible ? 1 : 0 }
  update(cam: T.PerspectiveCamera, _level: number, dt: number, motion: boolean, _warm = false, seat: 0 | 1 = 0, _frame?: readonly number[]) {
    this.shells.move(cam, dt, motion ? 1 : .8, seat)
    this.mesh.visible = true
  }
  hide() { this.mesh.visible = false }
  reset() {
    this.shells.time.value = 0
    this.hide()
  }
}
