import { UniformsLib, UniformsUtils } from 'three'

type Height = (x: number, z: number) => number

// A yard, a drive or a shadow lies on the ground as a sheet of its own. It is only seen whole when it is made of the very
// triangles of the ground (terrain-height.ts): squares of two metres, each cut from its front left to its back right corner.
// Beside a race the heath has mounds and ditches on a grid of half a metre, and there a sheet of large squares would dive under.

/** Whether the ground bends inside this square. */
function bends(height: Height, x: number, z: number, size: number) {
  const n = 2 * size, a = height(x, z), b = height(x, z + size), c = height(x + size, z), d = height(x + size, z + size)
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / n, flat = u + v <= 1 ? (1 - u - v) * a + v * b + u * c : (u + v - 1) * d + (1 - u) * b + (1 - v) * c
    if (Math.abs(height(x + i / 2, z + j / 2) - flat) > .002) return true
  }
  return false
}

/** Lays one square on the ground, in four parts wherever the ground bends inside it. corner gives the number of a point and makes it when it is new. */
export function laySquare(height: Height, x: number, z: number, corner: (x: number, z: number) => number, index: number[], size = 2) {
  if (size > .5 && bends(height, x, z, size)) {
    const half = size / 2
    for (const j of [z, z + half]) for (const i of [x, x + half]) laySquare(height, i, j, corner, index, half)
    return
  }
  const a = corner(x, z), b = corner(x, z + size), c = corner(x + size, z), d = corner(x + size, z + size)
  index.push(a, b, c, b, d, c)
}

/** Numbers the corners of a sheet, each only once. */
export function corners(make: (x: number, z: number) => void) {
  const known = new Map<number, number>()
  return (x: number, z: number) => {
    const key = (2 * x + 65536) * 262144 + 2 * z + 65536
    let i = known.get(key)
    if (i === undefined) {
      known.set(key, i = known.size)
      make(x, z)
    }
    return i
  }
}

/**
 * A sheet with colours of its own hides the shadow of the house on the ground below it, and what is left of that looks like
 * the edge of another gravel. So the sun's shadows fall on it as well, as dark as on the ground (terrain-material.ts).
 * The material needs lights: true and these uniforms; vertexHead and fragmentHead go ahead of main(), vertex into it.
 */
export const sunOnSheet = {
  uniforms: () => UniformsUtils.clone(UniformsLib.lights) as typeof UniformsLib.lights,
  vertexHead: /* glsl */`
    #include <common>
    #include <shadowmap_pars_vertex>`,
  vertex: /* glsl */`
    vec4 worldPosition = modelMatrix * vec4(position, 1.);
    vec3 transformedNormal = normalMatrix * vec3(0., 1., 0.);
    #include <shadowmap_vertex>`,
  fragmentHead: /* glsl */`
    #include <common>
    #include <packing>
    #include <shadowmap_pars_fragment>
    /** What the shade leaves of a colour. */
    vec3 underSun() {
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow key = directionalLightShadows[0];
        vec4 at = vDirectionalShadowCoord[0];
        float edge = max(abs(at.x - .5), abs(at.y - .5));
        if (edge < .5) return 1. - vec3(.40, .35, .24) * (1. - smoothstep(.41, .5, edge))
          * (1. - getShadow(directionalShadowMap[0], key.shadowMapSize, key.shadowIntensity, key.shadowBias, key.shadowRadius, at));
      #endif
      return vec3(1.);
    }`,
}
