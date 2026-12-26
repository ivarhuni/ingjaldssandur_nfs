import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Color, DataTexture, Mesh, ShaderMaterial, Uniform, Vector2 } from 'three'
import { airstripFrame } from '../src/airstrip'
import { activateGraphics, activeGraphics } from '../src/graphics'
import { makeSky, skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'
import { active } from './shader-text'

const saved = activeGraphics()
after(() => activateGraphics({ quality: 'low', graphics: saved }))
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
const list = (text: string) => text.split(',').map(Number)

test('the evening of Medium and Low is gold with a blue sky over it, and no salmon from edge to edge', () => {
  for (const quality of ['medium', 'low'] as const) for (const winter of [false, true]) {
    activateGraphics({ quality })
    const { material } = makeSky(tracks[0], 'sunset', winter).root.children[0] as Mesh<never, ShaderMaterial>
    const golden = material.uniforms.golden.value as number, horizon = material.uniforms.horizon.value as Color
    // Away from the sun and between the clouds: the colour at the foot of the sky and overhead (summer in sky-clouds.ts).
    const [low, zenith] = ['low', 'zenith'].map(name => {
      const told = material.fragmentShader.match(new RegExp('vec3 ' + name + ' = mix\\(vec3\\(([^)]*)\\), vec3\\(([^)]*)\\), golden\\)'))!
      return mix(list(told[1]), list(told[2]), golden)
    })
    assert.ok(low[0] > low[1] && low[1] > .6 * low[0], quality + ': warm at the foot, ' + low)
    assert.ok(zenith[2] > 2 * zenith[1] && zenith[2] > .45, quality + ': blue overhead, ' + zenith)
    // And the haze is sand, not salmon: its green lies above the middle of its red and its blue.
    assert.ok(horizon.r > horizon.g && horizon.g > (horizon.r + horizon.b) / 2 - .05 && horizon.g > horizon.b + .1, quality + ': ' + horizon.toArray())
    material.dispose()
  }
})

test('grass is still green in it', () => {
  const grass = (quality: 'high' | 'low') => {
    activateGraphics({ quality })
    const material = terrainMaterial(surfaceTexture(), skyDirection(tracks[0], 'sunset'), new Vector2(), new Uniform(0), airstripFrame(tracks[0]), 'sunset')
    for (const { value } of Object.values(material.uniforms)) if (value instanceof DataTexture) value.dispose()
    material.dispose()
    const told = [...active(material.fragmentShader, { SUNSET: 1 }).matchAll(/mix\(vec3\(([^)]*)\),vec3\(([^)]*)\),grass\)/g)].at(-1)!
    return mix(list(told[1]), list(told[2]), .5)
  }
  // Under High the sky lies over it as light of its own. The painted ground needs that blue in its paint.
  const low = grass('low'), high = grass('high')
  assert.ok(low[1] > low[0] && low[2] > .7 * low[1], 'was ' + high + ', is ' + low)
})
