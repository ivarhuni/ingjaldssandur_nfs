// The pack on the grid is awake: every engine answers every lamp. A blip for
// each beat of the countdown, each driver a little early or late, and then all
// of them rise together and stay up. Render only: the race knows one engine.

const idle = 900, span = 5450
const lot = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** One stab at the throttle: up in a tenth of a second, down in half. */
export function blip(age: number, hold = .1) {
  if (age <= 0) return 0
  return smooth(0, .09, age) * Math.exp(-Math.max(0, age - hold) * 6.4)
}

/** Seconds after the first lamp at which this driver stabs at the throttle. */
export const revsOf = (car: number) => [0, 1].map(beat => beat + .05 + .3 * lot(car * 7 + beat))

/** Throttle of a waiting driver, 0 to 1, at a moment of the countdown (3 to 0). */
export function packThrottle(countdown: number, car: number) {
  const at = 3 - countdown, own = lot(car + 1), eager = lot(car + 40)
  let push = 0
  for (const [beat, from] of revsOf(car).entries()) {
    push = Math.max(push, (.52 + .34 * lot(car * 3 + beat)) * blip(at - from, .08 + .1 * own))
    if (eager > .4) push = Math.max(push, .42 * blip(at - from - .34, .05))
  }
  // The last second belongs to everybody at once.
  const rise = smooth(1.82 + .22 * own, 2.55 + .14 * eager, at)
  return Math.min(1, Math.max(push * (1 - rise), rise * (.86 + .1 * own + .045 * Math.sin(at * 31 + car * 2.1))))
}

/** Engine speed for a car's suspension and exhaust, 900 to 7200. */
export function packRpm(countdown: number, _time: number, car: number) {
  return idle + span * packThrottle(countdown, car)
}

/** The same field while nobody counts yet: somebody always gives it a stab. */
export function waitingRpm(seconds: number, car: number) {
  const beat = 1.5 + .9 * lot(car + 5), at = seconds + 9 * lot(car + 11), turn = Math.floor(at / beat), age = at - turn * beat
  const push = lot(car * 13 + turn) > .3 ? (.4 + .5 * lot(car * 17 + turn)) * Math.max(blip(age, .12), .8 * blip(age - .31, .06)) : 0
  return idle + span * push + 40 * Math.sin(seconds * 19 + car)
}
