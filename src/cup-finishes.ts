import { BestBook, type Store } from './best-book'
import type { Cup } from './cup'
import { cupRoutes } from './cup-routes'
import { cupSlot } from './cup-saves'

// What a finished Cup gave: the place and the points, for each cup and for one
// player and for two. Up to 1.7.0 the game kept only that some Cup had been
// finished, not which one or how, so nothing is made up for those.
export const finishesKey = 'sandur.cups.v1'
export interface CupFinish { readonly place: number, readonly points: number }

function valid(id: string, row: unknown) {
  const { place, points } = (row ?? {}) as Partial<CupFinish>
  return /^[12]\/[a-z0-9-]{1,40}$/.test(id) && Number.isInteger(place) && place! >= 1 && place! <= 24 &&
    Number.isInteger(points) && points! >= 0 && points! <= 1000
}

export class CupFinishes {
  private readonly book: BestBook<CupFinish>
  constructor(store?: () => Store) {
    this.book = new BestBook<CupFinish>(finishesKey, valid, (a, b) => a.place < b.place || a.place === b.place && a.points > b.points, store)
  }

  /** cup: the id of one of the eight, or 'custom' for the family's own rounds. */
  of(cup: string, two: boolean) { return this.book.get((two ? '2/' : '1/') + cup) }
  /** The eight, in the order of the list. */
  all(two: boolean) { return cupRoutes.map(({ id }) => ({ id, finish: this.of(id, two) })) }

  /** The best of the seats on the sofa. A round that is driven again after the last one counts too, and the better result stays. */
  record(cup: Cup) {
    if (!cup.complete) return
    const { place, points } = cup.standings.find(row => row.player)!
    this.book.put([[(cup.secondCar ? '2/' : '1/') + cupSlot(cup.route), { place, points }]])
  }
}
