import { write } from '../../party/album'

// The sweater that was made, and which yoke it has; and the yoke that was chosen
// for one that is not finished, for whoever leaves in the middle and comes back.
const key = 'sandur.lopapeysa.v1'
type Slot = Pick<Storage, 'getItem' | 'setItem'>
type Yoke = 0 | 1 | 2
interface Kept { yoke?: Yoke; chosen?: Yoke }
const slot = (): Slot | undefined => { try { return typeof window === 'undefined' ? undefined : window.localStorage } catch { return undefined } }
const yoke = (v: unknown): Yoke | undefined => v === 0 || v === 1 || v === 2 ? v : undefined
export function readSweater(store: Slot | undefined = slot()): Kept {
  try {
    const kept = JSON.parse(store?.getItem(key) ?? 'null') as { v?: number; yoke?: unknown; chosen?: unknown } | null
    return kept?.v === 1 ? { yoke: yoke(kept.yoke), chosen: yoke(kept.chosen) } : {}
  } catch { return {} }
}
export function keepSweater(more: Kept, store: Slot | undefined = slot()) { try { if (store) write(store, key, JSON.stringify({ v: 1, ...readSweater(store), ...more })) } catch { /* Play goes on without a store. */ } }
