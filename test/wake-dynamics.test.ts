import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { Race } from '../src/race'
import { isAirborne, rampArcs } from '../src/race-jumps'
import type { SceneState } from '../src/replay'
import { makeSpray } from '../src/spray'
import { racingTracks } from '../src/tracks'
import { bankTravel, gravelTravel } from '../src/tyre-wake'

const track = racingTracks.find(t => t.id === 'brekka')!
test.afterEach(() => activateGraphics({ quality: 'low' }))

function setup(light: 'day' | 'rain' = 'day', winter = false, id = 'cx30') {
  activateGraphics({ quality: 'low', graphics: { particles: 'high' } })
  const car = cars.find(c => c.id === id)!
  const race: SceneState = new Race(track, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  const spray = makeSpray(track, light, true, undefined, winter)
  const layer = (kind: string) => spray.root.getObjectByName('Wheel effect ' + kind) as Mesh<InstancedBufferGeometry, ShaderMaterial>
  return { race, spray, cloud: layer('CLOUD'), chip: layer('CHIP') }
}

test('the first metres under throttle cast grit wider than a coast at the same road speeds', () => {
  const { race, spray, chip } = setup()
  const measure = (accelerating: boolean) => {
    spray.reset()
    Object.assign(race.player, { distance: 110, lateral: 0 })
    for (let i = 0; i <= 36; i++) {
      race.player.speed = accelerating ? 2 + i / 6 : 8 - i / 6
      race.player.distance += race.player.speed / 60
      spray.update(1 / 60, race)
    }
    const { right } = track.at(112)
    const { motion } = chip.geometry.attributes
    let throwSpeed = 0
    for (let i = 0; i < chip.geometry.instanceCount; i++) {
      throwSpeed += Math.abs(motion.getX(i) * right.x + motion.getZ(i) * right.z)
    }
    return throwSpeed / chip.geometry.instanceCount
  }
  assert.ok(measure(true) > 1.6 * measure(false))
})

test('a rebounding stone picks up downhill travel on either bevel, never during its first flight', () => {
  for (const side of [-1, 1]) {
    const { race, spray, chip } = setup()
    Object.assign(race.player, { lateral: side * (track.width / 2 - 1), speed: 42 })
    for (let i = 0; i < 24; i++) {
      race.player.distance = 110 + .7 * i
      spray.update(1 / 60, race)
    }
    const { motion, shape, shade, birth } = chip.geometry.attributes
    let kicked = 0
    for (let i = 0; i < chip.geometry.instanceCount; i++) {
      const up = shape.getY(i), first = up / 4.905
      const dx = shade.getY(i), dz = shade.getZ(i)
      const after = gravelTravel(motion.getW(i), up) - first
      if (after <= 0) continue
      const { right } = track.at(110 + 42 * (birth.getW(i) - 1 / 60))
      const crossfall = side * (right.x * dx + right.z * dz)
      assert.equal(bankTravel(0, up, dx, dz), 0)
      const drift = -crossfall * bankTravel(after, up, dx, dz)
      assert.ok(Number.isFinite(shape.getZ(i)) && drift < .2)
      if (crossfall < -.05 && drift > .001) kicked++
    }
    assert.ok(kicked > 10, 'stones skip down the shoulder')
  }
})

test('the first grounded frame throws gravel, powder or a wet curtain without any midair births', () => {
  const jump = rampArcs(track)[0]
  const touchdown = jump.start + .9 * (jump.end - jump.start)
  for (const [light, winter] of [['day', false], ['day', true], ['rain', false]] as const) {
    const { race, spray, cloud, chip } = setup(light, winter)
    Object.assign(race.player, { speed: 42, lateral: 0 })
    for (let i = 48; i > 0; i--) {
      race.player.distance = touchdown - .35 * i + .31
      assert.ok(isAirborne(track, race.player.distance))
      spray.update(1 / 120, race)
      assert.equal(cloud.geometry.instanceCount + chip.geometry.instanceCount, 0)
    }
    race.player.distance += .35
    spray.update(1 / 120, race)
    assert.ok(cloud.geometry.instanceCount >= 10)
    assert.equal(chip.geometry.instanceCount, cloud.geometry.instanceCount * (light === 'rain' ? 3 : 1))
  }
})

test('either split seat gets the same clear wake and loaded fan, and a lens change never advances the ring', () => {
  for (const light of ['day', 'rain'] as const) {
    const { race, spray, cloud, chip } = setup(light)
    race.racers.push({ ...race.player, limit: race.player.limit })
    function run(seat: number) {
      spray.reset()
      const driver = race.racers[seat]
      Object.assign(race.racers[1 - seat], { distance: 0, speed: 0, lateral: 0 })
      Object.assign(driver, { lateral: 0, speed: 42 })
      for (let i = 0; i < 30; i++) {
        driver.distance = 110 + .7 * i
        race.drifting = seat === 0 && i > 15
        spray.update(1 / 60, race, true, undefined, undefined, undefined, undefined, seat === 1 && i > 15)
      }
      const { trackingVelocity, seconds } = chip.material.uniforms
      const time = seconds.value
      for (const r of race.racers) {
        spray.follow(r, track.at(r.distance), [])
        assert.ok(Math.abs(trackingVelocity.value.length() - r.speed) < 1e-6)
      }
      assert.equal(seconds.value, time)
      return [cloud, chip].map(({ geometry }) => {
        assert.ok(geometry.instanceCount > 25)
        return geometry.attributes.birth.array.slice(0, 16 * geometry.instanceCount)
      })
    }
    assert.deepEqual(run(1), run(0))
  }
})

test('a single rear tyre sheds rain on either side of the tread', () => {
  const { race, spray, cloud } = setup('rain', false, 'motorbike')
  Object.assign(race.player, { speed: 42, lateral: 0 })
  for (let i = 0; i < 24; i++) {
    race.player.distance = 110 + .7 * i
    spray.update(1 / 60, race)
  }
  const sizes = Array.from({ length: cloud.geometry.instanceCount }, (_, i) => cloud.geometry.attributes.shape.getX(i))
  assert.ok(sizes.every(size => Math.abs(size) > .1))
  assert.ok(Math.min(...sizes) < 0 && Math.max(...sizes) > 0)
})

test('a split plume is distant for the follower but stays local in the leading seat', () => {
  const { race, spray, cloud } = setup('day', true)
  const { value: lane } = cloud.material.uniforms.splitLane
  const follower = track.at(110), leader = track.at(120)
  const rearTyre = leader.position.clone().addScaledVector(leader.forward, -1.36)
  const ahead = () => lane.x * rearTyre.x + lane.y * rearTyre.z + lane.z
  assert.equal(lane.length(), 0)
  spray.follow(race.player, follower, [])
  assert.ok(ahead() > 7.6)
  spray.follow(race.player, leader, [])
  assert.ok(ahead() < 0)
  spray.update(0, race)
  assert.equal(lane.length(), 0, 'an unsplit repaint restores the full fan')
  spray.follow(race.player, follower, [])
  spray.reset()
  assert.equal(lane.length(), 0)
})
