import * as T from 'three'
import { roadSampler, sunFilter } from './sun-filter'

// The sun is the game's only shadow-casting light. Three r180 uses the
// shared compare function in standard, terrain and cockpit lighting.
// Keep the full PCF kernel, including its fractional outer weights.
const chunk = T.ShaderChunk
const packed = 'unpackRGBAToDepth( texture2D( depths, uv ) )'
const raw = 'texture2D( depths, uv ).r'
if (!chunk.shadowmap_pars_fragment.includes(raw)) {
  if (!chunk.shadowmap_pars_fragment.includes(packed)) throw Error('Unexpected Three shadow comparison')
  chunk.shadowmap_pars_fragment = sunFilter(chunk.shadowmap_pars_fragment.replace(packed, raw))

  // Only the sun uses RGBA depth packing. Leave all coverage, clipping
  // and wind hooks in place. With no output, the opaque program is empty.
  const depth = T.ShaderLib.depth
  const output = 'gl_FragColor = packDepthToRGBA( fragCoordZ );'
  if (!depth.fragmentShader.includes(output)) throw Error('Unexpected Three depth shader')
  depth.fragmentShader = depth.fragmentShader.replace(output, '')
}

// r180 exposes this for external framebuffers, but omits it in @types.
// setupRenderTarget always allocates a colour texture, even with count 0.
type ExternalRenderer = T.WebGLRenderer & {
  setRenderTargetFramebuffer(target: T.WebGLRenderTarget, framebuffer: WebGLFramebuffer): void
}

export function sunDepth(renderer: T.WebGLRenderer, light: T.DirectionalLight) {
  const shadow = light.shadow
  const { x, y } = shadow.mapSize
  const gl = renderer.getContext() as WebGL2RenderingContext
  const framebuffer = gl.createFramebuffer()
  if (!framebuffer) throw Error('Cannot create sun framebuffer')
  const depth = new T.DepthTexture(x, y, T.UnsignedIntType)
  depth.name = light.name + '.shadowMap'
  depth.minFilter = depth.magFilter = T.LinearFilter
  depth.compareFunction = T.LessEqualCompare
  depth.needsUpdate = true
  roadSampler(renderer)
  const target = new T.WebGLRenderTarget(x, y, { count: 0, depthTexture: depth })
  // WebGLLights binds shadow.map.texture, including in the meadow vertex shader.
  target.texture = depth
  target.addEventListener('dispose', () => {
    gl.deleteFramebuffer(framebuffer)
    renderer.properties.remove(target)
    depth.dispose()
  })
  const previous = renderer.getRenderTarget()
  const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel()
  try {
    renderer.initTexture(depth)
    const handle = renderer.properties.get(depth) as { __webglTexture: WebGLTexture }
    ;(renderer as ExternalRenderer).setRenderTargetFramebuffer(target, framebuffer)
    renderer.setRenderTarget(target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, handle.__webglTexture, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete sun framebuffer')
    shadow.camera.updateProjectionMatrix()
    shadow.map = target
  } catch (error) {
    target.dispose()
    throw error
  } finally {
    renderer.setRenderTarget(previous, face, level)
  }
}
