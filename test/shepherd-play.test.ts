import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector2, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { foldPlan, Sorter } from '../src/herd-fold'
import { Flock, heapOf } from '../src/herd-mind'
import { road624 } from '../src/road-624'
import { crossing, fold, ford, gapWall, sheepWay } from '../src/shepherd-land'
import { ShepherdCamera, type Seen } from '../src/shepherd-camera'
import { flockSize, partCount, ShepherdPlay, shepherdProgress, type Controls } from '../src/shepherd-play'
import { fall, longest } from '../src/shepherd-sky'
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
  let t = 0, out = 0, unseen = 0, off = 0, still = 0, longest = 0, fetched = false, turned = 0, sent = 0, way2 = 0, lostDog = 0, stood = 0, stands = 0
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
      if (!fetched) sent += 1 / 30
      way2 += p.run.speed * 3.6 / 30
      const b = Math.atan2(p.dog.x - eye.x, eye.z - p.dog.z) - lens.view
      if (Math.abs(Math.atan2(Math.sin(b), Math.cos(b))) > .72) lostDog += 1 / 30
      const a = Math.atan2(one.x - eye.x, eye.z - one.z) - lens.view
      out += 1 / 30
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > .7) unseen += 1 / 30
      off = Math.max(off, Math.hypot(p.run.x - m.x, p.run.z - m.z) - m.r)
    }
    // From the moment it is behind them it never stands under a pedal that is down, at the gap neither.
    stood = p.time > 6 && p.run.speed * 3.6 < 2.5 ? stood + 1 / 30 : 0
    stands = Math.max(stands, stood)
    // Round and round before the gap instead of through it.
    still = (p.run.x - gap.x) * way.x + (p.run.z - gap.z) * way.z < 0 && p.flock.sheep.every(s => (s.x - gap.x) * way.x + (s.z - gap.z) * way.z > 1.5) ? still + 1 / 30 : 0
    longest = Math.max(longest, still)
  }
  console.log('astray for', out.toFixed(1), 's, out of the picture', unseen.toFixed(1), 's; the quad at most', off.toFixed(1), 'm behind the last; alone before the gap', longest.toFixed(1), 's; part 2 in', t.toFixed(0), 'the dog', fetched, 'after', sent.toFixed(1), 'out of the picture', lostDog.toFixed(1), 'the quad then', (way2 / out).toFixed(1), 'km/h; it stood', stands.toFixed(1), 's; turned', turned.toFixed(2))
  assert.equal(p.part, 3)
  assert.ok(fetched, 'it came back before the dog went')
  assert.ok(turned < .8, 'the quad turned away by ' + turned)
  assert.ok(sent < 2, 'the dog waited ' + sent)
  assert.ok(lostDog < out * .2, 'the dog is out of the picture for ' + lostDog)
  assert.ok(way2 / out > 9, 'the quad crawls at ' + way2 / out)
  assert.ok(stands < 1, 'the quad stood for ' + stands)
  assert.ok(out > 3, 'nobody ran off where it could be seen')
  assert.ok(unseen < out * .3, 'it is out of the picture for ' + unseen)
  assert.ok(off < 18, 'the quad went ' + off + ' away from them')
  assert.ok(longest < 5, 'the quad waits before the gap for ' + longest)
})

test('down into the river and up its bank the lens does not look down on their helmets', () => {
  const p = begin()
  p.skipTo(4)
  const lens = new ShepherdCamera(p, (x, z) => land.height(x, z), drawn)
  let t = 0, low = 0, steep = 0, n = 0, hidden = 0
  while (p.part === 4 && t < 160) {
    // The quad's seat and the grass on the brink, along the line of sight.
    const { eye: from } = lens.now, seat = land.height(p.run.x, p.run.z) + .8
    if (t > 1 && !p.film && p.run.z < ford.az + 4) {
      let over = 0
      for (let u = .05; u < 1; u += .05) over = Math.max(over, land.height(p.run.x + (from.x - p.run.x) * u, p.run.z + (from.z - p.run.z) * u) + .1 - seat - (from.y - seat) * u)
      if (over > 0) hidden += 1 / 30
    }
    p.update(1 / 30, gas, undefined, lens.view)
    p.cues.length = 0
    p.flock.news.length = 0
    t += 1 / 30
    const { eye, aim, fov } = lens.update(1 / 30)
    // From the edge of the near bank to the top of the far one.
    if (p.film || p.sky.share > 0 || p.run.z > ford.az || p.run.z < ford.bz - 14) continue
    const y = land.height(p.run.x, p.run.z) + .5, flat = Math.hypot(p.run.x - eye.x, p.run.z - eye.z), down = Math.atan2(eye.y - y, flat), axis = Math.atan2(eye.y - aim.y, Math.hypot(aim.x - eye.x, aim.z - eye.z))
    n++
    steep = Math.max(steep, down)
    low = Math.max(low, (down - axis) / (fov * Math.PI / 360))
  }
  console.log('through the river', n, 'pictures; it looks down on the quad by at most', (steep * 180 / Math.PI).toFixed(0), 'degrees; the wheels are', low.toFixed(2), 'of the way to the lower edge; behind the bank for', hidden.toFixed(1), 's')
  assert.equal(p.part, 5)
  assert.ok(hidden < .3, 'the bank hides the quad for ' + hidden)
  assert.ok(n > 30, 'nothing was seen')
  assert.ok(steep < .5, 'it looks down by ' + steep)
  assert.ok(low < .85, 'the lower edge cuts the quad')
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
    if (t - begun > 2 && p.run.speed * 3.6 < 1.5) slow += 1 / 30
    turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(p.run.yaw), Math.cos(p.run.yaw))))
    for (const s of p.flock.sheep) near = Math.min(near, Math.hypot(s.x - p.run.x, s.z - p.run.z))
    if (p.run.z < ford.az - 2) wet = t
  }
  console.log('from the film into the water', (wet - begun).toFixed(1), 's; stood', slow.toFixed(1), 's; turned', turned.toFixed(2), '; nearest', near.toFixed(2))
  // As long as the picture from above, in which it rolls down behind the last of them.
  assert.ok(wet && wet - begun < 17, 'it took ' + (wet - begun))
  assert.ok(slow < 1, 'it stood for ' + slow)
  assert.ok(turned < .4, 'it turned away by ' + turned)
  assert.ok(near > 2.5, 'nearest ' + near)
})

test('after the river the quad stays behind them until the ram has it, and none of them runs into the lens', () => {
  const p = begin(), lens = new ShepherdCamera(p, (x, z) => land.height(x, z), drawn)
  p.advance()
  p.skipTo(4)
  let t = 0, front = -99, near = 99, close = 99, empty = 0, dark = 0
  while (p.phase === 'drive' && t < 200) {
    p.update(1 / 30, gas)
    p.cues.length = 0
    p.flock.news.length = 0
    t += 1 / 30
    const { eye, aim } = lens.update(1 / 30), m = p.flock.middle, yaw = Math.atan2(aim.x - eye.x, eye.z - aim.z), way = aim.clone().sub(eye).normalize()
    if (p.part === 4 && p.flock.crossed >= flockSize || p.film?.name === 'ram') front = Math.max(front, m.z - p.run.z)
    if (p.part < 5 || p.film) continue
    for (const s of p.flock.sheep) if (s !== p.tup && s.kept < 0) {
      near = Math.min(near, Math.hypot(s.x - p.run.x, s.z - p.run.z))
      // Only what is in the picture: some run past under the lens, and nobody sees those.
      const to = eye.clone().set(s.x, land.height(s.x, s.z) + .6, s.z).sub(eye), far = to.length()
      if (to.dot(way) / far > .75) close = Math.min(close, far)
    }
    if (!p.passing) continue
    const seen = p.flock.sheep.filter(s => Math.abs(Math.atan2(Math.sin(Math.atan2(s.x - eye.x, eye.z - s.z) - yaw), Math.cos(Math.atan2(s.x - eye.x, eye.z - s.z) - yaw))) < .7).length
    dark = seen < 12 ? dark + 1 / 30 : 0
    empty = Math.max(empty, dark)
  }
  console.log('after the river: the quad at most', front.toFixed(1), 'm before them; nearest sheep to it', near.toFixed(1), 'and to the lens', close.toFixed(1), 'm; without them in the picture for', empty.toFixed(1), 's')
  assert.ok(front < -5, 'it passed them by ' + front)
  assert.ok(near > 2.5, 'one came within ' + near)
  assert.ok(close > 2.5, 'one stood ' + close + ' before the lens')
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

test('at the gap in the wall the drone sees them run together, after the one that ran off is back, and it is down again before the road', () => {
  const past = (s: { x: number; z: number }, at: { x: number; z: number }) => (s.x - at.x) * .296 - (s.z - at.z) * .955
  for (const [name, hand] of [['held', gas], ['no key', idle]] as const) {
    const p = begin()
    p.skipTo(2)
    let t = 0, on = 0, off = 0, full = 0, most = 0, before = 0
    while (p.part === 2 && t < 160) {
      p.update(1 / 30, hand)
      p.cues.length = 0
      p.flock.news.length = 0
      t += 1 / 30
      if (!p.sky.on) continue
      if (!on) { on = t; before = p.flock.sheep.filter(s => past(s, gapWall.middle) < 0).length }
      off = t
      if (p.sky.share < 1) continue
      full += 1 / 30
      most = Math.max(most, p.flock.sheep.filter(s => Math.abs(past(s, gapWall.middle)) < 3).length)
      assert.ok(!p.flock.sheep.some(s => s.astray && s.kept < 0), 'one is still out there')
    }
    console.log('the gap with', name, ': from above for', (off - on).toFixed(1), 's, all the way up for', full.toFixed(1), 's;', before, 'still before the wall when it began, at most', most, 'in the gap; part 2 in', t.toFixed(0))
    assert.equal(p.part, 3, name)
    assert.equal(p.strays, 1, name)
    assert.ok(before > 60, name + ': only ' + before + ' are still to come')
    assert.ok(full > 2, name + ': it was up there for ' + full)
    assert.ok(off - on < longest + fall + .2 && !p.sky.on, name + ': it stayed for ' + (off - on))
  }
})

test('at the river the drone sees them from above: a string of them in the water, bent by the stream, and it is back when the wheels go in', () => {
  const p = begin(), lens = new ShepherdCamera(p, (x, z) => land.height(x, z), { ...drawn, water: (x, z) => land.wet(x, z) ? land.river(x, z).y + .04 : undefined })
  p.advance()
  p.skipTo(4)
  let t = 0, on = 0, off = 0, wet = 0, bow = 0, under = 0, turned = 0
  const way = new Vector3(), before = new Vector3()
  while (p.part === 4 && t < 160) {
    p.update(1 / 60, gas)
    p.cues.length = 0
    p.flock.news.length = 0
    t += 1 / 60
    const { eye, aim } = lens.update(1 / 60)
    way.subVectors(aim, eye).normalize()
    if (t > .5) turned = Math.max(turned, way.angleTo(before))
    before.copy(way)
    if (p.sky.on) { on ||= t; off = t }
    if (p.sky.share < 1) continue
    under = Math.max(under, eye.y - land.height(eye.x, eye.z))
    const swim = p.flock.sheep.filter(s => s.act === 'wade' && land.wet(s.x, s.z))
    wet = Math.max(wet, swim.length)
    for (const s of swim) bow = Math.max(bow, ford.ax - s.x)
  }
  console.log('from above for', (off - on).toFixed(1), 's; at most', wet, 'in the water, the string bent by', bow.toFixed(1), 'm; the lens turned', turned.toFixed(3), 'in a picture')
  assert.equal(p.part, 5)
  assert.ok(on, 'it never went up')
  assert.ok(off - on < longest + fall + .2, 'it stayed up for ' + (off - on))
  assert.ok(wet >= 25, 'only ' + wet + ' in the water at once')
  assert.ok(bow > 1.4, 'the stream bends the string by ' + bow)
  assert.ok(under > 20, 'it is only ' + under + ' m up')
  assert.ok(turned < .12, 'it jumps by ' + turned)
})

test('whoever has turned the quad away keeps his own picture at the river', () => {
  const p = begin()
  p.skipTo(4)
  play(p, () => gas, () => p.film?.name === 'jump', 90)
  for (let t = 0; t < 14; t += 1 / 30) { p.run.yaw = 1.3; p.guided = false; p.update(1 / 30, { ...gas, steer: .3 }); p.cues.length = p.flock.news.length = 0; assert.equal(p.sky.on, false, 'after ' + t.toFixed(1)) }
})

test('eighty run into the fold like water, and the picture from above is over within eighteen seconds', () => {
  for (const [name, hand] of [['held', gas], ['no key', idle]] as const) {
    const p = begin()
    p.skipTo(5)
    let t = 0, on = 0, off = 0, first = 0, seventy = 0, near = 99
    while (p.phase === 'drive' && t < 200) {
      p.update(1 / 30, hand)
      p.cues.length = 0
      p.flock.news.length = 0
      t += 1 / 30
      if (p.sky.on) { on ||= t; off = t }
      if (p.safe) first ||= t
      if (p.safe >= 70) seventy ||= t
      for (const s of p.flock.sheep) if (s.kept < 0) near = Math.min(near, Math.hypot(s.x - p.run.x, s.z - p.run.z))
    }
    console.log('the fold with', name, ': from above for', (off - on).toFixed(1), 's; seventy in after', (seventy - first).toFixed(1), 's; nearest', near.toFixed(2))
    assert.equal(p.phase, 'outro', name)
    assert.equal(p.safe, flockSize)
    assert.ok(on && off - on < longest + fall + .2, name + ': it was up for ' + (off - on))
    assert.ok(seventy - first < 18, name + ': seventy took ' + (seventy - first))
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
