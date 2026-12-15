import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { onAirfieldRoad } from '../src/airfield-fields'
import { bankGrass } from '../src/bank-grass'
import { activateGraphics } from '../src/graphics'
import { makeScenery } from '../src/scenery'
import { applySeason } from '../src/season'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('High fescue has distinct padded crowns and grounded pockets beyond the cut', t => {
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const track=tracks.find(t=>t.id==='villingadalur')!
  const land=terrainFor(track), grass=bankGrass(land,land.time,'day')
  const matrix=new T.Matrix4()
  let outer=0
  for (const patch of grass) {
    patch.updateMatrixWorld()
    const mesh=patch.levels[0].object
    assert.ok(mesh instanceof T.InstancedMesh)
    assert.equal(mesh.geometry.index!.count,12)
    for (let i=0; i<mesh.count; i++) {
      mesh.getMatrixAt(i,matrix)
      const [dx,dy,dz,,,h,,,,bend,,,x,y,z]=matrix.premultiply(mesh.matrixWorld).elements
      assert.ok(h>0 && h<.9)
      assert.ok(!land.wet(x,z) && !land.inYard(x,z))
      assert.ok(land.nearbyRoad(x,z)>track.width/2+6.9)
      // Both ends and the independent central root sit 6 cm under the slope.
      for (const u of [-.5,0,.5]) {
        const foot = y + u*dy + (1-2*Math.abs(u))*bend
        assert.ok(Math.abs(land.height(x+dx*u,z+dz*u)-foot-.06)<.001)
      }
      if (outer<=50 && land.distance(x,z)>100) outer++
    }
  }
  assert.ok(outer>50)
  const first=grass[0].levels[0].object
  assert.ok(first instanceof T.InstancedMesh && first.material.map instanceof T.DataTexture)
  const {width,height,data}=first.material.map.image
  const profiles=new Set<string>()
  for (let i=0; i<4; i++) {
    const tops = new Array<number>(width/4).fill(0)
    for (let y=0; y<height; y++) for (let x=0; x<tops.length; x++) {
      if (data[4*(y*width+i*tops.length+x)+3]>0) tops[x]=y+1
    }
    assert.ok(tops.slice(0,5).every(v=>!v) && tops.slice(-5).every(v=>!v))
    assert.ok(Math.max(...tops) > height*.46)
    profiles.add(tops.join(','))
  }
  assert.equal(profiles.size,4)
})

test('daylight shading belongs only to the High summer bank grass program', t => {
  t.after(()=>activateGraphics({quality:'low'}))
  const land=terrainFor(tracks.find(t=>t.id==='astun')!)
  function sample(light: Parameters<typeof bankGrass>[2], winter=false, model:'high'|'medium'='high') {
    activateGraphics({quality:'high',graphics:{model}})
    const patch=bankGrass(land,land.time,light)[0]
    const mesh=patch.levels[0].object
    assert.ok(mesh instanceof T.InstancedMesh && mesh.material instanceof T.MeshBasicMaterial)
    if (winter) applySeason(new T.Group().add(patch),light,true)
    const shader={...T.ShaderLib.basic,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    return {key:mesh.material.customProgramCacheKey(),shader,instances:mesh.instanceMatrix.array}
  }
  const day=sample('day'), wet=sample('rain'), snow=sample('day',true)
  assert.equal(day.shader.defines?.DAY_FESCUE,true)
  assert.equal(wet.shader.defines?.WET_FESCUE,true)
  assert.equal(snow.shader.defines?.WINTER,1)
  assert.match(snow.shader.vertexShader,/defined\(DAY_FESCUE\) && !defined\(WINTER\)/)
  assert.notEqual(snow.key,day.key)
  assert.deepEqual(day.instances,wet.instances)
  for (const other of [wet,sample('sunset'),sample('aurora'),sample('day',false,'medium')]) {
    assert.notEqual(other.key,day.key)
    assert.equal(other.shader.defines?.DAY_FESCUE,false)
  }
})

for (const track of tracks.filter(t => t.id === 'saebol' || t.id === 'hraun')) {
  test(track.name+' bank grass follows the cut and clears the hayfield', () => {
    const land = terrainFor(track)
    const grass = bankGrass(land,land.time,'day')
    const farms = makeScenery(track,'day')
    const bales: T.Vector3[] = []
    const matrix = new T.Matrix4()
    farms.updateMatrixWorld()
    farms.traverse(mesh => {
      if (!(mesh instanceof T.InstancedMesh) || mesh.name !== 'Farms · bales') return
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i,matrix)
        bales.push(new T.Vector3().setFromMatrixPosition(matrix.premultiply(mesh.matrixWorld)))
      }
    })
    assert.ok(bales.length > 0)
    const home = track.at(track.length-25)
    let clumps = 0, uphill = 0
    const buffers = new Set<ArrayBufferLike>()
    for (const patch of grass) {
      patch.updateMatrixWorld()
      const mesh = patch.levels[0].object
      assert.ok(mesh instanceof T.InstancedMesh)
      assert.equal(mesh.material.userData.castShadow,false)
      assert.ok(mesh.instanceColor)
      for (const attribute of [mesh.instanceColor, mesh.instanceMatrix]) {
        assert.equal(attribute.count, mesh.count)
        assert.equal(attribute.array.byteLength, attribute.array.buffer.byteLength)
        assert.ok(!buffers.has(attribute.array.buffer))
        buffers.add(attribute.array.buffer)
      }
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i,matrix)
        const [dx,dy,dz,,,h,,,,,,,x,y,z] = matrix.premultiply(mesh.matrixWorld).elements
        assert.ok(h > 0 && h < .9)
        assert.ok(land.nearbyRiver(x,z) >= 15 && land.stripOffset(x,z) >= 9)
        assert.ok(!land.wet(x,z) && z-land.shoreline(x) > 35)
        for (let j = -4; j <= 4; j++) {
          const u = j/8, px = x+u*dx, pz = z+u*dz
          const depth = land.height(px,pz) - (y+u*dy)
          assert.ok(depth >= 0 && depth < .16)
          assert.ok(land.nearbyRoad(px,pz) > track.width/2+5.3)
          assert.ok(!land.inYard(px,pz) && !onAirfieldRoad(land.runway,px,pz))
          assert.ok(bales.every(p => (p.x-px)**2 + (p.z-pz)**2 > 1.4**2))
        }
        clumps++
        const offset = new T.Vector3(x,y,z).sub(home.position)
        if (Math.abs(offset.dot(home.forward)) < 22 && offset.dot(home.right) > track.width/2 + 5) uphill++
      }
    }
    assert.ok(clumps > 250)
    if (track.id === 'saebol') assert.ok(uphill > 50)

    const camera = new T.PerspectiveCamera(69,16/9,.16,6400)
    const frustum = new T.Frustum()
    for (let d = 0; d < track.length; d += 12) {
      const frame = track.at(d)
      camera.position.copy(frame.position).addScaledVector(frame.forward,-7)
      camera.position.y += 2.6
      camera.lookAt(track.at(d+12).position)
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      let draws = 0, triangles = 0
      for (const patch of grass) {
        patch.update(camera)
        const mesh = patch.levels[0].object as T.InstancedMesh
        if (!mesh.visible || !frustum.intersectsObject(mesh)) continue
        draws++
        triangles += mesh.count * mesh.geometry.index!.count / 3
      }
      assert.ok(draws <= 4 && triangles < 3500)
    }
  })
}
