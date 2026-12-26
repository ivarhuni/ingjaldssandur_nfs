import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { FrameList, shareFrameLists } from '../src/frame-list'
import { sunDepth } from '../src/sun-depth'

function fixture(complete = true) {
  const previous = new T.WebGLRenderTarget()
  const handle = {}, framebuffer = {}
  const light = new T.DirectionalLight()
  light.shadow.mapSize.set(4096, 4096)
  const events: unknown[] = []
  const gl = {
    FRAMEBUFFER: 1, DEPTH_ATTACHMENT: 2, TEXTURE_2D: 3, NONE: 0, FRAMEBUFFER_COMPLETE: 4,
    getParameter: () => 32,
    createFramebuffer: () => framebuffer,
    deleteFramebuffer: (f: unknown) => events.push(['delete', f]),
    framebufferTexture2D: (...args: unknown[]) => events.push(args),
    drawBuffers: (a: number[]) => events.push(['draw', a]),
    readBuffer: (a: number) => events.push(['read', a]),
    checkFramebufferStatus: () => complete ? 4 : 0,
  }
  const renderer = {
    getContext: () => gl,
    getRenderTarget: () => previous,
    getActiveCubeFace: () => 2, getActiveMipmapLevel: () => 1,
    initTexture: (texture: T.DepthTexture) => {
      assert.ok(texture.version > 0)
      texture.addEventListener('dispose', () => events.push('disposed'))
    },
    setRenderTargetFramebuffer: (target: T.WebGLRenderTarget, f: unknown) => {
      assert.equal(f, framebuffer)
      assert.equal(target.depthTexture, target.texture)
    },
    setRenderTarget: (...args: unknown[]) => events.push(args),
    properties: { get: () => ({ __webglTexture: handle }), remove: () => events.push('forgotten') },
  } as unknown as T.WebGLRenderer
  return { renderer, light, previous, events, handle, framebuffer }
}

test('the sun publishes one filtered comparison depth attachment and restores the previous face', () => {
  const { renderer, light, previous, events, handle, framebuffer } = fixture()
  sunDepth(renderer, light)
  const target = light.shadow.map!
  const depth = target.texture
  assert.ok(depth instanceof T.DepthTexture)
  assert.deepEqual([depth.image.width, depth.image.height], [4096, 4096])
  assert.equal(depth.compareFunction, T.LessEqualCompare)
  assert.equal(depth.type, T.UnsignedIntType)
  assert.equal(depth.minFilter, T.LinearFilter)
  assert.equal(depth.magFilter, T.LinearFilter)
  assert.equal(depth.generateMipmaps, false)
  assert.deepEqual(events, [[target], [1, 2, 3, handle, 0], ['draw', [0]], ['read', 0], [previous, 2, 1]])
  light.shadow.dispose()
  assert.deepEqual(events.slice(-3), [['delete', framebuffer], 'forgotten', 'disposed'])
})

test('an incomplete sun target is released before returning to the previous face', () => {
  const { renderer, light, previous, events, framebuffer } = fixture(false)
  assert.throws(() => sunDepth(renderer, light), /Incomplete/)
  assert.equal(light.shadow.map, null)
  assert.deepEqual(events.slice(-4), [['delete', framebuffer], 'forgotten', 'disposed', [previous, 2, 1]])
})

test('four bilinear taps cover sixteen comparisons and depth materials retain coverage hooks', () => {
  const source = T.ShaderChunk.shadowmap_pars_fragment
  assert.match(source, /float depth = texture2D\( depths, uv \)\.r;/)
  const soft = source.split('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )')[1].split('#elif')[0]
  assert.equal(soft.match(/texture\(shadowMap,/g)?.length, 4)
  assert.match(source, /uniform highp sampler2DShadow directionalShadowMap/)
  assert.doesNotMatch(T.ShaderLib.depth.fragmentShader, /packDepthToRGBA/)
  assert.match(T.ShaderLib.depth.fragmentShader, /#include <alphatest_fragment>/)
})

test('a reused map skips setup and each landscape cutout follows the opaque batches exactly once', () => {
  const scene = new T.Scene(), root = new T.Group(), light = new T.DirectionalLight()
  const camera = new T.PerspectiveCamera()
  const mesh = () => {
    const m = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())
    m.castShadow = true
    m.matrixAutoUpdate = m.frustumCulled = false
    return m
  }
  const alpha = mesh(), solid = mesh(), coverage = mesh(), batch = mesh()
  alpha.material.alphaTest = .5
  coverage.material.alphaToCoverage = true
  root.matrixAutoUpdate = false
  root.add(alpha, solid, coverage)
  scene.add(light, root)
  const own = scene.children
  const list = new FrameList(scene, [root])
  list.cast({ batches: [batch], follow() {}, dispose() {} })
  let setups = 0
  const shadowMap = { enabled: true, autoUpdate: false, needsUpdate: false, render() {
    if (this.autoUpdate) assert.deepEqual(scene.children.filter(o => o instanceof T.Mesh), [solid, batch, alpha, coverage])
  } }
  const renderer = { shadowMap } as unknown as T.WebGLRenderer
  shareFrameLists(renderer, (_, sun) => {
    setups++
    sun.shadow.map = new T.WebGLRenderTarget()
  })
  function draw() {
    scene.updateMatrixWorld()
    scene.onBeforeRender(renderer, scene, camera, new T.BufferGeometry(), new T.MeshBasicMaterial(), new T.Group())
    renderer.shadowMap.render([light], scene, camera)
    assert.equal(scene.children, own)
  }
  shadowMap.enabled = false
  draw()
  assert.equal(setups, 0)
  shadowMap.enabled = true
  draw() // The paint can take a reflection before the first sun draw.
  assert.equal(setups, 1)
  shadowMap.autoUpdate = true
  draw()
  draw()
  assert.equal(setups, 1)
  light.shadow.dispose()
  light.shadow.map = null
  draw()
  assert.equal(setups, 2)
  list.detach()
})
