import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector2 } from 'three'
import { cars, makeTune } from '../src/cars'
import { foldPlan, Sorter } from '../src/herd-fold'
import { Flock, heapOf } from '../src/herd-mind'
import { road624 } from '../src/road-624'
import { crossing, fold, ford, gapWall, sheepWay } from '../src/shepherd-land'
import { ShepherdCamera, type Seen } from '../src/shepherd-camera'
import { flockSize, partCount, ShepherdPlay, shepherdProgress, type Controls } from '../src/shepherd-play'
import { Shrubs } from '../src/shrubs'
import { terrainFor } from '../src/terrain-height'

const idle: Controls = { steer: 0, throttle: 0, brake: 0, handbrake: false, reset: false, clutch: 0, boost: false, shiftUp: false, shiftDown: false }
const gas = { ...idle, throttle: 1 }
const journal = (data: string | null = null) => ({ getItem: () => data, setItem: (_: string, next: string) => { data = next } })
const car = cars[0], land = terrainFor(road624)
const begin = (resume = false, store = journal()) => new ShepherdPlay(resume, land, car, makeTune(car), store)
/** What the lens may ask of a world that is not drawn here. */
const drawn: Seen = { muzzle: (_, v) => v, busAt: (_x, _y, _z, v) => v, water: () => undefined }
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

test('the one that runs off stays in the picture, the quad stays with the flock, and there is no waiting at the gap', () => {
  const p = begin(), way = { x: .296, z: -.955 }, gap = gapWall.middle
  p.skipTo(2)
  const lens = new ShepherdCamera(p, (x, z) => land.height(x, z), drawn)
  let t = 0, out = 0, unseen = 0, off = 0, still = 0, longest = 0, fetched = false, turned = 0
  while (p.part === 2 && t < 150) {
    p.update(1 / 30, gas, undefined, lens.view)
    p.cues.length = 0
    p.flock.news.length = 0
    t += 1 / 30
    const { eye } = lens.update(1 / 30), one = p.flock.sheep.find(s => s.astray && s.kept < 0), m = p.flock.middle
    if (p.film) continue
    // Straight down behind them, once it has got there: it turns back for nobody.
    if (p.time > 5) turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(p.run.yaw - Math.atan2(way.x, -way.z)), Math.cos(p.run.yaw - Math.atan2(way.x, -way.z)))))
    if (one) {
      fetched ||= p.dog.mood === 'fetch'
      const a = Math.atan2(one.x - eye.x, eye.z - one.z) - lens.view
      out += 1 / 30
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > .7) unseen += 1 / 30
      off = Math.max(off, Math.hypot(p.run.x - m.x, p.run.z - m.z) - m.r)
    }
    // Round and round before the gap instead of through it.
    still = (p.run.x - gap.x) * way.x + (p.run.z - gap.z) * way.z < 0 && p.flock.sheep.every(s => (s.x - gap.x) * way.x + (s.z - gap.z) * way.z > 1.5) ? still + 1 / 30 : 0
    longest = Math.max(longest, still)
  }
  console.log('astray for', out.toFixed(1), 's, out of the picture', unseen.toFixed(1), 's; the quad at most', off.toFixed(1), 'm behind the last; alone before the gap', longest.toFixed(1), 's; part 2 in', t.toFixed(0), 'the dog', fetched, 'turned', turned.toFixed(2))
  assert.equal(p.part, 3)
  assert.ok(fetched, 'it came back before the dog went')
  assert.ok(turned < .8, 'the quad turned away by ' + turned)
  assert.ok(out > 3, 'nobody ran off where it could be seen')
  assert.ok(unseen < out * .3, 'it is out of the picture for ' + unseen)
  assert.ok(off < 18, 'the quad went ' + off + ' away from them')
  assert.ok(longest < 5, 'the quad waits before the gap for ' + longest)
})

test('the ring under the place behind the flock is lit only for whoever has lost it', () => {
  const p = begin()
  p.skipTo(2)
  let lit = 0, t = 0
  // From the hill over the road and the river, with the pedal alone.
  while (p.part < 5 && t < 260) { p.update(1 / 30, gas); p.cues.length = 0; p.flock.news.length = 0; t += 1 / 30; if ((p.target.kind === 'post' || p.target.kind === 'wait') && p.target.lit && p.distance < 6) lit += 1 / 30 }
  assert.equal(p.part, 5)
  assert.ok(lit < .1, 'it glows round his own wheels for ' + lit)
  p.skipTo(2)
  play(p, () => gas, () => !p.film && p.time > 6, 40)
  p.run.x += 60
  p.update(1 / 30, idle)
  assert.equal(p.target.lit, false, 'not at once')
  for (let i = 0; i < 100; i++) { p.run.x += p.distance < 20 ? 1 : 0; p.update(1 / 30, idle) }
  assert.equal(p.target.lit, true, 'and it shows the way back')
})

test('at the river the quad never stands under a pedal that is down for more than two seconds', () => {
  const p = begin()
  p.skipTo(4)
  let t = 0, stood = 0, most = 0, waited = 0
  while (p.film?.name !== 'jump' && t < 90) {
    p.update(1 / 30, gas)
    p.cues.length = 0
    p.flock.news.length = 0
    t += 1 / 30
    if (p.target.kind === 'wait') waited += 1 / 30
    // A film may hold it (here the one of the hill that the jump over the parts left on).
    stood = !p.film && p.run.speed * 3.6 < 1.5 ? stood + 1 / 30 : 0
    most = Math.max(most, stood)
  }
  const l = p.flock.leader
  console.log('the leader jumps after', t.toFixed(0), 's, of them', waited.toFixed(1), 'waiting; the quad stood', most.toFixed(1), 's; he is', Math.hypot(l.x - ford.ax, l.z - ford.az).toFixed(1), 'm from the place')
  assert.equal(p.film?.name, 'jump')
  assert.ok(most < 2.1, 'it stood for ' + most)
  assert.ok(Math.hypot(l.x - ford.ax, l.z - ford.az) < 9, 'he jumps from the meadow')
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

test('in the first picture nobody stands between the leader and the lens', () => {
  const p = begin(), l = p.flock.leader
  for (let t = 0; t < 4; t += 1 / 30) {
    p.update(1 / 30, idle)
    // The lens is a metre and a half east and two and a half south of it (shepherd-camera.ts, dawn).
    for (const s of p.flock.sheep) if (s !== l) assert.ok(Math.hypot(s.x - l.x - .8, s.z - l.z - 1.3) > 2.6, 'number ' + s.id + ' after ' + t.toFixed(1))
  }
})

test('back on the road: from far off the quad stands behind the flock again, and not in it', () => {
  const p = begin()
  p.skipTo(2)
  play(p, () => gas, () => !p.film && p.time > 6, 40)
  p.run.x += 70; p.run.z += 20
  p.update(1 / 30, { ...idle, reset: true })
  const { middle: m, sheep } = p.flock, d = Math.hypot(p.run.x - m.x, p.run.z - m.z)
  assert.ok(d > m.r + 7 && d < m.r + 11, 'it stands ' + d + ' from the middle, they reach ' + m.r)
  assert.ok(Math.min(...sheep.map(s => Math.hypot(s.x - p.run.x, s.z - p.run.z))) > 2.5)
  assert.ok(Math.abs(p.run.speed) < .5)
})

test('the quad goes through the gap in the standing wall and never through its stones', () => {
  const way = { x: .296, z: -.955 }, gap = gapWall.middle
  for (const [name, hand] of [['W held', () => gas], ['wild hands', (t: number) => ({ ...gas, steer: t % 6 < 1.4 ? t % 12 < 6 ? 1 : -1 : 0 })]] as const) {
    const p = begin(), at: number[] = []
    p.skipTo(2)
    let t = 0, was = -99
    while (p.part === 2 && t < 150) {
      p.update(1 / 30, hand(t))
      p.cues.length = 0
      p.flock.news.length = 0
      t += 1 / 30
      const x = p.run.x - gap.x, z = p.run.z - gap.z, now = x * way.x + z * way.z
      // A step of more than two metres is the game that puts it back behind the flock.
      if (was > -90 && Math.sign(now) !== Math.sign(was) && Math.abs(now - was) < 2) at.push(x * .955 + z * .296)
      was = now
    }
    console.log(name, 'through the gap', at.map(x => x.toFixed(1) + ' m beside its middle').join(', '), 'in', t.toFixed(0), 's')
    assert.equal(p.part, 3, name + ': part 2 never ended')
    for (const x of at) assert.ok(Math.abs(x) < gapWall.half - .5, name + ': ' + x + ' m beside the middle of the gap')
    if (name === 'W held') assert.equal(at.length, 1)
  }
})

test('after the film at the river the quad rolls at once, straight down behind them, and into the water after the last one', () => {
  const p = begin()
  p.skipTo(4)
  let t = 0, begun = 0, slow = 0, turned = 0, near = 99, wet = 0
  while (p.part === 4 && !wet && t < 120) {
    p.update(1 / 30, gas)
    p.cues.length = 0
    p.flock.news.length = 0
    t += 1 / 30
    if (!p.flock.ford?.open || p.film) continue
    begun ||= t
    if (t - begun > 2 && p.run.speed * 3.6 < 2.5) slow += 1 / 30
    turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(p.run.yaw), Math.cos(p.run.yaw))))
    for (const s of p.flock.sheep) near = Math.min(near, Math.hypot(s.x - p.run.x, s.z - p.run.z))
    if (p.run.z < ford.az - 2) wet = t
  }
  console.log('from the film into the water', (wet - begun).toFixed(1), 's; stood', slow.toFixed(1), 's; turned', turned.toFixed(2), '; nearest', near.toFixed(2))
  assert.ok(wet && wet - begun < 14, 'it took ' + (wet - begun))
  assert.ok(slow < 1, 'it stood for ' + slow)
  assert.ok(turned < .6, 'it turned away by ' + turned)
  assert.ok(near > 2.5, 'nearest ' + near)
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
    // The words and the flight that begin the visit belong to the hill alone.
    assert.equal(p.phase, part === 1 ? 'intro' : 'drive')
    assert.ok(p.film)
    p.advance()
    assert.equal(p.phase, 'drive')
  }
  assert.deepEqual(shepherdProgress(journal('{"groups":99}')), { groups: 0, completed: false })
})

test('whoever leaves in the middle comes back to the same part, and nothing that is done is asked for again', () => {
  const store = journal(), p = begin(false, store)
  for (let part = 1; part <= partCount; part++) {
    play(p, () => gas, () => p.part === part && !p.film, 300)
    assert.equal(p.part, part)
    const back = begin(true, store)
    assert.equal(back.part, part, 'left in part ' + part)
    // The first picture is behind the quad, also when a film begins at once.
    if (part > 1) {
      const { eye } = new ShepherdCamera(back, (x, z) => land.height(x, z), drawn).update(0)
      assert.ok(Math.hypot(eye.x - back.run.x, eye.z - back.run.z) < 12, 'part ' + part + ' begins ' + Math.round(eye.x) + ' ' + Math.round(eye.z))
    }
    // And from there it goes on by itself.
    const r = play(back, () => gas, () => back.phase === 'drive' && !back.film, 20)
    assert.ok(r.t < 20, 'part ' + part + ' never began again')
  }
  play(p, () => gas, () => p.phase === 'done', 200)
  assert.equal(shepherdProgress(store).part, undefined)
  assert.equal(begin(true, store).part, 1)
  // Something that no round-up has written is read as the old form.
  assert.deepEqual(shepherdProgress(journal('{"groups":1,"part":9,"completed":false}')), { groups: 1, completed: false })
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
  const squares = new Set(sheepWay.flatMap(p => [-24, 0, 24].flatMap(a => [-24, 0, 24].map(b => Math.floor((p.x + a) / tile) + ',' + Math.floor((p.z + b) / tile)))))
  let seen = 0
  for (const square of squares) {
    const [i, j] = square.split(',').map(Number)
    for (const { kind, seats } of shrubs.bed(i, j)) if (kind < 2) for (let k = 0; k < seats.length; k += 4) {
      seen++
      // Above the road the quad goes round all of them, with the lens behind it.
      for (const p of sheepWay) assert.ok(Math.hypot(seats[k] - p.x, seats[k + 1] - p.z) > (p.z > crossing.z ? 13 : 7), 'a bush at ' + Math.round(seats[k]) + ' ' + Math.round(seats[k + 1]))
    }
  }
  assert.ok(seen > 20, 'the heath beside the way keeps its bushes: ' + seen)
})
