// Thirteen surfaces as plain numbers. src/ground-worklet.js plays them; it may not
// import, so this table travels to it as processorOptions. Levels are dBFS inside
// the kernel at 30 m/s with an even load, before the race bus and the faders.

export const surfaceNames = ['asphalt', 'gravel', 'wet-gravel', 'grass', 'sand', 'packed-snow', 'snow', 'ice', 'ford', 'deck', 'steel', 'meadow', 'mud'] as const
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
  // Boards or plates: metres from one to the next, three modes in Hz and how long they ring.
  planks?: {pitch: number; db: number; hz: readonly [number, number, number]; ms: readonly [number, number, number]}
  waves?: {pitch: number; db: number}  // washboard: metres from crest to crest
}
export interface GroundSpec {
  surfaces: readonly SurfaceSpec[]
  wind: {body: NoiseBand; edge: NoiseBand; helmet: NoiseBand; open: number}
  scrape: readonly {id: string; hz: readonly (readonly [hz: number, width: number, gain: number])[]; db: number; grind: number; hop: number}[]
  open?: boolean
  seed?: number
}

const surfaces: Record<GroundSurface, Omit<SurfaceSpec, 'id'>> = {
  // Smooth, with its broad peak at 1 kHz. Rubber that slides here is a breath and a
  // rumble: a squeal is a held note, and nothing in this game holds a note.
  asphalt: {slope: 22, rough: .25,
    roll: [{hz: 1000, q: .8, db: -21}, {hz: 260, q: .7, db: -24}, {hz: 95, q: .9, db: -18}],
    spray: {hz: 3800, q: .45, db: -22, sparse: 1},
    slide: {full: 4, shake: 9, depth: .3,
      bands: [{hz: 620, q: .7, db: -19}, {hz: 1500, q: .6, db: -25, sparse: 1}, {hz: 110, q: .8, db: -18}]}},
  // Road 624: a rumble, a roar, the stones, and now and then one that the floor will remember.
  gravel: {slope: 17, rough: .55, waves: {pitch: .72, db: -9},
    roll: [{hz: 140, q: .8, db: -15}, {hz: 560, q: .75, db: -21}, {hz: 2300, q: .6, db: -31, sparse: 1}],
    grains: [{per: 7, cap: 420, lo: 1800, hi: 5200, ms: [3, 9], db: -24, arch: .06, slip: 1 / 2},
      {per: .3, cap: 26, lo: 130, hi: 460, ms: [18, 46], db: -13, slip: 1.1}],
    slide: {full: 4, shake: 9, depth: .5,
      bands: [{hz: 330, q: .7, db: -18}, {hz: 950, q: .8, db: -21, sparse: 1}, {hz: 95, q: .8, db: -16}]}},
  'wet-gravel': {slope: 17, rough: .5, dark: 5200, waves: {pitch: .78, db: -10},
    roll: [{hz: 130, q: .8, db: -14}, {hz: 480, q: .75, db: -19}, {hz: 1500, q: .6, db: -30}],
    grains: [{per: 3.5, cap: 200, lo: 1500, hi: 3600, ms: [4, 10], db: -25, arch: .08, slip: 1 / 3},
      {per: .25, cap: 20, lo: 110, hi: 380, ms: [16, 40], db: -14, slip: 1},
      {kind: 'bubble', per: 2.5, cap: 70, lo: .0012, hi: .004, ms: [0, 0], db: -22}],
    spray: {hz: 2600, q: .5, db: -26, sparse: 1},
    slide: {full: 4.5, shake: 7, depth: .42, surge: .5,
      bands: [{hz: 260, q: .7, db: -19}, {hz: 800, q: .7, db: -24, sparse: 1}, {hz: 2900, q: .6, db: -31, sparse: 1}, {hz: 80, q: .8, db: -17}]}},
  grass: {slope: 16, rough: .6,
    roll: [{hz: 95, q: .8, db: -5}, {hz: 420, q: .6, db: -20}],
    grains: [{per: 8, cap: 260, lo: 1500, hi: 4000, ms: [2, 5], db: -19, slip: .12}],
    slide: {full: 4, shake: 5, depth: .3, surge: .4,
      bands: [{hz: 2600, q: .55, db: -27, sparse: 1}, {hz: 700, q: .7, db: -23}, {hz: 90, q: .9, db: -14}]}},
  sand: {slope: 17, rough: .35,
    roll: [{hz: 1150, q: .55, db: -23, sparse: 1}, {hz: 110, q: .8, db: -14}],
    grains: [{per: 22, cap: 420, lo: 2200, hi: 4200, ms: [1.2, 2.5], db: -25, slip: .1}],
    slide: {full: 4, shake: 2.2, depth: .25, surge: .3,
      bands: [{hz: 1500, q: .45, db: -27, sparse: 1}, {hz: 320, q: .7, db: -24}, {hz: 75, q: .9, db: -19}]}},
  // Everything above 3 kHz stays in the snow. Slow wheels make it creak.
  'packed-snow': {slope: 15, rough: .5, dark: 3300, waves: {pitch: 1.1, db: -9},
    roll: [{hz: 190, q: .7, db: -14}, {hz: 620, q: .7, db: -20}, {hz: 1500, q: .9, db: -32}],
    grains: [{per: 9, cap: 40, lo: 350, hi: 700, ms: [16, 34], db: -20, until: 8},
      {per: 5, cap: 150, lo: 700, hi: 2300, ms: [4, 9], db: -18, slip: .3},
      {per: .2, cap: 12, lo: 90, hi: 240, ms: [20, 44], db: -10, slip: .8}],
    slide: {full: 4, shake: 6, depth: .5,
      bands: [{hz: 210, q: 1.1, db: -13}, {hz: 480, q: 1.2, db: -16}, {hz: 1150, q: .9, db: -22, sparse: 1}, {hz: 80, q: .8, db: -12}]}},
  snow: {slope: 15, rough: .45,
    roll: [{hz: 110, q: .7, db: -9}, {hz: 500, q: .6, db: -21, low: 1}, {hz: 5200, q: .5, db: -35, sparse: 1}],
    slide: {full: 5, shake: 1.6, depth: .35, surge: .9,
      bands: [{hz: 68, q: .9, db: -9}, {hz: 190, q: .7, db: -14}, {hz: 4600, q: .5, db: -35, sparse: 1}]}},
  ice: {slope: 16, rough: .2,
    roll: [{hz: 5300, q: .9, db: -29}, {hz: 150, q: .8, db: -21}],
    slide: {full: 5, shake: 3, depth: .2, bands: [{hz: 2900, q: .5, db: -31, sparse: 1}, {hz: 520, q: .6, db: -24}, {hz: 130, q: .8, db: -21}]}},
  ford: {slope: 15, rough: .7,
    roll: [{hz: 100, q: .7, db: -9}, {hz: 420, q: .5, db: -21}, {hz: 2400, q: .5, db: -28, sparse: 1}],
    grains: [{kind: 'bubble', per: 9, cap: 190, lo: .001, hi: .006, ms: [0, 0], db: -18, slip: .12}],
    slide: {full: 4, shake: 4, depth: .3, surge: .7,
      bands: [{hz: 3400, q: .5, db: -27, sparse: 1}, {hz: 900, q: .6, db: -27}, {hz: 85, q: .9, db: -16}]}},
  // The heath at full speed: straw whips the floor of the car from end to end, the
  // tussocks drum under it, and now and then there is a stone in the grass.
  meadow: {slope: 17, rough: .8,
    roll: [{hz: 82, q: .8, db: -10}, {hz: 290, q: .7, db: -21}, {hz: 2100, q: .5, db: -28, sparse: 1}],
    grains: [{per: 10, cap: 420, lo: 1700, hi: 5600, ms: [1.5, 4], db: -24, arch: .05, slip: .12},
      {per: .5, cap: 16, lo: 58, hi: 150, ms: [28, 62], db: -12, slip: .3},
      {per: .1, cap: 4, lo: 520, hi: 1500, ms: [8, 20], db: -20}],
    slide: {full: 4, shake: 5, depth: .4, surge: .5,
      bands: [{hz: 2300, q: .5, db: -30, sparse: 1}, {hz: 560, q: .7, db: -25}, {hz: 80, q: .9, db: -17}]}},
  // Wet peat: it sucks, slaps the arches and will not let go.
  mud: {slope: 12, rough: .85, dark: 3600,
    roll: [{hz: 72, q: .8, db: -9}, {hz: 250, q: .8, db: -13}, {hz: 920, q: .6, db: -22}],
    grains: [{kind: 'bubble', per: 5, cap: 110, lo: .003, hi: .011, ms: [0, 0], db: -16, slip: .3},
      {per: 1.1, cap: 34, lo: 120, hi: 420, ms: [20, 52], db: -13, slip: .5}],
    slide: {full: 3, shake: 4, depth: .5, surge: .8,
      bands: [{hz: 180, q: .8, db: -15}, {hz: 640, q: .8, db: -20}, {hz: 2100, q: .6, db: -29, sparse: 1}]}},
  // Áin's deck and the festival bridges: one knock for every board.
  deck: {slope: 14, rough: .3,
    roll: [{hz: 140, q: 1.6, db: -11}, {hz: 310, q: 1.8, db: -17}, {hz: 520, q: 1.6, db: -23}],
    planks: {pitch: .18, db: -27, hz: [310, 140, 1650], ms: [17, 22, 4]},
    slide: {full: 4, shake: 11, depth: .45,
      bands: [{hz: 430, q: .8, db: -17}, {hz: 1250, q: .8, db: -22, sparse: 1}]}},
  // The great rings of steel plate: a hollow roar under the wheels, and every joint knocks.
  steel: {slope: 16, rough: .35,
    roll: [{hz: 118, q: 1.4, db: -14}, {hz: 412, q: 1.6, db: -17}, {hz: 900, q: 1.2, db: -24}],
    planks: {pitch: 2.4, db: -20, hz: [330, 150, 1450], ms: [26, 30, 9]},
    slide: {full: 4, shake: 13, depth: .4,
      bands: [{hz: 820, q: 1, db: -20, sparse: 1}, {hz: 1900, q: .8, db: -27, sparse: 1}, {hz: 260, q: 1, db: -19}]}},
}

export const groundSpec: GroundSpec = {
  surfaces: surfaceNames.map(id => ({id, ...surfaces[id]})),
  wind: {body: {hz: 190, q: .6, db: -14}, edge: {hz: 1530, q: .85, db: -27}, helmet: {hz: 250, q: 1, db: -25}, open: 0},
  scrape: [
    {id: 'steel', db: -36, grind: .35, hop: 1, hz: [[210, 60, 1], [430, 110, .7], [1180, 420, .3]]},
    {id: 'fence', db: -36, grind: .5, hop: .7, hz: [[180, 50, 1], [390, 100, .7], [820, 260, .4]]},
    {id: 'car', db: -36, grind: .45, hop: .85, hz: [[190, 50, 1], [440, 120, .7], [980, 320, .35]]},
  ],
}
