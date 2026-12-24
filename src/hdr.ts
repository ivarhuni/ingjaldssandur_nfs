import * as T from 'three'

// The world is drawn into a half-float picture (multisample.ts). It keeps the
// display's own transfer curve, so fog, glass, dust and every other blend looks
// as it did when materials wrote straight to the screen, but it has no ceiling:
// 1 is display white, a lamp may write 3 and the sun more. The passes in
// picture.ts turn that into a photograph, so no material compresses its own
// highlights any more.
//
// The toe below is the one of Khronos Neutral, which the materials used to end
// with. It takes the haze of a dielectric's reflection out of dark paint and
// rubber. Its shoulder has moved to tone-curve.ts, behind bloom and exposure.
const toe = /* glsl */`vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  float dark = min( color.r, min( color.g, color.b ) );
  return color - ( dark < .08 ? dark - 6.25 * dark * dark : .04 );
}`
export const sceneToneMapping = T.CustomToneMapping

// Every opaque material that is lit by Three also reports in alpha how much of
// its colour is fill light (sky, bounce and reflections): alpha is 1 minus that
// share. Ambient occlusion darkens only the fill, and the sun's contact shadow
// only the rest. Whatever writes alpha 1 (lamps, unlit signs, the sky) takes
// neither, and a transparent layer in front pushes alpha towards 1 by itself.
export const fillShare = /* glsl */`
#ifdef OPAQUE
  {
    vec3 fillPart = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular;
    vec3 luma = vec3( .2126, .7152, .0722 );
    gl_FragColor.a = 1. - clamp( dot( fillPart, luma ) / max( dot( outgoingLight, luma ), 1e-4 ), 0., 1. );
  }
#endif
`

// The screen used to cut every colour at 0 and 1. A half float keeps what it is
// given: a negative channel would turn into NaN in the transfer curve and
// poison its pixel, its blur and its halo, and an infinite glint the same.
const written = 'gl_FragColor = linearToOutputTexel( gl_FragColor );'
const guarded = 'gl_FragColor = linearToOutputTexel( vec4( clamp( gl_FragColor.rgb, 0., 256. ), gl_FragColor.a ) );'

const plain = 'vec3 CustomToneMapping( vec3 color ) { return color; }'
// Install once on import, like the fog in aerial-fog.ts. The text changes for
// every program alike, so no material gains a variant.
if (T.ShaderChunk.tonemapping_pars_fragment.includes(plain)) {
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(plain, () => toe)
  if (!T.ShaderChunk.colorspace_fragment.includes(written)) throw Error('Unexpected Three chunk: colorspace_fragment')
  T.ShaderChunk.colorspace_fragment = T.ShaderChunk.colorspace_fragment.replace(written, () => guarded)
  for (const id of ['lambert', 'phong', 'toon', 'standard', 'physical'] as const) {
    const shader = T.ShaderLib[id]
    if (shader.fragmentShader.split('#include <opaque_fragment>').length !== 2) throw Error('Unexpected Three shader: ' + id)
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', () => '#include <opaque_fragment>' + fillShare)
  }
}

/** sRGB in and out of the picture, without a ceiling. Matches colorspace_pars_fragment. */
export const transferGLSL = /* glsl */`
  vec3 toLight(vec3 c) {
    c = max(c, 0.);
    return mix(pow(c * .9478672986 + .0521327014, vec3(2.4)), c * .0773993808, vec3(lessThanEqual(c, vec3(.04045))));
  }
  vec3 toDisplay(vec3 c) {
    c = max(c, 0.);
    return mix(pow(c, vec3(.41666)) * 1.055 - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308))));
  }
`
