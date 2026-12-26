import { Material, ShaderChunk } from 'three'
import { activeGraphics } from './graphics'
// Replaces the spot lights in the chunk that is copied below.
import './lamp-light'
import { rawRoadSun } from './sun-filter'

// Match the terrain's outer 9% band on each side of the orthographic map.
// Attenuate only the shadow term. Direct light, reflection and headlight
// intensities must stay intact as the shadow camera crosses the road.
const intensity = 'directionalLightShadow.shadowIntensity'
const reaches = 'directLight.color *= ( directLight.visible && receiveShadow )'
if (!ShaderChunk.lights_fragment_begin.includes(reaches + ' ? getShadow( directionalShadowMap')) throw Error('Unexpected Three chunk: lights_fragment_begin')
// ROAD_SUN = hands the answer of the shadow map on to whoever paints by it (snow-edge.ts).
const lighting = '#ifndef ROAD_SUN\n#define ROAD_SUN\n#endif\n' + ShaderChunk.lights_fragment_begin.replace(reaches + ' ? getShadow( directionalShadowMap',
  'directLight.color *= ROAD_SUN ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap').replace(intensity, /* glsl */`
  ${intensity} * (1. - smoothstep(.41, .5, max(
    abs(vDirectionalShadowCoord[ i ].x - .5),
    abs(vDirectionalShadowCoord[ i ].y - .5)
  )))`)

// The road is a receiver only. The ordinary bias for surfaces that also
// cast pushes the ends of tyre shadows away from the rubber. Integrate at
// texel centres with the same tap count as Three’s soft shadow filter.
// The outer weight falls to zero before a texel leaves the filter, so
// panning and the snapped shadow camera don't cause the edge to crawl.
const sunlight = lighting.replace('getShadow( directionalShadowMap', 'roadSun( directionalShadowMap')
const penumbra = /* glsl */`
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    #if defined(GRAVEL_RELIEF) && defined(WINTER) && defined(DESCENT) && !defined(RAIN)
      // Carry the existing sun filter across the outer winter shoulder.
      // An unshadowed texel or an early return leaves the strip lit.
      #define PLOUGH_SHADOW
      float ploughShade = 0.;
    #endif
    float roadSun(sampler2D mapDepth, vec2 size, float intensity, float bias, float radius, vec4 coord) {
      if (intensity <= 0. || coord.z > coord.w) return 1.;
      vec2 pixel = (coord.xy / coord.w) * size;
      vec2 centre = floor(pixel - .5);
      vec2 phase = pixel - centre - .5;
      // A three-texel box always covers both middle texels in full.
      // The outer pair splits the remaining texel by the fractional phase.
      vec4 wx = vec4(1. - phase.x, 1., 1., phase.x);
      vec4 wy = vec4(1. - phase.y, 1., 1., phase.y);
      float receiver = coord.z / coord.w + .15 * bias;
      // Integrate a three-texel square at fractional coordinates. Fade
      // tall roof and wing shadows into the skylight while preserving
      // the dense contact of rubber and stone. The directional map is
      // orthographic, with a depth extent of approximately 380 metres.
      float obscured = 0.;
      for (int y = -1; y <= 2; ++y) {
        for (int x = -1; x <= 2; ++x) {
          float z = texelFetch(mapDepth, ivec2(centre) + ivec2(x,y), 0).r;
          float distanceToCaster = (receiver - z) * 380.;
          float cover = 1. - .29 * smoothstep(.28, 3.5, distanceToCaster);
          obscured += wx[x+1] * wy[y+1] * step(0., distanceToCaster) * cover;
        }
      }
      float shade = intensity * obscured / 9.;
      #ifdef PLOUGH_SHADOW
        ploughShade = shade;
      #endif
      return 1. - shade;
    }
  #endif
`

const installed = new WeakSet<Material>()
export function featherRoadShadow(material: Material) {
  if (installed.has(material)) return
  installed.add(material)
  const high = activeGraphics().shader === 'high'
  if (high) rawRoadSun.add(material)
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey
  // Three's default key reads this.onBeforeCompile. Keep the original
  // function identity for it, and preserve explicit surface variant keys.
  material.customProgramCacheKey = function () {
    const surface = key === Material.prototype.customProgramCacheKey ? compile.toString() : key.call(this)
    return surface + (high ? '-road-shadow-sun' : '-road-shadow-edge')
  }
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    if (high) shader.fragmentShader = shader.fragmentShader.replace(
      '#include <shadowmap_pars_fragment>', '#define ROAD_SUN_DEPTH\n#include <shadowmap_pars_fragment>' + penumbra)
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', high ? sunlight : lighting)
  }
  material.needsUpdate = true
}
