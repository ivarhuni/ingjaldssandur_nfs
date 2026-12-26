import { write } from '../../party/album'
import type { MissionBook } from '../save'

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
/** The digger knows that it was finished, though the book of the missions had no room for it then. Before the cards are made the book hears of it. */
export function tellBook(book: Pick<MissionBook, 'done' | 'finish'>, store = slot()) { if (!book.done('grafa') && readKept(store).done) book.finish('grafa', 3) }
export function writeKept(kept: Kept, store = slot()) { try { if (store) write(store, key, JSON.stringify(kept)) } catch { /* It stays for this visit. */ } }
