import { strict as assert } from 'node:assert'
import test from 'node:test'
import { InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { dwelling } from '../src/farm-buildings'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'

test('Samkomuhúsið faces its lane with the eight tall windows on the south wall', () => {
  const kit = new FarmKit(() => 0, 'day')
  const [, , , bearing, width, length] = parcels.find(([id]) => id === 'vonarland')!
  const hall = kit.world.at(0, 0, 0, (180 - bearing) * Math.PI / 180)
  dwelling(hall, 'vonarland', width, length)
  const boxes = kit.finish().getObjectByName('Farms · box')
  assert.ok(boxes instanceof InstancedMesh)
  const windows: Vector3[] = []
  const pose = new Matrix4()
  for (let i = 0; i < boxes.count; ++i) {
    boxes.getMatrixAt(i, pose)
    // Select thin glazing independently of glass colour. The narrow
    // strip of glass in the door is smaller than a window.
    const size = new Vector3().setFromMatrixScale(pose)
    if (size.x > .36 && size.y > .52 && size.z < .05) {
      const centre = new Vector3().setFromMatrixPosition(pose)
      if (centre.y < 5) windows.push(centre) // exclude cloth above the ridge
    }
  }
  const south = windows.filter(p => p.z > width / 2)
  const north = windows.filter(p => p.z < -width / 2)
  const entry = windows.filter(p => p.x > length / 2)
  assert.equal(windows.length, 13)
  assert.equal(south.length, 8)
  assert.equal(north.length, 2)
  assert.ok(north.every(p => p.x > 0))
  assert.equal(entry.length, 3)
  assert.equal(entry.filter(p => p.y > 3.5).length, 1)
  assert.ok(windows.every(p => p.x > -length / 2))
})

test('the hall’s stepped footing, eaves and verge boards stay inside the existing trim envelope', () => {
  const [, , , , width, length] = parcels.find(([id]) => id === 'vonarland')!
  const kit = new FarmKit(() => 0, 'day')
  dwelling(kit.world, 'vonarland', width, length)
  const boxes = kit.finish().getObjectByName('Farms · box')
  assert.ok(boxes instanceof InstancedMesh)
  const parts = Array.from({length: boxes.count}, (_, i) => {
    const pose = new Matrix4()
    boxes.getMatrixAt(i, pose)
    const at = new Vector3().setFromMatrixPosition(pose)
    const size = new Vector3().setFromMatrixScale(pose)
    const e = pose.elements
    const top = at.y + (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) / 2
    return {at, size, top, bottom: 2 * at.y - top}
  })

  // Two broad steps meet the grass and the painted wall without thin overlays.
  const base = parts.filter(p => p.size.x > width && p.size.z > length && p.top < 1)
    .sort((a, b) => a.top - b.top)
  assert.equal(base.length, 2)
  const [foot, ledge] = base
  assert.ok(foot.bottom < 0 && foot.top > .1 && foot.top < .2)
  assert.ok(ledge.bottom < foot.top && ledge.top > .32 && ledge.top < .39)
  assert.ok(foot.size.x - ledge.size.x > .04 && foot.size.z - ledge.size.z > .04)
  assert.equal(parts.filter(p => p.size.x > width && p.size.z > length && p.top > .4 && p.top < 3).length, 0)

  for (const side of [-1, 1]) {
    const trim = parts.filter(p => side * p.at.x > width / 2 && p.size.z > length - .1)
    assert.equal(trim.length, 2)
    for (const p of trim) {
      assert.ok(p.bottom > 2.9 && p.top < 3.38, 'clear the window heads and stay under the roof')
      assert.ok(Math.abs(p.at.x) + p.size.x / 2 < width / 2 + .39, 'inside the Christmas lights')
    }
    const verge = parts.filter(p => side * p.at.z > length / 2 && p.size.x > width / 2 && p.top > 5)
    assert.equal(verge.length, 2)
    for (const p of verge) {
      assert.ok(p.size.y > .24 && p.top < 5.65)
      assert.ok(Math.abs(p.at.z) + p.size.z / 2 < length / 2 + .36, 'behind the entrance garlands')
    }
  }
})

test('the hall shares feathered wall shading with the ground contact draw, behind the glass', () => {
  const kit = new FarmKit(() => 0, 'day')
  const [, , , , w, d] = parcels.find(([id]) => id === 'vonarland')!
  dwelling(kit.world, 'vonarland', w, d)
  const root = kit.finish()
  const shade = root.getObjectByName('Farm contact shadows')
  const boxes = root.getObjectByName('Farms · box')
  assert.ok(shade instanceof Mesh && boxes instanceof InstancedMesh)
  const ray = new Raycaster()
  const tint = shade.geometry.getAttribute('color')
  const opacity = (x: number, y: number, rear = false) => {
    if (rear) ray.set(new Vector3(x, y, -10), new Vector3(0, 0, 1))
    else ray.set(new Vector3(10, y, x), new Vector3(-1, 0, 0))
    const hits = ray.intersectObject(shade)
    assert.ok(hits.length <= 1, 'no overlapping wash')
    if (!hits.length) return 0
    const {face, barycoord} = hits[0]
    assert.ok(face && barycoord)
    return tint.getW(face.a) * barycoord.x + tint.getW(face.b) * barycoord.y + tint.getW(face.c) * barycoord.z
  }
  const eave = opacity(-2, 2.99)
  assert.ok(eave > .12 && eave <= .18)
  assert.ok(opacity(-2, 2.82) < eave && opacity(-2, 2.82) > .04)
  assert.equal(opacity(-2, 2.65), 0)
  assert.equal(opacity(-2, 1.6), 0)
  assert.ok(opacity(-2, .42) > opacity(-2, .8))
  for (const x of [-w / 4, w / 4]) {
    assert.ok(opacity(x, 4.3, true) > opacity(x, 3.86, true))
    assert.equal(opacity(x, 2, true), 0)
  }
  for (const z of [1.55, 3.66]) {
    ray.set(new Vector3(10, 2.46, z), new Vector3(-1, 0, 0))
    const pane = ray.intersectObject(boxes)[0]
    const wash = ray.intersectObject(shade)[0]
    assert.ok(pane && !wash)
  }
})
