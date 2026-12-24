import { awardBoard, gridPlaces, placeCup, placesBefore } from './award-show'
import { carPicture, type Dress } from './car-shots'
import { cupRouteName } from './cup-routes'
import { raceOrder, type Cup, type CupStanding } from './cup'
import { driverPortrait } from './driver-art'
import { finishPair, type DriverPair } from './finish-pair'
import type { Handicap } from './handicap'
import { handicapBadge } from './handicap-view'
import { tr } from './i18n'
import { clock } from './profile'
import type { Race } from './race'
import { placeName } from './place-name'
import { others } from './race-results'
import './split-results.css'

// All substitutions here are text nodes. Keep seat identity even when two
// drivers have chosen the same name, model or paint.
const text = (value:string) => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function splitResults(race:Race, series:Cup|undefined, rows:CupStanding[]|undefined,
  drivers:DriverPair, salute=false, handicaps:readonly Handicap[]=[], dresses:readonly Dress[]=[]):string {
  const order = raceOrder(race.racers)
  const standings = series ? rows ?? series.standings : undefined
  const time = (seat:number) => {
    const { finished, distance } = race.racers[seat]
    if (finished !== null) return clock(finished)
    const left = Math.max(0, Math.ceil(race.track.length * race.track.laps - distance))
    return left + tr(' m left',' m eftir')
  }
  // The one who came home first cannot stop showing off (src/portrait-life.ts).
  const ahead = order.find(r => r.seat < 2)?.seat
  const players = drivers.map(({id,name},seat) => {
    const place = order.findIndex(r => r.seat === seat) + 1
    const cup = standings?.find(row => row.seat === seat)
    return `<article class="split-result-player" data-seat="${seat}">
      <i class="split-result-face"${ahead===seat?' data-star="'+id+'"':''} aria-hidden="true">${driverPortrait(id)}</i>${placeCup(cup?.place ?? place)}${carPicture(race.racers[seat].car,dresses[seat])}
      <h3><b>P${seat+1}</b><bdi>${text(name)}</bdi>${handicapBadge(handicaps[seat])}<small>${text(race.racers[seat].car.model)}</small></h3>
      <div class="split-finish"><strong>${placeName(place)}</strong><span>${time(seat)}</span></div>
      ${cup ? `<div class="split-points"><span>${tr('Cup','Bikar')} · ${placeName(cup.place)}</span>
        <span>+${cup.earned}</span><strong>${cup.points} ${tr('pts','stig')}</strong></div>` : ''}
    </article>`
  }).join('')

  // The two summaries stay in controller order. The board follows the
  // recorded Cup order (including countback) or the current race order.
  const rest = others(race.racers.map(r => r.car), race.crew)
  const from = standings ? placesBefore(standings,2) : gridPlaces(order.map(({seat}) => seat),2)
  const field = (standings ?? order).map(({seat},index) => {
    const cup = standings?.[index], { car } = race.racers[seat]
    return {
      seat, car, model:text(car.model), from:from[index],
      ...seat < 2 ? { player:seat, dress:dresses[seat], name:`<bdi>${text(drivers[seat].name)}</bdi>` } : { ...rest[seat], name:text(rest[seat].name) },
      ...cup ? { points:{ total:cup.points, earned:cup.earned, unit:tr('pts','stig') } } : { time:time(seat) },
    }
  })
  const title = !series ? tr('Race results','Úrslit') : series.complete
    ? tr('Final standings','Lokastaða') : tr('Cup standings','Staðan í bikarnum')
  const round = series ? tr('Round ','Umferð ') + series.round + '/' + series.route.length : ''
  return `<header class="split-heading"${salute?' data-salute':''}>
    <div>${series ? cupRouteName(series.route) : tr('Quick race','Hraðkeppni')} · ${text(race.track.name)}${race.assisted ? tr(' · Assisted',' · Með aðstoð') : ''}</div>
    <h2>${tr('Well driven!','Vel ekið!')}${finishPair(drivers)}</h2>
  </header>
  <div class="split-result-players">${players}</div>
  ${awardBoard(field,round ? title+' · '+round : title)}`
}
