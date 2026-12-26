import { write } from './party/album'
import { Cup, cupKey, laterCupSave, splitCupKey } from './cup'
import { cupRouteIndex, cupRoutes } from './cup-routes'
import type { Profile } from './profile'
import type { Track } from './types'

type CupStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** The id of one of the eight cups. All the family's own rounds share one place. */
export const cupSlot = (route: readonly Track[]) => cupRoutes[cupRouteIndex(route)]?.id ?? 'custom'
const slot = cupSlot

// A Cup a newer build saved, which this build cannot read, waits here instead
// of being replaced. The newer build resumes it from this key.
export const laterCupSuffix = '.later'
const sameRoute = (a: Cup, b: Cup) => a.route.every((track, i) => track.id === b.route[i].id)

export function readCupSave(storage: Pick<Storage, 'getItem'>, split: boolean,
    level: Profile['level'], route?: readonly Track[]): Cup | undefined {
  const key = split ? splitCupKey : cupKey
  const latest = Cup.restore(storage.getItem(key), level, split)
  const aside = () => Cup.restore(storage.getItem(key + laterCupSuffix), level, split)
  if (!route) return latest ?? aside()
  const requested = slot(route)
  if (latest && slot(latest.route) === requested) return latest
  const saved = Cup.restore(storage.getItem(key + '.' + requested), level, split)
  if (saved && slot(saved.route) === requested) return saved
  const kept = aside()
  if (kept && slot(kept.route) === requested) return kept
}

/** The save of each of the eight cups for this many players, in the order of the list. */
export const cupSaves = (storage: Pick<Storage, 'getItem'>, split: boolean, level: Profile['level']) =>
  cupRoutes.map(({ id, tracks }) => ({ id, saved: readCupSave(storage, split, level, tracks) }))

/** The save that is lost when a new cup over this route has finished its first round. Every other cup keeps its own. */
export function replacedCup(storage: Pick<Storage, 'getItem'>, split: boolean, level: Profile['level'], route: readonly Track[]): Cup | undefined {
  const saved = readCupSave(storage, split, level, route)
  if (!saved || saved.route.every((track, i) => track.id === route[i].id)) return saved
  // Other rounds of the family's own go too, unless they wait beside a newer build's save: that place is cleared only by the same rounds.
  const key = split ? splitCupKey : cupKey
  return [key, key + '.' + slot(route)].some(name => {
    const there = Cup.restore(storage.getItem(name), level, split)
    return there && slot(there.route) === slot(route)
  }) ? saved : undefined
}

// Cup.checkpoint() marks a first finish as stored before storage accepts it.
// If that write failed, a subsequent retry must leave the older save intact.
const unsaved = new WeakSet<Cup>()

export function writeCupSave(storage: CupStorage, cup: Cup, data: string | null): void {
  if (data !== null && cup.round === 1) unsaved.add(cup)
  if (data === null && unsaved.has(cup)) return
  const split = !!cup.secondCar
  const key = split ? splitCupKey : cupKey
  const raw = storage.getItem(key)
  const latest = Cup.restore(raw, cup.level, split)
  const previous = latest && slot(latest.route)
  const current = slot(cup.route)
  const kept = Cup.restore(storage.getItem(key + laterCupSuffix), cup.level, split)
  if (data === null) {
    if (kept && sameRoute(kept, cup)) storage.removeItem(key + laterCupSuffix)
    // Custom selections share a slot, but only the actual saved route can clear it.
    const saved = previous === current ? latest : Cup.restore(storage.getItem(key + '.' + current), cup.level, split)
    if (!saved || saved.route.some((track, i) => track.id !== cup.route[i].id)) return
    // Remove any older copy before clearing the authoritative latest save.
    // A failed removal leaves the latest checkpoint readable.
    storage.removeItem(key + '.' + current)
    if (previous === current) storage.removeItem(key)
    return
  }

  // Archive the displaced Cup first. If either write fails, the old latest
  // is still authoritative and the incoming Cup's earlier save is untouched.
  if (previous && previous !== current && raw) write(storage, key + '.' + previous, raw)
  if (!latest && laterCupSave(raw)) write(storage, key + laterCupSuffix, raw!)
  write(storage, key, data)
  // A resumed Cup from the waiting key now lives in the latest save.
  if (kept && sameRoute(kept, cup)) storage.removeItem(key + laterCupSuffix)
  unsaved.delete(cup)
}
