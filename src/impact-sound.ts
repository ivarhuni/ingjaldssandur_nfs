import type { Soundtrack } from './audio'
import { impacts } from './impact-events'

// Every impact emitted with audio on plays through the soundtrack's impact
// hook, placed by the bus at the current listener (seat one's lens). The
// soundtrack stays silent outside a race. Returns the unbinding.
export function playImpactsThrough(audio: Pick<Soundtrack, 'playImpact'>) {
  const sound: NonNullable<typeof impacts.sound> = (kind, intensity, position) => audio.playImpact(kind, intensity, position)
  impacts.sound = sound
  return () => { if (impacts.sound === sound) impacts.sound = undefined }
}
