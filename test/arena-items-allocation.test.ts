import assert from 'node:assert/strict'
import test from 'node:test'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { ArenaRound, arenaRate, arenaReady } from '../src/arena-sim'
import { ArenaItems } from '../src/arena-items'
import { ArenaItemSounds } from '../src/arena-item-sounds'
import type { Drive } from '../src/types'

// Its own file, so the measurement runs in a fresh process (method:
// arena-audio-allocation.test.ts). The adapter and its sounds run every
// frame of a town round. DeckItems.step belongs to the shared item system
// and is stubbed, so this measures the adapter alone.
test('the items adapter and its sounds allocate nothing on a quiet frame, with a rocket in flight or during Túrbó', () => {
  setFlagsFromString('--expose_gc')
  const gc = runInNewContext('gc') as () => void
  const round = new ArenaRound(['cx30'], 'town')
  round.tick = arenaReady * arenaRate + 1
  const items = new ArenaItems(round, { humans:[0], pickups:true })
  items.deck.step = () => {}
  const state = new Float64Array(1)
  const sounds = new ArenaItemSounds(items, round, 0, { chime:hz => { state[0] += hz }, impact:(_kind, intensity) => { state[0] += intensity } })
  const drive:Drive = { steer:0, throttle:1, brake:0, clutch:0, boost:false, handbrake:false, shiftUp:false, shiftDown:false, reset:false }
  const frame = () => {
    round.tick += arenaRate / 60
    if (round.time > 80) round.tick = arenaReady * arenaRate + 1
    const out = items.drive(0, drive)
    if (out.boost) state[0] += 1
    items.step(1 / 60)
    sounds.update(true)
  }
  const measure = () => {
    for (let i = 0; i < 100000; i++) frame()
    let quietest = Infinity
    for (let window = 0; window < 5; window++) {
      gc()
      const before = process.memoryUsage().heapUsed
      for (let i = 0; i < 20000; i++) frame()
      quietest = Math.min(quietest, process.memoryUsage().heapUsed - before)
    }
    return quietest
  }
  const quiet = measure()
  assert.ok(quiet < 64 * 1024, 'quiet frames: ' + quiet)
  // A rocket in flight across open deck, swept every frame against every
  // crate. ArenaWorld.ray belongs to the town, not this adapter, and makes
  // its own closures on every call (about 130 B), so it is stubbed here.
  round.town!.world.ray = () => null
  const d = round.field[0]
  d.x = 0; d.z = -12; d.yaw = 0
  const rocket = { id:1e6, kind:'bazooka' as const, owner:0, x:0, z:-12, y:0, dx:1, dz:0, speed:0, age:0, life:1e9, target:-1, phase:'flying' as const }
  items.deck.shots.push(rocket)
  let step = 0
  items.deck.step = () => { rocket.x = Math.sin(++step * .01) * 6 }
  const flying = measure()
  // The sweep itself allocates nothing (0.3 B a frame in a fresh process);
  // after the quiet frames V8 re-optimises and boxes one to three doubles a
  // frame (16 to 48 B measured). The bar catches a new object per crate or
  // per frame, which is what the sweep used to make (about 250 B).
  assert.ok(flying / 20000 <= 64, 'per rocket frame: ' + (flying / 20000).toFixed(1) + ' B')
  // Túrbó: the boost is held through the drive without a new object (a
  // new drive object a frame was 96 B); boxed doubles as above.
  items.deck.states[0].turbo = 1e9
  const turbo = measure()
  assert.ok(turbo / 20000 <= 64, 'per Túrbó frame: ' + (turbo / 20000).toFixed(1) + ' B')
  assert.ok(Number.isFinite(state[0]))
})
