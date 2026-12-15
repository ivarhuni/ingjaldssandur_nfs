import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { makeSpray } from '../src/spray'

const deck = road624.at(bridge)

function crossing(id: string, yaw = 0, lateral = 0, light: 'day' | 'rain' = 'day', motion = true) {
  const car = cars.find(c => c.id === id)!
  const race = new Race(road624, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  Object.assign(race.player, { yaw, lateral })
  const spray = makeSpray(road624, light, motion)
  const layers = ['CLOUD', 'CHIP'].map(kind =>
    spray.root.getObjectByName('Wheel effect ' + kind) as Mesh<InstancedBufferGeometry>)
  function tick(offset: number, dt: number, speed = 20) {
    race.player.distance = bridge + offset
    race.player.speed = speed
    spray.update(dt, race)
    return layers.map(({ geometry }) => {
      const birth = geometry.getAttribute('birth')
      return Array.from({ length: geometry.instanceCount }, (_, i) => {
        const x = birth.getX(i) - deck.position.x, z = birth.getZ(i) - deck.position.z
        return { along: x * deck.forward.x + z * deck.forward.z,
          across: x * deck.right.x + z * deck.right.z, time: birth.getW(i) }
      })
    })
  }
  return { tick, spray, layers, race }
}

for (const [id, yaw, lateral] of [['cx30', 0, 0], ['massey', .4, -.25], ['rover', -.49, .54]] as const) {
  test(`624 · ${id} stops throwing dry gravel across Áin, including the deck lip`, () => {
    const { tick, layers } = crossing(id, yaw, lateral)
    const frames = Array.from({ length: 49 }, (_, i) => tick(-7 + i / 3, 1 / 60))
    layers.forEach(({ name }, index) => {
      const births = frames.flatMap((frame, i) => frame[index].filter(b => b.time > i / 60))
      const onDeck = births.filter(b => Math.abs(b.along) < 4 && Math.abs(b.across) <= 1.9)
      assert.equal(onDeck.length, 0, `${name} on deck at ${JSON.stringify(onDeck[0])}`)
      for (const side of [-1, 1]) {
        assert.ok(births.some(b => side * b.along >= 4 && side * b.along <= 6), `${name} near joint ${side}`)
      }
    })
  })
}

test('624 · one long tick keeps the gravel portion of each joint crossing, even on retry', () => {
  const { tick, spray } = crossing('massey', .4, -.25, 'day', false)
  function run() {
    tick(-7, .12, 50)
    const entry = tick(-1, .12, 50)
    assert.deepEqual(tick(-1, 0, 50), entry)
    const middle = tick(2, .06, 50)
    middle.forEach((pool, i) => {
      assert.equal(pool.length, entry[i].length, 'approaching grit stays airborne without new births')
      assert.deepEqual(pool, entry[i])
    })
    const exit = tick(8, .12, 50)
    entry.forEach((before, i) => {
      assert.ok(before.length > 0 && before.every(b => b.along <= -4))
      const after = exit[i].filter(b => b.time > .3)
      assert.ok(after.length > 0 && after.every(b => b.along >= 4))
    })
    return exit
  }
  const first = run()
  spray.reset()
  assert.deepEqual(run(), first)
})

test('624 · wet tyres still throw mist and drops on the compacted span', () => {
  const { tick } = crossing('rover', -.49, .54, 'rain')
  tick(-1, .1)
  for (const pool of tick(1, .1)) {
    assert.ok(pool.some(b => Math.abs(b.along) < 4 && Math.abs(b.across) < 1.7))
  }
})

test('624 · rolling tyres leave no loose tread on the span but a sliding tyre can leave rubber', () => {
  const { tick, spray, race } = crossing('cx30')
  const marks = spray.root.getObjectByName('Wheel effect PRINT') as Mesh<InstancedBufferGeometry>
  tick(-1, .05)
  tick(0, .05)
  assert.equal(marks.geometry.instanceCount, 0)
  race.drifting = true
  tick(1, .05)
  assert.ok(marks.geometry.instanceCount > 0)
})
