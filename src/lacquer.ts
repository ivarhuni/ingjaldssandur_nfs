import { MathUtils, type Color, type MeshPhysicalMaterial } from 'three'
import { activeGraphics } from './graphics'
import { surround, surroundImage } from './surroundings'

// Paint as a car has it. Metal flakes lie under a tinted layer: seen straight
// on, light passes little of the tint and comes back bright, and where a panel
// turns away it crosses more and more of it and goes deep and dark. The clear
// coat on top mirrors what really stands round the car (src/surroundings.ts).
// Signs on the wrap are vinyl under the same coat: a little duller, with an edge
// one can feel. An older car wears solid enamel, one colour all the way through.

const place = /* glsl */`
  #include <begin_vertex>
  lacquerPlace = position;
`

const header = /* glsl */`
  varying vec3 lacquerPlace;
  uniform vec3 lacquerTint;
  float lacquerPaint = 1.;
  ${surroundImage}
  vec3 lacquerHash(vec3 p) { p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p,p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
`

const layers = (peelDepth: string) => /* glsl */`
  #include <clearcoat_normal_fragment_maps>
  {
    // Dust and print cover the flakes.
    vec3 off = diffuseColor.rgb - lacquerTint;
    lacquerPaint = 1. - smoothstep(.0016,.03,dot(off,off));
    float facing = clamp(dot(normalize(vViewPosition),normal),.18,1.);
    #ifdef LACQUER_SOLID
      float silver = 0., depth = mix(1.,1.25,1. - facing), lift = .76;
    #else
      // Silver is bare aluminium under clear coat: it gives back more of the sky than a
      // tinted layer does, and does not go dark where it turns away.
      float silver = smoothstep(.10,.26,dot(lacquerTint,vec3(.2126,.7152,.0722)));
      float depth = mix(.84,mix(1.9,1.15,silver),1. - facing), lift = mix(1.22,1.62,silver);
    #endif
    diffuseColor.rgb = pow(max(diffuseColor.rgb,.0004),vec3(mix(1.,depth,lacquerPaint))) * mix(1.,lift,lacquerPaint);
    #ifdef LACQUER_FINE
    {
      // Sprayed paint is never quite flat: seen close, the mirror image swims a little.
      vec3 w = mat3(.86,.31,-.41, -.35,.93,.12, .36,-.20,.91) * lacquerPlace * 520.;
      float calm = 1. - smoothstep(.16,.62,max(length(dFdx(w)),length(dFdy(w))));
      if (calm > 0.) {
        // Crooked waves over one another, so that nothing in it repeats.
        vec3 peel = .62 * sin(w + 2.4 * sin(w.yzx * .61 + 1.3)) + .38 * sin(w.zxy * 1.73 + 1.9 * sin(w * .43));
        clearcoatNormal = normalize(clearcoatNormal + calm * ${peelDepth} * (peel - normal * dot(peel,normal)));
      }
      // Vinyl is a tenth of a millimetre thick. Its rim catches the light.
      vec3 ex = dFdx(-vViewPosition), ey = dFdy(-vViewPosition), s = cross(ey,normal), t = cross(normal,ex);
      float area = dot(ex,s), step_ = .00016 * (1. - smoothstep(1.2,4.5,length(vViewPosition)));
      vec3 slope = sign(area) * (dFdx(lacquerPaint) * s + dFdy(lacquerPaint) * t) / max(abs(area),1e-9) * step_;
      clearcoatNormal = normalize(clearcoatNormal + slope * min(1.,.5 / max(length(slope),1e-4)));
    }
    #endif
    metalnessFactor *= lacquerPaint * (1. - .12 * silver);
    roughnessFactor = mix(max(roughnessFactor,.46),roughnessFactor,lacquerPaint);
  }
`

const coat = /* glsl */`
  #include <lights_physical_fragment>
  material.clearcoatRoughness = mix(max(material.clearcoatRoughness,.13),material.clearcoatRoughness,lacquerPaint);
`

// The flakes themselves, for whoever stands at arm's length. Only where the light already
// glances off the paint: some catch more of it, each in a shade of its own. Two metres
// away they have melted into the colour, so they never turn to noise.
const flakes = /* glsl */`
  #include <aomap_fragment>
  #if defined(LACQUER_FINE) && !defined(LACQUER_SOLID)
  {
    vec3 at = lacquerPlace * 1150.;
    float near = lacquerPaint * (1. - smoothstep(.75,1.9,length(vViewPosition))) * (1. - smoothstep(.22,.55,max(length(dFdx(at)),length(dFdy(at)))));
    if (near > 0.) {
      vec3 cell = floor(at), chance = lacquerHash(cell), off = fract(at) - .5 - .5 * (lacquerHash(cell + 19.) - .5);
      float glint = smoothstep(.62,1.,chance.x) * (1. - smoothstep(.05,.42,length(off)));
      vec3 shade = mix(vec3(1.),mix(vec3(1.25,.92,.72),vec3(.80,.98,1.28),chance.y),.6);
      reflectedLight.directSpecular *= mix(vec3(1.),.86 + 4.2 * glint * shade,near);
      reflectedLight.indirectSpecular *= mix(vec3(1.),.94 + 1.5 * glint * shade,near);
    }
  }
  #endif
`

const mirror = /* glsl */`
  ${flakes}
  {
    vec3 ray = inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
    float skyShare = computeSpecularOcclusion(saturate(dot(geometryClearcoatNormal,geometryViewDir)),openSky,material.clearcoatRoughness);
    clearcoatSpecularIndirect = surroundLight(point,ray,material.clearcoatRoughness * 5.) * skyShare
      * EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,material.clearcoatF0 * 1.5,material.clearcoatF90,material.clearcoatRoughness);
  }
`

/** Turns a painted material of a modelled body into real lacquer. Goes on before bakedLight, whose shade it uses. solid is enamel without flakes, as cars had it into the nineties. */
export function lacquer<M extends MeshPhysicalMaterial>(material:M,tint:Color,solid=false) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey(), fine = activeGraphics().shader === 'high'
  // A pale paint is a pearl: solid colour with a little shimmer. As metal it would turn to copper.
  const pale = MathUtils.smoothstep(.2126 * tint.r + .7152 * tint.g + .0722 * tint.b, .34, .62)
  material.metalness = solid ? 0 : .86 - .66 * pale
  material.roughness = solid ? .42 : .38
  material.clearcoat = 1
  material.clearcoatRoughness = .03
  // Pigment and coat are one resin: only the surface of enamel shines, nothing below it.
  material.specularIntensity = solid ? .12 : 1
  // Whoever adds a polish of its own to painted panels leaves this one alone.
  material.userData.lacquer = true
  material.customProgramCacheKey = () => key + '-lacquer' + (solid ? '-solid' : '') + (fine ? '-fine' : '')
  material.onBeforeCompile = (shader,renderer) => {
    compile.call(material,shader,renderer)
    Object.assign(shader.uniforms,surround,{lacquerTint:{value:tint}})
    shader.vertexShader = 'varying vec3 lacquerPlace;\n' + shader.vertexShader.replace('#include <begin_vertex>',place)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>','#include <common>\n' + (solid ? '#define LACQUER_SOLID\n' : '') + (fine ? '#define LACQUER_FINE\n' : '') + header)
      .replace('#include <clearcoat_normal_fragment_maps>',layers(solid ? '.0014' : '.0026')).replace('#include <lights_physical_fragment>',coat).replace('#include <aomap_fragment>',mirror)
  }
  return material
}
