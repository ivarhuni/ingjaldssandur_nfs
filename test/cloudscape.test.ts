import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { Cloudscape } from '../src/cloudscape'
import { mirrorSpread } from '../src/cloudscape-field'
import { HourLight, skyMood, tableAcross, tableUp } from '../src/sky-mood'

// A renderer that only remembers what it was asked to draw into.
function brush() {
  let target: T.WebGLRenderTarget | null = null
  const drawn: (T.WebGLRenderTarget | null)[] = []
  const r = { autoClear: true, shadowMap: { autoUpdate: true, needsUpdate: true }, info: { autoReset: true },
    getRenderTarget: () => target, setRenderTarget: (t: T.WebGLRenderTarget | null) => { target = t }, render: () => { drawn.push(target) }, clear: () => {} }
  return { r: r as unknown as T.WebGLRenderer, drawn, held: () => target }
}
const lamp = () => ({ sun: new T.Vector3(0, .5, .8), sunlight: new T.Color(1, 1, 1), dome: new T.Color(.2, .3, .5), bounce: new T.Color(.1, .1, .1) })

test('the clouds are drawn a little each frame, and turn over without a gap', () => {
  const { r, drawn, held } = brush(), clouds = new Cloudscape(skyMood('day').clouds, lamp(), new T.Vector3(0, .5, .8).normalize(), new T.Vector2(-15, -6), 512, 256)
  const eye = new T.Vector3(10, 4, -20)
  // Asked where it stands before there is anything to see, it has nothing to say and does not fall.
  clouds.place(eye, 0)
  assert.equal(clouds.seen.clouded.value, 0)
  clouds.prepare(r, eye, 0)
  assert.equal(clouds.seen.clouded.value, 1)
  assert.equal(held(), null)
  assert.equal(r.autoClear && r.shadowMap.autoUpdate && r.info.autoReset, true)
  let most = 0, last = 0, shown = clouds.seen.cloudB.value, turns = 0
  const all = drawn.length
  for (let i = 1; i <= 60 * 13; i++) {
    const age = i / 60, before = drawn.length
    eye.z -= 1
    clouds.tick(eye, age)
    clouds.place(eye, age)
    most = Math.max(most, drawn.length - before)
    const turn = clouds.seen.turn.value
    if (clouds.seen.cloudB.value !== shown) {
      // What was fading in is what stays: the same picture, all of it, at the moment of the change.
      assert.equal(clouds.seen.cloudA.value, shown)
      assert.ok(last > .97 && turn < .04, last + ' to ' + turn)
      shown = clouds.seen.cloudB.value
      turns++
    }
    last = turn
  }
  assert.equal(turns, 3)
  assert.ok(most <= 7, most + ' at once')
  assert.ok(drawn.length > all)
  clouds.dispose()
})

test('a jump of the lens leaves the clouds where they were in the sky', () => {
  const { r } = brush(), clouds = new Cloudscape(skyMood('day').clouds, lamp(), new T.Vector3(0, .5, .8).normalize(), new T.Vector2(-15, -6), 256, 128)
  const eye = new T.Vector3()
  clouds.prepare(r, eye, 0)
  clouds.place(eye, 1)
  const before = clouds.seen.moveA.value.clone()
  clouds.place(eye.set(900, 60, -2400), 1)
  assert.ok(clouds.seen.moveA.value.clone().setY(0).distanceTo(before.setY(0)) < 1e-6)
  clouds.dispose()
})

test('a sky that is drawn again for a new weather stays where it was for a lens that is far away', () => {
  const { r } = brush(), clouds = new Cloudscape(skyMood('day').clouds, lamp(), new T.Vector3(0, .5, .8).normalize(), new T.Vector2(-15, -6), 256, 128)
  const start = new T.Vector3()
  clouds.prepare(r, start, 0)
  clouds.place(start, 0)
  clouds.rewind()
  clouds.prepare(r, start, 0)
  clouds.place(new T.Vector3(700, 0, -600), 0)
  assert.ok(clouds.seen.moveA.value.setY(0).length() < 1e-6)
  clouds.dispose()
})

test('pictures made high on a mountain do not tear for a lens on the shore, and the next one is made for it', () => {
  const { r } = brush(), clouds = new Cloudscape(skyMood('day').clouds, lamp(), new T.Vector3(0, .5, .8).normalize(), new T.Vector2(-15, -6), 256, 128)
  clouds.prepare(r, new T.Vector3(1794, 518, 4491), 0)
  const eye = new T.Vector3(40, 15, -1098), { moveA, moveB, turn } = clouds.seen
  for (let i = 1; i <= 60 * 8.2; i++) {
    clouds.tick(eye, i / 60)
    clouds.place(eye, i / 60)
    assert.ok(Math.abs(moveA.value.y) < 1 && Math.abs(moveB.value.y) < 1, moveA.value.y + ' and ' + moveB.value.y)
    // The one made after the jump hangs over the shore too, not kilometres off: only the wind has carried them.
    for (const move of [moveA, moveB]) assert.ok(Math.hypot(move.value.x, move.value.z) < 100, i / 60 + ' s: ' + move.value.x + ' and ' + move.value.z)
    if (i === 60 * 6) assert.ok(turn.value > .4, 'the one for this height fades in after four seconds')
  }
  // Whoever climbs from there without a cut sees the clouds come nearer, and never further than they can be drawn.
  eye.y += 40; clouds.place(eye, 8.2)
  assert.ok(Math.abs(moveA.value.y - 40) < 1, 'after 40 m up ' + moveA.value.y)
  eye.y += 160; clouds.place(eye, 8.2)
  assert.ok(moveA.value.y < 80.01)
  clouds.dispose()
})

test('the light of every hour is finite, and the tables hold it', () => {
  for (const light of ['day', 'sunset', 'aurora', 'rain'] as const) for (const winter of [false, true]) {
    const mood = skyMood(light, winter), hour = new HourLight(mood, light === 'day' ? .51 : .05)
    assert.equal(hour.table.image.data!.length, tableAcross * tableUp * 4)
    for (const c of [...hour.thin, ...hour.far, ...hour.warm, ...hour.cloud.sunlight.toArray(), ...hour.cloud.dome.toArray(), ...hour.cloud.bounce.toArray()])
      assert.ok(Number.isFinite(c) && Math.abs(c) < 20, light + ' ' + c)
    // A sun that sinks a line at a time ends with the same light as one set there.
    if (light === 'sunset') {
      const there = new HourLight(mood, .05)
      there.set(.01)
      let rounds = 0
      for (let i = 0; i < tableUp; i++) if (hour.follow(.01)) rounds++
      assert.equal(rounds, 1)
      assert.deepEqual([...hour.thin], [...there.thin])
      assert.deepEqual(hour.table.image.data, there.table.image.data)
      there.dispose()
    }
    hour.dispose()
  }
})

test('the mirror ball holds the whole sky', () => {
  for (let i = 0; i < 40; i++) for (const y of [0, .3, 1]) {
    const a = i / 40 * Math.PI * 2, w = Math.sqrt(1 - y * y), u = Math.cos(a) * w / (1 + y) * mirrorSpread / 2 + .5, v = Math.sin(a) * w / (1 + y) * mirrorSpread / 2 + .5
    assert.ok(u > 0 && u < 1 && v > 0 && v < 1)
  }
})
