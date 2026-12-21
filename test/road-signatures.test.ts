import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import type { Tune } from '../src/types'
import { makeVehicle } from '../src/vehicle'

function fascia(id: string, kit: Tune['kit']) {
  const car = cars.find(c => c.id === id)!
  const { lamps } = makeVehicle(car, { ...makeTune(car), kit })
  const shell = lamps.frame.children.filter(o => o instanceof Mesh && !o.material.transparent)
  const back = lamps.exhaust[2] - .31
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1), 0, .8)
  const sample = (x: number, y: number, end: 1 | -1 = 1) => {
    ray.ray.direction.z = -end
    ray.ray.origin.set(x, y, end * (back + .36))
    const hit = ray.intersectObjects(shell, false)[0]
    assert.ok(hit, id)
    return hit
  }
  return { lamps, back, sample }
}

test('each model’s signature leaves both projectors and brake banks visible', t => {
  activateGraphics({ quality: 'high' })
  t.after(() => activateGraphics({ quality: 'low' }))
  // Sight along the physical lamp axes, including the narrower rally
  // pressing. Probe the bar, bow and twin stack separately at chase height.
  for (const id of ['cx30', 'cx3', 'legacy01', 'legacy03', 'volvo', 'lancer', 'corolla']) {
    for (const kit of ['street','rally'] as const) {
      const { lamps: { front: [fx,fy], rear: [x,y] }, sample } = fascia(id, kit)
      for (const s of [-1,1]) {
        assert.equal(sample(s*fx, fy, -1).object.name, 'Projectors', id)
        if (id === 'legacy01' || id === 'corolla' || id === 'lancer') {
          assert.equal(sample(s*(fx+.155), fy, -1).object.name, 'Turn signals', id)
        }
        const face = (at:number, rise:number) => sample(s*at, y+rise).object.name
        assert.equal(face(x,0), 'Stop lamps', id)
        if (id === 'legacy01') {
          assert.equal(face(.24,.04), 'Running lamps')
          assert.equal(face(.45,.06), 'Running lamps')
        } else if (id === 'legacy03') {
          assert.equal(face(.48,.04), 'Running lamps')
          assert.equal(face(.48,-.06), 'Running lamps')
        } else if (id === 'lancer') {
          assert.equal(face(.352,0), 'Stop lamps')
          assert.notEqual(face(.453,0), 'Stop lamps')
          assert.equal(face(.695,.02), 'Turn signals')
        } else if (id === 'cx30') {
          assert.equal(face(.416,-.02), 'Running lamps')
        }
      }
    }
  }
})

test('the two Mazda turbo heat shields leave all four rolled edges and bores open', () => {
  for (const id of ['cx30','cx3']) {
    const { lamps, back, sample } = fascia(id, 'turbo')
    for (const x of [-.654,-.508,.508,.654]) for (let i = 0; i < 10; i++) {
      const angle = i*Math.PI/5
      const at = (r:number) => sample(x + r*Math.cos(angle), lamps.exhaust[1] + r*Math.sin(angle))
      const rim = at(.059*.926), bore = at(.059*.7)
      assert.equal(rim.object.name, 'Polished alloy', id)
      assert.equal(bore.object.name, 'Recesses', id)
      assert.ok(Math.abs(rim.point.z - back - .034) < .001, id)
      assert.ok(rim.point.z - bore.point.z > .012, id)
    }
  }
})
