import assert from 'node:assert/strict'
import test from 'node:test'
import type { Object3D } from 'three'
import type { CourseCard } from '../src/course-cards'
import { circuitCards, courseGenerations } from '../src/family-circuits'

// Race two incomplete cards before any feature module loads: Brekka with
// its first ramp renamed, which the bell relay and the badge read, and Háls
// without the drift kite's last anchor. This file runs in its own process.
const raced = circuitCards as Record<string, CourseCard>
const brekka = courseGenerations.brekka.v4, hals = courseGenerations.hals.v4
raced.brekka = {...brekka, pieces: brekka.pieces.map(p => p.id === 'brekka.jump-1' ? {...p, id: 'brekka.river-jump'} : p)}
const {'kite.end': _end, ...anchors} = hals.anchors
raced.hals = {...hals, anchors}

const names = (root: Object3D) => {
  const found: string[] = []
  root.traverse(node => { if (node.name) found.push(node.name) })
  return found
}

test('an incomplete card loads every module and races without the features it cannot hold', async () => {
  await import('../src/stage')
  const [{Race}, {raceFestival}, {racingTracks}, {cars, makeTune}, cards, {flightPrizes, silkJump}] = await Promise.all([
    import('../src/race'), import('../src/race-festival'), import('../src/tracks'), import('../src/cars'),
    import('../src/course-cards'), import('../src/flight-prizes'),
  ])
  const car = cars[0], tune = makeTune(car)
  const at = (id: string) => racingTracks.find(t => t.id === id)!
  assert.equal(cards.featureReady('brekka.bell'), false)
  assert.equal(cards.featureReady('hals.kite'), false)
  assert.equal(cards.featureReady('brekka.kites'), true)
  assert.equal(cards.featureReady('hals.balloons'), true)
  assert.ok(Number.isNaN(cards.featureAnchor('hals.kite', 'kite.end')))
  assert.equal(cards.featureLink('brekka.bell', 'bell.ramp'), undefined)

  const bell = new Race(at('brekka'), car, tune, false, 'rookie')
  assert.equal(bell.bell, undefined)
  assert.equal(new Race(at('hals'), car, tune, false, 'rookie').driftKite, undefined)
  assert.ok(new Race(at('villingadalur'), car, tune, false, 'rookie').tern)
  const fair = names(raceFestival(at('brekka'), 'day', () => 0)!.root)
  assert.ok(fair.includes('Brekka · sheep kite'))
  assert.ok(!fair.includes('Brekka · bell relay'))
  assert.ok(names(raceFestival(at('hals'), 'day', () => 0)!.root).includes('Háls · balloon ascent'))
  // No badge string over a ramp the card no longer names; the silk ramp stays.
  assert.deepEqual(flightPrizes(at('brekka')), [])
  assert.ok(silkJump(at('brekka')))
  // Through the renamed ramp and past the bell's gate.
  const gas = {steer: 0, throttle: 1, brake: 0, clutch: 0, reset: false, boost: true, handbrake: false, shiftDown: false, shiftUp: false}
  while (bell.racers[0].distance < 700 && bell.time < 90) bell.step(1 / 120, gas)
  assert.ok(bell.racers[0].distance >= 700)
})
