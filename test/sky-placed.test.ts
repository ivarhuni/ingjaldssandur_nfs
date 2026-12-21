import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { road624 } from '../src/road-624'
import { placeSkyLight, skyDirection } from '../src/sky'

test('a scene can place one preset sun before it builds and hand it back', () => {
  const preset = skyDirection(road624,'sunset')
  const real = new T.Vector3(Math.sin(324.5*Math.PI/180)*Math.cos(4.5*Math.PI/180),Math.sin(4.5*Math.PI/180),
    -Math.cos(324.5*Math.PI/180)*Math.cos(4.5*Math.PI/180))
  try {
    placeSkyLight('sunset',real.clone().multiplyScalar(3))
    const placed = skyDirection(road624,'sunset')
    assert.ok(placed.distanceTo(real)<1e-9)
    placed.set(0,1,0)
    assert.ok(skyDirection(road624,'sunset').distanceTo(real)<1e-9, 'callers get a copy')
    assert.ok(skyDirection(road624,'day').distanceTo(new T.Vector3(-.79,.51,.34).normalize())<1e-9)
  } finally { placeSkyLight('sunset') }
  assert.ok(skyDirection(road624,'sunset').distanceTo(preset)<1e-12)
})
