import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { skyDirection } from '../src/sky'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'

const paved = tracks.find(t => t.id === 'airport')!

function drive({ track = paved, car = cars[0], hz = 60, speed = 27, pack = false,
  motion = true, brake = false, edge = false, start = 110 } = {}) {
  const race = new Race(track, car, makeTune(car), false, 'club', pack ? 0 : 1)
  race.countdown = 0
  const spray = makeSpray(track, 'rain', motion)
  for (let k = 0; k <= hz / 2; k++) {
    race.time = k / hz
    for (const [i, driver] of race.racers.entries()) {
      driver.distance = start + speed * race.time + 14 * i
      driver.lateral = edge ? driver.limit : 0
      driver.speed = speed
      driver.brake = brake && i === 0
    }
    spray.update(1 / hz, race)
  }
  const layer = (kind: string) => spray.root.getObjectByName('Wheel effect ' + kind) as Mesh<InstancedBufferGeometry, ShaderMaterial>
  return { spray, race, foam: layer('CLOUD'), drops: layer('CHIP') }
}

test('rain replaces gravel dust and stone meshes with silted water and keeps the tractor tread', () => {
  const car = cars.find(c => c.id === 'massey-max')!
  for (const track of [...tracks, road624]) {
    const { spray, foam, drops } = drive({ track, car })
    assert.equal(spray.root.children.length, 4)
    assert.equal(spray.root.getObjectByName('Wheel effect PRINT')!.visible, track !== paved, track.id)
    for (const { geometry, material } of [foam, drops]) {
      assert.equal(geometry.index!.count, 6)
      assert.equal(material.defines.GRAVEL, undefined)
      assert.ok(geometry.instanceCount > 0)
      for (let i = 0; i < geometry.instanceCount; i++) {
        assert.equal(geometry.getAttribute('shade').getZ(i), track === paved ? 0 : 1)
      }
    }
    const shape = foam.geometry.getAttribute('shape')
    const indices = Array.from({ length: foam.geometry.instanceCount }, (_, i) => i)
    for (const side of [-1, 1]) {
      assert.ok(indices.some(i => shape.getX(i) * side > 0 && shape.getW(i) > 0))
    }
    assert.ok(indices.some(i => shape.getW(i) < 0), 'a fine mist hangs over the two sheets')
  }
})

test('rain reads the verge at each tyre, the brake lamps, and the following pack', () => {
  const a = drive(), b = drive({ brake: true, edge: true, start: 720 }), c = drive({ pack: true })
  for (const key of ['foam', 'drops'] as const) {
    const shade = b[key].geometry.getAttribute('shade')
    assert.ok(shade.getX(0) > a[key].geometry.getAttribute('shade').getX(0))
    const mud = Array.from({ length: b[key].geometry.instanceCount }, (_, i) => shade.getZ(i))
    assert.equal(Math.min(...mud), 0)
    assert.ok(Math.max(...mud) > 0)
    const lit = c[key].geometry
    assert.ok(lit.instanceCount > a[key].geometry.instanceCount)
    assert.ok(Array.from({ length: lit.instanceCount }, (_, i) => lit.getAttribute('shade').getY(i)).some(beam => beam > 0))
  }
})

test('water follows wheel travel, clears before landing, and skips a recovery jump', () => {
  const slow = drive({ speed: 2 })
  assert.ok(!slow.foam.visible && !slow.drops.visible)
  const a = drive({ hz: 30 }), b = drive({ hz: 120 })
  for (const key of ['foam', 'drops'] as const) {
    assert.ok(Math.abs(a[key].geometry.instanceCount - b[key].geometry.instanceCount) <= 2)
  }
  const drops = a.drops.geometry
  const count = drops.instanceCount
  for (let i = 0; i < count; i++) {
    const up = drops.getAttribute('shape').getY(i)
    const life = drops.getAttribute('motion').getW(i)
    assert.ok(.024 + up * (1 - Math.exp(-4.4 * life)) / 4.4 > 4.905 * life * life)
  }
  a.race.player.distance += 100
  a.spray.update(1 / 30, a.race)
  assert.equal(drops.instanceCount, count)
  a.race.player.speed = 0
  for (let k = 0; k < 30; k++) a.spray.update(1 / 60, a.race)
  assert.ok(!a.foam.visible && !a.drops.visible)
})

test('reduced motion thins rain highlights and adjusts already suspended water while paused', () => {
  const { foam, drops, spray, race } = drive({ motion: false })
  const count = drops.geometry.instanceCount
  assert.ok(count > 0 && count < drive().drops.geometry.instanceCount)
  for (const activity of [true, false]) {
    spray.update(0, race, activity)
    for (const layer of [foam, drops]) assert.equal(layer.material.uniforms.activity.value, +activity)
    assert.equal(drops.geometry.instanceCount, count)
  }
})

test('High particles splay the rain film consistently away from both tyres at racing speed', t => {
  t.after(() => activateGraphics({ quality: 'low' }))
  const sample = (quality: 'low' | 'high') => {
    activateGraphics({ quality })
    const { foam } = drive({ speed: 36 })
    const { motion, shape } = foam.geometry.attributes
    const side = new Set<number>()
    const velocities = Array.from({ length: foam.geometry.instanceCount }, (_, i) => {
      const direction = Math.sign(shape.getX(i))
      side.add(direction)
      return direction * (motion.getX(i) * shape.getY(i) + motion.getZ(i) * shape.getZ(i))
    })
    assert.equal(side.size, 2)
    return velocities
  }
  const baseline = sample('low'), improved = sample('high')
  const range = (v: number[]) => Math.max(...v) - Math.min(...v)
  assert.equal(improved.length, baseline.length)
  assert.ok(Math.min(...improved) > 0)
  assert.ok(range(improved) < .7 * range(baseline), 'tighten the moving sheet without adding particles')
})

test('wet High wheels share one sky direction across the foam and droplet pools only', t => {
  t.after(() => activateGraphics({ quality: 'low' }))
  const gravel = tracks.find(track => track.id === 'brekka')!
  for (const particles of ['medium', 'high'] as const) {
    activateGraphics({ quality: 'low', graphics: { particles } })
    for (const track of [gravel, paved]) for (const light of ['rain', 'day', 'aurora'] as const) {
      const { root } = makeSpray(track, light)
      const wet = light === 'rain' || track === paved && light === 'aurora'
      const enabled = wet && particles === 'high'
      const effects = root.children as Mesh<InstancedBufferGeometry, ShaderMaterial>[]
      const pools = effects.filter(({ material }) => material.defines.WATER_WAKE)
      assert.equal(pools.length, enabled ? 2 : 0)
      if (!enabled) continue
      const [foam, drops] = pools.map(({ material }) => material.uniforms.waterKey)
      assert.equal(foam, drops)
      assert.deepEqual(foam.value, skyDirection(track, light))
    }
  }
})
