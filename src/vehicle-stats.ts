import { cars } from './cars'
import type { Car } from './types'

// Each vehicle's real top speed, acceleration and grip on a 1–5 scale over
// the base fleet. The pips describe the vehicle; garage parts move the
// figures beside them and never the pips.
type Metric = 'topSpeed' | 'acceleration' | 'grip'
const span = (key: Metric) => {
  const values = cars.map(c => c[key])
  return { min: Math.min(...values), max: Math.max(...values) }
}
const ranges = { topSpeed: span('topSpeed'), acceleration: span('acceleration'), grip: span('grip') }
const pip = (car: Car, key: Metric) => {
  const { min, max } = ranges[key]
  return 1 + Math.round(4 * (car[key] - min) / (max - min))
}

export function vehiclePips(car: Car): { speed: number, acceleration: number, grip: number } {
  return { speed: pip(car, 'topSpeed'), acceleration: pip(car, 'acceleration'), grip: pip(car, 'grip') }
}
