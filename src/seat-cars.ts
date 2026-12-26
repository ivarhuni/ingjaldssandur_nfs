import { cars } from './cars'
import type { Car } from './types'

// Two people never have one car. Whatever moves a seat's car goes through
// here: it steps over the cars the others sit in. `taken` may hold the
// walker's own car as well, which is never in his own way.
const held = (car: Car | undefined, from: Car | undefined, taken: readonly Car[]) =>
  !!car && car.id !== from?.id && taken.some(other => other.id === car.id)

/** A car for whoever joins: the first of the wishes that nobody sits in, else the first free one of the list. */
export function freeCar(taken: readonly Car[], ...wishes: readonly (string | undefined)[]): Car {
  const free = cars.filter(car => !held(car, undefined, taken))
  for (const id of wishes) {
    const wish = free.find(car => car.id === id)
    if (wish) return wish
  }
  return free[0]
}

/** The next free car to the left (-1) or the right (1), round the end of the list. */
export function walkCar(from: Car, step: -1 | 1, taken: readonly Car[]): Car {
  const at = cars.findIndex(car => car.id === from.id)
  for (let i = 1; i < cars.length; i++) {
    const next = cars[(at + step * i + cars.length * i) % cars.length]
    if (!held(next, from, taken)) return next
  }
  return from
}

/** One line up or down in a grid of so many columns. Above another's car he comes to the nearest free one of that line,
    and undefined says that the grid ends there. */
export function climbCar(from: Car, step: -1 | 1, taken: readonly Car[], columns: number): Car | undefined {
  const at = cars.findIndex(car => car.id === from.id), column = at % columns, first = at - column + step * columns
  if (first < 0) return
  return cars.slice(first, first + columns).map((car, i) => ({ car, far: Math.abs(i - column) }))
    .filter(({ car }) => !held(car, from, taken)).sort((a, b) => a.far - b.far)[0]?.car
}

/** A click on a car: his from now on, or undefined where somebody else sits. */
export const pointCar = (car: Car, from: Car, taken: readonly Car[]) => held(car, from, taken) ? undefined : car
