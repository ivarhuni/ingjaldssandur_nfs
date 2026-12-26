import * as T from 'three'
import { underLamps, type Finish } from './lamp-light'
import type { SkyLight } from './sky'

// What carries its light in its own paint, by the name of its mesh. Whatever
// Three lights needs no entry: it meets the lamps in lamp-light.ts. A new mesh
// can ask for the same with userData.lamps = {} (or a Finish).
const painted: readonly (readonly [RegExp, Finish])[] = [
  [/^(Shingle and talus|Fescue on cut banks|Farms · wires)$/, {}],
  [/^(Roadside|Wild verge ·|Ford \| shingle)/, { gain: 4.6 }],
  [/^Sæbólsvík \| (rocky margin|wrack)/, {}],
  [/(yard gravel|farm lanes|two wheel paths|distant relief)/, {}],
  [/^(Rolling hay|Loose wheels|Wrapped parcels)$/, { share: .7 }],
  [/^(Festival|Vorblóm) · .*streamers$/, { share: .5 }],
  // Signs have a little light from the sky, and all of the driver's.
  [/^(Locality •|nameplate|direction)/, { share: .22, film: 1.5 }],
  [/^banner$/, { share: .55, film: .6 }],
  [/^(Lettering|Enamel lettering)$/, { share: .42, film: .5 }],
]

// The glass in front of a burning lamp is the brightest thing on a car.
const burning: Readonly<Record<SkyLight, number>> = { day: 1, sunset: 1.5, rain: 1.7, aurora: 2.7 }

/** kept: the valley keeps the light it is painted with, as in a mission, and only answers the lamps. */
export function dressForLamps(root: T.Object3D, light: SkyLight, kept = false) {
  if (light === 'day') return
  root.traverse(node => {
    const { material, userData } = node as T.Mesh
    if (!material) return
    for (const one of [material].flat()) if (/^(Projectors|Headlights)$/.test(one.name) && one instanceof T.MeshBasicMaterial && !one.userData.burning) {
      one.userData.burning = true
      one.color.multiplyScalar(burning[light])
    }
    const finish = userData.lamps as Finish | undefined ?? painted.find(([name]) => name.test(node.name))?.[1]
    if (finish) for (const one of [material].flat()) underLamps(one, light, kept ? { ...finish, share: 1 } : finish)
  })
}
