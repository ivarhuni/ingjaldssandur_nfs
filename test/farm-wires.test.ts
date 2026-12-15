import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { farmWires } from '../src/farm-wires'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('both conductors stay attached across differently sloped and oriented poles', () => {
  const kit = new FarmKit(() => 0,'day')
  const a = kit.world.at(-5,12,50,.72), b = kit.world.at(19,8,18,.41)
  const mesh = farmWires([[a,b]])
  const { position, wire } = mesh.geometry.attributes
  const steps = position.count/4 - 1
  assert.ok(steps >= 6 && steps % 2 === 0)
  assert.ok(mesh.geometry.index && mesh.geometry.index.count/3 <= 48)
  for (const side of [-1,1]) {
    const first = side === -1 ? 0 : position.count/2
    const start = a.point(side,7.88,0), end = b.point(side,7.88,0)
    for (let i = 0; i <= steps; i++) {
      const t = i/steps
      const centre = start.clone().lerp(end,t)
      centre.y -= 4*1.24*t*(1-t)
      for (let edge = 0; edge < 2; edge++) {
        const k = first + i*2 + edge
        assert.ok(centre.distanceTo(new T.Vector3().fromBufferAttribute(position,k)) < 1e-5)
        assert.equal(wire.getW(k), edge === 0 ? -1 : 1)
      }
    }
  }
  const depth = mesh.customDepthMaterial
  assert.ok(mesh.castShadow && depth instanceof T.MeshDepthMaterial)
  let released = false
  depth.addEventListener('dispose', () => released = true)
  mesh.geometry.dispose()
  mesh.material.dispose()
  assert.ok(released)
})

test('the two spans at a bend share an unbroken edge on each insulator', () => {
  const world = new FarmKit(() => 0,'day').world
  const start = world.at(0,8,72,.4), bend = world.at(-12,6,38,.2)
  const mesh = farmWires([[start,bend],[bend,world]])
  const { position, wire } = mesh.geometry.attributes
  assert.ok(wire instanceof T.BufferAttribute)
  const strand = position.count/4
  for (const side of [0,1]) for (const edge of [0,1]) {
    const a = (side+1)*strand-2+edge, b = (side+2)*strand+edge
    assert.ok(new T.Vector3().fromBufferAttribute(position,a).equals(new T.Vector3().fromBufferAttribute(position,b)))
    assert.ok(new T.Vector4().fromBufferAttribute(wire,a).equals(new T.Vector4().fromBufferAttribute(wire,b)))
  }
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('Sæból uses one depth-tested wire batch and leaves no solid box duplicates', () => {
  const farms = makeScenery(tracks.find(t => t.id === 'saebol')!, 'day')
  const wires = farms.children.filter(o => o.name === 'Farms · wires')
  assert.equal(wires.length,1)
  const mesh = wires[0]
  assert.ok(mesh instanceof T.Mesh)
  assert.ok(mesh.material.transparent && mesh.material.depthTest && mesh.material.forceSinglePass)
  assert.equal(mesh.material.depthWrite,false)
  const boxes = farms.getObjectByName('Farms · box')
  assert.ok(boxes instanceof T.InstancedMesh)
  const color = new T.Color(), transform = new T.Matrix4(), scale = new T.Vector3()
  for (let i = 0; i < boxes.count; i++) {
    boxes.getColorAt(i,color)
    if (color.getHex() !== 0x292e31) continue
    boxes.getMatrixAt(i,transform)
    scale.setFromMatrixScale(transform)
    assert.ok(Math.abs(scale.x-.042) > 1e-5 || Math.abs(scale.z-.042) > 1e-5)
  }
})

test('Brekka keeps one short service run beyond the sheds, clear of the start and the road', () => {
  const track = tracks.find(t => t.id === 'brekka')!
  const farms = makeScenery(track,'day')
  const land = terrainFor(track)
  const wires = farms.getObjectsByProperty('name','Farms · wires')
  assert.equal(wires.length,1)
  const mesh = wires[0]
  assert.ok(mesh instanceof T.Mesh)
  const pos = mesh.geometry.attributes.position
  const poles = farms.getObjectByName('Farms · drum')
  assert.ok(poles instanceof T.InstancedMesh)
  const matrix = new T.Matrix4(), color = new T.Color()
  const heads: T.Vector3[] = []
  for (let i = 0; i < poles.count; i++) {
    poles.getColorAt(i,color)
    if (color.getHex() !== 0x766552) continue
    poles.getMatrixAt(i,matrix)
    const scale = new T.Vector3().setFromMatrixScale(matrix)
    if (scale.y < 6) continue
    const p = new T.Vector3().setFromMatrixPosition(matrix)
    const ground = land.height(p.x,p.z)
    assert.ok(p.y-scale.y/2 < ground && p.y+scale.y/2 > ground+7.88)
    assert.ok(scale.x <= .2 && scale.z <= .2)
    heads.push(p.setY(ground+7.88))
  }
  assert.equal(heads.length,3)
  const strand = pos.count / 4
  for (let i = 0; i < pos.count; i += 2) {
    const p = new T.Vector3().fromBufferAttribute(pos,i)
    assert.ok(p.x > 50 && p.z < -20)
    assert.ok(land.distance(p.x,p.z) > 45)
    assert.ok(p.y > land.height(p.x,p.z) + 5)
    if (i % strand === 0 || (i+2) % strand === 0)
      assert.ok(heads.some(h => Math.abs(h.distanceTo(p)-1) < 1e-4))
  }
})

test('wire coverage tracks the active render viewport as resolution changes', () => {
  const world = new FarmKit(() => 0,'day').world
  const mesh = farmWires([[world,world.at(0,0,39)]])
  const viewport = new T.Vector4()
  const renderer = {
    getCurrentViewport: (target: T.Vector4) => target.copy(viewport),
  } as T.WebGLRenderer
  const shader = { ...T.ShaderLib.basic, uniforms:{} } as Parameters<T.Material['onBeforeCompile']>[0]
  mesh.material.onBeforeCompile(shader,renderer)
  const depth = { ...T.ShaderLib.depth, uniforms:{} } as Parameters<T.Material['onBeforeCompile']>[0]
  mesh.customDepthMaterial!.onBeforeCompile(depth,renderer)
  assert.match(shader.vertexShader,/float radius = 0\.007 /)
  assert.match(depth.vertexShader,/0\.007\*wire\.w/)
  assert.match(shader.vertexShader,/smoothstep\(45\., 160\., length\(mvPosition.xyz\)\)/)
  assert.match(shader.fragmentShader,/diffuseColor.a \*= footprint.w/)
  for (const height of [540,1080,811]) {
    viewport.set(0,0,Math.floor(height*16/9),height)
    mesh.onBeforeRender(renderer,new T.Scene(),new T.PerspectiveCamera(),mesh.geometry,mesh.material,new T.Group())
    assert.equal(shader.uniforms.viewHeight.value,height)
  }
  mesh.geometry.dispose()
  mesh.material.dispose()
})
