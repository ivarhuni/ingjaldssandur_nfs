import { HemisphereLight, Scene, type Object3D } from 'three'
import { activeGraphics } from '../../graphics'
import { evening } from '../../sky-mood'

/** One calm gold evening, on every quality: the sun stands still a hand above the sea. The low sun leaves half of everything in the shade. The sky gives twice its light in the evening, so that the ground and the riders stay easy to see. What it gave before comes back when they leave. */
export class EveningLight {
  private kept?: { scene: Scene, lamp?: HemisphereLight, power: number, exposure: number }
  constructor(private readonly root: Object3D) {}
  /** As soon as the root hangs in the scene. Asked again it does nothing. */
  lift() {
    if (this.kept) return
    let scene: Object3D = this.root
    while (scene.parent) scene = scene.parent
    const lamp = scene.children.find((o): o is HemisphereLight => o instanceof HemisphereLight)
    if (!lamp || !(scene instanceof Scene)) return
    evening.latest = 8
    if (activeGraphics().shader !== 'high') { this.kept = { scene, power: 0, exposure: 0 }; return }
    this.kept = { scene, lamp, power: lamp.intensity, exposure: scene.environmentIntensity }
    lamp.intensity *= 2
    scene.environmentIntensity *= 2
  }
  release() {
    if (!this.kept) return
    evening.latest = Infinity
    const { scene, lamp, power, exposure } = this.kept
    if (lamp) { lamp.intensity = power; scene.environmentIntensity = exposure }
    this.kept = undefined
  }
}
