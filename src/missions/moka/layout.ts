// The sheep house from the inside, in metres of its own frame: x across, the windows at -x,
// the manger at +x, the yard door at +z. The house itself is the valley's (src/brekka-barn.ts).
// Whoever looks along +z has +x on the left of the picture: there Aron Máni works, and Jói Afi at -x.

export const floor = .10
export const room = { left: -4.69, right: 1.5, back: 3.3, front: 12.07 } as const
const eaves = 2.0, rise = 1.42
/** The roof boards from below. */
export const ceiling = (x: number) => eaves + rise * (1 - Math.abs(x) / 4.69)
export const doorway = { half: 1.1, high: 2.0, z: 12.25 } as const
/** The dung hatch in the gable: square, its top just under the eave. */
export const hatch = { x: -2.50, wide: 2.4, sill: .80, top: 2.06, z: 12.12 } as const
export const hatchTop = (x: number) => Math.min(hatch.top, ceiling(x) - .15)
/** Where the lorries stand: the ground under their wheels, and how they are turned in the house. Their nose is at -z of their own. */
export const bays = [{ x: -5.05, y: -2.20, z: 14.00, yaw: Math.PI / 2 }, { x: .90, y: -3.05, z: 17.85, yaw: Math.PI }] as const
/** What was dug out for them. */
export const pits = [{ x0: -10.0, x1: -.55, z0: 12.24, z1: 15.85, y: -2.20 }, { x0: -.95, x1: 2.75, z0: 13.42, z1: 23.0, y: -3.05 }] as const
/** The boards from the threshold to the edge of the red lorry. */
export const ramp = { x0: -.95, x1: 1.25, from: 12.05, to: 13.50, drop: .02 } as const
/** Where a slab lands in the blue bed, and where a wave falls into the red one. */
export const into = [{ x: -2.75, y: .72, z: 13.95 }, { x: .45, y: -.35, z: 14.55 }] as const
/** The brown floor. Ahead of split the shovels work, behind it the loaders; the corner is the last lump's. */
export const muck = { left: -4.62, right: .94, back: 5.3, split: 9.2, front: 11.98, columns: 8 } as const
/** The last lump: the middle of it, how wide it is drawn (young: while the shovels work), how high it stands at rest in its own height, and the corner of the floor that is its own. */
export const lump = { x: -3.92, z: 11.22, size: 1.60, young: 1.30, rest: 1.12, left: -3.23, from: 10.5 } as const
export const manger = { x: 1.0, back: 1.46, from: 4.2, to: 11.35, high: .40 } as const
/** Two lamps of green enamel: one over the work, one behind every lens, for the backs. */
export const lamps = [{ x: -.30, y: 2.16, z: 9.0 }, { x: -3.0, y: 2.05, z: 3.95 }] as const
export const skylight = { x: -1.51, z: 8.575, wide: 1.5, long: 1.24 } as const
export const window_ = { z: 7.45, wide: 1.72, high: .86, sill: .69 } as const
export type Side = 0 | 1

export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const mix = (a: number, b: number, u: number) => a + (b - a) * u
export const soft = (u: number) => { const v = clamp(u); return v * v * (3 - 2 * v) }
/** Where it is after so long, if it goes there with weight: fast at first, a little past, and still. */
export const settle = (t: number, hz = 2, still = .9) => t >= still ? 0 : Math.cos(2 * Math.PI * hz * t) * (1 - t / still) ** 2
/** An angle turned so that it lies next to another. */
export const beside = (a: number, to: number) => a + 2 * Math.PI * Math.round((to - a) / (2 * Math.PI))
/** Noise that is the same every time: -1 to 1, about two lumps a metre at k = 1. */
export function lumps(x: number, z: number, k = 1) {
  return (Math.sin(x * 5.1 * k + 1.3 * Math.sin(z * 3.7 * k)) + Math.sin(z * 6.3 * k + 1.7 * Math.sin(x * 4.3 * k + 1.1)) + .7 * Math.sin((x + z) * 11.7 * k + 2.1) + .5 * Math.sin((x * 1.7 - z) * 23.1 * k)) / 3.2
}
export function dice(seed: number) { let s = seed | 0; return () => ((s = Math.imul(s, 1664525) + 1013904223 | 0) >>> 0) / 4294967296 }

export type Post = readonly [x: number, z: number, yaw: number]
/** A way with soft bends through places that also say where to look. */
export class Way {
  private readonly at: number[] = []
  readonly long: number
  constructor(posts: readonly Post[]) {
    const list: number[] = this.at
    let s = 0
    for (let k = 0; k < posts.length - 1; k++) {
      const [x0, z0, a0] = posts[k], [x1, z1, a1] = posts[k + 1], chord = Math.hypot(x1 - x0, z1 - z0) * 1.05
      for (let i = k ? 1 : 0; i <= 24; i++) {
        const u = i / 24, h1 = u * u * (3 - 2 * u), h2 = u * (1 - u) ** 2 * chord, h3 = u * u * (u - 1) * chord
        const x = x0 + (x1 - x0) * h1 + Math.sin(a0) * h2 + Math.sin(a1) * h3, z = z0 + (z1 - z0) * h1 + Math.cos(a0) * h2 + Math.cos(a1) * h3
        if (list.length) s += Math.hypot(x - list[list.length - 4], z - list[list.length - 3])
        list.push(x, z, 0, s)
      }
    }
    for (let k = 0; k < list.length; k += 4) { const a = Math.max(0, k - 4), b = Math.min(list.length - 4, k + 4); list[k + 2] = beside(Math.atan2(list[b] - list[a], list[b + 1] - list[a + 1]), k ? list[k - 2] : 0) }
    this.long = s
  }
  /** x, z and the way it looks, so many metres along. */
  read(s: number, out: { x: number, z: number, yaw: number }) {
    const { at } = this
    let k = 0
    while (k < at.length - 8 && at[k + 7] < s) k += 4
    const u = clamp((s - at[k + 3]) / Math.max(1e-6, at[k + 7] - at[k + 3]))
    out.x = mix(at[k], at[k + 4], u); out.z = mix(at[k + 1], at[k + 5], u); out.yaw = mix(at[k + 2], at[k + 6], u)
    return out
  }
}
