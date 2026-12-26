import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { addedLight, drawLate, laidSmoke, lateDrawing, LateLight, lateUniforms, LensSpeed, linkLate, onlyFor, warmLate, withTheWorld } from '../src/late-light'

const thing = (kind: 'light' | 'smoke') => {
  const mesh = new T.Mesh(new T.InstancedBufferGeometry(), new T.ShaderMaterial({ ...kind === 'light' ? addedLight : laidSmoke, uniforms: { ...lateUniforms } }))
  mesh.name = kind
  drawLate(mesh, kind, kind === 'light' ? 'tyre sparks' : 'dust')
  return mesh
}
/** A renderer that only writes down what it is asked to draw. */
function recorder() {
  const drawn: { own: number[], names: string[], counts: number[], viewport: number[], scissor: boolean, divide: number[], apart: boolean, seen: boolean[] }[] = []
  let target: T.WebGLRenderTarget | null = null, clears = 0
  const r = {
    getClearColor: (c: T.Color) => c.setHex(0x123456), getClearAlpha: () => .5, setClearColor() {}, clear() { clears++ },
    setRenderTarget(t: T.WebGLRenderTarget | null) { target = t },
    render(list: T.Scene, camera: T.Camera) {
      drawn.push({ own: lateUniforms.own.value.toArray(), names: list.children.map(o => o.name), counts: list.children.map(o => ((o as T.Mesh).geometry as T.InstancedBufferGeometry).instanceCount),
        viewport: target!.viewport.toArray(), scissor: target!.scissorTest, divide: lateUniforms.divide.value.toArray(), apart: lateUniforms.apart.value,
        seen: list.children.map(o => camera.layers.test(o.layers) && o.visible) })
    },
  } as unknown as T.WebGLRenderer
  return { r, drawn, cleared: () => clears }
}
const lens = (x = 0, w = 800) => ({ camera: new T.PerspectiveCamera(), x, y: 0, w, h: 900 })
const layer = (kind: 'light' | 'smoke', share: 1 | .5 = 1) => new LateLight(kind, new T.WebGLRenderTarget(1600 * share, 900 * share), share, new T.Texture(), new T.Texture())
const line = { x: 1, y: 0, z: -800 }

test('things that fly on their own leave the world and come back to it with the picture that takes them', () => {
  const world = new T.Scene(), spark = thing('light'), camera = new T.PerspectiveCamera()
  world.add(spark)
  lateDrawing(false, world)
  assert.ok(camera.layers.test(spark.layers), 'without a depth picture it is drawn with the world')
  lateDrawing(true, world)
  assert.ok(!camera.layers.test(spark.layers))
  // One made in the middle of a race goes to the same place.
  assert.ok(!camera.layers.test(thing('light').layers))
  const { r, drawn, cleared } = recorder(), sparks = layer('light')
  assert.equal(sparks.draw(r, [lens()], line), true)
  assert.deepEqual(drawn[0].names, ['light'])
  assert.deepEqual(drawn[0].seen, [true])
  assert.ok(drawn[0].apart && !camera.layers.test(spark.layers))
  assert.equal(cleared(), 1)
  assert.equal(lateUniforms.apart.value, false, 'nobody else reads this frame')
  assert.equal(lateUniforms.relief.value, null)
  spark.geometry.dispose()
  assert.equal(sparks.draw(r, [lens()], line), false, 'it left with its geometry')
  lateDrawing(false, world)
})

test('only what the world on the screen shows is drawn, and an empty layer costs nothing', () => {
  const here = new T.Scene(), other = new T.Scene(), group = new T.Group()
  const mine = thing('smoke'), theirs = thing('smoke'), alone = thing('smoke')
  here.add(group)
  group.add(mine)
  other.add(theirs)
  lateDrawing(true, here)
  const { r, drawn, cleared } = recorder(), smoke = layer('smoke', .5)
  assert.equal(smoke.draw(r, [lens()], line), true)
  assert.equal(drawn[0].names.length, 1, 'a valley that waits in the background keeps its smoke to itself')
  assert.deepEqual(drawn[0].viewport, [0, 0, 400, 450])
  assert.equal(layer('light').draw(r, [lens()], line), false, 'the other kind is empty')
  group.visible = false
  assert.equal(smoke.draw(r, [lens()], line), false)
  assert.equal(cleared(), 1)
  assert.equal(alone.parent, null)
  for (const mesh of [mine, theirs, alone]) mesh.geometry.dispose()
  lateDrawing(false, here)
})

test('two lenses get their own half, and know which side of the line they are on', () => {
  const world = new T.Scene(), spark = thing('light')
  world.add(spark)
  lateDrawing(true, world)
  const { r, drawn } = recorder()
  layer('light').draw(r, [lens(0), lens(800)], line)
  assert.deepEqual(drawn.map(d => d.viewport), [[0, 0, 800, 900], [800, 0, 800, 900]])
  assert.deepEqual(drawn.map(d => d.divide), [[1, 0, -800, -1], [1, 0, -800, 1]])
  assert.ok(drawn.every(d => d.scissor))
  layer('light').draw(r, [lens(0, 1600)], line)
  assert.equal(drawn[2].divide[3], 0)
  assert.equal(drawn[2].scissor, false)
  spark.geometry.dispose()
  lateDrawing(false, world)
})

test('smoke opens up in front of the car its lens belongs to, in each half of a split picture', () => {
  const world = new T.Scene(), puff = thing('smoke'), { r, drawn } = recorder(), smoke = layer('smoke', .5)
  world.add(puff)
  lateDrawing(true, world)
  // A car six metres ahead and a little to the right, 1.4 metres in every direction.
  const own = new T.Vector4(1, -.5, -6, 1.4), eye = { ...lens(0, 1600), moving: { own } }, { projectionMatrix, projectionMatrixInverse } = eye.camera
  smoke.draw(r, [eye], line)
  const [x, y, over, away] = drawn[0].own, back = new T.Vector3(x / 400 - 1, y / 225 - 1, 0).applyMatrix4(projectionMatrixInverse)
  assert.equal(away, 6)
  // The spot in the picture is the car's, seen back through the lens.
  assert.ok(Math.abs(back.x / back.z - own.x / own.z) < 1e-6 && Math.abs(back.y / back.z - own.y / own.z) < 1e-6)
  assert.ok(Math.abs(1 / over - 1.4 * projectionMatrix.elements[5] * 225 / 6) < 1e-6)
  smoke.draw(r, [{ ...lens(0), moving: { own } }, { ...lens(800), moving: { own } }], line)
  assert.ok(Math.abs(drawn[2].own[0] - drawn[1].own[0] - 400) < 1e-6)
  // From the driver's seat there is no car to keep clear.
  smoke.draw(r, [{ ...eye, moving: { own: new T.Vector4(0, 0, -6, 0) } }], line)
  assert.equal(drawn[3].own[3], 0)
  smoke.draw(r, [lens()], line)
  assert.equal(drawn[4].own[3], 0)
  puff.geometry.dispose()
  lateDrawing(false, world)
})

test('behind the loading screen everything is drawn once, hidden or empty, and left as it was', () => {
  const world = new T.Scene(), spark = thing('light'), group = new T.Group(), geometry = spark.geometry as T.InstancedBufferGeometry
  world.add(group)
  group.add(spark)
  spark.visible = group.visible = false
  geometry.instanceCount = 0
  lateDrawing(true, world)
  const { r, drawn } = recorder(), sparks = layer('light')
  assert.equal(sparks.draw(r, [lens()], line), false)
  assert.equal(warmLate(() => sparks.draw(r, [lens()], line)), true)
  assert.deepEqual(drawn[0].counts, [1])
  assert.deepEqual([spark.visible, group.visible, geometry.instanceCount], [false, false, 0])
  assert.equal(sparks.draw(r, [lens()], line), false)
  geometry.dispose()
  lateDrawing(false, world)
})

test('a lens has the speed of its flight, and none over a cut, a rewind or a pause', () => {
  const speed = new LensSpeed(), camera = new T.PerspectiveCamera()
  const at = (x: number, now: number) => { camera.position.x = x; camera.updateMatrixWorld(); return speed.of(camera, now).x }
  assert.equal(at(0, 1), 0)
  assert.ok(Math.abs(at(.5, 1 + 1 / 60) - 30) < 1e-6)
  assert.ok(Math.abs(at(.5, 1 + 1 / 60) - 30) < 1e-6, 'a second look at the same moment sees the same')
  assert.equal(at(400, 1 + 2 / 60), 0, 'a cut')
  assert.equal(at(400.5, .5), 0, 'a rewind')
  assert.equal(at(401, 3), 0, 'a pause')
})

test('empty spark pools and a missing second lens leave the full-size target untouched', () => {
  const world = new T.Scene(), spark = thing('light'), lights = layer('light')
  const { r, cleared, drawn } = recorder(), geometry = spark.geometry as T.InstancedBufferGeometry
  world.add(spark)
  lateDrawing(true, world)
  geometry.instanceCount = 0
  assert.equal(lights.draw(r, [lens()], line), false)
  geometry.instanceCount = 1
  onlyFor(spark, 1)
  assert.equal(lights.draw(r, [lens()], line), false)
  assert.equal(cleared(), 0)
  assert.equal(lights.draw(r, [{ ...lens(), seat: 1 }], line), true)
  assert.equal(cleared(), 1)
  assert.deepEqual(drawn[0].counts, [1])
  geometry.dispose()
  lateDrawing(false, world)
})

// A program is made for the lamps and the target it is linked with. One made
// for the world and then drawn over it was made in vain, and its stand-in
// stopped the page for as long again.
test('what is laid over the world is linked for the picture it goes into, and only there', () => {
  const world = new T.Scene(), camera = new T.PerspectiveCamera(), car = new T.Group(), spark = thing('light'), body = new T.Mesh()
  world.add(new T.DirectionalLight(), car.add(body, spark))
  const linked: [string, unknown[], boolean][] = [], screen = new T.WebGLRenderTarget(4, 4)
  let target: T.WebGLRenderTarget | null = screen
  const r = {
    getRenderTarget: () => target, setRenderTarget(t: T.WebGLRenderTarget | null) { target = t }, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    compile(root: T.Object3D, _: T.Camera, scene?: T.Scene) {
      const nodes: unknown[] = []
      root.traverse(o => { if (o instanceof T.Mesh) nodes.push(o) })
      linked.push([scene ? 'world' : 'late', nodes, target === screen])
    },
  } as unknown as T.WebGLRenderer
  const link = () => {
    linked.length = 0
    r.compile(withTheWorld(world), camera, world)
    linkLate(r, camera, world)
    return linked
  }
  lateDrawing(true, world)
  assert.deepEqual(link(), [['world', [body], true], ['late', [spark], false]])
  assert.equal(target, screen)
  assert.equal(spark.parent, car, 'it stays where it is')
  // Without a depth picture it is drawn with the world, and linked with it.
  lateDrawing(false, world)
  assert.deepEqual(link(), [['world', [body, spark], true]])
  // A valley that is built behind another picture goes by its own settings.
  linked.length = 0
  r.compile(withTheWorld(world, true), camera, world)
  linkLate(r, camera, world, true)
  assert.deepEqual(linked, [['world', [body], true], ['late', [spark], false]])
  lateDrawing(true, world)
  linked.length = 0
  r.compile(withTheWorld(world, false), camera, world)
  linkLate(r, camera, world, false)
  assert.deepEqual(linked, [['world', [body, spark], true]])
  lateDrawing(false, world)
  spark.geometry.dispose()
})
