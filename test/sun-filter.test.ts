import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { rawRoadSun, roadSampler } from '../src/sun-filter'

test('four linear comparisons retain Three’s box weights at every phase including a snapped edge', () => {
  function paired(f: number) {
    const a = 2 - f, b = 1 + f, lo = 1 / a, hi = f / b
    return [a * (1 - lo), a * lo, b * (1 - hi), b * hi]
  }
  for (let i = 0; i <= 128; i++) {
    const f = i / 128, expected = [1 - f, 1, 1, f]
    for (const [j, weight] of paired(f).entries()) assert.ok(Math.abs(weight - expected[j]) < 1e-12)
  }
})

test('only a High road draw changes the sampler and it restores comparison even on error', () => {
  const scene = new T.Scene(), light = new T.DirectionalLight()
  const map = new T.WebGLRenderTarget(4, 4, { depthTexture: new T.DepthTexture(4, 4) })
  light.shadow.map = map
  light.castShadow = true
  scene.add(light)
  const road = new T.MeshStandardMaterial(), paint = new T.MeshStandardMaterial()
  rawRoadSun.add(road)
  const modes: number[] = [], handle = {}, gl = {
    TEXTURE0: 0, TEXTURE_2D: 1, TEXTURE_COMPARE_MODE: 2, TEXTURE_MIN_FILTER: 3, TEXTURE_MAG_FILTER: 4,
    COMPARE_REF_TO_TEXTURE: 5, NONE: 0, LINEAR: 6, NEAREST: 7,
    getParameter: () => 32,
    texParameteri(_: number, param: number, value: number) { if (param === 2) modes.push(value) },
  }
  const r = {
    getContext: () => gl, shadowMap: { enabled: true }, capabilities: { maxTextures: 16 },
    state: { activeTexture(slot: number) { assert.equal(slot, 31) }, bindTexture(_: number, h: unknown) { assert.equal(h, handle) } },
    properties: { get(tex: T.DepthTexture) { assert.equal(tex, map.depthTexture); return { __webglTexture: handle } } },
    renderBufferDirect(_camera: unknown, _scene: unknown, _geometry: unknown, material: T.Material) {
      if (material === road) throw Error('road draw')
    },
  } as unknown as T.WebGLRenderer
  const draw = (m: T.Material) => r.renderBufferDirect(new T.Camera(), scene, new T.BufferGeometry(), m, new T.Mesh(), null)
  roadSampler(r)
  roadSampler(r)
  draw(paint)
  assert.equal(modes.length, 0)
  assert.throws(() => draw(road), /road draw/)
  assert.deepEqual(modes, [0, 5])
  draw(paint)
  assert.deepEqual(modes, [0, 5])
  light.shadow.dispose()
})
