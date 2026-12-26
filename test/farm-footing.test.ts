import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import * as T from 'three'
import { yardName, brekkaYard } from '../src/brekka-yard'
import { deliverPlots, lightPlots, plotName, plotOf } from '../src/farm-footing'
import { farmApron } from '../src/farm-apron'
import { FarmKit } from '../src/farm-kit'
import { clearFarms, deliverFarms } from '../src/farm-models'
import { activateGraphics, holdGraphics } from '../src/graphics'
import { MeadowPlan, type Turf } from '../src/meadow-plan'
import { makeScenery } from '../src/scenery'
import { dispose } from '../src/scene-assets'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const restore = holdGraphics()
after(() => { restore(); deliverPlots(); clearFarms() })
const patches = 'Farm contact shadows', side = 512
// A ring of shade five to seven metres from the middle, and a lamp in the south of it.
const ring = new Uint8Array(side * side * 4 * 2)
for (let l = 0, k = 0; l < 4; l++) for (let j = 0; j < side; j++) for (let i = 0; i < side; i++, k += 2) {
  const x = (i + .5) * 48 / side - 24, z = (j + .5) * 48 / side - 24, r = Math.hypot(x, z)
  if (r > 5 && r < 7) ring[k] = 200
  if (Math.hypot(x, z - 7) < 2) ring[k + 1] = 120
}
const marks = (p: ReturnType<FarmKit['world']['at']>) => () => { p.shade(12, 12); p.at(0, 0, 7).pool(5, 6, .2) }

test('a fitted plot takes the place of the painted patches, and the lamps stay', () => {
  activateGraphics({ quality: 'high' })
  const build = (id: string) => {
    const kit = new FarmKit(() => 0, 'sunset'), p = kit.world.at(10, 0, 4, .3), fit = kit.fitted(id)
    kit.foot(p, id, marks(p))
    return { root: kit.finish(), fit }
  }
  deliverPlots()
  const painted = build('astun')
  assert.ok(painted.root.getObjectByName(patches) && !painted.root.getObjectByName(plotName))
  assert.equal(painted.fit.value, 0)
  deliverPlots(ring)
  const { root, fit } = build('astun'), mesh = root.getObjectByName(plotName)
  assert.ok(mesh instanceof T.Mesh && !root.getObjectByName(patches))
  assert.equal(fit.value, 1)
  assert.deepEqual(root.userData.glows, painted.root.userData.glows)
  assert.equal(root.userData.glows.length, 1)
  assert.equal(mesh.renderOrder, -1)
  assert.ok(mesh.material.transparent && !mesh.material.depthWrite)
  // A farm that has no plot is painted, and so is a barn that lost its other wing to the road.
  for (const id of ['west', 'barn-hraun']) {
    const plain = build(id)
    assert.ok(plain.root.getObjectByName(patches) && !plain.root.getObjectByName(plotName), id)
    assert.equal(plain.fit.value, 0)
  }
  // A world that ends empties the pictures it showed. The next one still finds its plot.
  const next = build('astun').root.getObjectByName(plotName) as typeof mesh
  dispose(root, new Set())
  assert.equal(mesh.material.uniforms.plots.value.image, null)
  assert.equal(next.material.uniforms.plots.value.image.data.length, side * side * 2)
  activateGraphics({ quality: 'low' })
  assert.equal(plotOf('astun'), undefined)
  activateGraphics({ quality: 'medium' })
  assert.equal((build('astun').root.getObjectByName(plotName) as typeof mesh).material.uniforms.plots.value.image.width, side / 2)
  activateGraphics({ quality: 'high' })
  // No lamp by day, and half the shade: the sun fills the rest.
  const { lamp, dark } = mesh.material.uniforms, dusk = dark.value
  assert.ok(lamp.value > 0)
  lightPlots(mesh, 'day')
  assert.equal(lamp.value, 0)
  assert.equal(dark.value, dusk / 2)
})

test('the plot lies on the very triangles of the ground and covers every mark', () => {
  activateGraphics({ quality: 'high' })
  deliverPlots(ring)
  const land = terrainFor(tracks.find(t => t.id === 'brekka')!), kit = new FarmKit(land.height, 'sunset'), p = kit.world.at(-61, 0, 45, 1.1)
  kit.foot(p, 'astun', marks(p))
  const mesh = kit.finish().getObjectByName(plotName) as T.Mesh, { position, place } = mesh.geometry.attributes, index = mesh.geometry.index!
  assert.ok(position.array.byteLength + place.array.byteLength + index.array.byteLength < 256 * 1024)
  const centre = new T.Vector3(), v = new T.Vector3(), cells = new Set<string>()
  for (let i = 0; i < index.count; i += 3) {
    centre.set(0, 0, 0)
    for (let k = 0; k < 3; k++) centre.add(v.fromBufferAttribute(position, index.getX(i + k)))
    centre.multiplyScalar(1 / 3)
    assert.ok(Math.abs(centre.y - land.height(centre.x, centre.z)) < .0001)
    cells.add(Math.floor(centre.x / 2) + ' ' + Math.floor(centre.z / 2))
  }
  for (let i = 0; i < position.count; i++) {
    const at = p.point((place.getX(i) - .5) * 48, 0, (place.getY(i) - .5) * 48)
    assert.ok(Math.hypot(at.x - position.getX(i), at.z - position.getZ(i)) < .001)
    assert.equal(place.getZ(i), 0)
  }
  for (let a = 0; a < 6.28; a += .05) {
    const at = p.point(6 * Math.cos(a), 0, 6 * Math.sin(a))
    assert.ok(cells.has(Math.floor(at.x / 2) + ' ' + Math.floor(at.z / 2)))
  }
  // The open middle and the far corners cost nothing.
  assert.ok(cells.size < 120, cells.size + ' cells')
})

test('the grass keeps out of the wheel tracks and lies in the shade of the walls, in every new light', () => {
  activateGraphics({ quality: 'high' })
  deliverPlots(ring)
  const kit = new FarmKit(() => 0, 'sunset'), p = kit.world.at(10, 0, 4, .3)
  kit.foot(p, 'astun', marks(p))
  farmApron(p, 'astun', 14, 8)
  const farm = kit.finish(), covers: T.ShaderMaterial[] = []
  farm.traverse(node => { const own = (node.userData.turf as Turf | undefined)?.(); if (own) covers.push(own.cover) })
  assert.equal(covers.length, 2)
  for (const { fragmentShader, name } of covers) {
    assert.equal(fragmentShader.split('{').length, fragmentShader.split('}').length, name)
    assert.ok(fragmentShader.includes('herb =') && !fragmentShader.includes('fog_fragment'), name)
  }
  const soil = new T.PlaneGeometry(80, 80, 40, 40).rotateX(-Math.PI / 2)
  soil.computeBoundingSphere()
  const plan = new MeadowPlan([new T.Mesh(soil, new T.ShaderMaterial())], [farm]), drawn: string[][] = [], masks: boolean[][] = []
  const renderer = {
    shadowMap: {}, compile() {}, getRenderTarget: () => null, setRenderTarget() {}, getClearAlpha: () => 1, getClearColor: (c: T.Color) => c, setClearColor() {},
    getContext: () => ({ colorMask: (...mask: boolean[]) => masks.push(mask) }),
    render(scene: T.Scene, camera: T.Camera) {
      const seen = scene.children.filter((o): o is T.Mesh => o.visible && o instanceof T.Mesh)
      drawn.push(seen.map(o => o.name))
      for (const step of ['onBeforeRender', 'onAfterRender'] as const) for (const o of seen) Reflect.apply(o[step], o, [renderer, scene, camera, o.geometry, o.material, null])
    },
  } as unknown as T.WebGLRenderer
  const eye = new T.Vector3(10, 2, 4)
  plan.follow(renderer, eye, 60, false)
  const whole = drawn.length
  assert.ok(drawn.some(names => names.includes(plotName) && names.includes('Ástún | farm drive')))
  for (let i = 0; i < 40; i++) plan.follow(renderer, eye, 60, true)
  const again = drawn.slice(whole)
  assert.ok(again.some(names => names.includes(plotName)), 'the shade goes on the new light')
  assert.ok(again.every(names => !names.includes('Ástún | farm drive')), 'how tall the grass stands does not change with the light')
  assert.deepEqual(masks.at(-1), [true, true, true, true])
  plan.dispose()
})

test('at home every house of a plot stands, so that no yard loses its shade', () => {
  activateGraphics({ quality: 'high' })
  deliverPlots(ring)
  for (const name of ['brekka', 'houses', 'barns']) {
    const b = readFileSync('public/farms/' + name + '.farm')
    deliverFarms(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
  }
  for (const [id, yard, layers] of [['brekka', yardName, 2], ['hraun', 'Hraun | barn track', 1], ['astun', 'Ástún | farm drive', 1]] as const) {
    const track = tracks.find(t => t.id === id)!, farm = makeScenery(track, 'sunset'), mesh = farm.getObjectByName(plotName)
    assert.ok(mesh instanceof T.Mesh, id)
    const place = mesh.geometry.getAttribute('place'), seen = new Set(Array.from({ length: place.count }, (_, i) => place.getZ(i)))
    assert.equal(seen.size, layers, id)
    const { uniforms, vertexShader } = mesh.material as T.ShaderMaterial, turns = mesh.geometry.getAttribute('homeTurn')
    assert.equal(uniforms.plots.value.image.depth, layers, id)
    // Joined to its home once: twice does not link.
    assert.equal(vertexShader.split('attribute float homeTurn;').length, 2, id)
    // While the sign of the home is dark, no lamp shines on its ground (lit-homes.ts).
    assert.ok(vertexShader.includes('burning = farmOn(homeTurn') && uniforms.farmHomes, id)
    assert.ok(turns.count === place.count && Array.from(turns.array as Float32Array).every(turn => turn > 0 && turn < 1), id)
    const ground = (id === 'brekka' ? brekkaYard(track, 'sunset') : farm).getObjectByName(yard) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    assert.equal(ground.material.uniforms.fitted.value, 1, yard)
  }
})
