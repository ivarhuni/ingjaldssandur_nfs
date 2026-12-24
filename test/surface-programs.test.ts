import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { readProfile } from '../src/profile'
import { roadSurface } from '../src/road-surface'
import { road624 } from '../src/road-624'
import { Shadows } from '../src/shadows'
import { makeWorld } from '../src/world'

test('the ground and water prepared before planting are the surfaces drawn in the finished scene', () => {
  const surfaces = new Map<T.Mesh,T.Material>()
  let calls = 0
  const world = makeWorld(road624, 'day', undefined, root => {
    ++calls
    root.traverse(mesh => {
      if (mesh instanceof T.Group) return
      assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.Material)
      surfaces.set(mesh,mesh.material)
    })
  })
  assert.equal(calls,1)
  // The ground, the rivers, the sea of the bay and the dark lid over its deep.
  assert.equal(new Set(surfaces.values()).size,4)
  assert.ok(world.children.length > surfaces.size)
  const drawn = new Set<T.Object3D>()
  world.traverse(o => drawn.add(o))
  for (const [mesh, material] of surfaces) {
    assert.ok(drawn.has(mesh))
    assert.equal(mesh.material,material)
  }
})

test('preparing the road early preserves its shadow program and sets up later casters once', () => {
  const scene = new T.Scene()
  const key = new T.DirectionalLight()
  scene.add(key)
  const renderer = {shadowMap:{}} as T.WebGLRenderer
  new Shadows(renderer,scene,readProfile(null))
  assert.ok(renderer.shadowMap.enabled && key.castShadow)
  const pavement = roadSurface(road624,new T.Uniform(3),'rain')
  Shadows.prepare(pavement)
  const { material } = pavement
  const early = material.customProgramCacheKey()
  const hook = material.onBeforeCompile
  const fence = new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({map:new T.Texture()}))
  scene.add(pavement,fence)
  Shadows.prepare(scene)
  assert.equal(pavement.parent,scene)
  assert.ok(pavement.receiveShadow && !pavement.castShadow)
  assert.equal(material.customProgramCacheKey(),early)
  assert.equal(material.onBeforeCompile,hook)
  assert.ok(fence.castShadow && fence.customDepthMaterial instanceof T.MeshDepthMaterial)
  const depth = fence.customDepthMaterial
  Shadows.prepare(scene)
  assert.equal(fence.customDepthMaterial,depth)
})
