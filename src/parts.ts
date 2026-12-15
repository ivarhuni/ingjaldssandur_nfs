import type { Car } from './types'

// Disk IDs are independent of the names shown in the workshop. "wing" is
// still the master switch so a pre-parts profile can keep its clean tail.
export const spoilers = ['blade', 'gt', 'lip'] as const
export const rims = ['stock', 'mesh', 'rally', 'blade', 'fork', 'sweep', 'pair', 'clover', 'turbine'] as const
export const tractorRims = ['stock', 'mesh', 'rally'] as const
export const finishes = ['stock', 'bronze', 'graphite', 'polished'] as const
export const compounds = ['standard', 'gravel', 'slick'] as const
export const nitrousSystems = ['single', 'twin', 'shot', 'drift'] as const
export const cabStyles = ['glazed', 'retro'] as const

export interface Parts {
  spoiler: typeof spoilers[number]
  rim: typeof rims[number]
  finish: typeof finishes[number]
  tyres: typeof compounds[number]
  nitrous: typeof nitrousSystems[number]
  cab?: typeof cabStyles[number]
}

// Pre-cab saves keep the original build for each 135. Road cars never
// acquire this key, even if their stored tune came from another vehicle.
export function tractorCabStyle(car: Car, value?: unknown) {
  if (!car.id.startsWith('massey')) return
  return cabStyles.find(id => id === value) ??
    (car.id === 'massey' || car.id === 'massey-rod' ? 'retro' : 'glazed')
}

export function availableRims(car: Car): readonly Parts['rim'][] {
  return car.id.startsWith('massey') ? tractorRims : rims
}

function pick<T extends string>(values: readonly T[], saved: unknown): T {
  return values.find(v => v === saved) ?? values[0]
}

export function readParts(car: Car, saved?: Partial<Parts>): Parts {
  const cab = tractorCabStyle(car,saved?.cab)
  return {
    ...(cab && { cab }),
    spoiler: pick(spoilers, saved?.spoiler),
    rim: pick(availableRims(car), saved?.rim),
    finish: pick(finishes, saved?.finish),
    tyres: pick(compounds, saved?.tyres),
    nitrous: pick(nitrousSystems, saved?.nitrous)
  }
}
