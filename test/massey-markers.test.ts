import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, type Material, type MeshBasicMaterial } from 'three'
import { deltaE, tapeYellow, tapeZone } from '../src/arena-signal'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'

// R8, "Gult brotnar": the tape's yellow marks what breaks. A tractor's
// marker lamps are a deeper orange, clear of that yellow, so the Massey
// pushing a taped drift never wears the drift's colour.
test('the tractors\' amber marker lamps stay clear of the tape yellow', () => {
  let seen = 0
  for (const car of cars.filter(isTractor)) for (const kit of ['street','rally','turbo'] as const) {
    const { root } = makeVehicle(car,{...makeTune(car),kit})
    root.traverse(o => {
      if (!(o instanceof Mesh)) return
      for (const m of ([] as Material[]).concat(o.material)) {
        if (m.name !== 'Markers') continue
        seen++
        const hex = (m as MeshBasicMaterial).color.getHex()
        assert.ok(deltaE(hex,tapeYellow) >= tapeZone, car.id+' '+kit+' markers #'+hex.toString(16)+' at deltaE '+deltaE(hex,tapeYellow).toFixed(1))
      }
    })
  }
  assert.ok(seen > 0)
})
