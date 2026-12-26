import assert from 'node:assert/strict'
import test from 'node:test'
import type { ItemGate } from '../src/race-items'
import { TrackLanes } from '../src/track-lanes'
import { racingTracks } from '../src/tracks'

const lane = (kind: 'pad' | 'mud') => (distance: number, lateral = 0) => ({ kind, distance, lateral, length: 14, width: 4, cooldown: 0 }) as unknown as ItemGate
const mud = lane('mud'), pad = lane('pad')

test('two seats take turns with their own lanes without building a strip again', () => {
  const lanes = new TrackLanes(racingTracks[0], 'day', false)
  const first = [mud(120), mud(400, 2)], second = [mud(120), mud(400, 2)]
  let retired = 0
  let bare = 0
  lanes.mesh.geometry.addEventListener('dispose', () => bare++)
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
  assert.equal(bare, 1, 'the empty strip it began with')
  // A seat whose lanes change gets a new strip, and only its old one retires.
  first.push(mud(700))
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

test('both seats drive over the same steel, and a race with other lanes puts down its own', () => {
  const lanes = new TrackLanes(racingTracks[0], 'day', false)
  const shown = () => lanes.root.children.filter(c => c.name === 'Boost lanes' && c.visible)
  lanes.update([pad(120), pad(400, 2)], 0)
  const [steel, ...others] = shown()
  assert.equal(others.length, 0)
  assert.equal(steel.children.length, 2)
  lanes.update([pad(120), pad(400, 2)], 1)
  assert.deepEqual(shown(), [steel])
  lanes.update([pad(300)], 1)
  assert.equal(shown().length, 1)
  assert.equal(shown()[0].children.length, 1)
  lanes.update([pad(500)], 1)
  assert.equal(lanes.root.children.length, 3, 'two seats need no more than two sets')
})
