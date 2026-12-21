// The same drive for every engine and every tyre, so two sounds can be compared.
import type { Stereo } from './signal'

// What the simulation hands the engine. rpm runs 900 to 7200 for every vehicle.
export interface Controls { rpm: number; pedal: number; cut: number; boost: number }
export interface EngineUnit { render(left: Float32Array, right: Float32Array, rpm: number, pedal: number, cut: number, boost: number): void }

export const driveSeconds = 13.5
export const driveMarks: readonly (readonly [at: number, name: string])[] =
  [[0, 'idle'], [2, '1st'], [3.45, 'gears'], [10, 'lift'], [12.5, 'limiter']]
const gears = [.24, .395, .55, .705]

// Idle 2 s, gears 1 to 4 flat out 8 s, lift 2.5 s, limiter 1 s.
export function driveCycle(t: number): Controls {
  if (t < 2) return {rpm: 900, pedal: 0, cut: 0, boost: 0}
  const run = t - 2
  if (run < 8) {
    const speed = (s: number) => .04 + .66 * (1 - Math.exp(-s / 5))
    const gear = (v: number) => { let g = 0; while (g < 3 && v / gears[g] > .97) g++; return g }
    const now = gear(speed(run))
    return {rpm: 900 + 6300 * Math.min(1, speed(run) / gears[now]), pedal: 1, cut: gear(speed(run - .1)) !== now ? 1 : 0, boost: 0}
  }
  if (run < 10.5) return {rpm: 900 + 6300 * (.75 - .18 * (run - 8)), pedal: 0, cut: 0, boost: 0}
  return {rpm: 7200, pedal: 1, cut: 0, boost: 0}
}

// Runs a kernel in the blocks the audio thread uses.
export function runEngine(unit: EngineUnit, rate: number, seconds: number, control: (t: number) => Controls, block = 128): Stereo {
  const n = Math.round(rate * seconds), left = new Float32Array(n), right = new Float32Array(n)
  for (let i = 0; i < n; i += block) {
    const {rpm, pedal, cut, boost} = control(i / rate)
    unit.render(left.subarray(i, i + block), right.subarray(i, i + block), rpm, pedal, cut, boost)
  }
  return {left, right, rate}
}

// Rolling at 0, 10, 20, 30 and 45 m/s, then sliding from 1 to 12 m/s at 20 m/s.
export interface Rolling { speed: number; slip: number }
const steps: readonly Rolling[] = [
  ...[0, 10, 20, 30, 45].map(speed => ({speed, slip: 0})),
  ...[1, 2, 4, 7, 12].map(slip => ({speed: 20, slip})),
]
export const surfaceStep = 1.4
export const surfaceSeconds = steps.length * surfaceStep
export const surfaceSteps = steps.map((step, i) => ({...step, from: i * surfaceStep, to: (i + 1) * surfaceStep}))
export const surfaceCycle = (t: number): Rolling => steps[Math.max(0, Math.min(steps.length - 1, Math.floor(t / surfaceStep)))]
