import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector2 } from 'three'
import { cars, makeTune } from '../src/cars'
import { foldPlan, Sorter } from '../src/herd-fold'
import { Flock, heapOf } from '../src/herd-mind'
import { road624 } from '../src/road-624'
import { fold, sheepWay } from '../src/shepherd-land'
import { flockSize, partCount, ShepherdPlay, shepherdProgress, type Controls } from '../src/shepherd-play'
import { Shrubs } from '../src/shrubs'
import { terrainFor } from '../src/terrain-height'

const idle: Controls = { steer: 0, throttle: 0, brake: 0, handbrake: false, reset: false, clutch: 0, boost: false, shiftUp: false, shiftDown: false }
const gas = { ...idle, throttle: 1 }
const journal = (data: string | null = null) => ({ getItem: () => data, setItem: (_: string, next: string) => { data = next } })
const car = cars[0], land = terrainFor(road624)
const begin = (resume = false, store = journal()) => new ShepherdPlay(resume, land, car, makeTune(car), store)
/** Plays on until something is true, and keeps the house rules while it does. */
function play(p: ShepherdPlay, input: (t: number) => Controls, until: () => boolean, most: number) {
  let t = 0, touch = Infinity
  const at = p.part
  while (t < most && !until() && p.phase !== 'done') {
    p.update(1 / 30, input(t))
    p.cues.length = 0
    p.flock.news.length = 0
    t += 1 / 30
    if (p.part > 1 && p.phase === 'drive') for (const s of p.flock.sheep) if (s.kept < 0) touch = Math.min(touch, Math.hypot(s.x - p.run.x, s.z - p.run.z))
  }
  return { t, touch, from: at }
}

for (const [name, hand] of [['W held', () => gas], ['W held and V every five seconds', (t: number) => ({ ...gas, item: t % 5 < .05 })]] as const) test('a child brings all eighty home, part by part: ' + name, () => {
  const store = journal(), p = begin(false, store)
  assert.equal(p.flock.sheep.length, flockSize)
  const intro = play(p, () => idle, () => p.phase === 'drive', 20)
  console.log('opening', intro.t.toFixed(1))
  let touch = Infinity, total = intro.t
  for (let part = 1; part <= partCount; part++) {
    const r = play(p, hand, () => p.part > part || p.phase === 'outro', 200)
    total += r.t
    touch = Math.min(touch, r.touch)
    console.log('part', part, 'took', r.t.toFixed(0), 's; nearest', r.touch.toFixed(2), 'band', p.flock.middle.n, 'spread', p.flock.middle.r.toFixed(1), 'strays', p.strays, 'honks', p.bus.honks, 'over', p.flock.crossed)
    if (part < partCount) assert.equal(p.part, part + 1, 'part ' + part + ' never ended')
    if (part === 4) assert.equal(p.flock.crossed, flockSize)
  }
  const song = play(p, () => gas, () => !!p.film && p.film.t >= p.film.long, 20)
  total += song.t
  console.log('all in', total.toFixed(0), 's; nearest to the quad', touch.toFixed(2))
  assert.equal(p.phase, 'outro')
  assert.equal(p.safe, flockSize)
  assert.equal(p.strays <= 1, true, p.strays + ' ran off')
  assert.ok(total < 300, 'it took ' + total)
  assert.ok(touch > .9, 'the quad came within ' + touch)
  assert.deepEqual(shepherdProgress(store), { groups: 0, completed: true })
  for (const s of p.flock.sheep) assert.ok(Math.hypot(s.x - fold.x, s.z - fold.z) < foldPlan.inner, 'one stands outside the ring')
  p.advance()
  p.advance()
  assert.equal(p.phase, 'done')
})

test('one that runs off is fetched, whistled for or not, and only one does', () => {
  for (const item of [false, true]) {
    const p = begin()
    p.skipTo(2)
    let out = 0, longest = 0, t = 0
    while (p.part === 2 && t < 200) {
      p.update(1 / 30, { ...gas, item: item && t % 5 < .05 })
      p.cues.length = 0
      p.flock.news.length = 0
      t += 1 / 30
      out = p.flock.sheep.some(s => s.astray) ? out + 1 / 30 : 0
      longest = Math.max(longest, out)
    }
    console.log(item ? 'whistled' : 'left alone', t.toFixed(0), 's, strays', p.strays, 'away for', longest.toFixed(1))
    assert.equal(p.part, 3)
    assert.ok(p.strays <= 1)
  }
})

test('hands that never touch anything still get there, and wild hands lose nobody', () => {
  const lazy = begin()
  lazy.advance()
  const r = play(lazy, () => idle, () => lazy.part === 3, 420)
  console.log('nobody at the wheel: two parts in', r.t.toFixed(0), 's')
  assert.equal(lazy.part, 3)
  const wild = begin()
  wild.skipTo(2)
  play(wild, t => ({ ...gas, steer: Math.sin(t * 1.7) > 0 ? 1 : -1, boost: Math.sin(t) > .5, item: t % 3 < .1 }), () => wild.part > 2, 90)
  const back = play(wild, () => gas, () => wild.part === 3, 240)
  console.log('after wild hands', back.t.toFixed(0), 's')
  assert.equal(wild.part, 3)
})

test('whatever the one who plays the dog holds down, it stays near them and they still come home', () => {
  for (const [name, stick] of [['up', { throttle: 1 }], ['right', { steer: 1 }]] as const) {
    const p = begin(), took: string[] = []
    p.skipTo(2)
    let far = 0
    for (let part = 2; part <= partCount; part++) {
      let t = 0
      while (p.part === part && p.phase === 'drive' && t < 240) {
        // As in the picture: the lens looks where the quad looks.
        p.update(1 / 30, gas, { ...idle, ...stick }, p.run.yaw)
        p.cues.length = 0
        p.flock.news.length = 0
        t += 1 / 30
        // How far it is beside the way from the quad to the flock.
        const { middle } = p.flock, ex = middle.x - p.run.x, ez = middle.z - p.run.z
        const u = Math.max(0, Math.min(1, ((p.dog.x - p.run.x) * ex + (p.dog.z - p.run.z) * ez) / (ex * ex + ez * ez)))
        if (t > 6 && !p.film) far = Math.max(far, Math.hypot(p.dog.x - p.run.x - ex * u, p.dog.z - p.run.z - ez * u))
      }
      took.push(t.toFixed(0))
      assert.ok(part < partCount ? p.part === part + 1 : p.phase === 'outro', name + ': part ' + part + ' never ended')
    }
    console.log('the dog held', name + ':', took.join(' '), 's; furthest off', far.toFixed(1))
    assert.ok(far < 22, name + ': the dog ran ' + far + ' m away')
  }
})

test('the bus stops by itself, honks once and stands until all eighty are over', () => {
  for (const [name, input] of [['gas', gas], ['nothing', idle]] as const) {
    const p = begin()
    p.skipTo(3)
    let t = 0, stood = 0, cues = 0
    while (p.part === 3 && p.film?.name !== 'aboard' && t < 90) {
      p.update(1 / 30, input)
      cues += p.cues.splice(0).filter(c => c === 'honk').length
      p.flock.news.length = 0
      t += 1 / 30
      if (!stood && p.bus.speed === 0) stood = p.bus.d
      if (stood) assert.equal(p.bus.d, stood)
    }
    console.log('over the road with', name, 'in', t.toFixed(0), 's, honks', p.bus.honks)
    assert.equal(p.film?.name, 'aboard')
    assert.equal(p.bus.honks, 1)
    assert.equal(cues, 1)
    // It backs out of the way before the bus drives on.
    let near = 99
    while (p.part === 3 || p.bus.on && t < 120) {
      p.update(1 / 30, gas)
      const { x, z, yaw } = p.bus, dx = p.run.x - x, dz = p.run.z - z, along = Math.abs(dx * Math.sin(yaw) - dz * Math.cos(yaw)), wide = Math.abs(dx * Math.cos(yaw) + dz * Math.sin(yaw))
      near = Math.min(near, Math.max(along - 5.35, wide - 1.3))
      p.cues.length = 0
      t += 1 / 30
    }
    console.log('nearest to the bus', near.toFixed(2))
    assert.ok(near > .5, 'the quad was ' + near + ' m from the bus')
  }
})

test('the ram walks behind, never touches the quad, and wears the washing home', () => {
  for (const [name, input] of [['held', () => gas], ['tapped', (t: number) => t % 1.4 < .3 ? gas : idle], ['no key', () => idle], ['steered', (t: number) => ({ ...gas, steer: Math.sin(t * 1.7) })]] as const) {
    const p = begin()
    p.skipTo(5)
    let film = false, least = 99, t = 0
    while (p.phase === 'drive' && t < 200) {
      p.update(1 / 30, input(t))
      p.cues.length = 0
      p.flock.news.length = 0
      t += 1 / 30
      film ||= p.film?.name === 'pants'
      if (p.film?.name !== 'home') least = Math.min(least, Math.hypot(p.tup.x - p.run.x, p.tup.z - p.run.z))
    }
    console.log('home with', name, 'in', t.toFixed(0), 's, he came within', least.toFixed(2))
    assert.ok(film && p.pants, name)
    assert.equal(p.phase, 'outro', name)
    assert.ok(least > 3, name + ': he came within ' + least)
  }
})

test('W begins the round-up after three seconds of the opening, not before', () => {
  const p = begin()
  const r = play(p, () => gas, () => p.phase === 'drive', 20)
  assert.ok(r.t > 3 && r.t < 3.2, 'after ' + r.t)
})

test('after the river one shakes itself, and it runs through all of them', () => {
  const p = begin()
  p.skipTo(4)
  let most = 0
  play(p, () => { if (p.film?.name === 'shake') most = Math.max(most, p.flock.sheep.filter(s => s.shake > .15).length); return gas }, () => p.part === 5, 200)
  assert.equal(p.part, 5)
  assert.ok(most > 40, 'only ' + most + ' shook at once')
})

test('the save opens at the hill, the road or the ram', () => {
  for (const [groups, part] of [[0, 1], [1, 3], [2, 5]] as const) {
    const p = begin(true, journal(JSON.stringify({ groups, completed: false })))
    assert.equal(p.part, part)
    assert.equal(p.phase, 'intro')
    p.advance()
    assert.equal(p.phase, 'drive')
  }
  assert.deepEqual(shepherdProgress(journal('{"groups":99}')), { groups: 0, completed: false })
})

test('the gate sorts by hand: every sheep ends in its own heap, right or wrong', () => {
  for (const good of [true, false]) {
    const flock = new Flock({ height: () => 0 }, { seed: 11 }), sorter = new Sorter(flock, { x: 0, z: 0 })
    flock.sheep.forEach((s, i) => { s.x = i % 9 - 4; s.z = Math.floor(i / 9) - 4; flock.keep(i, 9, s.x, s.z) })
    let t = 0
    while (t < 200 && !sorter.settled) {
      sorter.gate = good ? sorter.wants : 0
      sorter.update(1 / 60, 0)
      flock.update(1 / 60)
      flock.news.length = 0
      t += 1 / 60
    }
    for (let i = 0; i < 60 * 12; i++) flock.update(1 / 60)
    const lost = flock.sheep.filter(s => s.act !== 'perch' && Math.hypot(s.x - s.keptX, s.z - s.keptZ) > 2.4)
    assert.ok(lost.length < 4, lost.length + ' never came to their place in the pen')
    console.log(good ? 'good hands' : 'no hands', t.toFixed(0), 's, right', sorter.right, 'best run', sorter.best, 'heaps', sorter.tally.join(' '))
    assert.ok(sorter.settled)
    for (const s of flock.sheep) assert.equal(s.kept, heapOf(s.coat))
    if (good) assert.equal(sorter.wrong, 0)
  }
})

test('no bush stands on the way of the sheep, from the hill to the fold', () => {
  const origin = { value: new Vector2((road624.lon + 23.69) * 45400, (66.04 - road624.lat) * 111500) }, shrubs = new Shrubs(road624, { origin }, {}), tile = 24
  const squares = new Set(sheepWay.flatMap(p => [-8, 8].flatMap(a => [-8, 8].map(b => Math.floor((p.x + a) / tile) + ',' + Math.floor((p.z + b) / tile)))))
  let seen = 0
  for (const square of squares) {
    const [i, j] = square.split(',').map(Number)
    for (const { kind, seats } of shrubs.bed(i, j)) if (kind < 2) for (let k = 0; k < seats.length; k += 4) {
      seen++
      for (const p of sheepWay) assert.ok(Math.hypot(seats[k] - p.x, seats[k + 1] - p.z) > 7, 'a bush at ' + Math.round(seats[k]) + ' ' + Math.round(seats[k + 1]))
    }
  }
  assert.ok(seen > 20, 'the heath beside the way keeps its bushes: ' + seen)
})
