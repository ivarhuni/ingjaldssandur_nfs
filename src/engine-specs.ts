import type { Car } from './types'

// The machines behind the engine sound: src/engine-core-worklet.js turns these
// measures into sound. Lengths in metres, times in seconds, pitches in Hz.
// Idle and red stay within a tenth of src/motors.ts, so every vehicle keeps
// the pitch the family knows.
export interface EngineSpec {
  fire: readonly number[]      // where in the cycle each cylinder fires, 0 to 1
  twoStroke?: boolean          // a cycle is one turn of the crank, not two
  idle: number; red: number    // crank speed at the simulation's 900 and 7200 rpm
  // Exhaust: a pipe for each cylinder, the down pipe, the silencer, the tail pipe.
  runner: readonly number[]; down: number; box: number; tail: number
  gas: number                  // speed of sound in the hot gas, m/s
  downArea: number             // down pipe against one runner
  area: number                 // silencer against pipe: more is quieter
  wool: number                 // what the silencer lets through, Hz
  open: number                 // how much wider hard work blows it open
  damp: number; tip: number; wall: number; collector: number
  // The exhaust valve: when it opens, how fast the charge leaves, how much is
  // left with the pedal up, how hard the piston pushes, what it reflects.
  evo: number; fall: number; rest: number; push: number; opened: number; shut: number
  steep: number                // how far a loud front leans over: rasp
  tear: number; jet: number    // noise in the flow and at the open end
  bright: number; body: number; drive: number; loud: number
  // Intake: the snorkel's length, the air box's pitch, the rush of air.
  snorkel: number; airbox: number; hiss: number
  // No two cylinders and no two turns are the same. The less even they are, the
  // more an engine burbles; even ones hold a note at twice their beat.
  spread: number; trim: readonly number[]; hunt: number
  jitter: number               // how far a valve's moment strays, in cycles
  climb: number                // dB between a standstill and the red line, at the same pedal
  purr: number                 // dB an idle is held back, so it lies 8 dB under an even cruise; 14 with the pedal down
  width: number                // what the surroundings send back to each ear
  // The block: combustion, valve taps and injectors against five ringing modes.
  knock: number; knockTime: number; taps: number; injector: number
  block: readonly (readonly [hz: number, ring: number, level: number])[]
  turbo: number                // how much pressure there is to let go of
  flutter: boolean             // a rally car's chatter on a lift, else one sigh
  pops: number; bang: number   // chance for each firing after a lift, and its size
  exhaust: number; intake: number; engine: number  // the mix behind the car
  level: number                // brings a 13.5 s drive to -16 LUFS
  seed: number
}

const evenTwo = [0, .5], evenThree = [0, 1 / 3, 2 / 3], evenFour = [0, .25, .5, .75]
const evenSix = [0, 1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6]

const car: EngineSpec = {
  fire: evenFour, idle: 850, red: 6800,
  runner: [.42, .46, .46, .42], down: 2.3, box: .46, tail: .62, gas: 540, downArea: 1.7,
  area: 5, wool: 1500, open: .5, damp: .8, tip: 2600, wall: 5200, collector: .86,
  evo: .19, fall: 26, rest: .34, push: .12, opened: .35, shut: .82,
  steep: 6, tear: .35, jet: .6, bright: 1, body: .34, drive: .5, loud: 3.2,
  snorkel: .55, airbox: 118, hiss: .35,
  spread: .09, trim: [.06, -.07, -.05, .06], hunt: 1.6, jitter: .0055, climb: 10, purr: 17, width: .37,
  knock: .5, knockTime: .00035, taps: .1, injector: 0,
  block: [[410, .02, .5], [905, .012, .6], [1480, .008, .5], [2350, .006, .45], [3700, .004, .4]],
  turbo: 0, flutter: false, pops: 0, bang: 1,
  exhaust: 1.25, intake: .16, engine: .06, level: 1, seed: 117,
}
const diesel: EngineSpec = {
  ...car, fire: evenThree, idle: 700, red: 2900, gas: 470,
  evo: .2, fall: 22, rest: .3, push: .12, spread: .07, trim: [.04, -.12, .08], hunt: .6, jitter: .004,
  open: 1.6, tip: 3000, snorkel: .8, airbox: 84, hiss: .5, bright: 1.35, loud: 2,
  knock: 1.1, knockTime: .00022, taps: .2, injector: .35,
  block: [[520, .016, .5], [1120, .01, .8], [1830, .007, .8], [2650, .005, .7], [3900, .003, .6]],
  exhaust: 1, intake: .12, engine: .06,
}

export const engineSpecs = {
  // Smooth and modern, a faint injector tick at idle.
  cx30: {...car, trim: [.24, -.28, -.2, .24], injector: .1, purr: 20, level: 0.214},
  // A soft thrum, loud valve gear, a tired exhaust.
  volvo: {...car, idle: 820, red: 6000, runner: [.36, .28, .3, .4], down: 2.7, wool: 1150, airbox: 96, taps: .17,
    trim: [.24, -.28, -.2, .24], hunt: 1.9, climb: 15, purr: 17, level: 0.176, seed: 729},
  // The rally car: flutter and pops.
  lancer: {...car, trim: [.2, -.22, -.16, .18], idle: 1040, red: 7400, runner: [.36], down: 1.5, tail: .35, area: 2.3, wool: 2700, damp: .88, tip: 3200,
    rest: .38, bright: 1.05, drive: 1.1, loud: 2.2, spread: .045, airbox: 142, hiss: .6,
    turbo: 1, flutter: true, pops: .35, bang: 2.1, exhaust: .8, climb: 13, purr: 10, level: 0.221, seed: 934},
  // The boxer's burble comes from two long pipes and two short ones.
  legacy01: {...car, idle: 880, red: 6600, runner: [.38, .85], down: 2, area: 3.4, wool: 2100, body: .42, loud: 2.5, airbox: 104,
    turbo: .6, pops: .22, bang: 1.3, trim: [-.2, .16, -.24, .18], exhaust: 1.05, width: .34, open: .9, climb: 7, purr: 23, level: 0.226, seed: 503},
  legacy03: {...car, idle: 862, red: 6450, runner: [.4, .86], down: 2.3, area: 4.2, wool: 1700, body: .4, loud: 2.8, airbox: 110,
    turbo: .45, pops: .12, bang: 1.1, trim: [.2, -.26, .16, -.22], exhaust: 1.1, climb: 8, purr: 23, level: 0.253, seed: 510},
  // Small and eager, all intake above 5000.
  corolla: {...car, trim: [.28, -.32, -.22, .26], idle: 980, red: 7780, runner: [.4], down: 1.9, box: .4, tail: .5, area: 3.2, wool: 2600, loud: 2.7, airbox: 150,
    intake: .24, pops: .06, width: .36, purr: 18, level: 0.215, seed: 695},
  // The CX-30's little sister, a tone higher.
  cx3: {...car, trim: [.24, -.28, -.2, .24], idle: 920, red: 8000, runner: [.36, .48, .4, .54], down: 2.2, box: .44, tail: .58, area: 4.6, wool: 1700,
    airbox: 128, injector: .1, purr: 18, level: 0.216, seed: 611},
  // Slow and tappety.
  rover: {...car, idle: 740, red: 5500, runner: [.3, .26, .26, .3], down: 2.9, box: .5, tail: .8, area: 4.4, wool: 1250, airbox: 88,
    trim: [.24, -.28, -.2, .24], taps: .2, hunt: 2, purr: 19, level: 0.28, seed: 88},
  // A racing triple: a howl with a hole in it.
  lundi: {...car, trim: [.3, -.38, .2], fire: evenThree, idle: 1090, red: 8568, runner: [.5, .4, .6], down: 1.1, tail: .4, area: 2.6, wool: 3200, open: 1.2, steep: 9,
    rest: .36, bright: 1.15, loud: 2.2, airbox: 158, pops: .12, bang: 1.4, climb: 10, purr: 8, level: 0.203, seed: 613},
  // Deep and smooth, no separate beats.
  toggi: {...car, fire: evenSix, idle: 692, red: 4392, runner: [.4, .36, .33, .33, .36, .4], down: 2.9, area: 5.5, wool: 900,
    rest: .36, tear: .25, jet: .4, bright: .8, body: .5, airbox: 88, hiss: .2, width: .32, climb: 14, purr: 19, level: 0.236, seed: 757},
  // Surtur's big V-twin: two beats and a gap. A gallop at idle, a tearing bark at the top.
  motorbike: {...car, fire: [0, .375], idle: 1370, red: 11800, runner: [.5, .68], down: .55, tail: .3, area: 2.4, wool: 4200,
    open: .9, steep: 9, rest: .32, bright: 1.2, drive: .7, loud: 1.8, hunt: 1.4, airbox: 176, intake: .12, pops: .16, bang: 1.5, purr: 5, level: 0.233, seed: 887},
  // Every beat countable at idle, an iron clank on top.
  massey: {...diesel, runner: [.18, .26, .34], down: .75, box: .4, tail: .85, area: 3, wool: 1500, steep: 9, bright: 1.8, body: .22, engine: .08,
    turbo: .35, purr: 0, level: 0.253, seed: 401},
  // The same farm engine with the silencer cut off.
  'massey-rally': {...diesel, idle: 785, red: 3450, runner: [.22, .26, .3], down: .6, box: .3, tail: .5, area: 2.2, wool: 2300, steep: 8,
    body: .24, turbo: .6, pops: .1, bang: 1.6, purr: 0, level: 0.230, seed: 420},
  // Short stacks and bark.
  'massey-rod': {...diesel, fire: evenFour, idle: 750, red: 3960, runner: [.24], down: .45, box: .25, tail: .4, area: 1.9, wool: 2300, steep: 8,
    fall: 30, bright: 1.8, body: .2, loud: 1.9, engine: .05, turbo: .7, pops: .14, bang: 1.7, climb: 14, purr: 0, level: 0.281, seed: 423},
  // Pressure first, engine second.
  'massey-super': {...diesel, fire: evenFour, idle: 848, red: 4460, runner: [.26], down: .5, box: .3, tail: .45, area: 2, wool: 2200, steep: 8,
    bright: 1.6, loud: 1.8, engine: .05, turbo: 1, pops: .12, bang: 1.6, climb: 14, purr: 0, level: 0.231, seed: 488},
  // A locomotive.
  'massey-max': {...diesel, fire: evenSix, idle: 805, red: 3890, runner: [.28], down: .7, box: .4, tail: .6, area: 2.4, wool: 1200, steep: 7,
    loud: 1.8, taps: .12, engine: .05, turbo: .8, climb: 14, purr: 2, level: 0.294, seed: 469},
  // The rides that share Surtur's place in the garage. One cylinder: put-put-put.
  quad: {...car, fire: [0], idle: 1450, red: 8500, runner: [.4], down: .5, box: .3, tail: .25, area: 2.6, wool: 2000, open: 1.9,
    fall: 30, steep: 9, rest: .32, body: .26, tear: .5, loud: 2.4, hunt: 2.5, airbox: 168, drive: 1.2, bright: 1.5, jet: .9, climb: 8, purr: 2, level: 0.121, seed: 344},
  // Two put-puts and a belt.
  six: {...car, fire: evenTwo, idle: 1250, red: 7200, runner: [.42], down: .8, box: .4, tail: .35, area: 3.2, wool: 2600, open: 1.2,
    fall: 40, steep: 9, rest: .32, body: .15, tear: .6, loud: 1.7, hunt: 2, airbox: 140, climb: 7, purr: 2, level: 0.203, seed: 616},
  // A two-stroke twin: a buzzing wasp.
  sled: {...car, trim: [.3, -.3], fire: evenTwo, twoStroke: true, jitter: .002, idle: 1600, red: 8200, runner: [.35], down: .4, box: .55, tail: .25, area: 6, wool: 2000, open: 1.4,
    rest: .34, hunt: 1.8, loud: 2.4, jet: 1.5, airbox: 190, purr: 19, level: 0.307, seed: 271},
} satisfies Record<Car['id'] | 'quad' | 'six' | 'sled', EngineSpec>

export type EngineVoice = keyof typeof engineSpecs
export const engineVoices = Object.keys(engineSpecs) as EngineVoice[]
/** The engine of a car, or of the ride that borrows a car's place in the garage. */
export const voiceOf = (car: Pick<Car, 'id'> & {voice?: EngineVoice}): EngineVoice => car.voice ?? car.id
