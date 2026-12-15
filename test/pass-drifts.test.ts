import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { snowBanks } from '../src/pass-drifts'
import { road624 } from '../src/road-624'
import { surfaceTexture } from '../src/surface-noise'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'

const grain = surfaceTexture()
const course = (id: string) => racingTracks.find(track => track.id === id)!

test('only High draws the deep pass drifts and their bases clear every bend and Guðnabúð', t => {
  t.after(() => activateGraphics({quality:'low'}))
  const land = terrainFor(road624)
  for (const quality of ['low','medium'] as const) {
    activateGraphics({quality})
    assert.equal(snowBanks(land,grain,true).length,0)
  }
  activateGraphics({quality:'high'})
  const banks = snowBanks(land,grain,false)
  assert.ok(banks.length > 0)
  const shelter = road624.at(37)
  const hut = shelter.position.addScaledVector(shelter.right,-8.3)
  let crown = 0, triangles = 0
  for (const lod of banks) {
    const mesh = lod.levels[0].object
    assert.ok(mesh instanceof T.Mesh)
    const {position,groundHeight} = mesh.geometry.attributes
    const index = mesh.geometry.index
    triangles += index.count / 3
    for (const i of new Set<number>(index.array)) {
      const x=position.getX(i), z=position.getZ(i)
      assert.ok(land.roadEdge(x,z)>1.9)
      assert.ok(Math.hypot(x-hut.x,z-hut.z)>10)
      assert.ok(!land.wet(x,z) && !land.inYard(x,z))
      const ground = groundHeight.getX(i)
      assert.ok(ground>410 && Math.abs(ground-land.height(x,z))<.002)
      crown = Math.max(crown,position.getY(i)-ground)
    }
  }
  assert.ok(crown>1 && crown<2)
  assert.ok(triangles<22_000)
  // Compare only the same complete 290 m sections, excluding the
  // shorter summer tail and the longer winter descent into the valley.
  const deep = snowBanks(land,grain,true).slice(0,banks.length - 1)
  const countFaces = (lods: T.LOD[]) => lods.reduce((sum,lod) => {
    const mesh = lod.levels[0].object as T.Mesh<T.BufferGeometry>
    return sum + mesh.geometry.index!.count / 3
  },0)
  const summerFaces = countFaces(banks.slice(0,-1))
  assert.ok(summerFaces > 0 && summerFaces < .5 * countFaces(deep))
  for (const [lod,thaw] of [[banks[0],1],[deep[0],0]] as const) {
    const mesh = lod.levels[0].object as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
    const shader = {...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.equal(shader.uniforms.thaw.value,thaw)
    assert.equal(shader.defines?.PLOUGH,thaw ? undefined : 1)
    assert.equal(shader.uniforms.iceGrain.value,grain)
    const source = shader.fragmentShader
    assert.equal(source.match(/texture2D\(iceGrain/g)?.length,2)
    assert.match(source,/dFdx\(depth\)[^]*dFdy\(depth\)[^]*discard/)
    assert.match(source,/normal = normalize\(normal - detail \* clamp\(slope/)
    assert.doesNotMatch(source,/gl_FragCoord|\btime\b/)
  }
})

test('winter extends the drifts to gravel routes and leaves the airstrip clear', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  const land = terrainFor(course('hraun'))
  assert.equal(snowBanks(land,grain,false).length,0)
  assert.ok(snowBanks(land,grain,true).length>0)
  assert.equal(snowBanks(terrainFor(course('airport')),grain,true).length,0)
})

test('each static snowbank owns one interval and tapers below grade before the next batch', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  // On a level, straight road X is exactly chainage. Both sides should
  // advance through the batches without doubling back or sharing a crest.
  const land = {
    ...terrainFor(road624),
    track: {...road624, at(d: number) {
      const frame = road624.at(0)
      frame.position.set(d,500,0)
      frame.right.set(0,0,1)
      return frame
    }},
    height: () => 500, roadEdge: () => 4, wet: () => false,
    inYard: () => false, stripOffset: () => Infinity,
  }
  const batches = snowBanks(land,grain,false)
  assert.ok(batches.length >= 3)
  const last = [0,0]
  for (const lod of batches) {
    const mesh = lod.levels[0].object
    assert.ok(mesh instanceof T.Mesh)
    const points = mesh.geometry.attributes.position
    const used = new Set<number>(mesh.geometry.index.array)
    const first = [Infinity,Infinity]
    for (let i=0;i<points.count;i++) {
      if (!used.has(i)) continue
      const side = points.getZ(i)>0 ? 1 : 0
      const d = points.getX(i)
      first[side] = Math.min(first[side],d)
      assert.ok(d>=last[side])
      last[side]=d
    }
    for (const i of used) {
      const side = points.getZ(i)>0 ? 1 : 0
      const d = points.getX(i)
      if (d===first[side] || d===last[side]) assert.ok(points.getY(i)<500)
    }
  }
  const edge = batches[0].levels[0].object as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
  const shader = {...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms
  edge.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  assert.doesNotMatch(shader.vertexShader,/distance\(cameraPosition|farBank/)
  assert.match(shader.fragmentShader,/diffuseColor\.a \*= blending/)
  assert.match(shader.fragmentShader,/reflectedLight\.directDiffuse \*=/)
})

test('the winter 624 cut stays outside the full two-metre shoulder without changing the lower descent', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  const land = terrainFor(road624)
  const cut = snowBanks(land,grain,true)
  // Three full 290 m batches lie within the high pass. They should retain
  // both a pronounced edge and a clear opening around the shelter.
  const shelter = road624.at(37)
  const hut = shelter.position.addScaledVector(shelter.right,-8.3)
  let peak = 0
  for (const lod of cut.slice(0,3)) {
    const mesh = lod.levels[0].object as T.Mesh<T.BufferGeometry>
    const { position,groundHeight } = mesh.geometry.attributes
    for (const i of new Set<number>(mesh.geometry.index!.array)) {
      const x = position.getX(i), z = position.getZ(i)
      assert.ok(land.roadEdge(x,z) >= 2)
      assert.ok(Math.hypot(x-hut.x,z-hut.z)>10)
      assert.ok(!land.wet(x,z) && !land.inYard(x,z))
      peak = Math.max(peak,position.getY(i)-groundHeight.getX(i))
    }
  }
  assert.ok(peak>1.4 && peak<2)
  activateGraphics({quality:'high',graphics:{shader:'medium'}})
  const rounded = snowBanks(land,grain,true)
  assert.equal(rounded.length,cut.length)
  for (let i=0;i<cut.length;i++) {
    const a = cut[i].levels[0].object as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
    const b = rounded[i].levels[0].object as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
    assert.notEqual(a.material.customProgramCacheKey(),b.material.customProgramCacheKey())
    assert.equal(a.geometry.attributes.position.count,b.geometry.attributes.position.count)
    if (i>=4) assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array)
  }
})

test('the grain on the ploughed face follows the cut, including steep sides and rounded tips', t => {
  t.after(() => activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  const land = terrainFor(road624)
  const banks = snowBanks(land,grain,true)
  assert.ok(banks.length)
  for (const lod of banks) {
    const mesh = lod.levels[0].object as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
    const {position,uv,color} = mesh.geometry.attributes
    assert.ok(mesh.material.toneMapped)
    assert.ok(color.normalized)
    assert.equal(uv.count,position.count)
    assert.ok(uv.array.byteLength + color.array.byteLength <= position.count*12)
    const rowWidth = 8
    for (let i=0; i<position.count; i++) {
      if (i%rowWidth===0) {
        assert.equal(uv.getY(i),0)
        continue
      }
      const distance = Math.hypot(position.getX(i)-position.getX(i-1),
        position.getY(i)-position.getY(i-1),position.getZ(i)-position.getZ(i-1))
      assert.equal(uv.getX(i),uv.getX(i-1))
      assert.ok(uv.getY(i)>uv.getY(i-1))
      // Two rounded millimetres and the float conversion of world coordinates.
      assert.ok(Math.abs((uv.getY(i)-uv.getY(i-1))*.001-distance)<.002)
    }
  }
  const thaw = snowBanks(land,grain,false)[0].levels[0].object as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
  assert.equal(thaw.geometry.attributes.uv,undefined)
  assert.equal(thaw.material.toneMapped,false)
})
