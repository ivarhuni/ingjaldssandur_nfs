import * as T from 'three'
import { aerialUniforms } from '../aerial-fog'
import { groundMeans } from '../ground/means'
import { slowNoise } from '../ground/noise'
import { groundGLSL, groundUniforms } from '../material-library'
import type { SkyLight } from '../sky'
import type { terrainFor } from '../terrain-height'
import { deckGLSL, reflectDeck } from '../tidal-span'
import { waterGLSL, waterLights } from './look'
import { berth, berthMap, berths, streamGeometry } from './streams'
import { wakeGLSL, wakeUniforms } from './wakes'

type Land = ReturnType<typeof terrainFor>
export type WaterMaps = { waves: T.Texture, lace: T.Texture, skyline: T.Data3DTexture, skylineAt: T.Vector2, sky: T.CubeTexture }

const bedGLSL = /* glsl */ `
  varying vec3 vPlace;
  varying vec4 vFlow, vLie, vBanks;
  uniform highp sampler2D slowNoise, stones;
  uniform highp sampler3D skyline;
  uniform vec2 origin, skylineAt;
  #define point vPlace
  ${wakeGLSL}
  ${deckGLSL}
  // The valley as the water sees it: sky, mountains below their skyline, and the banks of its own cut.
  vec3 valleyIn(vec3 v, float blur, vec3 daylight, vec2 side) {
    v.y = max(.004, abs(v.y));
    vec3 seen = textureLod(skyCube, v, blur).rgb;
    vec2 at = vPlace.xz + skylineAt;
    vec2 ridge = textureLod(skyline, vec3(.5 + atan(v.x,v.z) * .15915494 + .5 / 128., .5 + at.y / (75. * 81.), .5 + at.x / (395. * 3.)), 0.).rg;
    // Rough water shows a strip of sky and hill rather than a line between them.
    float strew = .25 * max(0., blur - .3), soft = .010 + strew, hill = 1. - smoothstep(ridge.x - soft, ridge.x + soft, v.y);
    if (hill > 0.) {
      float up = clamp(v.y / max(.03, ridge.x), 0., 1.);
      #ifdef WINTER
        vec3 land = mix(vec3(.42,.43,.45), vec3(.30,.31,.33), smoothstep(.45,.8,up));
      #else
        vec3 land = mix(vec3(.105,.122,.047), vec3(.098,.089,.077), smoothstep(.30,.78,up + .10 * sin(9. * v.x + 14. * up)));
      #endif
      vec3 haze = textureLod(skyCube, normalize(vec3(v.x,.03,v.z)), 3.).rgb;
      land = mix(land * daylight * RECIPROCAL_PI, haze, 1. - exp(-ridge.y * 5100. / 8200.));
      seen = mix(seen, land, hill);
    }
    float toward = dot(v.xz, side), tall = toward > 0. ? vBanks.y : vBanks.x;
    float away = (vBanks.z + 1.6 - sign(toward) * vLie.x) / max(.04, abs(toward));
    float bank = 1. - smoothstep(tall * .55 - strew * away, tall * 1.05 + .05 + strew * away, v.y * away);
    vec3 turf = daylight * RECIPROCAL_PI * mix(vec3(.10,.095,.08), vec3(.105,.125,.045), smoothstep(.15,.6, v.y * away / max(.2, tall)));
    #ifdef WINTER
      turf = daylight * RECIPROCAL_PI * vec3(.34,.35,.37);
    #endif
    return mix(seen, turf, bank * step(.15, tall) * .92);
  }
`

const surface = /* glsl */ `
    vec3 ray = vPlace - cameraPosition;
    float range = length(ray);
    ray /= range;
    vec2 base = vPlace.xz + origin, dx = dFdx(base), dy = dFdy(base);
    float pixel = max(length(dx),length(dy));
    // Across the stream and up it: the water runs along these at every bend.
    vec2 q = vLie.xy, qx = dFdx(q), qy = dFdy(q);
    vec2 down = normalize(vFlow.xy), side = vec2(down.y,-down.x);
    float speed = vFlow.z, white = vFlow.w;
    vec4 broad = texture(slowNoise, base / 47.), small = texture(slowNoise, base / 9.3);
    // Past the beach the stream dips under the sea (streams.ts). It ends there, unevenly, before its last row would lie on the waves like a plank.
    if (vPlace.y < -.10 + .16 * (small.r - .5) + .10 * (broad.g - .5)) discard;
    // The pattern travels with its own thread of the stream, then hands over to a fresh one.
    float beat = seconds / 2.8 + 2.3 * broad.r, fa = fract(beat), fb = fract(beat + .5), late = abs(2. * fa - 1.);
    vec2 qa = q + vec2(floor(beat) * 1.37, speed * 2.8 * (fa - .5)), qb = q + vec2(floor(beat + .5) * 1.91 + 5.3, speed * 2.8 * (fb - .5));
    float whole = 1. / sqrt(late * late + (1. - late) * (1. - late));
    float lively = smoothstep(.7,2.6,speed);
    vec3 tall = vec3(mix(.020,.075,lively) + .11 * white, mix(.016,.070,lively) + .10 * white, .055 * lively + .16 * white + .03);
    vec4 wide = mix(wavesAt(qa,qx,qy,7.3), wavesAt(qb,qx,qy,7.3), late) * whole;
    vec4 fine = mix(wavesAt(qa,qx,qy,2.1), wavesAt(qb,qx,qy,2.1), late) * whole;
    // Waves that stand still over the stones below while the water runs through them.
    vec4 stand = wavesAt(q * vec2(1.,.72) + vec2(.2 * sin(seconds * .7), .16 * seconds), qx, qy, 11.);
    vec2 rise = wide.xy * tall.x + fine.xy * tall.y + stand.xy * tall.z;
    float crest = wide.z * tall.x + fine.z * tall.y * .5 + stand.z * tall.z;
    vec3 seenBy = vec3(shows(pixel,7.3),shows(pixel,2.1),shows(pixel,11.));
    float spread = .0009 + dot(tall * tall, 1. - seenBy * seenBy);
    // Step by step the river goes down over its sills. From afar the moon would light every other step, and the river is a ladder: there the steps are only roughness.
    float eased = smoothstep(120.,380.,range);
    rise.y += vLie.w * 1.25 * (1. - .85 * eased);
    spread = mix(spread, .030, .85 * eased);

    // Every stone parts the stream: a cushion before it, two folds behind it and a quiet, foaming lee.
    #ifdef RAIN
      { vec2 rung = dropRings(base, seconds) * .30 * aerialVeil.y * (1. - smoothstep(12.,48.,range)); rise += vec2(dot(rung,side),-dot(rung,down)); spread += .003 * aerialVeil.y; }
    #endif
    float folds = 0., lee = 0., collar = 0., standing = 0.;
    if (range < 190.) {
      int cell = int(floor(q.y / ${berth.toFixed(1)})), row = int(vBanks.w + .5);
      for (int i = -1; i < 4; i++) {
        int k = cell + i;
        if (k < 0 || k >= ${berths}) continue;
        vec4 s = texelFetch(stones, ivec2(k,row), 0);
        if (s.z <= 0.) continue;
        vec2 to = vec2(q.x - s.x, s.y - q.y);
        float r = s.z, past = max(0., to.y), l = length(to);
        float tail = exp(-past / (1.4 + 5.5 * r)) * smoothstep(-.5 * r, .6 * r, to.y) * lively;
        float fold = abs(to.x) - .82 * r - .21 * past, thick = .05 + .05 * past + pixel;
        folds += tail * exp(-fold * fold / (thick * thick));
        rise.x += sign(to.x) * tail * .34 * fold / thick * exp(-fold * fold / (thick * thick));
        lee = max(lee, tail * smoothstep(1.15 * r, .3 * r, abs(to.x)));
        float ring = l - r * (1.18 + .25 * small.r);
        collar = max(collar, smoothstep(.16 + r * .25, 0., abs(ring)) * mix(.55, 1., smoothstep(.2,-.7, to.y / r)) * (.35 + .65 * lively));
        standing += exp(-pow((l - 1.5 * r) / (.5 * r), 2.)) * smoothstep(.3,-.6, to.y / r) * r;
      }
    }

    // How deep it is here: the plan of the river, then the lie of the gravel, then each stone.
    float deep = vLie.z + .20 * (broad.g - .5) + .13 * (small.b - .5);
    vec4 wake = wakeIn(vPlace.xz);
    vec2 grad = rise.x * side - rise.y * down + wake.xy;
    vec3 up = normalize(vec3(-grad.x,1.,-grad.y));
    vec3 bent = refract(ray, normalize(vec3(-.6 * grad.x,1.,-.6 * grad.y)), .752);
    vec2 bedAt = base + bent.xz / max(.5,-bent.y) * max(0.,deep);
    vec3 own = mix(vec3(.232,.232,.224), vec3(.372,.342,.288), smoothstep(.32,.74, broad.b + .7 * (small.a - .5))) * (.84 + .34 * small.r);
    vec2 bedSlope = vec2(0.);
    float open = 1.;
    if (range < 210. && deep < 2.) {
      float far = smoothstep(120.,210.,range);
      Ground g = ground(GROUND_GRAVEL_LOOSE, bedAt * .6, dx * .6, dy * .6);
      Ground c = ground(GROUND_GRAVEL_LOOSE, bedAt * .145 + 3.7, dx * .145, dy * .145);
      float cobbled = smoothstep(.30,.62, small.g + .5 * broad.a - .25);
      vec3 tone = mix(g.colour, c.colour * mix(1., .55 + .9 * dot(g.colour / groundMean[GROUND_GRAVEL_LOOSE], vec3(.333)) * .5, .5), cobbled) / groundMean[GROUND_GRAVEL_LOOSE];
      own *= mix(clamp(mix(vec3(dot(tone,vec3(.3,.6,.1))), tone, .6), .12, 2.8), vec3(1.), far);
      float knob = mix(g.height * 1.6 - .035, c.height * 5.2 - .10, cobbled);
      deep -= knob * (1. - far) * .75;
      bedSlope = mix(g.slope, c.slope, cobbled) * (1. - far);
      open = mix(mix(g.open, c.open, cobbled), 1., far);
    }
    float wet = smoothstep(-.010, .030, deep), depth = max(0., deep);
    // Close by one looks between the ripples at the stones. From the air every ripple bends the look another way, and the river has the colour of its water.
    float sunk = 1. + 2.4 * smoothstep(70.,240.,range) * smoothstep(.04,.18,-ray.y);
    // Moss and brown algae on what never dries.
    own = mix(own, own * vec3(.62,.60,.30) * 1.25, .55 * smoothstep(.12,.55,depth) * smoothstep(.35,.7,broad.a));
    own *= mix(1., .56, smoothstep(-.16,-.01,deep));
    #ifdef SUNSET
      // A low red sun gives green water nothing to give back: without this the river turns into a brown road between its bars.
      sunk *= 1.15;
      float lit = 1. + 1.4 * smoothstep(70.,240.,range) * smoothstep(.04,.18,-ray.y);
    #else
      const float lit = 1.;
    #endif
    vec3 clear = exp(-vec3(.46,.125,.150) * depth * sunk * (1. / max(.55,-bent.y) + 1.1));
    vec3 body = vec3(.046,.128,.126) * (.8 + .4 * small.a) * lit;
    vec3 below = own * clear * mix(vec3(1.), vec3(.80,1.,.96), wet) + body * (1. - clear) * wet;

    // White where it falls, where it parts and where it touches.
    float touch = smoothstep(.075,.0,abs(deep - .015)) * (.25 + .5 * lively);
    float torn = small.g * .8 + broad.r * .5 - .62;
    float much = white * (.86 + .9 * torn) + .62 * folds + .55 * lee * (.6 + .5 * lively) + .78 * collar * (.5 + .5 * lively) + touch * .55 + .22 * lively * smoothstep(1.3,2.4,crest * 9.) + .8 * wake.z;
    much = clamp(much * wet, 0., 1.);
    float froth = mix(textureGrad(laceTile, qa / vec2(2.3,3.6), qx / vec2(2.3,3.6), qy / vec2(2.3,3.6)).r, textureGrad(laceTile, qb / vec2(2.3,3.6), qx / vec2(2.3,3.6), qy / vec2(2.3,3.6)).r, late);
    vec4 bubbles = textureGrad(laceTile, qa / .83, qx / .83, qy / .83);
    froth = .70 * froth + .30 * bubbles.r;
    float foam = foamCover(much, froth, smoothstep(.05,.5,pixel));
    vec3 lather = vec3(.80,.84,.85) * (.62 + .30 * bubbles.b + .30 * froth) * (.86 + .5 * clamp(crest * 3., -.3, .3));

    #ifdef WINTER
      // Ice grows out from the banks and from every stone, and leaves the current open.
      float shelf = .30 - deep + .5 * (broad.g - .5) + .35 * (small.r - .5) - .25 * lively - .4 * white;
      float iced = smoothstep(.0,.05,shelf), rim = smoothstep(.09,.02,abs(shelf - .03));
      vec3 ice = mix(vec3(.46,.58,.62), vec3(.80,.84,.88), smoothstep(.10,.34, shelf + .3 * (small.b - .5))) + .10 * rim;
      below = mix(below, ice, iced); foam *= 1. - iced; wet *= 1. - .82 * iced; bedSlope *= 1. - iced; clear *= 1. - iced;
      grad *= 1. - .8 * iced;
    #endif
    diffuseColor.rgb = mix(below, lather, foam);
    vec3 bedUp = normalize(vec3(-bedSlope.x * .8,1.,-bedSlope.y * .8));
    bedUp = normalize(mix(bedUp, normalize(vec3(-grad.x * 1.6,1.,-grad.y * 1.6)), max(foam, .5 * wet * (1. - clear.g))));
`

const shine = /* glsl */ `
    ${waterLights}
    {
      vec3 eye = -ray, daylight = sunColour * sunSeen * .55 + skyFall;
      // Facets that look away are hidden behind their neighbours when the view is flat.
      float facing = max(.02, dot(up, eye)), share = mirrorShare(facing, spread) * wet;
      // Seen down on from the air the river gives back less of the sky and more of its own colour; at dusk it would be a pink road.
      #ifdef SUNSET
        share *= 1. - .62 * smoothstep(70.,240.,range) * smoothstep(.04,.18,-ray.y);
      #else
        share *= 1. - .25 * smoothstep(70.,240.,range) * smoothstep(.04,.18,-ray.y);
      #endif
      vec3 bounce = reflect(ray, up);
      // Seen from afar only the sides of the ripples that lean this way are in view, and they look up:
      // the water carries the sky above its own banks (mean slope of what one sees of a rough surface).
      bounce.y = abs(bounce.y) + 2. * spread / (facing + .8 * sqrt(spread));
      float blur = clamp(5.2 * sqrt(spread) + .3, 0., 5.);
      vec3 image = valleyIn(normalize(bounce), blur, daylight, side);
      if (deckCentre.w > 0.) image = mix(image, daylight * vec3(.022,.021,.020), .85 * spanHit(bounce, .33 + 1.4 * sqrt(spread)));
      // Light the waves gather on the bed, in threads that never rest.
      float gather = min(textureGrad(laceTile, base * .31 + bent.xz * .2 + seconds * vec2(.020,.031), dx * .31, dy * .31).g,
                         textureGrad(laceTile, base.yx * .37 - seconds * vec2(.027,.018) + .12 * grad, dx.yx * .37, dy.yx * .37).g + .10);
      float lens = 1. + (4.6 * gather - .62) * smoothstep(.02,.22,depth) * exp(-1.1 * depth) * (1. - smoothstep(.02,.16,pixel)) * wet;
      lens += wake.w * smoothstep(.02,.22,depth) * wet;
      reflectedLight.directDiffuse *= mix((1. - share) * lens, 1., foam) * mix(open, 1., .5);
      reflectedLight.indirectDiffuse *= mix((1. - share) * open, 1., foam);
      reflectedLight.indirectSpecular = image * share * (1. - .9 * foam);
      reflectedLight.directSpecular = sunColour * sunSeen * sunPath(eye, sunWay, -vec2(-grad.x,-grad.y), spread) * wet * (1. - .85 * foam * (1. - .6 * eased));
    }
`

/** Áin and the brooks that run into it. */
export function riverMesh(land: Land, light: SkyLight, winter: boolean, time: T.IUniform<number>, origin: T.Vector2, maps: WaterMaps) {
  const material = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, side: T.DoubleSide })
  material.name = 'Áin · running water'
  material.userData.castShadow = false
  material.customProgramCacheKey = () => 'running-water-' + light + winter
  const deck = { deckCentre: { value: new T.Vector4() }, deckAcross: { value: new T.Vector3() } }
  // Finds the nearest bridge for the lens that looks (tidal-span.ts).
  reflectDeck(Object.assign(material, { uniforms: deck }) as unknown as T.ShaderMaterial, land)
  const table = berthMap(land)
  material.addEventListener('dispose', () => table.dispose())
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, groundUniforms, deck, wakeUniforms, {
      waveTile: { value: maps.waves }, laceTile: { value: maps.lace }, skyCube: { value: maps.sky }, skyline: { value: maps.skyline }, skylineAt: { value: maps.skylineAt },
      sunWay: aerialUniforms.aerialSun, seconds: time, slowNoise: { value: slowNoise() }, stones: { value: table }, origin: { value: origin },
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 flow, lie, banks;\nvarying vec3 vPlace;\nvarying vec4 vFlow, vLie, vBanks;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlace = position; vFlow = flow; vLie = lie; vBanks = banks;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', () => `#include <common>
        #define ${light.toUpperCase()}
        ${winter ? '#define WINTER' : ''}
        ${waterGLSL}${groundGLSL}${groundMeans}${bedGLSL}`)
      .replace('#include <map_fragment>', () => surface)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * bedUp);')
      .replace('#include <aomap_fragment>', () => shine)
  }
  const mesh = new T.Mesh(streamGeometry(land), material)
  mesh.name = 'Áin | running water'
  mesh.receiveShadow = true
  return mesh
}
