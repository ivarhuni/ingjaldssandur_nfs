import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Flames, grains, onCar } from '../src/flames'
import { activateGraphics } from '../src/graphics'
import { firework } from '../src/item-firework'
import { fireworkShow, shells } from '../src/item-firework-show'
import { jet } from '../src/item-jet'
import { jetShow } from '../src/item-jet-show'
import { ride, rideTime } from '../src/item-ride'
import { rideShow } from '../src/item-ride-show'
import { turbo } from '../src/item-turbo'
import { turboShow } from '../src/item-turbo-show'
import { wave } from '../src/item-wave'
import { waveShow } from '../src/item-wave-show'
import { lateDrawing, LateLight } from '../src/late-light'
import { Race } from '../src/race'
import type { ItemKind } from '../src/race-items'
import { SmokeBalls } from '../src/smoke-balls'
import { Sparks } from '../src/sparks'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'
import { onRoster } from './item-roster'

// What the weapons burn, throw and break on High: flames, stars and water with
// a volume. The other tiers keep their painted cones, sprites and slabs.
test.afterEach(() => activateGraphics({ quality: 'low' }))
type Cloud = T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
const course = (id: string) => racingTracks.find(t => t.id === id)!

function scene<R>(id: string, quality: 'high' | 'low', run: (s: { fx: TrackPowers, r: Race, frames: (n?: number) => void, part: (name: string) => T.Object3D | undefined }) => R) {
  activateGraphics({ quality })
  return onRoster([ride, firework, turbo, jet, wave], [rideShow, fireworkShow, turboShow, jetShow, waveShow], () => {
    const track = course(id), r = new Race(track, cars[0], makeTune(cars[0]), false, 'club')
    r.countdown = 0
    const fx = new TrackPowers(track, 'day'), roots = r.racers.map(d => makeVehicle(d.car, makeTune(d.car)).root)
    fx.bindCars(roots.map((root, i) => ({ root, id: r.racers[i].car.id })))
    fx.update(r, r, true, true)
    const frames = (n = 2) => {
      for (let i = 0; i < n; i++) {
        r.time += 1 / 60
        roots.forEach((root, k) => { root.position.set(k * 6, 0, -r.racers[k].distance); root.quaternion.identity() })
        fx.update(r, r, true)
      }
    }
    return run({ fx, r, frames, part: name => fx.root.getObjectByName(name) })
  })
}
const many = (mesh: T.Object3D | undefined) => mesh?.visible ? (mesh as Cloud).geometry.instanceCount : 0
const running = (r: Race, kind: ItemKind, left: number, seat = 0) => Object.assign(r.items.states[seat], { held: null, rolling: 0, active: kind, activeLeft: left })
const idle = (r: Race, seat = 0) => Object.assign(r.items.states[seat], { held: null, active: null, activeLeft: 0 })
function lit(root: T.Object3D, name: string) {
  let n = 0
  root.traverseVisible(node => { if (node.name === name) n++ })
  return n
}

test('a flame is one instance, a full pool drops the rest, and the list starts anew every frame', () => {
  const flames = new Flames(3, 'Test', 'flames'), at = new T.Vector3(1, 2, 3), way = new T.Vector3(0, 0, 1)
  flames.begin()
  flames.end()
  assert.equal(flames.mesh.visible, false)
  for (let i = 0; i < 5; i++) flames.burn(at, way, 2, .2, 0xff8a22, 1, { lot: i })
  flames.end()
  assert.deepEqual([flames.count, many(flames.mesh)], [3, 3])
  const from = flames.mesh.geometry.getAttribute('from')
  assert.deepEqual([from.getX(0), from.getY(0), from.getZ(0), from.getW(0)], [1, 2, 3, 2])
  flames.begin()
  flames.burn(at, way, 2, .2, 0xff8a22, 0)
  flames.burn(at, way, 0, .2, 0xff8a22)
  flames.end()
  assert.equal(flames.mesh.visible, false, 'nothing without power or length')
  flames.end(true)
  assert.equal(many(flames.mesh), 1, 'one nobody sees, to link the program')
})

test('a nozzle is found where its car stands now, before the mount has followed', () => {
  const car = new T.Group(), holder = new T.Group(), mount = new T.Group(), rail = new T.Group(), nozzle = new T.Object3D()
  car.position.set(4, 1, -60); car.quaternion.setFromEuler(new T.Euler(.1, .7, -.2)); car.scale.setScalar(1.1)
  mount.position.set(0, 1.4, .3); mount.scale.setScalar(.9); rail.position.x = -.64; rail.rotation.y = .4; nozzle.position.set(0, .4, .6)
  holder.add(mount.add(rail.add(nozzle)))
  const found = onCar(nozzle, mount, car, new T.Vector3())
  holder.position.copy(car.position); holder.quaternion.copy(car.quaternion); holder.scale.copy(car.scale)
  holder.updateMatrixWorld(true)
  assert.ok(found.distanceTo(new T.Vector3().setFromMatrixPosition(nozzle.matrixWorld)) < 1e-9)
})

test('grains leave a nozzle at their rate, along its way and spread to all sides', () => {
  const sparks = new Sparks(2048, 'Test', 'tyre sparks'), at = new T.Vector3(0, 1, 0), way = new T.Vector3(0, 0, 1)
  sparks.seconds.value = 5
  for (let i = 0; i < 60; i++) grains(sparks, 1 / 60, 300, at, way, 4, 9, 2, .5, 0xffca44, 1)
  sparks.flush()
  const n = many(sparks.mesh), motion = sparks.mesh.geometry.getAttribute('motion')
  assert.ok(n > 270 && n < 330, String(n))
  for (let i = 0; i < n; i++) {
    assert.ok(motion.getZ(i) > 1.9 && motion.getZ(i) < 11.1, String(motion.getZ(i)))
    assert.ok(Math.hypot(motion.getX(i), motion.getZ(i) - 6.5) < 4.6)
    assert.ok(motion.getW(i) > .1 && motion.getW(i) < .7)
  }
})

for (const [kind, id, cone, each] of [['ride', 'brekka', 'Ride flame', 1], ['turbo', 'brekka', 'Boost flame', 2], ['jet', 'airport', 'Jet afterburner', 2]] as const)
  test('the ' + kind + ' burns real gas on High and painted cones below', () => {
    scene(id, 'high', ({ fx, r, frames, part }) => {
      frames()
      assert.equal(many(part('Item flames')), 0)
      running(r, kind, kind === 'ride' ? rideTime - 1 : 1.5)
      frames()
      assert.equal(many(part('Item flames')), each)
      assert.equal(lit(fx.root, cone), 0, 'no cone inside the gas')
      idle(r)
      frames()
      assert.equal(many(part('Item flames')), 0)
    })
    scene(id, 'low', ({ fx, r, frames, part }) => {
      assert.equal(part('Item flames'), undefined)
      running(r, kind, kind === 'ride' ? rideTime - 1 : 1.5)
      frames()
      assert.equal(lit(fx.root, cone), each)
    })
  })

test('a firework bursts into stars that fly on their own, once, and a retry clears the sky', () => scene('brekka', 'high', ({ r, frames, part }) => {
  const at = r.player.distance + 60, stars = () => part('New Year stars') as Cloud
  frames()
  assert.equal(many(stars()), 0)
  r.items.events.push({ id: 70, kind: 'blast', racer: 1, owner: 4, item: 'firework', radius: 7, distance: at, lateral: 0, age: 0 })
  frames()
  const n = many(stars())
  assert.ok(n >= shells.length * 200, String(n))
  frames(20)
  assert.equal(many(stars()), n, 'the event stays in the list, the stars leave once')
  const heaps = many(part('Item smoke and fire'))
  assert.ok(heaps >= 40, 'dyed powder ' + heaps)
  // They open as wide as the shell they stand for.
  const motion = stars().geometry.getAttribute('motion')
  let fastest = 0
  for (let i = 0; i < n; i++) fastest = Math.max(fastest, Math.hypot(motion.getX(i), motion.getY(i), motion.getZ(i)))
  assert.ok(fastest / 1.25 > shells[2].radius && fastest / 1.25 < shells[2].radius * 1.4, String(fastest))
  // Nothing of it is left once it has burnt out, and nothing after a retry.
  frames(200)
  assert.equal(many(stars()), 0)
  r.items.events.length = 0
  r.time = 0
  frames(1)
  assert.equal(many(part('Item smoke and fire')), 0)
}))

test('the Alda is a breaking wave with spray on High, dry again when it ends, and only on the coast', () => {
  scene('saebol', 'high', ({ fx, r, frames, part }) => {
    const crest = () => { let mesh: T.Mesh | undefined; fx.root.traverse(o => { if (o.name === 'Wave crest' && !mesh) mesh = o as T.Mesh }); return mesh! }
    r.racers[0].speed = 40
    frames()
    assert.equal(many(part('Wave | splash')), 0)
    assert.equal((crest().material as T.Material).name, 'Wave water')
    running(r, 'wave', 2)
    frames(12)
    assert.ok(lit(fx.root, 'Wave crest') === 1)
    assert.ok(many(part('Wave | splash')) > 60 && many(part('Wave | drops')) > 200, many(part('Wave | splash')) + ' ' + many(part('Wave | drops')))
    idle(r)
    frames(200)
    assert.deepEqual([lit(fx.root, 'Wave crest'), many(part('Wave | splash')), many(part('Wave | drops'))], [0, 0, 0])
  })
  scene('brekka', 'high', ({ part }) => assert.equal(part('Wave | splash'), undefined, 'no water is kept where no wave is dealt'))
  scene('saebol', 'low', ({ fx, r, frames, part }) => {
    running(r, 'wave', 2)
    frames()
    assert.equal(lit(fx.root, 'Wave crest'), 1)
    assert.equal(part('Wave | splash'), undefined)
  })
})

test('two drivers apart each keep the fire of their own picture, though both pictures are drawn at the end', () => {
  const world = new T.Scene(), fire = new Flames(8, 'Fire', 'flames'), smoke = new SmokeBalls(8, 'Smoke', 'item smoke')
  world.add(fire.mesh, smoke.mesh)
  const at = new T.Vector3(), way = new T.Vector3(0, 0, 1), eye = new T.Vector3(0, 2, 9)
  const burn = (seat: 0 | 1, n: number) => {
    fire.begin(seat); smoke.begin(seat)
    for (let i = 0; i < n; i++) { fire.burn(at, way, 2, .2, 0xff8a22, 1, { lot: i }); smoke.puff(i, 1, 0, 1, i, 0, .8, 0xffffff) }
    fire.end(); smoke.end(eye)
  }
  let seen: string[] = []
  const renderer = {
    getClearColor() {}, getClearAlpha: () => 1, setClearColor() {}, setRenderTarget() {}, clear() {},
    render: (list: T.Scene) => { for (const m of list.children) seen.push(m.name + ' ' + many(m)) },
  } as unknown as T.WebGLRenderer
  const target = new T.WebGLRenderTarget(64, 64), depth = new T.Texture()
  const passes = (['smoke', 'light'] as const).map(kind => new LateLight(kind, target, 1, depth, depth))
  // What each lens shows, by the seat it belongs to.
  const show = (...lenses: (0 | 1 | undefined)[]) => lenses.map(only => {
    seen = []
    for (const pass of passes) pass.draw(renderer, [{ camera: new T.PerspectiveCamera(), x: 0, y: 0, w: 32, h: 64, seat: only }], { x: 0, y: 0, z: -1 })
    return seen
  })
  try {
    lateDrawing(true, world)
    burn(0, 3)
    burn(1, 0)
    assert.deepEqual(show(0, 1), [['Smoke 3', 'Fire 3'], []], 'the second player has nothing to see, the first still does')
    burn(0, 1)
    burn(1, 2)
    assert.deepEqual(show(0, 1), [['Smoke 1', 'Fire 1'], ['Smoke 2', 'Fire 2']])
    assert.equal(fire.second?.material, fire.mesh.material, 'one program for both')
    // Side by side in one frame, in the order of their lenses.
    seen = []
    const beside = [0, 1].map(i => ({ camera: new T.PerspectiveCamera(), x: 32 * i, y: 0, w: 32, h: 64 }))
    for (const pass of passes) pass.draw(renderer, beside, { x: 1, y: 0, z: -32 })
    assert.deepEqual(seen, ['Smoke 1', 'Smoke 2', 'Fire 1', 'Fire 2'])
    // Everything is out for both.
    smoke.clear()
    assert.ok(!smoke.shown)
    burn(0, 0)
    burn(1, 0)
    assert.deepEqual(show(0, 1), [[], []])
    // Without a depth of the world they are drawn with it, one lens after the other, from one list.
    burn(1, 2)
    lateDrawing(false, world)
    burn(0, 3)
    burn(1, 1)
    assert.deepEqual([many(fire.mesh), many(fire.second), many(smoke.mesh), many(smoke.second)], [1, 0, 1, 0])
  } finally { lateDrawing(false, world) }
})

test('a retry throws the same sparks as the first try', () => scene('brekka', 'high', ({ fx, r, frames, part }) => {
  const once = () => {
    r.time = 0
    running(r, 'ride', rideTime - 1)
    fx.update(r, r, true, true)
    frames(20)
    const sparks = part('Tyre sparks') as Cloud, n = many(sparks), { data } = sparks.geometry.getAttribute('birth') as T.InterleavedBufferAttribute
    return { n, floats: Array.from(data.array.slice(0, n * data.stride)).join() }
  }
  const first = once()
  assert.ok(first.n > 40, String(first.n))
  frames(7)
  for (let i = 0; i < 2; i++) {
    const again = once()
    assert.equal(again.n, first.n)
    assert.ok(again.floats === first.floats, 'other sparks in race ' + (i + 2))
  }
}))
