import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { drawOnly, FrameList } from '../src/frame-list'
import { most, PaintList } from '../src/paint-list'
import { groundForPaint, paintGroundSteps, standInWater } from '../src/paint-ground'
import { shorten, shortIndex, shortOf } from '../src/paint-short'
import { drain } from '../src/steps'

const box = (name: string, size: number, x: number, z: number) => {
  const mesh = new T.Mesh(new T.BoxGeometry(size, size, size), new T.MeshBasicMaterial())
  mesh.name = name
  mesh.position.set(x, 0, z)
  return mesh
}
function lensTowards(x: number, z: number) {
  const lens = new T.PerspectiveCamera(90, 1, .2, 2600)
  lens.lookAt(x, 0, z)
  lens.updateMatrixWorld()
  return lens
}
const names = (units: readonly T.Object3D[]) => units.map(o => o.name).sort()

test('the paint gets the lamps, the sky, and what stands large before it', () => {
  const scene = new T.Scene(), sky = new T.Group(), farm = new T.Group(), hidden = new T.Group(), sun = new T.DirectionalLight()
  sky.name = 'sky'; sky.userData.sky = {}; sun.name = 'sun'
  sky.add(box('dome', 2, 0, 0))
  farm.add(box('house', 9, 0, -100), box('bucket', .3, 0, -40), box('far house', 9, 0, -2400), box('house behind', 9, 0, 100), box('Worn rock', 9, 3, -50))
  // Three of a kind in one draw stand there too, a whole field of them does not.
  const kind = (name: string, count: number) => {
    const some = new T.InstancedMesh(new T.BoxGeometry(5, 5, 5), new T.MeshBasicMaterial(), count)
    for (let k = 0; k < count; k++) some.setMatrixAt(k, new T.Matrix4().makeTranslation(k, 0, -60))
    some.name = name
    return some
  }
  farm.add(kind('bales', 3), kind('field', 900))
  hidden.visible = false
  hidden.add(box('kept away', 9, 0, -60))
  scene.add(sun, sky, farm, hidden)
  scene.updateMatrixWorld(true)
  const list = new PaintList()
  assert.deepEqual(names(list.gather(scene, lensTowards(0, -1), new T.Vector3())), ['bales', 'house', 'sky', 'sun'])
  assert.deepEqual(names(list.gather(scene, lensTowards(0, 1), new T.Vector3())), ['house behind', 'sky', 'sun'])
  hidden.visible = true
  assert.deepEqual(names(list.gather(scene, lensTowards(0, -1), new T.Vector3())), ['bales', 'house', 'kept away', 'sky', 'sun'])
})

test('a thing that joins a race gets into the paint, and one that has left does not stay', () => {
  const scene = new T.Scene(), toys = new T.Group(), list = new PaintList(), lens = lensTowards(0, -1), eye = new T.Vector3()
  scene.add(toys, new T.Group(), new T.Group())
  const gather = () => names(list.gather(scene, lens, eye))
  assert.deepEqual(gather(), [])
  const ramp = box('ramp', 4, 0, -20)
  toys.add(ramp)
  scene.updateMatrixWorld(true)
  for (let k = 0; k < 3; k++) gather()
  assert.deepEqual(gather(), ['ramp'])
  ramp.removeFromParent()
  assert.deepEqual(gather(), [])
})

test('what is far off is not asked about for each picture, and is there when the car comes near', () => {
  const scene = new T.Scene(), toys = new T.Group(), list = new PaintList(), lens = lensTowards(0, -1), eye = new T.Vector3()
  // A crate one metre wide has five points of a side at some 44 m.
  const crates = Array.from({ length: 400 }, (_, k) => box(`crate ${k}`, 1, 0, -40 - 10 * k))
  for (const crate of crates) {
    const hung = new T.Group()
    hung.add(crate)
    toys.add(hung)
  }
  scene.add(toys)
  scene.updateMatrixWorld(true)
  let asked = 0
  for (const crate of crates) {
    const at = crate.matrixWorld
    Object.defineProperty(crate, 'matrixWorld', { get: () => { asked++; return at } })
  }
  const drive = (metres: number) => {
    eye.z -= metres
    lens.position.copy(eye)
    lens.updateMatrixWorld()
    return names(list.gather(scene, lens, eye))
  }
  drive(0)
  asked = 0
  for (let k = 0; k < 60; k++) {
    // A list that knows nothing yet asks about all of them.
    const all = names(new PaintList().gather(scene, lens, eye)), before = asked
    assert.deepEqual(names(list.gather(scene, lens, eye)), all)
    asked = before
    drive(3.9)
  }
  asked = 0
  for (let k = 0; k < 40; k++) drive(1)
  assert.ok(asked / 40 < 260, `${asked / 40} for one picture, looking through some again among them`)
  // Put down far away, it sees at once what stands there.
  assert.deepEqual(drive(2000), names(new PaintList().gather(scene, lens, eye)))
})

test('a large group is looked through a piece at a time, and what joins it is seen at once', () => {
  const scene = new T.Scene(), toys = new T.Group(), list = new PaintList(), lens = lensTowards(0, -1), eye = new T.Vector3()
  let walked = 0
  for (let k = 0; k < 300; k++) {
    const toy = new T.Group()
    for (let i = 0; i < 9; i++) {
      const bolt = new T.Group(), none: T.Object3D[] = []
      toy.add(bolt)
      Object.defineProperty(bolt, 'children', { get: () => { walked++; return none } })
    }
    toys.add(toy)
  }
  scene.add(toys)
  list.gather(scene, lens, eye)
  walked = 0
  list.gather(scene, lens, eye)
  assert.ok(walked > 0 && walked < 300, `${walked} of 2700`)
  const ramp = box('ramp', 4, 0, -20)
  toys.add(ramp)
  scene.updateMatrixWorld(true)
  assert.deepEqual(names(list.gather(scene, lens, eye)), ['ramp'])
  toys.visible = false
  assert.deepEqual(names(list.gather(scene, lens, eye)), [])
})

test('a mesh brings what hangs in it only once', () => {
  const scene = new T.Scene(), body = box('body', 2, 0, -8), pane = box('pane', 1, 0, .5)
  body.add(pane)
  scene.add(body)
  scene.updateMatrixWorld(true)
  assert.deepEqual(names(new PaintList().gather(scene, lensTowards(0, -1), new T.Vector3())), ['body'])
})

test('a short draw leaves the scene and its frame list as they were', () => {
  const scene = new T.Scene(), still = new T.Group(), rock = box('rock', 1, 0, 0), one = box('one', 1, 0, 0)
  still.matrixAutoUpdate = rock.matrixAutoUpdate = scene.matrixAutoUpdate = false
  still.add(rock)
  scene.add(still)
  new FrameList(scene, [still])
  const own = scene.children, units = [one]
  const draw = () => {
    // What Three does with a scene.
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld()
    scene.onBeforeRender({} as T.WebGLRenderer, scene, new T.PerspectiveCamera(), undefined!, undefined!, undefined!)
    const seen = scene.children
    scene.onAfterRender({} as T.WebGLRenderer, scene, new T.PerspectiveCamera(), undefined!, undefined!, undefined!)
    return seen
  }
  assert.equal(drawOnly(scene, units, draw), units)
  assert.equal(scene.children, own)
  assert.equal(scene.matrixWorldAutoUpdate, true)
  assert.throws(() => drawOnly(scene, units, () => { throw Error('context lost') }), /context lost/)
  assert.equal(scene.children, own)
  assert.equal(scene.matrixWorldAutoUpdate, true)
})

test('the ground of the paint is the same ground in wide squares, without a gap, and lies under the road', () => {
  // A slope with a knoll in it, a road along x = 0, and its own corners every two metres.
  const side = 257, height = (x: number, z: number) => .1 * x + .05 * z + 9 * Math.exp(-((x - 160) ** 2 + (z - 200) ** 2) / 900) + (Math.abs(x) < 3 ? -.4 : 0)
  const p: number[] = [], relief: number[] = []
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { p.push(i * 2 - 256, height(i * 2 - 256, j * 2), j * 2); relief.push(j * side + i) }
  const position = new T.BufferAttribute(new Float32Array(p), 3), way = Array.from({ length: 80 }, (_, k) => k % 2 ? (k - 1) * 6.5 : 0)
  const corner = (x: number, z: number) => z / 2 * side + (x + 256) / 2
  const paint = drain(paintGroundSteps({ extent: { west: -256, east: 256, north: 0, south: 512 }, way, height, corner, nearbyRoad: x => Math.abs(x) < 60 ? Math.abs(x) : Infinity }, { position, relief: new T.BufferAttribute(new Float32Array(relief), 1) }))
  const at = paint.attributes.position, index = paint.index!, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), edges = new Map<string, number>()
  assert.ok(index.count / 3 < 3000, String(index.count / 3))
  let area = 0
  const from = (x: T.Vector3) => x.x + ' ' + x.z
  for (let k = 0; k < index.count; k += 3) {
    const three = [a, b, c].map((v, i) => v.fromBufferAttribute(at, index.getX(k + i)))
    for (let i = 0; i < 3; i++) edges.set(from(three[i]) + '|' + from(three[(i + 1) % 3]), k)
    // Every one of them looks up.
    const up = b.sub(a).cross(c.sub(a)).y / 2
    assert.ok(up > 0)
    area += up
  }
  assert.equal(area, 512 * 512)
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i)
    assert.equal(paint.attributes.relief.getX(i), corner(x, z))
    // Where a car can come a wide square may miss it by a step of a metre and a half.
    if (Math.abs(x) > 15) assert.ok(Math.abs(at.getY(i) - height(x, z)) <= 1.51, x + ' ' + z)
    else for (let v = Math.max(0, z - 6); v <= Math.min(512, z + 6); v += 2) for (let u = x - 6; u <= x + 6; u += 2) assert.ok(at.getY(i) < height(u, v), x + ' ' + z)
  }
})

test('a thing with thousands of triangles gets a shorter shape for the picture alone', () => {
  const scene = new T.Scene(), geometry = new T.SphereGeometry(1, 96, 64), car = new T.Mesh(geometry, new T.MeshBasicMaterial()), list = new PaintList(), lens = lensTowards(0, -1), eye = new T.Vector3()
  car.position.z = -7
  scene.add(car)
  scene.updateMatrixWorld(true)
  let worn = car.geometry
  for (let k = 0; k < 400 && worn === geometry; k++) {
    assert.deepEqual(list.gather(scene, lens, eye), [car])
    worn = car.geometry
    list.done()
    assert.equal(car.geometry, geometry)
  }
  assert.notEqual(worn, geometry)
  assert.ok(worn.index!.count * 4 < geometry.index!.count, String(worn.index!.count))
  assert.ok(worn.index!.count > 300)
  // The corners are its own, none is copied.
  assert.equal(worn.attributes.position, geometry.attributes.position)
  // Corners of two colours do not become one.
  const two = new T.BufferGeometry(), near = [0, 0, 0, 0, 0, 1, 1, 0, 0]
  two.setAttribute('position', new T.BufferAttribute(new Float32Array([...near, ...near.map(x => x * 1.001)]), 3))
  two.setAttribute('color', new T.BufferAttribute(new Float32Array([...Array(9).fill(0), ...Array(9).fill(1)]), 3))
  assert.deepEqual(drain(shortIndex(two, .4)), [0, 1, 2, 3, 4, 5])
  two.deleteAttribute('color')
  assert.equal(new Set(drain(shortIndex(two, .4))).size, 3)
})

test('what a picture asks for is shortened before what was laid up for later', () => {
  const [one, two, three] = [90, 91, 92].map(n => new T.SphereGeometry(1, n, 64)), some = () => [one, two, three].map(g => !!shortOf(g, true))
  for (const g of [one, two, three]) assert.equal(shortOf(g, true), undefined)
  // The paint sees the last of them now.
  assert.equal(shortOf(three), undefined)
  for (let k = 0; k < 4000 && !some().includes(true); k++) shorten(0)
  assert.deepEqual(some(), [false, false, true])
  for (let k = 0; k < 8000 && some().includes(false); k++) shorten(0)
  assert.deepEqual(some(), [true, true, true])
})

test('a shape that cannot be made shorter is shown as it is, and the next one is made', t => {
  const said = t.mock.method(console, 'error', () => {}), count = 100 * 65
  let n = 100
  for (const broken of [1, count, 4 * count]) {
    const bad = new T.SphereGeometry(1, n++, 64), good = new T.SphereGeometry(1, n++, 64), at = bad.attributes.normal as T.BufferAttribute, { getX } = at
    let read = 0
    at.getX = i => { if (++read === broken) throw Error('Broken on purpose'); return getX.call(at, i) }
    shortOf(bad)
    shortOf(good)
    for (let k = 0; k < 4000 && !shortOf(good); k++) shorten(0)
    assert.ok(shortOf(good))
    if (read >= broken) assert.equal(shortOf(bad), undefined)
    else assert.ok(shortOf(bad))
  }
  assert.ok(said.mock.callCount() >= 2, String(said.mock.callCount()))
})

test('scenery that is dropped leaves the queue, waiting or half made, and the rest keeps its turn', () => {
  let read = 0
  const made = (n: number) => {
    const shape = new T.SphereGeometry(1, n, 64), at = shape.attributes.position as T.BufferAttribute, { getX } = at
    at.getX = i => { read++; return getX.call(at, i) }
    // Known beforehand, so that only the shortening reads the corners.
    shape.computeBoundingSphere()
    read = 0
    return shape
  }
  const rest = () => { for (let k = 0; k < 4000; k++) shorten(0) }
  // The course is another before anybody has begun.
  const dropped = [93, 94, 95].map(made)
  for (const shape of dropped) shortOf(shape, true)
  shortOf(dropped[1])
  for (const shape of dropped) shape.dispose()
  rest()
  assert.equal(read, 0, 'work for nobody')
  // Half made.
  const half = made(96)
  shortOf(half, true)
  for (let k = 0; k < 3; k++) shorten(0)
  const begun = read
  assert.ok(begun > 0)
  half.dispose()
  rest()
  assert.equal(read, begun)
  // One that a picture asked for goes, and what the next picture asks for still comes first.
  const [gone, later, wanted] = [97, 98, 99].map(made)
  shortOf(gone)
  shortOf(later, true)
  gone.dispose()
  shortOf(wanted)
  for (let k = 0; k < 4000 && !shortOf(wanted, true); k++) shorten(0)
  assert.ok(shortOf(wanted, true))
  assert.equal(shortOf(later, true), undefined)
  rest()
  assert.ok(shortOf(later, true))
  // Whoever is shown again after all is made again.
  shortOf(gone)
  rest()
  assert.ok(shortOf(gone))
})

test('each car sees the detail that is right from where it stands, and no lens loses its own', () => {
  const scene = new T.Scene(), lens = lensTowards(0, -1), list = new PaintList(), far = new T.PerspectiveCamera(), near = new T.PerspectiveCamera()
  // A boost lane that ends at 430 m, a farm with a wide copy, and a shed inside the near one of another.
  const lane = new T.LOD().addLevel(box('lane', 9, 0, 0), 0).addLevel(new T.Object3D(), 430, .06)
  const farm = new T.LOD().addLevel(box('farm', 9, 0, 0), 0, .06).addLevel(box('farm from afar', 9, 0, 0), 200, .06)
  const yard = new T.Group().add(box('shed', 9, 0, 0)), yards = new T.LOD().addLevel(yard, 0).addLevel(new T.Object3D(), 300)
  lane.position.set(-20, 0, -60)
  farm.position.set(0, 0, -60)
  yards.position.set(20, 0, -60)
  scene.add(lane, farm, yards)
  scene.updateMatrixWorld(true)
  far.position.z = 900
  far.updateMatrixWorld()
  near.updateMatrixWorld()
  const lods = [lane, farm, yards], levels = () => lods.flatMap(lod => lod.levels.map(({ object }) => object.visible))
  const seen = (z: number) => {
    lens.position.z = z
    lens.updateMatrixWorld()
    const units = list.gather(scene, lens, lens.position)
    assert.ok(units.every(o => o.visible), 'Three draws nothing that is hidden')
    const all = names(units)
    list.done()
    return all
  }
  for (const last of [far, near]) {
    for (const lod of lods) lod.update(last)
    const before = levels()
    assert.deepEqual(seen(0), ['farm', 'lane', 'shed'])
    assert.deepEqual(levels(), before)
    // Wide enough to be seen from there, had they that level.
    assert.deepEqual(seen(190), ['farm from afar', 'lane', 'shed'])
    assert.deepEqual(levels(), before)
  }
  // What somebody has hidden stays hidden.
  lane.visible = false
  assert.deepEqual(seen(0), ['farm', 'shed'])
})

test('a picture takes no new records for what the last one knew', t => {
  const scene = new T.Scene(), lens = lensTowards(0, -1), eye = new T.Vector3(), heavy = new T.SphereGeometry(4, 90, 60)
  for (let k = 0; k < 40; k++) {
    const car = new T.Group(), body = new T.Mesh(heavy, new T.MeshBasicMaterial())
    body.position.set((k % 9 - 4) * 6, 0, -30 - k)
    scene.add(car.add(body, box('lamp ' + k, 1, k % 9 - 4, -12)))
  }
  scene.updateMatrixWorld(true)
  shortOf(heavy)
  for (let k = 0; k < 4000 && !shortOf(heavy); k++) shorten(0)
  for (const list of [new PaintList(), new PaintList()]) {
    const inside = list as unknown as { roots: WeakMap<T.Object3D, { things: object[] }>, near: object[] }
    const records = () => scene.children.flatMap(child => [inside.roots.get(child)!, ...inside.roots.get(child)!.things])
    list.gather(scene, lens, eye)
    list.done()
    const known = records(), vectors = t.mock.method(T.Vector3.prototype, 'clone')
    for (let k = 0; k < 40; k++) {
      list.gather(scene, lens, eye)
      assert.ok(inside.near.length && inside.near.every(one => known.includes(one)))
      list.done()
    }
    assert.ok(records().every((one, k) => one === known[k]))
    assert.equal(vectors.mock.callCount(), 0)
    vectors.mock.restore()
  }
})

test('what hangs above the bonnet has its place in the paint before larger things', () => {
  const scene = new T.Scene(), racks = new T.BatchedMesh(1, 24, 36, new T.MeshBasicMaterial())
  racks.setMatrixAt(racks.addInstance(racks.addGeometry(new T.BoxGeometry(1, 1, 1))), new T.Matrix4().makeTranslation(0, 1, -2))
  for (let k = 0; k < 60; k++) scene.add(box('house ' + k, 30, (k % 9 - 4) * 5, -40 - k))
  scene.add(racks)
  scene.updateMatrixWorld(true)
  const seen = () => new PaintList().gather(scene, lensTowards(0, -1), new T.Vector3()).includes(racks)
  assert.equal(seen(), false)
  racks.userData.wide = 256
  assert.equal(seen(), true)
})

test('the nearest cars have their place before larger things, and no shadow lies there without its car', () => {
  const scene = new T.Scene(), lens = lensTowards(0, -1), seen = () => { const list = new PaintList(), units = [...list.gather(scene, lens, new T.Vector3())]; list.done(); return units }
  const car = (k: number, away: number, body: T.BufferGeometry) => {
    const root = new T.Group(), shape = new T.Mesh(body, new T.MeshBasicMaterial()), shadow = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial())
    shape.name = 'car ' + k
    shadow.name = 'Tyre shadows and sill light'
    root.position.set((k % 3 - 1) * 4, 0, -away)
    scene.add(root.add(shadow, shape))
    return { shape, shadow }
  }
  for (let k = 0; k < 40; k++) scene.add(box('house ' + k, 30, (k % 9 - 4) * 5, -40 - k))
  const cars = [8, 13, 18, 23, 28, 33].map((away, k) => car(k, away, new T.BoxGeometry(2, 1.4, 4)))
  scene.updateMatrixWorld(true)
  let units = seen()
  for (const { shape, shadow } of cars) assert.ok(units.includes(shape) && units.includes(shadow), shape.name)
  assert.equal(units.length, most.draws)
  // One that costs more than the whole side is left out with its shadow, and whoever is hidden takes his along.
  cars[1].shape.geometry = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(9 * (most.triangles + 1)), 3))
  cars[1].shape.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 2)
  cars[2].shape.visible = false
  units = seen()
  for (const [k, { shape, shadow }] of cars.entries()) assert.deepEqual([units.includes(shape), units.includes(shadow)], k === 1 || k === 2 ? [false, false] : [true, true], shape.name)
})

test('a side never costs more than it may', () => {
  const scene = new T.Scene(), list = new PaintList(), lens = lensTowards(0, -1)
  for (let k = 0; k < 60; k++) scene.add(box('house ' + k, 3 + k % 7, (k % 9 - 4) * 5, -30 - k))
  scene.updateMatrixWorld(true)
  const units = list.gather(scene, lens, new T.Vector3())
  assert.equal(units.length, most.draws)
  // What is largest from there is in it.
  const wide = (o: T.Object3D) => (o as T.Mesh<T.BoxGeometry>).geometry.parameters.width / o.position.length()
  const out = scene.children.filter(o => !units.includes(o))
  assert.ok(Math.min(...units.map(wide)) >= Math.max(...out.map(wide)) - 1e-9)
})

test('the river of the paint keeps to its banks in few squares, and wears what the true one wears', () => {
  // Two streams of rows one metre apart: eleven corners across, then five.
  const p: number[] = [], lie: number[] = [], index: number[] = []
  const stream = (x: number, lanes: number, rows: number) => {
    const base = p.length / 3
    for (let i = 0; i < rows; i++) for (let k = 0; k < lanes; k++) { p.push(x + k, 0, i); lie.push(k, i, 0, 0) }
    for (let i = 1; i < rows; i++) for (let k = 0; k < lanes - 1; k++) {
      const n = base + i * lanes + k, m = n - lanes
      index.push(m, m + 1, n, n, m + 1, n + 1)
    }
  }
  stream(0, 11, 30); stream(100, 5, 12)
  const geometry = new T.BufferGeometry(), world = new T.Group(), river = new T.Mesh(geometry, new T.MeshBasicMaterial())
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3))
  geometry.setAttribute('lie', new T.BufferAttribute(new Float32Array(lie), 4))
  geometry.setIndex(index)
  standInWater(world, river)
  const area = (g: T.BufferGeometry) => {
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), { array } = g.index!
    let sum = 0
    for (let k = 0; k < array.length; k += 3) {
      const [i, j, l] = [array[k], array[k + 1], array[k + 2]]
      a.fromArray(p, i * 3); b.fromArray(p, j * 3); c.fromArray(p, l * 3)
      sum += b.sub(a).cross(c.sub(a)).y / 2
    }
    return sum
  }
  const own = river.material = new T.MeshBasicMaterial()
  river.receiveShadow = true
  const [wide] = groundForPaint(world)
  assert.equal(wide.material, own)
  assert.equal(wide.receiveShadow, true)
  assert.equal(area(wide.geometry), area(geometry))
  assert.equal(wide.geometry.index!.count, (4 + 2) * 3 * 6)
  assert.equal(wide.geometry.attributes.position, geometry.attributes.position)
  river.visible = false
  assert.equal(groundForPaint(world).length, 0)
})
