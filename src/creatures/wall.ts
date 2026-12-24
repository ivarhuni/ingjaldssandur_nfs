import * as T from 'three'
import { fastNormals } from '../fast-normals'

// Round-edged basalt, grey with lichen, and moss on the back of it: the rocks of
// the seals and the stones under the sea.

/** How square a worn stone still is: a ball has 2, a box has no end. */
export const worn = 3.4
/** A box with its corners worn off, a little different at every point. */
export function stoneShape() {
  const g = new T.BoxGeometry(1, 1, 1, 5, 4, 5), at = g.attributes.position, v = new T.Vector3(), seen = new Map<string, number[]>()
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i)
    const round = (Math.abs(2 * v.x) ** worn + Math.abs(2 * v.y) ** worn + Math.abs(2 * v.z) ** worn) ** (1 / worn)
    v.multiplyScalar(1 / Math.max(round, 1e-3) * Math.max(Math.abs(2 * v.x), Math.abs(2 * v.y), Math.abs(2 * v.z)))
    const lump = .07 * Math.sin(v.x * 9 + 2) * Math.cos(v.z * 8 - 1) + .06 * Math.sin(v.y * 11 + v.x * 6) + .04 * Math.sin(v.z * 17 + v.y * 5)
    at.setXYZ(i, v.x * (1 + lump), v.y * (1 + lump * .8), v.z * (1 - lump))
  }
  // One normal for every corner, whichever side of the box it belongs to.
  fastNormals(g)
  const n = g.attributes.normal, key = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)].map(k => k.toFixed(4)).join()
  for (let i = 0; i < at.count; i++) { const k = key(i), s = seen.get(k) ?? [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); seen.set(k, s) }
  for (let i = 0; i < at.count; i++) { const [a, b, c] = seen.get(key(i))!, l = Math.hypot(a, b, c) || 1; n.setXYZ(i, a / l, b / l, c / l) }
  return g
}

/** Basalt with lichen and moss, for instanced stones. */
export function stoneSkin() {
  const material = new T.MeshStandardMaterial({ name: 'Dry stone', roughness: .95, metalness: 0 })
  material.customProgramCacheKey = () => 'dry-stone-1'
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStone;\nvarying float vSky;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone = (instanceMatrix * vec4(position, 1.)).xyz;\nvSky = normalize(mat3(instanceMatrix) * normal).y;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vStone;
      varying float vSky;
      float stoneHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float stoneNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(stoneHash(i), stoneHash(i + vec3(1, 0, 0)), f.x), mix(stoneHash(i + vec3(0, 1, 0)), stoneHash(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(stoneHash(i + vec3(0, 0, 1)), stoneHash(i + vec3(1, 0, 1)), f.x), mix(stoneHash(i + vec3(0, 1, 1)), stoneHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 stoneAt = vStone - floor(vStone / 64.) * 64.;
      float grain = stoneNoise(stoneAt * 46.), blotch = stoneNoise(stoneAt * 9.), fine = 1. - smoothstep(.004, .02, fwidth(stoneAt.x) + fwidth(stoneAt.z));
      diffuseColor.rgb *= .74 + .34 * blotch + .34 * (grain - .5) * fine;
      // Lichen in pale rings, moss where rain stays.
      float lichen = smoothstep(.56, .78, stoneNoise(stoneAt * 33. + 7.) * .55 + .45 * stoneNoise(stoneAt * 3.1)) * (.4 + .6 * fine);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .36, .30), .55 * lichen);
      float moss = smoothstep(.35, .95, vSky + .9 * (stoneNoise(stoneAt * 6. + 3.) - .62));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .105, .032) * (.7 + .7 * grain), .8 * moss);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float bump = (stoneNoise(stoneAt * 30.) * .010 + stoneNoise(stoneAt * 75.) * .004) * fine;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), rx = cross(sy, normal), ry = cross(normal, sx);
        float det = dot(sx, rx);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(bump) * rx + dFdy(bump) * ry));
      }`)
  }
  return material
}
