import type { Material, WebGLProgramParametersWithUniforms } from 'three'

// Nothing that flies about may cover the view. Whatever comes close to the
// lens dissolves into fine grain and is gone before it fills the picture: a
// small thing as a whole, by its middle, a wide one where it is too near. A
// thing that comes at the lens is gone in about an eighth of a second.
// Its shadow stays, and each half of a split screen has its own lens.

/** Metres from the lens: gone, and whole again. By the middle of the thing, and by the point that is drawn. */
export const lensClear = { middle: [2, 3.5], point: [1.3, 2.5] } as const

const place = '(modelMatrix * vec4(0.,0.,0.,1.)).xyz'
/** For whoever writes a whole shader himself: a varying float `lensKept`, set in the vertex shader from the world position of the middle. */
export const lensVertex = (middle = place) => `lensKept = smoothstep(${lensClear.middle[0].toFixed(2)}, ${lensClear.middle[1].toFixed(2)}, distance(${middle}, cameraPosition));`
/** And this in the fragment shader, near its start. point is metres from the lens to what is drawn. */
export const lensFragment = (point = 'length(vViewPosition)') => `{
    float kept = min(lensKept, smoothstep(${lensClear.point[0].toFixed(2)}, ${lensClear.point[1].toFixed(2)}, ${point}));
    if (kept < 1. && fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= kept) discard;
  }`

/** Lets a lit material dissolve in front of the lens. Knows single, instanced and batched meshes. */
export function clearOfLens<M extends Material>(material: M): M {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey
  material.onBeforeCompile = function (this: Material, shader: WebGLProgramParametersWithUniforms, renderer) {
    before.call(this, shader, renderer)
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float lensKept;\nvoid main() {')
      .replace('#include <project_vertex>', `#include <project_vertex>
    #if defined(USE_BATCHING)
      ${lensVertex('(modelMatrix * batchingMatrix * vec4(0.,0.,0.,1.)).xyz')}
    #elif defined(USE_INSTANCING)
      ${lensVertex('(modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz')}
    #else
      ${lensVertex()}
    #endif`)
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float lensKept;\nvoid main() {')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  ' + lensFragment())
  }
  material.customProgramCacheKey = function () { return key.call(this) + '|clear of the lens' }
  return material
}
