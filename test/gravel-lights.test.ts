import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshStandardMaterial, ShaderLib, Uniform, type WebGLRenderer } from 'three'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { gravelLightSpill, RoadLights, roadLightReflections } from '../src/road-reflections'
import { roadSurface } from '../src/road-surface'
import { tracks } from '../src/tracks'

function compile(material: MeshStandardMaterial) {
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as WebGLRenderer)
  return shader
}

test('only the airport is paved and the dry valley circuits reuse their gravel light program', () => {
  const keys = new Set<string>()
  const lights = new RoadLights()
  for (const course of [...tracks,road624]) {
    const race = roadSurface(course, new Uniform(0), 'aurora', lights)
    const tour = roadSurface(course, new Uniform(0), 'aurora')
    const lit = compile(race.material), unlit = compile(tour.material)
    const gravel = course.id !== 'airport'
    assert.equal(lit.fragmentShader.includes('#define UNSEALED'),gravel,course.id)
    assert.equal(lit.fragmentShader.includes('#define AIRSTRIP'),!gravel,course.id)
    assert.equal(race.name,gravel?'Compacted gravel':'Rain-polished bitumen')
    assert.equal(lit.fragmentShader.includes(gravelLightSpill), gravel)
    assert.equal(lit.fragmentShader.includes(roadLightReflections), !gravel)
    assert.equal(lit.uniforms.carFront.value, lights.front)
    assert.equal(lit.uniforms.carRear.value, lights.rear)
    assert.equal(lit.uniforms.carJet.value, lights.jet)
    assert.equal(lit.uniforms.carRear.value.length, 4)
    assert.equal(unlit.uniforms.carRear, undefined)
    assert.doesNotMatch(unlit.fragmentShader, /carFront|carRear|carJet/)
    // The gravel effect reuses the surface's existing samples and draw.
    const samples = (source: string) => source.match(/\btexture\w*\s*\(/g)?.length
    assert.equal(samples(lit.fragmentShader), samples(unlit.fragmentShader))
    assert.equal(race.geometry.index?.count, tour.geometry.index?.count)
    for (const { material, geometry } of [tour, race]) {
      const key = material.customProgramCacheKey()
      assert.notEqual(race.material.customProgramCacheKey(),tour.material.customProgramCacheKey())
      keys.add(key)
      geometry.dispose()
      material.map?.dispose()
      material.dispose()
    }
  }
  assert.equal(keys.size,6)
})

test('High gravel attenuates rear lamps with height and brake charge, independently of the exhaust', t => {
  activateGraphics({quality: 'high'})
  t.after(() => activateGraphics({quality: 'low'}))
  const lights = new RoadLights()
  for (const light of ['aurora', 'rain'] as const) {
    const {material, geometry} = roadSurface(road624, new Uniform(0), light, lights, light === 'rain' ? new Uniform(0) : undefined)
    const shader = compile(material)
    const fragment = shader.fragmentShader
    assert.match(fragment, /#define GRAVEL_RELIEF/)
    assert.equal(shader.uniforms.carEmission.value, lights.emission)
    // Dry gravel gets its red pools from the map of all lamps (lamp-field.ts),
    // like the verge and the cars beside it. Low has no such map.
    assert.equal(fragment.match(/rearReturn\(/g)?.length, light === 'rain' ? 2 : 1)
    assert.equal(fragment.includes(gravelLightSpill), false)
    if (light === 'rain') assert.ok(fragment.includes('rearReturn(exposed,height,light.x)'))
    if (light === 'rain') assert.ok(fragment.indexOf('rearReturn(', fragment.indexOf('void main()')) < fragment.indexOf('vec4 jet = carJet[i]'))
    if (light === 'rain') {
      assert.match(fragment, /bodyTint \+= finish\.rgb \* footprint \* pool .*returnView/)
      assert.match(fragment, /colour = colour\.r \* lensTint .*pool/)
      assert.match(fragment, /indirectDiffuse \*= bedVisibility/)
      assert.match(fragment, /indirectSpecular \*= visibility/)
      assert.match(fragment, /lampPair\(lens, lateralRay, longRay, offset \* span, jitter, lensRadius\)/)
    }
    material.map?.dispose()
    material.dispose()
    geometry.dispose()
  }
})
