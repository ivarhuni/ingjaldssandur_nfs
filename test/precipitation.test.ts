import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { activateGraphics, tiers } from '../src/graphics'
import { makeRain } from '../src/rain'
import { rainLight } from '../src/rain-light'
import { road624 } from '../src/road-624'
import { makeSpindrift } from '../src/spindrift'
import { tracks } from '../src/tracks'

const farm = tracks.find(t => t.id === 'brekka')!
const paved = tracks.find(t => t.id === 'airport')!

test('the airborne snow shares a bounded clock with the crosswind and leaves no streak on restart', () => {
  activateGraphics({ quality: 'high' })
  const storm = makeSpindrift(farm, 'sunset', true)
  activateGraphics({ quality: 'low' })
  const [powder, flakes] = storm.root.children
  assert.ok(powder instanceof Mesh && flakes instanceof Mesh)
  assert.ok(flakes.material instanceof ShaderMaterial && flakes.geometry instanceof InstancedBufferGeometry)
  assert.ok(flakes.material.transparent && flakes.material.depthTest && !flakes.material.depthWrite)
  const { seconds, pace } = flakes.material.uniforms
  assert.equal(seconds, powder.material.uniforms.seconds)
  const seed = flakes.geometry.getAttribute('seed')
  assert.ok(seed instanceof InstancedBufferAttribute && seed.normalized)
  assert.equal(flakes.geometry.instanceCount, seed.count)
  assert.ok(seed.count > 0 && seed.count <= 2048)
  assert.equal(flakes.geometry.index!.count, 6)
  storm.update(175, 1 / 60, true, 39)
  assert.equal(seconds.value, 1 / 60)
  assert.equal(pace.value, 39)
  storm.update(175, 0, false, 39)
  assert.ok(!flakes.visible && storm.root.visible)
  assert.equal(seconds.value, 1 / 60)
  assert.equal(pace.value, 0)
  storm.update(175, 0, true, 39)
  assert.ok(flakes.visible)
  storm.reset()
  assert.equal(seconds.value, 0)
  assert.equal(pace.value, 0)
  assert.equal(flakes.geometry.getAttribute('seed'), seed)
  assert.equal(seed.version, 0)
})

test('snow flurries and rain bands follow the particle override independently of the surface shader', () => {
  for (const particles of tiers) {
    activateGraphics({ quality: particles === 'high' ? 'low' : 'high', graphics: { particles } })
    try {
      const flurries = (track: typeof farm, winter: boolean) =>
        makeSpindrift(track, 'day', winter).root.getObjectByName('Winter · flurries')
      for (const track of [farm, road624]) {
        assert.equal(!!flurries(track, true), particles === 'high')
        assert.equal(flurries(track, false), undefined)
        assert.equal(makeSpindrift(track, 'rain', true).root.children.length, 0)
      }
      assert.equal(flurries(paved, true), undefined)
      const shower = makeRain()
      const rain = shower.root.children[0]
      assert.ok(rain instanceof Mesh && rain.material instanceof ShaderMaterial)
      assert.equal(!!rain.material.defines.SHOWER, particles === 'high')
      const light = rainLight(shower.beams)
      assert.equal(light.material.defines.SHOWER, rain.material.defines.SHOWER)
      for (const key of ['seconds','motion']) {
        assert.equal(light.material.uniforms[key], rain.material.uniforms[key])
      }
    } finally {
      activateGraphics({ quality: 'low' })
    }
  }
})
