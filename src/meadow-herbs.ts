import { plots } from './hay-plots'
import { terrainNoise } from './surface-noise'

// What grows where. Flowers never stand in an even sprinkle: buttercups gild
// the hayfields, cotton grass keeps to the bog and mayweed to the edge of the
// gravel. Lupines are a rare patch a few strides across, never a slope of them. The drifts are read off the same noise in
// two places, on the graphics card for the colour of the field and here for
// the plants near the lens, so a drift that is yellow from afar is made of
// buttercups when the car gets there.
//
// Metres are those of the whole valley (the terrain's own base), so a drift
// lies in the same place on every course that passes it.

export const species = ['none', 'buttercup', 'dandelion', 'cranesbill', 'bedstraw', 'cotton', 'meadowsweet', 'sorrel', 'clover', 'lupine', 'angelica', 'mayweed', 'thyme', 'clock', 'campion', 'crowberry'] as const
/** The number after the last species is cut hay that lies in rows (hay-rows.ts). */
export const hayKind = species.length
/** The map keeps the kind in eight bits, as a share of this. */
export const mostKinds = 31
export const kindGLSL = (of: string) => `int(${of}.r * ${mostKinds}. + .5)`
export type Species = typeof species[number]
export type Herb = Exclude<Species, 'none'>
export const herbs = species.slice(1) as readonly Herb[]

/** The colour a drift has from afar, as the display shows it in plain daylight. */
export const bloom: Readonly<Record<Species, number>> = {
  none: 0x000000, buttercup: 0xf2cc2c, dandelion: 0xffbe12, cranesbill: 0xb07fc9, bedstraw: 0xdcd44a, cotton: 0xd3d2b8, meadowsweet: 0xf1e8c6,
  sorrel: 0x80482f, clover: 0xe9c3d3, lupine: 0x6460c0, angelica: 0xd3dca6, mayweed: 0xffffff, thyme: 0xc25aa8,
  clock: 0xa4ab86, campion: 0xdf86b4, crowberry: 0x37452a,
}
/** Plants on a square metre where a species has the ground to itself. */
export const crowd: Readonly<Record<Herb, number>> = {
  buttercup: 9, dandelion: 3.4, cranesbill: 5, bedstraw: 6, cotton: 9, meadowsweet: 3, sorrel: 7, clover: 8, lupine: 3.6, angelica: .42, mayweed: 5, thyme: 5,
  clock: 5, campion: 3.2, crowberry: 4.2,
}

export type Habitat = {
  /** Metres from the outside of the gravel shoulder, 14 at most. */ road: number
  /** Metres from the bank of the river, 7 at most: the terrain keeps no more. */ river: number
  /** Metres above the sea. */ height: number
  /** 1 inside a hayfield. */ crop: number
}

const smooth = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** The first channel of the valley's noise, as a texture lookup without mipmaps gives it. */
export function drift(x: number, y: number) {
  const noise = terrainNoise()
  const u = (x - Math.floor(x)) * 256 - .5, v = (y - Math.floor(y)) * 256 - .5
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
  const read = (a: number, b: number) => noise[4 * ((a & 255) + (b & 255) * 256)]
  return ((read(i, j) * (1 - f) + read(i + 1, j) * f) * (1 - g) + (read(i, j + 1) * (1 - f) + read(i + 1, j + 1) * f) * g) / 255
}

// Kept side by side with herbGLSL below: a change in one belongs in the other.
const share = new Float32Array(species.length)
/** How much of the ground each species has, 0 to 1. The array is used again by the next call. */
export function herbsAt(x: number, z: number, { road, river, height, crop }: Habitat) {
  const u = .8 * x - .6 * z, v = .6 * x + .8 * z
  const a = drift(u / 230 + .13, v / 230 + .71), b = drift(u / 71 + .37, v / 71 + .19), c = drift(u / 17 + .61, v / 17 + .05)
  const d = drift(v / 170 + .29, u / 170 + .43), e = drift(v / 47 + .83, u / 47 + .57), f = drift(v / 11 + .11, u / 11 + .93)
  const verge = 1 - smooth(road, 3, 13), wild = 1 - crop, low = 1 - smooth(height, 84, 124)
  const bank = (1 - smooth(river, 5, 6.9)) * smooth(river, 1.4, 2.8), marsh = smooth(d + .3 * (e - .5), .60, .67) * wild * (1 - smooth(height, 44, 80)) * smooth(road, 4, 12)
  share[0] = 0
  share[9] = smooth(b + .5 * (a - .5) + .2 * (c - .5), .80, .825) * wild * low * smooth(road, .6, 2.6) * (1 - marsh)
  const free = 1 - share[9]
  share[1] = smooth(d + .3 * (b - .5) + .3 * (c - .5), .47, .73) * (.36 + .64 * crop + .25 * verge) * free * (1 - smooth(height, 120, 180))
  // Where the dandelions stood first their clocks stand now, and some drifts out on the heath are nothing else.
  const lion = .5 * smooth(e + .35 * (f - .5), .50, .68) * Math.max(verge, .55 * crop) * free, gone = smooth(c + .3 * (b - .5), .50, .60)
  share[2] = lion * (1 - gone)
  share[13] = Math.max(1.5 * lion * gone, .8 * smooth(e + .4 * (c - .5) + .2 * (a - .5), .64, .70) * wild * (1 - marsh) * free * low)
  share[3] = .6 * smooth(b + .35 * (e - .5) + .25 * (f - .5), .59, .70) * (1 - .85 * crop) * free
  share[4] = .8 * smooth(1 - a + .4 * (e - .5) + .25 * (c - .5), .56, .70) * wild * (.35 + .65 * verge) * free
  share[5] = marsh * smooth(c + .4 * (f - .5), .36, .58)
  share[6] = .85 * bank * smooth(b + .4 * (c - .5), .42, .58) * free
  share[7] = .55 * smooth(1 - d + .35 * (1 - b - .5) + .3 * (f - .5), .55, .72) * free
  share[8] = .7 * smooth(1 - e + .4 * (f - .5), .50, .66) * Math.max(.7 * crop, verge) * free
  share[10] = bank * smooth(1 - b + .3 * (f - .5), .47, .60) * free * low
  share[11] = .9 * (1 - smooth(road, 2.2, 6.5)) * smooth(1 - c + .5 * (b - .5), .46, .62)
  share[12] = .6 * (1 - smooth(road, 1.6, 4.4)) * smooth(c + .4 * (d - .5), .55, .66)
  share[14] = .8 * (1 - smooth(road, 2.4, 6)) * smooth(1 - c + .5 * (d - .5), .54, .66) * (1 - share[11])
  share[15] = .9 * smooth(1 - b + .4 * (d - .5) + .25 * (f - .5), .56, .68) * wild * (1 - verge) * (1 - marsh) * free * smooth(height, 8, 26)
  // One kind has the word in each place. The others keep to its edges.
  const top = Math.max(.02, ...share)
  for (let i = 1; i < share.length; i++) share[i] *= smooth(share[i] / top, .3, .85)
  return share
}

/** Metres from the plots' own origin to the terrain's base. */
const plotX = 676.46, plotZ = 1917.8
/** Where the plots' own origin lies, in the metres of the whole valley. */
export const fromPlots = { x: -plotX, z: -plotZ } as const
const rings = plots.map(([, , , cut, ring]) => ({ cut, ring, x0: Math.min(...ring.map(p => p[0])), x1: Math.max(...ring.map(p => p[0])), z0: Math.min(...ring.map(p => p[1])), z1: Math.max(...ring.map(p => p[1])) }))
/** How closely the hayfield at a place was cut, or 0 where there is none. */
export function mown(x: number, z: number) {
  x += plotX
  z += plotZ
  for (const { cut, ring, x0, x1, z0, z1 } of rings) {
    if (x < x0 || x > x1 || z < z0 || z > z1) continue
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[j]
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside
    }
    if (inside) return cut
  }
  return 0
}

/** herbs(): the species of one spot, how thickly it stands, and the tussocks and dead straw between. */
export const herbGLSL = (map = 'noiseMap') => /* glsl */`
  float driftAt(vec2 at) { return textureLod(${map},at,0.).r; }
  vec4 herbsOf(vec2 base, float road, float river, float height, float crop, float lot) {
    float u = .8*base.x - .6*base.y, v = .6*base.x + .8*base.y;
    float a = driftAt(vec2(u,v)/230. + vec2(.13,.71)), b = driftAt(vec2(u,v)/71. + vec2(.37,.19)), c = driftAt(vec2(u,v)/17. + vec2(.61,.05));
    float d = driftAt(vec2(v,u)/170. + vec2(.29,.43)), e = driftAt(vec2(v,u)/47. + vec2(.83,.57)), f = driftAt(vec2(v,u)/11. + vec2(.11,.93));
    float verge = 1. - smoothstep(3.,13.,road), wild = 1. - crop, low = 1. - smoothstep(84.,124.,height);
    float bank = (1. - smoothstep(5.,6.9,river)) * smoothstep(1.4,2.8,river);
    float marsh = smoothstep(.60,.67,d + .3*(e-.5)) * wild * (1. - smoothstep(44.,80.,height)) * smoothstep(4.,12.,road);
    float share[${species.length}];
    share[0] = 0.;
    share[9] = smoothstep(.80,.825,b + .5*(a-.5) + .2*(c-.5)) * wild * low * smoothstep(.6,2.6,road) * (1. - marsh);
    float free = 1. - share[9];
    share[1] = smoothstep(.47,.73,d + .3*(b-.5) + .3*(c-.5)) * (.36 + .64*crop + .25*verge) * free * (1. - smoothstep(120.,180.,height));
    float lion = .5 * smoothstep(.50,.68,e + .35*(f-.5)) * max(verge,.55*crop) * free, gone = smoothstep(.50,.60,c + .3*(b-.5));
    share[2] = lion * (1. - gone);
    share[13] = max(1.5 * lion * gone,.8 * smoothstep(.64,.70,e + .4*(c-.5) + .2*(a-.5)) * wild * (1. - marsh) * free * low);
    share[3] = .6 * smoothstep(.59,.70,b + .35*(e-.5) + .25*(f-.5)) * (1. - .85*crop) * free;
    share[4] = .8 * smoothstep(.56,.70,1. - a + .4*(e-.5) + .25*(c-.5)) * wild * (.35 + .65*verge) * free;
    share[5] = marsh * smoothstep(.36,.58,c + .4*(f-.5));
    share[6] = .85 * bank * smoothstep(.42,.58,b + .4*(c-.5)) * free;
    share[7] = .55 * smoothstep(.55,.72,1. - d + .35*(.5-b) + .3*(f-.5)) * free;
    share[8] = .7 * smoothstep(.50,.66,1. - e + .4*(f-.5)) * max(.7*crop,verge) * free;
    share[10] = bank * smoothstep(.47,.60,1. - b + .3*(f-.5)) * free * low;
    share[11] = .9 * (1. - smoothstep(2.2,6.5,road)) * smoothstep(.46,.62,1. - c + .5*(b-.5));
    share[12] = .6 * (1. - smoothstep(1.6,4.4,road)) * smoothstep(.55,.66,c + .4*(d-.5));
    share[14] = .8 * (1. - smoothstep(2.4,6.,road)) * smoothstep(.54,.66,1. - c + .5*(d-.5)) * (1. - share[11]);
    share[15] = .9 * smoothstep(.56,.68,1. - b + .4*(d-.5) + .25*(f-.5)) * wild * (1. - verge) * (1. - marsh) * free * smoothstep(8.,26.,height);
    float top = .02, all = 0., reach = 0.;
    for (int i=1;i<${species.length};i++) top = max(top,share[i]);
    for (int i=1;i<${species.length};i++) share[i] *= smoothstep(.3,.85,share[i]/top);
    for (int i=1;i<${species.length};i++) all += share[i];
    float kind = 0., at = lot * all;
    for (int i=1;i<${species.length};i++) { if (kind == 0. && at < reach + share[i]) kind = float(i); reach += share[i]; }
    // Old uncut ground freezes and thaws into tussocks, a stride apart.
    float hummock = smoothstep(.47,.58,driftAt(vec2(u,v)/131. + vec2(.77,.31)) + .3*(c-.5)) * wild * (1. - .75*verge) * (1. - smoothstep(130.,190.,height)) * (1. - .6*share[9]);
    float dry = clamp(.5 + 2.1*(1. - d - .5) + 1.3*(c-.5) - .5*crop - .6*bank - .8*share[9],0.,1.);
    return vec4(kind/${mostKinds}.,hummock,dry,min(1.,all));
  }
`
