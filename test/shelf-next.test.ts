import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test from 'node:test'
import { waiting, type MissionCard } from '../src/missions'
import { sagaPath } from '../src/saga-chapters'
import { offered, shelfCards, type ShelfCard, type ShelfState } from '../src/shelf/cards'
import { shelves } from '../src/shelf/list'
import { newer, nextForYou } from '../src/shelf/next'
import { Played, playedKey } from '../src/shelf/played'
import { atlasIds } from '../src/story-atlas'
import { storyBook } from '../src/story-book'
import { neonPlaces } from '../src/neon-save'

const folder = new URL('../src/missions/', import.meta.url)
const missions = (await Promise.all(readdirSync(folder, { withFileTypes: true }).filter(d => d.isDirectory())
  .map(async d => (await import('../src/missions/' + d.name + '/card')).card as MissionCard))).filter(c => !waiting.includes(c.id))
const state = (more: Partial<ShelfState> = {}): ShelfState =>
  ({ completed: [], stamps: [], lit: [], book: { done: () => false, part: () => 0 }, path: sagaPath([], [], []), missions, ...more })
function rows(s: ShelfState, played: string[] = []) {
  const cards = shelfCards(s)
  return nextForYou(cards, offered(cards, s.path), played)
}
const told = (list: ReturnType<typeof rows>) => list.map(row => row.kind + ' ' + row.act)

test('the first evening offers chapter one and two that nobody has played, the newest first', () => {
  const list = rows(state()), cards = shelfCards(state())
  assert.deepEqual(told(list).slice(0, 1), ['next story-0'])
  assert.deepEqual(list.slice(1).map(r => r.kind), ['new', 'new'])
  // A version may bring one adventure only: then the second is from the one before it.
  const newest = cards.flatMap(c => c.shut ? [] : c.since ?? []).sort((a, b) => newer(b, a))
  assert.deepEqual(list.slice(1).map(r => r.card?.since), newest.slice(0, 2), told(list).join())
})

test('what is half done comes first, the one played last before the others', () => {
  const s = state({ halfway: ['quad', 'heli', 'bakery'] })
  assert.deepEqual(told(rows(s, ['atlas-heli', 'atlas-bakery', 'atlas-quad'])).slice(0, 2), ['waits atlas-quad', 'next story-0'])
  assert.deepEqual(told(rows(s, ['atlas-quad', 'atlas-bakery', 'atlas-heli'])).slice(0, 2), ['waits atlas-heli', 'next story-0'])
  // What the trail offers may be the very one that waits: it stands there once.
  const same = rows(state({ checkpoints: { sheep: { step: 1 } } as ShelfState['checkpoints'] }), ['story-0'])
  assert.equal(told(same)[0], 'waits story-0')
  assert.equal(new Set(same.map(r => r.act)).size, 3)
})

test('a lever is offered as itself', () => {
  const list = rows(state({ completed: ['sheep'], path: sagaPath(['sheep'], [], []) }))
  assert.equal(list[0].kind, 'next')
  assert.equal(list[0].act, 'lever-brekka')
  assert.ok(list[0].step && !list[0].card)
  assert.equal(list.length, 3)
})

test('what somebody opened is no longer unplayed, and what is locked is never offered', () => {
  const before = rows(state()), opened = before[1].act
  assert.ok(!rows(state(), [opened]).some(r => r.act === opened))
  const all = shelfCards(state()), shut = all.filter(c => c.shut).map(c => c.act)
  assert.equal(shut.length, 1)
  assert.ok(!nextForYou(all.filter(c => c.shut || c.act === 'story-0'), {}, []).some(r => shut.includes(r.act)))
})

test('when all is done the three that have rested longest come back', () => {
  const s = state({ completed: storyBook.map(c => c.id), stamps: atlasIds, lit: neonPlaces, book: { done: () => true, part: () => 0 },
    path: sagaPath(storyBook.map(c => c.id), atlasIds, neonPlaces) })
  const acts = shelfCards(s).map(c => c.act), played = [...acts].reverse()
  assert.deepEqual(told(rows(s, played)), played.slice(0, 3).map(a => 'again ' + a))
  // Of those no order is known for, an old save of 1.7.0, the shelf's own order counts.
  assert.deepEqual(told(rows(s, [acts[0]])), acts.slice(1, 4).map(a => 'again ' + a))
})

test('only the last two versions are new, and every mission says which one it came with', () => {
  const card = (act: string, since?: string) => ({ act, id: act, done: false, resume: false, shut: false, since }) as ShelfCard
  const cards = [card('a'), card('b', '1.9.0'), card('c', '1.10.0'), card('d', '1.6.1')]
  assert.deepEqual(told(nextForYou(cards, {}, [])), ['new c', 'new b', 'unplayed d'])
  assert.deepEqual(told(nextForYou(cards.slice(0, 1), {}, [])), ['unplayed a'])
  for (const e of shelves.flatMap(s => s.entries)) if (e.kind === 'mission') assert.match(e.since ?? '', /^\d+\.\d+\.\d+$/, e.id)
})

test('the order they were played in is kept, each once, and an old save lends what it knows', () => {
  const entries = new Map<string, string>()
  const store = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value) } }
  const first = new Played(() => store, ['mission-grafa', undefined, 'atlas-heli'])
  assert.deepEqual(first.order, ['mission-grafa', 'atlas-heli'])
  assert.equal(entries.size, 0)
  first.add('story-3')
  first.add('mission-grafa')
  first.add('lever-brekka')
  assert.deepEqual(new Played(() => store, ['atlas-plane']).order, ['atlas-heli', 'story-3', 'mission-grafa'])
  new Played(() => store).add('atlas-six')
  first.add('story-3')
  assert.deepEqual(JSON.parse(entries.get(playedKey)!), ['atlas-heli', 'mission-grafa', 'atlas-six', 'story-3'])
  for (const raw of ['{', 'null', '{}', '7']) {
    entries.set(playedKey, raw)
    assert.deepEqual(new Played(() => store, ['atlas-plane']).order, ['atlas-plane'], raw)
  }
  entries.set(playedKey, JSON.stringify(['atlas-plane', 4, null, '<b>', 'atlas-plane', 'story-1']))
  assert.deepEqual(new Played(() => store).order, ['atlas-plane', 'story-1'])
  const none = new Played(() => { throw new Error('no storage') })
  none.add('story-1')
  assert.deepEqual(none.order, ['story-1'])
})
