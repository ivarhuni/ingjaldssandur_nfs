import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { aloft } from '../src/aloft'
import { hayFall } from '../src/hay-fall'
import { mown } from '../src/meadow-herbs'
import type { MeadowFluff } from '../src/meadow-fluff'
import { MeadowWake } from '../src/meadow-wake'
import { terrainFor } from '../src/terrain-height'
import { fieldGLSL } from '../src/meadow-field'
import { behindFront, front } from '../src/meadow-gusts'
import { caught, clumps, heads, MeadowWigs, mopFor, straws, topAt, topMap } from '../src/meadow-wig'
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

test('a car stays clean, and a long way through tall grass leaves at most three straws along its front edge', () => {
  const wigs = new MeadowWigs({}, {}), one = car(), far = car(60, 0), [hay, nose] = wigs.root.children as T.Mesh<T.InstancedBufferGeometry>[]
  hayFall.take()
  wigs.update([one], .05); wigs.update([one, far], .05)
  assert.ok(wigs.root.children.every(m => !m.visible), 'nothing is drawn for clean cars')
  wigs.gather(one.root, .2)
  wigs.update([one, far], .05)
  assert.ok(!hay.visible && !nose.visible, 'twenty metres of it are nothing')
  for (let i = 0; i < 400; i++) wigs.gather(one.root, .01)
  wigs.update([one, far], .05)
  assert.ok(!hay.visible && nose.visible)
  assert.equal(caught, 3)
  assert.equal(nose.geometry.instanceCount, caught)
  // All of them at the bumper, below the top of the bonnet: none on glass, roof or plate.
  const { perch } = nose.geometry.attributes
  for (let i = 0; i < caught; i++) assert.ok(Math.abs(perch.getX(i)) < .9 && perch.getZ(i) < -2 && perch.getY(i) <= .91, [perch.getX(i), perch.getY(i), perch.getZ(i)].join())
  assert.deepEqual(wigs.worn(far.root), { hay: 0, grass: 0 })
  drive(wigs, one, 45, 60)
  assert.ok(wigs.worn(one.root)!.grass < .3, 'the road takes them off again')
  wigs.dispose()
})

test('a picture painted again while the game stands still spends no hay and throws none', () => {
  const thrown: number[][] = [], before = aloft.air
  aloft.air = { seconds: 0, grains: { add: (...grain: number[]) => { thrown.push(grain) } } } as unknown as typeof aloft.air
  try {
    const wigs = new MeadowWigs({}, {}), one = car()
    hayFall.take()
    wigs.update([one], 1 / 60)
    hayFall.shower(0, 0, .75)
    const list = (wigs as unknown as { list: ({ fell: number, hay: number, age: number, owed: number, grass: number } | undefined)[] }).list
    let still = 0
    for (let i = 0; i < 60 * (mopFor + .2); i++) {
      wigs.update([one], 1 / 60)
      // Before every single step, so also just before a clump goes.
      const was = structuredClone({ ...list[0], car: 0, frame: 0 }), flying = thrown.length
      wigs.update([one], 0)
      assert.deepEqual(structuredClone({ ...list[0], car: 0, frame: 0 }), was)
      assert.equal(thrown.length, flying)
      if (was.hay! > 0 && was.hay! < was.fell!) still++
    }
    assert.ok(still > 80, 'it slid meanwhile')
    assert.equal(thrown.length, Math.floor(.75 * clumps), 'and still all of it went')
    assert.ok(thrown.every(grain => grain.every(Number.isFinite)))
    // Hay that comes down in a pause lies on the car when the game goes on.
    hayFall.shower(0, 0, .75)
    wigs.update([one], 0)
    assert.equal(wigs.worn(one.root)!.hay, 0)
    wigs.update([one], 1 / 60)
    assert.ok(wigs.worn(one.root)!.hay > .7)
    wigs.dispose()
  } finally { aloft.air = before }
})

test('straws come from long grass: not from the beach, the open heath or a mown field', () => {
  const track = racingTracks.find(t => t.id === 'saebol')!, land = terrainFor(track)
  const origin = new T.Vector2((track.lon + 23.69) * 45400, (66.04 - track.lat) * 111500)
  let metres = 0
  const wake = new MeadowWake(land, origin, { random: () => .5, toss() {} } as unknown as MeadowFluff, { gather: (_: T.Object3D, much: number) => { metres += much * 100 } } as unknown as MeadowWigs)
  const drive = (x: number, z: number) => {
    const who = {}
    metres = 0
    for (let k = 0; k < 2; k++) wake.drive(who, { x: x + k * .5, y: land.height(x, z), z, nx: 1, nz: 0, rear: 1.4, track: .8, right: .9, ahead: 2.2, speed: 15 }, k / 30, 1 / 30)
    return metres > 0
  }
  const cut = (x: number, z: number) => mown(x + origin.x, z + origin.y)
  let sand = 0, field = 0, verge = 0, caughtSome = 0
  for (let d = 0; d < track.length; d += 20) {
    const { position, right } = track.at(d)
    for (let across = -400; across <= 400; across += 5) {
      const x = position.x + right.x * across, z = position.z + right.z * across, edge = land.roadEdge(x, z)
      if (edge < 2.2) continue
      if (land.sand(x, z) > .5) { sand++; assert.ok(!drive(x, z), 'sand at ' + [x, z]) }
      else if (cut(x, z) && cut(x + .5, z)) { field++; assert.ok(!drive(x, z), 'a field at ' + [x, z]) }
      else if (edge < 4 && land.roadEdge(x + .5, z) < 4.4 && land.sand(x, z) === 0 && !land.inYard(x, z, 2) && land.height(x, z) > 4 && land.nearbyRiver(x, z) > 20) { verge++; caughtSome += +drive(x, z) }
    }
  }
  assert.ok(sand > 50 && field > 50 && verge > 20, [sand, field, verge].join())
  assert.ok(caughtSome > .9 * verge, caughtSome + ' of ' + verge)
})

test('hay lies on a car only when the bale has burst over it, and is gone five seconds later', () => {
  const wigs = new MeadowWigs({}, {}), one = car(), [hay, nose] = wigs.root.children as T.Mesh<T.InstancedBufferGeometry>[]
  hayFall.take()
  wigs.update([one], .05)
  // Beside the door, behind the boot.
  hayFall.shower(2.4, 0, 1); hayFall.shower(0, 4, 1)
  wigs.update([one], .05)
  assert.equal(wigs.worn(one.root)!.hay, 0)
  hayFall.shower(.3, -1, .75)
  wigs.update([one], .05)
  assert.ok(wigs.worn(one.root)!.hay > .7 && hay.visible && !nose.visible)
  // Every straw lies on the car, not beside or inside it.
  const { perch } = hay.geometry.attributes
  for (let i = 0; i < clumps * straws; i++) assert.ok(Math.abs(perch.getX(i)) < 1.05 && Math.abs(perch.getZ(i)) < 2.4 && perch.getY(i) > .6 && perch.getY(i) < 1.7)
  drive(wigs, one, 4, 3)
  assert.ok(wigs.worn(one.root)!.hay > .7)
  let last = 1
  for (let i = 0; i < 30; i++) { drive(wigs, one, 4, .05); const now = wigs.worn(one.root)!.hay; assert.ok(now <= last && last - now < .3, 'straw by straw'); last = now }
  drive(wigs, one, 4, mopFor - 4.4)
  assert.equal(wigs.worn(one.root)!.hay, 0)
  assert.ok(!hay.visible)
  // A new race starts clean.
  hayFall.shower(one.root.position.x, one.root.position.z, .75)
  wigs.update([one], .05)
  assert.ok(hay.visible)
  wigs.reset()
  wigs.update([one], .05)
  assert.deepEqual(wigs.worn(one.root), { hay: 0, grass: 0 })
  assert.ok(wigs.root.children.every(m => !m.visible))
  // More cars than can wear one are no trouble.
  const pack = Array.from({ length: heads + 3 }, (_, i) => car(i * 5, 0))
  for (let i = 0; i < heads + 3; i++) wigs.update([one, ...pack], .05)
  wigs.dispose()
})
