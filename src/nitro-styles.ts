import type { Car } from './types'

// Every machine burns its own way. A child knows with his eyes shut and with his
// ears shut which one has just gone past.

export interface NitroStyle {
  /** The gas as it leaves, and where it meets the air. */
  jet: number, tail: number
  /** Metres of jet at the third step, and how fat against the pipe. */
  long: number, fat: number
  /** Beats a second and how deep they cut, 0 to 1. */
  beat: number, cut: number
  /** The pipes take turns. */
  turns?: boolean
  /** Shock diamonds, 0 to 1, and how torn the flame is. */
  diamonds: number, ragged: number
  /** Metres of flame out of an upright stack. */
  stack?: number
  /** Balls of soot it coughs up before it clears its throat, a second. */
  soot?: number
  /** Rings of smoke out of every beat. */
  rings?: boolean
  /** The two jets open like wings, radians. */
  wings?: number
  /** Flames that lick along the sides, 0 to 1. */
  licks?: number
  /** Height and colour of the two lines it burns into the road. */
  line: number, fire: number
}

const flame = 0xff9a24
const usual: NitroStyle = { jet: 0x4f97ff, tail: 0xff9a3a, long: 4.2, fat: 2.4, beat: 0, cut: 0, diamonds: 1, ragged: .34, line: .62, fire: flame }

export const nitroStyles: Record<Car['id'], NitroStyle> = {
  // Clean, blue and as long as the car.
  cx30: usual,
  // Forty years of soot come out first, and then the longest yellow flame in the valley.
  volvo: { ...usual, jet: 0xffb24a, tail: 0xff5a14, long: 4.6, fat: 3.1, beat: 5.5, cut: .55, diamonds: 0, ragged: 1.1, soot: 6.5, line: .7, fire: 0xffa62c },
  // Rally: unburnt fuel goes off in the pipe like a string of crackers.
  lancer: { ...usual, jet: 0x7fb4ff, tail: 0xffc255, long: 3.6, fat: 2.9, beat: 11, cut: .8, diamonds: .55, ragged: .8 },
  // Flat fours: left, right, left, right.
  legacy01: { ...usual, jet: 0x5f8dff, tail: 0xffb030, long: 4.4, fat: 2.6, beat: 7, cut: .6, turns: true },
  legacy03: { ...usual, jet: 0x38d3ff, tail: 0x7affc0, long: 4.6, fat: 2.4, beat: 7.6, cut: .5, turns: true, fire: 0xff9a2a },
  // Small, thin and furious.
  corolla: { ...usual, jet: 0xdfe9ff, tail: 0x6fa8ff, long: 5.2, fat: 1.7, beat: 17, cut: .18, line: .5 },
  // Electric.
  cx3: { ...usual, jet: 0x2fe6ff, tail: 0xb06bff, long: 4.4, fat: 2.3, beat: 23, cut: .22, fire: 0xff6a3a },
  // A diesel that means well: fat, slow and orange, with a ring at every stroke.
  rover: { ...usual, jet: 0xff9c3a, tail: 0xff5312, long: 3.4, fat: 3.8, beat: 4.2, cut: .5, diamonds: 0, ragged: 1.3, soot: 2.5, rings: true, line: .8 },
  // The old Masseys spit through the chimney.
  massey: { ...usual, jet: 0xffa040, tail: 0xff4d10, long: 3.3, fat: 2.9, beat: 5, cut: .6, diamonds: 0, ragged: 1.3, stack: 3.1, soot: 3, line: .85 },
  'massey-rally': { ...usual, jet: 0x6fa6ff, tail: 0xff8a2a, long: 3, fat: 2.4, beat: 6, cut: .5, stack: 3.2, line: .85 },
  'massey-rod': { ...usual, jet: 0xffb03a, tail: 0xff3b0a, long: 3.2, fat: 2.6, beat: 8, cut: .4, diamonds: .2, ragged: 1.2, stack: 2.6, licks: 1, line: .9 },
  'massey-super': { ...usual, jet: 0xffd08a, tail: 0xff5a18, long: 3.4, fat: 2.6, beat: 13, cut: .35, diamonds: .3, ragged: 1, stack: 4.4, line: 1.05 },
  'massey-max': { ...usual, jet: 0xa9a0ff, tail: 0x5fc8ff, long: 5.8, fat: 3.1, beat: 27, cut: .12, stack: 3.4, line: 1.05 },
  // Surtur is the giant of fire. It stands on its hind wheel and draws one burning line.
  motorbike: { ...usual, jet: 0xfff0d0, tail: 0xff3a08, long: 4.8, fat: 2.7, beat: 19, cut: .2, diamonds: .7, ragged: .7, line: .95, fire: 0xff8014 },
  // The puffin has wings.
  lundi: { ...usual, jet: 0x6fd6ff, tail: 0xff7a24, long: 4, fat: 2.5, beat: 3.4, cut: .15, wings: .5, fire: 0xff8a2c },
  // The tow truck whistles.
  toggi: { ...usual, jet: 0xffc64a, tail: 0xff6a18, long: 3.5, fat: 3.3, beat: 3.6, cut: .55, diamonds: .15, ragged: 1, rings: true, stack: 2, line: .8 },
}

const twoPi = Math.PI * 2
/** How hard pipe k of n burns at this moment, 0 to 1. It is the picture of the engine's own beat. */
export function beatOf({ beat, cut, turns }: NitroStyle, time: number, k: number, lot = 0) {
  if (!beat) return 1 + .06 * Math.sin(time * 71 + lot + k * 2.1)
  const at = time * beat + lot * .37 + (turns ? k * .5 : k * .08), into = at - Math.floor(at)
  // It goes off at once and dies down until the next one.
  return 1 - cut * (1 - Math.exp(-3.2 * into)) + cut * .18 * Math.sin(twoPi * into * 3 + lot)
}
