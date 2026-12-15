import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { terrainFor } from '../src/terrain-height'
import { cameraPath, tourStops } from '../src/tour'
import { viewpoints } from '../src/viewpoints'

test('all four scenic glides clear the water and valley floor and end in the right photo list', () => {
  assert.deepEqual(tourStops.map(s => s.track.id), ['brekka','hals','villingadalur','saebol'])
  for (const stop of tourStops) {
    const { from, to, focus, fov } = cameraPath(stop)
    const eye = new Vector3()
    const land = terrainFor(stop.track)
    for (let i = 0; i <= 540; ++i) {
      eye.lerpVectors(from, to, i / 540)
      assert.ok(eye.y > Math.max(land.water,land.height(eye.x,eye.z)) + 1.5, stop.name)
    }
    const shot = viewpoints(stop.track).at(-1)!
    assert.ok(shot.name.startsWith(stop.name))
    assert.deepEqual(shot.position, from.lerp(to, .5))
    assert.deepEqual(shot.target, focus)
    assert.equal(shot.fov, fov)
  }
})

test('the mapped northern lip of Þorsteinshorn stays in the shot throughout the crossing', () => {
  const stop = tourStops[1]
  const { from, to, focus, fov } = cameraPath(stop)
  const x = (-23.66696-stop.track.lon)*45400
  const z = (stop.track.lat-66.00836)*111500
  const land = terrainFor(stop.track)
  const lip = new Vector3(x,land.height(x,z),z)
  for (let i=0; i<=60; i++) {
    const eye=from.clone().lerp(to,i/60)
    const aim=focus.clone().sub(eye)
    const sight=lip.clone().sub(eye)
    assert.ok(aim.angleTo(sight) < fov*Math.PI/360)
    for (let k=1; k<200; k++) {
      const p=eye.clone().lerp(lip,k/200)
      assert.ok(p.y>land.height(p.x,p.z))
    }
  }
})
