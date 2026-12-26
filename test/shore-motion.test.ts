import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Motion, Mover, type Curve } from '../src/shore/motion'

const thing = () => ({style:{transform:'', opacity:''}})
/** Where a thing is at each of these moments when the game draws at this rate. */
function film(hz:number, curve:Curve, turnAt:number, moments:readonly number[]) {
  const motion = new Motion(), mover = new Mover(motion, thing()), seen:number[] = []
  const stops = [...new Set([...moments, turnAt])]
  motion.tick(1000)
  mover.to({x:200}, {ms:400, curve})
  let now = 1000, turned = false
  for (let n = 1; now < 3000; n++) {
    const next = 1000 + n * 1000 / hz
    // A press and a moment that is looked at fall on pictures all three rates share.
    now = next
    motion.tick(now)
    for (const stop of stops) if (Math.abs(now - 1000 - stop) < 1e-6) {
      if (stop === turnAt && !turned) { turned = true; mover.to({x:-40}, {ms:300, curve}) }
      if (moments.includes(stop)) seen.push(mover.at('x'))
    }
  }
  assert.equal(mover.at('x'), -40)
  assert.equal(mover.moving, false)
  assert.equal(motion.busy, false)
  return seen
}

test('a movement is the same at 30, 60 and 120 pictures a second, also when it is turned round half way', () => {
  for (const curve of ['out','glide','even'] as const) {
    const moments = [100, 200, 300, 400, 500, 600]
    const [slow, usual, fast] = [30, 60, 120].map(hz => film(hz, curve, 200, moments))
    assert.equal(slow.length, moments.length, curve)
    for (let i = 0; i < moments.length; i++) {
      assert.ok(Math.abs(slow[i] - usual[i]) < 1e-6, curve + ' at ' + moments[i])
      assert.ok(Math.abs(fast[i] - usual[i]) < 1e-6, curve + ' at ' + moments[i])
    }
  }
})

test('a thing that is sent elsewhere goes on from where it is, and a glide keeps its speed', () => {
  for (const curve of ['out','glide'] as const) {
    const motion = new Motion(), mover = new Mover(motion, thing())
    motion.tick(0)
    mover.to({x:100, opacity:0}, {ms:400, curve})
    motion.tick(90)
    const before = mover.at('x')
    motion.tick(100)
    const there = mover.at('x'), fade = mover.at('opacity')
    mover.to({x:0, opacity:1}, {ms:400, curve})
    assert.equal(mover.at('x'), there, 'nothing jumps at the press')
    motion.tick(101)
    assert.ok(Math.abs(mover.at('x') - there) < 2 && Math.abs(mover.at('opacity') - fade) < .03, 'nor in the first picture')
    // On the way out it was going right, and a hand feels that it still is for a moment.
    if (curve === 'glide') assert.ok(mover.at('x') > there && there > before)
    motion.tick(2000)
    assert.deepEqual([mover.at('x'), mover.at('opacity')], [0, 1])
  }
})

test('a wait lets a thing finish what it was doing, and starts at its own moment also between two pictures', () => {
  const at = (step:number) => {
    const motion = new Motion(), mover = new Mover(motion, thing())
    motion.tick(0)
    mover.to({y:80}, {ms:300})
    for (let now = step; now <= 100; now += step) motion.tick(now)
    mover.to({y:0}, {ms:300, wait:55})
    for (let now = 100 + step; now <= 300; now += step) motion.tick(now)
    return mover.at('y')
  }
  assert.ok(Math.abs(at(50) - at(10)) < 1e-6)
  assert.ok(Math.abs(at(100) - at(10)) < 1e-6)
})

test('only transform and opacity are written, only when they change, and a thing at rest costs nothing', () => {
  const writes:string[] = []
  const style = new Proxy({transform:'', opacity:''}, {set(target, name, value) {
    writes.push(String(name))
    return Reflect.set(target, name, value)
  }})
  const motion = new Motion(), mover = new Mover(motion, {style}, {x:0, opacity:1})
  writes.length = 0
  motion.tick(0)
  mover.to({x:0, opacity:1}, {ms:300})
  motion.tick(16)
  assert.equal(motion.busy, false, 'sent to where it is')
  mover.to({x:30, scale:1.2}, {ms:200, curve:'out'})
  for (let now = 32; now < 600; now += 16) motion.tick(now)
  assert.deepEqual([...new Set(writes)], ['transform'])
  assert.equal(style.transform, 'translate3d(30px,0px,0) scale(1.2)')
  const count = writes.length
  for (let now = 600; now < 900; now += 16) motion.tick(now)
  assert.equal(writes.length, count)
  assert.equal(motion.busy, false)
  mover.to({x:0, scale:1}, {ms:0})
  assert.equal(style.transform, 'none', 'no layer is kept for a thing that is at home')
})

test('what comes after a movement comes once, and not at all when the thing was sent elsewhere first', () => {
  const motion = new Motion(), mover = new Mover(motion, thing()), told:string[] = []
  motion.tick(0)
  mover.to({opacity:0}, {ms:100, curve:'even', then:() => told.push('gone')})
  motion.tick(50)
  mover.to({opacity:1}, {ms:100, curve:'even', then:() => told.push('back')})
  motion.tick(400);motion.tick(500)
  assert.deepEqual(told, ['back'])
  mover.to({opacity:1}, {ms:100, then:() => told.push('there already')})
  assert.deepEqual(told, ['back','there already'])
  mover.put({opacity:.5})
  motion.still = true
  mover.to({opacity:0}, {ms:400, then:() => told.push('at once')})
  assert.equal(mover.at('opacity'), 0)
  assert.deepEqual(told, ['back','there already','at once'])
})

test('a long pause between two pictures ends the movement and nothing flies past its place', () => {
  for (const curve of ['out','glide','even'] as const) {
    const motion = new Motion(), mover = new Mover(motion, thing())
    motion.tick(0)
    mover.to({x:500}, {ms:700, curve})
    let last = 0
    for (let now = 8; now < 1500; now += 8) {
      motion.tick(now)
      assert.ok(mover.at('x') >= last - 1e-9 && mover.at('x') <= 500, curve)
      last = mover.at('x')
    }
    mover.to({x:0}, {ms:700, curve})
    motion.tick(60_000)
    assert.equal(mover.at('x'), 0)
  }
})
