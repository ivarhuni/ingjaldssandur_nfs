// Ten surfaces as plain numbers. src/ground-worklet.js plays them; it may not
// import, so this table travels to it as processorOptions. Levels are dBFS inside
// the kernel at 30 m/s with an even load, before the race bus and the faders.

export const surfaceNames = ['asphalt', 'gravel', 'wet-gravel', 'grass', 'sand', 'packed-snow', 'snow', 'ice', 'ford', 'deck'] as const
export type GroundSurface = typeof surfaceNames[number]
export const surfaceIndex = Object.fromEntries(surfaceNames.map((name, i) => [name, i])) as Record<GroundSurface, number>

// sparse: grainy noise instead of smooth noise. low: everything under hz, not a band.
export interface NoiseBand { hz: number; q: number; db: number; sparse?: 1; low?: 1 }
export interface GrainSpec {
  kind?: 'chip' | 'bubble'
  per: number                  // hits a metre for one side of the car
  cap: number                  // hits a second at most
  lo: number; hi: number       // Hz, or the radius in metres for a bubble
  ms: readonly [number, number] // ring time, long for low pitches and short for high
  db: number
  arch?: number                // the share that flies up into the wheel arch
  slip?: number                // more hits for every m/s of slip
  until?: number               // m/s above which it is gone
}
export interface SurfaceSpec {
  id: GroundSurface
  slope: number                // dB for ten times the speed
  rough: number                // how unevenly it rolls
  dark?: number                // Hz above which nothing gets out
  roll: readonly NoiseBand[]
  grains?: readonly GrainSpec[]
  slide?: {bands: readonly NoiseBand[]; full: number; shake: number; depth: number; surge?: number}
  spray?: NoiseBand            // only in rain
  tread?: {pitch: number; db: number}
  planks?: {pitch: number; db: number}
  squeal?: {db: number}
  sing?: {db: number}
}
export interface GroundSpec {
  surfaces: readonly SurfaceSpec[]
  wind: {body: NoiseBand; edge: NoiseBand; helmet: NoiseBand; open: number}
  scrape: readonly {id: string; hz: readonly (readonly [hz: number, width: number, gain: number])[]; db: number; grind: number; hop: number}[]
  open?: boolean
  seed?: number
}

const surfaces: Record<GroundSurface, Omit<SurfaceSpec, 'id'>> = {
  // Smooth, with its broad peak at 1 kHz and the tread blocks singing under it.
  asphalt: {slope: 22, rough: .25,
    roll: [{hz: 1000, q: .8, db: -21}, {hz: 260, q: .7, db: -24}, {hz: 95, q: .9, db: -18}],
    tread: {pitch: .029, db: -44}, spray: {hz: 3800, q: .45, db: -22, sparse: 1}, squeal: {db: -11}},
  // Road 624: a rumble, a roar and the stones.
  gravel: {slope: 17, rough: .55,
    roll: [{hz: 140, q: .8, db: -11}, {hz: 560, q: .75, db: -17}, {hz: 2300, q: .6, db: -27, sparse: 1}],
    grains: [{per: 6, cap: 240, lo: 1800, hi: 5200, ms: [3, 9], db: -21, arch: .03, slip: 1 / 3}],
    slide: {full: 4, shake: 9, depth: .5,
      bands: [{hz: 330, q: .7, db: -9}, {hz: 950, q: .8, db: -12, sparse: 1}, {hz: 110, q: .9, db: -10}]}},
  'wet-gravel': {slope: 17, rough: .5, dark: 5200,
    roll: [{hz: 130, q: .8, db: -10}, {hz: 480, q: .75, db: -15}, {hz: 1500, q: .6, db: -26}],
    grains: [{per: 3, cap: 120, lo: 1500, hi: 3600, ms: [4, 10], db: -23, arch: .05, slip: 1 / 4},
      {kind: 'bubble', per: 2.5, cap: 70, lo: .0012, hi: .004, ms: [0, 0], db: -18}],
    spray: {hz: 2600, q: .5, db: -22, sparse: 1},
    slide: {full: 4.5, shake: 7, depth: .42, surge: .5,
      bands: [{hz: 260, q: .7, db: -10}, {hz: 800, q: .7, db: -15, sparse: 1}, {hz: 2900, q: .6, db: -22, sparse: 1}]}},
  grass: {slope: 16, rough: .6,
    roll: [{hz: 95, q: .8, db: -5}, {hz: 420, q: .6, db: -20}],
    grains: [{per: 8, cap: 260, lo: 1500, hi: 4000, ms: [2, 5], db: -19, slip: .12}],
    slide: {full: 4, shake: 5, depth: .3, surge: .4,
      bands: [{hz: 2600, q: .55, db: -21, sparse: 1}, {hz: 700, q: .7, db: -17}, {hz: 90, q: .9, db: -8}]}},
  sand: {slope: 17, rough: .35,
    roll: [{hz: 1150, q: .55, db: -23, sparse: 1}, {hz: 110, q: .8, db: -14}],
    grains: [{per: 22, cap: 420, lo: 2200, hi: 4200, ms: [1.2, 2.5], db: -25, slip: .1}],
    slide: {full: 4, shake: 2.2, depth: .25, surge: .3,
      bands: [{hz: 1500, q: .45, db: -18, sparse: 1}, {hz: 320, q: .7, db: -15}, {hz: 75, q: .9, db: -10}]}},
  // Everything above 3 kHz stays in the snow. Slow wheels make it creak.
  'packed-snow': {slope: 15, rough: .5, dark: 2700,
    roll: [{hz: 190, q: .7, db: -14}, {hz: 620, q: .7, db: -20}, {hz: 1500, q: .9, db: -32}],
    grains: [{per: 9, cap: 40, lo: 350, hi: 700, ms: [16, 34], db: -20, until: 8},
      {per: 3, cap: 90, lo: 900, hi: 1900, ms: [3, 6], db: -23}],
    slide: {full: 4, shake: 6, depth: .5,
      bands: [{hz: 210, q: 1.1, db: -6}, {hz: 480, q: 1.2, db: -9}, {hz: 1150, q: .9, db: -18, sparse: 1}]}},
  snow: {slope: 15, rough: .45,
    roll: [{hz: 110, q: .7, db: -9}, {hz: 500, q: .6, db: -21, low: 1}, {hz: 5200, q: .5, db: -35, sparse: 1}],
    slide: {full: 5, shake: 1.6, depth: .35, surge: .9,
      bands: [{hz: 68, q: .9, db: 0}, {hz: 190, q: .7, db: -5}, {hz: 4600, q: .5, db: -26, sparse: 1}]}},
  ice: {slope: 16, rough: .2,
    roll: [{hz: 5300, q: .9, db: -29}, {hz: 150, q: .8, db: -21}],
    slide: {full: 5, shake: 3, depth: .2, bands: [{hz: 3900, q: .6, db: -29, sparse: 1}]}, sing: {db: 4}},
  ford: {slope: 15, rough: .7,
    roll: [{hz: 100, q: .7, db: -6}, {hz: 420, q: .5, db: -18}, {hz: 2400, q: .5, db: -25, sparse: 1}],
    grains: [{kind: 'bubble', per: 9, cap: 190, lo: .001, hi: .006, ms: [0, 0], db: -15, slip: .12}],
    slide: {full: 4, shake: 4, depth: .3, surge: .7,
      bands: [{hz: 3400, q: .5, db: -19, sparse: 1}, {hz: 900, q: .6, db: -19}, {hz: 85, q: .9, db: -8}]}},
  // Áin's deck and the festival bridges: one knock for every board.
  deck: {slope: 14, rough: .3,
    roll: [{hz: 140, q: 1.6, db: -7}, {hz: 310, q: 1.8, db: -13}, {hz: 520, q: 1.6, db: -19}],
    planks: {pitch: .18, db: -26},
    slide: {full: 4, shake: 11, depth: .45,
      bands: [{hz: 430, q: .8, db: -9}, {hz: 1250, q: .8, db: -14, sparse: 1}]}},
}

export const groundSpec: GroundSpec = {
  surfaces: surfaceNames.map(id => ({id, ...surfaces[id]})),
  wind: {body: {hz: 190, q: .6, db: -14}, edge: {hz: 1530, q: .85, db: -27}, helmet: {hz: 250, q: 1.6, db: -14}, open: 5},
  scrape: [
    {id: 'steel', db: -36, grind: .35, hop: 1, hz: [[340, 9, 1], [1180, 13, .8], [2650, 24, .5], [4120, 44, .22]]},
    {id: 'fence', db: -36, grind: .5, hop: .7, hz: [[180, 26, 1], [390, 34, .8], [820, 60, .55], [1900, 160, .35]]},
    {id: 'car', db: -36, grind: .45, hop: .85, hz: [[210, 22, 1], [470, 30, .8], [980, 48, .6], [2300, 120, .35]]},
  ],
}
