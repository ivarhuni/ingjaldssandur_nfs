import { write } from '../../party/album'

/** What stays of the big digger: how many loads are on the heap, and whether it was ever finished. */
export interface Kept { loads: number, done: boolean }
const key = 'sandur.grafa.v1'
type Slot = Pick<Storage, 'getItem' | 'setItem'>
const slot = (): Slot | undefined => { try { return typeof localStorage === 'undefined' ? undefined : localStorage } catch { return undefined } }
export function readKept(store = slot()): Kept {
  try {
    const row = JSON.parse(store?.getItem(key) ?? 'null')
    return { loads: row?.loads === 1 || row?.loads === 2 ? row.loads : 0, done: row?.done === true }
  } catch { return { loads: 0, done: false } }
}
export function writeKept(kept: Kept, store = slot()) { try { if (store) write(store, key, JSON.stringify(kept)) } catch { /* It stays for this visit. */ } }
