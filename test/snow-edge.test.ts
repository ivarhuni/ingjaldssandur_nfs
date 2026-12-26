import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, activeGraphics, tiers } from '../src/graphics'
import { road624 } from '../src/road-624'
import { roadSurface } from '../src/road-surface'
import { applySeason } from '../src/season'
import { featherRoadShadow } from '../src/shadow-edge'
import { laidSnow, sunnyLand } from '../src/snow-edge'
import { readFileSync } from 'node:fs'
import { active } from './shader-text'

const saved = activeGraphics()
test.afterEach(() => activateGraphics({ quality: 'low', graphics: saved }))
const compile = (material: T.MeshStandardMaterial) => {
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as T.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader.fragmentShader
}

test('the land and the road are one snow at the edge, whatever the graphics card', () => {
  for (const shader of tiers) for (const light of ['aurora', 'day', 'sunset'] as const) {
    activateGraphics({ quality: 'low', graphics: { shader } })
    const road = roadSurface(road624, new T.Uniform(0), light)
    assert.doesNotMatch(compile(road.material), /#define SNOW_EDGE/, 'no snow in summer')
    applySeason(road, light, true)
    const source = compile(road.material)
    assert.equal(source.split('#define SNOW_EDGE').length, 2)
    // The brown strip of bare gravel is only for the summer.
    assert.match(source, /#if defined\(UNSEALED\) && !defined\(SNOW_EDGE\)[^]*vec3 lip = /)
    assert.doesNotMatch(source, /\$\{|undefined|NaN/)
    road.geometry.dispose(); road.material.map?.dispose(); road.material.dispose()
  }
})

test('under a sun the painted shoulder takes the light of the land beside it and the shadow of the road, with one look into the shadow map', () => {
  const land = readFileSync('src/terrain-material.ts', 'utf8')
  for (const light of ['day', 'sunset'] as const) {
    const { sky, above, sun } = sunnyLand[light]
    assert.ok(land.includes(`vec3(${sky}) + ${above} * n.y + sun * vec3(${sun})`), light + ': the land is lit in another way now')
    for (const shader of ['medium', 'low'] as const) {
      activateGraphics({ quality: 'low', graphics: { shader } })
      const road = roadSurface(road624, new T.Uniform(0), light)
      const looks = () => { featherRoadShadow(road.material); return compile(road.material).split('getShadow( directionalShadowMap').length }
      const summer = looks()
      applySeason(road, light, true)
      assert.equal(looks(), summer, 'no more looks than in summer')
      const source = compile(road.material), answer = source.indexOf('ROAD_SUN ( directLight.visible'), paint = source.indexOf('(1. - sunReaches)')
      assert.ok(source.includes(`vec3(${sky}) + ${above} * lean.y`), light + ' on ' + shader)
      assert.ok(source.indexOf('#define ROAD_SUN sunReaches =') < answer && answer < paint, 'the answer comes before the paint')
      road.geometry.dispose(); road.material.map?.dispose(); road.material.dispose()
    }
  }
})

test('by night the ploughed road takes the light of the fields beside it, and frost lies in its bare gravel', () => {
  for (const shader of tiers) {
    activateGraphics({ quality: 'low', graphics: { shader } })
    const source = (['aurora', 'day'] as const).map(light => {
      const road = roadSurface(road624, new T.Uniform(0), light)
      applySeason(road, light, true)
      const shader = { ...T.ShaderLib.standard, uniforms: {} } as T.WebGLProgramParametersWithUniforms
      road.material.onBeforeCompile(shader, {} as T.WebGLRenderer)
      const text = active(shader.fragmentShader, { STANDARD: 1, NUM_DIR_LIGHTS: 1, NUM_SPOT_LIGHTS: 2, ...(road.material as T.Material & { defines?: Record<string, unknown> }).defines, ...shader.defines })
      road.geometry.dispose(); road.material.map?.dispose(); road.material.dispose()
      return text
    })
    assert.match(source[0], /float packed = \(1\. - snowEdge\) \* \(1\. - paint\);/)
    // High lays frost into the relief of the gravel. The others have none, and take the green out of the light of the sky.
    const relief = /#define GRAVEL_RELIEF/.test(source[0])
    assert.equal(relief, shader === 'high')
    assert.equal(/frozen = clamp\(/.test(source[0]), relief, shader + ' and frost')
    assert.equal(/dot\(reflectedLight\.indirectDiffuse,luma\) \* vec3\(\.90,1\.,1\.18\)/.test(source[0]), !relief, shader + ' and the light of the sky')
    assert.doesNotMatch(source[1], /float packed =/, 'by day the sun does it')
  }
})

test('one line near and far: it asks for no distance, no time and no new picture', () => {
  assert.doesNotMatch(laidSnow, /vViewPosition|cameraPosition|gl_FragCoord|\btime\b|texture|fract|hash/)
})

test('tongues of snow reach ten to forty centimetres into the road and never as far as the wheels', () => {
  activateGraphics({ quality: 'high' })
  const road = roadSurface(road624, new T.Uniform(0), 'aurora'), { data, width: n } = road.material.map!.image as { data: Uint8Array, width: number }
  const lap = road624.length, close = (v: number) => Math.floor(v * lap + .5) / lap
  const read = (u: number, v: number, channel: number) => {
    const x = (u - Math.floor(u)) * n - .5, y = (v - Math.floor(v)) * n - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j
    const at = (p: number, q: number) => data[4 * (((p + n) % n) + ((q + n) % n) * n) + channel] / 255
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
  }
  const own = laidSnow.match(/float lies = edge - ([\d.]+) \+ ([\d.]+) \* sin\(([\d.]+) \* y[^]*?\+ ([\d.]+) \* sin\(([\d.]+) \* y[^]*?\+ ([\d.]+) \* \(water\.a - \.5\) \+ ([\d.]+) \* \(chip\.a - \.5\) \+ ([\d.]+) \* \(grit\.a - \.5\) \+ ([\d.]+) \* \(grit\.b - \.5\)/)!.slice(1).map(Number)
  const [from, a1, k1, a2, k2, water, chip, grit, crumb] = own, half = 3, line: number[] = []
  for (let y = 100; y < 420; y += .2) {
    let edge = 2
    for (; edge > -2; edge -= .02) {
      const x = half + edge
      const lies = edge - from + a1 * Math.sin(k1 * y + 2.1 * 2.7) + a2 * Math.sin(k2 * y + 4 * 2.7 + 1.7 * Math.sin(.071 * y))
        + water * (read(x * .047, y * close(.021), 3) - .5) + chip * (read(x * .058, y * close(.071), 3) - .5)
        + grit * (read(x * .183, y * close(.224), 3) - .5) + crumb * (read(x * .183, y * close(.224), 2) - .5)
      if (lies < 0) break
    }
    line.push(edge)
  }
  const sorted = line.toSorted((a, b) => a - b), at = (share: number) => sorted[Math.floor(share * (sorted.length - 1))]
  // Between one tongue and the next, within three metres of road.
  const swing = line.slice(0, -15).map((_, i) => Math.max(...line.slice(i, i + 15)) - Math.min(...line.slice(i, i + 15))).toSorted((a, b) => a - b)
  const middle = swing[swing.length >> 1]
  assert.ok(middle > .1 && middle < .5, 'a tongue of ' + middle.toFixed(2) + ' m')
  assert.ok(at(.95) - at(.05) > .4, 'no ruler: ' + (at(.95) - at(.05)).toFixed(2))
  assert.ok(at(.01) > -.6 && at(.99) < 1.3, 'from ' + at(.01).toFixed(2) + ' to ' + at(.99).toFixed(2))
  road.geometry.dispose(); road.material.map?.dispose(); road.material.dispose()
})
