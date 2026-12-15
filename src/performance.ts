import type { Tune } from './types'

// Multipliers on the base car. Lower gravel means less drag and less grip
// lost when a wheel strays onto the loose shoulder.
export const kits = {
  street: { power: 1, top: 1, grip: 1, gravel: 1 },
  rally: { power: 1.08, top: .98, grip: 1.20, gravel: .55 },
  turbo: { power: 1.13, top: 1.05, grip: .88, gravel: 1 },
} as const

const aero = {
  off:   { top: 1.02, grip: .97 },
  lip:   { top: 1.01, grip: .985 },
  blade: { top: 1, grip: 1 },
  gt:    { top: .975, grip: 1.04 },
}
const tyres = {
  standard: { grip: 1, gravel: 1 },
  gravel:   { grip: .965, gravel: .60 },
  slick:    { grip: 1.045, gravel: 1.40 },
}

// Thrust in m/s², charge rates in tanks per second and a sixth-gear
// speed multiplier. One full bottle gives about 39–40 m/s of ideal impulse
// for every system. Timing and how the driver earns it back are the choice.
const bottles = {
  single: { thrust: 8.5, drain: .215, refill: .035, slide: .21, top: 1.16 },
  twin:   { thrust: 6, drain: .15, refill: .028, slide: .16, top: 1.13 },
  shot:   { thrust: 12.6, drain: .325, refill: .032, slide: .21, top: 1.18 },
  drift:  { thrust: 8.5, drain: .215, refill: .015, slide: .35, top: 1.16 },
} as const

// Resolve once at the grid so a saved edit cannot change a run in progress.
export function performance(tune: Tune) {
  const kit = kits[tune.kit]
  const wing = aero[tune.wing ? tune.spoiler : 'off']
  const tyre = tyres[tune.tyres]
  return {
    power: kit.power,
    top: kit.top * wing.top,
    grip: kit.grip * wing.grip * tyre.grip,
    gravel: Math.max(.4, kit.gravel * tyre.gravel),
    boost: bottles[tune.nitrous],
  } as const
}
