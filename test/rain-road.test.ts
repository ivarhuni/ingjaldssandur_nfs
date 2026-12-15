import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshStandardMaterial, ShaderLib, Uniform, type WebGLRenderer } from 'three'
import { road624 } from '../src/road-624'
import { RoadLights } from '../src/road-reflections'
import { roadSurface } from '../src/road-surface'
import { skyDirection } from '../src/sky'
import { tracks } from '../src/tracks'

function compile(material: MeshStandardMaterial) {
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as WebGLRenderer)
  return shader
}

test('rain uses the road clock, key direction and existing samples on every surface', () => {
  const keys = new Map<string,string>()
  const time = new Uniform(0), countdown = new Uniform(3)
  const courses = tracks
  for (const track of [...courses, road624]) {
    for (const lights of [undefined, new RoadLights()]) {
      const dry = roadSurface(track,countdown,'aurora',lights)
      const wet = roadSurface(track,countdown,'rain',lights,time)
      const before = compile(dry.material), after = compile(wet.material)
      assert.equal(before.uniforms.rainTime,undefined)
      assert.equal(before.uniforms.rainKey,undefined)
      assert.equal(after.uniforms.rainTime,time)
      assert.equal(after.uniforms.signalCount,countdown)
      assert.ok(after.uniforms.rainKey.value.equals(skyDirection(track,'rain')))
      assert.equal(after.uniforms.carRear?.value,lights?.rear)
      assert.equal(after.uniforms.carJet?.value,lights?.jet)
      assert.equal(after.vertexShader,before.vertexShader)
      const samples = (s: string) => s.match(/\btexture\w*\s*\(/g)?.length
      assert.equal(samples(after.fragmentShader),samples(before.fragmentShader))
      assert.deepEqual(wet.geometry.index?.array,dry.geometry.index?.array)
      for (const { material, geometry } of [wet,dry]) {
        const key = material.customProgramCacheKey()
        const fragment=material===wet.material?after.fragmentShader:before.fragmentShader
        if(keys.has(key)) assert.equal(keys.get(key),fragment,'different programs under '+key)
        keys.set(key,fragment)
        geometry.dispose()
        material.map?.dispose()
        material.dispose()
      }
    }
  }
  // Three surface programs × two lighting modes × dry/rain.
  assert.equal(keys.size,12)
})
