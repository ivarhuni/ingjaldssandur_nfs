import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { cars } from '../src/cars'
import { drivers } from '../src/driver-roster'
import { driverById } from '../src/drivers'
import { handicapSteps, type Handicap } from '../src/handicap'
import { handicapBadge, handicapControl, handicapNote } from '../src/handicap-view'
import { setLanguage } from '../src/i18n'
import { standingsMarkup } from '../src/network-standings'
import { CircuitHost } from '../src/network-circuit-sim'
import { cupStandings, quickStandings } from '../src/race-results'
import { statCard } from '../src/stat-card'
import { racingTracks } from '../src/tracks'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ?
    { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { splitSetup } = await import('../src/split-setup')
const count = (html: string, part: RegExp) => (html.match(part) ?? []).length
const adjust = (action: string, label: string, value: string) => action + label + value

test('the control fills one star per step, cycles both ways and speaks in both languages', () => {
  for (const [language, word] of [['is', 'Meðbyr'], ['en', 'Tailwind']] as const) {
    setLanguage(language)
    for (const step of handicapSteps) {
      const html = handicapControl('driver-wind', step)
      assert.equal(count(html, /class="wind-star( on)?"/g), 5)
      assert.equal(count(html, /class="wind-star on"/g), step / 10)
      assert.match(html, /data-cycle="true"/)
      assert.deepEqual([...html.matchAll(/data-delta="([^"]+)"/g)].map(m => m[1]), ['-1', '1'])
      const label = html.match(/aria-label="([^"]+)"/)![1]
      assert.ok(label.includes(word) && label.includes((step ? '+' : '') + step + '%') && label.includes(step / 10 + ' / 5'), label)
    }
  }
})

test('the stat card grows a gust on all five bars and is untouched without one', () => {
  setLanguage('is')
  for (const { id } of drivers) {
    const plain = statCard(id)
    assert.equal(statCard(id, 0), plain)
    assert.doesNotMatch(plain, /data-wind|--wind/)
    const boosted = statCard(id, 30)
    assert.match(boosted, /data-wind="30" style="--wind:0\.3"/)
    assert.equal(count(boosted, /class="pip-gust"/g), 5)
    // The driver's own pips never change: the wind is on top of the sheet.
    assert.equal(boosted.replace(' data-wind="30" style="--wind:0.3"', ''), plain)
  }
})

test('a boosted driver wears the badge in every result and a plain one wears nothing', () => {
  const player = { car: cars[0], finished: 61.2, distance: 900 }, rival = { car: cars[1], finished: 62.4, distance: 880 }
  for (const [language, word] of [['is', 'Meðbyr'], ['en', 'Tailwind']] as const) {
    setLanguage(language)
    assert.equal(handicapBadge(), '')
    assert.equal(handicapBadge(0), '')
    const mark = handicapBadge(20)
    assert.match(mark, new RegExp('role="img" aria-label="' + word + ' \\+20%"'))
    const racers = [player, rival] as never
    assert.equal(count(quickStandings(racers, adjust, mark), /wind-badge/g), 1)
    assert.match(quickStandings(racers, adjust, mark), /data-seat="0">[^]*?wind-badge[^]*data-seat="1"/)
    assert.equal(quickStandings(racers, adjust, ''), quickStandings(racers, adjust))
    const order = [{ seat: 1, car: cars[1], earned: 10, points: 10 }, { seat: 0, car: cars[0], earned: 8, points: 8 }] as never
    assert.match(cupStandings(order, '<i>ace</i>', adjust, mark), /ace[^]*data-seat="0">[^]*wind-badge/)
    assert.match(handicapNote(), language === 'is' ? /hvorki met né draugar/ : /No records or ghosts/)
  }
})

test('both seats of the split setup have their own stars and their own gust', () => {
  setLanguage('is')
  const html = splitSetup(driverById('aron'), cars[0], driverById('joi'), cars[1],'side','',[10, 50])
  const seats = html.split('<section class="split-seat"').slice(1)
  assert.deepEqual(seats.map(s => count(s, /class="wind-star on"/g)), [1, 5])
  assert.deepEqual(seats.map(s => s.match(/data-act="(split-wind\d)"/)![1]), ['split-wind1', 'split-wind2'])
  assert.deepEqual(seats.map(s => s.match(/--wind:([\d.]+)/)![1]), ['0.1', '0.5'])
  assert.match(seats[1], /aria-label="Leikmaður 2 · Meðbyr · \+50% · 5 \/ 5"/)
})

test('LAN standings show the step each driver raced with', () => {
  const track = racingTracks[0], steps: Handicap[] = [0, 30]
  const results = new CircuitHost(track, [cars[0], cars[1]], [], 624, steps).snapshot()
  results.done = true
  const players = steps.map((handicap, slot) => ({ slot, name: 'Seat ' + slot, car: cars[slot].id, handicap }))
  const html = standingsMarkup({ players, slot: 0, mode: 'circuit', trackId: track.id, results })
  assert.equal(count(html, /wind-badge/g), 1)
  assert.match(html, /Seat 1<\/b>[^]*?data-wind="30"/)
})
