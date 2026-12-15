import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { brekkaYard } from '../src/brekka-yard'
import { parcels } from '../src/farm-parcels'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { applySeason } from '../src/season'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { makeWorld } from '../src/world'

const brekka = tracks.find(t=>t.id==='brekka')!

test('High shares the terrain stones in the Brekka yard and wets the ruts only for rain',()=>{
  try {
    for (const [quality,light] of [['high','rain'],['high','day'],['medium','rain']] as const) {
      activateGraphics({ quality })
      const world=makeWorld(brekka,light)
      const pad = world.getObjectByName('Brekka | yard gravel and footings')
      const land = world.getObjectByName('ÍslandsDEM | valley floor and basalt plateaus')
      assert.ok(pad instanceof T.Mesh && land instanceof T.Mesh)
      assert.equal(pad.material.defines.YARD_DETAIL,quality==='high')
      assert.equal(pad.material.defines.WET_YARD,quality==='high' && light==='rain')
      assert.equal(pad.material.uniforms.chips?.value,quality==='high' ? land.material.uniforms.flakes.value : undefined)
    }
  } finally { activateGraphics({quality:'low'}) }
})

for (const track of [brekka,road624]) {
  test(track.id+' has one grounded Brekka lawn with a clear entrance and seasonal flowers', ()=>{
    const land = terrainFor(track)
    const world = makeWorld(track,'day')
    const [,lat,lon,bearing] = parcels.find(p=>p[0]==='brekka')!
    const origin = new T.Vector3((lon-track.lon)*45400,0,(track.lat-lat)*111500)
    const up = new T.Vector3(0,1,0), pose = new T.Matrix4(), point = new T.Vector3()
    world.updateMatrixWorld()
    const plots = world.getObjectsByProperty('name','Brekka | short pasture')
    assert.equal(plots.length,1)
    const mesh = plots[0]
    assert.ok(mesh instanceof T.InstancedMesh && mesh.material instanceof T.MeshLambertMaterial)
    assert.ok(mesh.count*mesh.geometry.index!.count/3<17020)
    assert.equal(mesh.material.userData.castShadow,false)
    const patches = mesh.geometry.getAttribute('printIndex')
    const totals = [0,0,0,0]
    for (let i=0; i<mesh.count; i++) {
      totals[patches.getX(i)]++
      mesh.getMatrixAt(i,pose)
      pose.premultiply(mesh.matrixWorld)
      point.setFromMatrixPosition(pose)
      assert.ok(!land.inYard(point.x,point.z) && !land.wet(point.x,point.z))
      // Check both ends as well as the centre of the base, including
      // any grade break cutting across it between the sampled points.
      for (let j=0; j<=16; j++) {
        point.set(j/16-.5,0,0).applyMatrix4(pose)
        assert.ok(point.y<=land.height(point.x,point.z))
        assert.ok(land.nearbyRoad(point.x,point.z)>track.width/2+3)
        point.sub(origin).applyAxisAngle(up,(bearing-180)*Math.PI/180)
        assert.ok(point.x< -6.6 || point.x> -3 || Math.abs(point.z-2.3)>1.3)
      }
    }
    assert.ok(totals.every(n=>n>0))
    assert.ok(totals[2]+totals[3]<mesh.count*.18)

    const lod = mesh.parent
    assert.ok(lod instanceof T.LOD)
    const camera = new T.PerspectiveCamera()
    for (const range of [18,140,18]) {
      camera.position.copy(lod.position)
      camera.position.z+=range
      camera.updateMatrixWorld()
      lod.update(camera)
      assert.equal(mesh.visible,range===18)
    }

    const yard = world.getObjectByName('Brekka | yard gravel and footings')
    const terrain = world.getObjectByName('ÍslandsDEM | valley floor and basalt plateaus')
    assert.ok(yard instanceof T.Mesh && terrain instanceof T.Mesh)
    assert.equal(yard.material.uniforms.grain.value,terrain.material.uniforms.noiseMap.value)
    assert.equal(yard.material.uniforms.stems.value,terrain.material.uniforms.stems.value)
    const pad = yard.geometry.getAttribute('position'), index = yard.geometry.index!
    const centre = new T.Vector3()
    for (let i=0; i<index.count; i+=3) {
      centre.set(0,0,0)
      for (let j=0; j<3; j++) centre.add(point.fromBufferAttribute(pad,index.getX(i+j)))
      centre.multiplyScalar(1/3).applyMatrix4(yard.matrixWorld)
      assert.ok(Math.abs(land.height(centre.x,centre.z)-centre.y)<.001)
    }

    const surfaces:T.Material[] = [mesh.material,yard.material]
    for (const winter of [false,true]) {
      applySeason(world,'day',winter)
      for (const material of surfaces) {
        const base=material instanceof T.ShaderMaterial ? material : T.ShaderLib.lambert
        const shader={vertexShader:base.vertexShader,fragmentShader:base.fragmentShader,
          uniforms:{...base.uniforms}} as T.WebGLProgramParametersWithUniforms
        material.onBeforeCompile(shader,{} as T.WebGLRenderer)
        assert.equal(shader.defines?.WINTER,winter ? 1 : undefined)
        if (material===mesh.material) {
          assert.equal(shader.uniforms.windTime,land.time)
          assert.match(shader.vertexShader,/#ifdef WINTER\s+panel = mod\(panel,2\.\)/)
        }
      }
    }
  })
}

test('the bank in front of the old Brekka sheds carries low grass in the existing lawn draw', () => {
  const world=brekkaYard(brekka,'day')
  world.updateMatrixWorld(true)
  const mesh=world.getObjectByName('Brekka | short pasture')
  assert.ok(mesh instanceof T.InstancedMesh)
  const [,lat,lon,bearing,,,,dx=0,dz=0]=parcels.find(p=>p[0]==='garage')!
  const origin=new T.Vector3((lon-brekka.lon)*45400,0,(brekka.lat-lat)*111500)
  const up=new T.Vector3(0,1,0), pose=new T.Matrix4(), point=new T.Vector3()
  const zones=new Set<number>()
  for (let i=0; i<mesh.count; i++) {
    mesh.getMatrixAt(i,pose)
    point.setFromMatrixPosition(pose).applyMatrix4(mesh.matrixWorld).sub(origin)
      .applyAxisAngle(up,(bearing-180)*Math.PI/180)
    const u=point.x-dx, v=point.z-dz
    if (u<10 || u>16 || v<17 || v>=27) continue
    zones.add(Math.floor((v-17)/2))
    assert.ok(pose.elements[5]<.6)
    assert.ok(mesh.geometry.getAttribute('printIndex').getX(i)<2)
  }
  assert.equal(zones.size,5)
})
