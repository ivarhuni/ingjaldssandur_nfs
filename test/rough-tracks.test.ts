import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D } from 'three'
import { cars } from '../src/cars'
import { HeathTracks } from '../src/rough-tracks'
import { landAt } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'
import type { Racer, VehicleModel } from '../src/types'

const track = racingTracks.find(t => t.id === 'saebol')!, cx30 = cars.find(c => c.id === 'cx30')!
function drive(tracks: HeathTracks, r: Racer, from: number, to: number, more: (s: number) => Partial<Racer> = () => ({})) {
  const root = new Object3D(), car = { root, axles: { front: -1.3, rear: 1.3, radius: .33, rearTyre: { x: .78, width: .24 } } } as unknown as VehicleModel
  for (let s = from; s < to; s += .4) {
    Object.assign(r, { distance: s, heath: 1, air: 0 }, more(s))
    const f = track.at(s)
    root.position.copy(f.position).addScaledVector(f.right, 14)
    root.rotation.y = Math.atan2(-f.forward.x, -f.forward.z)
    root.updateMatrixWorld()
    tracks.mark([r], [car])
  }
}
const racer = () => ({ car: cx30, distance: 0, lateral: 14, speed: 40, yaw: 0, steer: 0, brake: false, boost: false, finished: null }) as Racer

test('two ruts lie on the ground where the wheels went, as long as the race lasts', () => {
  const tracks = new HeathTracks(track, false, false), land = landAt(track), r = racer()
  drive(tracks, r, 200, 260)
  const n = tracks.laid, place = tracks.mesh.geometry.getAttribute('position')
  assert.ok(n >= 2 * 60 / 2 && n <= 2 * 60 / 1.4 + 2, n + ' strips')
  assert.equal(tracks.mesh.geometry.drawRange.count, 6 * n)
  for (let i = 0; i < 4 * n; i++) {
    const high = place.getY(i) - land.height(place.getX(i), place.getZ(i))
    assert.ok(high > 0 && high < .06, 'on the ground')
  }
  const reach = tracks.reach(n - 2)!
  assert.ok(reach.max.x - reach.min.x < 6 && reach.max.z - reach.min.z < 6)
  assert.equal(tracks.reach(n), undefined)
  tracks.reset()
  assert.equal(tracks.laid, 0)
  assert.equal(tracks.mesh.geometry.drawRange.count, 0)
  assert.equal(tracks.era, 1)
})

test('no rut on the road, none under a flight, and none across a gap', () => {
  const tracks = new HeathTracks(track, true, true), r = racer()
  drive(tracks, r, 200, 230, () => ({ heath: 0 }))
  assert.equal(tracks.laid, 0)
  drive(tracks, r, 230, 260, () => ({ air: .8 }))
  assert.equal(tracks.laid, 0)
  drive(tracks, r, 260, 280)
  const before = tracks.laid
  drive(tracks, r, 480, 482)
  assert.ok(tracks.laid - before <= 2, 'a car that is put somewhere else has not driven there')
})

test('a long race goes round the ring and keeps the newest ruts', () => {
  const tracks = new HeathTracks(track, false, true), r = racer()
  for (let k = 0; k < 5; k++) drive(tracks, r, 100, 2400)
  assert.ok(tracks.laid > 9000)
  assert.equal(tracks.mesh.geometry.drawRange.count, 6 * 9000)
  assert.ok(tracks.reach(tracks.laid - 4))
})
