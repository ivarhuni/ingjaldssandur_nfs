import type { Soundtrack } from './audio'
import { impacts, type ImpactCause } from './impact-events'
import type { ImpactMaterial } from './impact-kit'

// What an event's cause sounds like when it is hit. A cause that is not here
// keeps the plain recipe of its kind.
const materials: Partial<Record<ImpactCause, ImpactMaterial>> = {
  car: 'car', fence: 'fence', break: 'fence', steel: 'steel', bale: 'hay', tyre: 'tyre', water: 'water', snow: 'snow',
}

// Every impact emitted with audio on plays through the soundtrack's impact
// hook, placed by the bus at the current listener (seat one's lens). The
// soundtrack stays silent outside a race. Returns the unbinding.
export function playImpactsThrough(audio: Pick<Soundtrack, 'playImpact'>) {
  const sound: NonNullable<typeof impacts.sound> = (kind, intensity, {pan, distance, cause}, delay) =>
    audio.playImpact(kind, intensity, {pan, distance, material: cause && materials[cause]}, delay > 0 ? {delay} : undefined)
  impacts.sound = sound
  return () => { if (impacts.sound === sound) impacts.sound = undefined }
}
