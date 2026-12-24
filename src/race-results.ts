import { awardBoard, gridPlaces, placesBefore } from './award-show'
import type { Dress } from './car-shots'
import { raceOrder, type CupStanding } from './cup'
import type { DriverId } from './driver-roster'
import { tr } from './i18n'
import { clock } from './profile'
import { markOf, namesOf } from './race-cast'
import type { Car, Racer } from './types'

/** Who drives, and the paint and plate their machine wears on the board. */
export interface Winner { name: string, dress?: Dress }
const you = (): Winner => ({ name: tr('You','Þú') })
// The others come as they left the works, whatever this profile has painted,
// under their own names and with their own second colour.
export function others(cars:readonly Car[], crew:readonly DriverId[]) {
  const names = namesOf(cars.map(car=>({car})),crew)
  return cars.map((car,seat)=>({ name:names[seat], model:names[seat] ? '' : car.model, dress:{ paint:car.paint } as Dress, mark:markOf(car).second }))
}

// The whole field at once. `mark` is the player's Tailwind badge, or nothing.
export function quickStandings(racers:readonly Racer[], mark='', me=you(), crew:readonly DriverId[]=[]) {
  const rest = others(racers.map(r=>r.car),crew)
  const order = raceOrder(racers), from = gridPlaces(order.map(({seat})=>seat))
  return awardBoard(order.map(({racer:{car,finished},seat},i)=>({
    seat, car, model:car.model, from:from[i], ...seat ? rest[seat] : { ...me, player:0, badge:mark },
    // Whoever is still on the way has a place and no time: the place says it all.
    time:finished===null ? '' : clock(finished),
  })), tr('Race results','Úrslit'))
}

export function cupStandings(order:readonly CupStanding[], championBadge:string, mark='', me=you(), crew:readonly DriverId[]=[]) {
  const rest = others([...order].sort((a,b)=>a.seat-b.seat).map(row=>row.car),crew)
  const from = placesBefore(order)
  return awardBoard(order.map(({seat,car,earned,points},i)=>({
    seat, car, model:car.model, from:from[i], ...seat ? rest[seat] : { ...me, player:0 },
    badge:seat===1 ? championBadge : seat===0 ? mark : '',
    points:{ total:points, earned, unit:tr('pts','stig') },
  })), tr('Cup standings','Staðan í bikarnum'))
}
