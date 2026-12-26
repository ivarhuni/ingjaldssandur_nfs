import * as T from 'three'
import { aerialUniforms } from '../aerial-fog'
import { coastRidge, coastRidgeGLSL } from '../coast-ridge'
import { farReflection, seesFjord } from '../far-coast'
import { slowNoise } from '../ground/noise'
import type { SkyLight } from '../sky'
import type { terrainFor } from '../terrain-height'
import { waterGLSL, waterLights } from './look'
import type { WaterMaps } from './river'

type Land = ReturnType<typeof terrainFor>

// Seconds between two waves on the strand. Their speed follows the depth, so
// they slow down, close up and grow steep over the last sixty metres.
const beat = 8.6, pace = 2 * Math.PI / beat
/** How the swell comes in. x: metres along the strand, d: metres out from the mean waterline, t: seconds. */
export const surfGLSL = /* glsl */ `
  float swellPhase(float x, float d, float t) {
    float bow = 1.7 * sin(.0127 * x + .023 * t) + 1.0 * sin(.0311 * x - .037 * t + 1.3) + .42 * sin(.087 * x + .05 * t);
    return ${(13.88 * pace).toFixed(4)} * sqrt(.046 * max(d,0.) + .16) + ${pace.toFixed(5)} * t + bow;
  }
  // Big waves come in groups, and never along the whole strand at once.
  float swellGroup(float x, float t) { return .70 + .22 * sin(.0171 * x + .079 * t) + .16 * sin(.041 * x - .117 * t + 2.); }
  // x: height, y: how broken it is, z: turns since the last crest, w: how steep the waves are here.
  vec4 swellAt(float x, float d, float t) {
    float phase = swellPhase(x,d,t), group = swellGroup(x,t), depth = .046 * max(d,0.) + .16;
    float steep = 1. - smoothstep(9.,85.,d), wish = .60 * group * pow(max(depth,.3) * .25, -.22), limit = .37 * depth + .02;
    float tall = min(wish,limit) * (1. - smoothstep(110.,250.,d));
    float s = pow(max(0.,.5 + .5 * cos(phase + .62 * steep * sin(phase))), 1. + 2.6 * steep);
    float open = tall * (2. * s - .75);
    // The last of it runs up the sand as a thin sheet, quick to come and slow to go.
    float up = swellPhase(x,7.,t) - .9;
    // Its front comes in lobes, each a little ahead of the next.
    float lobes = sin(.29 * x + 1.7 * sin(.11 * x + .05 * t)) + .6 * sin(.71 * x - .13 * t + 2. * sin(.19 * x));
    float sheet = -.02 + .40 * group * pow(max(0.,.5 + .5 * cos(up + .85 * sin(up))), 1.35) + .026 * lobes;
    float inside = smoothstep(1.,14.,d);
    return vec4(mix(sheet,open,inside), smoothstep(.62,1.02,wish / limit), fract(phase * .15915494), steep);
  }
`

function seaGeometry(land: Land) {
  const near = land.shoreline(0) > -1000
  const out = near
    ? [-24, -12, -9, -7, -5, -3.5, -2, -1, 0, 1, 2, 3.5, 5, 6.5, 8, 9.5, 11, 12.5, 14, 15.5, 17, 18.5, 20, 21.5, 23, 25, 27, 29, 31, 33.5, 36, 39, 42, 45.5, 49, 53, 57, 62, 67, 73, 80, 88, 97, 107, 119, 133, 150, 170, 200, 250, 540, 6000]
    : [-80, -30, 0, 12, 30, 80, 170, 540, 6000]
  const places: number[] = [], lies: number[] = [], indices: number[] = [], rows = out.length
  for (let x = -4800; x <= 4800;) {
    const shore = land.shoreline(x), sand = land.sand(x, shore + 14)
    for (const [row, d] of out.entries()) {
      const n = places.length / 3, z = shore - d
      places.push(x, 0, z)
      lies.push(d, d > 170 ? 7.8 + (d - 170) * .045 : -land.height(x, z), sand)
      if (row && n >= rows) indices.push(n - rows - 1, n - 1, n, n, n - rows, n - rows - 1)
    }
    x += Math.abs(x) > 1420 ? 80 : near ? 5 : 40
  }
  const mesh = new T.BufferGeometry(), up = new Int8Array(places.length)
  for (let i = 1; i < up.length; i += 3) up[i] = 127
  mesh.setAttribute('position', new T.Float32BufferAttribute(places, 3))
  mesh.setAttribute('normal', new T.BufferAttribute(up, 3, true))
  mesh.setAttribute('lie', new T.Float32BufferAttribute(lies, 3))
  mesh.setIndex(indices)
  mesh.userData.lanes = rows
  return mesh
}

const seaGLSL = /* glsl */ `
  varying vec3 vPlace, vLie;
  uniform highp sampler2D slowNoise;
  uniform vec2 origin;
  ${surfGLSL}
  #ifdef BAY
    uniform sampler2D farProfile;
    uniform vec2 farOffset;
    ${coastRidgeGLSL}
  #endif
  // The sky, and the mountains round the bay standing on their heads in it.
  vec3 bayIn(vec3 v, float blur, vec3 daylight) {
    v.y = max(.004,abs(v.y));
    vec3 seen = textureLod(skyCube, v, blur).rgb;
    #ifdef BAY
      vec2 ridge = seaRidge(vPlace.x, vLie.x, v.xz);
      float soft = .012 + .03 * blur, hill = smoothstep(.005,.03,ridge.x) * (1. - smoothstep(ridge.x - soft, ridge.x + soft, v.y));
      vec2 from = vPlace.xz + farOffset, to = from + v.xz * max(1300.,6150. - dot(from,v.xz));
      float bearing = atan(to.x,-to.y) * .63661977, far = textureLod(farProfile, vec2((180. * bearing + .5) / 181.,.5), 0.).r * .125;
      float across = smoothstep(.004,.033,far) * (1. - smoothstep(far - soft, far + soft, v.y)) * (1. - smoothstep(.91,1.,bearing));
      if (hill + across > 0.) {
        float up = clamp(v.y / max(.03,ridge.x),0.,1.);
        #ifdef WINTER
          vec3 near = vec3(.36,.37,.39);
        #else
          vec3 near = mix(vec3(.105,.122,.047), vec3(.098,.089,.077), smoothstep(.25,.75,up));
        #endif
        vec3 haze = textureLod(skyCube, normalize(vec3(v.x,.03,v.z)), 3.).rgb, lit = daylight * RECIPROCAL_PI;
        seen = mix(seen, mix(lit * vec3(.09,.085,.08), haze, .55), across);
        seen = mix(seen, mix(lit * near, haze, 1. - exp(-ridge.y / 8200.)), hill);
      }
    #endif
    return seen;
  }
`

const surface = /* glsl */ `
    vec3 ray = vPlace - cameraPosition;
    float range = length(ray);
    ray /= range;
    vec2 base = vPlace.xz + origin, dx = dFdx(base), dy = dFdy(base);
    float pixel = max(length(dx),length(dy)), thin = min(length(dx),length(dy));
    float out_ = vLie.x, sandy = vLie.z;
    vec4 slow = texture(slowNoise, base / 610.), broad = texture(slowNoise, base / 83.);
    // Gusts darken the bay in long lanes and leave it smooth between them.
    float gust = smoothstep(.30,.68, texture(slowNoise, (base + seconds * vec2(1.3,2.6)) * mat2(.96,.28,-.28,.96) / vec2(1700.,620.)).g + .35 * (slow.r - .5));
    #ifdef RAIN
      gust = .45 + .7 * gust;
    #endif
    float calm = mix(1., .62, 1. - smoothstep(20.,170.,out_));
    vec3 tall = vec3(.055 + .030 * gust, .045 + .060 * gust, .035 + .085 * gust) * calm;
    vec2 bendy = 26. * (slow.gb - .5);
    mat2 one = mat2(.93,.37,-.37,.93), two = mat2(.88,-.47,.47,.88), three_ = mat2(.98,-.17,.17,.98);
    vec4 long_ = wavesAt(one * base + bendy + seconds * vec2(0.,-6.1), one * dx, one * dy, 270.);
    vec4 mid = wavesAt(two * base - bendy.yx * .6 + seconds * vec2(0.,-3.0), two * dx, two * dy, 53.);
    vec4 fine = wavesAt(three_ * base + bendy * .3 + .8 * long_.xy + seconds * vec2(0.,-1.25), three_ * dx, three_ * dy, 9.1);
    vec2 grad = long_.xy * one * tall.x + mid.xy * two * tall.y + fine.xy * three_ * tall.z;
    vec3 seenBy = vec3(shows(pixel,270.),shows(pixel,53.),shows(pixel,9.1));
    float spread = .0011 + dot(tall * tall, 1. - seenBy * seenBy) + .004 * gust;
    // The swell that breaks on the strand.
    vec4 swell = vec4(0.);
    float reach = 1. - smoothstep(170.,250.,out_), climb = 0.;
    if (reach > 0.) {
      swell = swellAt(vPlace.x,out_,seconds);
      float e = .35 + .5 * min(pixel,4.);
      climb = (swellAt(vPlace.x,out_ + e,seconds).x - swellAt(vPlace.x,out_ - e,seconds).x) / (2. * e) * reach * (1. - smoothstep(3.,14.,pixel));
      grad.y -= climb;             // out to sea is towards -z
    }
    #ifdef RAIN
      grad += dropRings(base, seconds) * .30 * aerialVeil.y * (1. - smoothstep(12.,48.,range));
      spread += .003 * aerialVeil.y;
    #endif
    vec3 up = normalize(vec3(-grad.x,1.,-grad.y));
    float level = vPlace.y, deep = level + vLie.y;
    // Bars of sand along the strand, and patches of kelp and rock where there is no sand.
    deep += (.22 + .012 * max(0.,out_)) * (broad.r - .5) * smoothstep(3.,20.,out_) * 2.;
    float depth = max(0.,deep), film = smoothstep(-.004,.020,deep);
    vec3 bent = refract(ray, up, .752);
    float steepness = 1. / max(.55,-bent.y);
    vec2 bedAt = base + bent.xz * steepness * depth;
    vec4 grain = texture(slowNoise, bedAt / 7.1);
    vec3 sand = vec3(.52,.43,.295) * (.86 + .28 * grain.r) * mix(1.,.80,smoothstep(0.,.1,depth));
    // Ripple marks, crosswise to the waves.
    float marks = sin(bedAt.y * 21. + 5. * grain.g + 2.6 * broad.b * 6.);
    sand *= 1. + .10 * marks * (1. - smoothstep(.01,.10,pixel));
    vec3 weed = mix(vec3(.052,.043,.020), vec3(.105,.092,.066), smoothstep(.35,.65,grain.b));
    float kelp = clamp((1. - sandy) * 1.3 - .15, 0., 1.);
    kelp = max(kelp, smoothstep(.60,.74, broad.a + .25 * (slow.a - .5)) * smoothstep(1.4,3.,depth) * .85);
    vec3 own = mix(sand, weed, kelp);
    vec3 clear = exp(-vec3(.46,.090,.075) * depth * (steepness + 1.15));
    vec3 body = mix(vec3(.0085,.066,.092), vec3(.022,.150,.150), exp(-depth * .28)) * (.90 + .25 * slow.b);
    vec3 below = own * clear + body * (1. - clear);

    // White water: born where a wave breaks, carried in with it, left behind as lace that dissolves.
    float since = swell.z * ${beat.toFixed(2)}, breaks = swell.y * reach * smoothstep(-2.,6.,out_);
    float ragged = broad.r * .7 + broad.g * .6 - .65;
    float roller = breaks * max(exp(-since / 1.25), smoothstep(.90,.965,swell.z)) * (1.05 + 1.2 * ragged);
    float laid = breaks * (.78 * exp(-since / 3.6) + .20) * (.85 + 1.4 * ragged);
    float edge = level + vLie.y;                                    // how thick the sheet on the sand is
    float hem = (smoothstep(.040 + .02 * pixel,.008,edge) * .90 + .34 * smoothstep(.17,.02,edge)) * step(out_,14.) * (1. - smoothstep(6.,14.,out_));
    float much = max(max(roller,laid),hem * (.80 + 1.5 * ragged));
    float caps = long_.w * .55 + mid.w * .62 + .35 * fine.w + 2.1 * gust - 3.15;
    much = max(much, .75 * smoothstep(.0,1.1,caps) * smoothstep(120.,320.,out_) * (1. - smoothstep(1.2,7.,pixel)));
    much = clamp(much * film,0.,1.);
    // Foam goes with the water it lies on: in with the crest, out with the backwash.
    float sweep = -1.5 * sin(6.2831853 * swell.z) * smoothstep(60.,8.,out_);
    vec2 lay = vec2(base.x + .11 * seconds, base.y - sweep + .25 * seconds) + .45 * mid.xy;
    vec4 net = texture(laceTile, lay / vec2(8.3,5.1)), fizz = texture(laceTile, lay.yx / 1.9 + .2 * net.a);
    float field = .72 * net.r + .28 * fizz.r;
    float foam = foamCover(much, field, smoothstep(.12,1.2,pixel));
    vec3 lather = vec3(.82,.86,.87) * (.66 + .28 * fizz.b + .24 * field) * (1. - .22 * smoothstep(.5,1.,much) * step(.5,swell.z));
    diffuseColor.rgb = mix(below, lather, foam);
    vec3 bedUp = normalize(mix(vec3(0.,1.,.02), vec3(-grad.x * 1.3,1.,-grad.y * 1.3), clamp(foam + .4 * (1. - clear.g),0.,1.)));
`

const shine = /* glsl */ `
    ${waterLights}
    {
      vec3 eye = -ray, daylight = sunColour * sunSeen * .55 + skyFall;
      float facing = max(.02,dot(up,eye)), share = mirrorShare(facing,spread) * film;
      vec3 bounce = reflect(ray,up);
      bounce.y = abs(bounce.y) + .22 * sqrt(spread);
      vec3 image = bayIn(normalize(bounce), clamp(7. * sqrt(spread),0.,5.), daylight);
      float gather = min(textureGrad(laceTile, base * .19 + bent.xz * .3 + seconds * vec2(.013,.021), dx * .19, dy * .19).g,
                         textureGrad(laceTile, base.yx * .23 - seconds * vec2(.019,.011) + .10 * grad, dx.yx * .23, dy.yx * .23).g + .10);
      float threads = 1. + (4.6 * gather - .62) * smoothstep(.05,.5,depth) * exp(-.45 * depth) * (1. - smoothstep(.03,.30,pixel));
      reflectedLight.directDiffuse *= mix((1. - share) * threads,1.,foam);
      reflectedLight.indirectDiffuse *= mix(1. - share,1.,foam);
      // A thin crest with the light behind it glows green.
      float lip = smoothstep(.12,.5,swell.x) * smoothstep(.0,.10,climb) * reach;
      float behind = .25 + .75 * smoothstep(-.1,.9,dot(normalize(ray.xz),normalize(sunWay.xz)));
      reflectedLight.directDiffuse += (sunColour * sunSeen * behind + .5 * skyFall) * vec3(.012,.046,.040) * lip * (1. - foam);
      reflectedLight.indirectSpecular = image * share * (1. - .92 * foam);
      reflectedLight.directSpecular = sunColour * sunSeen * sunPath(eye,sunWay,grad,spread) * film * (1. - .9 * foam);
    }
`

/** The fjord, and the swell that breaks on the strand of Sæbólsvík. */
export function seaMesh(land: Land, light: SkyLight, winter: boolean, time: T.IUniform<number>, origin: T.Vector2, maps: WaterMaps) {
  const material = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, side: T.DoubleSide }), bay = seesFjord(land.track)
  material.name = 'Önundarfjörður · open water'
  material.userData.castShadow = false
  material.customProgramCacheKey = () => 'open-water-' + light + winter + bay
  const around = bay ? { ...coastRidge(land), ...farReflection(land.track) } : {}
  material.addEventListener('dispose', () => { for (const { value } of Object.values(around) as T.IUniform[]) if (value?.isTexture) value.dispose() })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, around, {
      waveTile: { value: maps.waves }, laceTile: { value: maps.lace }, skyCube: { value: maps.sky },
      sunWay: aerialUniforms.aerialSun, seconds: time, slowNoise: { value: slowNoise() }, origin: { value: origin },
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', () => '#include <common>\nattribute vec3 lie;\nvarying vec3 vPlace, vLie;\nuniform float seconds;\n' + surfGLSL)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = position;
        // Inland of the last run-up the sheet lies under the sand, or it would rise through the river's mouth.
        float zone = smoothstep(-12.,-9.,lie.x) * (1. - smoothstep(200.,250.,lie.x)) * (1. - smoothstep(700.,1300.,length(cameraPosition.xz - position.xz)));
        if (zone > 0.) transformed.y += swellAt(position.x,lie.x,seconds).x * zone;
        vPlace = transformed; vLie = lie;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', () => `#include <common>
        #define ${light.toUpperCase()}
        ${winter ? '#define WINTER' : ''}
        ${bay ? '#define BAY' : ''}
        ${waterGLSL}${seaGLSL}`)
      .replace('#include <map_fragment>', () => surface)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * bedUp);')
      .replace('#include <aomap_fragment>', () => shine)
  }
  const mesh = new T.Mesh(seaGeometry(land), material)
  mesh.name = 'Önundarfjörður | open water'
  mesh.userData.lanes = mesh.geometry.userData.lanes
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}
