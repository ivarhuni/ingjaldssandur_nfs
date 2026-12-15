import type {Track} from './types'

// The race organisers surface only the airfield circuit. The original strip
// was gravel. This visual and sound choice never participates in car physics.
export const onGravel = (track:Pick<Track,'id'>) => track.id !== 'airport'
