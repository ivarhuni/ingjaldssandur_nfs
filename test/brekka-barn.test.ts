import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, InstancedMesh, LOD, Matrix4, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { brekkaBarn, finishBrekkaBarn } from '../src/brekka-barn'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { road624 } from '../src/road-624'
import { makeScenery } from '../src/scenery'
import type { SkyLight } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

// Inspect the assembled L in the tall wing's axes, with the road on +Z.
function model(light: SkyLight, skip?: string) {
  const kit = new FarmKit(() => 0, light)
  const [, lat, lon, axis] = parcels.find(([part]) => part === 'garage')!
  for (const [part, y, x, bearing, w, d, , dx = 0, dz = 0] of parcels.slice().reverse()) {
    if (part === skip || (part !== 'garage' && part !== 'sheepFront' && part !== 'sheepBack')) continue
    assert.deepEqual([y, x], [lat, lon])
    const p = kit.world.at(0, 0, 0, (axis - bearing) * Math.PI / 180).at(dx, 0, dz)
    brekkaBarn(p, part, w, d)
  }
  finishBrekkaBarn(kit)
  const group = kit.finish()
  group.updateMatrixWorld()
  const skin = group.getObjectByName('Brekka · fjárhús')
  assert.ok(skin instanceof Mesh)
  const solids = group.children.filter(child => child instanceof InstancedMesh)
  const { position, normal, finish } = skin.geometry.attributes
  const panels = []
  for (let i = 0; i < position.count; i += 4) {
    const a = new Vector3().fromBufferAttribute(position, i)
    const b = new Vector3().fromBufferAttribute(position, i + 2)
    const n = new Vector3().fromBufferAttribute(normal, i)
    assert.ok(n.length() > .999 && a.distanceTo(b) > .1)
    panels.push({ kind: finish.getX(i), n, centre: a.clone().lerp(b, .5), width: Math.hypot(b.x - a.x, b.z - a.z) })
  }
  return { group, skin, solids, panels }
}

test('the road sees seven inset sheep-house windows and a small end door beside the garage', () => {
  const { skin, solids, panels } = model('day')
  const windows = panels.filter(p => p.kind === 2).sort((a, b) => a.centre.x - b.centre.x)
  assert.equal(windows.length, 7)
  for (const [i, { n, centre, width }] of windows.entries()) {
    assert.ok(n.z > .99 && centre.z > 1.3 && centre.z < 1.5 && centre.y < 1.4)
    assert.ok(width > 1.5 && width < 1.8)
    if (i) assert.ok(Math.abs(centre.x - windows[i - 1].centre.x - 2.9) < .1)
    const sight = new Raycaster(new Vector3(centre.x, centre.y, 22), new Vector3(0, 0, -1))
    const first = sight.intersectObjects([skin, ...solids])[0]
    assert.equal(first.object, skin)
    assert.ok(first.point.distanceTo(centre) < .001)
  }
  const south = panels.filter(p => p.kind === 6 && p.n.z > .99)
  assert.equal(south.length, 2)
  assert.ok(south.some(p => p.width > 3.5 && p.centre.z > 17.8 && p.centre.x < -11))
  assert.ok(south.some(p => p.width < 1.3 && p.centre.x > windows.at(-1)!.centre.x))
})

test('the tall hay doors hang on a sliding track with vertical battens across both leaves', () => {
  const { solids } = model('day')
  const boxes = solids.find(m => m.name === 'Farms · box')!
  const pose = new Matrix4(), size = new Vector3(), point = new Vector3()
  let track = 0, left = 0, right = 0
  for (let i = 0; i < boxes.count; i++) {
    boxes.getMatrixAt(i, pose)
    size.setFromMatrixScale(pose)
    point.setFromMatrixPosition(pose)
    if (point.z < 18.08 || point.y > 3.8 || point.y < .2) continue
    if (size.x > 3.5) {
      assert.ok(point.y > 3.54 && size.x > 5.8)
      track++
    }
    if (size.y > 3.3 && size.x < .06) {
      if (point.x < -12.3) left++
      if (point.x > -12.1) right++
    }
  }
  assert.ok(track > 0 && left >= 5 && right === left)
})

test('rejecting any one parcel keeps the remaining roof folds, siding and glass in one draw', () => {
  for (const skip of ['garage', 'sheepFront', 'sheepBack']) {
    const { group, panels } = model('day', skip)
    assert.equal(group.children.filter(child => child instanceof LOD).length, 1)
    assert.equal(panels.filter(p => p.kind === 1).length, 8)
    assert.equal(panels.filter(p => p.kind === 2).length, skip === 'sheepFront' ? 0 : 7)
    assert.equal(panels.filter(p => p.kind === 6).length, skip === 'garage' ? 7 : skip === 'sheepFront' ? 5 : 6)
  }
})

test('two low gables each have three recessed bays and the taller wing has a separate side entrance', () => {
  const { panels, skin, solids } = model('rain')
  const east = panels.filter(p => p.kind === 6 && p.n.x > .99)
  const pens = east.filter(p => p.centre.x > 15)
  assert.equal(pens.length, 6)
  assert.equal(east.length, 7)
  assert.ok(east.some(p => p.centre.x < -9 && p.centre.z > 2))
  for (const middle of [-3.375, -13.125]) {
    const row = pens.filter(p => Math.abs(p.centre.z - middle) < 4.875)
    assert.equal(row.length, 3)
    for (const { centre } of row) {
      // Aim at a leaf, clear of the central joint and latch.
      const ray = new Raycaster(new Vector3(24, 1.36, centre.z + .3), new Vector3(-1, 0, 0))
      const hit = ray.intersectObjects([skin, ...solids])[0]
      assert.equal(hit.object, skin)
      assert.ok(Math.abs(hit.point.x - centre.x) < .001)
    }
  }
})

test('only Hlaða lights up, above the sliding doors and clear of the track', () => {
  const { solids, skin } = model('aurora')
  const lamps = solids.find(m => m.name === 'Farms · pane')!
  assert.equal(lamps.count, 10)
  const pose = new Matrix4(), point = new Vector3()
  for (let i = 0; i < lamps.count; i++) {
    lamps.getMatrixAt(i, pose)
    point.setFromMatrixPosition(pose)
    assert.ok(point.z > 18 && Math.abs(point.x + 12.2) < 3.2 && point.y > 3.75)
  }
  const { finish } = skin.geometry.attributes
  for (let i = 0; i < finish.count; i += 4) {
    if (finish.getX(i) === 2) assert.equal(finish.getY(i), 0, 'unlit glass in Fjárhúsin')
  }
  assert.ok(!model('day').solids.some(m => m.name === 'Farms · pane'))
})

test('one close finish gives way to the same three pitched roofs and painted sheets at distance', () => {
  for (const light of ['day', 'sunset', 'aurora', 'rain'] as const) {
    const { group, skin, solids, panels } = model(light)
    const lod = skin.parent
    assert.ok(lod instanceof LOD)
    assert.equal(group.children.filter(child => child instanceof LOD).length, 1)
    assert.equal(solids.find(m => m.name === 'Farms · gable')?.count, 3)
    assert.equal(panels.filter(p => p.kind === 1 && p.n.y > .9).length, 12)
    const camera = new PerspectiveCamera()
    camera.position.set(0, 3, 250)
    camera.updateMatrixWorld()
    lod.update(camera)
    assert.equal(skin.visible, false)
    function sheet(x: number, z: number) {
      const ray = new Raycaster(new Vector3(x, 12, z), new Vector3(0, -1, 0))
      const { object, instanceId, point } = ray.intersectObjects(solids)[0]
      assert.ok(object instanceof InstancedMesh && instanceId !== undefined)
      const color = new Color()
      object.getColorAt(instanceId, color)
      return { color, height: point.y }
    }
    for (const z of [-1.1, -10.85]) {
      const mint = sheet(-3, z), red = sheet(9, z)
      assert.ok(mint.color.g > mint.color.r && red.color.r > red.color.g)
      assert.ok(Math.abs(mint.height - red.height) < .01)
      assert.ok(sheet(-12.2, z).height > red.height + 1)
    }
  }
})

test('the assembled Brekka circuit and 624 both keep all nine thresholds on one dry grade', () => {
  for (const track of [tracks.find(t => t.id === 'brekka')!, road624]) {
    const land = terrainFor(track)
    const farms = makeScenery(track, 'day')
    farms.updateMatrixWorld()
    const skin = farms.getObjectByName('Brekka · fjárhús')
    assert.ok(skin instanceof Mesh)
    const { position, finish } = skin.geometry.attributes
    const heights = []
    for (let i = 0; i < position.count; i += 4) {
      if (finish.getX(i) !== 6) continue
      const sill = new Vector3().fromBufferAttribute(position, i).applyMatrix4(skin.matrixWorld)
      heights.push(sill.y)
      assert.ok(!land.wet(sill.x, sill.z))
      assert.ok(Math.abs(sill.y - land.height(sill.x, sill.z)) < .1)
    }
    assert.equal(heights.length, 9)
    assert.ok(Math.max(...heights) - Math.min(...heights) < .001)
  }
})
