import type { Car } from './types'

// Each voice models one four-stroke cycle. The phase and strength of each
// exhaust pulse affect the harmonic mix, especially on the uneven headers.
export type Motor = {
  pulses: number[], color: number, rate: number
  // Idle rpm, pipe tuning, mechanical presence and repeatable firing jitter.
  idle: number, pipe: number, rasp: number, seed: number
}
export const motors: Record<Car['id'], Motor> = {
  // A light, fast rally triple and a low six with a long exhaust.
  lundi:    {pulses: [0,.338,.664], color: 1.32, rate: 1.19, idle: 1090, pipe: 1.21, rasp: 1.17, seed: 613},
  toggi:    {pulses: [0,.161,.331,.504,.669,.836], color: 1.06, rate: .61, idle: 692, pipe: .63, rasp: 1.12, seed: 757},
  motorbike: {pulses: [0,.375,.625,.75], color: 1.63, rate: 1.64, idle: 1370, pipe: 1.39, rasp: 1.59, seed: 887},
  cx30:     {pulses: [0,.25,.502,.748], color: .85, rate: 1, idle: 870, pipe: 0.95, rasp: 0.97, seed: 117},
  volvo:    {pulses: [0,.264,.503,.767], color: .89, rate: .92, idle: 820, pipe: 0.8, rasp: 0.83, seed: 729},
  massey:   {pulses: [0,.326,.679], color: 1.55, rate: .41, idle: 695, pipe: 0.68, rasp: 1.27, seed: 401},
  'massey-rally': {pulses: [0,.343,.665], color: 1.73, rate: .48, idle: 785, pipe: 0.86, rasp: 1.62, seed: 420},
  'massey-rod':   {pulses: [0,.216,.49,.752], color: 1.52, rate: .55, idle: 750, pipe: 0.73, rasp: 1.57, seed: 423},
  'massey-super': {pulses: [0,.253,.51,.748], color: 1.8, rate: .62, idle: 848, pipe: 0.96, rasp: 1.44, seed: 488},
  'massey-max':   {pulses: [0,.174,.334,.502,.663,.825], color: 1.85, rate: .54, idle: 805, pipe: 0.7, rasp: 1.21, seed: 469},
  lancer:   {pulses: [0,.242,.505,.744], color: 1.35, rate: 1.03, idle: 1040, pipe: 1.17, rasp: 1.39, seed: 934},
  legacy01: {pulses: [0,.205,.5,.705], color: 1.18, rate: .96, idle: 890, pipe: 0.79, rasp: 1.33, seed: 503},
  legacy03: {pulses: [0,.216,.5,.716], color: 1.05, rate: .897, idle: 862, pipe: 0.9, rasp: 1.23, seed: 510},
  corolla:  {pulses: [0,.249,.498,.75], color: 1.21, rate: 1.08, idle: 981, pipe: 1.26, rasp: 1.19, seed: 695},
  rover:    {pulses: [0,.255,.504,.759], color: 1.27, rate: .77, idle: 741, pipe: 0.69, rasp: 1.11, seed: 88},
  cx3:      {pulses: [0,.254,.501,.749], color: .94, rate: 1.116, idle: 921, pipe: 1.075, rasp: .94, seed: 611},
}

// Keep the same firing order in the film, Web Audio fallback and nearby cars.
export function engineSpec(id: Car['id']) { return motors[id] }

export function exhaust(ctx: AudioContext, motor: Motor) {
  const real = new Float32Array(129), imag = new Float32Array(129)
  for (let h = 1; h < real.length; h++) {
    for (let i = 0; i < motor.pulses.length; i++) {
      const phase = motor.pulses[i] * Math.PI * 2 * h
      const weight = (1 - .085 * i) / (1 + (h / (7 * motor.color)) ** 1.3)
      real[h] += Math.cos(phase) * weight
      imag[h] += Math.sin(phase) * weight
    }
  }
  return ctx.createPeriodicWave(real, imag)
}
