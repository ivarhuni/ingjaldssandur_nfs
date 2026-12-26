import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, tiers } from '../src/graphics'
import { slowNoise } from '../src/ground/noise'
import { roadLook } from '../src/ground/road-glsl'
import { roadSurface } from '../src/road-surface'
import { tracks } from '../src/tracks'

const track = tracks.find(t => t.id === 'hraun')!
test.after(() => activateGraphics({ quality: 'low' }))

test('a path driven smooth is a little lighter than the gravel beside it, never cream', () => {
  const [dark, light] = [...roadLook.surface.matchAll(/vec3 earth = .*?mix\(vec3\(([\d.,]+)\), vec3\(([\d.,]+)\), rolled\)/g)][0].slice(1).map(v => v.split(',').map(Number))
  light.forEach((v, i) => { assert.ok(v / dark[i] > 1.2 && v / dark[i] < 1.4) })
})

test('in almost any forty metres a driven path is gone at least twice', () => {
  const [from, to] = roadLook.surface.match(/float regraded = smoothstep\(([\d.]+),([\d.]+),/)!.slice(1).map(Number)
  const data = slowNoise().image.data as Uint16Array, n = 256
  const read = (x: number, y: number, c: number) => T.DataUtils.fromHalfFloat(data[4 * ((Math.floor(x * n) & 255) + ((Math.floor(y * n) & 255) << 8)) + c])
  let broken = 0
  for (let k = 0; k < 200; k++) {
    const turn = k * 2.4, x = 13.7 * k, y = 331.1 * Math.sin(k)
    let breaks = 0, run = 0
    for (let along = 0; along < 40; along += .25) {
      const u = x + Math.cos(turn) * along, v = y + Math.sin(turn) * along
      const fresh = T.MathUtils.smoothstep(.7 * read(u * .0123 + .19, v * .0123 + .19, 0) + .3 * read(u * .083, v * .083, 3), from, to)
      run = fresh > .66 ? run + .25 : fresh < .4 ? 0 : run
      if (run === 1) { breaks++; run += .01 }
    }
    if (breaks > 1) broken++
  }
  assert.ok(broken > 170, broken + ' of 200')
})

test('Medium shows the washes across the road more than the paths, Low and High keep their own shaders', () => {
  for (const quality of tiers) {
    activateGraphics({ quality })
    const { geometry, material } = roadSurface(track, new T.Uniform(0), 'day')
    const shader = { ...T.ShaderLib.standard, uniforms: {} } as unknown as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    assert.equal(shader.fragmentShader.includes('#define MEDIUM_GRAVEL'), quality === 'medium')
    geometry.dispose()
    material.dispose()
  }
})
