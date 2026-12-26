/** Where muck can be. Drawings and flecks have no litres: they are pictures of these. */
export const places = ['floor0', 'floor1', 'corner', 'tool0', 'tool1', 'air', 'bed0', 'bed1', 'wagon', 'field', 'heap'] as const
export type Place = typeof places[number]
export type Balance = Readonly<Record<Place, number>>

/** All of it, in whole millilitres: 7800 litres, half of them for each lorry. */
export const whole = 7_800_000
/** What the last lump in the corner has, and the good heap beside the gate. */
export const cornerHas = 420_000, heapHas = 312_000

const none = (): Record<Place, number> => Object.fromEntries(places.map(p => [p, 0])) as Record<Place, number>
/** Before the first shovel: each half of the floor, and the corner out of the second half. */
export const before = (): Balance => ({ ...none(), floor0: whole / 2, floor1: whole / 2 - cornerHas, corner: cornerHas })
/** After part 1: two full lorries. */
export const loaded = (): Balance => ({ ...none(), bed0: whole / 2, bed1: whole / 2 })
export const tipped = (): Balance => ({ ...none(), wagon: whole - heapHas, heap: heapHas })
export const spread = (): Balance => ({ ...none(), field: whole - heapHas, heap: heapHas })

/** After the shovels: the first half is in the blue bed, all but what the last lump will bring there. That lies in front of the loaders. */
export const shovelled = (): Balance => ({ ...before(), floor0: cornerHas, bed0: whole / 2 - cornerHas })
/** After the loaders: the red bed is full, only the lump is left. */
export const swept = (): Balance => ({ ...none(), corner: cornerHas, bed0: whole / 2 - cornerHas, bed1: whole / 2 })
/** What is where when each of the seven begins, and at the end of the last. Beat n ends with stands[n + 1]. */
export const stands = [before, shovelled, swept, loaded, loaded, tipped, spread, spread] as const
export const same = (a: Balance, b: Balance) => places.every(p => a[p] === b[p])

/** The only one who moves muck. The sum is the same after every tick, or it throws. */
export class Ledger {
  private readonly has = none()
  constructor(at: Balance = before()) { this.set(at) }
  set(at: Balance) { audit(at); for (const p of places) this.has[p] = at[p] }
  of(place: Place) { return this.has[place] }
  /** So much of the muck that belongs there, 0 to 1. */
  share(place: Place, of = whole / 2) { return this.has[place] / of }
  /** Moves up to so many millilitres and says how many it was: never more than there is. */
  move(from: Place, to: Place, ml: number) {
    if (!Number.isFinite(ml)) throw new Error('moka: ' + ml + ' millilitres from ' + from + ' to ' + to)
    const n = Math.min(this.has[from], Math.max(0, Math.round(ml)))
    this.has[from] -= n; this.has[to] += n
    return n
  }
  all(from: Place, to: Place) { return this.move(from, to, this.has[from]) }
  now(): Balance { return { ...this.has } }
  check() { audit(this.has) }
}
function audit(at: Balance) {
  let sum = 0
  for (const p of places) { const n = at[p]; if (!Number.isSafeInteger(n) || n < 0) throw new Error('moka: ' + p + ' has ' + n); sum += n }
  if (sum !== whole) throw new Error('moka: ' + sum + ' of ' + whole + ' millilitres')
}
