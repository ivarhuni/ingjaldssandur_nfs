import { cupRouteName } from './cup-routes'
import { raceOrder, type Cup, type CupStanding } from './cup'
import { finishPair, type DriverPair } from './finish-pair'
import type { Handicap } from './handicap'
import { handicapBadge } from './handicap-view'
import { tr } from './i18n'
import { noOpenRecords } from './open-track-settings'
import { clock } from './profile'
import type { Race } from './race'
import { placeName, raceNumber } from './race-results'
import './split-results.css'

// All substitutions here are text nodes. Keep seat identity even when two
// drivers have chosen the same name, model or paint.
const text = (value:string) => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function splitResults(race:Race, series:Cup|undefined, rows:CupStanding[]|undefined,
  drivers:DriverPair, salute=false, handicaps:readonly Handicap[]=[]):string {
  const order = raceOrder(race.racers)
  const standings = series ? rows ?? series.standings : undefined
  const time = (seat:number) => {
    const { finished, distance } = race.racers[seat]
    if (finished !== null) return clock(finished)
    const left = Math.max(0, Math.ceil(race.track.length * race.track.laps - distance))
    return left + tr(' m left',' m eftir')
  }
  const players = drivers.map(({name},seat) => {
    const place = order.findIndex(r => r.seat === seat) + 1
    const cup = standings?.find(row => row.seat === seat)
    return `<article class="split-result-player" data-seat="${seat}">
      <h3><b>P${seat+1}</b><bdi>${text(name)}</bdi>${handicapBadge(handicaps[seat])}<small>${text(race.racers[seat].car.model)}</small></h3>
      <div class="split-finish"><strong>${placeName(place)}</strong><span>${time(seat)}</span></div>
      ${cup ? `<div class="split-points"><span>${tr('Cup','Bikar')} · ${placeName(cup.place)}</span>
        <span>+${cup.earned}</span><strong>${cup.points} ${tr('pts','stig')}</strong></div>` : ''}
    </article>`
  }).join('')

  // The two summaries stay in controller order. The table follows the
  // recorded Cup order (including countback) or the current race order.
  const field = (standings ?? order).map(({seat},index) => {
    const cup = standings?.[index]
    const driver = seat < 2 ? drivers[seat].name : race.racers[seat].car.model
    return `<tr data-seat="${seat}"><td>${cup?.place ?? index+1}</td>
      <th scope="row"><span>${seat < 2 ? 'P'+(seat+1) : raceNumber(seat)}</span><bdi>${text(driver)}</bdi></th>
      ${cup ? `<td>+${cup.earned}</td><td>${cup.points}</td>` : `<td>${time(seat)}</td>`}
    </tr>`
  }).join('')
  const title = !series ? tr('Race results','Úrslit') : series.complete
    ? tr('Final standings','Lokastaða') : tr('Cup standings','Staðan í bikarnum')
  const round = series ? tr('Round ','Umferð ') + series.round + '/' + series.route.length : ''
  return `<header class="split-heading"${salute?' data-salute':''}>
    <div>${series ? cupRouteName(series.route) : race.track.openSides ? noOpenRecords() : tr('Quick race','Hraðkeppni')} · ${text(race.track.name)}${race.assisted ? tr(' · Assisted',' · Með aðstoð') : ''}</div>
    <h2>${tr('Well driven!','Vel ekið!')}${finishPair(drivers)}</h2>
  </header>
  <div class="split-result-players">${players}</div>
  <table class="split-field">
    <caption><span>${title}</span>${round}</caption>
    <thead><tr><th scope="col" aria-label="${tr('Place','Sæti')}">#</th>
      <th scope="col">${tr('Driver','Ökumaður')}</th>
      ${series ? `<th scope="col">${tr('Round','Umferð')}</th><th scope="col">${tr('Points','Stig')}</th>` :
        `<th scope="col">${tr('Time','Tími')}</th>`}
    </tr></thead>
    <tbody>${field}</tbody>
  </table>`
}
