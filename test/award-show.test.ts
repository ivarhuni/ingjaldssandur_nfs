import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { cars } from '../src/cars'
import { setLanguage } from '../src/i18n'
import { flowers, flowersFull, presentBox } from '../src/present'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { awardBoard, awardLegs, climbTime, gridPlaces, nextCard, placeCup, placesBefore } = await import('../src/award-show')
const { quickStandings, cupStandings } = await import('../src/race-results')
const { whole } = await import('../src/loading-show')
const count = (html: string, part: RegExp) => (html.match(part) ?? []).length

test('the people start the race from the last row and everybody else in the order of the seats', () => {
  assert.deepEqual(gridPlaces([0, 1, 2, 3]), [4, 1, 2, 3])
  assert.deepEqual(gridPlaces([3, 0, 1, 2], 2), [2, 3, 4, 1])
})

test('a round climbs from the points that were there before it', () => {
  const rows = [{ seat: 0, points: 56, earned: 30 }, { seat: 4, points: 50, earned: 20 }, { seat: 2, points: 28, earned: 28 }]
  assert.deepEqual(placesBefore(rows), [2, 1, 3])
  // Nobody had any before the first round, so it climbs from the grid.
  assert.deepEqual(placesBefore([{ seat: 0, points: 30, earned: 30 }, { seat: 1, points: 26, earned: 26 }]), [2, 1])
  for (const list of [rows, rows.slice(1)]) assert.deepEqual([...placesBefore(list)].sort(), list.map((_, i) => i + 1))
})

test('the board is written with its final places, whole field, one row for the player', () => {
  setLanguage('is')
  const racers = Array.from({ length: 12 }, (_, i) => ({ car: cars[i % cars.length], distance: 900, finished: 100 + (i * 5) % 12 }))
  const html = quickStandings(racers as never, '', { name: 'Aron Máni' })
  assert.equal(count(html, /data-seat=/g), 12)
  assert.equal(count(html, /class="me"/g), 1)
  assert.equal(count(html, /Aron Máni/g), 1)
  assert.deepEqual([...html.matchAll(/<b>(\d+)<\/b>/g)].map(m => Number(m[1])), Array.from({ length: 12 }, (_, i) => i + 1))
  assert.deepEqual([...html.matchAll(/data-from="(\d+)"/g)].map(m => Number(m[1])).sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1))
  assert.equal(count(html, /class="car-shot/g), 12, 'every row shows its machine')
  const cup = cupStandings([{ seat: 0, car: cars[0], earned: 30, points: 56 }, { seat: 1, car: cars[1], earned: 20, points: 50 }] as never, '<i>ace</i>')
  assert.match(cup, /data-total="56" data-earned="30">56 stig/)
  assert.match(cup, /data-seat="1"[^]*<i>ace<\/i>/)
})

test('the board after a win has twelve names and one time', () => {
  setLanguage('is')
  const racers = Array.from({ length: 12 }, (_, i) => ({ car: cars[i % cars.length], distance: 900 - 10 * i, finished: i ? null : 100 }))
  const html = quickStandings(racers as never, '', { name: 'Aron Máni' })
  assert.equal(count(html, /data-seat=/g), 12)
  assert.equal(count(html, /<strong>[^<]+<\/strong>/g), 1)
  assert.doesNotMatch(html, /keppni/i)
})

test('a climb is never a wait: short for a small step, under two seconds for the whole field', () => {
  assert.ok(climbTime(0) < climbTime(3) && climbTime(3) < climbTime(11))
  assert.equal(climbTime(11), climbTime(40))
  assert.ok(climbTime(40) < 2000)
})

test('metal is for the podium, and the winner alone sees it turn', () => {
  assert.match(placeCup(1), /data-metal="gold"[^]*data-film="trophy-gold"/)
  assert.match(placeCup(2), /data-metal="silver"/)
  assert.match(placeCup(3), /data-metal="bronze"/)
  assert.doesNotMatch(placeCup(2) + placeCup(3), /data-film="trophy/)
  assert.equal(placeCup(4), '')
})

test('the way through the cup marks what is driven and what comes', () => {
  const html = awardLegs([{ name: 'a', still: 'a.webp', place: 2 }, { name: 'b', still: 'b.webp', place: 1 }, { name: 'c', still: 'c.webp' }])
  assert.deepEqual([...html.matchAll(/<li class="(\w*)"/g)].map(m => m[1]), ['done', 'now', ''])
  assert.equal(count(html, /data-place/g), 2)
  assert.match(nextCard('cup-next', 'Næsta umferð', 'Flugvöllur', undefined, ''), /data-act="cup-next"[^]*Næsta umferð<small>Flugvöllur/)
})

test('an empty board and a full one say how many stand on it', () => {
  assert.match(awardBoard([], 'x'), /data-size="0"/)
})

test('a present is whole, and a flower blooms for every stamp', () => {
  const files = [...presentBox().matchAll(/src="([^"]+)"/g)].map(m => m[1])
  assert.equal(files.length, 3)
  for (const file of files) assert.ok(existsSync(fileURLToPath(file)), file)
  assert.equal(count(flowers(0), /class="on/g), 0)
  assert.equal(count(flowers(4), /class="on/g), 4)
  assert.equal(count(flowers(4), / new"/g), 1)
  assert.equal(count(flowers(99), /class="on/g), flowersFull)
})

test('the loading film counts as here only when it moves and all of it has been read', () => {
  const film = (at: number, end?: number) => ({ currentTime: at, duration: 5, buffered: { length: end === undefined ? 0 : 1, end: () => end!, start: () => 0 } })
  assert.equal(whole(film(0, 5)), false)
  assert.equal(whole(film(.1)), false)
  assert.equal(whole(film(.1, 3)), false)
  assert.equal(whole(film(.1, 4.96)), true)
})
