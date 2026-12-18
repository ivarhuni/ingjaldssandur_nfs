import assert from 'node:assert/strict'
import test from 'node:test'
import { drivers } from '../src/driver-roster'
import { driverSheets, statKeys } from '../src/driver-stats'
import { setLanguage } from '../src/i18n'
import { pipBar, statCard, tierBadge, tierPhrase } from '../src/stat-card'

const rows = (html: string) => [...html.matchAll(/<li data-stat="([a-z]+)"[^>]*>(.*?)<\/li>/g)]
const lit = (html: string) => (html.match(/class="pip on"/g) ?? []).length
const stars = (html: string) => (html.match(/class="pip-star"/g) ?? []).length
const shapes = { S: 'crown', A: 'star', B: 'diamond', C: 'circle' } as const

test('pip bars light the given count out of five, and only a star bar carries the gold star', () => {
  for (let n = 0; n <= 5; n++) {
    const bar = pipBar(n)
    assert.equal(lit(bar), n)
    assert.equal((bar.match(/class="pip( on)?"/g) ?? []).length, 5)
    assert.equal(stars(bar), 0)
    assert.match(bar, /aria-hidden="true"/)
    assert.doesNotMatch(bar, /<b>|gain|loss/)
  }
  assert.equal(lit(pipBar(6)), 5)
  assert.equal(stars(pipBar(5, 5, true)), 1)
})

test('Aron\'s card shows five full bars, each capped with the gold star', () => {
  setLanguage('is')
  const card = statCard('aron')
  const found = rows(card)
  assert.deepEqual(found.map(m => m[1]), [...statKeys])
  for (const [, , row] of found) {
    assert.equal(lit(row), 5)
    assert.equal(stars(row), 1)
  }
})

test('every other card lights exactly its sheet and has no star', () => {
  for (const { id } of drivers) {
    if (id === 'aron') continue
    const found = rows(statCard(id))
    assert.equal(found.length, 5, id)
    found.forEach(([, key, row]) => {
      assert.equal(lit(row), driverSheets[id].stats[key as typeof statKeys[number]], id + ' ' + key)
      assert.equal(stars(row), 0, id)
    })
  }
})

test('every driver wears the medallion of their tier, with its letter and its own shape', () => {
  for (const { id } of drivers) {
    const { tier } = driverSheets[id]
    const badge = tierBadge(id)
    assert.match(badge, new RegExp('data-tier="' + tier + '"'), id)
    assert.match(badge, new RegExp('data-shape="' + shapes[tier] + '"'), id)
    assert.match(badge, new RegExp('>' + tier + '<'), id)
    assert.match(badge, /aria-hidden="true"/, id)
    // Inside a tile the badge must not become part of the button's name.
    assert.doesNotMatch(badge, /aria-label|<b>|role=/, id)
    assert.match(statCard(id), new RegExp('data-shape="' + shapes[tier] + '"'), id)
  }
})

test('the card speaks Icelandic first and English on request, and is hidden from screen readers', () => {
  setLanguage('is')
  const is = statCard('halli')
  for (const word of ['Flokkur C', 'Hraði', 'Hröðun', 'Grip', 'Nitró', 'Seigla']) assert.ok(is.includes(word), word)
  assert.equal(tierPhrase('aron'), 'Flokkur S')
  setLanguage('en')
  const en = statCard('halli')
  for (const word of ['Tier C', 'Speed', 'Acceleration', 'Grip', 'Nitro', 'Toughness']) assert.ok(en.includes(word), word)
  assert.equal(tierPhrase('joi'), 'Tier S')
  assert.match(en, /^<div class="stat-card"[^>]* aria-hidden="true"/)
  assert.doesNotMatch(en, /\d+ ?(%|km)/)
  // An unknown id falls back to Aron, like the saved driver does.
  assert.equal(statCard('nobody'), statCard('aron'))
})
