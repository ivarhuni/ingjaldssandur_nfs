import { readParts } from './parts'
import type { Car, Tune } from './types'

function spec(id:Car['id'],make:string,model:string,year:number,paint:string,accent:string,topSpeed:number,acceleration:number,grip:number): Car {
  return { id, make, model, year, paint, accent, topSpeed, acceleration, grip }
}
const mf = 'Massey Ferguson'
export const cars: Car[] = [
  spec('cx30', 'Mazda', 'CX-30', 2025, '#ac0922', '#ff471e', 231, 9.7, 1.03),
  spec('volvo', 'Volvo', '240 Estate', 1989, '#267553', '#edc56e', 220, 10.2, .99),
  spec('lancer', 'Mitsubishi', 'Lancer', 1995, '#efc8b2', '#e44534', 238, 9.6, 1.06),
  spec('legacy01', 'Subaru', 'Legacy Wagon', 2001, '#cd192e', '#efb854', 228, 10.1, 1.05),
  spec('legacy03', 'Subaru', 'Legacy', 2003, '#127459', '#f3c754', 241, 9.4, 1.04),
  spec('corolla', 'Toyota', 'Corolla', 1998, '#f02522', '#f7f4ee', 225, 10.6, 1.01),
  spec('cx3', 'Mazda', 'CX-3', 2018, '#858e98', '#33e2ed', 222, 9.4, 1.1),
  spec('rover', 'Land Rover', 'Series III 88', 1975, '#22604f', '#f3c754', 216, 10.5, 1.08),
  spec('massey', mf, '135 Heritage', 1972, '#d72027','#ff4030', 203, 11.3, .99),
  spec('massey-rally', mf, '135 Fjall', 1972, '#bc1923','#ff3424', 217, 10.9, 1.07),
  spec('massey-rod', mf, '135 Lowboy', 1972, '#ec2224','#ff4d27', 239, 10.3, .98),
  spec('massey-super', mf, '135 Superstock', 1972, '#aa0c21','#ff1d13', 250, 11.7, .91),
  spec('massey-max', mf, '135 Redline', 1972, '#e91815','#ff331e', 267, 12.4, .87),
  spec('motorbike', 'Eldur', 'Surtur 900', 2026, '#cd192e', '#1a2027', 262, 11.5, 1.13),
  spec('lundi', 'Sandur', 'Lundi', 2026, '#19bbe5', '#ff6823', 235, 10.5, 1.09),
  spec('toggi', 'Sandur', 'Toggi', 1977, '#ffb720', '#00616b', 211, 11, 1.04),
]
export function isTractor(car: Pick<Car,'id'>) { return car.id.startsWith('massey') }
// Tall roof clearance is visual. The recovery truck uses road-car parts and handling.
export function hasTallCab(car: Car) { return car.id==='toggi' || isTractor(car) }
/** Whoever can wear the lightning of the title picture (src/bolt-livery.ts). */
export const hasBolt = (car: Pick<Car,'id'>) => car.id === 'cx30'
export function makeTune(car: Car): Tune {
  return { ...readParts(car), paint: car.paint, accent: car.accent, wing: true, neon: true, kit: 'street', ...hasBolt(car) && { bolt: false } }
}
