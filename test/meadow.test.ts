import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { yardName, yardWear } from '../src/brekka-yard'
import { activateGraphics } from '../src/graphics'
import { farReach, Meadow, meadowReach, patch, rings } from '../src/meadow'
import { MeadowFlowers } from '../src/meadow-flowers'
import { gusts } from '../src/meadow-gusts'
import { crowd, herbs, herbsAt, mown, species } from '../src/meadow-herbs'
import { tidy } from '../src/meadow-tidy'
import { plant } from '../src/meadow-plants'
import { askDriver } from '../src/light-formats'
import { brushed, footTime, Trodden } from '../src/meadow-tracks'
import { landMaterial } from '../src/ground/land'
import { Daylight, landPlan, shadeBelow, shadeOf } from '../src/meadow-ground'
import { MeadowPlan, planFragment, reachOfPlan } from '../src/meadow-plan'
import { across, farPlan, reachOf, standingGrass } from '../src/meadow-size'
import { applySeason } from '../src/season'
import type { SkyLight } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { makeWorld } from '../src/world'

test.afterEach(() => activateGraphics({ quality: 'low' }))

const brekka = tracks.find(t => t.id === 'brekka')!
const groundName = 'ÍslandsDEM | valley floor and basalt plateaus'
type Ground = T.Mesh<T.BufferGeometry, T.ShaderMaterial>

/** The calls the grass makes on a renderer, without a picture. */
function easel() {
  const drawn: { centre: T.Vector3, visible: T.Mesh[], clear: boolean, target: T.WebGLRenderTarget | null, box: T.Vector4 }[] = []
  let target: T.WebGLRenderTarget | null = null
  const masks: boolean[][] = [], linked: string[] = []
  const renderer = {
    autoClear: false, shadowMap: { autoUpdate: true, needsUpdate: true },
    getRenderTarget: () => target, setRenderTarget(next: T.WebGLRenderTarget | null) { target = next },
    clear() {}, compile() {}, getClearAlpha: () => 1, getClearColor: (c: T.Color) => c.set(0x123456), setClearColor() {},
    getContext: () => ({ colorMask: (...mask: boolean[]) => masks.push(mask) }),
    getDrawingBufferSize: (v: T.Vector2) => v.set(1920, 1080),
    render(scene: T.Scene, camera: T.Camera) {
      assert.equal(this.shadowMap.autoUpdate, false, 'the shadow map would be drawn again')
      const visible = scene.children.filter(o => o.visible) as T.Mesh[]
      // Nothing to draw: the program is linked, no more.
      if (visible.length === 1 && visible[0].geometry.drawRange.count === 0) { linked.push((visible[0].material as T.Material).name); return }
      for (const mesh of visible) Reflect.apply(mesh.onBeforeRender, mesh, [renderer, scene, camera, mesh.geometry, mesh.material, null])
      for (const mesh of visible) Reflect.apply(mesh.onAfterRender, mesh, [renderer, scene, camera, mesh.geometry, mesh.material, null])
      drawn.push({ centre: camera.position.clone(), visible, clear: this.autoClear, target, box: target!.viewport.clone() })
    },
  }
  return { renderer: renderer as unknown as T.WebGLRenderer, drawn, masks, linked }
}

function field(light: SkyLight = 'day') {
  activateGraphics({ quality: 'high' })
  const world = makeWorld(brekka, light), scene = new T.Scene().add(world)
  applySeason(scene, light, false)
  scene.updateMatrixWorld(true)
  const meadow = new Meadow({ track: brekka, light, world, still: [world] })
  scene.add(meadow.root)
  return { scene, world, meadow, ground: world.getObjectsByProperty('name', groundName) as Ground[] }
}

function lens(x: number, z: number, up: number, yaw: number, pitch = 0) {
  const camera = new T.PerspectiveCamera(64, 16 / 9, .1, 2000)
  camera.position.set(x, terrainFor(brekka).height(x, z) + up, z)
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  camera.updateMatrixWorld()
  return camera
}

test('the map of the turf is cut from the terrain shader of every light', () => {
  activateGraphics({ quality: 'high' })
  for (const light of ['day', 'sunset', 'rain', 'aurora'] as const) {
    const world = makeWorld(brekka, light), scene = new T.Scene().add(world)
    applySeason(scene, light, false)
    const { material } = world.getObjectByName(groundName) as Ground
    const shader = { vertexShader: material.vertexShader, fragmentShader: material.fragmentShader, uniforms: material.uniforms, defines: { ...material.defines } }
    material.onBeforeCompile(shader as never, undefined as never)
    const map = planFragment(shader.fragmentShader)
    assert.equal(map.split('gl_FragColor =').length, 2, 'one colour comes out')
    assert.ok(!map.includes('fog_fragment') && !map.includes('getShadow('), 'without fog or passing shadows')
    // The braces that the cut left open are closed again.
    assert.equal(map.split('{').length, map.split('}').length)
    // The painted ground does not read the map it is drawn into.
    assert.ok(map.indexOf('texture2D(meadowPlan') < 0 && map.indexOf('textureLod(meadowPlan') < 0)
  }
  assert.throws(() => planFragment('void main() {}'), /terrain shader has changed/)
})

test('the map of the turf is cut from the new land as well, in the light of its scene', () => {
  const link = (material: T.Material) => {
    const { vertexShader, fragmentShader } = T.ShaderLib.standard, shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, T.IUniform>, defines: {} }
    material.onBeforeCompile(shader as never, undefined as never)
    return shader
  }
  for (const light of ['day', 'sunset', 'rain', 'aurora'] as const) {
    const land = landMaterial(new T.Vector3(0, 1, 0), new T.Vector2(), new T.Uniform(0), terrainFor(brekka).runway, light), plain = land.customProgramCacheKey()
    shadeBelow(land)
    const shown = link(land), map = link(landPlan(land, new T.Texture()))
    // The ground lies in the shade of the blades, and only while they stand there.
    assert.equal(shown.uniforms.meadowDepth, shadeOf(land))
    assert.equal(shadeOf(land)!.value, 0)
    assert.match(shown.fragmentShader, /meadowDepth > 0\./)
    assert.equal(map.fragmentShader.split('gl_FragColor =').length, 2, 'one colour comes out')
    assert.ok(!map.fragmentShader.includes('#include <fog_fragment>') && map.uniforms.herbNoise)
    assert.equal(map.fragmentShader.split('{').length, map.fragmentShader.split('}').length)
    // A lawn mown today: one and the same text in both.
    for (const { fragmentShader } of [shown, map]) assert.equal(fragmentShader.split('float lawnAt(').length, 2)
    assert.equal(new Set([plain, land.customProgramCacheKey(), landPlan(land, new T.Texture()).customProgramCacheKey()]).size, 3)
  }
  assert.throws(() => link(landPlan(new T.MeshStandardMaterial(), new T.Texture())), /shader of the land has changed/)

  const scene = new T.Scene(), sun = new T.DirectionalLight(0xffeecc, 3), sky = new T.HemisphereLight(0x88aaff, 0x332211, .5)
  scene.environment = new T.Texture()
  scene.add(sun, sky, new T.SpotLight())
  sun.castShadow = true
  sun.position.set(110, 50, 7)
  sun.target.position.set(100, 0, 7)
  const day = new Daylight(scene), [a, b, ...none] = day.scene.children as [T.DirectionalLight, T.HemisphereLight]
  assert.equal(none.length, 0, 'a car takes its lamps along')
  sun.intensity = 1.5
  scene.environmentIntensity = .3
  day.follow()
  assert.deepEqual([a.intensity, a.castShadow, ...a.position], [1.5, false, 10, 50, 0])
  assert.deepEqual([b.intensity, b.groundColor.getHex(), day.scene.environmentIntensity, day.scene.environment], [.5, 0x332211, .3, scene.environment])
})

test('standing grass is for High and replaces the cards that stood for it, not the stones', () => {
  const count = (root: T.Object3D, name: string) => {
    let n = 0
    root.traverse(o => { if (o.name === name) n += o instanceof T.InstancedMesh ? o.count : 1 })
    return n
  }
  activateGraphics({ quality: 'high' })
  assert.ok(standingGrass())
  const summer = makeWorld(brekka, 'day'), winter = makeWorld(brekka, 'day', undefined, undefined, true)
  assert.equal(count(summer, 'Sedge and meadow grasses'), 0)
  assert.ok(count(winter, 'Sedge and meadow grasses') > 1000)
  assert.equal(count(summer, 'Shingle and talus'), count(winter, 'Shingle and talus'))
  // The flowers of the verge are the meadow's own, petal by petal (meadow-flowers.ts).
  assert.equal(count(summer, 'Wild verge · leaves and flowers'), 0)
  assert.equal(count(summer, 'Fescue on cut banks'), 0)
  assert.ok(count(winter, 'Wild verge · leaves and flowers') > 0)
  for (const quality of ['medium', 'low'] as const) {
    activateGraphics({ quality })
    assert.ok(!standingGrass())
    assert.ok(count(makeWorld(brekka, 'day'), 'Sedge and meadow grasses') > 1000, quality)
  }
})

test('a patch of blades thins evenly when only its first ones are drawn', () => {
  for (const ring of rings) {
    const { geometry } = patch(ring), { cells, levels } = ring
    const blade = geometry.getAttribute('blade'), index = geometry.index!, each = (levels.length * 2 - 1) * 3
    assert.equal(index.count, cells * cells * each)
    const seen = new Set<number>(), quarter = [0, 0, 0, 0]
    for (let n = 0; n < cells * cells; n++) {
      const at = index.getX(n * each), x = blade.getX(at), y = blade.getY(at)
      for (let k = 1; k < each; k++) {
        const other = index.getX(n * each + k)
        assert.ok(blade.getX(other) === x && blade.getY(other) === y, 'a triangle joins two blades')
      }
      assert.ok(x < cells && y < cells)
      seen.add(y * cells + x)
      if (n < cells * cells / 4) quarter[(x * 2 < cells ? 0 : 1) + (y * 2 < cells ? 0 : 2)]++
    }
    assert.equal(seen.size, cells * cells, 'every place has its blade')
    for (const n of quarter) assert.ok(n > cells * cells / 16 * .7, 'a bare corner in the thinned patch')
  }
  // Each ring takes over where the one before it leaves.
  for (let i = 1; i < rings.length; i++) assert.deepEqual(rings[i].fade.slice(0, 2), rings[i - 1].fade.slice(2))
  assert.equal(rings.filter(ring => !ring.far).at(-1)!.fade[3], meadowReach)
  assert.ok(meadowReach + 2 <= reachOfPlan)
  assert.equal(rings.at(-1)!.fade[3], farReach)
  assert.ok(farReach + 4 <= reachOf(farPlan))
})

test('the map holds the ground round the lens and is drawn again only where the lens has moved on', () => {
  const { meadow } = field(), { renderer, drawn, masks } = easel(), plan = () => meadow.plans[0]
  // The wide map for the far side of the valley keeps the same rules; here only the near one is looked at.
  meadow.wide[0].follow = () => {}
  const { position } = brekka.at(150), span = across / 4
  const camera = lens(position.x, position.z, 2, 0)
  meadow.prepare(renderer, camera)
  assert.ok(drawn.length >= 9 && drawn.length <= 16, 'drew ' + drawn.length)
  for (const { visible, clear, target, centre, box } of drawn) {
    assert.equal(target, plan().target)
    assert.ok(clear && box.z === 256 && box.w === 256)
    const [bed] = visible.filter(m => (m.material as T.Material).name === 'Meadow plan')
    const x0 = centre.x - span / 2, z0 = centre.z - span / 2
    // Its triangles cover the square once, and nothing far from it.
    const { index } = bed.geometry, { position: corner } = bed.geometry.attributes
    let area = 0
    for (let i = 0; i < bed.geometry.drawRange.count; i += 6) {
      const a = index!.getX(i), d = index!.getX(i + 4)
      const w = Math.min(x0 + span, corner.getX(d)) - Math.max(x0, corner.getX(a))
      const h = Math.min(z0 + span, corner.getZ(d)) - Math.max(z0, corner.getZ(a))
      assert.ok(w >= 0 && h >= 0)
      area += w * h
    }
    assert.ok(Math.abs(area - span * span) < .5, 'covered ' + area)
    assert.ok(index!.count < 60_000, 'a square has ' + index!.count / 3 + ' triangles')
  }
  // Standing still, the moving clouds light one square again every fourth frame and leave the heights.
  while (drawn.length < 16) meadow.prepare(renderer, camera)
  drawn.length = masks.length = 0
  for (let i = 0; i < 64; i++) meadow.prepare(renderer, camera)
  assert.equal(drawn.length, 16)
  assert.equal(new Set(drawn.map(d => d.box.x + ',' + d.box.y)).size, 16)
  assert.ok(drawn.every(d => !d.clear && d.visible.length === 1))
  assert.deepEqual(masks[0], [true, true, true, false])
  assert.deepEqual(masks[1], [true, true, true, true])
  // A drive of one square brings in one new row at most.
  drawn.length = 0
  camera.position.x += span
  for (let i = 0; i < 8; i++) meadow.prepare(renderer, camera)
  assert.ok(drawn.filter(d => d.clear).length <= 8)
  assert.ok(renderer.shadowMap.autoUpdate && renderer.shadowMap.needsUpdate && renderer.getRenderTarget() === null)
})

test('no square of grass in the picture is left out', () => {
  const { meadow } = field(), { renderer } = easel(), land = terrainFor(brekka)
  const point = new T.Vector3(), clip = new T.Matrix4(), frustum = new T.Frustum()
  let checked = 0
  for (const [d, off, up, yaw, pitch] of [[60, 3, 1.4, .3, 0], [150, 9, 4, 2.1, -.2], [420, 20, 14, 4, -.5], [900, 5, 2.2, 5.5, .1]]) {
    const { position, right } = brekka.at(d)
    const camera = lens(position.x + right.x * off, position.z + right.z * off, up, yaw, pitch)
    meadow.prepare(renderer, camera)
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const [k, ring] of rings.entries()) {
      const { geometry } = meadow.root.children[k] as T.Mesh<T.InstancedBufferGeometry>, corner = geometry.getAttribute('corner')
      const have = new Set<string>()
      for (let i = 0; i < geometry.instanceCount; i++) have.add(corner.getX(i) / ring.cells + ',' + corner.getY(i) / ring.cells)
      assert.equal(have.size, geometry.instanceCount)
      for (let i = 0; i < 4000; i++) {
        const r = ring.fade[3] * Math.sqrt((i * .618034) % 1), a = i * 2.399963
        const x = camera.position.x + r * Math.cos(a), z = camera.position.z + r * Math.sin(a), y = land.height(x, z)
        point.set(x, y + .25, z)
        const range = point.distanceTo(camera.position)
        if (range > ring.fade[3] || range < ring.fade[0] || !frustum.containsPoint(point)) continue
        checked++
        assert.ok(have.has(Math.floor(x / ring.tile) + ',' + Math.floor(z / ring.tile)), 'a gap ' + range.toFixed(1) + ' m away')
      }
    }
  }
  assert.ok(checked > 3000)
})

test('cars press the grass below them, wherever they point', () => {
  const { meadow } = field(), { renderer } = easel(), root = new T.Group()
  root.add(new T.Mesh(new T.BoxGeometry(2, 1, 4.4)))
  const { uniforms, vertexShader } = (meadow.root.children[0] as T.Mesh).material as T.ShaderMaterial
  assert.ok(vertexShader.includes('vec2 here = vec2(d.x*car.w + d.y*car.z,d.y*car.w - d.x*car.z);'))
  for (const yaw of [0, 1, 2.5, -1.7]) {
    root.position.set(40, 3, -70)
    root.rotation.y = yaw
    root.updateMatrixWorld(true)
    meadow.part([{ root }], 1 / 60)
    meadow.prepare(renderer, lens(44, -60, 3, 0))
    assert.equal(uniforms.parked.value, 1)
    assert.equal(meadow.company(38, -72, 5), 1, 'the square below it knows')
    assert.equal(meadow.company(90, -72, 5), 0, 'one far to the side does not')
    const car = uniforms.cars.value[0] as T.Vector4, right = new T.Vector3(1, 0, 0).applyEuler(root.rotation), ahead = new T.Vector3(0, 0, -1).applyEuler(root.rotation)
    // As the shader turns a place in the valley into the car's own metres.
    const turn = (d: T.Vector3) => [d.x * car.w + d.z * car.z, d.z * car.w - d.x * car.z]
    const [rx, rz] = turn(right), [ax, az] = turn(ahead)
    assert.ok(Math.abs(Math.abs(rx) - 1) < 1e-6 && Math.abs(rz) < 1e-6, 'right of the car')
    assert.ok(Math.abs(ax) < 1e-6 && Math.abs(Math.abs(az) - 1) < 1e-6, 'ahead of the car')
  }
  root.visible = false
  meadow.part([{ root }], 1 / 60)
  meadow.prepare(renderer, lens(44, -60, 3, 0))
  assert.equal(uniforms.parked.value, 0)
})

test('in a race nothing grows into the line from a lens to its own car, in either seat', () => {
  const { meadow } = field(), { renderer } = easel(), cars = [[40, 3, -70], [44, 3, -62], [43, 3, -61]].map(([x, y, z]) => {
    const root = new T.Group()
    root.add(new T.Mesh(new T.BoxGeometry(2, 1, 4.4)))
    root.position.set(x, y, z)
    root.updateMatrixWorld(true)
    return { root }
  })
  const { uniforms, vertexShader } = (meadow.root.children[0] as T.Mesh).material as T.ShaderMaterial, { sight, sightFrom } = uniforms as { sight: T.IUniform<T.Vector4>, sightFrom: T.IUniform<T.Vector3> }
  assert.ok(vertexShader.includes('tall = min(tall,underSight(root,ground));'))
  const near = lens(44, -60, 3, 0), look = (camera: T.PerspectiveCamera, seat: 0 | 1 = 0) => { meadow.prepare(renderer, camera, seat); return sight.value }
  meadow.part(cars, 1 / 60)
  assert.equal(look(near).w, 0, 'a mission keeps its meadow whole')
  meadow.race(cars)
  // Two others stand nearer to this lens than the car it follows.
  assert.deepEqual([look(near).x, sight.value.y], [40, -70])
  assert.ok(sight.value.w > 1 && Math.abs(sight.value.z - 3.4) < 1e-6)
  assert.deepEqual(sightFrom.value.toArray(), near.position.toArray())
  const other = lens(44, -54, 3, 0)
  assert.deepEqual([look(other, 1).x, sight.value.y], [44, -62], 'the second seat sees its own')
  assert.equal(look(lens(80, -60, 3, 0)).w, 0, 'a lens that films from afar cuts no lane')
  assert.equal(look(lens(40, -69, 1, 0)).w, 0, 'nor one that sits in the car')
})

test('the worn yard at Brekka thins the grass by its own print', () => {
  const { world } = field(), yard = world.getObjectByName(yardName) as Ground
  const wear = yardWear(yard)
  assert.ok(wear.fragmentShader.includes('worn') && !wear.fragmentShader.includes('fog_fragment'))
  assert.equal(wear.fragmentShader.split('{').length, wear.fragmentShader.split('}').length)
  assert.equal(wear.blendDstAlpha, T.OneMinusSrcAlphaFactor)
  assert.equal(wear.blendDst, T.OneFactor, 'the colour stays')
})

test('the mirrors see no grass, and leaving the valley frees all of it', () => {
  const { meadow, ground } = field(), { renderer } = easel(), uniforms = ground[0].material.uniforms
  meadow.prepare(renderer, lens(0, 0, 3, 0))
  assert.equal(uniforms.meadowPlan.value, meadow.plans[0].target.texture)
  meadow.without(() => {
    assert.ok(!meadow.root.visible && uniforms.meadowPlan.value === null && uniforms.meadowDepth.value === 0)
  })
  assert.ok(meadow.root.visible && uniforms.meadowDepth.value === 1)
  // A second player has a map of their own.
  meadow.prepare(renderer, lens(300, 200, 3, 1), 1, 540)
  assert.equal(meadow.plans.length, 2)
  assert.equal(uniforms.meadowPlan.value, meadow.plans[1].target.texture)
  // Lens after lens, frame after frame: blades, their heights and the ground's shade read the map of whoever looks.
  const blades = new Set<Record<string, T.IUniform>>()
  meadow.root.traverse(o => { const u = o instanceof T.Mesh && (o.material as T.ShaderMaterial).uniforms; if (u && 'meadowLie' in u) blades.add(u) })
  assert.ok(blades.size > 0)
  const [one, two] = meadow.plans.map(p => [p.uniforms.meadowPlan.value, p.uniforms.meadowLie.value])
  assert.ok(one[0] !== two[0] && one[1] !== two[1])
  for (const seat of [0, 1, 0, 0, 1] as const) {
    meadow.prepare(renderer, seat ? lens(300, 200, 3, 1) : lens(0, 0, 3, 0), seat, 540)
    const own = seat ? two : one
    for (const u of blades) assert.deepEqual([u.meadowPlan.value === own[0], u.meadowLie.value === own[1]], [true, true], 'player ' + (seat + 1))
    assert.equal(uniforms.meadowPlan.value, own[0], 'the ground of player ' + (seat + 1))
  }
  let freed = 0
  const owned: T.EventDispatcher<{ dispose: object }>[] = [...meadow.plans, ...meadow.wide].map(p => p.target as never)
  meadow.root.traverse(o => { if (o instanceof T.Mesh) owned.push(o.geometry, o.material) })
  for (const one of owned) one.addEventListener('dispose', () => freed++)
  let terrain = 0
  for (const { geometry } of ground) geometry.addEventListener('dispose', () => terrain++)
  meadow.dispose()
  assert.equal(freed, owned.length)
  assert.equal(terrain, 0, 'the valley itself stays for the next race')
  assert.equal(uniforms.meadowPlan.value, null)
})

test('a plan without the lights of the scene leaves the terrain its own', () => {
  const { ground } = field(), plan = new MeadowPlan(ground, [])
  const { renderer, drawn } = easel()
  plan.follow(renderer, new T.Vector3(), 10, false)
  const bed = drawn[0].visible[0] as Ground
  assert.equal(bed.material.lights, false)
  assert.notEqual(bed.material.uniforms, ground[0].material.uniforms)
  assert.equal(bed.material.uniforms.time, ground[0].material.uniforms.time)
  plan.dispose()
})

test('flowers stand in drifts of their own, on the ground that suits them', () => {
  const sum = (where: Parameters<typeof herbsAt>[2]) => {
    const all = new Float64Array(species.length)
    for (let i = 0; i < 6000; i++) herbsAt(i * 13.7 % 2900, i * 41.3 % 3300, where).forEach((v, k) => { all[k] += v / 6000 })
    return Object.fromEntries(species.map((s, i) => [s, all[i]]))
  }
  const open = sum({ road: 14, river: 7, height: 30, crop: 0 }), verge = sum({ road: 2, river: 7, height: 30, crop: 0 })
  const bank = sum({ road: 14, river: 4, height: 30, crop: 0 }), hay = sum({ road: 14, river: 7, height: 30, crop: 1 }), high = sum({ road: 14, river: 7, height: 240, crop: 0 })
  assert.ok(open.lupine > .001 && open.lupine < .015 && hay.lupine === 0 && high.lupine === 0, 'lupines are a rare patch: in no hayfield, on no mountain, and never a carpet')
  assert.ok(hay.buttercup > open.buttercup, 'buttercups like the hayfields')
  assert.ok(open.angelica === 0 && bank.angelica > .02 && bank.meadowsweet > .02, 'angelica and meadowsweet keep to the river')
  assert.ok(open.mayweed === 0 && verge.mayweed > .05, 'mayweed keeps to the gravel')
  assert.ok(open.cotton > 0 && verge.cotton === 0 && hay.cotton === 0)
  // Drifts, not a sprinkle: most of the ground has one kind at most.
  let mixed = 0
  for (let i = 0; i < 3000; i++) if (herbsAt(i * 17.3 % 2900, i * 29.1 % 3300, { road: 14, river: 7, height: 30, crop: 0 }).filter(v => v > .15).length > 2) mixed++
  assert.ok(mixed < 300, mixed + ' of 3000 places are a jumble')
  assert.ok(mown(-676.46 + 900, -1917.8 + 2400) > 0 && mown(-5000, 0) === 0)
})

test('every flower has a model of its own that stays within its means', () => {
  for (const kind of herbs) {
    const { geometry, height, triangles } = plant(kind)
    assert.ok(triangles > 40 && triangles < 1500, kind + ' has ' + triangles + ' triangles')
    assert.ok(height > .03 && height < 1.6, kind + ' is ' + height + ' m tall')
    for (const name of ['position', 'normal', 'tint']) assert.ok(Array.from(geometry.getAttribute(name).array).every(Number.isFinite), kind + ' ' + name)
    assert.ok(crowd[kind] > 0)
  }
  for (const kind of ['lupine', 'angelica'] as const) assert.ok(plant(kind, true).triangles * 2 < plant(kind).triangles)
})

test('the same flowers stand in a square whenever a car comes by, and only the lens decides which are drawn', () => {
  const { meadow } = field(), { flowers } = meadow
  const count = (f: MeadowFlowers, i: number, j: number) => f.bed(i, j).reduce((n, { seats }) => n + seats.length / 4, 0)
  let some = 0
  for (let i = -20; i < 20; i += 3) for (let j = -20; j < 20; j += 3) {
    assert.deepEqual(flowers.bed(i, j), flowers.bed(i, j))
    some += count(flowers, i, j)
  }
  assert.ok(some > 500)
  const { position } = brekka.at(520), camera = lens(position.x, position.z, 2, .7), { renderer } = easel()
  meadow.prepare(renderer, camera)
  let drawn = 0
  for (const mesh of flowers.root.children as T.Mesh<T.InstancedBufferGeometry>[]) {
    const seat = mesh.geometry.getAttribute('seat'), ahead = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    assert.equal(mesh.visible, mesh.geometry.instanceCount > 0)
    for (let i = 0; i < mesh.geometry.instanceCount; i++) {
      const x = seat.getX(i) - camera.position.x, z = seat.getY(i) - camera.position.z
      assert.ok(Math.hypot(x, z) < 125 && x * ahead.x + z * ahead.z > -14, 'a flower behind the lens')
      drawn++
    }
  }
  assert.ok(drawn > 50)
})

test('wheels leave a track in the grass that belongs to one place in the valley', () => {
  const { renderer, drawn, linked } = easel(), tracks = new Trodden(), car = {}
  const wheels = { rx: 1, rz: 0, track: .8, width: .3 }
  tracks.draw(renderer)
  tracks.draw(renderer)
  assert.deepEqual([drawn.length, linked], [0, ['Meadow · wheel tracks']], 'its program is there before anybody leaves the road')
  tracks.roll(car, { ...wheels, x: 5, z: 5 })
  assert.equal(tracks.count, 0, 'standing leaves no track')
  tracks.roll(car, { ...wheels, x: 5, z: 6 })
  assert.equal(tracks.count, 2)
  tracks.draw(renderer)
  assert.ok(drawn.length === 1 && tracks.count === 0)
  assert.deepEqual(tracks.owners[0].toArray(), [0, 0])
  // The same texels, one map further on: the square changes hands.
  tracks.roll(car, { ...wheels, x: 5, z: 134 })
  assert.equal(tracks.count, 0, 'a jump is not a drive')
  tracks.roll(car, { ...wheels, x: 5, z: 135 })
  tracks.draw(renderer)
  assert.deepEqual(tracks.owners[0].toArray(), [0, 4])
  tracks.dispose()
})

test('a wheel track in the grass stands up again with the metres driven, so no ring closes, and a foot and a parked car know only seconds', () => {
  const tracks = new Trodden(), car = {}, wheels = { rx: 1, rz: 0, track: .8, width: .3 }, dt = 1 / 60
  const start = [tracks.rolled, tracks.now]
  // Sixty metres at eighteen metres a second.
  for (let z = 0; z <= 60; z += .3) { tracks.roll(car, { ...wheels, x: 5, z }); tracks.pass(dt); tracks.count = 0 }
  assert.ok(tracks.rolled - start[0] > 36 && tracks.rolled - start[0] < 41, 'the first metre has aged ' + (tracks.rolled - start[0]))
  assert.ok(tracks.now - start[1] < 4, 'and a foot three seconds')
  const parked = tracks.rolled
  for (let i = 0; i < 60; i++) tracks.pass(dt)
  assert.ok(Math.abs(tracks.rolled - parked - 1) < 1e-6)
  tracks.pass(0)
  assert.ok(Math.abs(tracks.rolled - parked - 1) < 1e-6, 'a pause is no time')
  tracks.dispose()
})

/** A car goes a way in pictures of 1/hz, as the meadow asks for it: first the time, then the wheels. Tells how old each metre of its track is at the end. */
function trip(tracks: Trodden, hz: number, seconds: number, at: (t: number) => { x: number, z: number, yaw: number }) {
  const car = {}, marks: { yaw: number, when: number }[] = [], from = tracks.rolled
  for (let i = 0; i <= Math.round(seconds * hz); i++) {
    const { x, z, yaw } = at(i / hz)
    tracks.pass(i ? 1 / hz : 0)
    tracks.count = 0
    tracks.roll(car, { x, z, rx: Math.cos(yaw), rz: Math.sin(yaw), track: .8, width: .3 })
    if (tracks.count) marks.push({ yaw, when: tracks.rolled })
  }
  tracks.pass(1 / hz)
  return { aged: tracks.rolled - from, marks: marks.map(m => ({ yaw: m.yaw, /** as meadow-field.ts has it */ down: 1 - T.MathUtils.smoothstep(tracks.rolled - m.when, 9, 40) })) }
}

test('the same way at the same speed ages a track by the same, whatever the pictures a second', () => {
  // From a walk to a race: at 120 pictures a second a slow car goes a third of a mark in each.
  for (const speed of [.5, 1.8, 3, 5, 9, 25]) {
    const aged = [30, 60, 120].map(hz => { const tracks = new Trodden(), { aged } = trip(tracks, hz, 24 / speed, t => ({ x: 5, z: t * speed, yaw: 0 })); tracks.dispose(); return aged })
    const due = Math.max(24 / speed, 24 * .62)
    for (const a of aged) assert.ok(Math.abs(a - due) < .04 * due, speed + ' m/s: ' + aged.map(n => n.toFixed(2)) + ' for ' + due.toFixed(2))
  }
})

test('a car that goes round on full lock never lies in a ring of its own, forwards or backwards, and a road that winds costs nothing', () => {
  for (const [radius, speed] of [[4.2, 3], [5, 6], [6.5, -3], [9, 7]]) for (const turns of [1, 1.4, 2.7]) {
    const tracks = new Trodden()
    const { marks } = trip(tracks, 60, turns * 2 * Math.PI * radius / Math.abs(speed), t => { const yaw = speed * t / radius; return { x: radius * Math.cos(yaw), z: radius * Math.sin(yaw), yaw } })
    const lies = Array<number>(72).fill(0)
    for (const { yaw, down } of marks) { const k = (Math.floor(yaw * 36 / Math.PI) % 72 + 72) % 72; lies[k] = Math.max(lies[k], down) }
    const open = lies.filter(d => d < .1).length * 5, whole = lies.filter(d => d > .5).length * 5
    assert.ok(open >= 45, radius + ' m, ' + turns + ' rounds: only ' + open + ' degrees are open')
    assert.ok(whole >= 100, radius + ' m, ' + turns + ' rounds: only ' + whole + ' degrees still lie')
    tracks.dispose()
  }
  const winding = new Trodden(), { aged } = trip(winding, 60, 10, t => ({ x: 5, z: 6 * t, yaw: .3 * Math.sin(t) }))
  assert.ok(Math.abs(aged - 60 * .62) < .5, 'sixty metres of slalom count as sixty metres: ' + aged)
  winding.dispose()
})

test('a car that turns round on the road or in the air comes back to a track that is as old as the way in the grass, and to a new strip', () => {
  const { meadow } = field(), { trodden } = meadow, land = terrainFor(brekka), half = brekka.width / 2 + .6
  const root = new T.Group().add(new T.Mesh(new T.BoxGeometry(1.8, 1.4, 4.4))), axles = { rear: 1.4, rearTyre: { x: .8, width: .3 } }
  const { position, right, forward } = brekka.at(300), dt = 1 / 60, speed = 4, bend = 2.5
  // Towards the middle of the road, a half circle at its edge and back on the same side.
  const out = 12, edge = half - 1.2, straight = out - edge, whole = 2 * straight + Math.PI * bend
  const corners = (trodden as unknown as { corners: Float32Array }).corners
  const trip = (air: boolean) => {
    meadow.reset()
    const legs = [0, 0]
    let before = trodden.rolled, worst = 0, longest = 0, gap = 0
    for (let s = 0; s < whole; s += speed * dt) {
      const angle = T.MathUtils.clamp((s - straight) / bend, 0, Math.PI), turning = s > straight && s < whole - straight
      const aside = (s < straight ? out - s : s > whole - straight ? edge + s - (whole - straight) : edge - bend * Math.sin(angle)) + (air ? 20 : 0), along = bend * (1 - Math.cos(angle))
      const p = position.clone().addScaledVector(right, aside).addScaledVector(forward, along)
      const nose = right.clone().multiplyScalar(-Math.cos(angle)).addScaledVector(forward, Math.sin(angle))
      root.position.set(p.x, land.height(p.x, p.z) + (air && turning ? 3 : 0), p.z)
      root.lookAt(p.x - nose.x, root.position.y, p.z - nose.z)
      root.updateMatrixWorld(true)
      const grass = land.nearbyRoad(p.x, p.z) >= half && !(air && turning)
      meadow.part([{ root, axles }], dt)
      worst = Math.max(worst, trodden.rolled - before)
      before = trodden.rolled
      if (!grass) { gap++; assert.equal(trodden.count, 0, 'nothing is pressed down there') }
      else if (trodden.count) legs[s < whole / 2 ? 0 : 1]++
      for (let i = 0; i < trodden.count * 24; i += 24) longest = Math.max(longest, Math.hypot(corners[i + 4 * 2] - corners[i], corners[i + 4 * 2 + 1] - corners[i + 1]))
      trodden.count = 0
    }
    // What the last frame has charged comes with the next.
    meadow.part([{ root, axles }], dt)
    worst = Math.max(worst, trodden.rolled - before)
    return { worst, longest, legs, gap }
  }
  for (const air of [false, true]) {
    const { worst, longest, legs, gap } = trip(air), where = air ? 'in the air' : 'on the road'
    assert.ok(gap > 60, gap + ' frames ' + where)
    assert.ok(legs[0] > 10 && legs[1] > 10, 'a strip in and one out: ' + legs)
    assert.ok(worst < .2, 'the turn ' + where + ' aged the track by ' + worst + ' s in one frame')
    assert.ok(longest < .3, 'a piece of ' + longest + ' m lies across the gap ' + where)
  }
  // Out of sight is a gap as well.
  root.visible = false
  meadow.part([{ root, axles }], dt)
  root.visible = true
  root.rotation.y += Math.PI
  root.updateMatrixWorld(true)
  const from = trodden.rolled
  for (let i = 0; i < 2; i++) meadow.part([{ root, axles }], dt)
  assert.ok(trodden.rolled - from < .2 && !trodden.count)
  meadow.dispose()
})

test('the wind of a rotor lays the grass over and drives nowhere: the tracks beside it get up no sooner', () => {
  const { meadow } = field(), { trodden } = meadow, from = trodden.rolled
  gusts.reset()
  let drawn = 0
  for (let i = 0; i < 120; i++) {
    gusts.downwash(20, -20, 12, 1)
    trodden.count = 0
    meadow.part([], 1 / 60)
    drawn += trodden.count
  }
  assert.equal(drawn, 120 * 12, 'twelve strokes a picture')
  assert.ok(trodden.lies)
  assert.ok(Math.abs(trodden.rolled - from - 2) < 1e-6, 'two seconds took ' + (trodden.rolled - from))
  gusts.reset()
  meadow.dispose()
})

test('feet lay the meadow over, less than a wheel and more than a belly, and it stands again within two minutes', () => {
  const { renderer, drawn } = easel(), tracks = new Trodden()
  assert.equal(tracks.lies, false)
  tracks.press(5, 5, 0, 2, .25)
  assert.equal(tracks.count, 1)
  const { corners } = tracks as unknown as { corners: Float32Array }, xs = [0, 1, 2, 5].map(k => corners[k * 4]), zs = [0, 1, 2, 5].map(k => corners[k * 4 + 1]), power = Math.hypot(corners[2], corners[3])
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], [4.75, 5.25, 4.75, 5.25])
  assert.ok(corners[3] > 0 && Math.abs(corners[2]) < 1e-6, 'it lies the way they went')
  assert.ok(power > brushed && power < .75, 'the blades know a foot by ' + power)
  tracks.draw(renderer)
  assert.deepEqual([drawn.length, tracks.count, tracks.lies], [1, 0, true])
  tracks.now += footTime + 1
  assert.equal(tracks.lies, false)
  // Eighty of them in one picture are half a map of marks, and nobody writes past its end.
  for (let i = 0; i < 400; i++) tracks.press(i * .1, 3, 1, 0, .25)
  assert.ok(tracks.count < 200)
  tracks.dispose()
})

test('a driver that cannot draw 32-bit floats keeps its grass standing, and nothing is drawn into a map it does not have', () => {
  const { renderer, drawn, linked } = easel(), tracks = new Trodden(), car = {}, wheels = { rx: 1, rz: 0, track: .8, width: .3 }
  const context = { getInternalformatParameter: () => new Int32Array([4]) }, driver = (lacks: string) => ({ extensions: { has: (name: string) => name !== lacks }, getContext: () => context }) as unknown as T.WebGLRenderer
  askDriver(driver('EXT_color_buffer_float'))
  try {
    tracks.roll(car, { ...wheels, x: 5, z: 5 })
    tracks.roll(car, { ...wheels, x: 5, z: 6 })
    tracks.draw(renderer)
    assert.deepEqual([drawn.length, linked.length, tracks.count], [0, 0, 0])
    assert.ok(tracks.owners.every(o => o.x === 1e6))
  } finally {
    askDriver(driver(''))
    tracks.dispose()
  }
})

test('the belly of a car brushes the grass over, and a race that starts again finds none of it', () => {
  const { renderer, drawn } = easel(), tracks = new Trodden(), car = {}, wheels = { rx: 1, rz: 0, track: .8, width: .3, body: .9 }
  tracks.roll(car, { ...wheels, x: 5, z: 5 })
  tracks.roll(car, { ...wheels, x: 5, z: 6 })
  assert.equal(tracks.count, 3)
  const mark = (tracks as unknown as { corners: Float32Array }).corners, power = (i: number) => Math.hypot(mark[i * 24 + 2], mark[i * 24 + 3])
  // The wheels go over what the belly brushed, not the other way round.
  assert.ok(Math.abs(power(0) - brushed) < 1e-6 && power(1) > .9 && power(2) > .9)
  tracks.draw(renderer)
  assert.equal(drawn.length, 1)
  tracks.reset()
  assert.ok(tracks.now - tracks.last > 1e5 && tracks.owners.every(o => o.x === 1e6))
  tracks.roll(car, { ...wheels, x: 5, z: 7 })
  assert.equal(tracks.count, 0, 'the first place of a new race is no track')
  tracks.dispose()
})

test('a car in the field shakes petals loose but no white parachutes, none on the road or in the air, and the same again next time', () => {
  const { meadow } = field(), { renderer } = easel(), { fluff } = meadow, land = terrainFor(brekka)
  const root = new T.Group().add(new T.Mesh(new T.BoxGeometry(1.8, 1.4, 4.4))), axles = { rear: 1.4, rearTyre: { x: .8, width: .3 } }
  const { torn, flung } = fluff.mesh.geometry.attributes as unknown as Record<string, T.BufferAttribute>
  const drive = (aside: number, up = 0) => {
    meadow.reset()
    for (let i = 0; i < 400; i++) {
      const { position, right, forward } = brekka.at(300 + i * .6), p = position.clone().addScaledVector(right, aside)
      root.position.set(p.x, land.height(p.x, p.z) + up, p.z)
      root.lookAt(p.x - forward.x, root.position.y, p.z - forward.z)
      root.updateMatrixWorld(true)
      meadow.part([{ root, axles }], 1 / 60)
    }
    meadow.prepare(renderer, lens(root.position.x, root.position.z + 6, 2, 0))
    // What the wind takes off a drift by itself does not rise fast.
    const thrown = Array.from({ length: torn.count }, (_, i) => i).filter(i => torn.getW(i) > 0 && Math.hypot(flung.getX(i), flung.getZ(i)) > 3)
    return { drawn: fluff.mesh.geometry.instanceCount, list: thrown.map(i => [torn.getX(i), torn.getZ(i), flung.getX(i), flung.getY(i), flung.getZ(i)]) }
  }
  assert.equal(drive(0).list.length, 0, 'on the road')
  assert.equal(drive(16, 3).list.length, 0, 'in the air')
  const one = drive(16), two = drive(16)
  assert.ok(one.list.length > 60 && one.drawn > 0, one.list.length + ' of them')
  assert.deepEqual(two.list, one.list)
  // White stars on the grass to a lens that looks down on them.
  for (let i = 0; i < torn.count; i++) if (torn.getW(i) > 0) assert.ok(!['clock', 'cotton'].includes(species[Math.floor(flung.getW(i))]))
  for (const [, , x, y, z] of one.list) assert.ok(y > 1 && y < 16 && Math.hypot(x, z) < 45, 'up and along, slower than the car')
  meadow.dispose()
})

test('a blast lays the grass down once and is over, and a rotor blows for as long as somebody says so', () => {
  gusts.reset()
  let torn = 0
  const count = () => { torn++ }
  for (let k = 0; k < 5; k++) { gusts.blast(10, 20, 9, k * .016); gusts.settle(100 + k * .016, .016, count) }
  assert.deepEqual([torn, gusts.uniforms.stirred.value.x], [1, 1], 'one blast, told five times')
  assert.ok(Math.abs(gusts.uniforms.blasts.value[0].w - 100) < 1e-6)
  gusts.downwash(0, 0, 12, .8)
  gusts.settle(101, .016, () => {})
  assert.deepEqual(gusts.uniforms.stirred.value.toArray(), [1, 1])
  gusts.settle(104, .016, () => {})
  assert.deepEqual(gusts.uniforms.stirred.value.toArray(), [0, 0])
  for (let k = 0; k < 9; k++) gusts.blast(k, 0, 5)
  gusts.settle(105, .016, () => {})
  assert.equal(gusts.uniforms.stirred.value.x, 4)
  gusts.reset()
})

test('where somebody works the lawn is short, and it grows back when he has left', () => {
  const { meadow } = field(), { renderer } = easel(), camera = lens(0, 0, 3, 0)
  meadow.wide[0].follow = () => {}
  for (let n = 0; n < 16; n++) meadow.prepare(renderer, camera)
  const plan = meadow.plans[0]!, had = plan.count
  const leave = tidy.keep(20, -20, 6)
  assert.ok(tidy.holds(22, -18) && !tidy.holds(40, -20))
  meadow.prepare(renderer, camera)
  assert.equal(tidy.uniforms.lawnCount.value, 1)
  const again = plan.count - had
  assert.ok(again >= 1 && again <= 5, again + ' squares are drawn again, not the whole map')
  leave(); leave()
  meadow.prepare(renderer, camera)
  assert.equal(tidy.uniforms.lawnCount.value, 0)
  // Where only the bushes step aside the grass is not drawn again.
  const drawn = plan.count, back = tidy.bushes(20, -20, 60)
  assert.ok(tidy.holds(60, -20))
  meadow.prepare(renderer, camera)
  assert.equal(tidy.uniforms.lawnCount.value, 0)
  assert.equal(plan.count, drawn)
  back()
  assert.deepEqual(tidy.lawns, [])
  meadow.dispose()
})

test('a hundred visits leave nothing behind, and a new field knows the lawns that lie there', () => {
  for (let n = 0; n < 100; n++) tidy.keep(20, -20, 6, .045)()
  // Not one list of the register has grown.
  for (const [name, value] of Object.entries(tidy)) if (Array.isArray(value)) assert.equal(value.length, 0, name)
  const leave = tidy.keep(20, -20, 6, .045), { meadow } = field(), { renderer } = easel(), camera = lens(0, 0, 3, 0)
  meadow.wide[0].follow = () => {}
  const plan = meadow.plans[0]!, forget = plan.forget.bind(plan)
  let asked = 0
  plan.forget = (...at) => { if (at.length) asked++; forget(...at) }
  meadow.prepare(renderer, camera)
  assert.equal(tidy.uniforms.lawnCount.value, 1, 'the lawn that was there before it')
  assert.equal(asked, 0, 'a new map has nothing to draw again')
  leave()
  meadow.prepare(renderer, camera)
  assert.deepEqual([asked, tidy.uniforms.lawnCount.value], [1, 0])
  // Come and gone between two pictures: no blade was drawn for it.
  tidy.keep(20, -20, 6, .045)()
  meadow.prepare(renderer, camera)
  assert.equal(asked, 1)
  meadow.dispose()
})

test('a new row of meadow squares reuses the index buffers after the first survey', () => {
  const { meadow } = field(), { renderer, drawn } = easel()
  meadow.wide[0].follow = () => {}
  const { position } = brekka.at(150)
  const camera = lens(position.x, position.z, 2, 0)
  for (let n = 0; n < 16; n++) meadow.prepare(renderer, camera)
  const bed = (visible: T.Mesh[]) => visible.find(m => (m.material as T.Material).name === 'Meadow plan')!
  const old = new Set(drawn.map(({ visible }) => bed(visible).geometry.index))
  assert.equal(old.size, 16)
  const bounds = drawn.map(({ visible }) => bed(visible).geometry.boundingSphere)
  assert.ok(bounds[0] && bounds[0].radius > 0)
  assert.equal(new Set(bounds).size, 1, 'only one scan of the shared valley position buffer')
  drawn.length = 0
  camera.position.x += across / 4
  for (let n = 0; n < 8; n++) meadow.prepare(renderer, camera)
  const fresh = drawn.filter(({ clear }) => clear)
  assert.equal(fresh.length, 4)
  for (const { visible } of fresh) {
    const { index, drawRange } = bed(visible).geometry
    assert.ok(index && old.has(index))
    assert.ok(drawRange.count > 0 && drawRange.count <= index.count)
    assert.deepEqual(index.updateRanges, [{ start: 0, count: drawRange.count }])
  }
  meadow.dispose()
})

test('the starting grid allocates the whole survey before the first playable frame', () => {
  const { meadow } = field(), { renderer, drawn } = easel()
  meadow.wide[0].follow = () => {}
  const { position } = brekka.at(0)
  const camera = lens(position.x, position.z, 2, 0)
  meadow.prepare(renderer, camera)
  assert.equal(drawn.filter(d => d.clear).length, 16)
  drawn.length = 0
  for (let i = 0; i < 5; i++) meadow.prepare(renderer, camera)
  assert.ok(drawn.every(d => !d.clear))
  meadow.dispose()
})

test('a square of grass knows the cars that can bend it, and no other', () => {
  const { meadow } = field(), { shared } = meadow, x = -384, z = 240
  // Heading along -z: to the right is +x.
  const car = (n: number, dx: number, dz: number, speed: number) => { shared.cars.value[n].set(x + 6 + dx, z + 6 + dz, 0, 1); shared.bodies.value[n].set(.6, 1.9, speed, 0) }
  car(0, 0, 0, 0)
  car(1, 40, 0, 50)
  car(2, 0, -30, 50)
  car(3, 0, -30, 0)
  car(4, 0, 0, 0)
  Object.assign(meadow, { guests: 4 })
  assert.equal(meadow.company(x, z, 12), 0b0101, 'the one that stands in it and the one that has just gone by, but no empty seat')
  meadow.dispose()
})
