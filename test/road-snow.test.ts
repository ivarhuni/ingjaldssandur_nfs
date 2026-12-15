import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, activeGraphics, tiers } from '../src/graphics'
import { road624 } from '../src/road-624'
import { RoadLights } from '../src/road-reflections'
import { roadSurface } from '../src/road-surface'
import { applySeason } from '../src/season'
import type { SkyLight } from '../src/sky'
import { tracks } from '../src/tracks'

const hraun = tracks.find(t => t.id === 'hraun')!
const hals = tracks.find(t => t.id === 'hals')!
const airport = tracks.find(t => t.id === 'airport')!
const savedGraphics = activeGraphics()
test.afterEach(() => activateGraphics({quality:'low',graphics:savedGraphics}))

function compile(material: T.MeshStandardMaterial) {
  const shader = {...T.ShaderLib.standard, uniforms:{}} as T.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return shader
}

test('winter sculpts the existing tyre paths only on High gravel, including the narrow 624 crossing', () => {
  for (const track of [hraun,hals,road624,airport]) for (const shader of tiers) {
    activateGraphics({quality:'low',graphics:{shader}})
    const road = roadSurface(track,new T.Uniform(0),'day')
    const {material,geometry} = road
    const heights = road.stationHeights.slice()
    const dryKey = material.customProgramCacheKey()
    const summer = compile(material)
    assert.doesNotMatch(summer.fragmentShader,/snowDepth/)
    applySeason(road,'day',true)
    const winter = compile(material)
    assert.notEqual(material.customProgramCacheKey(),dryKey)
    assert.equal(summer.defines?.WINTER,undefined)
    assert.equal(winter.defines?.WINTER,1)
    const source = winter.fragmentShader
    // The winter relief, including the combined ice mask and the broken
    // shoulder on 624, must reuse the aggregate already on the road.
    const samples = (shader: string) => shader.match(/\b(?:texture\w*|texelFetch\w*)\s*\(/g)
    assert.deepEqual(samples(source),samples(summer.fragmentShader))
    const detailed = shader === 'high' && track !== airport
    assert.equal(source.includes('#define GRAVEL_RELIEF'),detailed)
    const relief = source.match(/#ifdef GRAVEL_RELIEF\s+([^#]*float closeSnow =[^]*?)#else\s+float slush =/)?.[1]
    assert.ok(relief)
    assert.match(relief,/float reach = .*displaced.*;[^]*float snowRim = .*displaced,abs\(distanceToRut - reach\)/)
    assert.match(relief,/snowLip = snowRim \* displaced[^]*#ifndef DESCENT[^]*abs\(lane - 2.7\)/)
    assert.match(relief,/ridge \*= 1\. - closeSnow;[^]*deposit .*\(1\. - trackIce\)/)
    assert.match(relief,/float snowDepth = .*snowLip.*windrow/)
    assert.doesNotMatch(relief,/\b(?:sin|fract|hash|texture\w*|texelFetch\w*|time|gl_FragCoord)\b/)
    assert.match(source,/float distanceToRut = path [^]*float snowDepth =[^]*float paint = 0.0;/)
    assert.equal(winter.vertexShader,summer.vertexShader)
    assert.deepEqual(Object.keys(winter.uniforms),Object.keys(summer.uniforms))
    assert.deepEqual(road.stationHeights,heights)
    geometry.dispose()
    material.map!.dispose()
    material.dispose()
  }
})

test('a bounded snow normal fades with the pixel footprint before headlight and slush shading', () => {
  activateGraphics({quality:'high'})
  const lights = new RoadLights(), clock = new T.Uniform(0)
  const skies: SkyLight[] = ['day','sunset','aurora','rain']
  for (const sky of skies) {
    const road = roadSurface(hals,clock,sky,lights,sky === 'rain' ? clock : undefined)
    applySeason(road,sky,true)
    const {fragmentShader:source,uniforms} = compile(road.material)
    const exposure = source.match(/float gravelMask = .*1\. - ([.0-9]+) \* max\(shine,snowCover\)/)
    assert.ok(exposure && +exposure[1] > 0 && +exposure[1] <= .5)
    // Packed snow tones down the largest stones without removing the
    // second, finer print or changing the paint and bridge masks.
    assert.match(source,/float buried = smoothstep\(.*snowCover\);/)
    assert.match(source,/float flint = .*buried\) \* \(bedrock\.b.* \+ [^;]+shards\.b/)
    assert.match(source,/#ifdef WINTER\s+float carry = sight \* gravelMask;/)
    assert.match(source,/float footprint = max\(px,py\);/)
    const band = source.match(/float closeSnow = 1\. - smoothstep\(([.0-9]+),([.0-9]+),footprint\);/)
    assert.ok(band)
    // A 4 cm pixel should retain the clumps. A 16 cm pixel spans the lip.
    assert.ok(+band[1] >= .021 && +band[2] <= .08 && +band[2] > +band[1])
    assert.match(source,/float resolved = 1\. - smoothstep\(.*footprint\);/)
    assert.match(source,/chipNormal -= clamp\(slope,.*\) \* closeSnow \* snowCover \* resolved;/)
    assert.match(source,/dFdx\(snowDepth\)[^]*dFdy\(snowDepth\)/)
    assert.ok(source.indexOf('snowDepth') < source.indexOf('worldRipple.xz += chipNormal'))
    assert.equal(uniforms.carFront.value,lights.front)
    if (sky === 'rain') {
      assert.equal(uniforms.rainTime,clock)
      assert.match(source,/closeSnow \*= .*drift;[^]*float film =/)
    }
    road.geometry.dispose()
    road.material.map!.dispose()
    road.material.dispose()
  }
})
