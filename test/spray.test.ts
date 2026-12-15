import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { approach, bridge, runout } from '../src/descent'
import { makeSpray } from '../src/spray'
import type { SkyLight } from '../src/sky'
import { tracks } from '../src/tracks'

const paved = tracks.find(t => t.id === 'airport')!
const gravel = tracks.find(t => t.id === 'brekka')!

function drive({
  track = paved, hz = 60, speed = 42, brake = false, follower = false, edge = false, start = 110,
  car = cars[0], light = 'aurora' as SkyLight, motion = true, drift = false, lateral = 0,
} = {}) {
  const race = new Race(track, car, makeTune(car), false, 'club', follower ? 0 : 1)
  const spray = makeSpray(race.track, light, motion)
  race.countdown = 0
  race.drifting = drift
  race.player.speed = speed
  race.player.distance = start
  race.player.lateral = edge ? race.player.limit : lateral
  race.player.brake = brake
  for (let step = 0; step <= hz / 2; step++) {
    race.player.distance = start + speed * step / hz
    if (follower) {
      // Keep a stationary lamp behind the wheel, with no spray of its own.
      race.racers[1].distance = 102
      race.racers[1].lateral = 0
    }
    spray.update(1 / hz, race)
  }
  function pool(kind: string) {
    const mesh = spray.root.getObjectByName('Wheel effect ' + kind) as Mesh<InstancedBufferGeometry>
    return mesh.geometry
  }
  return { race, spray, drops: pool('CHIP'), mist: pool('CLOUD') }
}

test('gravel responds to tread, slip and light without adding a render layer', () => {
  const track = tracks.find(t => t.id === 'vonarland')!
  const car = cars.find(c => c.id === 'massey-max')!
  const cruising = drive({ track, speed: 25 })
  const heavy = drive({ track, speed: 25, car, light: 'sunset' })
  const slide = drive({ track, speed: 25, car, light: 'sunset', brake: true, drift: true })
  assert.equal(heavy.spray.root.children.length, 4)
  assert.equal(heavy.spray.light, 'sunset')
  assert.ok(heavy.drops.instanceCount > cruising.drops.instanceCount)
  assert.ok(slide.mist.instanceCount > heavy.mist.instanceCount)
  assert.ok(slide.mist.getAttribute('shape').getY(0) < 0)
  assert.ok(heavy.mist.getAttribute('shade').getX(0) > cruising.mist.getAttribute('shade').getX(0))
  // A closed chip and a two-triangle contact share one draw. Wet drops stay flat.
  assert.equal(heavy.drops.index!.count, 42)
  assert.equal(drive().drops.index!.count, 6)
})

test('switching motion while paused affects existing dust and stones immediately', () => {
  const { spray, race, drops } = drive({ track: gravel, motion: false })
  const normal = drive({ track: gravel })
  assert.ok(drops.instanceCount < normal.drops.instanceCount)
  const count = drops.instanceCount
  for (const enabled of [false, true, false]) {
    spray.update(0, race, enabled)
    for (const kind of ['CLOUD', 'CHIP']) {
      const layer = spray.root.getObjectByName('Wheel effect ' + kind) as Mesh<InstancedBufferGeometry, ShaderMaterial>
      assert.equal(layer.material.uniforms.wakeMotion.value, +enabled)
    }
    assert.equal(drops.instanceCount, count)
  }
})

test('water pickup follows tyre travel at different frame rates and fades on stopping', () => {
  const slow = drive({ speed: 3 })
  assert.equal(slow.mist.instanceCount + slow.drops.instanceCount, 0)
  const { race, spray, drops, mist } = drive({ hz: 30 })
  const fast = drive({ hz: 120 })
  for (const pool of [drops, mist]) {
    assert.ok(pool.instanceCount > 0)
    for (let i = 0; i < pool.instanceCount; i++) assert.ok(pool.getAttribute('shape').getW(i) < 0)
  }
  assert.ok(Math.abs(drops.instanceCount - fast.drops.instanceCount) <= 2)
  assert.ok(Math.abs(mist.instanceCount - fast.mist.instanceCount) <= 2)
  for (let i = 0; i < drops.instanceCount; i++) {
    const up = drops.getAttribute('shape').getY(i)
    assert.ok(drops.getAttribute('motion').getW(i) <= up / 4.905 + 1e-6)
  }
  const count = drops.instanceCount
  race.player.distance += 100
  spray.update(1 / 30, race)
  assert.equal(drops.instanceCount, count, 'a recovery should leave no connecting trail')
  race.player.speed = 0
  for (let i = 0; i < 60; i++) spray.update(1 / 60, race)
  assert.ok(spray.root.children.every(node => !node.visible))
})

test('Road 624 keeps grit on the correct grade at launch, across Áin and on the runout', () => {
  const speed = 20
  for (const start of [-approach, 0, 580, bridge - 5, road624.length, road624.length + runout - 10]) {
    const { drops, mist } = drive({ track: road624, start, speed })
    for (const pool of [drops, mist]) {
      assert.ok(pool.instanceCount > 0)
      const birth = pool.getAttribute('birth')
      for (let i = 0; i < pool.instanceCount; i++) {
        // Correct for the initial positioning tick and the CX-30's rear axle.
        const d = start + speed * (birth.getW(i) - 1 / 60) - 1.36
        const clearance = birth.getY(i) - road624.at(d).position.y
        assert.ok(clearance > -.02 && clearance < .08, `spray at ${d} m cleared the road by ${clearance} m`)
      }
    }
  }
})

test('wet spray picks up brake light and a following beam independently', () => {
  const running = drive(), braking = drive({ brake: true }), lit = drive({ follower: true })
  for (const kind of ['mist', 'drops'] as const) {
    const base = running[kind].getAttribute('shade')
    assert.ok(braking[kind].getAttribute('shade').getX(0) > base.getX(0))
    assert.equal(base.getY(0), 0)
    assert.ok(lit[kind].getAttribute('shade').getY(0) > 0)
  }
})

test('gravel stays loose and each rear tyre can cross the edge independently', () => {
  const loose = drive({ track: gravel }), mixed = drive({ edge: true, start: 720 })
  for (const kind of ['mist', 'drops'] as const) {
    function wetCount(pool: InstancedBufferGeometry) {
      let count = 0
      for (let i = 0; i < pool.instanceCount; i++) if (pool.getAttribute('shape').getW(i) < 0) count++
      return count
    }
    assert.ok(loose[kind].instanceCount > 0)
    assert.equal(wetCount(loose[kind]), 0)
    assert.ok(wetCount(mixed[kind]) > 0 && wetCount(mixed[kind]) < mixed[kind].instanceCount)
  }
})

test('every countryside course throws pale powder above darker, shorter-lived grit', () => {
  for (const track of [...tracks, road624]) {
    if (track === paved) continue
    const { spray, mist, drops } = drive({ track, light: 'day' })
    assert.equal(spray.root.children.length, 4)
    assert.equal(drops.index!.count, 42, track.id)
    assert.ok(drops.instanceCount > 0 && mist.instanceCount > 0, track.id)
    const { shape, shade, motion } = mist.attributes
    let low = 0, high = 0, lowLife = 0, highLife = 0, lowTone = 0, highTone = 0
    for (let i = 0; i < mist.instanceCount; i++) {
      assert.ok(shape.getW(i) >= 0, track.id)
      if (shape.getY(i) < .6) {
        low++
        lowLife += motion.getW(i)
        lowTone += shade.getX(i)
      } else {
        high++
        highLife += motion.getW(i)
        highTone += shade.getX(i)
      }
    }
    assert.ok(high && low, track.id)
    assert.ok(highLife / high > lowLife / low, track.id)
    assert.ok(highTone / high > lowTone / low, track.id)
  }
})

test('packed wheel lines give up less grit than the loose crown until the tyres slide', () => {
  const track = tracks.find(t => t.id === 'alfadalur')!
  const crown = drive({ track, light: 'day' })
  const rut = drive({ track, light: 'day', lateral: 2.7 })
  const slide = drive({ track, light: 'day', lateral: 2.7, drift: true })
  for (const key of ['mist', 'drops'] as const) {
    assert.ok(rut[key].instanceCount < crown[key].instanceCount)
    assert.ok(rut[key].instanceCount < slide[key].instanceCount)
  }
})

test('dry runway stays clean across the widened lap seam, with smoke only as tyres slide', () => {
  for (const light of ['day', 'sunset'] as const) {
    for (const start of [-11, 112, paved.length - 11]) {
      for (const lateral of [0, -9, 9]) {
        const { mist, drops } = drive({ light, start, lateral })
        assert.equal(drops.instanceCount + mist.instanceCount, 0)
      }
      const slide = drive({ light, start, drift: true })
      assert.ok(slide.mist.instanceCount > 0)
      assert.equal(slide.drops.instanceCount, 0)
      assert.ok(slide.spray.root.getObjectByName('Wheel effect PRINT')!.visible)
    }
  }
})
