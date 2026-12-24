import { valleyLight } from '../src/valley-light'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, tiers, type Tier } from '../src/graphics'
import { road624 } from '../src/road-624'
import { RoadLights } from '../src/road-reflections'
import { roadSurface } from '../src/road-surface'
import { skyDirection } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { waterMaterial } from '../src/water-material'

const select = (shader: Tier) => activateGraphics({quality:'low',graphics:{shader}})
const track = (id: string) => tracks.find(t => t.id === id)!
test.afterEach(() => select('low'))

test('only the dry High airstrip takes the sunset fill, even after switching presets', () => {
  const clock = new T.Uniform(0)
  const airport = track('airport')
  select('high')
  const roads = (['sunset','day','aurora','rain'] as const).map(light =>
    roadSurface(airport,clock,light,undefined,light === 'rain' ? clock : undefined))
  select('medium')
  roads.push(roadSurface(airport,clock,'sunset'))
  const flags = roads.map(({material,geometry}) => {
    const shader = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0]
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    const flag = shader.uniforms.runwaySunset
    assert.equal(shader.fragmentShader.includes('uniform bool runwaySunset'), !!flag)
    geometry.dispose()
    material.map?.dispose()
    material.dispose()
    return flag?.value
  })
  assert.deepEqual(flags,[true,false,false,undefined,undefined])
  // Sunset and day are one program. The night has its own, for its lamps.
  const keys = roads.slice(0,3).map(r => r.material.customProgramCacheKey())
  assert.equal(keys[0],keys[1])
  assert.notEqual(keys[2],keys[0])
})

test('deferred road programs preserve all gravel tiers and reserve the runway finish for High', () => {
  const countdown = new T.Uniform(3), time = new T.Uniform(0), lights = new RoadLights()
  for (const course of [track('brekka'),road624,track('airport')]) {
    for (const sky of ['day','rain'] as const) {
      const roads = tiers.map(tier => {
        select(tier)
        return roadSurface(course,countdown,sky,lights,sky === 'rain' ? time : undefined)
      })
      select('low')
      const programs = roads.map(({material,geometry}) => {
        const shader = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0]
        material.onBeforeCompile(shader, {} as T.WebGLRenderer)
        assert.deepEqual(geometry.attributes.position.array,roads[0].geometry.attributes.position.array)
        assert.deepEqual(geometry.index!.array,roads[0].geometry.index!.array)
        assert.equal(shader.uniforms.rainTime,sky === 'rain' ? time : undefined)
        return shader
      })
      const gravel = course.id !== 'airport'
      const keys = new Set(roads.map(r => r.material.customProgramCacheKey()))
      assert.equal(keys.size,gravel ? 3 : 2)
      // Rendering a High runway after a cheaper preview must not reuse
      // the unweathered strip. Both cheaper tiers still share one program.
      if (!gravel) {
        assert.equal(roads[0].material.customProgramCacheKey(),roads[1].material.customProgramCacheKey())
        assert.equal(programs[0].fragmentShader,programs[1].fragmentShader)
      }
      assert.deepEqual(programs.map(p => p.fragmentShader.includes('#define RUNWAY_FINISH')),[false,false,!gravel])
      assert.equal(new Set(programs.map(p => p.fragmentShader)).size,keys.size)
      assert.equal(new Set(programs.map(p => p.vertexShader)).size,1)
      const taps = programs.map(p => p.fragmentShader.match(/texture2D\(/g)!.length)
      assert.equal(taps[1],taps[0])
      assert.equal(taps[2],taps[0] + (gravel ? 2 : 0))
      assert.equal(programs[0].uniforms.gravelKey,undefined)
      assert.equal(programs[1].uniforms.gravelKey,undefined)
      assert.deepEqual(programs[2].uniforms.gravelKey?.value,gravel ? skyDirection(course,sky) : undefined)
      for (const {material,geometry} of roads) {
        material.map!.dispose()
        material.dispose()
        geometry.dispose()
      }
    }
  }
})

test('short waves preserve the coastline, shared texture and pause clock in the river and open bay', () => {
  const sky = new T.CubeTexture(), noise = new T.Texture()
  for (const course of [track('brekka'),track('saebol')]) {
    const land = terrainFor(course), sun = skyDirection(course,'sunset')
    const water = tiers.map(tier => {
      select(tier)
      return waterMaterial(noise,sun,land.time,'sunset',land,sky)
    })
    assert.equal(new Set(water.map(m => m.vertexShader)).size,1)
    assert.equal(new Set(water.map(m => m.fragmentShader)).size,3)
    const samples = water.map(m => m.fragmentShader.match(/movingNoise\(/g)!.length)
    assert.deepEqual(samples,[samples[0],samples[0],samples[0] + 1])
    for (const material of water) {
      const {uniforms,defines} = material
      assert.equal(defines.BAY,course.id === 'saebol')
      // Only High joins the atmosphere used by the hills. Check the
      // extra binding and ensure the survey map is shared, never copied.
      const expected = new Set(Object.keys(water[0].uniforms))
      if (material === water[2]) expected.add('valleyCeiling')
      assert.deepEqual(new Set(Object.keys(uniforms)),expected)
      const key = valleyLight(course,'sunset')!
      key.fit(material)
      if (material === water[2]) {
        assert.equal(uniforms.valleyCeiling,key.uniforms.valleyCeiling)
        assert.equal(uniforms.valleyFrame,key.uniforms.valleyFrame)
      } else assert.equal(uniforms.valleyCeiling,undefined)
      key.uniforms.valleyCeiling.value.dispose()
      assert.equal(uniforms.noiseMap.value,noise)
      assert.equal(uniforms.time,land.time)
      assert.equal(uniforms.moon.value,sun)
      material.dispose()
    }
  }
  sky.dispose()
  noise.dispose()
})
