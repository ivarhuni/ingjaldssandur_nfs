import { Beast } from './creatures/rig'
import { coatRow, sheepCoats, type Coat } from './creatures/coats'
import { nodes, type Grid } from './wool-shear'

// How a ewe sits to be shorn: upright on her rump with her back to afi's knees and
// her legs folded, one flank to the lens. She looks calmly ahead of her.

/** Which way her head end of the body faces when the flank is towards the lens, and what afi's hand turns her by in a stroke. */
export const facing = [-82 * Math.PI / 180, 98 * Math.PI / 180] as const
const upright = -Math.PI / 2
/** Metres she is lifted by so that her rump is on the floor. */
const lifted = .02

/** The brown one is moorit: warm and light enough to be seen under a roof. */
const coats: Readonly<Record<'white' | 'brown', Coat>> = { white: sheepCoats.white, brown: { coat: 0x86674a, low: 0x5c432f, face: .8, legs: .85, nose: 0x3a261c } }

export function sitting(x: number, z: number, side: 0 | 1, coat: 'white' | 'brown' = 'white') {
  const b = new Beast(x, z, facing[side], 1, coat === 'white' ? .21 : .63)
  b.coat = [...coatRow(coats[coat]), 0]
  sit(b, 1)
  b.graze = b.neckDown = .62
  return b
}
/** 1 sits, 0 stands on her four legs. */
export function sit(b: Beast, k: number) {
  const s = k * k * (3 - 2 * k)
  b.spin = upright * s; b.tuck = Math.min(1, s * 1.6); b.air = lifted * s + .10 * Math.sin(Math.PI * s) * s
}

/** Puts a flank of the skin where her bones have it. table: three rows of a matrix for each bone, from `at`. */
export function carry(grid: Grid, side: 0 | 1, table: ArrayLike<number>, at: number, into: Float32Array) {
  const { at: rest, joint, weight } = grid, from = 3 * nodes * side
  for (let i = 0; i < nodes; i++) {
    const o = from + 3 * i, x = rest[o], y = rest[o + 1], z = rest[o + 2]
    let a = 0, b = 0, c = 0
    for (let k = 0; k < 3; k++) {
      const w = weight[o + k]
      if (!w) continue
      const m = at + 12 * joint[o + k]
      a += w * (table[m] * x + table[m + 1] * y + table[m + 2] * z + table[m + 3])
      b += w * (table[m + 4] * x + table[m + 5] * y + table[m + 6] * z + table[m + 7])
      c += w * (table[m + 8] * x + table[m + 9] * y + table[m + 10] * z + table[m + 11])
    }
    into[3 * i] = a; into[3 * i + 1] = b; into[3 * i + 2] = c
  }
}
