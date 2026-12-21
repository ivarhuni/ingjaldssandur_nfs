import assert from 'node:assert/strict'
import test from 'node:test'
import type { ItemGate } from '../src/race-items'
import { TrackLanes } from '../src/track-lanes'
import { racingTracks } from '../src/tracks'

const pad = (distance: number, lateral = 0) => ({ kind: 'pad', distance, lateral, length: 14, width: 4, cooldown: 0 }) as unknown as ItemGate

test('two seats take turns with their own lanes without building a strip again', () => {
  const lanes = new TrackLanes(racingTracks[0], 'day', false)
  const first = [pad(120), pad(400, 2)], second = [pad(120), pad(400, 2)]
  let retired = 0
  const strips = [first, second].map(gates => {
    lanes.update(gates, 0)
    const { geometry } = lanes.mesh
    geometry.addEventListener('dispose', () => retired++)
    return geometry
  })
  assert.notEqual(strips[0], strips[1])
  for (let i = 0; i < 6; i++) {
    lanes.update(i % 2 ? second : first, i)
    assert.equal(lanes.mesh.geometry, strips[i % 2])
    assert.ok(lanes.mesh.visible)
  }
  assert.equal(retired, 0)
  // A seat whose lanes change gets a new strip, and only its old one retires.
  first.push(pad(700))
  lanes.update(first, 7)
  assert.ok(lanes.mesh.geometry.index!.count > strips[0].index!.count)
  lanes.update(second, 7)
  assert.equal(lanes.mesh.geometry, strips[1])
  assert.equal(retired, 1)
  // A third list, as after Retry, retires the one unused for longest.
  lanes.update([], 8)
  assert.equal(lanes.mesh.visible, false)
  lanes.update(second, 9)
  assert.equal(lanes.mesh.geometry, strips[1])
  assert.equal(retired, 1)
  lanes.mesh.material.dispose()
  assert.equal(retired, 2)
})
