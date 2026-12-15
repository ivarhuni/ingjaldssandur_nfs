import type { Track } from './types'

// Distances are projected metres along the IS 50V line. The separate
// approach and runout keep cameras, the road and terrain off the far end.
export const approach = 100
export const descentLength = 8750
export const runout = 160
export const lowerHairpin = 3866
export const bridge = 6102
export const deckHalfLength = 4
export const roadWidth = 7.2

export function isDescent(track: Pick<Track, 'id'>) {
  return track.id === 'road-624'
}

// The 8 m deck has a 3.4 m carriageway. Approach tapers and the width of
// the race course outside the crossing are design choices.
export function descentWidth(d: number) {
  const t = Math.min(1, Math.max(0, (Math.abs(d - bridge) - deckHalfLength) / 50))
  return 3.4 + (roadWidth - 3.4) * t * t * (3 - 2 * t)
}
