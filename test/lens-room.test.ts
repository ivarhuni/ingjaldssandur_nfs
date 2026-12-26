import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Vector3 } from 'three'
import { courseCard } from '../src/course-cards'
import { GridDetail, keptByLens, keptOfShare, lensGap, lensShare, shareOfPicture } from '../src/grid-detail'
import { directCamera, makeLens, makeRide, pieceShot, posePieceAt, rideAt } from '../src/set-piece-director'
import { racingTracks } from '../src/tracks'
import type { VehicleModel } from '../src/types'

test('a rival within two metres of the lens is going, and one beside the road is whole', () => {
  const root = new Object3D(), eye = new Vector3(0, 2.2, 0), kept = () => keptByLens(eye, root, .9, 2.2, false)
  root.position.set(.4, 0, -1)
  assert.equal(kept(), 0, 'the lens is inside it')
  root.position.set(.9 + 2, 0, 0)
  assert.ok(kept() > 0 && kept() < .6, 'two metres beside it')
  root.position.set(.9 + lensGap.whole + .1, 0, 0)
  assert.equal(kept(), 1)
  // Turned across the road its tail is the near end.
  root.position.set(2.6, 0, 0)
  const along = kept()
  root.rotation.y = Math.PI / 2
  root.updateMatrixWorld()
  assert.ok(kept() < along)
  let last = 0
  root.rotation.y = 0
  for (let x = 2; x < 5; x += .02) {
    root.position.x = x
    assert.ok(kept() >= last && kept() - last < .06, 'it goes in steps nobody sees')
    last = kept()
  }
})

test('a rival that covers more than a sixth of the picture lets the road show through, and the pack ahead stays whole', () => {
  const lens = new PerspectiveCamera(59, 16 / 9, .1, 5000), root = new Object3D()
  lens.position.set(0, 2.4, 0)
  lens.lookAt(0, 1.6, -10)
  lens.updateMatrixWorld()
  const share = (x: number, z: number, tall: boolean) => {
    root.position.set(x, 0, z)
    return shareOfPicture(lens, root, tall ? 1.27 : .99, 2.23, tall)
  }
  // His own lane ahead, and the next one: a car, then a tractor as at the start of Flugvöllur.
  assert.equal(keptOfShare(share(0, -14, false), 30), 1)
  assert.equal(keptOfShare(share(4, -9, false), 30), 1)
  assert.ok(share(3.2, -3.4, true) > lensShare.whole, 'a tractor beside him: ' + share(3.2, -3.4, true).toFixed(3))
  assert.equal(share(0, 9, true), 0, 'behind the lens')
  assert.ok(Math.abs(keptOfShare(lensShare.thin, 30) - lensShare.least) < 1e-9 && keptOfShare(1, 30) >= lensShare.least, 'he is still a car')
  assert.equal(keptOfShare(1, 0), 1, 'on the grid everybody is whole')
  let last = 1
  for (let z = -14; z < -3; z += .05) {
    const kept = keptOfShare(share(3.2, z, true), 30)
    assert.ok(Math.abs(kept - last) < .1, 'it goes in steps nobody sees')
    last = kept
  }
})

test('a fading rival is one body, and whole again after the picture', () => {
  const car = {} as VehicleModel, close = new Group(), material = new MeshStandardMaterial()
  material.userData.kept = {value: 1}
  const shape = {distant: new BufferGeometry(), near: new BufferGeometry()}, distant = new Mesh(shape.distant, material)
  distant.visible = false
  const grid = Object.assign(Object.create(GridDetail.prototype), {entries: [{car, close, distant, rival: {shape}}], faded: []}) as GridDetail
  assert.equal(grid.fade({} as VehicleModel, .5), false, 'a person is no rival')
  assert.equal(grid.fade(car, .4), true)
  assert.deepEqual([close.visible, distant.visible, material.userData.kept.value], [false, true, .4])
  assert.equal(distant.geometry, shape.near, 'the wheels beside the lens are those of far away')
  grid.whole()
  assert.deepEqual([close.visible, distant.visible, material.userData.kept.value], [true, false, 1])
  assert.equal(distant.geometry, shape.distant)
})

test('all the way round a loop the own car stays in the middle third of the picture', () => {
  let loops = 0
  for (const track of racingTracks) for (const spec of courseCard(track)?.pieces ?? []) {
    if (pieceShot(spec) !== 'side' || spec.profile !== 'loop') continue
    loops++
    for (const [split, aspect] of [[false, 1.54], [false, 1.78], [true, .8]] as const) for (const lane of [-2.5, 0, 2.5]) for (let k = 0; k <= 60; k++) {
      const at = spec.start + spec.span * k / 60, frame = track.at(at), road = track.at(at)
      frame.position.addScaledVector(road.right, lane)
      const pose = {lift: 0, pitch: 0, compression: 0, airborne: false}
      posePieceAt(track, at, lane, 55, frame, pose)
      const here = frame.position.clone()
      const eye = here.clone().addScaledVector(road.forward, -7), target = here.clone().addScaledVector(road.forward, 10)
      eye.y += 2.5
      target.y += .6
      const lens = Object.assign(makeLens(), {here, eye, target, forward: road.forward, right: road.right, split, motion: true, lateral: lane, tilts: true})
      directCamera(track, at, rideAt(track, at, makeRide()), lens)
      const camera = new PerspectiveCamera(59, aspect, .1, 5000)
      camera.position.copy(eye)
      camera.up.copy(lens.above)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      const x = here.clone().project(camera).x
      assert.ok(Math.abs(x) <= 1 / 3, `${track.id} at ${k}/60, ${split ? 'half a' : 'a whole'} picture: ${x.toFixed(2)}`)
    }
  }
  assert.ok(loops >= 2)
})