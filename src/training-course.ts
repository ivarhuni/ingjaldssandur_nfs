import { tr } from './i18n'
import type { PracticeRow } from './race-items'
import { circuit, tracks } from './tracks'

// A fictional gravel loop in the fields around Ástún. Head north towards
// the bay, round the end of the strip, then return past Samkomuhúsið.
// Keep this layout out of the circuit list, Cup, hosted races and records.
const astun = tracks.find(track => track.id === 'astun')!
export const trainingTrack = circuit({
  id: 'training', name: tr('Training Ground', 'Æfingasvæði'),
  title: 'Ástún', lat: astun.lat, lon: astun.lon,
  description: tr('Practise at your own pace on a gravel loop through the fields.',
    'Æfðu þig í rólegheitum á malarbraut um túnin.'),
  difficulty: 1, laps: 1, width: 22, seed: 350, theme: 'meadow',
}, [
  [-103, 158], [-103, 0], [-170, -178], [-95, -355], [-121, -520],
  [-145, -756], [-31, -906], [195, -894], [335, -690], [254, -360],
  [343, -150], [236, 58], [298, 263], [439, 508], [351, 795],
  [109, 753], [-188, 650], [-121, 398],
], .044)

const lessons = [
  'throttle', 'steer', 'brake', 'nitro', 'drift', 'pad',
  'turbo', 'bale', 'tyre', 'oil', 'shield', 'magnet', 'gear', 'reset', 'camera',
] as const
export type TrainingLesson = typeof lessons[number]

// Metres from the start line. The same stations drive the roadside signs,
// teaching prompts and physical pickup rows.
const stations = [0, 110, 280, 565, 1050, 1290, 1490, 1790, 2090, 2390, 2690, 2990, 3320, 3540, 3720]
export const trainingGates = lessons.map((lesson, i) => ({ lesson, distance: stations[i] }))

export const trainingRows: PracticeRow[] = []
for (const { lesson, distance } of trainingGates) {
  switch (lesson) {
    case 'pad':
      trainingRows.push({ distance: distance + 100, prize: 'pad' })
      break
    case 'turbo': case 'bale': case 'tyre': case 'oil': case 'shield': case 'magnet':
      trainingRows.push({ distance: distance + 50, prize: lesson })
      // A fresh Turbo waits on the far side to demonstrate the magnet's pull.
      if (lesson === 'magnet') trainingRows.push({ distance: distance + 300, prize: 'turbo', bonus: true })
  }
}
