import test from 'node:test'
import { courseCard } from '../src/course-cards'
import { courseGenerations } from '../src/family-circuits'
import { racingTracks } from '../src/tracks'
import { assertHostLap, assertPurePoses } from './course-harness'

// The host half of G4 on today's cards. A circuit racing a v5 card is
// covered by its own test/course-<id>.test.ts.
for (const track of racingTracks) {
  const card = courseCard(track)!
  if (card !== courseGenerations[track.id].v4) continue
  test(track.name + ' v4: a full LAN grid finishes a lap on the host inside the envelope (G4)', () => {
    assertPurePoses(track, card.pieces)
    assertHostLap(track)
  })
}
