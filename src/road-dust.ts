import * as T from 'three'
import { activeGraphics } from './graphics'
import { soilWheel } from './forged-wheel'
import { edgeDrops, trailingEdge } from './edge-drops'
import { dirtOf, roofSnow, type Dirt } from './grime-log'
import { grimeUniforms, layDirt, type GrimeKind } from './grime'
import { rainRun } from './car-rain'
import { glowsWith } from './hot-paint'
import { rearFan } from './rear-wiper'
import { makeMarks, marksAt, type Scar } from './scars'
import type { SkyLight } from './sky'
import { applyTreadDust } from './tread-dust'
import type { Racer, Track, VehicleModel } from './types'

/** How each finish of a vehicle takes the dirt. The driver, glows and flames stay out of it. */
const kinds: Readonly<Record<string, GrimeKind>> = Object.fromEntries([
  ...['Bodywork', 'Lower trim', 'Clear-coated carbon', 'Coach enamel', 'Recesses', 'Polished alloy', 'Underbody', 'Accent',
    'Limestone hardtop', 'Cast iron', 'Graphite', 'Polished steel', 'Pinstripes', 'Ivory', 'Alloy casing', 'Brushed titanium', 'Anodised forks',
    'Rear wiper', 'Porcelain', 'Lamp enamel'].map(name => [name, 'panel'] as const),
  ...['Red lens', 'Amber lens', 'Lamp cover', 'Lamp glass'].map(name => [name, 'lens'] as const),
  ['Motorsport wrap', 'wrap'], ['Rolled guards', 'guard'], ['Privacy glass', 'glass'], ['Polarized glass', 'glass'], ['Cab glass', 'glass'],
  ...['Running lamps', 'Stop lamps', 'Turn signals', 'Projectors', 'Headlights', 'Markers', 'Brake lights'].map(name => [name, 'lamp'] as const),
  ['Lettering', 'print'], ['Enamel lettering', 'print'], ['Distant bodywork', 'far'],
])

const fills: Readonly<Record<SkyLight, T.ColorRepresentation>> = { day: 0xf2efe8, sunset: 0xb98a78, aurora: 0x2b3440, rain: 0x8b949c }

export class RoadDust {
  /** Metres of road as a film, for the tyres (src/tread-dust.ts), and earth of the verge on either side. */
  readonly film = new T.Uniform(0)
  readonly verge = new T.Vector2()
  readonly load: T.Vector4
  readonly air: T.Vector4
  private readonly run: T.Vector2
  private readonly loose?: ReturnType<typeof edgeDrops>
  private readonly marks = makeMarks()
  private readonly dirt: Dirt = { dust: 0, left: 0, right: 0, tail: 0 }

  constructor(car: VehicleModel, private readonly track: Track, wet: boolean, snow: boolean, light: SkyLight, { boot, own }: Fit) {
    const { front, rear, radius } = car.axles, high = activeGraphics().shader === 'high'
    const inverse = new T.Matrix4(), box = new T.Box3(), piece = new T.Box3()
    car.root.updateMatrixWorld(true)
    inverse.copy(car.root.matrixWorld).invert()
    const top: { geometry: T.BufferGeometry, frame: T.Matrix4 }[] = []
    const found = new Map<T.Material, { kind: GrimeKind, frame: T.Matrix4, size: number }>()
    car.root.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      const material = node.material as T.Material, kind = kinds[material.name]
      if (!kind || !(material instanceof T.MeshStandardMaterial || material instanceof T.MeshBasicMaterial)) return
      const frame = new T.Matrix4().multiplyMatrices(inverse, node.matrixWorld), { geometry } = node, size = geometry.attributes.position.count
      if (kind !== 'far' && material.name !== 'Rear wiper') {
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        box.union(piece.copy(geometry.boundingBox!).applyMatrix4(frame))
        top.push({ geometry, frame })
      }
      // One finish can hang on the frame and on the fork of the motorbike. The larger piece decides.
      if ((found.get(material)?.size ?? 0) < size) found.set(material, { kind, frame, size })
    })
    const uniforms = grimeUniforms({ axles: new T.Vector4(front, rear, radius, car.lamps.halfWidth), body: new T.Vector4(box.min.z, box.max.z, box.max.y, 0),
      touch: boot ? new T.Vector4(boot[0] + .17, boot[1] + .165, boot[2], 1) : new T.Vector4() },
      // The eye adapts to the dark, and pale dust would stand out of the night as if it shone.
      new T.Color().setRGB(...(snow ? [.62, .66, .70] : wet ? [.150, .118, .088] : [.47, .40, .30]) as [number, number, number]).multiplyScalar(light === 'aurora' ? .55 : 1),
      new T.Color().setRGB(...(snow ? [.70, .77, .84] : wet ? [.052, .036, .022] : [.070, .056, .043]) as [number, number, number]), new T.Color(fills[light]), this.marks)
    glowsWith(car.root, uniforms.grimeHot)
    this.load = uniforms.grimeLoad.value
    this.air = uniforms.grimeAir.value
    this.run = rainRun(car.root).value
    this.air.x = Number(wet)
    this.air.y = Number(snow)
    const pane = [...found.keys()].find(material => rearFan(material)), fan = pane && rearFan(pane)
    for (const [material, { kind, frame }] of found) layDirt(material, uniforms, kind, frame, high && kind !== 'far', material === pane || kind === 'far' ? fan : undefined)
    // Uniforms only: the metal of a wheel has always known how to be dirty.
    const wheels = { load: this.load, air: this.air, tone: uniforms.grimeTone.value as T.Color, earth: uniforms.grimeEarth.value as T.Color }
    car.root.traverse(node => { if (node instanceof T.Mesh) soilWheel(node.material as T.Material, wheels) })
    const edge = own && high && (wet || snow) ? trailingEdge(top, car.lamps.halfWidth * .72, box.max.y) : undefined
    if (edge) car.root.add((this.loose = edgeDrops(edge, snow, new T.Color(fills[light]).multiplyScalar(snow ? 1 : 1.5))).mesh)
    applyTreadDust(car.root, this.film, wet, snow, track.openSides && high ? this.verge : undefined)
  }

  /** Lays on what this racer has driven through. Seat 0 is the player this view belongs to. */
  follow(racer: Pick<Racer, 'distance'> & { speed?: number, scars?: readonly Scar[] }, seat = 0, time = 0) {
    // The water runs on through the countdown.
    this.run.set(time, racer.distance)
    const { left, right, tail, dust: film } = dirtOf(this.track, racer, seat, this.dirt)
    const { blasts, glow, wash } = marksAt(racer.scars, racer.distance, this.marks), dust = film * (1 - .7 * wash)
    this.air.w = Number(blasts[0].w > 0 || glow.z > 0 || glow.w > 0)
    this.film.value = dust
    this.verge.set(left, right)
    this.load.set(dust, left, right, tail)
    this.air.z = this.air.y && roofSnow(racer.distance, seat)
    if (!this.loose) return
    const { mesh, run } = this.loose, left_ = this.air.y ? 4 * this.air.z * (1 - this.air.z) : 1
    run.set(time, racer.speed ?? 0, left_)
    mesh.visible = left_ > .01 && run.y > 3
  }
}

export interface Fit { /** The middle of the rear plate. */ boot?: readonly number[], /** Somebody on this machine drives it. */ own?: boolean }
/** Dirt for a car that is about to race. Dry snow catches on the sills with the grit. */
export function fitRoadDust(car: VehicleModel, track: Track, wet: boolean, winter: boolean, light: SkyLight, fit: Fit = {}) {
  return new RoadDust(car, track, wet, winter && !wet && activeGraphics().particles === 'high', light, fit)
}
