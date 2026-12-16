import { tr } from './i18n'
import { defaultCup } from './cup'
import { racingTracks } from './tracks'
import type { Track } from './types'

interface CupRoute {
  id: string
  is: string
  en: string
  tracks: readonly Track[]
}

function rounds(first: string, second: string, third: string) {
  return [first, second, third].map(id => {
    const track = racingTracks.find(t => t.id === id)
    if (!track) throw new RangeError('Unknown Cup circuit ' + id)
    return track
  })
}

// In increasing order of the combined heading changes through each round's
// tightest 20 m. Keep this independent of the player's chosen opponent level.
export const cupRoutes: readonly CupRoute[] = [
  { id:'takeoff', is:'Flugtak', en:'Takeoff', tracks:defaultCup() },
  { id:'fair', is:'Vorhátíð', en:'Spring Fair', tracks:rounds('astun', 'vonarland', 'hraun') },
  { id:'shell', is:'Fjöruskel', en:'Seashell', tracks:rounds('saebol', 'saebol-1', 'alfadalur') },
  { id:'bridge', is:'Árbrú', en:'River Bridge', tracks:rounds('brekka', 'hraun', 'hals') },
  { id:'posts', is:'Vegstikur', en:'Road Markers', tracks:rounds('vonarland', 'astun', 'saebol-3') },
  { id:'ruins', is:'Tóftir', en:'Ruins', tracks:rounds('saebol', 'hals', 'villingadalur') },
  { id:'lights', is:'Ljósagangur', en:'Dancing Lights', tracks:rounds('saebol-1', 'airport', 'alfadalur') },
  { id:'peaks', is:'Fjallatindar', en:'Mountain Peaks', tracks:rounds('villingadalur', 'hals', 'saebol-3') },
]

// Both saved Cups and edited rounds already carry their identity in the ordered IDs.
export function cupRouteIndex(route: readonly Track[]): number {
  return cupRoutes.findIndex(({ tracks }) =>
    tracks.length === route.length && tracks.every((track, i) => track.id === route[i].id))
}

export function cupRouteName(route: readonly Track[]) {
  const preset = cupRoutes[cupRouteIndex(route)]
  return preset ? tr(preset.en, preset.is) : tr('Custom cup', 'Eigin bikar')
}
