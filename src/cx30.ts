import type { Material } from 'three'
import { mix, type BodyMesh, type P } from './body-mesh'
import { hood, flank, patches } from './cx30-mesh'

type Fascia = (e: number, x: number, t: number) => P
type Finishes = Record<'paint' | 'carbon' | 'black' | 'chrome', Material>

// The same height field drives the wrap, cut lines, handles and trim. Stay
// exactly on the original seams where the bonnet and flanks meet the fascia.
const end = 2.2025
function displacement({ cols, rows, delta }: typeof hood, u: number, v: number) {
  if (u < 0 || u >= 1 || v <= 0 || v >= 1) return 0
  const x = u * cols, y = v * rows
  const col = Math.floor(x), row = Math.floor(y)
  const i = row * (cols + 1) + col, j = i + cols + 1
  return .0001 * mix(mix(delta[i], delta[i + 1], x - col),
    mix(delta[j], delta[j + 1], x - col), y - row)
}

export const cx30Hood = (x: number, z: number) => displacement(hood, Math.abs(x), (z + end) / (end - .965))
export const cx30Shoulder = (z: number, t: number) => displacement(flank, .5 + z / (2 * end), t)

// Baked geometry joins the existing finish batches. Apply the current kit's
// sill and belt stations to these normalized heights once at construction.
export function fitCX30(g: BodyMesh, finishes: Finishes, face: Fascia) {
  for (const { end, finish, cols, rows, xyz } of patches) {
    const floor = face(end, 0, 0)[1], top = face(end, 0, 1)[1]
    for (const s of [-1, 1]) {
      g.grid(finishes[finish], cols, rows, (u, v) => {
        const i = 3 * (Math.round(u * cols) + (cols + 1) * Math.round(v * rows))
        return [s * xyz[i] * .0001, mix(floor, top, xyz[i + 1] * .0001), xyz[i + 2] * .0001]
      })
    }
  }
}
