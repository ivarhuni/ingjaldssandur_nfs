import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { cx30Hood, cx30Shoulder } from '../src/cx30'
import { patches } from '../src/cx30-mesh'
import { makeVehicle } from '../src/vehicle'

test('Blender pressings roll in both directions and meet the original panel boundaries', () => {
  assert.ok(cx30Hood(0, -1.55) > .025)
  assert.ok(cx30Hood(.56, -1.55) < -.008)
  assert.ok(cx30Shoulder(.05, .32) < -.028)
  assert.ok(cx30Shoulder(1.35, .8) > .024)
  for (let i = 0; i <= 24; i++) {
    const u = i / 24
    const z = (u - .5) * 4.405
    assert.equal(cx30Hood(-u, -1.5), cx30Hood(u, -1.5))
    assert.equal(cx30Hood(1, z), 0)
    assert.equal(cx30Hood(u, -2.2025), 0)
    assert.equal(cx30Hood(u, -.965), 0)
    assert.equal(cx30Shoulder(z, 0), 0)
    assert.equal(cx30Shoulder(z, 1), 0)
    for (const s of [-1, 1]) assert.equal(cx30Shoulder(s * 2.2025, u), 0)
  }
  for (const { xyz, cols, rows } of patches) {
    assert.equal(xyz.length, 3 * (cols + 1) * (rows + 1))
    assert.ok(xyz.every(Number.isFinite))
  }
})

test('mirrored trim shares the body batches and leaves the front and rear optics clear on each kit', () => {
  const car = cars.find(c => c.id === 'cx30')!
  for (const kit of ['street', 'turbo', 'rally'] as const) {
    const vehicle = makeVehicle(car, { ...makeTune(car), kit })
    const body = vehicle.lamps.frame.children.filter(o => o instanceof Mesh && !o.material.transparent)
    const names = body.map(o => o.name)
    assert.equal(new Set(names).size, names.length)
    const floor = kit === 'rally' ? .195 : .143
    for (const s of [-1, 1]) {
      const sample = (end: number, x: number, height: number) => {
        const y = floor + height * ((end < 0 ? .817 : .963) - floor)
        const ray = new Raycaster(new Vector3(s * x, y, end * 2.6), new Vector3(0, 0, -end), 0, .7)
        return ray.intersectObjects(body, false)[0]?.object.name
      }
      assert.equal(sample(-1, .595, .777), 'Projectors')
      assert.equal(sample(-1, .59, .661), 'Polished alloy')
      assert.equal(sample(-1, .6, .41), 'Projectors')
      // The low rally plate crosses the centre of the recess, below the lamps.
      assert.equal(sample(-1, .34, .135), 'Recesses')
      assert.equal(sample(-1, .05, kit === 'rally' ? .135 : .31), 'Lettering')
      assert.equal(sample(1, .66, .82), 'Stop lamps')
      assert.equal(sample(1, .54, .815), 'Projectors')
    }
  }
})
