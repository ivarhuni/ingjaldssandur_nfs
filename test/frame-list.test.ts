import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { drawWhole, FrameList, moved, shareFrameLists, updateShown } from '../src/frame-list'
import { makeScenery } from '../src/scenery'
import { racingTracks } from '../src/tracks'
import { warmScene } from '../src/warm-scene'
import { anchorLandscape, makeWorld } from '../src/world'

type Hook = (renderer: unknown, scene: T.Scene, camera: T.Camera) => void
type Drawn = { main: string[], shadow: string[], lights: T.Light[] }
const draws = (o: T.Object3D) => o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite

// WebGLRenderer.render of Three r180 without the drawing: the same walk,
// culling and hooks in the same order, for the lens and for the sun.
function rendererFor() {
  let drawn: Drawn
  const frustum = new T.Frustum()
  const inView = (o: T.Object3D, f: T.Frustum) => !o.frustumCulled ||
    (o instanceof T.Sprite ? f.intersectsSprite(o) : f.intersectsObject(o))
  const shadowMap = {
    render(lights: T.Light[], scene: T.Scene, camera: T.Camera) {
      for (const light of lights) {
        const { shadow } = light as T.DirectionalLight
        shadow.updateMatrices(light)
        const sun = shadow.getFrustum()
        const visit = (o: T.Object3D) => {
          if (!o.visible) return
          if (o.layers.test(camera.layers) && draws(o) && !(o instanceof T.Sprite) && o.castShadow && inView(o, sun)) drawn.shadow.push(o.uuid)
          o.children.forEach(visit)
        }
        visit(scene)
      }
    },
  }
  const renderer = { shadowMap, render(scene: T.Scene, camera: T.Camera) {
    drawn = { main: [], shadow: [], lights: [] }
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    ;(scene.onBeforeRender as unknown as Hook)(renderer, scene, camera)
    frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const project = (o: T.Object3D, order: number) => {
      if (!o.visible) return
      if (o.layers.test(camera.layers)) {
        if (o instanceof T.Group) order = o.renderOrder
        else if (o instanceof T.LOD) { if (o.autoUpdate) o.update(camera) }
        else if (o instanceof T.Light) drawn.lights.push(o)
        else if (draws(o) && inView(o, frustum)) drawn.main.push(o.uuid + ' ' + order + ' ' + o.matrixWorld.elements.join())
      }
      for (const child of o.children) project(child, order)
    }
    project(scene, 0)
    shadowMap.render(drawn.lights.filter(l => l.castShadow), scene, camera)
    ;(scene.onAfterRender as unknown as Hook)(renderer, scene, camera)
    drawn.main.sort()
    drawn.shadow.sort()
    return drawn
  } }
  shareFrameLists(renderer as unknown as T.WebGLRenderer)
  return renderer
}

function sunOver(scene: T.Scene) {
  const sun = new T.DirectionalLight()
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -56, right: 56, top: 56, bottom: -56, near: .5, far: 380 })
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun, sun.target)
  return sun
}
const box = () => new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
function freeze(node: T.Object3D) {
  node.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false })
  return node
}
// The world matrices Three's own full walk would give, without touching the scene.
function expected(node: T.Object3D): T.Matrix4 {
  const local = node.matrixAutoUpdate ? new T.Matrix4().compose(node.position, node.quaternion, node.scale) : node.matrix.clone()
  return node.parent ? local.premultiply(expected(node.parent)) : local
}
function assertCurrent(scene: T.Scene) {
  scene.traverseVisible(o => {
    const want = expected(o).elements, have = o.matrixWorld.elements
    for (let i = 0; i < 16; i++) assert.ok(Math.abs(want[i] - have[i]) < 1e-9, o.name || o.type)
  })
}

// Compare the short list with Three's own walk of the same frame. The short
// list goes first: a level of detail it left behind would then differ.
function same(scene: T.Scene, camera: T.Camera, renderer: ReturnType<typeof rendererFor>, where = '') {
  const flat = renderer.render(scene, camera)
  const whole = drawWhole(scene, () => renderer.render(scene, camera))
  assert.deepEqual(flat.main, whole.main, 'the lens ' + where)
  assert.deepEqual(flat.shadow, whole.shadow, 'the sun ' + where)
  assert.deepEqual(flat.lights, whole.lights, 'the lights ' + where)
  return flat
}

for (const id of ['brekka', 'hals', 'hraun', 'airport', 'descent']) {
  const track = racingTracks.find(t => t.id === id)
  if (!track) continue
  test('the lens and the sun draw the same landscape from the short list on ' + id, () => {
    const scene = new T.Scene(), renderer = rendererFor()
    const sun = sunOver(scene)
    const world = makeWorld(track, 'day'), farm = makeScenery(track, 'day')
    farm.traverse(o => { if (o instanceof T.Mesh) o.castShadow = true })
    const car = new T.Group().add(box())
    scene.add(world, farm, car)
    anchorLandscape(scene, world, farm)
    const list = new FrameList(scene, [world, farm])
    const own = scene.children
    const camera = new T.PerspectiveCamera(60, 1.5, .11, 6500)
    let drawables = 0, most = 0
    scene.traverse(o => { if (draws(o)) drawables++ })
    const stops = 40
    for (let i = 0; i < stops; i++) {
      const frame = track.at(track.length * i / stops)
      car.position.copy(frame.position)
      camera.position.copy(frame.position).addScaledVector(frame.forward, -7)
      camera.position.y += 2.7
      // Look back at every third stop, as the second driver or a replay may.
      camera.lookAt(frame.position.clone().addScaledVector(frame.forward, i % 3 ? 12 : -40))
      sun.target.position.copy(frame.position)
      sun.position.copy(frame.position).add(new T.Vector3(90, 120, 110))
      const flat = same(scene, camera, renderer, 'at ' + i)
      most = Math.max(most, flat.main.length)
      assert.equal(scene.children, own)
      assertCurrent(scene)
    }
    assert.ok(most > 5 && most < drawables)
    list.detach()
  })
}

function yard() {
  const scene = new T.Scene(), renderer = rendererFor()
  sunOver(scene)
  const camera = new T.PerspectiveCamera(60, 1, .1, 500)
  camera.position.z = 10
  const still = new T.Group(), live = new T.Group()
  const house = box(), gate = box(), far = box()
  house.name = 'house'
  gate.name = 'gate'
  far.position.x = 300
  house.castShadow = gate.castShadow = far.castShadow = true
  const pair = new T.Group().add(house, gate)
  still.add(pair, far)
  freeze(still)
  const wheel = box(), hub = new T.Group().add(wheel)
  live.add(hub)
  scene.add(still, live)
  scene.updateMatrix()
  scene.matrixAutoUpdate = false
  const list = new FrameList(scene, [still])
  const sees = (o: T.Object3D) => {
    const d = same(scene, camera, renderer)
    return [d.main.some(row => row.startsWith(o.uuid)), d.shadow.includes(o.uuid)]
  }
  return { scene, renderer, camera, still, live, house, gate, far, pair, hub, wheel, list, sees }
}

test('still objects can be hidden, shown, added and removed, alone or by a parent', () => {
  const { pair, house, gate, far, sees, still } = yard()
  assert.deepEqual([sees(house), sees(gate), sees(far)], [[true, true], [true, true], [false, false]])
  house.visible = false
  assert.deepEqual([sees(house), sees(gate)], [[false, false], [true, true]])
  pair.visible = false
  house.visible = true
  assert.deepEqual([sees(house), sees(gate)], [[false, false], [false, false]])
  pair.visible = true
  assert.deepEqual(sees(house), [true, true])
  gate.removeFromParent()
  assert.deepEqual(sees(gate), [false, false])
  const cart = freeze(new T.Group().add(box()))
  pair.add(cart)
  assert.deepEqual(sees(cart.children[0]), [true, false])
  cart.children[0].castShadow = true
  assert.deepEqual(sees(cart.children[0]), [true, true])
  const post = freeze(box())
  cart.add(post)
  assert.deepEqual(sees(post), [true, false])
  still.visible = false
  assert.deepEqual(sees(house), [false, false])
})

test('a still object moves only when it is marked, with its children and its bounds', () => {
  const { pair, house, far, gate, sees, scene } = yard()
  assert.deepEqual(sees(far), [false, false])
  far.position.x = 1
  assert.deepEqual(sees(far), [false, false])
  moved(far)
  assert.deepEqual(sees(far), [true, true])
  assert.equal(far.matrixWorld.elements[12], 1)
  // A marked parent takes its children along, out of sight and back.
  pair.position.x = 300
  moved(pair)
  assert.deepEqual([sees(house), sees(gate)], [[false, false], [false, false]])
  pair.position.x = 0
  moved(pair)
  assert.deepEqual([sees(house), sees(gate)], [[true, true], [true, true]])
  // Moving the whole scene carries everything, marked or not. The sun and
  // its shadow move along.
  scene.position.x = 300
  scene.updateMatrix()
  assert.deepEqual([sees(house), sees(far)], [[false, true], [false, true]])
  scene.position.x = 0
  scene.updateMatrix()
  assert.deepEqual(sees(house), [true, true])
  // Outside a list the call is harmless.
  moved(new T.Object3D())
})

test('a hidden object costs nothing and is up to date in the frame that shows it', t => {
  const { live, hub, wheel, scene, sees } = yard()
  assert.deepEqual(sees(wheel), [true, false])
  hub.visible = false
  const compose = t.mock.method(wheel.matrix, 'compose'), multiply = t.mock.method(wheel.matrixWorld, 'multiplyMatrices')
  for (let i = 0; i < 5; i++) {
    live.position.x = i
    hub.rotation.y = i * .2
    wheel.position.y = i * .1
    scene.updateMatrixWorld()
  }
  assert.deepEqual([compose.mock.callCount(), multiply.mock.callCount()], [0, 0])
  hub.visible = true
  scene.updateMatrixWorld()
  assertCurrent(scene)
  assert.equal(multiply.mock.callCount(), 1)
  // A hidden part with a fixed local matrix follows its parent as well.
  hub.visible = false
  freeze(hub)
  live.position.x = -2
  scene.updateMatrixWorld()
  hub.visible = true
  scene.updateMatrixWorld()
  assertCurrent(scene)
  // Reading a hidden object's place still gives today's answer.
  hub.visible = false
  live.position.x = 4
  scene.updateMatrixWorld()
  assert.equal(wheel.getWorldPosition(new T.Vector3()).x.toFixed(6), expected(wheel).elements[12].toFixed(6))
})

test('moving parts, lamps and levels of detail inside the still landscape keep working', () => {
  const { scene, renderer, camera, still, list } = yard()
  const mill = new T.Group(), sails = box()
  mill.name = 'mill'
  mill.add(sails)
  const lamp = new T.PointLight()
  const near = box(), distant = box(), lod = new T.LOD().addLevel(near, 0).addLevel(distant, 40, .06)
  const base = box(), vane = box()
  base.add(vane)
  still.add(lamp, lod, base, mill)
  for (const o of [lamp, lod, near, distant, base]) { o.updateMatrix(); o.matrixAutoUpdate = false }
  const turned = new T.Matrix4()
  for (let i = 0; i < 30; i++) {
    // The sails turn on a live node, the vane on a live child of a still one.
    sails.rotation.z = vane.rotation.y = .2 + i * .3
    camera.position.z = 5 + Math.abs(15 - i) * 4
    lamp.visible = i % 5 > 0
    const d = same(scene, camera, renderer, 'frame ' + i)
    assertCurrent(scene)
    assert.equal(d.lights.includes(lamp), lamp.visible)
    assert.notDeepEqual(sails.matrixWorld.elements, turned.elements)
    turned.copy(sails.matrixWorld)
    assert.equal(d.main.some(row => row.startsWith(near.uuid)), lod.getCurrentLevel() === 0)
  }
  assert.ok(lod.getCurrentLevel() === 1)
  list.detach()
})

test('a level of detail that shows in the picture that picks it is already in place', () => {
  const { scene, renderer, camera, live } = yard()
  const near = box(), distant = box(), lod = new T.LOD().addLevel(near, 0).addLevel(distant, 40)
  live.add(lod)
  camera.position.z = 100
  same(scene, camera, renderer)
  assert.equal(near.visible, false)
  live.position.x = 3
  camera.position.z = 20
  const drawn = renderer.render(scene, camera)
  assert.ok(drawn.main.some(row => row.startsWith(near.uuid)))
  assert.equal(near.matrixWorld.elements[12], 3)
})

test('a camera or a skinned figure inside the scene runs its own matrix update', () => {
  const root = new T.Group(), eye = new T.PerspectiveCamera()
  root.add(eye)
  root.position.x = 2
  updateShown(root)
  assert.equal(eye.matrixWorldInverse.elements[12], -2)
})

test('the race warm-up and an explicit full update see every hidden object', () => {
  const { scene, renderer, hub, wheel, live, far, camera } = yard()
  hub.visible = false
  live.position.x = 7
  renderer.render(scene, camera)
  const hooks = [scene.onBeforeRender, scene.onAfterRender]
  let drawn!: Drawn
  warmScene(scene, () => { drawn = renderer.render(scene, camera) })
  assert.ok(drawn.main.some(row => row.startsWith(wheel.uuid)))
  assert.ok(drawn.main.some(row => row.startsWith(far.uuid)))
  assert.equal(wheel.matrixWorld.elements[12], 7)
  assert.equal(hub.visible, false)
  assert.deepEqual([scene.onBeforeRender, scene.onAfterRender], hooks)
  live.position.x = 8
  scene.updateMatrixWorld(true)
  assert.equal(wheel.matrixWorld.elements[12], 8)
})

test('an interrupted draw and a retired scene leave the children as they were', () => {
  const { scene, renderer, camera, list, house } = yard()
  const own = scene.children, order = own.slice()
  const { test: reachable } = house.layers
  house.layers.test = () => { throw new Error('lost') }
  assert.throws(() => renderer.render(scene, camera), /lost/)
  house.layers.test = reachable
  assert.ok(renderer.render(scene, camera).main.length > 0)
  assert.equal(scene.children, own)
  assert.deepEqual(own, order)
  ;(scene.onBeforeRender as unknown as Hook)(renderer, scene, camera)
  assert.notEqual(scene.children, own)
  list.detach()
  assert.equal(scene.children, own)
  for (const hook of ['updateMatrixWorld', 'onBeforeRender', 'onAfterRender']) assert.ok(!Object.hasOwn(scene, hook))
})

test('a renderer without the shared shadow pass keeps the whole scene', () => {
  const { scene, camera } = yard()
  const own = scene.children
  ;(scene.onBeforeRender as unknown as Hook)({ shadowMap: {} }, scene, camera)
  assert.equal(scene.children, own)
})

test('a reused valley has no remaining listeners from a previous race', () => {
  const { scene, renderer, camera, list, house, still } = yard()
  const listeners = (node: T.Object3D) => {
    const hooks = (node as unknown as { _listeners?: Record<string, unknown[]> })._listeners
    return [hooks?.childadded?.length ?? 0, hooks?.childremoved?.length ?? 0]
  }
  renderer.render(scene, camera)
  assert.deepEqual(listeners(house), [1, 1])
  house.removeFromParent()
  renderer.render(scene, camera)
  assert.deepEqual(listeners(house), [0, 0])
  assert.deepEqual(listeners(still), [1, 1])
  list.detach()
  assert.deepEqual(listeners(still), [0, 0])
})

test('a reflection reuses the shadow map without rebuilding car batches or changing the next lens', () => {
  const scene = new T.Scene()
  const light = sunOver(scene)
  const camera = new T.PerspectiveCamera(60, 1, .1, 500)
  const list = new FrameList(scene, [])
  const original = scene.children
  let followed = 0, draws = 0
  list.cast({ batches: [], follow: () => { followed++ }, dispose() {} })
  const map = { enabled: true, autoUpdate: false, needsUpdate: false,
    render(_lights: T.Light[], _scene: T.Scene, _camera: T.Camera) { draws++ } }
  const renderer = { shadowMap: map } as unknown as T.WebGLRenderer
  shareFrameLists(renderer)
  const render = () => {
    scene.updateMatrixWorld()
    ;(scene.onBeforeRender as unknown as Hook)(renderer, scene, camera)
    map.render([light], scene, camera)
    ;(scene.onAfterRender as unknown as Hook)(renderer, scene, camera)
    assert.equal(scene.children, original)
    return followed
  }
  assert.equal(render(), 0)
  map.needsUpdate = true
  assert.equal(render(), 1)
  map.needsUpdate = false
  map.autoUpdate = true
  assert.equal(render(), 2)
  map.enabled = false
  assert.equal(render(), 2)
  assert.equal(draws, 4)
  list.detach()
})

test('what stands as it stood is not rebuilt, and every shown matrix is still the one Three would make', t => {
  let seed = 7
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, pick = (n: number) => Math.floor(random() * n)
  // Two of the same tree. One is walked by Three, the other by the list.
  const grow = () => Array.from({ length: 60 }, (_, i) => Object.assign(new T.Group(), { name: String(i) }))
  const trees = [grow(), grow()], root = trees.map(() => new T.Group())
  const parents = trees[0].map((_, i) => pick(i + 1) - 1), auto = trees[0].map(() => random() < .7), own = trees[0].map(() => random() < .93)
  trees.forEach((tree, k) => tree.forEach((node, i) => {
    node.matrixAutoUpdate = auto[i]
    node.matrixWorldAutoUpdate = own[i]
    ;(parents[i] < 0 ? root[k] : tree[parents[i]]).add(node)
  }))
  const under = (tree: T.Object3D[], i: number, j: number) => { for (let o: T.Object3D | null = tree[j]; o; o = o.parent) if (o === tree[i]) return true; return false }
  const spare = new T.Object3D()
  for (let step = 0; step < 3000; step++) {
    const i = pick(60), j = pick(60), what = pick(8), [x, y, z] = [random(), random(), random()]
    trees.forEach((tree, k) => {
      const node = tree[i]
      if (what === 0) node.position.set(x, y, z)
      else if (what === 1) node.rotation.set(x, y, z)
      else if (what === 2) node.scale.set(1 + x, 1 + y, 1 + z)
      else if (what === 3) node.visible = !node.visible
      else if (what === 4 && !under(tree, i, j)) tree[j].add(node)
      // Whoever writes a matrix below something that moves need not say so.
      else if (what === 5 && !node.matrixAutoUpdate) node.matrix.makeTranslation(x, y, z)
      else if (what === 6) {
        // Posed for a measurement, and put back.
        spare.position.copy(node.position)
        node.position.set(z, x, y)
        if (step % 2) node.updateMatrixWorld(true)
        else node.updateWorldMatrix(true, true)
        node.position.copy(spare.position)
      } else if (what === 7) root[k].position.x = x
    })
    root[0].updateMatrixWorld()
    updateShown(root[1])
    root[1].traverseVisible(node => {
      if (node === root[1]) return
      assert.deepEqual(node.matrixWorld.elements, trees[0][Number(node.name)].matrixWorld.elements, `step ${step}, op ${what}: ${node.name}`)
    })
  }
  // Nothing moves any more: nobody composes or multiplies.
  const composed = t.mock.method(T.Matrix4.prototype, 'compose')
  updateShown(root[1])
  assert.equal(composed.mock.callCount(), 0)
})
