import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { cupLabel, homeIds, homeMenu, homeMove, homeRing, homeStart, homeTier, seasonFirst, storyLabel, type HomeFacts } from '../src/menu-home'

const facts: HomeFacts = {cupName: 'Vorblóms Bikarinn', wins: 3, circuits: 11, laps: 3, stickers: 4, chapters: 10, assist: false}
const moves = ['up', 'down', 'left', 'right'] as const
const acts = (html: string) => [...html.matchAll(/data-act="([a-z-]+)"/g)].map(match => match[1])

// Home as it is drawn on an ordinary day and on one in December before Christmas is over: the wide card of the season
// stands between the two, and everything below must hold on both.
const days = [['5 January', new Date(2027, 0, 5), []], ['24 December', new Date(2026, 11, 24), ['jol']]] as const
const drawn = (day: Date) => homeMenu(facts, day)

test('the drive home for Christmas stands on Home from 1 to 26 December, and only then', () => {
  const start = (year: number, month: number, day: number, hour = 12) => {
    const html = drawn(new Date(year, month - 1, day, hour))
    // The adventures of Aron and Afi are the first thing on every day, and the focus begins there.
    assert.deepEqual([acts(html)[0], homeStart()], ['story', 'story'])
    assert.equal(acts(html)[1] === 'mission-jol', html.includes('hero-first'))
    return homeMove(homeStart(), 'down')
  }
  assert.equal(start(2026, 11, 30, 23), 'cup')
  assert.equal(start(2026, 12, 1, 0), 'jol')
  assert.equal(start(2026, 12, 24), 'jol')
  assert.equal(start(2026, 12, 26, 23), 'jol')
  assert.equal(start(2026, 12, 27, 0), 'cup')
  assert.equal(start(2027, 1, 5), 'cup')
  assert.equal(start(2027, 12, 1), 'jol')
  assert.equal(seasonFirst(new Date(2026, 11, 26)), 'jol')
  assert.equal(seasonFirst(new Date(2026, 11, 27)), undefined)
})

test('a Home left open over the last night follows what it shows until it is drawn again', () => {
  drawn(new Date(2026, 11, 26, 23, 59))
  assert.equal(homeMove('story', 'down'), 'jol')
  drawn(new Date(2026, 11, 27, 0, 1))
  assert.equal(homeMove('story', 'down'), 'cup')
  assert.equal(homeMove('jol', 'down'), 'story')
})

test('the browser checks expect the Home that was drawn, whatever the clock says when they ask', async t => {
  const script = '../scripts/home-first.mjs', { homeOn, homeShown, watchHome } = await import(script)
  for (const day of [new Date(2026, 10, 30, 23), new Date(2026, 11, 1), new Date(2026, 11, 26, 23, 59), new Date(2026, 11, 27), new Date(2027, 0, 5)]) {
    assert.deepEqual(homeOn(day).homeDoors, acts(drawn(day)), day.toString())
    assert.deepEqual([homeOn(day).firstHome, homeOn(day).firstCard], [homeStart(), acts(drawn(day))[0]])
  }
  // A page with a clock of its own, and a Home that is drawn anew at the end of the last night.
  let home: object | undefined, changed = () => {}
  const mine = { window: {}, document: { querySelector: () => home }, MutationObserver: class { constructor(look: () => void) { changed = look } observe() {} } }
  const was = Object.keys(mine).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
  t.after(() => { for (const [name, old] of was) if (old) Object.defineProperty(globalThis, name, old); else Reflect.deleteProperty(globalThis, name) })
  for (const [name, value] of Object.entries(mine)) Object.defineProperty(globalThis, name, { configurable: true, value })
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 23, 59, 58) })
  const page = { addInitScript: async () => {}, evaluate: async (run: () => unknown) => run() }, draw = () => { home = {}; changed() }
  await watchHome(page)
  await assert.rejects(homeShown(page), /no Home/)
  draw()
  assert.equal((await homeShown(page)).homeDoors[1], 'mission-jol')
  t.mock.timers.tick(4000)
  changed()
  assert.equal((await homeShown(page)).homeDoors[1], 'mission-jol', 'the same Home still stands there after midnight')
  draw()
  assert.equal((await homeShown(page)).homeDoors[1], 'cup')
})

for (const [date, day, first] of days) test('home is the two cards, then the five rows, in that document order: ' + date, () => {
  assert.deepEqual(homeTier, ['race', 'roam', 'garage', 'events', 'settings'])
  const html = drawn(day)
  assert.deepEqual(acts(html), ['story', ...first.map(id => 'mission-' + id), 'cup', 'race', 'roam', 'garage', 'events', 'settings'])
  assert.deepEqual([...html.matchAll(/data-home="([a-z-]+)"/g)].map(match => match[1]), ['story', ...first, ...acts(html).slice(1 + first.length)])
  assert.equal([...html.matchAll(/class="action hero /g)].length, 2 + first.length)
  assert.equal([...html.matchAll(/class="action tier"/g)].length, 5)
  // One slab glides over the whole list; the cards carry no chevron.
  assert.match(html, /<nav class="menu home-menu" data-slab/)
  assert.equal([...homeMenu({...facts, chevron: '<svg class="chev"></svg>'}, day).matchAll(/class="chev"/g)].length, 5)
})

test('progress shows as things: a trophy per circuit and a sticker per chapter', () => {
  const html = homeMenu(facts)
  const [story, rest] = html.split('hero-cup')
  const cup = rest.split('class="action tier"')[0]
  assert.equal([...cup.matchAll(/<i class="got">/g)].length, 3)
  assert.equal([...cup.matchAll(/<i( class="got")?><svg viewBox="0 0 12 12">/g)].length, 11)
  assert.equal([...story.matchAll(/<i class="got">/g)].length, 4)
  assert.equal([...story.matchAll(/<i( class="got")?><svg viewBox="0 0 12 12"/g)].length, 10)
})

test('the cup line comes from the cup laps, and a saved cup becomes a chip', () => {
  setLanguage('is')
  assert.match(homeMenu({...facts, laps: 4}), /3 brautir · 4 hringir/)
  const saved = homeMenu({...facts, saved: {round: 2, track: 'Sæbólsvík'}})
  assert.match(saved, /class="hero-chip">Halda áfram · 2\/3 · Sæbólsvík</)
  assert.doesNotMatch(saved, /3 brautir/)
  assert.match(saved, /aria-label="Vorblóms Bikarinn · Unnar brautir 3 \/ 11 · Halda áfram í umferð 2 \/ 3 · Sæbólsvík"/)
})

test('the accessible names carry the progress in words, assisted wins included', () => {
  setLanguage('is')
  assert.equal(cupLabel(facts), 'Vorblóms Bikarinn · Unnar brautir 3 / 11')
  assert.equal(cupLabel({...facts, assist: true}), 'Vorblóms Bikarinn · Sigrar með aðstoð 3 / 11')
  assert.equal(storyLabel(facts), 'Ævintýri Arons & Afa · Límmiðar 4 / 10')
  assert.match(homeMenu({...facts, assist: true}), /class="assist-label">Aðstoð</)
  assert.doesNotMatch(homeMenu(facts), /assist-label/)
  setLanguage('en')
  assert.equal(cupLabel({...facts, assist: true}), 'Vorblóms Bikarinn · Assisted circuits won 3 / 11')
  assert.equal(storyLabel(facts), 'Aron & Afi’s Adventures · Stickers 4 / 10')
})

test('row labels follow the language', () => {
  setLanguage('en')
  const en = homeMenu(facts)
  for (const word of ['Quick race', 'Free Roam', '>Garage<', 'More modes', 'Settings', '3 tracks · 3 laps', 'Aron &amp; Afi’s Adventures']) assert.ok(en.includes(word), word)
  setLanguage('is')
  const is = homeMenu(facts)
  for (const word of ['Hraðkeppni', 'Frjáls akstur', '>Hlaða<', 'Fleiri leikir', 'Stillingar', '>Ævintýri Arons &amp; Afa<', 'Aðalvalmynd']) assert.ok(is.includes(word), word)
})

for (const [date, day, first] of days) test('every control on home is reached from the first card with the direction keys alone: ' + date, () => {
  drawn(day)
  assert.equal(homeStart(), 'story')
  const seen = new Set<string>([homeStart()]), queue: string[] = [homeStart()]
  while (queue.length) {
    const from = queue.shift()!
    for (const a of moves) {
      const to = homeMove(from, a)
      if (!seen.has(to)) { seen.add(to); queue.push(to) }
    }
  }
  assert.deepEqual([...seen].sort(), [...homeIds()].sort())
  assert.deepEqual([...homeIds()].sort(), [...first, 'cup', 'driver', 'events', 'garage', 'language', 'mute', 'race', 'roam', 'settings', 'story', 'track', 'vehicle'].sort())
})

for (const [date, day, first] of days) test('Up and Down go round one ring, and Up undoes Down: ' + date, () => {
  drawn(day)
  assert.deepEqual(homeRing(), ['language', 'story', ...first, 'cup', 'race', 'roam', 'garage', 'events', 'settings', 'driver'])
  let at = 'story'
  const order = [at]
  for (let i = 0; i < homeRing().length; i++) { at = homeMove(at, 'down'); order.push(at) }
  assert.deepEqual(order, ['story', ...first, 'cup', 'race', 'roam', 'garage', 'events', 'settings', 'driver', 'language', 'story'])
  for (const id of homeRing()) assert.equal(homeMove(homeMove(id, 'down'), 'up'), id)
})

for (const [date, day, first] of days) test('Left and Right walk the header and the footer and stop at their ends; on the list they move nothing: ' + date, () => {
  drawn(day)
  assert.equal(homeMove('language', 'right'), 'mute')
  assert.equal(homeMove('mute', 'right'), 'mute')
  assert.equal(homeMove('mute', 'left'), 'language')
  assert.equal(homeMove('language', 'left'), 'language')
  assert.equal(homeMove('driver', 'right'), 'track')
  assert.equal(homeMove('track', 'right'), 'vehicle')
  assert.equal(homeMove('vehicle', 'right'), 'vehicle')
  assert.equal(homeMove('vehicle', 'left'), 'track')
  assert.equal(homeMove('driver', 'left'), 'driver')
  for (const id of [...first, 'cup', 'story', ...homeTier]) for (const a of ['left', 'right'] as const) assert.equal(homeMove(id, a), id)
})

for (const [date, day] of days) test('the gaps in the ring are filled: mute, track and vehicle rejoin it: ' + date, () => {
  drawn(day)
  assert.equal(homeMove('mute', 'down'), homeStart())
  assert.equal(homeMove('mute', 'up'), 'driver')
  for (const id of ['track', 'vehicle']) {
    assert.equal(homeMove(id, 'up'), 'settings')
    assert.equal(homeMove(id, 'down'), 'language')
  }
  // Focus outside the ring (the car's own button, nothing) starts at the first card.
  for (const a of moves) assert.equal(homeMove('', a), homeStart())
})
