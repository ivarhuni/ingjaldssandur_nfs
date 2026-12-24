import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { approach, bridge, runout } from '../src/descent'
import { makeSpray } from '../src/spray'
import type { ImpactCause } from '../src/impact-events'
import { Motion } from '../src/replay'
import { activateGraphics } from '../src/graphics'
import type { SkyLight } from '../src/sky'
import { makeTrackFrame, racingTracks, tracks } from '../src/tracks'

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
  assert.ok(drops.instanceCount > 0)
  for (let i = 0; i < drops.instanceCount; i++) assert.ok(drops.getAttribute('shape').getW(i) < 0)
  assert.ok(Math.abs(drops.instanceCount - fast.drops.instanceCount) <= 2)
  // The owner's word, 24 December 2026: no smear. Nothing hangs over the damp runway behind a car.
  assert.equal(mist.instanceCount + fast.mist.instanceCount, 0)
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
  const base = running.drops.getAttribute('shade')
  assert.ok(braking.drops.getAttribute('shade').getX(0) > base.getX(0))
  assert.equal(base.getY(0), 0)
  assert.ok(lit.drops.getAttribute('shade').getY(0) > 0)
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
    assert.ok(mixed[kind].instanceCount > wetCount(mixed[kind]))
    assert.equal(wetCount(mixed[kind]) > 0, kind === 'drops')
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

test('contacts paint by cause from the existing pools: steel sparks, fence dust and grit, car both', () => {
  const runs = new Map<string, { sparks: number, mist: number, drops: number }>()
  for (const cause of ['none', 'steel', 'fence', 'car'] as const) {
    const race = new Race(paved, cars[0], makeTune(cars[0]), false, 'club', 1)
    const spray = makeSpray(race.track, 'day', true)
    race.countdown = 0
    race.player.speed = 30
    const pool = (kind: string) =>
      (spray.root.getObjectByName('Wheel effect ' + kind) as Mesh<InstancedBufferGeometry>).geometry.instanceCount
    let hit = { sparks: 0, mist: 0, drops: 0 }
    for (let step = 0; step < 12; step++) {
      race.player.distance = 300 + 30 * step / 60
      race.player.lateral = race.player.limit
      if (step === 8 && cause !== 'none') {
        race.impact = .8
        race.impactKind = cause
      }
      spray.update(1 / 60, race)
      if (step === 8) hit = { sparks: pool('SPARK'), mist: pool('CLOUD'), drops: pool('CHIP') }
    }
    runs.set(cause, hit)
  }
  const none = runs.get('none')!, steel = runs.get('steel')!, fence = runs.get('fence')!, car = runs.get('car')!
  assert.equal(none.sparks, 0)
  assert.equal(steel.sparks, 9 + Math.floor(33 * .8))
  assert.equal(steel.mist, none.mist)
  assert.equal(steel.drops, none.drops)
  assert.equal(fence.sparks, Math.ceil(steel.sparks / 3))
  assert.ok(fence.mist > none.mist && fence.drops > none.drops)
  assert.equal(car.sparks, steel.sparks)
  assert.ok(car.mist > none.mist && car.mist < fence.mist)
  assert.equal(car.drops, none.drops)
})

test('sparks start on the frame the racing foley hears the contact, and rain soaks the dust', () => {
  const dust = new Map<string, number>()
  for (const light of ['day', 'rain'] as const) {
    const race = new Race(paved, cars[0], makeTune(cars[0]), false, 'club', 1)
    const spray = makeSpray(race.track, light, true)
    const sparks = spray.root.getObjectByName('Wheel effect SPARK') as Mesh<InstancedBufferGeometry>
    const mist = spray.root.getObjectByName('Wheel effect CLOUD') as Mesh<InstancedBufferGeometry>
    race.countdown = 0
    race.player.speed = 30
    race.impactKind = 'fence'
    const seen: number[] = []
    // A glancing rise under .055 is silent; the next rise is a contact.
    for (const [step, impact] of [[0, 0], [1, .05], [2, .045], [3, .5]] as const) {
      race.player.distance = 300 + step * .5
      race.player.lateral = race.player.limit
      race.impact = impact
      spray.update(1 / 60, race)
      seen.push(sparks.geometry.instanceCount)
    }
    assert.deepEqual(seen.map(Boolean), [false, false, false, true], light)
    dust.set(light, mist.geometry.instanceCount)
  }
  // Rain throws its own wheel water, never dust: the same as a clean run.
  const race = new Race(paved, cars[0], makeTune(cars[0]), false, 'club', 1)
  const spray = makeSpray(race.track, 'rain', true)
  race.countdown = 0
  race.player.speed = 30
  for (let step = 0; step < 4; step++) {
    race.player.distance = 300 + step * .5
    race.player.lateral = race.player.limit
    spray.update(1 / 60, race)
  }
  assert.equal((spray.root.getObjectByName('Wheel effect CLOUD') as Mesh<InstancedBufferGeometry>).geometry.instanceCount,
    dust.get('rain'))
  assert.ok(dust.get('day')! > 0)
})

test('a jump landing leaves a ring of dust at the wheels on the frame it comes down', () => {
  const airfield = racingTracks.find(t => t.id === 'airport')!
  const race = new Race(airfield, cars[0], makeTune(cars[0]), false, 'club', 1)
  const spray = makeSpray(airfield, 'day', true)
  const mist = (spray.root.getObjectByName('Wheel effect CLOUD') as Mesh<InstancedBufferGeometry>).geometry
  race.countdown = 0
  race.player.speed = 42
  let landedAt = -1
  for (let step = 0; step < 480; step++) {
    race.player.distance = 1360 + 42 * step / 120
    spray.update(1 / 120, race)
    if (mist.instanceCount && landedAt < 0) landedAt = race.player.distance
  }
  // Touchdown is nine tenths of the way along the 133 m jump.
  assert.ok(landedAt > 1370 + .85 * 133 && landedAt < 1370 + .91 * 133, String(landedAt))
  const birth = mist.getAttribute('birth')
  const centre = airfield.at(landedAt)
  for (let i = 0; i < mist.instanceCount; i++) {
    const dx = birth.getX(i) - centre.position.x, dz = birth.getZ(i) - centre.position.z
    assert.ok(Math.hypot(dx, dz) < race.player.halfLength + 1.5)
  }
})

function drift(hz: number, seconds: number, track = gravel, speed = 30, drifting = true) {
  const race = new Race(track, cars[0], makeTune(cars[0]), false, 'club', 1)
  const spray = makeSpray(track, 'day', true)
  race.countdown = 0
  race.drifting = drifting
  race.player.speed = speed
  for (let step = 0; step <= hz * seconds; step++) {
    race.player.distance = 200 + speed * step / hz
    spray.update(1 / hz, race)
  }
  const prints = spray.root.getObjectByName('Wheel effect PRINT') as Mesh<InstancedBufferGeometry>
  return { race, spray, prints }
}

test('tread prints are stamped by distance, the same number per metre at any frame rate', () => {
  const counts = [60, 120, 240].map(hz => drift(hz, 1).prints.geometry.instanceCount)
  // Two rear tyres, one print per 0.45 m over 30 m of travel, less the
  // first frame that only places the wheels.
  for (const count of counts) {
    assert.ok(count <= 2 * 30 / .45 && count > .96 * 2 * 30 / .45, String(counts))
    assert.ok(Math.abs(count - counts[0]) <= 2, String(counts))
  }
  // Each print spans one spacing of wheel path, whatever the frame.
  const { prints } = drift(60, .5)
  const { birth, motion } = prints.geometry.attributes
  for (let i = 0; i < prints.geometry.instanceCount; i++) {
    const length = Math.hypot(motion.getX(i) - birth.getX(i), motion.getZ(i) - birth.getZ(i))
    assert.ok(Math.abs(length - .45) < .03, String(length))
  }
})

test('a three second drift stays whole behind the car for twelve seconds, then fades', () => {
  const { race, spray, prints } = drift(120, 3)
  const geometry = prints.geometry
  const laid = geometry.instanceCount
  assert.ok(laid > .97 * 2 * 90 / .45, String(laid))
  for (let i = 0; i < laid; i++) assert.equal(geometry.getAttribute('motion').getW(i), 12)
  race.player.speed = 0
  for (let t = 0; t < 11.5 * 60; t++) spray.update(1 / 60, race)
  assert.ok(prints.visible)
  assert.equal(geometry.instanceCount, laid)
  for (let t = 0; t < 60; t++) spray.update(1 / 60, race)
  assert.ok(!prints.visible)
  // Rolling without a slide leaves a shorter-lived scuff on loose gravel.
  const rolled = drift(60, 1, gravel, 30, false).prints.geometry
  assert.ok(rolled.instanceCount > 0)
  assert.equal(rolled.getAttribute('motion').getW(0), 6)
})

test('a full print ring recycles its oldest stamp first', () => {
  const { prints } = drift(60, 40, gravel, 36)
  const geometry = prints.geometry
  const capacity = geometry.getAttribute('birth').array.length / 16
  assert.equal(geometry.instanceCount, capacity)
  // 40 s at 36 m/s lays about 6400 prints. The earliest were overwritten
  // and the ring now holds the most recent span of the drift.
  const birth = geometry.getAttribute('birth')
  let oldest = Infinity, newest = 0
  for (let i = 0; i < capacity; i++) {
    oldest = Math.min(oldest, birth.getW(i))
    newest = Math.max(newest, birth.getW(i))
  }
  assert.ok(newest > 39.9)
  // Each wheel's own path runs a little longer than the centre line in the drift.
  const span = capacity / 2 * .45 / 36
  assert.ok(Math.abs(newest - oldest - span) < .015 * span, String([oldest, newest]))
})

test('High particle detail keeps twice the print ring', t => {
  t.after(() => activateGraphics({ quality: 'low' }))
  const capacity = () => {
    const prints = makeSpray(gravel, 'day').root.getObjectByName('Wheel effect PRINT') as Mesh<InstancedBufferGeometry>
    return prints.geometry.getAttribute('birth').count
  }
  activateGraphics({ quality: 'high' })
  assert.equal(capacity(), 8192)
  activateGraphics({ quality: 'low' })
  assert.equal(capacity(), 4096)
})

test('the interpolated view paints the live cause the stage passes in', () => {
  const hit = (cause?: 'fence') => {
    const race = new Race(paved, cars[0], makeTune(cars[0]), false, 'club', 1)
    const spray = makeSpray(race.track, 'day', true)
    const motion = new Motion(race)
    race.countdown = 0
    race.player.speed = 30
    race.impactKind = 'fence'
    for (let step = 0; step < 10; step++) {
      race.player.distance = 300 + step * .5
      race.player.lateral = race.player.limit
      race.impact = step === 8 ? .8 : 0
      motion.beforeTick()
      spray.update(1 / 60, motion.view(1), true, undefined, undefined, cause)
    }
    return (spray.root.getObjectByName('Wheel effect SPARK') as Mesh<InstancedBufferGeometry>).geometry.instanceCount
  }
  const steel = 9 + Math.floor(33 * .8)
  // Without the stage's cause a snapshot reads as steel.
  assert.equal(hit(), steel)
  assert.equal(hit('fence'), Math.ceil(steel / 3))
})

test('in split screen the second driver strikes with their own surface, not steel', () => {
  const hit = (second?: 'fence') => {
    const race = new Race(paved, cars[0], makeTune(cars[0]), false, 'club', 0)
    const spray = makeSpray(race.track, 'day', true)
    race.countdown = 0
    race.player.distance = 300
    const partner = race.racers[1]
    partner.speed = 30
    partner.lateral = partner.limit
    for (let step = 0; step < 10; step++) {
      partner.distance = 600 + step * .5
      // Sliding out into the boundary, then stopped by it.
      partner.sideSpeed = step === 8 ? 0 : 6
      spray.update(1 / 60, race, true, undefined, undefined, undefined, second)
    }
    return (spray.root.getObjectByName('Wheel effect SPARK') as Mesh<InstancedBufferGeometry>).geometry.instanceCount
  }
  const steel = hit()
  assert.ok(steel > 0)
  assert.equal(hit('fence'), Math.ceil(steel / 3))
})

test('a world event paints its cause at its own position from the same pools', () => {
  const at = { x: 0, y: 0, z: 0 }
  const paint = (cause: ImpactCause, light: SkyLight = 'day') => {
    const race = new Race(paved, cars[0], makeTune(cars[0]), false, 'club', 1)
    const spray = makeSpray(race.track, light, true)
    race.countdown = 0
    spray.update(1 / 60, race)
    const frame = race.track.at(600, makeTrackFrame())
    Object.assign(at, { x: frame.position.x, y: frame.position.y, z: frame.position.z })
    const pool = (kind: string) => (spray.root.getObjectByName('Wheel effect ' + kind) as Mesh<InstancedBufferGeometry>).geometry
    const before = { sparks: pool('SPARK').instanceCount, mist: pool('CLOUD').instanceCount, drops: pool('CHIP').instanceCount }
    spray.burst({ kind: cause === 'blast' ? 'boom' : 'crash', intensity: .8, cause, ...at, seat: -1, audio: true, shake: 0, kick: 0, punch: 0 })
    spray.update(1 / 60, race)
    const sparks = pool('SPARK')
    const birth = sparks.getAttribute('birth')
    for (let i = before.sparks; i < sparks.instanceCount; i++)
      assert.ok(Math.hypot(birth.getX(i) - at.x, birth.getZ(i) - at.z) < .5, 'sparks start at the event')
    return { sparks: sparks.instanceCount - before.sparks, mist: pool('CLOUD').instanceCount - before.mist,
      drops: pool('CHIP').instanceCount - before.drops }
  }
  const blast = paint('blast'), fence = paint('fence'), steel = paint('steel'), wet = paint('blast', 'rain')
  assert.ok(blast.sparks > 10 && blast.mist > 0)
  assert.equal(fence.sparks, 0)
  assert.ok(fence.mist > 0 && fence.drops > 0)
  assert.ok(steel.sparks > 10)
  assert.equal(steel.mist + steel.drops, 0)
  // Rain soaks the dust, never the sparks.
  assert.equal(wet.sparks, blast.sparks)
  assert.equal(wet.mist, 0)
})
