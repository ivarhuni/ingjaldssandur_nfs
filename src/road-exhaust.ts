import type { Material } from 'three'
import { BodyMesh, mix, type P } from './body-mesh'
import type { Car } from './types'

type Finish = Record<'chrome' | 'carbon' | 'black' | 'rubber' | 'accent' | 'glass', Material>

// Work entirely in the sprung body's existing finish batches. The outlet centres
// and lip plane also locate the boost effects and must stay fixed across trims.
export function roadExhaust(g: BodyMesh, id: Car['id'], floor: number, T: number, twin: boolean,
  { chrome, carbon, black, rubber, accent, glass }: Finish) {
  const vintage = id === 'volvo'
  const mazda = id === 'cx30' || id === 'cx3'
  const radius = twin ? .059 : .067
  const outlets: number[] = []

  for (const s of [-1, 1]) {
    // The stepped heat shield turns into the corner of the bumper. Keep the
    // older estate's folded panel squarer than the swept Mazda valance.
    const centre = twin ? .581 : .598
    const half = twin ? .154 : .105
    const lip = vintage ? .011 : mazda && !twin ? .009 : -.008
    const arch = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), vintage ? .39 : .64)
    const shield = (u: number, depth: number, scale: number): P => {
      const a = u * 2 * Math.PI
      const x = arch(Math.cos(a)), y = arch(Math.sin(a))
      // Wrap the estate's projecting lower lip or the upper lip of the
      // curved valances so the corner of the bumper cannot cut the rim.
      const turn = vintage
        ? .004 * x + Math.min(0, y) * .019
        : .029 * x - Math.max(0, y) * .015
      return [s * (centre + scale * (half * x - (mazda ? .019 : .008) * y)),
        floor + .083 + .088 * y * scale, T + depth - turn * scale]
    }
    g.grid(carbon, 16, 1, (u, v) => shield(u, mix(-.196, lip, v), mix(.75, 1, v)))
    const roll = mazda ? .008 : .004, inset = mazda ? .915 : .932
    g.grid(mazda ? chrome : rubber, 16, 1, (u, v) => shield(u, lip + v * roll, mix(1, inset, v)))
    g.grid(black, 16, 1, (u, v) => shield(u, lip + roll - v * .041, inset * (1 - v)))

    for (const x of twin ? [.508, .654] : [.598]) {
      outlets.push(s * x)
      const pipe = (u: number, z: number, r: number): P => {
        const a = Math.PI * 2 * u
        return [s * x + radius * r * Math.cos(a), floor + .083 + radius * r * Math.sin(a), T + z]
      }
      // A narrow stainless V-band and its pinch bolt sit behind the darker,
      // heat-blued jacket. The old estate and Mazda retain polished steel tips.
      const band = vintage ? .016 : .006
      g.grid(carbon, 20, 1, (u, v) => pipe(u, mix(-.091, band - .007, v), mix(.98, 1.043, v)))
      g.grid(chrome, 20, 1, (u, v) => pipe(u, band - .007 + .009 * v, 1.043 - .043 * v))
      g.box(rubber, pipe(.25 - .125 * s, band - .004, 1.04), .014, .014, .014)
      g.box(chrome, pipe(.25 - .125 * s, band + .003, 1.04), .008, .008, .005)
      g.grid(vintage || mazda ? chrome : glass, 20, 1, (u, v) => pipe(u, mix(band + .002, .026, v), 1))

      // Roll the bright edge over into a soot-darkened return. The flat Volvo
      // bumper leaves less room behind the opening than the curved valances.
      const depth = vintage ? .017 : x === .654 ? -.019 : .006
      g.grid(chrome, 20, 2, (u, v) => {
        const a = v * Math.PI
        return pipe(u, .026 + .008 * Math.sin(a), v === .5 ? .926 : mix(1, .806, v))
      })
      g.grid(black, 20, 1, (u, v) => pipe(u, mix(.026, depth, v), mix(.806, .77, v)))
      // Pair opposite arcs to close the bore without a degenerate centre fan.
      g.grid(black, 9, 1, (u, v) => pipe((v ? 19 - 9 * u : 9 * u) / 20, depth, .77))
    }

    // Swept, bevelled strakes fan out under the apron, leaving the central
    // stop panel unobstructed. The contrasting binding follows the splitter.
    const reach = vintage ? .016 : 0
    for (const x of [.143, .311]) {
      const end = x < .2 ? .054 : .094
      const profile = [[-.048, -.21], [-.044, .057], [-.022, .089], [end, .032], [.066, -.028], [.055, -.155]]
      const edge = (i: number, side: number): P => {
        const [height, z] = profile[i]
        return [s * (x + z * .29 + side * .009), floor + height, T + z - reach]
      }
      for (const wall of [-1, 1]) {
        g.quad(carbon, edge(0, wall), edge(1, wall), edge(4, wall), edge(5, wall))
        g.quad(carbon, edge(1, wall), edge(2, wall), edge(3, wall), edge(4, wall))
      }
      for (let i = 0; i < profile.length; i++) {
        const next = (i + 1) % profile.length
        g.quad(i === 1 ? accent : i === 2 ? chrome : rubber, edge(i, -1), edge(i, 1), edge(next, 1), edge(next, -1))
      }
    }
    if (vintage) continue

    // The floor turns up between the outer vanes, exposing a low, shadowed
    // channel. The blade is just below the original body-coloured binding.
    const p = (x: number, y: number, z: number): P => [s * x, floor + y, T + z]
    g.quad(black, p(0, -.036, .063), p(.336, -.036, .055), p(.31, .053, .016), p(0, .049, .023))
    g.quad(carbon, p(0, -.039, .078), p(.335, -.039, .069), p(.32, -.007, .038), p(0, -.007, .048))
    g.quad(accent, p(0, -.044, .078), p(.335, -.044, .069), p(.335, -.039, .069), p(0, -.039, .078))
    g.quad(carbon, p(0, -.044, .078), p(.335, -.044, .069), p(.32, -.044, -.043), p(0, -.044, -.043))
    g.quad(rubber, p(.16, .015, .043), p(.323, .015, .039), p(.313, .025, .025), p(.15, .025, .027))
    g.box(chrome, p(.231, .038, .028), .008, .008, .014)
  }
  return { outlets, radius }
}
