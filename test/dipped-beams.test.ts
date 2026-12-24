import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, type Tier } from '../src/graphics'
import { moonlitGravel, RoadLights } from '../src/road-reflections'
import { lampStrength, roadSurface } from '../src/road-surface'
import { applySeason } from '../src/season'
import { featherRoadShadow } from '../src/shadow-edge'
import { applySkyLighting, type SkyLight } from '../src/sky'
import { tracks } from '../src/tracks'

test('High gravel keeps its moonlit stone through winter and road shadow hooks, and leaves the beams to every material alike', t => {
  t.after(() => activateGraphics({ quality:'low' }))
  const lights = new RoadLights()
  const clock = new T.Uniform(0)
  function compile(light: SkyLight, quality: Tier = 'high', id = 'hals', racing = true) {
    activateGraphics({quality})
    const track = tracks.find(track => track.id === id)!
    const road = roadSurface(track,clock,light,racing ? lights : undefined,light === 'rain' ? clock : undefined)
    const {material,geometry} = road
    featherRoadShadow(material)
    applySeason(road,light,true)
    const shader = {...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    material.map!.dispose()
    geometry.dispose()
    material.dispose()
    return shader.fragmentShader
  }
  for (const light of ['aurora','rain','sunset'] as const) {
    const fragment = compile(light)
    const lamps = fragment.indexOf('#include <lights_fragment_end>')
    assert.ok(lamps >= 0 && lamps < fragment.indexOf(moonlitGravel))
    assert.doesNotMatch(fragment,/spotLights\[/)
    assert.match(fragment,/snowCover = clamp/)
    // Both beam falloff and the chip return depend on this combination.
    // Sunset and rain still use their own, unmodified light response.
    const moonlit = fragment.includes('#define DIM_GRAVEL') && !fragment.includes('#define RAIN')
    assert.equal(moonlit, light === 'aurora')
    if (moonlit) {
      assert.ok(fragment.slice(0,lamps).includes('float gravelMask ='))
      assert.ok(fragment.slice(0,lamps).includes('vec4 bedrock ='))
      assert.ok(fragment.slice(0,lamps).includes('chipNormal -='))
    }
  }
  for (const fragment of [compile('day'),compile('aurora','medium'),compile('rain','low'),
]) {
    assert.ok(!fragment.includes(moonlitGravel))
  }
  assert.match(moonlitGravel, /#if defined\(DIM_GRAVEL\) && !defined\(RAIN\)/)
  assert.doesNotMatch(moonlitGravel,/\b(?:uniform|texture\w*|texelFetch\w*)\b/)
})

test('High reserves the darkest fill for the aurora while the sunset beam stays broad', t => {
  t.after(() => activateGraphics({ quality:'low' }))
  activateGraphics({quality:'high'})
  const track = tracks.find(t => t.id === 'hals')!
  for (const winter of [false,true]) {
    const [night,...other] = (['aurora','day','sunset','rain'] as const).map(light => {
      const scene = new T.Scene()
      applySkyLighting(scene,track,light,winter)
      return scene.children.find(n => n instanceof T.HemisphereLight)!.intensity
    })
    assert.ok(night > 0 && night < Math.min(...other))
  }
  assert.ok(lampStrength.sunset <= .76 && lampStrength.aurora >= .97)
})
