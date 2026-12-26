import * as T from 'three'

// Three r180 PCFSoft integrates a 3x3 box sliding over 4x4 texels.
// One axis has weights (1-f, 1, 1, f). Pair neighbours so the depth
// sampler supplies the two comparisons and interpolation in one fetch.
// The four bilinear footprints together have exactly the original weight.
const filter = /* glsl */`
  vec2 p = shadowCoord.xy * shadowMapSize - .5;
  vec2 base = floor(p) + .5, f = fract(p);
  vec2 a = 2. - f, b = 1. + f;
  vec2 lo = (base - 1. + 1. / a) / shadowMapSize;
  vec2 hi = (base + 1. + f / b) / shadowMapSize;
  shadow = (
    a.x * a.y * texture(shadowMap, vec3(lo, shadowCoord.z)) +
    b.x * a.y * texture(shadowMap, vec3(hi.x, lo.y, shadowCoord.z)) +
    a.x * b.y * texture(shadowMap, vec3(lo.x, hi.y, shadowCoord.z)) +
    b.x * b.y * texture(shadowMap, vec3(hi, shadowCoord.z))
  ) / 9.;
`

export function sunFilter(chunk: string) {
  const soft = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'
  const start = chunk.indexOf(soft), end = chunk.indexOf('#elif', start + soft.length)
  const declaration = 'uniform sampler2D directionalShadowMap'
  const reader = 'float getShadow( sampler2D shadowMap'
  if (start < 0 || end < 0 || !chunk.includes(declaration) || !chunk.includes(reader))
    throw Error('Unexpected Three soft shadow filter')
  return (chunk.slice(0, start + soft.length) + filter + chunk.slice(end))
    .replace(declaration, `#ifdef ROAD_SUN_DEPTH
      uniform highp sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
    #else
      uniform highp sampler2DShadow directionalShadowMap`)
    .replace('varying vec4 vDirectionalShadowCoord', '#endif\n    varying vec4 vDirectionalShadowCoord')
    .replace(reader, 'float getShadow( highp sampler2DShadow shadowMap')
}

// Road texelFetch needs the caster distance, not a comparison. Switch only
// around the High road draw, on the same texture. Keep Three's binding cache
// current and use its scratch unit so existing material inputs stay bound.
export const rawRoadSun = new WeakSet<T.Material>()
const installed = new WeakSet<T.WebGLRenderer>()

export function roadSampler(renderer: T.WebGLRenderer) {
  if (installed.has(renderer)) return
  installed.add(renderer)
  const draw = renderer.renderBufferDirect
  const gl = renderer.getContext() as WebGL2RenderingContext
  const scratch = gl.TEXTURE0 + gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1
  function compare(texture: WebGLTexture, on: boolean) {
    renderer.state.activeTexture(scratch)
    renderer.state.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, on ? gl.COMPARE_REF_TO_TEXTURE : gl.NONE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, on ? gl.LINEAR : gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, on ? gl.LINEAR : gl.NEAREST)
  }
  renderer.renderBufferDirect = function(camera, scene, geometry, material, object, group) {
    if (rawRoadSun.has(material) && renderer.shadowMap.enabled && scene) {
      for (const light of scene.children) {
        if (!(light instanceof T.DirectionalLight) || !light.castShadow) continue
        const depth = light.shadow.map?.depthTexture
        if (!depth) break
        const { __webglTexture } = renderer.properties.get(depth) as { __webglTexture: WebGLTexture }
        compare(__webglTexture, false)
        try { return draw.call(this, camera, scene, geometry, material, object, group) }
        finally { compare(__webglTexture, true) }
      }
    }
    return draw.call(this, camera, scene, geometry, material, object, group)
  }
}
