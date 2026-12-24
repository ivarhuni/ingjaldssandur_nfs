import { tr } from './i18n'

/** A place as it is said: 3. sæti, 3rd place. */
export function placeName(place:number) {
  const ending = place >= 11 && place <= 13 ? 'th' : (['th','st','nd','rd'][place % 10] ?? 'th')
  return tr(place+ending+' place', place+'. sæti')
}

export function raceNumber(seat:number) {
  return '#'+String(seat+1).padStart(2,'0')
}
