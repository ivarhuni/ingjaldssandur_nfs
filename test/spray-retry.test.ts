import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Mesh, Uniform, type InstancedBufferGeometry, type ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge, approach, runout } from '../src/descent'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { roadStations, roadSurface } from '../src/road-surface'
import { makeSpray } from '../src/spray'
import type { Track } from '../src/types'
import { tracks } from '../src/tracks'

const roads = [road624, tracks.find(t => t.id === 'airport')!, tracks.find(t => t.id === 'vonarland')!]

test('shared heights match every emitted road station, including approach and runout', () => {
  for (const track of roads) {
    const { start, span, segments } = roadStations(track)
    const { stationHeights, geometry } = roadSurface(track, new Uniform(0), 'day')
    const points = geometry.getAttribute('position')
    const stride = points.count / (segments + 1)
    assert.equal(stationHeights.length, segments + 1)
    for (let i = 0; i <= segments; i++) {
      const y = Math.fround(track.at(start + i * span / segments).position.y)
      assert.equal(stationHeights[i], y)
      assert.equal(stationHeights[i], points.getY(i * stride + Math.floor(stride / 2)))
    }
  }
})

test('dry spray consumes the existing grade without resampling the road on setup or Retry', () => {
  const { stationHeights } = roadSurface(road624, new Uniform(0), 'day')
  let samples = 0
  const counted: Track = { ...road624, at(d, frame) {
    samples++
    return road624.at(d, frame)
  } }
  const spray = makeSpray(counted, 'day', true, stationHeights)
  spray.reset()
  assert.equal(samples, 0)
  makeSpray(counted, 'day')
  assert.equal(samples, stationHeights.length)
})

test('retry restarts from an empty, deterministic pool with no old trail across the grade', () => {
  for (const track of roads) for (const light of ['day','rain'] as const) {
    const car = cars.find(c => c.id === 'massey-max')!
    const race = new Race(track, car, makeTune(car), false, 'club', 1)
    race.countdown = 0
    const { stationHeights } = roadSurface(track, new Uniform(0), light)
    const spray = makeSpray(track, light, true, stationHeights)
    const layers = (s: typeof spray) => s.root.children as Mesh<InstancedBufferGeometry, ShaderMaterial>[]
    const originals = layers(spray).map(layer => layer.geometry)
    for (const start of [-approach, bridge - 7, track.length - 5, track.length + runout - 41]) {
      spray.reset()
      const reference = makeSpray(track, light)
      for (const [i, layer] of layers(spray).entries()) {
        assert.equal(layer.geometry, originals[i])
        assert.equal(layer.visible, false)
        assert.equal(layer.geometry.instanceCount, 0)
        assert.equal(layer.material.uniforms.seconds.value, 0)
        assert.equal(layer.geometry.attributes.birth.array.every(v => v === 0), true)
      }
      race.player.speed = 32
      race.drifting = true
      for (let j = 0; j < 75; j++) {
        race.player.distance = start + j * 32 / 60
        for (const pool of [spray, reference]) pool.update(1/60, race, j < 50)
      }
      for (const [i, layer] of layers(spray).entries()) {
        const ref = layers(reference)[i]
        if (layer.name.endsWith('CHIP')) {
          assert.equal(ref.geometry.instanceCount > 0, light === 'rain' || track.id !== 'airport')
        }
        assert.equal(layer.visible, ref.visible)
        assert.equal(layer.geometry.instanceCount, ref.geometry.instanceCount)
        // All sixteen instance values occupy one interleaved backing array.
        assert.deepEqual(layer.geometry.attributes.birth.array, ref.geometry.attributes.birth.array)
      }
    }
  }
})

test('retry forgets the last contact, so the same knock paints the same sparks and dust', () => {
  const track = tracks.find(t => t.id === 'vonarland')!
  const car = cars[0]
  const race = new Race(track, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  race.impactKind = 'fence'
  const knock = (spray: ReturnType<typeof makeSpray>) => {
    race.impact = 0
    race.player.speed = 30
    for (let j = 0; j < 30; j++) {
      race.player.distance = 500 + j * .5
      race.player.lateral = race.player.limit
      if (j === 20) race.impact = .7
      spray.update(1/60, race)
    }
  }
  const spray = makeSpray(track, 'day')
  knock(spray)
  spray.reset()
  knock(spray)
  const reference = makeSpray(track, 'day')
  knock(reference)
  const layers = (s: typeof spray) => s.root.children as Mesh<InstancedBufferGeometry, ShaderMaterial>[]
  for (const [i, layer] of layers(spray).entries()) {
    const ref = layers(reference)[i]
    assert.equal(layer.geometry.instanceCount, ref.geometry.instanceCount, layer.name)
    assert.deepEqual(layer.geometry.attributes.birth.array, ref.geometry.attributes.birth.array)
  }
  assert.ok(layers(spray).find(layer => layer.name.endsWith('SPARK'))!.geometry.instanceCount > 0)
})
