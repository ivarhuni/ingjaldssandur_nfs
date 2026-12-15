import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { makeSheep } from '../src/farm-sheep'
import { trot } from '../src/story-world-flock'

function sample() {
  const height = (x:number,z:number) => 9 + .125*x - .06*z
  const time = new T.Uniform(0)
  const kit = new FarmKit(height,'day',time)
  const flock = [
    {p:kit.world.ground(-9.5,17.2,.89),black:false},
    {p:kit.world.ground(7,-21.6,-1.32),black:true},
    {p:kit.world.ground(-12.5,15.6,2.32),black:false},
  ]
  const mesh = makeSheep(flock,'day',time)
  assert.ok(mesh instanceof T.InstancedMesh)
  return {mesh,flock,time,height}
}

test('the flock fits in one opaque, cullable draw with a mipmapped fleece', () => {
  const {mesh,flock} = sample()
  assert.equal(mesh.count,flock.length)
  assert.equal(mesh.children.length,0)
  assert.ok(mesh.material instanceof T.MeshLambertMaterial && !mesh.material.transparent)
  assert.ok(mesh.material.map instanceof T.DataTexture && mesh.material.map.generateMipmaps)
  assert.ok(mesh.frustumCulled && mesh.boundingSphere)
  const {index,attributes,groups} = mesh.geometry
  assert.equal(groups.length,0)
  assert.ok(index && index.count / 3 < 550)
  assert.equal(attributes.normal.count,attributes.position.count)
  assert.ok(attributes.normal.array.every(Number.isFinite))
  const pose = new T.Matrix4(), point = new T.Vector3()
  for (let i=0; i<mesh.count; i++) {
    mesh.getMatrixAt(i,pose)
    assert.ok(new T.Vector3().setFromMatrixPosition(pose).distanceTo(flock[i].p.origin)<1e-5)
    for (let j=0; j<attributes.position.count; j++) {
      point.fromBufferAttribute(attributes.position,j).applyMatrix4(pose)
      assert.ok(mesh.boundingSphere.containsPoint(point))
    }
  }
})

test('all four hooves meet the field on a rotated slope and are outside the movable joints', () => {
  const {mesh,height} = sample()
  const {position,part} = mesh.geometry.attributes
  const pose = new T.Matrix4(), point = new T.Vector3()
  for (let i=0; i<mesh.count; i++) {
    const feet = new Set<number>()
    mesh.getMatrixAt(i,pose)
    for (let j=0; j<position.count; j++) {
      if (position.getY(j) >= 0) continue
      assert.equal(part.getX(j),0)
      assert.equal(part.getY(j),0)
      feet.add((position.getX(j)>0 ? 1 : 0) + (position.getZ(j)>0 ? 2 : 0))
      point.fromBufferAttribute(position,j).applyMatrix4(pose)
      const clearance = point.y-height(point.x,point.z)
      assert.ok(clearance <= 0 && clearance > -.08)
    }
    assert.equal(feet.size,4)
  }
})

test('pose and coat follow each animal across sectors and lighting changes', () => {
  const {mesh,flock,time} = sample()
  const alternate = makeSheep(flock.slice().reverse(),'rain',time)
  assert.ok(alternate instanceof T.InstancedMesh)
  const coat = mesh.geometry.getAttribute('coat')
  assert.ok(coat instanceof T.InstancedBufferAttribute)
  assert.equal(coat.count,flock.length)
  const phases = new Set<number>()
  for (const [i,animal] of flock.entries()) {
    phases.add(coat.getX(i))
    assert.equal(coat.getZ(i),Number(animal.black))
    const original = new T.Vector3().fromBufferAttribute(coat,i)
    const reordered = new T.Vector3().fromBufferAttribute(alternate.geometry.getAttribute('coat'),flock.length-i-1)
    assert.deepEqual(original,reordered)
  }
  assert.equal(phases.size,flock.length)
})

test('grazing uses the terrain clock directly and leaves instance buffers static', () => {
  const {mesh,time} = sample()
  assert.ok(mesh.material instanceof T.MeshLambertMaterial)
  const shader = {uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,
    fragmentShader:T.ShaderLib.lambert.fragmentShader} as T.WebGLProgramParametersWithUniforms
  const version = mesh.instanceMatrix.version
  mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  assert.doesNotMatch(shader.vertexShader,/stride|perk|vBand/)
  assert.doesNotMatch(shader.fragmentShader,/vDye|vBand/)
  assert.equal(shader.uniforms.pastureTime,time)
  time.value = 4
  assert.equal(shader.uniforms.pastureTime.value,4)
  assert.match(shader.vertexShader,/pastureTime\s*\*/)
  assert.match(shader.vertexShader,/transformed\s*=\s*sheep/)
  assert.equal(mesh.instanceMatrix.version,version)
})

test('the shadow follows the same grazing clock and releases with the flock', () => {
  const {mesh,time} = sample()
  const shadow = mesh.customDepthMaterial
  assert.ok(shadow instanceof T.MeshDepthMaterial && mesh.material instanceof T.Material)
  const shader = {uniforms:{},vertexShader:T.ShaderLib.depth.vertexShader} as T.WebGLProgramParametersWithUniforms
  shadow.onBeforeCompile(shader,{} as T.WebGLRenderer)
  assert.equal(shader.uniforms.pastureTime,time)
  assert.match(shader.vertexShader,/#define SHEEP_DEPTH/)
  assert.match(shader.vertexShader,/transformed\s*=\s*sheep/)
  let releases = 0
  shadow.addEventListener('dispose',()=>releases++)
  mesh.material.dispose()
  assert.equal(releases,1)
})

test('each blinking eye is a separate patch so its iris never bleeds onto fleece', () => {
  const {mesh} = sample()
  const {part,position} = mesh.geometry.attributes
  const triangles=mesh.geometry.index!
  const sides=new Set<number>()
  for(let i=0;i<triangles.count;i+=3) {
    const indices=[0,1,2].map(j=>triangles.getX(i+j))
    if(!indices.some(k=>part.getY(k)===3))continue
    const side=Math.sign(position.getX(indices[0]))
    sides.add(side)
    for(const k of indices) {
      assert.equal(part.getY(k),3)
      assert.equal(part.getX(k),1)
      assert.equal(part.getZ(k),0)
      assert.equal(Math.sign(position.getX(k)),side)
      assert.ok(Math.abs(position.getY(k)-.804)<=.02601)
      assert.ok(Math.abs(position.getZ(k)-.769)<=.03701)
    }
  }
  assert.deepEqual([...sides].sort(),[-1,1])
})

test('the pen race uses the same perk in both passes and leaves the feeding rig alone', () => {
  const {mesh:feeding,flock,time} = sample()
  const runners = makeSheep(flock,'day',time,true)
  assert.ok(runners instanceof T.InstancedMesh)
  assert.equal(runners.geometry.index!.count,feeding.geometry.index!.count)
  assert.equal(runners.children.length,0)
  for(const mesh of [feeding,runners]) {
    const pen = mesh === runners
    const shadow = mesh.customDepthMaterial!
    assert.ok(mesh.material instanceof T.MeshLambertMaterial)
    const lit = {...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    const depth = {...T.ShaderLib.depth,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    const attention = new T.Uniform(0)
    trot(mesh.material,attention,!pen,pen)
    trot(shadow,attention,!pen,pen)
    mesh.material.onBeforeCompile(lit,{} as T.WebGLRenderer)
    shadow.onBeforeCompile(depth,{} as T.WebGLRenderer)
    for(const vertex of [lit.vertexShader,depth.vertexShader]) {
      assert.match(vertex,/attribute vec4 stride;/)
      assert.match(vertex,/float pace =/)
      if(pen) {
        assert.match(vertex,/float perk = stride.z/)
        assert.match(vertex,/head.y \+= .135\*stride.z/)
        assert.doesNotMatch(vertex,/vec2 bite/)
      } else {
        assert.match(vertex,/vec2 bite/)
        assert.doesNotMatch(vertex,/perk|vBand/)
      }
    }
    if(pen) {
      assert.match(lit.vertexShader,/vDye = stride.w/)
      assert.match(lit.fragmentShader,/float f = dot.*#include <color_fragment>.*vec3 yarn = vDye/s)
    } else assert.doesNotMatch(lit.fragmentShader,/vDye|vBand/)
  }
})
