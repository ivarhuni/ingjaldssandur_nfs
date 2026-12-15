import assert from 'node:assert/strict'
import test from 'node:test'
import { LOD, Mesh, Raycaster, ShaderLib, Vector3, type MeshLambertMaterial, type WebGLRenderer } from 'three'
import { brekkaBarn, finishBrekkaBarn } from '../src/brekka-barn'
import { dwelling } from '../src/farm-buildings'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { activateGraphics, type Tier } from '../src/graphics'
import { applySeason } from '../src/season'
import { Shadows } from '../src/shadows'

test.afterEach(() => activateGraphics({quality:'low'}))

function farm(shader: Tier) {
  activateGraphics({quality:'medium',graphics:{shader}})
  const kit = new FarmKit(() => 0,'aurora')
  dwelling(kit.world.at(-35,2,20),'brekka',7.1,13.6)
  const bearing = parcels.find(([part]) => part === 'garage')![3]
  for (const [part,,,yaw,w,d,,x=0,z=0] of parcels) {
    if (part !== 'garage' && part !== 'sheepFront' && part !== 'sheepBack') continue
    brekkaBarn(kit.world.at(0,0,0,(bearing-yaw)*Math.PI/180).at(x,0,z),part,w,d)
  }
  finishBrekkaBarn(kit)
  const group = kit.finish()
  group.updateMatrixWorld()
  Shadows.prepare(group)
  const house = group.getObjectByName('Brekka · white cladding, green hip and glazing')
  const shed = group.getObjectByName('Brekka · fjárhús')
  assert.ok(house instanceof Mesh && shed instanceof Mesh)
  return {house,shed,group}
}

function panels(mesh: Mesh, kind: number) {
  const {position,normal,finish} = mesh.geometry.attributes
  const result = []
  for (let i=0; i<position.count; i+=4) {
    if (finish.getX(i) !== kind) continue
    const centre = new Vector3().fromBufferAttribute(position,i)
      .lerp(new Vector3().fromBufferAttribute(position,i+2),.5)
    const n = new Vector3().fromBufferAttribute(normal,i)
    result.push({centre,n,lit:finish.getY(i),style:finish.getW(i)})
  }
  return result
}

test('High shares the Brekka skyline within a farm and keeps shadows on the solid models', () => {
  const {house,shed,group} = farm('high')
  assert.equal(house.material.map,shed.material.map)
  assert.notEqual(house.material.map,farm('high').house.material.map)
  assert.equal(house.material.customProgramCacheKey(),shed.material.customProgramCacheKey())
  assert.equal(group.children.filter(child => child instanceof LOD).length,2)
  for (const mesh of [house,shed]) {
    assert.equal(mesh.castShadow,false)
    assert.equal(mesh.receiveShadow,true)
  }
  for (const shape of ['box','gable','hip']) {
    assert.equal(group.getObjectByName('Farms · '+shape)?.castShadow,true)
  }
  for (const tier of ['low','medium'] as const) {
    const ordinary = farm(tier)
    assert.notEqual(ordinary.shed.material.map,ordinary.house.material.map)
    assert.equal(ordinary.shed.material.map.image.data.length,128*128)
    assert.notEqual(ordinary.house.material.customProgramCacheKey(),house.material.customProgramCacheKey())
    assert.equal(panels(ordinary.house,9).length,0)
    assert.equal(panels(ordinary.shed,8).length,0)
    assert.ok(panels(ordinary.shed,2).every(p => p.style === 1))
  }
})

test('enamel and pier shading leave the windows and door lights visible from every side', () => {
  const {house,shed} = farm('high')
  assert.equal(panels(house,9).length,2)
  assert.equal(panels(shed,8).length,3)
  assert.equal(panels(shed,6).length,9)
  assert.ok(house.geometry.index.count/3 <= 320 && shed.geometry.index.count/3 <= 200)
  for (const mesh of [house,shed]) {
    const panes = panels(mesh,2)
    assert.equal(panes.length,mesh === house ? 26 : 7)
    for (const {centre,n,lit,style} of panes) {
      if (mesh === shed) {
        assert.equal(lit,0)
        assert.equal(style,3)
      }
      const ray = new Raycaster(centre.clone().addScaledVector(n,1),n.clone().negate())
      const hit = ray.intersectObject(mesh)[0]
      assert.ok(hit && hit.point.distanceTo(centre)<.0001)
    }
  }
})

test('the house and three barn roofs share the same snow treatment and keep the same grain atlas', () => {
  const {house,shed,group} = farm('high')
  const atlas = house.material.map
  applySeason(group,'aurora',true)
  for (const mesh of [house,shed]) {
    const material = mesh.material as MeshLambertMaterial
    const shader = {...ShaderLib.lambert,uniforms:{}} as Parameters<MeshLambertMaterial['onBeforeCompile']>[0]
    material.onBeforeCompile(shader,{} as WebGLRenderer)
    assert.equal(shader.defines?.WINTER,1)
    assert.match(shader.fragmentShader,/float settled =/)
    assert.equal(material.map,atlas)
  }
  assert.equal(house.material.customProgramCacheKey(),shed.material.customProgramCacheKey())
})
