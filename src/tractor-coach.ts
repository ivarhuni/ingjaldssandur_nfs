import { aheadSteps } from './ahead'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { dressed, moving, type Mover } from './coach-parts'
import { joinSheets, plainCopies, type Coach, type Finish, type Sheet } from './coachwork'
import { cabGlass, enamel, grainSteps, toneColour, tones, works, type Tone } from './machine-finish'
import { Soot, stackBreath, type Outlet } from './stack-breath'
import type { Steps } from './steps'
import { tractorCabStyle } from './parts'
import { vehicleDetail } from './vehicle-detail'
import type { Car, Tune } from './types'

// A tractor on a body from its file (art/blender/machines). What the old
// build still adds, a wing or the driver's belt, joins it in the same draws.

/** The materials the old build paints with, and what they are on a modelled one. */
export interface Paints { paint: T.Material, accent: T.Material, chrome: T.Material, steel: T.Material, black: T.Material, cream: T.Material
  tail: T.Material, light: T.Material, amber: T.Material, text: T.Material, guard: T.Texture | null }

interface Places { fan?: T.Vector3Tuple, flap?: T.Vector3Tuple, pin?: T.Vector3Tuple, link?: T.Vector3Tuple, butterfly?: T.Vector3Tuple, brake?: T.Vector3Tuple
  /** Upright stacks of either side, and single pipes of the right one. */
  stacks?: T.Vector3Tuple[], jets?: T.Vector3Tuple[] }

/** How many years on the farm show in the paint. */
const ages: Record<string, number> = { massey: 1, 'massey-rally': .62, 'massey-rod': .16, 'massey-super': .30, 'massey-max': .10 }

/** The mudguards share one printed sheet: the left one on its left half, seen from behind. */
function printed(sheet: Sheet | undefined) {
  if (sheet) for (let i = 0; i < sheet.bake.length; i++) if (sheet.position[3 * i] < 0 && sheet.uv[2 * i] > .5) sheet.uv[2 * i] = 1 - sheet.uv[2 * i]
  return sheet
}

/** What the body does not carry: the wheels stand on the road, and the front axle with them. */
export interface Chassis { root: T.Group, front: readonly { pivot: T.Object3D, side: number }[], radius: number }

export interface ModelledTractor {
  /** The second blade of the Redline, for whoever moves it when she brakes. */
  brake?: T.Group
  /** Turns and shakes what moves. Time stands still at 0. */
  move(dt: number, speed: number, lock: number, boost: boolean, idle: number): void
  rest(): void
}

export function* modelledTractor(body: T.Group, made: T.Group, coach: Coach, car: Car, tune: Tune, paints: Paints, chassis: Chassis): Steps<ModelledTractor> {
  const close = vehicleDetail(1, 1, 0) as 0 | 1, age = ages[car.id] ?? .5
  const wing = !tune.wing ? 'bare' : tune.spoiler === 'lip' || tune.spoiler === 'gt' ? tune.spoiler : 'blade'
  const kits = [tune.kit, wing, tractorCabStyle(car, tune.cab) === 'glazed' ? 'glazed' : 'open']
  yield* aheadSteps('prints', grainSteps(), 'grain of the paint')
  const red = enamel('Coach enamel', car.paint, age), shop = works(car.paint, tune.accent, age)
  const guard = enamel('Rolled guards', paints.guard ? 0xffffff : car.paint, age, paints.guard)
  const glass = new T.MeshStandardMaterial({ name: 'Lamp glass', color: 0xf2f7fa, roughness: .05, metalness: 0, transparent: true, opacity: .16, depthWrite: false })
  glass.userData.castShadow = false
  const tone = new Map<T.Material, Tone>([[paints.accent, 'accent'], [paints.chrome, 'chrome'], [paints.steel, 'iron'], [paints.black, 'black'], [paints.cream, 'cream']])
  const tinted: T.BufferGeometry[] = [], own = new Map<T.Material, T.BufferGeometry>()
  for (const o of [...made.children]) {
    const mesh = o as T.Mesh<T.BufferGeometry, T.Material>, name = tone.get(mesh.material), g = mesh.geometry
    if (name || mesh.material === paints.paint) {
      // Handmade parts are neither worn nor oily, and stand in the open.
      g.deleteAttribute('color')
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, name ? tones.indexOf(name) + .08 : .04, 0)
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
      if (name) tinted.push(g)
      else own.set(red, g)
    } else {
      if (![paints.tail, paints.light, paints.amber, paints.text].includes(mesh.material)) { body.add(mesh); continue }
      own.set(mesh.material, g)
    }
  }
  if (tinted.length) own.set(shop.material, mergeGeometries(tinted))
  yield
  const accent = new T.Color(tune.accent), paint = new T.Color(car.paint), colour = new T.Color()
  const tints = (sheet: Sheet | undefined) => {
    if (!sheet) return
    const rgb = new Float32Array(sheet.bake.length * 3)
    for (let i = 0; i < sheet.bake.length; i++) toneColour(Math.floor(sheet.uv[2 * i]), paint, accent, colour).toArray(rgb, 3 * i)
    return rgb
  }
  const set: [string, T.Material][] = [['enamel', red], ['guard', guard], ['works', shop.material], ['decal', paints.text], ['light', paints.light],
    ['tail', paints.tail], ['amber', paints.amber], ['lens', glass], ['glass', cabGlass()]]
  for (const [finish, material] of set) {
    yield
    const sheet = coach.sheet(close, finish as Finish, kits), far = coach.sheet(2, finish as Finish, kits), added = own.get(material)
    if (finish === 'guard') { printed(sheet); printed(far) }
    if (!sheet && !added) continue
    const geometry = joinSheets(added, sheet, 0)
    plainCopies.set(geometry, { far, rise: 0, shade: joinSheets(added, far, 0), tint: finish === 'works' ? tints(far) : undefined })
    body.add(dressed(geometry, material))
  }

  // What moves on its own, each about its own axis.
  yield
  const places = coach.measure as unknown as Places, front: { turn: T.Group, side: number }[] = [], links: { turn: T.Group, side: number, from: T.Vector3, to: T.Vector3 }[] = []
  const finishes = new Map(set), mover: Mover = { coach, close, material: finish => finishes.get(finish) ?? shop.material, tint: (finish, sheet) => finish === 'works' ? tints(sheet) : undefined }
  /** side 1 or -1 takes one half of parts that were made once and mirrored. Nothing by that name, no group. */
  const pivot = (name: string, parent: T.Object3D, at: T.Vector3Tuple, kit: string, from: T.Vector3Tuple, side = 0) => {
    const parts = moving(mover, kit, from, side)
    if (!parts.length) return
    const turn = new T.Group()
    turn.name = name
    turn.position.set(...at)
    turn.add(...parts)
    parent.add(turn)
    return turn
  }
  pivot('Seat controls', body, [0, 0, 0], '~controls', [0, 0, 0])
  const fan = places.fan && pivot('Fan', body, places.fan, '~fan', places.fan), flap = places.flap && pivot('Rain flap', body, places.flap, '~flap', [0, 0, 0])
  const throttle = places.butterfly && pivot('Butterflies', body, places.butterfly, '~butterfly', [0, 0, 0])
  const brake = places.brake && pivot('Redline air brake', body, places.brake, wing + '~brake', [0, 0, 0])
  yield
  // The front axle rocks about its middle with the two wheels, not with the body on its springs.
  const pin = places.pin ?? [.612, chassis.radius, -1.43]
  const axle = pivot('Front axle', chassis.root, [0, pin[1], pin[2]], '~axle', [0, pin[1], pin[2]])!
  for (const { pivot: hub, side } of chassis.front) {
    const at: T.Vector3Tuple = [side * pin[0], pin[1], pin[2]]
    front.push({ side, turn: pivot('King pin', axle, [at[0], 0, 0], '~knuckle', at, side)! })
    pivot('Front mudguard', hub, [0, 0, 0], '~hub', hub.position.toArray(), side)
    if (!places.link) continue
    // From the drop arm on the body to the arm that turns the wheel.
    const from = new T.Vector3(side * places.link[0], places.link[1], places.link[2]), to = new T.Vector3(at[0], .815 - .52 + pin[1], pin[2] + .175)
    links.push({ side, from, to: to.clone().sub(from).normalize(), turn: pivot('Drag link', chassis.root, from.toArray(), '~link', from.toArray(), side)! })
  }
  const [l, r] = [-1, 1].map(s => chassis.front.find(f => f.side === s)?.pivot.position)
  const a = new T.Vector3(), b = new T.Vector3()
  const stand = (lock: number) => {
    if (!l || !r) return
    axle.position.y = (l.y + r.y) / 2
    axle.rotation.z = Math.atan2(r.y - l.y, r.x - l.x)
    for (const { turn } of front) turn.rotation.y = lock
    for (const { turn, side, from, to } of links) {
      // Both ends move: one with the springs, one with the wheel.
      a.copy(from).applyEuler(body.rotation).add(body.position)
      const c = Math.cos(lock), s = Math.sin(lock)
      b.set(side * pin[0] + .175 * s, .295 + axle.position.y + side * pin[0] * Math.sin(axle.rotation.z), pin[2] + .175 * c)
      turn.position.copy(a)
      turn.quaternion.setFromUnitVectors(to, b.sub(a).normalize())
    }
  }
  const upright = (places.stacks ?? []).map((at): Outlet => ({ at, way: [0, 1, 0], radius: .05 }))
  const single = (places.jets ?? []).flatMap(([x, y, z]) => [1, -1].map((s): Outlet => ({ at: [s * x, y, z], radius: y > 1 ? .05 : .07, way: y > 1 ? [.04 * s, .96, .27] : [.47 * s, 0, .88] })))
  const breathe = stackBreath(body, [...upright, ...single]), soot = new Soot()

  let time = 0, lift = 0, fire = 0, open = 0
  const pose = (lock: number, shake: number, load: number) => {
    const beat = Math.sin(time * 39), knock = Math.sin(time * 78 + .6)
    shop.shake.set((.0030 * beat + .0016 * knock) * shake, .0011 * knock * shake, .0009 * Math.sin(time * 117) * shake, 1)
    // The lid taps with every third beat, and stands up when she pulls.
    if (flap) flap.rotation.x = Math.min(1.35, lift + shake * (1 - load) * .16 * Math.max(0, Math.sin(time * 39)) + load * .06 * Math.sin(time * 61))
    if (throttle) throttle.rotation.x = -.12 - 1.35 * open
    stand(lock)
  }
  return {
    brake,
    move(dt, speed, lock, boost, idle) {
      time = (time + dt * (1 + idle * .5)) % 1000
      const pull = Math.max(boost ? 1 : 0, idle, .25 + .45 * Math.min(1, Math.abs(speed) / 30))
      lift += (1.15 * pull * (Math.abs(speed) > .5 || idle > 0 || boost ? 1 : 0) - lift) * -Math.expm1(-dt * 7)
      open += (Math.max(boost ? 1 : 0, idle, Math.min(.8, Math.abs(speed) / 60)) - open) * -Math.expm1(-dt * 16)
      fire += ((boost ? 1 : 0) - fire) * -Math.expm1(-dt * (boost ? 18 : 9))
      if (fan) fan.rotation.z = (fan.rotation.z - dt * (17 + 26 * pull)) % (2 * Math.PI)
      breathe(dt, speed, soot.update(dt, speed, boost, idle), fire)
      pose(lock, .35 + .65 / (1 + Math.abs(speed) * .12), Math.min(1, lift))
    },
    rest() {
      time = lift = fire = open = 0
      soot.reset()
      breathe(0, 0, 0, 0)
      if (fan) fan.rotation.z = 0
      pose(0, 0, 0)
    },
  }
}
