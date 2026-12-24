import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { hayFall } from '../src/hay-fall'
import { fieldGLSL } from '../src/meadow-field'
import { behindFront, front } from '../src/meadow-gusts'
import { heads, MeadowWigs, topAt, topMap } from '../src/meadow-wig'
import { racingTracks } from '../src/tracks'

/** A car of three boxes: bonnet, cabin, boot. Its body hangs in a frame of its own beside the wheels. */
function car(x = 0, z = 0) {
  const root = new T.Group(), shell = new T.Group()
  for (const [wide, high, long, y, at] of [[1.8, .6, 4.4, .6, 0], [1.6, .6, 1.8, 1.2, .2]]) {
    const box = new T.Mesh(new T.BoxGeometry(wide, high, long))
    box.position.set(0, y, at)
    shell.add(box)
  }
  root.add(shell, new T.Mesh(new T.BoxGeometry(.2, .6, .6)))
  root.position.set(x, 0, z)
  root.updateMatrixWorld(true)
  return { root, half: .9, reach: 2.2 }
}
const drive = (wigs: MeadowWigs, one: ReturnType<typeof car>, speed: number, seconds: number) => {
  for (let t = 0; t < seconds; t += .05) { one.root.position.z -= speed * .05; one.root.updateMatrixWorld(true); wigs.update([one], .05) }
}

test('the great gust crosses the valley at the pace of a car and reaches every place in turn', () => {
  const at = (x: number, t: number) => behindFront(x, 0, t)
  // A place it has just reached has it behind itself a second later.
  const x = Array.from({ length: Math.ceil(front.apart / .921) }, (_, i) => i).find(x => at(x, 0) < 1)!
  assert.ok(Math.abs(at(x, 1) - at(x, 0) - front.speed) < .01)
  // Whoever drives before it at its own speed stays where he is in it.
  assert.ok(Math.abs(at(x - front.speed * 10 / .921, 10) - at(x, 0)) < .01)
  assert.ok(Math.abs(at(x, front.apart / front.speed) - at(x, 0)) < .01)
})

test('no second gust within 90 seconds, not even for a car that crosses the circuit to meet it', () => {
  for (const track of racingTracks) {
    const along: number[] = []
    for (let d = 0; d < track.length; d += 10) { const { x, z } = track.at(d).position; along.push(.921 * x + .39 * z) }
    // 60 metres: the front is ragged.
    assert.ok((front.apart - (Math.max(...along) - Math.min(...along)) - 60) / front.speed >= 90, track.id)
  }
  // The blades and behindFront agree within a metre anywhere in the valley.
  const share = Number(/float late = .* \* (0\.\d+)\) \*/.exec(fieldGLSL)?.[1])
  assert.ok(Math.abs(share * front.apart - 1) * 40000 < 1, 'share ' + share)
})

test('the map of a car knows bonnet, roof and the air beside it', () => {
  const { root, half, reach } = car(40, -7), map = topMap(root, half, reach)
  assert.ok(Math.abs(topAt(map, 0, -1.6)! - .9) < .02)
  assert.ok(Math.abs(topAt(map, 0, .2)! - 1.5) < .02)
  assert.equal(topAt(map, 3, 0), undefined)
})

test('a car wears grass, hay and flowers home, loses them to the wind, and starts the next race clean', () => {
  const wigs = new MeadowWigs({}, {}), one = car(), far = car(60, 0)
  hayFall.take()
  wigs.update([one], .05); wigs.update([one, far], .05)
  assert.ok(wigs.root.children.every(m => !m.visible), 'nothing is drawn for clean cars')
  for (let i = 0; i < 400; i++) wigs.gather(one.root, .01, 0, 'buttercup', .02)
  const fringe = wigs.worn(one.root)!
  assert.ok(fringe.grass > .4 && fringe.grass <= .55 && !fringe.hay && fringe.flowers > .9)
  hayFall.shower(one.root.position.x, one.root.position.z, .75)
  wigs.update([one, far], .05)
  assert.ok(wigs.worn(one.root)!.hay > .7)
  assert.equal(wigs.worn(far.root)!.hay, 0)
  assert.ok(wigs.root.children.every(m => m.visible))
  // Every straw lies on the car, not beside or inside it.
  const straws = (wigs.root.children[0] as T.Mesh).geometry.attributes.perch
  for (let i = 0; i < 26 * 32; i++) assert.ok(Math.abs(straws.getX(i)) < 1.05 && Math.abs(straws.getZ(i)) < 2.4 && straws.getY(i) > .6 && straws.getY(i) < 1.7)
  drive(wigs, one, 4, 10)
  assert.ok(wigs.worn(one.root)!.hay > .65, 'at a stroll it stays')
  drive(wigs, one, 45, 12)
  const left = wigs.worn(one.root)!
  assert.ok(left.hay < .4 && left.hay > .02, 'left ' + left.hay)
  drive(wigs, one, 45, 90)
  assert.ok(wigs.worn(one.root)!.flowers > .05, 'one flower stays until the finish')
  wigs.reset()
  wigs.update([one], .05)
  assert.deepEqual(wigs.worn(one.root), { hay: 0, grass: 0, flowers: 0 })
  assert.ok(wigs.root.children.every(m => !m.visible))
  // More cars than can wear one are no trouble.
  const pack = Array.from({ length: heads + 3 }, (_, i) => car(i * 5, 0))
  for (let i = 0; i < heads + 3; i++) wigs.update([one, ...pack], .05)
  wigs.dispose()
})

test('in a race the roof is clean eight seconds later, the last flower too', () => {
  const wigs = new MeadowWigs({}, {}), one = car()
  wigs.brief = true
  hayFall.take()
  wigs.update([one], .05)
  for (let i = 0; i < 400; i++) wigs.gather(one.root, .01, 0, 'buttercup', .02)
  hayFall.shower(one.root.position.x, one.root.position.z, .75)
  wigs.update([one], .05)
  assert.ok(wigs.worn(one.root)!.hay > .7)
  drive(wigs, one, 45, 8)
  const { hay, grass, flowers } = wigs.worn(one.root)!
  assert.ok(Math.max(hay, grass, flowers) < .01, [hay, grass, flowers].join())
  assert.ok(wigs.root.children.every(m => !m.visible))
  wigs.dispose()
})
