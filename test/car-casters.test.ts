import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { CarCasters } from '../src/car-casters'
import { cars, isTractor, makeTune } from '../src/cars'
import { FrameList } from '../src/frame-list'
import { activateGraphics } from '../src/graphics'
import { GridDetail } from '../src/grid-detail'
import { Race, localGridSize } from '../src/race'
import { Shadows } from '../src/shadows'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

test.beforeEach(() => activateGraphics({ quality: 'high' }))
test.afterEach(() => activateGraphics({ quality: 'low' }))

type Cast = { name: string, side: T.Side, count: number, corners: number[] }

// Where a caster's first, middle and last faces stand in the world, in the
// winding the sun sees.
function corners(position: T.BufferAttribute, index: (i: number) => number, count: number, matrix: T.Matrix4, flip: boolean) {
  const p = new T.Vector3(), faces = Math.floor(count / 3), list: number[] = []
  for (const face of [0, faces >> 1, faces - 1]) {
    const order = flip ? [0, 2, 1] : [0, 1, 2]
    for (const k of order) list.push(...p.fromBufferAttribute(position, index(face * 3 + k)).applyMatrix4(matrix).toArray())
  }
  return { count, corners: list }
}

function separate(roots: T.Object3D[], sun?: T.Frustum): Cast[] {
  const list: Cast[] = []
  for (const root of roots) {
    root.updateMatrixWorld(true)
    root.traverseVisible(o => {
      if (!(o instanceof T.Mesh) || !o.castShadow || (sun && !sun.intersectsObject(o))) return
      const { geometry: g } = o, n = g.index?.count ?? g.attributes.position.count
      list.push({ name: o.name, side: o.material.side,
        ...corners(g.attributes.position, i => g.index ? g.index.getX(i) : i, n, o.matrixWorld, o.matrixWorld.determinant() < 0) })
    })
  }
  return list
}

function batched(casters: CarCasters): Cast[] {
  const list: Cast[] = [], matrix = new T.Matrix4()
  for (const batch of casters.batches) {
    if (!batch.visible) continue
    for (let slot = 0; slot < batch.instanceCount; slot++) {
      if (!batch.getVisibleAt(slot)) continue
      const { start, count } = batch.getGeometryRangeAt(batch.getGeometryIdAt(slot))!
      batch.getMatrixAt(slot, matrix).premultiply(batch.matrixWorld)
      list.push({ name: '', side: (batch.material as T.Material).side, ...corners(batch.geometry.attributes.position as T.BufferAttribute,
        i => batch.geometry.index!.getX(start + i), count, matrix, false) })
    }
  }
  return list
}
// Pair the casters up, to a tenth of a millimetre. Returns those without a partner.
function unmatched(have: Cast[], want: Cast[]) {
  const left = have.slice(), missing: string[] = []
  for (const w of want) {
    const at = left.findIndex(h => h.side === w.side && h.count === w.count && h.corners.every((v, i) => Math.abs(v - w.corners[i]) < 1e-4))
    if (at < 0) missing.push(w.name)
    else left.splice(at, 1)
  }
  return { missing, extra: left.map(c => c.name + ' ' + c.count) }
}

function grid() {
  const track = racingTracks[0], own = cars[0]
  const race = new Race(track, own, makeTune(own), false, 'pro', 0, false, undefined, undefined, false, localGridSize)
  const detail = new GridDetail(race)
  const models = race.racers.map((r, i) => {
    const car = i ? detail.rival(r.car, i) : makeVehicle(r.car, makeTune(r.car))
    Shadows.prepare(car.root)
    const at = track.at(r.distance)
    car.root.position.copy(at.position).addScaledVector(at.right, r.lateral)
    return car
  })
  const scene = new T.Scene().add(...models.map(c => c.root))
  return { race, detail, models, scene, roots: models.map(c => c.root as T.Object3D) }
}

function drive(models: ReturnType<typeof grid>['models'], step: number) {
  for (const [i, car] of models.entries()) {
    car.root.position.z += .3 * i
    car.root.rotateY(.05 * (i - 4))
    car.update(1 / 60, 10 + 3 * i + step, Math.sin(step + i), i % 2 > 0, i % 3 > 0, true, .01)
  }
}
function volume(at: T.Vector3, radius: number) {
  const lens = new T.OrthographicCamera(-radius, radius, radius, -radius, .5, 380)
  lens.position.copy(at).add(new T.Vector3(90, 120, 110))
  lens.lookAt(at)
  lens.updateMatrixWorld()
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse))
}

test('one batch casts the same faces from the same places as every part of the grid on its own', () => {
  const { detail, models, roots } = grid()
  const twin = grid()
  const casters = new CarCasters(roots)
  let near = 0
  for (let step = 0; step < 6; step++) {
    for (const set of [{ detail, models }, twin]) {
      drive(set.models, step)
      set.detail.follow(set.models)
      // The bumper lens hides the player, and a blocked view hides a rival.
      set.models[0].root.visible = step !== 2
      set.models[3].root.visible = step !== 4
    }
    const want = separate(twin.roots), rest = separate(roots)
    casters.follow()
    assert.deepEqual(unmatched([...rest, ...batched(casters)], want), { missing: [], extra: [] }, 'step ' + step)
    // What is left casts through its own draw: the drivers.
    assert.ok(rest.every(c => c.name === 'Driver and steering wheel'), rest.map(c => c.name).join())
    near = Math.max(near, want.length)
  }
  assert.ok(near > 60)
  assert.ok(casters.batches.length <= 3)
  casters.dispose()
})

test('a distant rival leans and steers with the hidden close car it stands in for', () => {
  const { race, detail, models, scene } = grid()
  scene.updateMatrix()
  scene.matrixAutoUpdate = false
  const list = new FrameList(scene, [])
  const tractors = new Set(models.filter((_, i) => isTractor(race.racers[i].car)).map(car => car.root))
  let bodies = 0, steered = 0
  for (let step = 0; step < 4; step++) {
    drive(models, step)
    for (const [i, car] of models.entries()) car.root.position.x = i * 60
    detail.follow(models)
    scene.updateMatrixWorld()
    for (const { root, lamps } of models.slice(1)) {
      const close = root.getObjectByName('Racing detail')!, distant = root.getObjectByName('Distant rival')!
      assert.deepEqual([close.visible, distant.visible], [false, true])
      // The distant shaders read these two matrices by reference.
      for (const node of [lamps.frame, root.getObjectByName('Steering knuckle')]) {
        if (!node || (node !== lamps.frame && !tractors.has(root))) continue
        assert.deepEqual(node.matrix, new T.Matrix4().compose(node.position, node.quaternion, node.scale))
        if (node === lamps.frame) bodies++
        else if (Math.abs(node.rotation.y) > .01) steered++
      }
      // Clear cab glass hangs from the distant body in the sprung frame.
      for (const panes of distant.children)
        assert.deepEqual(panes.matrixWorld, new T.Matrix4().multiplyMatrices(distant.matrixWorld, lamps.frame.matrix))
    }
  }
  assert.ok(bodies === 44 && steered > 4, bodies + ' ' + steered)
  list.detach()
})

test('cars outside the sun\'s window cast nothing, and return with it', () => {
  const { detail, models, roots } = grid()
  detail.follow(models)
  for (const [i, car] of models.entries()) car.root.position.set(i * 40, 0, 0)
  for (const root of roots) root.updateMatrixWorld(true)
  const casters = new CarCasters(roots)
  const spots = () => new Set(batched(casters).map(c => Math.round(c.corners[0] / 40)))
  casters.follow(volume(new T.Vector3(0, 0, 0), 56))
  assert.ok(spots().has(0) && spots().has(1) && !spots().has(6))
  casters.follow(volume(new T.Vector3(240, 0, 0), 56))
  assert.ok(spots().has(6) && !spots().has(0))
  casters.follow(volume(new T.Vector3(0, 0, 5000), 56))
  assert.ok(casters.batches.every(b => !b.visible))
})

test('a part that leaves its car or changes its shape is not cast from the old place', () => {
  const { models, roots, detail } = grid()
  detail.follow(models)
  const casters = new CarCasters(roots)
  casters.follow()
  const before = batched(casters).length
  const body = models[0].root.getObjectByName('Bodywork') as T.Mesh, glass = models[0].root.getObjectByName('Privacy glass') as T.Mesh
  assert.ok(!body.castShadow && !glass.castShadow)
  body.removeFromParent()
  glass.geometry = new T.BoxGeometry()
  casters.follow()
  assert.equal(batched(casters).length, before - 2)
  assert.equal(glass.castShadow, true)
  models[2].root.removeFromParent()
  casters.follow()
  assert.ok(batched(casters).length < before - 2)
})

test('a rival beside the lens on Medium keeps his place in the batch', () => {
  activateGraphics({ quality: 'medium' })
  const { models, roots, detail } = grid(), distant = models[1].root.getObjectByName('Distant rival') as T.Mesh
  for (const [i, car] of models.entries()) car.root.position.x = i * 60
  detail.follow(models)
  const casters = new CarCasters(roots)
  casters.follow()
  const before = batched(casters).length, far = distant.geometry
  assert.ok(detail.fade(models[1], .5))
  assert.notEqual(distant.geometry, far)
  casters.follow()
  assert.deepEqual([batched(casters).length, distant.castShadow], [before, false], 'he casts on his own from now on')
  detail.whole()
  casters.follow()
  assert.deepEqual([distant.geometry, batched(casters).length], [far, before])
})

test('returning a car to the pool restores exactly its original casters', () => {
  const wheel = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
  const accent = wheel.clone()
  wheel.castShadow = true
  const car = new T.Group().add(wheel, accent)
  for (let lap = 0; lap < 2; lap++) {
    const shadows = new CarCasters([car])
    assert.equal(shadows.batches.length, 1)
    assert.deepEqual([wheel.castShadow, accent.castShadow], [false, false])
    shadows.dispose()
    assert.deepEqual([wheel.castShadow, accent.castShadow], [true, false])
  }
})

test('hidden lamps and replaced finishes cast only what is still visible', () => {
  const lamp = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
  lamp.castShadow = true
  const car = new T.Group().add(lamp)
  new T.Scene().add(car)
  const shadows = new CarCasters([car])
  const visible = () => { shadows.follow(); return batched(shadows).length }
  assert.equal(visible(), 1)
  lamp.material.visible = false
  assert.equal(visible(), 0)
  lamp.material.visible = true
  assert.equal(visible(), 1)
  lamp.material = new T.MeshStandardMaterial({ alphaTest: .4 })
  assert.equal(visible(), 0)
  assert.equal(lamp.castShadow, true)
  shadows.dispose()
})

test('custom depth draws stay separate and a reshaped panel leaves the batch immediately', () => {
  const panel = () => new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ map: new T.Texture() }))
  const body = panel(), vane = panel(), lamp = panel(), glass = panel(), badge = panel()
  vane.customDepthMaterial = new T.MeshDepthMaterial()
  vane.customDepthMaterial.onBeforeCompile = () => {}
  lamp.onBeforeShadow = () => {}
  glass.material.alphaTest = .3
  const car = new T.Group().add(body, vane, lamp, glass, badge)
  new T.Scene().add(car)
  Shadows.prepare(car)
  const shadows = new CarCasters([car])
  shadows.follow()
  assert.deepEqual(car.children.map(o => o.castShadow), [false, true, true, true, false])
  assert.equal(batched(shadows).length, 2)
  body.geometry.attributes.position.setX(0, 1)
  body.geometry.attributes.position.needsUpdate = true
  badge.onAfterShadow = () => {}
  shadows.follow()
  assert.deepEqual(car.children.map(o => o.castShadow), [true, true, true, true, true])
  assert.equal(batched(shadows).length, 0)
  shadows.dispose()
})
