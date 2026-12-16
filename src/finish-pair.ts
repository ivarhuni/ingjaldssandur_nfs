import { driverPortrait } from './driver-art'
import type { Driver } from './driver-roster'
import './finish-pair.css'

type Face = Pick<Driver,'id'|'name'>
export type DriverPair = readonly [Face,Face]

// Keep controller order, including when the bottom driver wins. The same
// flag travels from the waiting half to the standings when both are home.
export function finishPair(drivers:DriverPair) {
  return `<span class="finish-pair" aria-hidden="true">${drivers.map(({id},seat) =>
    `<i class="finish-face" data-seat="${seat}" data-face-${seat}>${driverPortrait(id)}</i>`
  ).join('')}</span>`
}
