import * as T from 'three'
import { farmShape, hasFarmModel, type Level } from './farm-models'
import { farmSurface, farmSurfaces } from './farm-surface'
import { activeGraphics } from './graphics'
import { homeShape, homeStands } from './lit-homes'
import type { FarmKit, Frame } from './farm-kit'

// Puts the modelled buildings (src/farm-models.ts) where the old ones stood,
// each with its three copies.

const paints = new WeakMap<FarmKit, T.MeshStandardMaterial>()
/** One paint for a whole kit. */
export function kitSurface(kit: FarmKit) {
  let paint = paints.get(kit)
  if (!paint) paints.set(kit, paint = farmSurface(kit.light, kit.winter, kit.time))
  return paint
}

/** Hangs the light of the yard's lamp where the walls round it can catch it. */
export function yardLight(p: Frame, power: number) {
  const lamp = kitSurface(p.kit).userData.farm.farmLamp.value as T.Vector4
  if (!lamp.w) lamp.set(p.origin.x, p.origin.y, p.origin.z, power)
}

/** Low keeps the plain farms. */
export const farmsModelled = () => activeGraphics().model !== 'low'

const [glass, lamp] = ['glass', 'lamp'].map(name => farmSurfaces.indexOf(name))

/** Metres beyond the building's own reach where the plainer copies take over. */
const ranges = { high: [58, 210], medium: [26, 120], low: [0, 60] } as const

/** Stands a building on its frame. False when there is no model of it, and it must be built the old way. */
export function standFarm(p: Frame, id: string, name = 'Farms · ' + id) {
  if (!farmsModelled() || !hasFarmModel(id)) return false
  const paint = kitSurface(p.kit), lod = new T.LOD(), near = farmShape(id, 0)!, reach = near.boundingSphere!.radius
  const [middle, far] = ranges[activeGraphics().model]
  lod.name = name
  lod.position.copy(p.origin)
  lod.rotation.y = p.yaw
  for (const [level, from] of [[0, 0], [1, reach + middle], [2, reach + far]] as const) {
    const shape = farmShape(id, level as Level)
    if (!shape) continue
    homeShape(id, shape, glass, lamp)
    const copy = new T.Mesh(shape, paint)
    copy.name = name + (level ? ' · copy ' + level : '')
    const snow = p.kit.winter && farmShape(id, level as Level, 'snow')
    if (snow) {
      homeShape(id, snow, glass, lamp)
      const cover = new T.Mesh(snow, paint)
      cover.name = name + ' · snow'
      copy.add(cover)
    }
    lod.addLevel(copy, from, .05)
  }
  // The valley keeps its silhouette after the yard round it has gone (scenery.ts).
  lod.userData.farmstead = true
  lod.userData.model = id
  homeStands(p.kit, p.kit.valley, id, p.origin, lod)
  p.kit.add(lod)
  return true
}

/** The model of a building on the map of the farms (farm-parcels.ts). */
export function buildingModel(type: string, w: number, d: number) {
  switch (type) {
    case 'garage': case 'sheepFront': case 'sheepBack': return 'brekka-' + type
    case 'astunBarn': return 'barn-astun'
    case 'hraunBarn': return w < 10 ? 'barn-hraun-wing' : 'barn-hraun'
    case 'westBarn': return 'barn-west'
    case 'zinc': return d > w ? 'barn-zinc' : 'barn-zinc-yard'
    case 'slate': return 'shed-smoke'
    case 'oxide': return w < 6 ? 'shed-tarred' : w > 18 ? 'shed-south' : 'shed-south-low'
    default: return type
  }
}

/** A working house with its shade, and at night the light from its door lamps (x, z, width, depth, strength). */
export function standBarn(p: Frame, id: string, w: number, d: number, ...pools: (readonly [number, number, number, number, number])[]) {
  if (!standFarm(p, id)) return false
  p.kit.foot(p, id, () => {
    p.shade(w + 3, d + 3)
    for (const [x, z, wide, deep, strength] of pools) p.at(x, 0, z).pool(wide, deep, strength)
  })
  return true
}
