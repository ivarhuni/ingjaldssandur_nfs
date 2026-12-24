import { Color } from 'three'

// The colours of the Icelandic flock, by the names farmers use. Each is a row for
// the shader: the coat, a second colour for belly, face or legs, a third for
// spots, and the bare skin of the nose.

export interface Coat {
  coat: number; low?: number; spot?: number; nose?: number
  /** How far the second colour goes under the belly, over the face and down the legs. */
  belly?: number; face?: number; legs?: number
  /** Share of the coat that the third colour covers. */
  spots?: number
  /** A white blaze from the brow to the nose, and white socks. */
  blaze?: boolean; socks?: boolean
}
const c = new Color()
const linear = (hex: number) => { c.setHex(hex); return [c.r, c.g, c.b] }
export function coatRow({ coat, low = coat, spot = coat, nose = 0x3a2622, belly = 0, face = 0, legs = 0, spots = -.2, blaze, socks }: Coat, round = false): number[] {
  const n = linear(nose), l = linear(low)
  // Two of the signs of the second colour say what is white on it.
  if (blaze) l[0] = -Math.max(l[0], .001)
  if (socks) l[1] = -Math.max(l[1], .001)
  if (round) n[2] = -Math.max(n[2], .001)
  return [...linear(coat), spots, ...l, belly, ...linear(spot), face, ...n, legs]
}

const cream = 0xe9e4d6
export const sheepCoats: Readonly<Record<string, Coat>> = {
  // Hvítt, with a tan face and shanks (gult) or clean.
  white: {coat: cream, low: 0xdcc3a0, face: .55, legs: .75, nose: 0xa78873},
  clean: {coat: 0xe6dfce, low: 0xe4d8c2, face: .8, legs: .8, nose: 0xb39380},
  // Svart, mórautt and grátt with its dark head and legs.
  black: {coat: 0x2f2a28, low: 0x231d1b, face: 1, legs: 1, nose: 0x171212},
  brown: {coat: 0x66513f, low: 0x3f3025, face: .9, legs: .9, nose: 0x2a1a14},
  // Blesótt and sokkótt.
  blackBlaze: {coat: 0x2f2a28, low: 0x231d1b, face: 1, legs: 1, nose: 0x8a625a, blaze: true, socks: true},
  blackSocks: {coat: 0x2c2827, low: 0x211c1a, face: 1, legs: 1, nose: 0x171212, socks: true},
  brownBlaze: {coat: 0x5d4634, low: 0x3a2a1f, face: .9, legs: .9, nose: 0x8a625a, blaze: true, socks: true},
  grey: {coat: 0x8d8a86, low: 0x2f2b2a, face: 1, legs: 1, nose: 0x1c1818},
  greyBlaze: {coat: 0x9a9793, low: 0x35302f, face: 1, legs: 1, nose: 0x8a625a, blaze: true, socks: true},
  // Golsótt: pale above and dark below. Botnótt: the other way about.
  badger: {coat: 0xe2d3b6, low: 0x2e2320, belly: 1, face: .35, legs: .95, nose: 0x231a18},
  mouflon: {coat: 0x584332, low: 0xd9c4a0, belly: 1, face: .25, legs: .35, nose: 0x2a1c16},
  darkMouflon: {coat: 0x382e2a, low: 0xcdb999, belly: 1, face: .2, legs: .3, nose: 0x1a1413},
  // Flekkótt and höttótt: patches, and a dark hood.
  pied: {coat: cream, spot: 0x2f2624, spots: .5, nose: 0x8a625a},
  piedBrown: {coat: cream, spot: 0x5c3d28, spots: .5, nose: 0x8a625a},
  hooded: {coat: 0xe8dfce, low: 0x2b2321, face: 1, legs: .25, nose: 0x231a18},
}
/** The colours of the Icelandic horse. low: mane and tail (belly) and the points (legs). spot: the blaze and socks, then the patches. */
const white = 0xe8e2d6
export const horseCoats: Readonly<Record<string, Coat>> = {
  // Rautt, plain and with a flaxen mane.
  chestnut: {coat: 0x926a4e, low: 0x7d5842, belly: 1, legs: .35, spot: white, spots: .12, nose: 0x2a1c18},
  flaxen: {coat: 0x855e47, low: 0xd8c9a8, belly: 1, legs: 0, spot: white, spots: .15, nose: 0x2a1c18},
  // Jarpt, brúnt, grátt.
  bay: {coat: 0x775642, low: 0x352b27, belly: 1, legs: 1, spot: white, spots: .0, nose: 0x1a1412},
  black: {coat: 0x4c4541, low: 0x3c3532, belly: 1, legs: 1, spot: white, spots: .12, nose: 0x141010},
  grey: {coat: 0xb4b0a9, low: 0xd6d2ca, belly: 1, legs: .0, spot: 0x6d6963, spots: .0, nose: 0x2a2626},
  // Bleikálótt with its dark points, leirljóst, móvindótt.
  dun: {coat: 0xbba07a, low: 0x3a302a, belly: 1, legs: 1, spot: white, spots: .0, nose: 0x231a17},
  palomino: {coat: 0xc3a273, low: 0xeae1cc, belly: 1, legs: .2, spot: white, spots: .16, nose: 0x3a2a24},
  silver: {coat: 0x54423a, low: 0xc4bcae, belly: 1, legs: .0, spot: white, spots: .0, nose: 0x1c1513},
  // Skjótt.
  pinto: {coat: 0x80593f, low: 0x6e4c38, belly: 1, legs: .2, spot: white, spots: .60, nose: 0x2a1c18},
}
/** A horse's eye is dark: the shader reads that from the sign of the first colour of its nose. */
export function horseRow(name: string) {
  const row = coatRow(horseCoats[name])
  row[12] = -Math.max(row[12], .001)
  return [...row, 0]
}
export interface Plumage { coat: number; low?: number; spot?: number; bill: number; tip?: number; legs: number; dark?: boolean }
/** Birds. low and spot colour the parts that art/animals/bird.py marks: cap, belly, mantle or cheek. */
export const plumage: Readonly<Record<string, Plumage>> = {
  gull: {coat: 0xf6f6f3, low: 0x24262a, spot: 0xb6bec7, bill: 0xe2b43a, tip: 0xd0562c, legs: 0xd9a79a},
  raven: {coat: 0x24262d, low: 0x24262d, spot: 0x24262d, bill: 0x1e1f24, legs: 0x1e1f24, dark: true},
}
/** Two colours of a bird travel packed in one number each; the shader squares them again. */
const packed = (hex: number) => linear(hex).reduce((n, v, i) => n + Math.round(Math.sqrt(v) * 255) * 256 ** i, 0)
export function birdRow(name: string): number[] {
  const { coat, low = coat, spot = low, bill, tip = bill, legs, dark } = plumage[name], b = linear(bill)
  if (dark) b[0] = -Math.max(b[0], .001)
  b[2] = -Math.max(b[2], .001)
  return [...linear(coat), .5, ...linear(low), 1, ...linear(spot), packed(legs), ...b, packed(tip)]
}

/** The small ones. spot: a dog's white parts. low: the pale underside. */
export const smallCoats: Readonly<Record<string, Coat>> = {
  dog: {coat: 0xb5763c, low: 0xe6d2b0, belly: 1, spot: 0xf1ece0, spots: .5, nose: 0x1a1413},
  dogBlack: {coat: 0x2d2826, low: 0xb5804c, belly: 1, spot: 0xf1ece0, spots: .5, nose: 0x141010},
  fox: {coat: 0x8f6d55, low: 0xd8c4a2, belly: 1, nose: 0x1a1413},
}
export function smallRow(name: string) {
  const row = coatRow(smallCoats[name], true)
  // Dogs and foxes have dark eyes.
  row[12] = -Math.max(row[12], .001)
  return [...row, 0]
}

// Three in four of the flock are white, as in the valley.
const drawn: readonly (readonly [string, number])[] = [['white', 34], ['clean', 24], ['black', 8], ['brown', 8], ['grey', 7], ['badger', 6], ['mouflon', 5], ['darkMouflon', 3], ['pied', 6], ['piedBrown', 4], ['hooded', 4]]
const all = drawn.reduce((n, [, w]) => n + w, 0)
export function sheepCoat(chance: number): Coat {
  let at = (chance % 1) * all
  for (const [name, w] of drawn) if ((at -= w) < 0) return sheepCoats[name]
  return sheepCoats.white
}
