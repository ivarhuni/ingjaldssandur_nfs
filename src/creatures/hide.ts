import * as T from 'three'
import { activeGraphics } from '../graphics'

// What an animal is made of. One program draws them all: short hair, locks of
// fleece, mane, horn, hoof, eye, bare skin and feathers, told apart by a number
// on each point. The skeletons of a herd are rows of one table, so a whole
// flock is a single draw and moves as one upload.

/** Texels of a row after the three of each bone: four colours with their shares, then what the wind and weather do. */
export const extras = 6
export const rowWidth = (bones: number) => bones * 3 + extras

const head = /* glsl */`
  attribute float beast;
  attribute vec4 joint, weight, mark, coat;
  uniform highp sampler2D herd;
  uniform float herdTime;
  vec3 unpack3(float n) { vec3 c = vec3(mod(n, 256.), mod(floor(n / 256.), 256.), floor(n / 65536.)) / 255.; return c * c; }
  vec4 herdAt(int i) { return texelFetch(herd, ivec2(i, int(beast + .5)), 0); }
`
// Stands in for begin_vertex and beginnormal_vertex. BONES is the count of them.
const pose = /* glsl */`
  vec4 skin0 = vec4(0.), skin1 = vec4(0.), skin2 = vec4(0.);
  ivec3 carriers = ivec3(joint.xyz + .5) * 3;
  int kind = int(joint.w + .5);
  skin0 = herdAt(carriers.x) * weight.x;
  skin1 = herdAt(carriers.x + 1) * weight.x;
  skin2 = herdAt(carriers.x + 2) * weight.x;
  if (weight.y > 0.) {
    skin0 += herdAt(carriers.y) * weight.y;
    skin1 += herdAt(carriers.y + 1) * weight.y;
    skin2 += herdAt(carriers.y + 2) * weight.y;
  }
  if (weight.z > 0.) {
    skin0 += herdAt(carriers.z) * weight.z;
    skin1 += herdAt(carriers.z + 1) * weight.z;
    skin2 += herdAt(carriers.z + 2) * weight.z;
  }
  vec4 self = herdAt(BONES * 3 + 4), air = herdAt(BONES * 3 + 5);
  vec3 body = position;
  // Ewe's horns, ram's horns or none.
  // A bird has two sets of wings: one spread, one folded.
  bool bare = (kind == 2 && self.w != 1.) || (kind == 3 && self.w != 2.) || (kind == 11 && self.w < .5) || (kind == 12 && self.w > .5);
  if (bare) body = vec3(0.);
  vec4 stood = vec4(body, 1.);
  vec3 out3 = vec3(dot(skin0, stood), dot(skin1, stood), dot(skin2, stood));
  // A lock hangs from its root. The wind and the animal's own bounce move the tip.
  if (kind == 1 || kind == 8) {
    float hang = mark.x * mark.x * mark.w * (kind == 8 ? .34 : .25);
    float turn = dot(out3.xz, vec2(.9, .55));
    float gust = .55 + .45 * sin(herdTime * .9 - turn * .35);
    float flutter = sin(herdTime * 5.2 - turn * 2.6 + mark.z * 6.3) * .5 + sin(herdTime * 8.7 + mark.z * 21.) * .28;
    out3.xz += hang * air.z * gust * (air.xy * .75 + vec2(-air.y, air.x) * flutter * .6);
    out3.y += hang * (self.y * .16 + air.z * flutter * .10);
    // Long hair streams out behind a running horse.
    if (kind == 8) out3.y += hang * air.z * min(2.2, length(air.xy)) * (.55 + .35 * flutter);
  }
  if (bare) out3 = vec3(0., -1e4, 0.);
`
const normals = /* glsl */`
  vec3 objectNormal = normalize(vec3(dot(skin0.xyz, normal), dot(skin1.xyz, normal), dot(skin2.xyz, normal)));
`
const paint = /* glsl */`
  vec4 main4 = herdAt(BONES * 3), low4 = herdAt(BONES * 3 + 1), spot4 = herdAt(BONES * 3 + 2), skin4 = herdAt(BONES * 3 + 3);
  // Which part of the coat this is: under the belly, on the face, on the legs.
  float second = clamp(max(max(coat.x * low4.w, coat.y * spot4.w), coat.z * skin4.w), 0., 1.);
  vec3 under = abs(low4.rgb);
  if (kind == 1) {
    // Wool never changes colour along one line: every lock has a height of its own. What is dark down there is peat brown, about half as light as the flank.
    float level = position.y - .20 * (mark.z - .5);
    second = clamp(max(coat.y * spot4.w, max(low4.w * (1. - smoothstep(.36, .50, level)), skin4.w * (1. - smoothstep(.28, .40, level)))), 0., 1.);
    under = max(under, main4.rgb * vec3(.34, .27, .20) * (1. - smoothstep(.50, .62, position.y)));
  }
  vCoat = mix(main4.rgb, under, second);
  // A blaze down the face, white socks.
  vTrim = vec2(low4.r < 0. ? 1. : 0., low4.g < 0. ? 1. : 0.);
  vSpot = vec4(spot4.rgb, coat.w - main4.w);
  vBare = abs(skin4.rgb);
  vLook = vec2(skin4.r < 0. ? 1. : 0., skin4.b < 0. ? 1. : 0.);
  if (kind == 10) {
    // Bill and legs have colours of their own, packed in two numbers no bird needs.
    vec3 legs3 = unpack3(spot4.w), tip3 = unpack3(skin4.w);
    vBare = coat.x > .5 ? legs3 : vBare;
    vSpot.rgb = coat.x > .5 ? legs3 : tip3;
    vCoat = vBare;
  }
  vMark = vec4(mark.xyz, float(kind));
  vOpen = weight.w;
  vRest = position;
  // Wet, snow, how far it faces the sky (below nought the ground), and mud: the wet and the mud share a number.
  float mire = floor(self.z * .5);
  vWeather = vec4(self.z - mire * 2., air.w, objectNormal.y, mire * .125);
  vBlink = self.x;
`
const varyings = /* glsl */`
  varying vec3 vCoat, vBare, vRest;
  varying vec4 vWeather;
  varying vec4 vSpot, vMark;
  varying float vOpen, vBlink;
  varying vec2 vLook, vTrim;
`

// Colour and gloss of the point, before any light.
const surface = /* glsl */`
  int kind = int(vMark.w + .5);
  float hideWrap = .14, hideBack = .10, hideGloss = 0., hidePower = 24., hideAo = vOpen, hideCurl = 0., hideSheen = 0.;
  {
    float edge = max(fwidth(vSpot.w), .012);
    vec3 fur = mix(vCoat, vSpot.rgb, 1. - smoothstep(-edge, edge, vSpot.w));
    vec3 q = vRest;
    float detail = 1. - smoothstep(.0012, .006, length(fwidth(q)));
    if (kind == 1 || kind == 8) {
      // Fibres run along a lock and part near its tip. Deep between the locks it is dark.
      float across = vMark.y, along = vMark.x, s = vMark.z * 57.;
      float w = fwidth(across), fine = 1. - smoothstep(.05, .30, w);
      float wave = across + .05 * sin(along * 13. + s);
      float fibre = hairNoise(vec2(wave * 9. + s, along * 2.2 + s)) * .55 + mix(.5, hairNoise(vec2(wave * 23. - s, along * 3.1)), 1. - smoothstep(.03, .14, w)) * .45;
      fibre = mix(.5, fibre, fine);
      // Light catches single strands: the shape of the lock is finer than its mesh.
      hideCurl = (hairNoise(vec2(wave * 9. + s + .35, along * 2.2 + s)) - hairNoise(vec2(wave * 9. + s - .35, along * 2.2 + s))) * fine;
      float depth = smoothstep(0., .55, along);
      float strand = kind == 8 ? .9 : .72;
      fur *= 1. + (fibre - .5) * strand;
      fur *= .84 + .32 * vMark.z;
      // The oldest wool, at the tips, is yellowed and a little dusty.
      if (kind == 1) {
        fur *= mix(vec3(1.), vec3(1.02, .965, .87), smoothstep(.35, 1., along) * .75);
        // Dark wool is bleached by a summer of sun: brown at the tips, nearly black at the root.
        float dim = 1. - smoothstep(.03, .22, max(fur.r, fur.b));
        fur = mix(fur, fur * 1.25 + vec3(.040, .027, .016), dim * smoothstep(.30, 1., along) * (.45 + .55 * vMark.z));
        // Whole locks differ: some have felted together, some are loose and pale.
        fur *= .93 + .14 * hairNoise(q.xy * 11. + q.zz * 9.);
        // The hem drags through wet grass, some locks deeper than others.
        fur *= mix(vec3(.90, .85, .76), vec3(1.), smoothstep(.24, .48, q.y + .20 * (vMark.z - .5)));
      }
      // Wool is loose: light comes in between the locks from every side, and the root of one is never black.
      hideAo *= mix(kind == 1 ? WOOL_ROOT : .34, 1., depth) * (.9 + .2 * fibre);
      hideWrap = kind == 1 ? .42 : .26;
      hideBack = (kind == 1 ? mix(.34, .62, smoothstep(.02, .3, fur.g)) : .5) * smoothstep(.2, 1., along);
      hideGloss = kind == 8 ? .22 * fibre : .015;
      hidePower = 18.;
      hideSheen = kind == 8 ? .14 : .09;
    } else if (kind == 0) {
      // Short hair, brushed back, over a nose of bare skin.
      float n = hairNoise(q.xz * vec2(420., 90.) + q.yy * vec2(130., 210.)) - .5;
      float m = hairNoise(q.zy * vec2(60., 75.) + q.xx * 40.) - .5;
      fur *= 1. + detail * n * .22 + m * .10;
      fur = mix(fur, vec3(.80, .74, .64) * (.92 + .16 * m), vMark.z * (q.y > .5 ? vTrim.x : vTrim.y));
      float nose = smoothstep(.25, .75, vMark.x);
      fur = mix(fur, vBare, nose);
      // The dark line round the eye.
      fur = mix(fur, vBare * .35, smoothstep(.30, .85, vMark.y) * .85);
      hideWrap = .16;
      hideBack = .16;
      hideGloss = mix(.10, .22, nose);
      // A brushed coat shines along its edges with the light of the sky.
      hideSheen = .22 * (1. - nose);
      hidePower = mix(12., 46., nose);
    } else if (kind == 2 || kind == 3) {
      // Rings of growth, darker in the grooves and pale at the tip.
      float ring = vMark.x * (kind == 3 ? 46. : 26.), wide = fwidth(ring);
      float groove = .5 + .5 * cos(ring * 6.283);
      float keep = 1. - smoothstep(.2, .7, wide);
      vec3 horn = mix(vec3(.30, .225, .145), vec3(.115, .085, .06), smoothstep(.55, 1., vMark.x));
      fur = horn * (1. - keep * .38 * groove * (1. - .6 * vMark.x)) * (.85 + .3 * hairNoise(vec2(vMark.y * 24., ring * .7)));
      hideGloss = .16; hidePower = 30.;
    } else if (kind == 4) {
      fur = vec3(.045, .038, .032) * (.8 + .5 * hairNoise(q.xy * vec2(40., 260.)));
      hideGloss = .10; hidePower = 28.;
    } else if (kind == 5) {
      vec2 e = (vMark.xy - .5) * 2.;
      float aa = clamp(length(fwidth(e)) * .5, .015, .5);
      float r = length(e);
      vec3 amber = mix(mix(vec3(.50, .335, .105), vec3(.20, .098, .024), smoothstep(.30, .86, r)), mix(vec3(.10, .042, .018), vec3(.03, .012, .006), smoothstep(.15, .80, r)), vLook.x) * (.72 + .56 * hairNoise(vec2(atan(e.y, e.x) * 11., r * 2.4)));
      vec3 white = vec3(.10, .055, .035);
      vec3 iris = mix(amber, white, smoothstep(.80 - aa, .80 + aa, r));
      // A sheep's pupil lies down, a horse's too; a bird's and a dog's is round.
      float pupil = vLook.y > .5 ? length(e) - .46 : length(max(abs(e) - vec2(.40, .055), 0.)) - .125;
      iris = mix(iris, vec3(.004, .003, .004), 1. - smoothstep(-aa, aa, pupil));
      // The upper lid throws its shadow on the ball.
      if (vLook.y < .5) iris *= 1. - .55 * smoothstep(.12, .66, e.y);
      float lid = smoothstep(-aa, aa, e.y - (1.02 - 2.1 * vBlink));
      fur = mix(iris, vCoat * .55, lid);
      hideGloss = mix(2.6, .02, lid); hidePower = 220.; hideAo = 1.; hideBack = 0.;
      // The sky stands in every eye, even in the shade.
      totalEmissiveRadiance += (1. - lid) * vec3(.55, .62, .70) * (1. - smoothstep(.14 - aa, .14 + aa, length(e - vec2(-.24, .34)))) * ambientLightColor * .5;
    } else if (kind == 7) {
      vec3 inner = mix(vec3(.50, .315, .255), fur, .42);
      fur = mix(fur, inner, (gl_FrontFacing ? 1. : 0.) * (1. - smoothstep(.55, 1., abs(vMark.y * 2. - 1.))));
      hideBack = .85; hideWrap = .3;
    }
    else if (kind == 9 || kind == 11 || kind == 12) {
      // Feathers lie in rows. On a wing the long ones stand side by side, each with a dark edge.
      float along = vMark.x, across = vMark.y, lines, rows;
      if (kind == 11) { lines = along * 24. + across * 1.6; rows = 1. - smoothstep(.34, .42, across); }
      else if (kind == 12) { lines = across * 11. + along * 2.; rows = 1. - smoothstep(.30, .40, along); }
      else { lines = 0.; rows = 1.; }
      float wide = fwidth(lines), f = fract(lines), keep = 1. - smoothstep(.15, .5, wide);
      float edge = smoothstep(0., .16, f) * (.86 + .14 * smoothstep(1., .6, f));
      if (kind != 9) fur *= mix(1., mix(.62, 1.06, edge), keep * (1. - rows));
      // Small ones over the arm and the body, like scales.
      vec2 s = kind == 9 ? vec2(vMark.y * 46., vMark.x * 30.) : kind == 11 ? vec2(along * 40., across * 13.) : vec2(across * 12., along * 24.);
      s.x += .5 * mod(floor(s.y), 2.);
      vec2 g = fract(s) - vec2(.5, .0);
      float scale2 = smoothstep(.42, .58, length(g * vec2(1., .8))), fine = 1. - smoothstep(.12, .45, fwidth(s.y));
      fur *= 1. - fine * rows * .11 * scale2;
      fur *= .94 + .12 * hairNoise(q.xz * 60. + q.yy * 40.);
      // Dun birds, and the gold on a plover's back.
      if (vBlink < 0. && (kind != 9 || vSpot.w < 0.)) fur *= mix(1., mix(.26, 1.2, smoothstep(.38, .66, hairNoise(q.xz * 105. + q.yy * vec2(70., 90.) + 3.7))), .8);
      // White wings against the sun glow, black ones do not.
      hideBack = kind == 11 ? mix(.5, 2., smoothstep(.15, .7, max(fur.r, fur.b))) : .22;
      hideWrap = kind == 11 ? .45 : .22;
      hideGloss = .10; hidePower = 16.;
      hideSheen = .16;
    } else if (kind == 10) {
      fur = mix(vBare, vSpot.rgb, smoothstep(.34, .38, vMark.x));
      // A puffin's bill has a yellow seam where the slate meets the orange.
      if (vLook.y > .5 && vBare.b > vBare.r * 1.25 && vSpot.r > vSpot.b * 6.) fur = mix(fur, vec3(.86, .62, .12), smoothstep(.25, .29, vMark.x) * (1. - smoothstep(.38, .42, vMark.x)));
      hideGloss = .8; hidePower = 60.; hideWrap = .2;
    }
    // Rain darkens and flattens wool. Snow lies where the back faces the sky.
    float soak = vWeather.x * (kind == 5 || kind == 4 ? 0. : 1.);
    fur *= mix(1., .62, soak);
    hideGloss += soak * .10;
    hideBack *= 1. - .5 * soak;
    float lying = vWeather.y * smoothstep(.45, .85, vWeather.z + (hairNoise(q.xz * 38.) - .5) * .5) * (kind == 5 ? 0. : 1.);
    fur = mix(fur, vec3(.86, .90, .96), lying);
    // Mud: on the hooves first, then up the shanks, and in the hem of the wool.
    if (vWeather.w > 0. && kind != 5) {
      float splash = hairNoise(q.xy * 34. + q.zz * 29.) * .6 + hairNoise(q.zy * 12. + q.xx * 15.) * .4;
      // Dried in the wool it is the brown of peat, lock by lock.
      fur = kind == 1 ? mix(fur, vec3(.16, .12, .08) * (.7 + .6 * splash), smoothstep(.0, .14, vWeather.w * (.50 + .4 * splash + .4 * vMark.z) - q.y + .02) * .6)
        : mix(fur, vec3(.062, .044, .028) * (.7 + .6 * splash), smoothstep(.0, .10, vWeather.w * (.62 + .5 * splash) - q.y) * .9);
    }
    diffuseColor.rgb = fur;
  }
`
const noise = /* glsl */`
  float hairHash(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float hairNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hairHash(i), hairHash(i + vec2(1., 0.)), f.x), mix(hairHash(i + vec2(0., 1.)), hairHash(i + vec2(1., 1.)), f.x), f.y);
  }
`
// Wool lets the light round the edge and through its tips. Eyes, noses and wet horn have a spark.
const light = /* glsl */`
  float gHideWrap, gHideBack, gHideGloss, gHidePower, gHideAo;
  void RE_Direct_Hide(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
    float facing = dot(geometryNormal, directLight.direction);
    float lit = max(0., (facing + gHideWrap) / ((1. + gHideWrap) * (1. + gHideWrap)));
    vec3 colour = BRDF_Lambert(material.diffuseColor);
    float shaded = mix(.42, 1., gHideAo);
    reflectedLight.directDiffuse += lit * shaded * directLight.color * colour;
    float against = max(0., -dot(geometryViewDir, directLight.direction));
    float rim = pow(1. - abs(dot(geometryNormal, geometryViewDir)), 2.);
    reflectedLight.directDiffuse += gHideBack * (against * against * (.25 + rim * .9) + rim * .10) * directLight.color * colour * 1.6;
    vec3 half3 = normalize(directLight.direction + geometryViewDir);
    float spark = pow(max(0., dot(geometryNormal, half3)), gHidePower) * step(0., facing);
    reflectedLight.directSpecular += gHideGloss * spark * directLight.color * .35;
  }
`

function skinned(shader: T.WebGLProgramParametersWithUniforms, bones: number, herd: T.Uniform<T.Texture>, time: T.Uniform<number>) {
  shader.uniforms.herd = herd
  shader.uniforms.herdTime = time
  shader.vertexShader = head.replaceAll('BONES', String(bones)) + shader.vertexShader
}

/** The drawn material and the one for the shadow map. They share the table of the herd. */
export function hideMaterials(bones: number, herd: T.Uniform<T.Texture>, time: T.Uniform<number>) {
  // Low keeps the plain shade of the wool.
  const low = activeGraphics().shader === 'low', root = low ? '.34' : '.56', below = low ? '0.' : '.12'
  const place = pose.replaceAll('BONES', String(bones)), tint = paint.replaceAll('BONES', String(bones))
  const make = (casts: boolean) => {
    const material = new T.MeshLambertMaterial({ side: T.DoubleSide })
    material.name = 'Creatures · hide'
    if (!casts) material.userData.castShadow = false
    material.customProgramCacheKey = () => 'creature-hide-' + bones + (low ? '-low' : '')
    material.onBeforeCompile = shader => {
      skinned(shader, bones, herd, time)
      shader.vertexShader = varyings + shader.vertexShader
        .replace('#include <beginnormal_vertex>', place + normals + tint)
        .replace('#include <begin_vertex>', 'vec3 transformed = out3;')
      shader.fragmentShader = `#define WOOL_ROOT ${root}\n#define WOOL_BELOW ${below}\n` + varyings + noise + shader.fragmentShader
        .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + light + '\n#undef RE_Direct\n#define RE_Direct RE_Direct_Hide\n')
        .replace('#include <color_fragment>', surface + 'gHideWrap = hideWrap; gHideBack = hideBack; gHideGloss = hideGloss; gHidePower = hidePower; gHideAo = hideAo;')
        // Both sides of a lock take the light of the side that shows.
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nif (kind == 7 || kind == 11 || (kind == 9 && !gl_FrontFacing)) normal *= gl_FrontFacing ? 1. : -1.;\nif (hideCurl != 0.) { vec3 along3 = dFdx(vViewPosition) * dFdy(vMark.y) - dFdy(vViewPosition) * dFdx(vMark.y); vec3 side3 = cross(along3, normal); float far3 = length(side3); if (far3 > 1e-9) normal = normalize(normal + side3 / far3 * hideCurl * .9); }\nvec3 nonPerturbedNormal = normal;')
        .replace('#include <aomap_fragment>', `#if NUM_HEMI_LIGHTS > 0
  // Locks hang: where the belly turns to the ground, they turn to the horizon. They have half the sky before them, and the lit grass around.
  if (kind == 1) reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * max(vec3(0.), hemisphereLights[0].skyColor - hemisphereLights[0].groundColor) * .8 * max(0., -dot(normal, hemisphereLights[0].direction));
#endif
vec3 under3 = reflectedLight.indirectDiffuse;
reflectedLight.indirectDiffuse *= gHideAo;
{
  // Light goes to and fro between the fibres until it has their own colour: wool in the shade is cream, not as blue as the sky.
  float wool3 = kind == 1 ? .66 : kind == 0 || kind == 7 || kind == 8 ? .42 : 0.;
  vec3 paint3 = max(diffuseColor.rgb, vec3(1e-3)), sky3 = reflectedLight.indirectDiffuse / paint3;
  reflectedLight.indirectDiffuse = mix(sky3, dot(sky3, vec3(.24, .56, .20)) * vec3(1.14, 1.03, .86), wool3) * paint3;
  float edge3 = 1. - abs(dot(normal, normalize(vViewPosition)));
  reflectedLight.indirectDiffuse += gHideAo * hideSheen * mix(ambientLightColor, vec3(dot(ambientLightColor, vec3(.24, .56, .20))), wool3) * edge3 * edge3 * edge3;
  // Pale wool that hangs over grass or snow takes back some of the light that lies there. Dark wool swallows it.
  if (kind == 1) reflectedLight.indirectDiffuse += WOOL_BELOW * under3 * mix(vec3(.92, 1., .76), vec3(1.), vWeather.y) * (smoothstep(.10, -.75, vWeather.z) * smoothstep(.06, .50, dot(vCoat, vec3(.24, .56, .20))));
}`)
    }
    return material
  }
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  depth.customProgramCacheKey = () => 'creature-depth-' + bones
  depth.onBeforeCompile = shader => {
    skinned(shader, bones, herd, time)
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', place + 'vec3 transformed = out3;')
  }
  return { casting: make(true), plain: make(false), depth }
}
