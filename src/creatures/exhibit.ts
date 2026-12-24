import type { Stage } from '../stage'
import { birdRow, coatRow, horseRow, sheepCoats, smallCoats, smallRow } from './coats'
import { Herd, type Body } from './herd'
import { packOf, type Species } from './pack'
import { Beast, dogWay, foxWay, horseWay, Rig, sheepWay } from './rig'
import { Bird, BirdRig, wings, type Fowl } from './wing'

// Animals on show in front of the car, for pictures while they are made. No part of the game loads it.
interface Show { kind?: Species; at: [number, number]; up?: number; yaw?: number; size?: number; coat?: string; horn?: number; set?: Record<string, number>; go?: number; turn?: number }
export function exhibit(stage: Stage, land: { height(x: number, z: number): number }, list: Show[], place?: [number, number]) {
  const s = stage as unknown as { scene: import('three').Scene; vehicles: { root: import('three').Group }[]; view: import('three').PerspectiveCamera }
  const car = s.vehicles[0].root, f = { x: 0, z: 0 }
  { const e = car.matrixWorld.elements; f.x = -e[8]; f.z = -e[10] }
  if (place) { f.x = 0; f.z = 1 }
  const heading = Math.atan2(f.x, f.z), from = place ? { x: place[0], z: place[1] } : car.position
  const herds = new Map<Species, Herd<Body>>(), all: (Beast | Bird)[] = []
  for (const [i, w] of list.entries()) {
    const kind = w.kind ?? 'sheep', pack = packOf(kind)!, x = from.x + f.x * w.at[0] - f.z * w.at[1], z = from.z + f.z * w.at[0] + f.x * w.at[1], yaw = heading + (w.yaw ?? 0) * Math.PI / 180
    let herd = herds.get(kind), a: Beast | Bird
    if (kind in wings) {
      const name = w.coat ?? kind
      a = new Bird((i * .37 + .11) % 1, birdRow(name), w.size ?? 1)
      a.x = x; a.z = z; a.yaw = yaw; a.y = land.height(x, z) + (w.up ?? 0)
      if (!herd) herd = new Herd(pack, new BirdRig(pack, wings[kind as Fowl]), 32, 'exhibit ' + kind, pack.measure.tall) as unknown as Herd<Body>
    } else {
      a = new Beast(x, z, yaw, w.size ?? 1.1, (i * .37 + .11) % 1)
      a.coat = kind === 'horse' ? horseRow(w.coat ?? 'bay') : kind in smallCoats ? smallRow(w.coat ?? kind) : [...coatRow(sheepCoats[w.coat ?? 'white']), w.horn ?? 0]
      if (!herd) herd = new Herd(pack, new Rig(pack, { horse: horseWay, dog: dogWay, fox: foxWay }[kind as string] ?? sheepWay), 32, 'exhibit ' + kind, pack.measure.tall) as unknown as Herd<Body>
    }
    if (!herds.has(kind)) { herds.set(kind, herd); s.scene.add(herd.root) }
    Object.assign(a, w.set ?? {})
    herd.beasts.push(a)
    all.push(a)
  }
  const step = (dt: number, eye = s.view.position) => {
    list.forEach((w, i) => {
      const a = all[i]
      a.yaw += (w.turn ?? 0) * dt
      a.vx = Math.sin(a.yaw) * (w.go ?? 0); a.vz = Math.cos(a.yaw) * (w.go ?? 0)
      a.x += a.vx * dt; a.z += a.vz * dt
      if (a instanceof Bird) a.y = land.height(a.x, a.z) + (w.up ?? 0)
    })
    for (const herd of herds.values()) herd.update(dt, [eye], (x, z) => land.height(x, z))
  }
  step(0)
  return { step, at: (i: number) => all[i], herds }
}
