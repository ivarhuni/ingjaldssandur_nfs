import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { gardenGrass } from '../src/garden-grass'
import { saebolVergeMask } from '../src/saebol-lanes'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const plots = ['saebol','church','west','south','brekka'] as const

test('garden roots follow the rendered slope, clear the lanes and leave entrances open', () => {
  const laneTrack = tracks.find(t=>t.id==='saebol-1')!
  const worn = saebolVergeMask(laneTrack)!
  const v = new T.Vector3(), pose = new T.Matrix4(), up = new T.Vector3(0,1,0)
  for (const id of ['saebol','brekka']) {
    const track = tracks.find(t=>t.id===id)!
    const land = terrainFor(track), scene = makeScenery(track,'day')
    scene.updateMatrixWorld()
    // The same wheel tracks and pale circle are printed in each Sæból course frame.
    const dx = (track.lon-laneTrack.lon)*45400, dz = (laneTrack.lat-track.lat)*111500
    for (const type of plots) {
      if ((id==='brekka') !== (type==='brekka')) continue
      const mesh = scene.getObjectByName('Garden grass · '+type)
      assert.ok(mesh instanceof T.InstancedMesh && mesh.count>0)
      const [,lat,lon,bearing,,,,ox=0,oz=0] = parcels.find(row=>row[0]===type)!
      const plot = new FarmKit(land.height,'day').world.at((lon-track.lon)*45400,0,
        (track.lat-lat)*111500,(180-bearing)*Math.PI/180).ground(ox,oz)
      const points = mesh.geometry.getAttribute('position')
      for (let i=0; i<mesh.count; ++i) {
        mesh.getMatrixAt(i,pose)
        pose.premultiply(mesh.matrixWorld)
        const {x,y,z} = v.setFromMatrixPosition(pose)
        assert.ok(Math.abs(y-land.height(x,z))<.0001)
        assert.ok(!land.wet(x,z) && z-land.shoreline(x)>100 && land.nearbyRoad(x,z)>track.width/2+8)
        for (const u of [-.32,0,.32]) for (const w of [-.32,0,.32]) {
          assert.ok(!worn(x+dx+u,z+dz+w))
        }
        v.sub(plot.origin).applyAxisAngle(up,-plot.yaw)
        if (type==='church') assert.ok(v.z<4.8 || Math.abs(v.x)>1.3)
        if (type==='saebol') assert.ok(v.x>0 || Math.abs(v.z+5.125)>1.12 || v.x< -12)
        if (type==='west') assert.ok(v.x<0 || Math.abs(v.z-2.76)>1.1)
        if (type==='south') assert.ok(v.x< -8.79 || v.x>5.95 || v.z>9.46)
        if (type==='brekka') assert.ok(Math.abs(v.z-2.3)>1.38)
        // Checking the centre alone misses floating blades on the downhill side.
        for (let j=0; j<points.count; ++j) {
          v.fromBufferAttribute(points,j).applyMatrix4(pose)
          const above = v.y-land.height(v.x,v.z)
          assert.ok(points.getY(j)<0 ? above<0 : above<.35)
        }
      }
    }
  }
})

test('one near grass batch per garden shares the farm clock and retires beyond the fade', () => {
  const kit = new FarmKit(()=>0,'rain')
  for (const type of plots) gardenGrass(kit.world,type)
  const group = kit.finish(), camera = new T.PerspectiveCamera()
  group.updateMatrixWorld()
  const batches = group.children.filter(o=>o instanceof T.LOD)
  assert.equal(batches.length,plots.length)
  const materials = new Set<T.Material>()
  for (const lod of batches) {
    const mesh = lod.children[0]
    assert.ok(mesh instanceof T.InstancedMesh && mesh.material instanceof T.MeshLambertMaterial)
    assert.equal(mesh.material.userData.castShadow,false)
    assert.ok(mesh.count*mesh.geometry.index!.count/3<10000)
    materials.add(mesh.material)
    for (const distance of [15,lod.levels[1].distance+1,15]) {
      camera.position.copy(lod.position)
      camera.position.z += distance
      camera.updateMatrixWorld()
      lod.update(camera)
      assert.equal(mesh.visible,distance===15)
    }
    mesh.computeBoundingBox()
    const radius = mesh.boundingBox!.getBoundingSphere(new T.Sphere()).radius
    assert.ok(lod.levels[1].distance-radius<=70)
    assert.ok(lod.levels[1].distance*(1-lod.levels[1].hysteresis)-radius>56)
  }
  assert.equal(materials.size,1)
  const shader = {...T.ShaderLib.lambert, uniforms:{...T.ShaderLib.lambert.uniforms}}
  const [material] = materials
  material.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer)
  assert.equal(shader.uniforms.gardenTime,kit.time)
})
