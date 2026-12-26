import { aheadSteps } from './ahead'
import * as T from 'three'
import { BodyMesh, type P } from './body-mesh'
import { dressed, moving, type Mover } from './coach-parts'
import { joinSheets, plainCopies, type Coach, type Finish, type Sheet } from './coachwork'
import { bakedLight } from './coachwork-body'
import { lacquer } from './lacquer'
import { cabGlass, grainSteps, toneColour, works } from './machine-finish'
import { bikeRadius, frontZ, rearZ } from './motorbike-wheel'
import { lens, lensUV, type roadLamps } from './road-lamps'
import type { Steps } from './steps'
import { Surroundings } from './surroundings'
import { surturWheel, type SurturWheel } from './surtur-wheel'
import type { Tune } from './types'
import { vehicleDetail } from './vehicle-detail'

// The Surtur 900 on a body from its file (art/blender/machines/surtur.py).
// Its lamps, its plate and its rider are drawn by motorbike.ts as ever.

interface Places { head: T.Vector3Tuple, pivot: T.Vector3Tuple }

/** Paint and metal of one bike, and the wheels they are on, ahead of the frame they hang in. */
export interface SurturKit { paint: T.MeshPhysicalMaterial, wheels: { front: SurturWheel, rear: SurturWheel }, mover: Mover, coach: Coach, shake: T.Vector4 }

export function* surturKit(coach: Coach, tune: Tune): Steps<SurturKit> {
  yield* aheadSteps('prints', grainSteps(), 'grain of the paint')
  yield
  const tint = new T.Color(tune.paint), accent = new T.Color(tune.accent), colour = new T.Color()
  const coat = new T.MeshPhysicalMaterial({ name: 'Bodywork', color: tune.paint, side: T.DoubleSide,
    roughness: .27, metalness: .49, clearcoat: .86, clearcoatRoughness: .17, specularIntensity: .62 })
  const paint = bakedLight(Surroundings.live ? lacquer(coat, tint) : coat), shop = works(tune.paint, tune.accent, .06)
  const tints = (sheet: Sheet) => {
    const rgb = new Float32Array(sheet.bake.length * 3)
    for (let i = 0; i < sheet.bake.length; i++) toneColour(Math.floor(sheet.uv[2 * i]), tint, accent, colour).toArray(rgb, 3 * i)
    return rgb
  }
  const mover: Mover = { coach, close: vehicleDetail(1, 1, 0) as 0 | 1, material: finish => finish === 'paint' ? paint : shop.material, tint: (finish, sheet) => finish === 'works' ? tints(sheet) : undefined }
  yield
  const front = surturWheel(true, tune, mover)
  yield
  return { paint, wheels: { front, rear: surturWheel(false, tune, mover) }, mover, coach, shake: shop.shake }
}

/** The glass and the lamps, in the openings the file leaves for them. */
export function surturFittings(g: BodyMesh, lights: ReturnType<typeof roadLamps>, lettering: T.Material, brand: (u: number, v: number) => [number, number], rally: boolean) {
  const smoke = cabGlass()
  // Under this name the rider's own view takes it away (cockpit/bike.ts).
  smoke.name = 'Privacy glass'
  smoke.color.set(0x0a1318)
  smoke.opacity = .55
  smoke.side = T.DoubleSide
  const screen = (u: number, v: number): P => { const x = 2 * u - 1; return [x * (.168 - .035 * v), .904 + v * (rally ? .316 : .25) - .092 * x * x, -.806 + .25 * v * v + .097 * x * x] }
  g.grid(smoke, 28, 12, screen)
  g.grid(lettering, 8, 6, (u, v) => { const p = screen(.74 - .48 * u, .16 + .42 * v); p[2] -= .004; return p }, brand)
  const slit = (t: number, v: number, d: number): P => [.164 * t * (1 - 2.5 * d), .816 - .006 * t * t + (.04 - .008 * t * t) * v, -.92 + .077 * t ** 4 + d]
  for (const s of [-1, 1]) {
    // Two projectors deep in the slit, and a line of light along its brow.
    g.grid(lights.headlight, 20, 2, (u, v) => slit(s * (.12 + .80 * u), -.72 + 1.02 * v, .008), (u, v) => lensUV(lens.diodes, u, v))
    g.grid(lights.headlight, 20, 1, (u, v) => slit(s * (.03 + .93 * u), .62 + .22 * v, .003))
    g.grid(lights.tail, 10, 2, (u, v) => [s * (.004 + u * .108), .943 + u * .017 + .024 * v, .934 - .05 * u * u], (u, v) => lensUV(lens.ribbon, u, v))
    g.oval(lights.amber, [s * .163, .872, .941], .034, .009, .013)
    g.oval(lights.amber, [s * .402, 1.100, -.660], .044, .005, .005)
  }
  g.box(lights.stop, [0, .925, .941], .142, .017, .010)
}

/** What the rig of motorbike.ts turns: the stem carries the wheel, the head the yokes, the arm swings about its pivot. */
export function* modelledSurtur(kit: SurturKit, tune: Tune, frame: T.Group, stem: T.Group, made: T.Group, lettering: T.Material): Steps<(dt: number, speed: number, load: number) => void> {
  const { coach, mover, paint, wheels, shake } = kit, places = coach.measure as unknown as Places
  const wing = !tune.wing ? 'bare' : tune.spoiler === 'lip' || tune.spoiler === 'gt' ? tune.spoiler : 'blade', kits = [tune.kit, wing]
  let words: T.BufferGeometry | undefined
  for (const o of [...made.children] as T.Mesh<T.BufferGeometry, T.Material>[]) if (o.material === lettering) words = o.geometry; else frame.add(o)
  for (const [finish, material] of [['paint', paint], ['works', mover.material('works')], ['decal', lettering]] as const) {
    yield
    const sheet = coach.sheet(mover.close, finish as Finish, kits), far = coach.sheet(2, finish as Finish, kits), own = finish === 'decal' ? words : undefined
    const geometry = joinSheets(own, sheet, 0)
    plainCopies.set(geometry, { far, rise: 0, shade: joinSheets(own, far, 0), tint: far && mover.tint?.(finish, far) })
    frame.add(dressed(geometry, material))
  }
  yield
  const joint = (name: string, at: T.Vector3Tuple, ...parts: string[]) => {
    const group = new T.Group()
    group.name = name
    group.position.set(...at)
    for (const part of parts) group.add(...moving(mover, part, at))
    frame.add(group)
  }
  joint('Fork head', places.head, '~head')
  joint('Swing arm', places.pivot, '~arm', '~chain')
  stem.add(...moving(mover, '~slider', [0, bikeRadius, frontZ]))
  let time = 0
  return (dt, speed, load) => {
    wheels.front.roll(speed)
    wheels.rear.roll(speed)
    // Four cylinders tremble faster and finer than a tractor's three.
    time = dt || speed ? (time + dt) % 1000 : 0
    const rough = (.35 + .65 / (1 + Math.abs(speed) * .15)) * (1 + load) * Number(time > 0)
    shake.set(.0007 * Math.sin(time * 71) * rough, .0009 * Math.sin(time * 142 + .4) * rough, .0005 * Math.sin(time * 97) * rough, 1)
  }
}

const tilt = (v: T.Vector3) => Math.atan2(v.z, v.y), across = new T.Vector3(1, 0, 0)
/** Turns fork and swing arm of a modelled bike after its frame has moved on them. A plain one has neither. */
export function surturJoints(frame: T.Object3D, stem: T.Object3D, rear: T.Object3D) {
  const head = frame.getObjectByName('Fork head'), arm = frame.getObjectByName('Swing arm')
  if (!head || !arm) return
  const at = new T.Vector3(), q = new T.Quaternion()
  const rake = tilt(at.copy(head.position).sub(new T.Vector3(0, bikeRadius, frontZ))), rest = tilt(at.set(0, bikeRadius, rearZ).sub(arm.position))
  return (turn: number) => {
    const pitch = frame.rotation.x
    // From the axle to where the frame holds the steering head now: the way the legs point.
    at.copy(head.position).applyAxisAngle(across, pitch).add(frame.position).sub(stem.position)
    const dive = tilt(at) - rake
    stem.quaternion.setFromAxisAngle(at.normalize(), turn).multiply(q.setFromAxisAngle(across, dive))
    head.quaternion.setFromAxisAngle(across, -pitch).multiply(stem.quaternion)
    at.copy(rear.position).sub(frame.position).applyAxisAngle(across, -pitch).sub(arm.position)
    arm.rotation.x = tilt(at) - rest
  }
}
