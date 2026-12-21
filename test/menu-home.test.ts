import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { cupLabel, homeIds, homeMenu, homeMove, homeRing, homeTier, storyLabel, type HomeFacts } from '../src/menu-home'

const facts: HomeFacts = {cupName: 'Vorblóms Bikarinn', wins: 3, circuits: 11, laps: 3, stickers: 4, chapters: 10, assist: false}
const moves = ['up', 'down', 'left', 'right'] as const
const acts = (html: string) => [...html.matchAll(/data-act="([a-z-]+)"/g)].map(match => match[1])

test('home is the two cards, then the five rows, in that document order', () => {
  assert.deepEqual(homeTier, ['race', 'roam', 'garage', 'events', 'settings'])
  const html = homeMenu(facts)
  assert.deepEqual(acts(html), ['cup', 'story', 'race', 'roam', 'garage', 'events', 'settings'])
  assert.deepEqual([...html.matchAll(/data-home="([a-z-]+)"/g)].map(match => match[1]), acts(html))
  assert.equal([...html.matchAll(/class="action hero /g)].length, 2)
  assert.equal([...html.matchAll(/class="action tier"/g)].length, 5)
  // One slab glides over the whole list; the cards carry no chevron.
  assert.match(html, /<nav class="menu home-menu" data-slab/)
  assert.equal([...homeMenu({...facts, chevron: '<svg class="chev"></svg>'}).matchAll(/class="chev"/g)].length, 5)
})

test('progress shows as things: a trophy per circuit and a sticker per chapter', () => {
  const html = homeMenu(facts)
  const [cup, rest] = html.split('hero-story')
  const story = rest.split('class="action tier"')[0]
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
  assert.equal(storyLabel(facts), 'Saga · Límmiðar 4 / 10')
  assert.match(homeMenu({...facts, assist: true}), /class="assist-label">Aðstoð</)
  assert.doesNotMatch(homeMenu(facts), /assist-label/)
  setLanguage('en')
  assert.equal(cupLabel({...facts, assist: true}), 'Vorblóms Bikarinn · Assisted circuits won 3 / 11')
  assert.equal(storyLabel(facts), 'Story · Stickers 4 / 10')
})

test('row labels follow the language', () => {
  setLanguage('en')
  const en = homeMenu(facts)
  for (const word of ['Quick race', 'Free Roam', '>Garage<', 'More modes', 'Settings', '3 tracks · 3 laps', 'Aron and Jói Afi']) assert.ok(en.includes(word), word)
  setLanguage('is')
  const is = homeMenu(facts)
  for (const word of ['Hraðkeppni', 'Frjáls akstur', '>Hlaða<', 'Fleiri leikleiðir', 'Stillingar', 'Aron og Jói Afi', 'Aðalvalmynd']) assert.ok(is.includes(word), word)
})

test('every control on home is reached from the cup with the direction keys alone', () => {
  const seen = new Set(['cup']), queue = ['cup']
  while (queue.length) {
    const from = queue.shift()!
    for (const a of moves) {
      const to = homeMove(from, a)
      if (!seen.has(to)) { seen.add(to); queue.push(to) }
    }
  }
  assert.deepEqual([...seen].sort(), [...homeIds].sort())
  assert.deepEqual([...homeIds].sort(), ['cup', 'driver', 'events', 'garage', 'language', 'mute', 'race', 'roam', 'settings', 'story', 'track', 'vehicle'])
})

test('Up and Down go round one ring, and Up undoes Down', () => {
  assert.deepEqual(homeRing, ['language', 'cup', 'story', 'race', 'roam', 'garage', 'events', 'settings', 'driver'])
  let at = 'cup'
  const order = [at]
  for (let i = 0; i < homeRing.length; i++) { at = homeMove(at, 'down'); order.push(at) }
  assert.deepEqual(order, ['cup', 'story', 'race', 'roam', 'garage', 'events', 'settings', 'driver', 'language', 'cup'])
  for (const id of homeRing) assert.equal(homeMove(homeMove(id, 'down'), 'up'), id)
})

test('Left and Right walk the header and the footer and stop at their ends; on the list they move nothing', () => {
  assert.equal(homeMove('language', 'right'), 'mute')
  assert.equal(homeMove('mute', 'right'), 'mute')
  assert.equal(homeMove('mute', 'left'), 'language')
  assert.equal(homeMove('language', 'left'), 'language')
  assert.equal(homeMove('driver', 'right'), 'track')
  assert.equal(homeMove('track', 'right'), 'vehicle')
  assert.equal(homeMove('vehicle', 'right'), 'vehicle')
  assert.equal(homeMove('vehicle', 'left'), 'track')
  assert.equal(homeMove('driver', 'left'), 'driver')
  for (const id of ['cup', 'story', ...homeTier]) for (const a of ['left', 'right'] as const) assert.equal(homeMove(id, a), id)
})

test('the gaps in the ring are filled: mute, track and vehicle rejoin it', () => {
  assert.equal(homeMove('mute', 'down'), 'cup')
  assert.equal(homeMove('mute', 'up'), 'driver')
  for (const id of ['track', 'vehicle']) {
    assert.equal(homeMove(id, 'up'), 'settings')
    assert.equal(homeMove(id, 'down'), 'language')
  }
  // Focus outside the ring (the car's own button, nothing) starts at the cup.
  for (const a of moves) assert.equal(homeMove('', a), 'cup')
})
