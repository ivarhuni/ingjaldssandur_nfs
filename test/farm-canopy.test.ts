import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { shelter } from '../src/farm-canopy'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const name = 'Farms · Hraun shelterbelt'

test('both Hraun rows share one tree batch, on dry ground clear of the house and track', () => {
  const track = tracks.find(t => t.id === 'hraun')!
  const land = terrainFor(track)
  const scene = makeScenery(track,'day')
  const trees = scene.getObjectsByProperty('name',name)
  assert.equal(trees.length,1)
  const batch = trees[0]
  assert.ok(batch instanceof T.InstancedMesh)
  assert.equal(batch.count,18)
  assert.ok(batch.count <= batch.instanceMatrix.count)
  const [,lat,lon,bearing,w,d] = parcels.find(([type]) => type === 'hraun')!
  const house = new T.Vector3((lon-track.lon)*45400,0,(track.lat-lat)*111500)
  const pose = new T.Matrix4(), up = new T.Vector3(0,1,0)
  for (let i = 0; i < batch.count; ++i) {
    batch.getMatrixAt(i,pose)
    const root = new T.Vector3().setFromMatrixPosition(pose)
    const height = new T.Vector3().setFromMatrixScale(pose).y
    assert.ok(height > 2 && height < 4.8)
    assert.ok(Math.abs(root.y - land.height(root.x,root.z)) < .001)
    assert.ok(!land.wet(root.x,root.z))
    const radius = .76 * pose.getMaxScaleOnAxis()
    assert.ok(land.distance(root.x,root.z) > track.width/2 + radius)
    const local = root.clone().sub(house).applyAxisAngle(up,(bearing-180)*Math.PI/180)
    assert.ok(Math.hypot(Math.max(0,Math.abs(local.x)-w/2),Math.max(0,Math.abs(local.z)-d/2)) > radius)
  }
  // The working-era yard at Brekka has no row of tourist-cabin spruces.
  assert.equal(scene.getObjectByName('Farms · spruce'), undefined)
  const astun = tracks.find(t => t.id === 'astun')!
  assert.ok(makeScenery(astun,'day').getObjectByName('Farms · spruce'), 'keep the Ástún shelterbelt')
})

test('the wind and masked shadows share the paused terrain clock, with stronger rain gusts', () => {
  for (const light of ['day','sunset','aurora','rain'] as const) {
    const time = new T.Uniform(2.5)
    const kit = new FarmKit(() => 0,light,time)
    shelter(kit.world,4.2)
    const root = kit.finish()
    assert.ok(root.getObjectByName('Farm contact shadows'))
    const mesh = root.getObjectByName(name)
    assert.ok(mesh instanceof T.InstancedMesh && mesh.material instanceof T.MeshLambertMaterial)
    const depth = mesh.customDepthMaterial
    assert.ok(depth instanceof T.MeshDepthMaterial)
    assert.equal(depth.map,mesh.material.map)
    for (const m of [mesh.material,depth]) {
      const lib = m === depth ? T.ShaderLib.depth : T.ShaderLib.lambert
      const shader = {...lib, uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
      m.onBeforeCompile(shader,{} as T.WebGLRenderer)
      assert.equal(shader.uniforms.canopyTime,time)
      assert.equal(shader.uniforms.rainGust.value > 1,light === 'rain')
      assert.match(shader.vertexShader,/transformed = bentBough\(\)/)
    }
    let disposed = false
    depth.addEventListener('dispose',() => disposed = true)
    mesh.material.dispose()
    assert.ok(disposed)
  }
})

test('the shelterbelt has one mipmapped cutout and a bounded reusable silhouette', () => {
  const kit = new FarmKit(() => 0,'day')
  shelter(kit.world,4.1)
  const mesh = kit.finish().getObjectByName(name)
  assert.ok(mesh instanceof T.InstancedMesh && mesh.material instanceof T.MeshLambertMaterial)
  const map = mesh.material.map
  assert.ok(map instanceof T.DataTexture && map.generateMipmaps && mesh.material.alphaToCoverage)
  assert.ok(map.image.data.byteLength <= 65536)
  assert.ok(mesh.geometry.index!.count <= 320*3)
  const pos = mesh.geometry.attributes.position
  let lowest = 0, highest = 0
  for (let i = 0; i < pos.count; ++i) {
    const vertex = new T.Vector3().fromBufferAttribute(pos,i)
    assert.ok(Math.hypot(vertex.x,vertex.z) + .16 < .76)
    lowest = Math.min(lowest,vertex.y)
    highest = Math.max(highest,vertex.y)
  }
  assert.ok(lowest < -.04 && highest > .94 && highest < 1.05)
})
