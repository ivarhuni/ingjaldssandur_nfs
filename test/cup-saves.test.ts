import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { Cup, cupKey, defaultCup, splitCupKey } from '../src/cup'
import { cupRoutes } from '../src/cup-routes'
import { cupSaves, laterCupSuffix, readCupSave, replacedCup, writeCupSave } from '../src/cup-saves'
import type { Track } from '../src/types'

function storage() {
  const entries = new Map<string, string>()
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
}

const [first, second] = cupRoutes.map(route => route.tracks)
const custom = defaultCup().reverse()
const otherCustom = [custom[1], custom[0], custom[2]]

function finish(cup: Cup) {
  const track = cup.raceTrack
  const racers = [cup.player, ...cup.rivals].map((car, seat) => ({
    car, distance:track.length * track.laps, finished:180 + seat,
  }))
  cup.record({ track, player:racers[0], racers })
  const data = cup.checkpoint()
  assert.ok(data !== undefined)
  return data
}

function start(store: ReturnType<typeof storage>, tracks: readonly Track[], split = false) {
  const cup = new Cup(cars[0], tracks, 'club', false, split ? cars[1] : undefined, split ? 'joi' : undefined)
  writeCupSave(store, cup, finish(cup))
  return cup
}

test('all eight presets and one custom Cup resume independently in both modes', () => {
  const store = storage()
  const all = [...cupRoutes.map(route => route.tracks), custom]
  for (const split of [false, true]) {
    for (const route of all) {
      const cup = start(store, route, split)
      assert.equal(store.getItem(split ? splitCupKey : cupKey), cup.serialize())
      assert.equal(readCupSave(store, split, 'rookie')?.serialize(), cup.serialize())
    }
  }
  for (const split of [false, true]) {
    for (const route of all) {
      const cup = readCupSave(store, split, 'rookie', route)!
      assert.deepEqual(cup.route, route)
      assert.equal(cup.secondDriver, split ? 'joi' : undefined)
      assert.equal(cup.level, 'club')
      assert.equal(cup.round, 2)
      writeCupSave(store, cup, finish(cup))
      assert.equal(readCupSave(store, split, 'rookie', route)?.round, 3)
    }
  }
})

test('legacy data stays byte-for-byte intact until another Cup scores, then moves to its own slot', () => {
  const store = storage()
  const field = ['cx30', 'volvo', 'massey', 'cx3']
  const legacy = JSON.stringify({ version:1, route:first.map(t => t.id), field, results:[field], retries:2 })
  store.setItem(cupKey, legacy)
  const saved = readCupSave(store, false, 'club', first)!
  assert.equal(saved.size, 4)
  assert.equal(saved.level, 'club')
  assert.equal(readCupSave(store, false, 'club', second), undefined)
  const cup = new Cup(cars[0], second)
  cup.retry()
  assert.equal(cup.checkpoint(), undefined)
  assert.deepEqual([...store.entries], [[cupKey, legacy]])
  writeCupSave(store, cup, finish(cup))
  assert.ok([...store.entries.values()].includes(legacy))
  assert.equal(readCupSave(store, false, 'club', first)?.serialize(), saved.serialize())
  assert.equal(readCupSave(store, false, 'club')?.serialize(), cup.serialize())
})

test('finishing a resumed Cup clears its earlier copy without hiding the other mode or another route', () => {
  const store = storage()
  const split = start(store, first, true)
  start(store, first)
  const other = start(store, second)
  const resumed = readCupSave(store, false, 'rookie', first)!
  writeCupSave(store, resumed, finish(resumed))
  assert.ok(resumed.next())
  const clear = finish(resumed)
  assert.equal(clear, null)
  writeCupSave(store, resumed, clear)
  assert.equal(readCupSave(store, false, 'rookie'), undefined)
  assert.equal(readCupSave(store, false, 'rookie', first), undefined)
  assert.equal(readCupSave(store, false, 'rookie', second)?.serialize(), other.serialize())
  assert.equal(readCupSave(store, true, 'rookie', first)?.serialize(), split.serialize())
})

test('the custom slot follows the last scored custom route and clears without touching the latest preset', () => {
  const store = storage()
  const old = start(store, custom)
  start(store, first)
  assert.equal(readCupSave(store, false, 'rookie', otherCustom)?.serialize(), old.serialize())
  const current = start(store, otherCustom)
  const latest = start(store, second)
  writeCupSave(store, old, null)
  assert.equal(readCupSave(store, false, 'rookie', custom)?.serialize(), current.serialize())
  current.retry()
  assert.equal(current.checkpoint(), null)
  writeCupSave(store, current, null)
  assert.equal(readCupSave(store, false, 'rookie', custom), undefined)
  assert.equal(readCupSave(store, false, 'rookie')?.serialize(), latest.serialize())
})

test('an invalid, misplaced or wrong-mode save never appears as the selected Cup', () => {
  const store = storage()
  const solo = start(store, first)
  const pair = start(store, first, true)
  start(store, second)
  const archive = [...store.entries.keys()].find(k => k !== cupKey && k !== splitCupKey)!
  store.setItem(splitCupKey, solo.serialize()!)
  assert.equal(readCupSave(store, true, 'rookie', first), undefined)
  for (const wrong of ['broken', pair.serialize()!, store.getItem(cupKey)!]) {
    store.setItem(archive, wrong)
    assert.equal(readCupSave(store, false, 'rookie', first), undefined)
  }
})

test('failure to archive or replace preserves both checkpoints, including after a first-round retry', () => {
  for (const failLatest of [false, true]) {
    const store = storage()
    const original = start(store, first)
    const latest = start(store, second)
    const attempt = new Cup(cars[1], first)
    const full = { ...store, setItem(key: string, data: string) {
      if ((key === cupKey) === failLatest) throw new Error('full')
      store.setItem(key, data)
    } }
    assert.throws(() => writeCupSave(full, attempt, finish(attempt)), /full/)
    attempt.retry()
    assert.equal(attempt.checkpoint(), null)
    writeCupSave(store, attempt, null)
    assert.equal(readCupSave(store, false, 'rookie', first)?.serialize(), original.serialize())
    assert.equal(readCupSave(store, false, 'rookie')?.serialize(), latest.serialize())
    writeCupSave(store, attempt, finish(attempt))
    assert.equal(readCupSave(store, false, 'rookie')?.serialize(), attempt.serialize())
  }
})

test('read and removal errors propagate and a failed clear keeps the latest score available', () => {
  const store = storage()
  const blocked = { ...store, getItem() { throw new Error('blocked') } }
  assert.throws(() => readCupSave(blocked, false, 'rookie'), /blocked/)
  const cup = start(store, first)
  assert.throws(() => writeCupSave(blocked, cup, cup.serialize()!), /blocked/)
  const locked = { ...store, removeItem(key: string) {
    if (key === cupKey) throw new Error('locked')
    store.removeItem(key)
  } }
  const resumed = readCupSave(store, false, 'rookie', first)!
  assert.throws(() => writeCupSave(locked, resumed, null), /locked/)
  assert.equal(readCupSave(store, false, 'rookie', first)?.serialize(), cup.serialize())
})

test('an older split Cup can store a replacement second driver without changing the grid', () => {
  const store = storage()
  const original = start(store, first, true)
  const raw = JSON.parse(original.serialize()!)
  delete raw.secondDriver
  store.setItem(splitCupKey, JSON.stringify(raw))
  const resumed = readCupSave(store, true, 'rookie', first)!
  assert.equal(resumed.secondDriver, undefined)
  resumed.setSecondDriver('aron')
  writeCupSave(store, resumed, finish(resumed))
  const next = readCupSave(store, true, 'rookie', first)!
  assert.equal(next.secondDriver, 'aron')
  assert.deepEqual(next.rivals, original.rivals)
  assert.equal(next.round, 3)
  assert.throws(() => new Cup(cars[0]).setSecondDriver('aron'), RangeError)
})

test('each of the eight says its own save for one and for two, with its own rivals and drivers', () => {
  const store = storage()
  start(store, first)
  start(store, second, true)
  const list = (split: boolean) => cupSaves(store, split, 'rookie').filter(c => c.saved).map(c => [c.id, c.saved!.round, c.saved!.level])
  assert.equal(cupSaves(store, false, 'rookie').length, 8)
  assert.deepEqual(list(false), [[cupRoutes[0].id, 2, 'club']])
  assert.deepEqual(list(true), [[cupRoutes[1].id, 2, 'club']])
})

test('what a new cup would replace is exactly what is gone after its first round', () => {
  const routes = [first, second, custom, otherCustom]
  // Every order in which two cups can have been left, and one that waits beside a newer build's save.
  const pasts = [[], ...routes.map(r => [r]), ...routes.flatMap(a => routes.map(b => [a, b]))]
  for (const split of [false, true]) for (const past of pasts) for (const waits of [undefined, ...routes]) for (const next of routes) {
    const store = storage(), key = split ? splitCupKey : cupKey
    if (waits) {
      const cup = start(storage(), waits, split)
      store.entries.set(key + laterCupSuffix, cup.serialize()!)
    }
    for (const route of past) start(store, route, split)
    const other = start(store, first, !split).serialize()
    const kept = () => [...store.entries].filter(([name]) => name.startsWith(key)).map(([, raw]) => JSON.stringify(JSON.parse(raw).route))
    const seen = readCupSave(store, split, 'club', next), lost = replacedCup(store, split, 'club', next)
    if (lost) assert.equal(lost.serialize(), seen?.serialize())
    const cup = start(store, next, split)
    writeCupSave(store, cup, null)
    const names = JSON.stringify({ past: past.map(r => r.map(t => t.id)), waits: waits?.map(t => t.id), next: next.map(t => t.id) })
    if (lost) assert.ok(!kept().includes(JSON.stringify(lost.route.map(t => t.id))), 'said to be lost and is there: ' + names)
    else if (seen) assert.ok(kept().includes(JSON.stringify(seen.route.map(t => t.id))), 'lost without a word: ' + names)
    assert.equal(readCupSave(store, !split, 'club', first)?.serialize(), other)
  }
})

test('a cup remembers who sat in the first seat, and a name nobody knows costs nothing', () => {
  const store = storage(), cup = new Cup(cars[0], first, 'club', false, cars[1], 'joi', 'aron')
  writeCupSave(store, cup, finish(cup))
  const back = readCupSave(store, true, 'rookie', first)!
  assert.deepEqual([back.firstDriver, back.secondDriver, back.player.id, back.secondCar?.id], ['aron', 'joi', cars[0].id, cars[1].id])
  back.setFirstDriver('eyrun')
  writeCupSave(store, back, back.checkpoint()!)
  assert.equal(readCupSave(store, true, 'rookie', first)?.firstDriver, 'eyrun')
  for (const driver of ['langamma', 7, null, undefined]) {
    const raw = JSON.stringify({ ...JSON.parse(cup.serialize()!), driver })
    const old = Cup.restore(raw, 'rookie', true)
    assert.equal(old?.round, 2)
    assert.equal(old?.firstDriver, undefined)
  }
})
