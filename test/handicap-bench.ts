import { cars, makeTune } from '../src/cars'
import type { DriverId } from '../src/driver-roster'
import type { Handicap } from '../src/handicap'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import type { Car, Drive, Track, TrackFrame } from '../src/types'

// The bench behind the numbers in docs: one car alone on an endless level
// road with a constant bend, driven by the real chassis at 120 Hz.
export const tick = 1 / 120
export const drive: Drive = {
  steer: 0, throttle: 1, brake: 0, clutch: 0, handbrake: false, boost: false,
  shiftUp: false, shiftDown: false, reset: false,
}
const brekka = racingTracks.find(t => t.id === 'brekka')!

export function level(curvature = 0): Track {
  return {
    ...brekka, id: 'level-bench', length: 40000, laps: 1,
    at(distance: number, target?: TrackFrame) {
      const frame = brekka.at(0, target)
      frame.position.set(0, 0, -distance)
      frame.forward.set(0, 0, -1)
      frame.right.set(1, 0, 0)
      frame.curvature = curvature
      return frame
    },
  } as Track
}

export function benchCar(step: Handicap, curvature = 0, car: Car = cars[0], assisted = false, driver?: DriverId) {
  const race = new Race(level(curvature), car, makeTune(car), false, 'club', 1, assisted,
    undefined, undefined, false, undefined, driver, step)
  race.items.step = () => {}
  race.racers.splice(1)
  while (race.countdown > 0) race.step(tick, { ...drive, throttle: 0 })
  return race
}

// Hraði: the speed the car settles at on a level road, km/h.
export function topSpeed(step: Handicap, car?: Car) {
  const race = benchCar(step, 0, car)
  for (let i = 0; i < 120 * 90; i++) race.step(tick, drive)
  return race.player.speed * 3.6
}

// Hröðun: seconds from rest to 100 km/h. The tractor never gets there, so
// a slow car is timed to 60.
export function sprint(step: Handicap, car?: Car, to = 100) {
  const race = benchCar(step, 0, car)
  let time = 0
  while (race.player.speed * 3.6 < to && time < 60) { race.step(tick, drive); time += tick }
  return time
}

// Grip: the fastest steady speed at which full lock still holds a bend of
// this radius, km/h.
export function cornerSpeed(step: Handicap, car?: Car, radius = 60) {
  let low = 10, high = 140
  for (let n = 0; n < 24; n++) {
    const speed = (low + high) / 2, race = benchCar(step, 1 / radius, car)
    const p = race.player
    // Three seconds settle the steering and the side slip. From there the
    // car either holds its line or drifts out, however slowly.
    let edge = 0
    for (let i = 0; i < 120 * 3 && !edge; i++) {
      p.speed = speed
      race.step(tick, { ...drive, throttle: 0, steer: 1 })
      if (Math.abs(p.lateral) >= p.limit - .01) edge = Math.sign(p.lateral)
    }
    if (edge > 0 || !edge && p.sideSpeed >= 0) low = speed
    else high = speed
  }
  return low * 3.6
}

// Nitró: seconds a full bottle burns with the button held at speed.
export function boostLength(step: Handicap, car?: Car) {
  const race = benchCar(step, 0, car)
  for (let i = 0; i < 120 * 12; i++) race.step(tick, drive)
  const bottle = race as unknown as { nitro: number }
  bottle.nitro = 1
  let time = 0
  do { race.step(tick, { ...drive, boost: true }); time += tick } while (race.player.boost && time < 60)
  return time
}

// Seigla: the share of the speed a hard fence hit costs, percent.
export function fenceLoss(step: Handicap, car?: Car) {
  const race = benchCar(step, 0, car), p = race.player
  for (let i = 0; i < 240; i++) race.step(tick, drive)
  p.lateral = p.limit - .001
  p.sideSpeed = 8
  p.speed = 40
  race.step(tick, { ...drive, throttle: 0 })
  return (1 - p.speed / 40) * 100
}
