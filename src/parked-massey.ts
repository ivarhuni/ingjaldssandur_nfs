import * as T from 'three'
import { cars, makeTune } from './cars'
import { coachOf, joinSheets, type Finish } from './coachwork'
import { farmWheel } from './farm-wheel'
import { cabGlass, enamel, works } from './machine-finish'
import { lettering } from './tractor'
import { makeWheel } from './wheel'

// The family's Massey standing still, in the barn or in a yard: her body and
// her tyres, one draw for each finish and no engine.

const loose = ['~controls', '~fan', '~flap', '~axle', '~knuckle', '~link', '~hub', '~butterfly']
const axles = [{ front: true, r: .52, w: .33, x: .84, z: -1.43 }, { front: false, r: .92, w: .55, x: .99, z: 1.18 }]

/** A geometry of its own over the same corners, so that whoever hides it here hides it only here. */
function view(g: T.BufferGeometry) {
  const own = new T.BufferGeometry().setIndex(g.index)
  for (const [name, a] of Object.entries(g.attributes)) own.setAttribute(name, a)
  return own
}

/**
 * Nose towards -z, as she drives. near is for one that stands beside the car in the garage, the other copy for a yard one
 * drives past. lift is how far the ground under a wheel lies off her own plane. Nothing without her file.
 */
export function parkedMassey(near: boolean, lift: (x: number, z: number) => number = () => 0): T.Group | undefined {
  const coach = coachOf('massey'), car = cars.find(c => c.id === 'massey')
  if (!coach || !car || !coachOf('farm')) return
  const root = new T.Group(), tune = makeTune(car), kits = ['street', 'glazed', ...loose]
  root.name = 'Parked Massey'
  const red = enamel('Coach enamel', car.paint, 1), lamp = (color: number) => new T.MeshStandardMaterial({ name: 'Lamp glass', color, roughness: .18 })
  const set: [string, T.Material][] = [['enamel', red], ['guard', red], ['works', works(car.paint, tune.accent, 1).material], ['light', lamp(0xcfd3cc)], ['tail', lamp(0x5d0c0f)], ['amber', lamp(0xa85a10)]]
  if (near) set.push(['decal', lettering(car)], ['glass', cabGlass()])
  for (const [finish, material] of set) {
    const sheet = coach.sheet(near ? 1 : 2, finish as Finish, kits)
    if (!sheet) continue
    const mesh = new T.Mesh(joinSheets(undefined, sheet, 0), material)
    mesh.name = material.name
    root.add(mesh)
  }
  for (const side of [-1, 1] as const) for (const { front, r, w, x, z } of axles) {
    const wheel = makeWheel(r, w, tune.accent, side, true, undefined, car.id, tune), hub = new T.Group()
    hub.position.set(side * x, r + lift(side * x, z), z)
    if (near) farmWheel(wheel, side, front, car.id, tune, car.paint)?.(0, 0)
    hub.add(wheel)
    root.add(hub)
  }
  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    o.geometry = view(o.geometry as T.BufferGeometry)
    // Her shadow is a soft patch on the ground.
    o.castShadow = false
  })
  return root
}
