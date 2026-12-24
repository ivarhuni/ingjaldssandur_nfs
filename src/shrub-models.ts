import { add, cross, polar, Sprig, unit, type P } from './meadow-plants'

// The bushes and small trees of the valley, modelled stem by stem and leaf by
// leaf in metres. Nothing here is taller than the wind allows: willow and
// dwarf birch keep below a man's chest, the birches by the farms are crooked
// and stand close, and a spruce is a tree somebody planted for shelter.
// Every kind has three copies: leaves near the lens, sprays of leaves further
// off, and broad dabs on the other side of a field.

export const shrubs = ['willow', 'dwarf', 'birch', 'spruce', 'wrack', 'rowan'] as const
export type Shrub = typeof shrubs[number]
export type Copy = 0 | 1 | 2

const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** A colour between two, channel by channel. */
const blend = (a: number, b: number, t: number) => [16, 8, 0].reduce((sum, s) => sum | Math.round(mix(a >> s & 255, b >> s & 255, t)) << s, 0)

/** A leaf, or a spray of them seen from afar: folded along the middle, lit as part of the crown it belongs to. */
function leaf(s: Sprig, p: P, way: P, round: P, length: number, width: number, colour: number, light: number, through = .6) {
  const d = unit(way), side = unit(cross(d, round)), n = unit(cross(side, d))
  const facing = (k: number): P => unit(add(add(round, n, .55), side, k * .45))
  const foot = s.corner(p, facing(0), colour, light * .82, through), tip = s.corner(add(add(p, d, length), n, -.10 * length), facing(0), colour, light * 1.06, through)
  const mid = add(add(p, d, length * .5), n, -.05 * width)
  const l = s.corner(add(mid, side, -width * .5), facing(-1), colour, light * .95, through), r = s.corner(add(mid, side, width * .5), facing(1), colour, light, through)
  s.face(foot, r, l)
  s.face(l, r, tip)
}

type Crown = { /** middle, and half its size */ at: P, size: P, leaves: number, length: number, width: number, top: number, low: number, pale: number, /** share of pale leaves */ silver: number, /** how far the leaves droop */ hang?: number, /** how much of it the dark inside fills */ core?: number, /** how much of the light the inside gets */ glow?: number }
/** The dark inside of a crown: a lump that closes the gaps between the leaves, so that a bush is a body and not a cloud of scraps. */
function heart(s: Sprig, at: P, size: P, colour: number, sides: number, glow = 1) {
  const slim = sides > 6 ? .86 : 1, rings = [[-.62, .60 * slim], [.10, .78 * slim], [.56 * slim, .48 * slim]] as const, turn = s.between(0, 6.28)
  const loops = rings.map(([y, r], k) => Array.from({ length: sides }, (_, i) => {
    const a = turn + (i + .5 * (k % 2)) / sides * 6.2832, q = r * s.between(.86, 1.10), out: P = [Math.cos(a) * q, y * s.between(.9, 1.1), Math.sin(a) * q]
    return s.corner([at[0] + out[0] * size[0], at[1] + out[1] * size[1], at[2] + out[2] * size[2]], unit([out[0], out[1] + .35, out[2]]), colour, glow * mix(.42, .96, (y + .62) / 1.2), .25)
  }))
  const tip = s.corner([at[0], at[1] + .78 * slim * size[1], at[2]], [0, 1, 0], colour, 1.02 * glow, .25)
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides
    for (let k = 0; k < 2; k++) {
      const [a, b, c, d] = [loops[k][i], loops[k][j], loops[k + 1][i], loops[k + 1][j]]
      s.face(a, c, b)
      s.face(b, c, d)
    }
    s.face(loops[2][i], tip, loops[2][j])
  }
}
/** A round of leaves. The outer ones catch the light, those inside stand in the shade of the rest. */
function crown(s: Sprig, { at, size, leaves, length, width, top, low, pale, silver, hang = 0, core = 1, glow = 1 }: Crown) {
  heart(s, at, core < 1 ? [size[0] * core, size[1] * core, size[2] * core] : size, blend(low, top, .55 * glow), leaves > 60 ? 7 : leaves > 15 ? 5 : 4, glow)
  for (let i = 0; i < leaves; i++) {
    const y = 1 - 1.72 * (i + .5) / leaves, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + s.between(-.3, .3), out: P = [Math.cos(a) * q, y, Math.sin(a) * q]
    const deep = i % 4 === 3 ? s.between(.45, .75) : s.between(.82, 1.08)
    const p: P = [at[0] + out[0] * size[0] * deep, at[1] + out[1] * size[1] * deep, at[2] + out[2] * size[2] * deep]
    const way = unit([out[0] + s.between(-.7, .7), out[1] * .5 + s.between(-.35, .75) - hang, out[2] + s.between(-.7, .7)])
    const height = .5 + .5 * y, light = mix(.40, 1.06, height ** .8) * mix(.55, 1, (deep - .45) / .6) * s.between(.84, 1.12)
    leaf(s, p, way, unit([out[0], out[1] + .45, out[2]]), length * s.between(.75, 1.2), width * s.between(.8, 1.15), s.random() < silver ? pale : blend(low, top, height * s.between(.7, 1)), light)
  }
}

/** A stem in two pieces, bent outward. */
function stem(s: Sprig, from: P, to: P, r: number, colour: number, bow: number) {
  const mid: P = [mix(from[0], to[0], .5 - bow), mix(from[1], to[1], .5 + .4 * bow), mix(from[2], to[2], .5 - bow)]
  s.stalk(from, mid, r, r * .72, colour)
  s.stalk(mid, to, r * .72, r * .3, colour)
}

const models: Readonly<Record<Shrub, (s: Sprig, copy: Copy) => void>> = {
  // Woolly and tea-leaved willow: a low dome, grey-green, its leaves silver below, and the first of them already gold.
  // Sheep, dogs and lenses come close to the low bushes: near by the inside is small and in the shade, and leaves hide it.
  willow(s, copy) {
    const n = [11, 5, 0][copy]
    for (let i = 0; i < n; i++) { const a = i * 2.4 + .3, r = .28 + .48 * s.random(); stem(s, polar(a, .05, -.05), polar(a, r, .86 - .42 * r * r), .014, 0x5d5242, .16) }
    const lumps = [[0, .55, 0, .52], [.42, .42, .14, .40], [-.34, .44, .32, .42], [-.18, .40, -.42, .40], [.28, .38, -.36, .36]] as const
    for (const [k, [x, y, z, r]] of lumps.entries()) crown(s, { at: [x, y, z], size: [r, r * .82, r], leaves: [250, 52, 9][copy], length: [.098, .20, .40][copy], width: [.046, .12, .27][copy], top: k % 3 === 1 ? 0xb8a24c : 0x9db07a, low: 0x3d5030, pale: k % 3 === 1 ? 0xd9bd5c : 0xcfd8bd, silver: [.30, .24, .22][copy], core: [.76, .86, 1][copy], glow: [.5, .7, 1][copy] })
  },
  // Dwarf birch: knee-high at most, round leaves in the reds and golds of September on red-brown twigs that reach past them.
  dwarf(s, copy) {
    const n = [16, 6, 0][copy]
    for (let i = 0; i < n; i++) { const a = i * 2.4, r = .52 * Math.sqrt((i + .5) / n); stem(s, polar(a, r * .5, -.03), polar(a + .2, r * 1.12, .43 - .22 * r + .07 * s.random()), .008, 0x6a4030, .1) }
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7, r = k ? .33 : 0
      crown(s, { at: polar(a, r, .20 - .03 * (k % 2)), size: [.30, .19, .30], leaves: [190, 40, 8][copy], length: [.070, .125, .27][copy], width: [.060, .10, .21][copy], top: [0xa8482a, 0x74792f, 0xb98a30, 0x93382a][k], low: [0x4a2418, 0x34401f, 0x57421c, 0x431c18][k], pale: [0xc8662c, 0xb8602a, 0xd6a03a, 0xb84a2a][k], silver: [.42, .40, .38][copy], core: [.76, .86, 1][copy], glow: [.5, .7, 1][copy] })
    }
  },
  // A mountain birch: several crooked stems from one root, all of them pushed over by the same wind.
  birch(s, copy) {
    const n = [5, 4, 3][copy]
    for (let i = 0; i < n; i++) {
      const a = i * 6.2832 / n + .4, foot = polar(a, .10, -.12), knee: P = add(polar(a, .26 + .10 * (i % 2), .62), [.12, 0, .05]), elbow: P = add(polar(a + .5, .42, 1.22 + .12 * (i % 3)), [.30, 0, .12]), top: P = add(polar(a + .2, .50, 1.86 + .16 * (i % 3)), [.58, 0, .24])
      s.stalk(foot, knee, .048, .038, 0x6f6458, 0x9d9184)
      s.stalk(knee, elbow, .038, .026, 0x9d9184, 0xb3a798)
      if (copy < 2) s.stalk(elbow, top, .026, .010, 0xa3917c, 0x7a5c48)
      if (!copy) for (let k = 0; k < 4; k++) { const from = add(knee, add(elbow, knee, -1), .3 + .2 * k), b = a + k * 1.9; s.stalk(from, add(from, polar(b, .34, .20)), .012, .005, 0x7a5c48) }
      for (const [c, size, lift] of [[elbow, .44, .16], [top, .50, .04]] as const) crown(s, { at: add(c, [.06, lift, .02]), size: [size, size * .78, size * .92], leaves: [112, 30, 9][copy], length: [.078, .20, .42][copy], width: [.062, .15, .33][copy], top: 0x86a044, low: 0x43582a, pale: 0xb0a64c, silver: .08, hang: .25, core: .72 })
    }
  },
  // A rowan in a garden: one straight stem, a round open crown, and clusters of berries that hang from every branch.
  rowan(s, copy) {
    const fork: P = [.03, 1.05, .02], n = [6, 4, 3][copy]
    s.stalk([0, -.12, 0], fork, .075, .055, 0x6d675e, 0x8a8276)
    for (let i = 0; i < n; i++) {
      const a = i * 6.2832 / n + .5, top = add(polar(a, .78 + .12 * (i % 2), 2.15 + .25 * (i % 3)), [.05, 0, .02])
      stem(s, fork, top, .042, 0x857c70, .12)
      const lumps: P[] = [top, add(fork, add(top, fork, -1), .62)]
      for (const [k, at] of lumps.entries()) {
        const r = k ? .46 : .52
        crown(s, { at, size: [r, r * .82, r], leaves: [96, 27, 8][copy], length: [.12, .23, .46][copy], width: [.046, .14, .34][copy], top: 0x7f9a46, low: 0x3b5228, pale: 0xb9953c, silver: .10, hang: .3, core: .74 })
        for (let b = 0; b < [6, 4, 2][copy]; b++) {
          const c = b * 2.4 + i, hang = add(at, polar(c, r * .86, -.12 - .12 * (b % 3)))
          for (let q = 0; q < [11, 3, 1][copy]; q++) { const o = unit([s.between(-1, 1), s.between(-.7, 1), s.between(-1, 1)]); s.scrap(add(hang, o, [.055, .05, .02][copy]), o, [.026, .062, .15][copy], q % 3 ? 0xd8351c : 0xf0562a, s.between(.85, 1.1), .25) }
        }
      }
    }
    if (copy < 2) crown(s, { at: [.03, 2.55, .02], size: [.55, .42, .55], leaves: [110, 28][copy], length: [.12, .23][copy], width: [.046, .14][copy], top: 0x8aa44c, low: 0x43582a, pale: 0xb9953c, silver: .08, hang: .3 })
  },
  // A spruce, a metre high: the shader makes it as tall as it is. Boughs in whorls, each a drooping fan.
  spruce(s, copy) {
    s.stalk([0, -.04, 0], [.02, .97, .01], .026, .004, 0x4a4036)
    const tiers = [19, 11, 6][copy], each = [9, 7, 5][copy]
    for (let t = 0; t < tiers; t++) {
      const h = (t + .3) / tiers, y = .07 + .91 * h, reach = .31 * (1 - h) ** .82 + .018
      for (let i = 0; i < each; i++) {
        const a = i / each * 6.2832 + t * 1.1 + s.between(-.2, .2), long = reach * s.between(.78, 1.14), out = polar(a, 1, -.30 - .25 * (1 - h)), from: P = [.02 * h, y, .01 * h], light = mix(.50, 1.05, h) * s.between(.85, 1.1)
        const fan = copy ? 1 : 3
        for (let k = 0; k < fan; k++) {
          const b = a + (k - (fan - 1) / 2) * .42, w = unit(polar(b, 1, -.26 - .22 * (1 - h) + .1 * (k % 2)))
          leaf(s, add(from, w, long * .06), w, unit(add(polar(b, .8, 0), [0, 1, 0], .8)), long * (k === (fan - 1) / 2 ? 1 : .84), long * (copy ? .74 : .40), blend(0x2c3f2c, 0x4f6a3c, .25 + .6 * h), light, .15)
        }
        // The young tips are lighter.
        if (!copy) leaf(s, add(from, unit(out), long * .82), unit(add(unit(out), [0, 1, 0], .35)), unit(add(polar(a, .8, 0), [0, 1, 0], .9)), long * .30, long * .17, 0x7d9450, light * 1.05, .3)
      }
    }
  },
  // Weed that the last high tide left: straps of it, still wet, over one another.
  wrack(s, copy) {
    const n = [46, 18, 8][copy], tones = [0x3a2a18, 0x4e3a1c, 0x5f5426, 0x2c2114, 0x6b4a24]
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = Math.sqrt((i + .4) / n), p: P = [Math.cos(a) * r * 1.15, .015 + .10 * (1 - r * r) * s.random(), Math.sin(a) * r * .42], b = s.between(0, 6.2832)
      leaf(s, p, unit(polar(b, 1, s.between(-.02, .16))), [s.between(-.3, .3), 1, s.between(-.3, .3)], s.between(.28, .62) * [1, 1.4, 1.9][copy], s.between(.045, .11) * [1, 1.9, 3.2][copy], tones[i % 5], s.between(.7, 1.15), .12)
    }
  },
}

/** One kind of bush, close by (0), further off (1) or far away (2), and how tall it is. */
export function shrub(kind: Shrub, copy: Copy) {
  const sprig = new Sprig(4100 + 131 * shrubs.indexOf(kind) + 7 * copy)
  models[kind](sprig, copy)
  const geometry = sprig.shape()
  geometry.computeBoundingBox()
  return { geometry, height: geometry.boundingBox!.max.y, triangles: sprig.triangles }
}
