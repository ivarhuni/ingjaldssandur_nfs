import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { viewpoints } from '../src/viewpoints'

test('the descent photo stops frame both pairs of bends, the deck and the finish in route order', () => {
  const land = terrainFor(road624)
  const views = viewpoints(road624)
  // Surveyed road stations from production/road-624.md. Project both
  // switchback legs into the narrower 4:3 crop used on small screens.
  const stations = [
    [830, 990],
    [1416, 1530, 1649],
    [3601, 3750, 3867, 3941],
    [bridge - 4, bridge, bridge + 4],
    [7883, 8000],
    [road624.length],
  ]
  assert.equal(views.length, stations.length)
  assert.equal(new Set(views.map(view => view.name)).size, stations.length)
  const camera = new PerspectiveCamera(40, 4 / 3, .11, 6500)
  const p = new Vector3()
  for (const [i, { name, position, target, fov }] of views.entries()) {
    camera.position.copy(position)
    camera.lookAt(target)
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const d of stations[i]) {
      const subject = road624.at(d).position
      p.copy(subject).project(camera)
      assert.ok(Math.abs(p.x) < .88 && Math.abs(p.y) < .88 && Math.abs(p.z) < 1, name + ' crops ' + d)
      for (let j = 0; j < 100; ++j) {
        p.lerpVectors(position, subject, j / 100)
        assert.ok(p.y > Math.max(land.water, land.height(p.x, p.z)), name + ' obscures ' + d)
      }
    }
  }
})
