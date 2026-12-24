import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { balloonUp } from '../src/item-farm-show'
import { Race } from '../src/race'
import type { ItemKind } from '../src/race-items'
import { TrackPowers } from '../src/track-powers'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { makeVehicle } from '../src/vehicle'

// Every prize has its one picture, and then the sky is the valley's again.
test.afterEach(() => activateGraphics({ quality: 'low' }))
const track = racingTracks.find(t => t.id === 'brekka')!, dt = 1 / 120
const go: Drive = { steer: 0, throttle: 1, brake: 0, boost: false, shiftUp: false, shiftDown: false, handbrake: false, clutch: 0, reset: false }
interface Inside { use(index: number, dt: number): void, botReady(): boolean }

/** What stands along the lap for everyone to pick up: the parcels and the glints over them. */
const roadPrizes = new Set(['Shields, cogs and stars', 'Glints and ground effects'])
/** Metres over the road that count as sky: over the highest cab and what is carried on it. */
const sky = 5
/** One use of this prize among cars that hold their speed: when it was last heard of, and until when something of it hung in the sky. */
function play(kind: ItemKind, ahead: readonly number[], seconds: number) {
  activateGraphics({ quality: 'high' })
  const r = new Race(track, cars[0], makeTune(cars[0]), false, 'club'), inside = r.items as unknown as Inside
  r.countdown = 0
  inside.botReady = () => false
  r.racers.forEach((d, i) => { d.distance = i ? 420 + (ahead[i - 1] ?? -200 - 9 * i) : 420; d.lateral = i % 2 ? .6 : -.6; d.speed = 34 })
  const fx = new TrackPowers(track, 'day'), roots = r.racers.map(d => makeVehicle(d.car, makeTune(d.car)).root), frame = makeTrackFrame()
  fx.bindCars(roots.map((root, i) => ({ root, id: r.racers[i].car.id })))
  const basis = new T.Matrix4(), up = new T.Vector3(), at = new T.Matrix4(), p = new T.Vector3()
  const pose = () => r.racers.forEach((d, i) => {
    track.at(d.distance, frame)
    roots[i].position.copy(frame.position).addScaledVector(frame.right, d.lateral)
    roots[i].quaternion.setFromRotationMatrix(basis.makeBasis(frame.right, up.crossVectors(frame.right, frame.forward), frame.forward.clone().negate()))
  })
  pose()
  fx.update(r, r, true, true)
  const state = r.items.states[0]
  state.held = kind
  state.rolling = 0
  inside.use(0, dt)
  let last = 0, seen = 0, high = 0, worst = '', went = 0
  const look = (name: string, t: number) => {
    const under = roots.reduce((best, root) => root.position.distanceToSquared(p) < best.position.distanceToSquared(p) ? root : best)
    if (p.y - under.position.y > sky) { high = t; worst = name }
  }
  for (let t = 0; t < seconds; t += 2 * dt) {
    for (let k = 0; k < 2; k++) {
      for (const d of r.racers) d.distance += d.speed * dt
      r.items.step(dt, go)
      for (const e of r.items.events) if (e.id > seen) {
        seen = e.id
        if (e.item !== kind) continue
        last = t
        if (e.kind === 'blast' && !went) went = t
      }
    }
    r.time += 2 * dt
    pose()
    fx.update(r, r, true)
    fx.root.updateMatrixWorld(true)
    fx.root.traverseVisible(node => {
      const mesh = node as T.InstancedMesh
      if (!mesh.isMesh || roadPrizes.has(mesh.name)) return
      if (mesh.isInstancedMesh) for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, at)
        at.premultiply(mesh.matrixWorld)
        p.setFromMatrixPosition(at)
        if (at.getMaxScaleOnAxis() > .02) look(mesh.name, t)
      }
      else if ((mesh.geometry as T.InstancedBufferGeometry).isInstancedBufferGeometry) {
        const spot = mesh.geometry.getAttribute('spot'), { instanceCount } = mesh.geometry as T.InstancedBufferGeometry
        if (spot) for (let i = 0; i < instanceCount; i++) { p.fromBufferAttribute(spot, i); look(mesh.name, t) }
      } else { p.setFromMatrixPosition(mesh.matrixWorld); look(mesh.name || mesh.parent?.name || 'part', t) }
    })
  }
  return { last, went, high, worst }
}

for (const kind of ['egg', 'slurry', 'waffle', 'crane', 'ram', 'elf', 'geyser', 'balloon'] as const) test('three seconds after ' + kind + ' the sky is clear', () => {
  const { went, last, high, worst } = play(kind, [22, 48, 75, -14, -30], 11)
  assert.ok(high <= (went || last) + 3, worst + ' hangs there until ' + high.toFixed(1) + ' s, it went off at ' + (went || last).toFixed(1))
})

test('with nobody ahead the iron and the magnet are out of the sky after a second and a half', () => {
  for (const kind of ['waffle', 'crane'] as const) {
    const { high, worst } = play(kind, [], 8)
    assert.ok(high > .5 && high < 1.7, kind + ': ' + worst + ' until ' + high.toFixed(1) + ' s')
  }
})

test('the tractor of balloons is up for two seconds', () => {
  const { high } = play('balloon', [], 8)
  assert.ok(high <= balloonUp + .1, high.toFixed(1))
})
