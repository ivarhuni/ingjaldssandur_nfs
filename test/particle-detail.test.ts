import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedBufferGeometry, Mesh, PerspectiveCamera, ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { fieldSpray } from '../src/field-spray'
import { activateGraphics, tiers, type Tier } from '../src/graphics'
import { Race } from '../src/race'
import { makeRain } from '../src/rain'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

type Layer = Mesh<InstancedBufferGeometry, ShaderMaterial>
const track = tracks.find(t => t.id === 'brekka')!
const car = cars[0]
const land = { roadEdge: () => -3, nearbyRoad: () => 0, stripOffset: () => 10,
  wet: () => false, inYard: () => false }

test('rain retains one draw and the same reduced-motion shower at every particle setting', () => {
  for (const [index, particles] of tiers.entries()) {
    activateGraphics({ quality: 'low', graphics: { particles } })
    const { root, update } = makeRain()
    activateGraphics({ quality: 'low' })
    const camera = new PerspectiveCamera()
    const [{ geometry, material }] = root.children as Layer[]
    assert.equal(root.children.length, 1)
    update(camera, [], 1, 20, true, false)
    assert.equal(geometry.instanceCount, [3584, 5376, 7168][index])
    assert.equal(geometry.getAttribute('seed').count, geometry.instanceCount)
    assert.ok(Math.abs(geometry.instanceCount * material.uniforms.dropWidth.value ** 2 - 3584) < 1e-8)
    update(camera, [], 2, 20, false, false)
    assert.equal(geometry.instanceCount, 1280)
    assert.equal(material.uniforms.dropWidth.value, 1)
  }
})

// A race keeps its wheel pools below High shading, where dust is air and every
// stone is a real one (air-field.ts, grains.ts). The particle setting is its own.
const detail = (particles: Tier, field: boolean) =>
  activateGraphics(field ? { quality: particles } : { quality: 'low', graphics: { particles } })
function drive(light: 'day' | 'rain', field: boolean, motion = true) {
  const race = new Race(track, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  race.player.speed = 24
  const spray = field ? undefined : makeSpray(track, light, motion)
  const root = spray?.root ?? new Group()
  const model = field && makeVehicle(car, makeTune(car))
  const tick = field && fieldSpray({ root, track, light, ground: () => 0, winter: false, motion }, land)
  activateGraphics({ quality: 'low' })
  // The field adds the tread-print ring beside its two particle pools.
  assert.equal(root.children.length, field ? 3 : 4)
  const chips = (root.getObjectByName('Wheel effect CHIP') as Layer).geometry
  const clouds = (root.getObjectByName('Wheel effect CLOUD') as Layer).geometry
  const buffer = chips.getAttribute('birth')
  let count = 0, width = 0, haze = 0
  for (let i = 0; i <= 180; i++) {
    if (tick && model) {
      model.root.position.z = -i * .6
      tick(.025, model, 24)
    } else {
      race.player.distance = 110 + i * .6
      spray!.update(.025, race)
    }
    if (i === 10) {
      count = chips.instanceCount
      width = chips.getAttribute('shape').getX(0)
      haze = clouds.instanceCount
      assert.ok(count > 0 && count < buffer.count)
      if (!motion) break
    }
  }
  assert.equal(chips.getAttribute('birth'), buffer)
  if (motion) assert.equal(chips.instanceCount, buffer.count)
  return { count, width, haze, capacity: buffer.count }
}

for (const light of ['day', 'rain'] as const) {
  for (const field of [false, true]) {
    test(`${field ? 'field' : 'race'} · ${light} adds finer particles in one fixed pool with unchanged haze`, () => {
      const results = tiers.map(particles => {
        detail(particles, field)
        return drive(light, field)
      })
      const base = results[0]
      assert.equal(base.capacity, field ? light === 'rain' ? 288 : 160 : 608)
      for (const [index, result] of results.entries()) {
        const factor = 1 + index * .5
        assert.equal(result.capacity, base.capacity * factor)
        assert.ok(Math.abs(result.count - base.count * factor) <= 2)
        assert.ok(Math.abs(result.width * Math.sqrt(factor) - base.width) < 1e-7)
        assert.equal(result.haze, base.haze)
      }
    })
  }
  test(`reduced-motion ${light} race holds the original rate on High`, () => {
    const low = drive(light, false, false)
    detail('high', false)
    const high = drive(light, false, false)
    assert.equal(high.count, low.count)
    assert.equal(high.width, low.width)
  })
}
