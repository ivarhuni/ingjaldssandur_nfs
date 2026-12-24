import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { fallsOf, flyingWater, skerries } from '../src/water/air'
import { stonesInWater } from '../src/water/boulders'
import { laceMap } from '../src/water/lace'
import { riverMesh, type WaterMaps } from '../src/water/river'
import { seaMesh } from '../src/water/sea'
import { berth, berths, streamBeds, streamGeometry } from '../src/water/streams'

const track = tracks.find(t => t.id === 'saebol')!, land = terrainFor(track)
const maps: WaterMaps = { waves: new T.Texture(), lace: new T.Texture(), skyline: new T.Data3DTexture(), skylineAt: new T.Vector2(), sky: new T.CubeTexture() }

test('Áin falls over sills, lies deeper below them and lays gravel bars', () => {
  const { places, flows, lies, banks, boulders, falls } = streamBeds(land)
  assert.ok([places, flows, lies, banks].every(list => list.every(Number.isFinite)))
  assert.ok(places.length / 3 < 70_000, 'vertices ' + places.length / 3)
  let main = 0, bars = 0, white = 0, deepest = 0
  for (let i = 0; i < lies.length / 4; i++) {
    if (banks[4 * i + 3] || Math.abs(lies[4 * i]) > 5) continue
    main++
    if (lies[4 * i + 2] < 0) bars++
    if (flows[4 * i + 3] > .4) white++
    deepest = Math.max(deepest, lies[4 * i + 2])
    assert.ok(Math.abs(Math.hypot(flows[4 * i], flows[4 * i + 1]) - 1) < 1e-3)
  }
  assert.ok(bars / main > .05 && bars / main < .6, 'gravel ' + bars / main)
  assert.ok(white / main > .02 && white / main < .5, 'white ' + white / main)
  assert.ok(deepest > .5 && deepest < 2.2, 'deepest ' + deepest)
  assert.ok(falls.length > 20)
  // The simulation knows its own river: the sheet never climbs out of its cut.
  const line = land.streams[0].points
  assert.ok(line.every(p => land.height(p.x, p.z) <= p.y + .5 || land.distance(p.x, p.z) < 30 || land.distance(p.x, p.z) > 200))
  for (const b of boulders) {
    assert.ok(land.roadEdge(b.x, b.z) >= 2.5, 'a stone on the road')
    assert.ok(b.rise < .8 && b.along / berth < berths)
  }
})

test('the sheet of a stream has no holes and its rims are under the bank', () => {
  const geometry = streamGeometry(land), index = geometry.index!, p = geometry.attributes.position, lie = geometry.attributes.lie
  let over = 0, rims = 0
  for (let i = 0; i < p.count; i++) if (Math.abs(lie.getX(i)) > .97 * geometry.attributes.banks.getZ(i)) { rims++; if (p.getY(i) > land.height(p.getX(i), p.getZ(i)) + .01) over++ }
  assert.ok(rims > 1000 && over / rims < .02, over + ' of ' + rims + ' rims show')
  assert.ok(Array.from(index.array).every(n => n < p.count))
})

test('every hook of the water finds its place in the standard shader', () => {
  const time = { value: 0 }, origin = new T.Vector2()
  for (const winter of [false, true]) for (const light of ['day', 'rain'] as const) {
    const meshes = [riverMesh(land, light, winter, time, origin, maps), seaMesh(land, light, winter, time, origin, maps),
      stonesInWater(streamBeds(land).boulders.slice(0, 5), 'stones', winter), flyingWater(land, light, winter, time, maps)!]
    for (const { material } of meshes) {
      const lib = material instanceof T.MeshStandardMaterial ? T.ShaderLib.standard : T.ShaderLib.lambert
      const shader = { uniforms: T.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }
      ;(material as T.Material).onBeforeCompile(shader as never, null as never)
      for (const code of [shader.vertexShader, shader.fragmentShader]) assert.notEqual(code, lib.vertexShader)
      assert.ok(!/#include <map_fragment>/.test(shader.fragmentShader) && /attribute vec[34] (flow|lie|wear|way)/.test(shader.vertexShader), material.name)
      assert.equal(material.userData.castShadow, false, 'water throws no shadow: it would lie on itself')
      assert.equal(/#define WINTER/.test(shader.fragmentShader) || !winter || !/(running|open) water|ferð/.test(material.name) && !/·/.test(material.name), true)
      material.dispose()
    }
  }
})

test('falls come down the mountains within sight of the road, skerries keep off the sand', () => {
  const falls = fallsOf(land, 30)
  assert.ok(falls.length > 12)
  for (const { path } of falls) assert.ok(path[0].y - path.at(-1)!.y > 24 && land.roadEdge(path[0].x, path[0].z) > 100)
  const rocks = skerries(land)
  assert.ok(rocks.length > 60 && rocks.every(r => land.sand(r.x, land.shoreline(r.x) + 14) <= .12))
  assert.deepEqual(fallsOf(land, 30), falls)
})

test('the tile of foam can be cut anywhere between threads and a sheet', () => {
  const data = laceMap().image.data as Uint8Array, share = (cut: number) => { let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i] > cut * 255) n++; return n / (data.length / 4) }
  assert.ok(share(.92) < .15 && share(.75) > .35 && share(.75) < .65 && share(.4) > .9)
})
