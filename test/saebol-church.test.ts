import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { saebolChurch } from '../src/saebol-church'
import type { SkyLight } from '../src/sky'

function site(light: SkyLight = 'day') {
  const kit = new FarmKit(() => 0,light)
  const [, , , bearing, width, depth] = parcels.find(parcel => parcel[0] === 'church')!
  const p = kit.world.at(58,12,-17,(180-bearing)*Math.PI/180)
  saebolChurch(p)
  const root = kit.finish()
  root.updateMatrixWorld()
  function hit(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    const direction = p.point(dx,dy,dz).sub(p.origin).normalize()
    const ray = new T.Raycaster(p.point(x,y,z),direction)
    return ray.intersectObject(root)[0]?.distance
  }
  return {root,hit,width,depth}
}

function near(value: number, expected: number) {
  assert.ok(Math.abs(value-expected)<.003,`expected ${expected}, got ${value}`)
}

test('three inset bays in each long wall, a fanlight and roundel in the front, and a blind rear gable', () => {
  const {hit,width,depth} = site()
  for (const s of [-1,1]) {
    const side = (z: number, y: number) => hit(s*(1+width/2),y,z,-s,0,0)
    for (const z of [-2.3,0,2.3]) {
      near(side(z+.034,2.1),1.096)
      near(side(z+.45,2.1),1)
      near(side(z+.24,2.67),1)
    }
    near(hit(s*2.14,1.88,depth/2+1,0,0,-1),1.096)
  }
  for (const [x,y] of [[.13,4.75],[.25,3.43]]) {
    near(hit(x,y,depth/2+1,0,0,-1),1.096)
    near(hit(x,y,-depth/2-1,0,0,1),1)
  }
  for (const x of [-.37,.37]) for (const y of [.97,1.69,2.41])
    near(hit(x,y,depth/2+1,0,0,-1),1.063)
})

test('the gable cross has four open quadrants and a solid ring, and the paired treads clear grade', () => {
  const {hit,depth} = site()
  for (const x of [-1,1]) for (const y of [-1,1]) {
    assert.equal(hit(x*.22,8+y*.19,depth/2+1,0,0,-1),undefined)
    near(hit(x*.34,8+y*.35,depth/2+1,0,0,-1),.867)
  }
  near(hit(.09,8.61,depth/2+1,0,0,-1),.83)
  near(hit(.57,8,depth/2+1,0,0,-1),.823)
  near(hit(0,1,depth/2+.75,0,-1,0),.691)
  near(hit(0,1,depth/2+1.41,0,-1,0),.87)
})

test('one opaque shell handles every lighting preset with filtered grain and no per-window lights', () => {
  for (const sky of ['day','sunset','rain','aurora'] as const) {
    const {root} = site(sky)
    const shell = root.getObjectByName('Sæbólskirkja · concrete and glazing')
    assert.ok(shell instanceof T.Mesh && shell.material instanceof T.MeshLambertMaterial)
    assert.equal(shell.material.transparent,false)
    assert.ok(shell.material.map?.generateMipmaps)
    const shader = {...T.ShaderLib.lambert, uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
    shell.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.equal(shader.uniforms.rain.value,Number(sky==='rain'))
    assert.equal(shader.uniforms.interior.value>0,sky!=='day')
    let triangles = 0
    root.traverse(node => {
      assert.ok(!(node instanceof T.Light))
      if (!(node instanceof T.Mesh)) return
      const g = node.geometry
      triangles += (g.index?.count ?? g.attributes.position.count)/3 * (node instanceof T.InstancedMesh ? node.count : 1)
    })
    assert.ok(root.children.length<=4 && triangles<3800)
    const g = shell.geometry
    const n = new T.Vector3()
    for (let i=0; i<g.attributes.position.count; i++) {
      assert.ok(Number.isFinite(n.fromBufferAttribute(g.attributes.position,i).lengthSq()))
      near(n.fromBufferAttribute(g.attributes.normal,i).length(),1)
    }
  }
})
