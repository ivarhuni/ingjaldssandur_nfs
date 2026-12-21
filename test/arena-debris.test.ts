import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import * as RAPIER from '@dimforge/rapier3d-compat'
import { ArcDebris, RapierDebris, debrisBackend, debrisFailure, fetchDebrisModule, loadDebrisPhysics, resetDebrisPhysics, startDebrisPhysics, townDebris, type DebrisBackend } from '../src/arena-debris'
import { Breakables, type BreakEvent } from '../src/arena-breakables'
import { ArenaRound, arenaRate, arenaReady } from '../src/arena-sim'
import { ArenaWorld } from '../src/arena-world'
import { flyingTapeSeconds, rubbleFadeSeconds } from '../src/arena-signal'
import { TownSet } from '../src/arena-town'
import { townPlan } from '../src/arena-town-plan'
import { activateGraphics, tiers } from '../src/graphics'
import type { Drive } from '../src/types'

// K8: the cosmetic Rapier world behind the Debris interface. The 2D
// simulation decides every outcome; these tests hold the backend to that.
const blank = () => ({ wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() })
const gas: Drive = { steer: 0, throttle: 1, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }
const quiet = async <V>(run: () => Promise<V>) => {
  const said: string[] = [], keep = { error: console.error, warn: console.warn }
  console.error = (...a: unknown[]) => { said.push('error ' + a.join(' ')) }
  console.warn = (...a: unknown[]) => { said.push('warn ' + a.join(' ')) }
  try { return { value: await run(), said } } finally { Object.assign(console, keep) }
}
const breakOf = (unit: number, tick: number, dx = 1, dz = 0, cause: BreakEvent['cause'] = 'touch'): BreakEvent =>
  ({ kind: 'break', tick, site: 0, unit, generation: 1, cause, driver: 0, x: 0, z: 0, dx, dz } as unknown as BreakEvent)

test('the pinned Rapier exposes every call the prototype used', async () => {
  for (const name of ['init', 'World', 'RigidBodyDesc', 'ColliderDesc', 'version'] as const) assert.equal(typeof RAPIER[name], 'function', name)
  for (const name of ['fixed', 'dynamic', 'kinematicPositionBased'] as const) assert.equal(typeof RAPIER.RigidBodyDesc[name], 'function', name)
  for (const name of ['cuboid', 'cylinder', 'trimesh'] as const) assert.equal(typeof RAPIER.ColliderDesc[name], 'function', name)
  const desc = RAPIER.RigidBodyDesc.dynamic()
  for (const name of ['setTranslation', 'setRotation', 'setGravityScale', 'setCanSleep', 'setAngularDamping', 'setLinearDamping'] as const)
    assert.equal(typeof desc[name], 'function', name)
  const collider = RAPIER.ColliderDesc.cuboid(1, 1, 1)
  for (const name of ['setFriction', 'setRestitution', 'setDensity'] as const) assert.equal(typeof collider[name], 'function', name)
  await RAPIER.init()
  assert.equal(RAPIER.version(), '0.21.0')
  const world = new RAPIER.World({ x: 0, y: -12, z: 0 })
  world.timestep = 1 / 60
  const body = world.createRigidBody(desc)
  world.createCollider(collider, body)
  for (const name of ['setLinvel', 'setAngvel', 'setTranslation', 'translation', 'rotation', 'isSleeping', 'sleep', 'setGravityScale',
    'setNextKinematicTranslation', 'setNextKinematicRotation', 'setBodyType', 'setEnabled', 'setRotation', 'wakeUp', 'applyImpulse'] as const)
    assert.equal(typeof body[name], 'function', name)
  world.step()
  // RapierDebris steps the pipeline directly once its pool is mapped.
  assert.equal(typeof world.physicsPipeline.step, 'function')
  world.physicsPipeline.step(world.gravity, world.integrationParameters, world.islands, world.broadPhase, world.narrowPhase, world.bodies,
    world.colliders, world.softBodies, world.impulseJoints, world.multibodyJoints, world.ccdSolver)
  world.removeRigidBody(body)
  world.free()
})

test('a forced init failure falls back to arcs with no console error', async () => {
  for (const failing of [
    () => Promise.reject(new Error('no physics module')),
    async () => ({ ...RAPIER, init: () => Promise.reject(new Error('WebAssembly.instantiate refused')) }) as never,
  ]) {
    resetDebrisPhysics()
    const { value, said } = await quiet(async () => {
      const backend = await loadDebrisPhysics(failing)
      const debris = townDebris(blank(), { plan: townPlan })
      const kind = debris instanceof ArcDebris
      debris.dispose()
      return { backend, kind }
    })
    assert.deepEqual(value, { backend: 'arcs', kind: true })
    assert.deepEqual(said, [])
    assert.equal(debrisBackend(), 'arcs')
    assert.match(debrisFailure() ?? '', /physics module|refused/)
  }
  // WebAssembly missing altogether: no import is tried.
  resetDebrisPhysics()
  const wasm = globalThis.WebAssembly
  let imported = false
  try {
    Reflect.deleteProperty(globalThis, 'WebAssembly')
    const { value, said } = await quiet(() => loadDebrisPhysics(async () => { imported = true; return RAPIER }))
    assert.equal(value, 'arcs')
    assert.deepEqual(said, [])
  } finally { globalThis.WebAssembly = wasm }
  assert.equal(imported, false)
  resetDebrisPhysics()
})

test('choosing seats fetches the module but only a town start warms the physics', async () => {
  resetDebrisPhysics()
  const seats = fetchDebrisModule()
  assert.equal(debrisBackend(), 'arcs')
  await seats
  assert.equal(debrisBackend(), 'arcs')
  assert.equal(await startDebrisPhysics(), 'rapier')
  assert.equal(debrisBackend(), 'rapier')
  resetDebrisPhysics()
})

test('the town builds Rapier debris once physics is ready, and a burst tumbles, settles and fades by A3', async () => {
  resetDebrisPhysics()
  assert.equal(await loadDebrisPhysics(), 'rapier')
  const debris = townDebris(blank(), { plan: townPlan })
  assert.ok(debris instanceof RapierDebris)
  assert.equal(debris.backend, 'rapier')
  const town = new Breakables(), unit = town.units[0]
  debris.burst(breakOf(0, 1), unit, 'wood')
  assert.equal(debris.active, 4)
  let longest = 0, turned = false
  for (let i = 0; i < 4 * 120; i++) {
    debris.update(1 / 120)
    for (const p of debris.tapes()) {
      if (p.flying) longest = Math.max(longest, p.age)
      else if (p.age > flyingTapeSeconds + rubbleFadeSeconds + .01) assert.equal(p.tape, 0)
    }
    turned ||= debris.poses().some(p => Math.abs(p.qx) + Math.abs(p.qz) > .2)
  }
  assert.ok(turned, 'pieces tumble')
  assert.ok(longest > 0 && longest <= flyingTapeSeconds + 1e-9, 'longest flight ' + longest)
  assert.equal(debris.active, 0)
  assert.equal(debris.settled, 4)
  debris.dispose()
})

test('Rapier rubble lands on the height surfaces: the keep falls onto the mound top, not into it', async () => {
  assert.equal(await loadDebrisPhysics(), 'rapier')
  const debris = townDebris(blank(), { plan: townPlan }) as RapierDebris
  const town = new Breakables(), keep = townPlan.sites.findIndex(s => s.id === 'castle-keep')
  const ground = new ArenaWorld(townPlan)
  let tick = 1
  for (const i of town.members[keep]) debris.burst(breakOf(i, tick, .3, .2, 'blast'), town.units[i], 'wood')
  for (let i = 0; i < 3 * 120; i++) debris.update(1 / 120)
  const rest = debris.poses().filter(p => !p.flying)
  assert.ok(rest.length >= 40, 'settled ' + rest.length)
  let onTop = 0
  for (const p of rest) {
    const under = ground.ground(p.x, p.z).height
    // Never buried: the centre stays above the surface beneath it.
    assert.ok(p.y > under - .02, 'piece at ' + [p.x, p.y, p.z].map(v => v.toFixed(2)) + ' under ' + under.toFixed(2))
    if (under > 2.5) onTop++
  }
  assert.ok(onTop >= rest.length / 3, 'pile on the mound top ' + onTop + '/' + rest.length)
  // Nothing leaves the town through the tyre wall.
  for (const p of rest) assert.ok(Math.hypot(p.x, p.z) < townPlan.apothem / Math.cos(Math.PI / 8), 'inside the wall')
  debris.dispose()
})

test('Rapier pool and settled caps hold, and a restock sweeps its site', async () => {
  assert.equal(await loadDebrisPhysics(), 'rapier')
  const debris = townDebris(blank(), { plan: townPlan, pool: 24, cap: 40 }) as RapierDebris
  assert.equal(debris.backend, 'rapier')
  const town = new Breakables()
  let worst = 0, rubble = 0, tick = 1
  for (let n = 0; n < town.units.length; n++) {
    debris.burst(breakOf(n, tick, Math.cos(n), Math.sin(n), n % 3 ? 'touch' : 'blast'), town.units[n], n % 2 ? 'wood' : 'cardboard')
    if (n % 4 === 0) { tick++; debris.update(1 / 60) }
    worst = Math.max(worst, debris.active)
    rubble = Math.max(rubble, debris.settled)
  }
  for (let i = 0; i < 300; i++) { debris.update(1 / 120); worst = Math.max(worst, debris.active); rubble = Math.max(rubble, debris.settled) }
  assert.equal(worst, 24)
  assert.equal(rubble, 40)
  assert.equal(debris.active, 0)
  const lying = debris.poses().filter(p => !p.flying)
  assert.equal(lying.length, 40)
  const p = lying[0], before = debris.settled
  debris.sweep(p.x, p.z, .5, .5)
  assert.ok(debris.settled < before)
  assert.ok(debris.poses().every(q => Math.abs(q.x - p.x) > .5 || Math.abs(q.z - p.z) > .5))
  debris.dispose()
})

test('world.free() on exit and on retry: every town set frees its own world', async () => {
  assert.equal(await loadDebrisPhysics(), 'rapier')
  const free = RAPIER.World.prototype.free
  let freed = 0
  RAPIER.World.prototype.free = function (this: RAPIER.World) { freed++; return free.call(this) }
  try {
    for (let round = 0; round < 3; round++) {
      const town = new Breakables(), set = new TownSet(town, { textures: blank(), plan: townPlan })
      assert.equal(set.debris.backend, 'rapier')
      town.blast(1, 0, 0, 12, 0)
      set.update(1 / 60)
      set.update(1 / 60)
      assert.ok(set.debris.active > 0)
      set.dispose()
      assert.equal(freed, round + 1)
      // A late frame after exit is ignored, never a use-after-free.
      set.debris.update(1 / 60)
      set.debris.burst(breakOf(0, 9), town.units[0], 'wood')
    }
  } finally { RAPIER.World.prototype.free = free }
})

test('a seeded round scores identically with no debris, arcs or Rapier, on every quality preset (G2)', async () => {
  assert.equal(await loadDebrisPhysics(), 'rapier')
  const play = (backend: DebrisBackend | undefined) => {
    const game = new ArenaRound(['rover', 'cx30', 'massey-max', 'volvo'], 'town', 11)
    game.tick = arenaReady * arenaRate
    const set = backend && new TownSet(game.town!.breakables, { textures: blank(), plan: game.town!.plan, debris: backend })
    if (set) assert.equal(set.debris.backend, backend)
    let peak = 0
    for (let i = 0; i < 15 * 60 && !game.done; i++) {
      game.advance(1 / 60, [gas])
      set?.update(1 / 60)
      peak = Math.max(peak, set?.debris.active ?? 0)
    }
    set?.dispose()
    return { score: game.field.map(d => [d.score, d.units, d.towers, d.x.toFixed(6), d.z.toFixed(6)].join()), peak }
  }
  const reference = play(undefined)
  for (const quality of tiers) {
    activateGraphics({ quality })
    for (const backend of ['arcs', 'rapier'] as const) {
      const run = play(backend)
      assert.ok(run.peak > 0, quality + ' ' + backend + ' threw debris')
      assert.deepEqual(run.score, reference.score, quality + ' ' + backend)
    }
  }
  activateGraphics({ quality: 'low' })
})
