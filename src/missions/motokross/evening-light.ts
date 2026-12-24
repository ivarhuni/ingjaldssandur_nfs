import { Color, FogExp2, HemisphereLight, Mesh, Scene, ShaderMaterial, type Object3D } from 'three'
import { activeGraphics } from '../../graphics'
import { evening } from '../../sky-mood'

/** The simple sky of Low and Medium: how much of the red it keeps, and the haze it ends in. */
const calm = .5, haze = 0xe2b089

/** One calm gold evening, on every quality: the sun stands still a hand above the sea. The low sun leaves half of everything in the shade. The sky gives twice its light in the evening, so that the ground and the riders stay easy to see. What it gave before comes back when they leave. */
export class EveningLight {
  private kept?: { scene: Scene, lamp?: HemisphereLight, power: number, exposure: number, back?: () => void }
  constructor(private readonly root: Object3D) {}
  /** As soon as the root hangs in the scene. Asked again it does nothing. */
  lift() {
    if (this.kept) return
    let scene: Object3D = this.root
    while (scene.parent) scene = scene.parent
    const lamp = scene.children.find((o): o is HemisphereLight => o instanceof HemisphereLight)
    if (!lamp || !(scene instanceof Scene)) return
    evening.latest = 8
    if (activeGraphics().shader !== 'high') { this.kept = { scene, power: 0, exposure: 0, back: soften(scene) }; return }
    this.kept = { scene, lamp, power: lamp.intensity, exposure: scene.environmentIntensity }
    lamp.intensity *= 2
    scene.environmentIntensity *= 2
  }
  release() {
    if (!this.kept) return
    evening.latest = Infinity
    const { scene, lamp, power, exposure, back } = this.kept
    if (lamp) { lamp.intensity = power; scene.environmentIntensity = exposure }
    back?.()
    this.kept = undefined
  }
}

/** Violet clouds and a red sky become gold and blue, and the haze over the far land goes along with them. */
function soften(scene: Scene) {
  const sky = scene.getObjectByName('Sunset')?.children.find((o): o is Mesh<never, ShaderMaterial> => o instanceof Mesh && o.material instanceof ShaderMaterial && 'golden' in o.material.uniforms)
  if (!sky) return
  const { golden, horizon } = sky.material.uniforms, fog = scene.fog instanceof FogExp2 ? scene.fog : undefined
  const was = { golden: golden.value as number, horizon: (horizon.value as Color).clone(), fog: fog?.color.clone() }
  golden.value = calm
  ;(horizon.value as Color).set(haze).convertLinearToSRGB()
  fog?.color.set(haze)
  return () => { golden.value = was.golden; (horizon.value as Color).copy(was.horizon); if (was.fog) fog?.color.copy(was.fog) }
}
