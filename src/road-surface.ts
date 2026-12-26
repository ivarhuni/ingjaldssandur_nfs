import * as THREE from 'three'
import { activeGraphics } from './graphics'
import type { ValleySky } from './galvanized'
import { trimCourseDraw } from './course-culling'
import { gridHeader, gridReflections, gridUniforms } from './grid-reflections'
import { moonlitGravel, gravelLightSpill, roadLightUniforms, roadLightReflections, type RoadLights } from './road-reflections'
import { nightShare } from './lamp-light'
import { litSnow, paintedSnow, raisedSnow } from './snow-edge'
import type { Racer, Track } from './types'
import { localGridSize } from './grid-size'
import { gravelSteps, gravelTexture, packedStone, siltPrint } from './road-gravel'
import { drain, type Steps } from './steps'
import { aggregateDetail, gravelSunlight } from './road-aggregate'
import { airstrip, runwayBlend } from './airstrip'
export { runwayBlend } from './airstrip'
import { approach, bridge, deckHalfLength, descentWidth, isDescent, runout } from './descent'
import { terrainFor } from './terrain-height'
import { makeTrackFrame } from './tracks'
import { skyDirection, type SkyLight } from './sky'

import { onGravel } from './road-kind'
export { onGravel } from './road-kind'
import { gravelRoad } from './ground/road'
import { hasMaterial } from './material-library'

// The ribbon, tyre imprints and airborne grit share these height samples.
export function roadStations(track: Track) {
  const descent = isDescent(track)
  const start = descent ? -approach : 0
  const span = track.length + (descent ? approach + runout : 0)
  return { descent, start, span, segments: Math.ceil(span / 2) }
}

export function gateHalfSpan(track: Track) {
  if (track.id === 'airport') return airstrip.width / 2 + 1.6
  // A wider truss at Sæból frames the church from the starting grid.
  return track.width / 2 + (track.id === 'saebol' ? 3.5 : 1.75)
}

// R/G are independent gravel normals, B is a coarse stone aggregate, A is a
// tileable low-frequency field for oil, standing water and chipped edges.
const grainSize = 256
let grain: Uint8Array<ArrayBuffer> | undefined
let silt: Uint8Array<ArrayBuffer> | undefined

function aggregatePixels() {
  const size = grainSize
  const data = new Uint8Array(size * size * 4)
  let state = 37717
  function byte() {
    state = Math.imul(1664525, state) + 1013904223 | 0
    return state >>> 24
  }
  const salt = new Uint8Array(size * size)
  const field = new Uint8Array(16 * 16)
  for (let i = 0; i < salt.length; ++i) salt[i] = byte()
  for (let i = 0; i < field.length; ++i) field[i] = byte()
  const stone = (x: number, y: number) => salt[(x & 255) + ((y & 255) << 8)]
  const sample = (x: number, y: number) => field[(x & 15) + ((y & 15) << 4)]
  const ease = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const j = (x + y * size) * 4
      const u = x >> 4, v = y >> 4
      const dx = ease((x & 15) / 16), dy = ease((y & 15) / 16)
      data[j] = byte()
      data[j + 1] = byte()
      data[j + 2] = (stone(x, y) * 3 + stone(x - 1, y) + stone(x, y - 1) + stone(x - 1, y - 1)) / 6
      data[j + 3] = ((1 - dx) * sample(u, v) + dx * sample(u + 1, v)) * (1 - dy)
        + ((1 - dx) * sample(u, v + 1) + dx * sample(u + 1, v + 1)) * dy
    }
  }
  return data
}

/** The prints of the road ahead of its material, a little at a time. */
export function* roadPrints(track: Track): Steps<void> {
  if (!onGravel(track)) return
  grain ??= aggregatePixels()
  yield
  if (activeGraphics().shader !== 'low') silt ??= yield* siltPrint(grain,grainSize)
  yield* gravelSteps()
}

function aggregate(detailed: boolean, washed = detailed) {
  // Keep the deterministic pixels, but give each scene its own disposable map.
  grain ??= aggregatePixels()
  const pixels = washed ? silt ??= drain(siltPrint(grain,grainSize)) : grain
  const map = new THREE.DataTexture(pixels.slice(), grainSize, grainSize)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = detailed ? Math.min(8, activeGraphics().filter) : 4
  map.needsUpdate = true
  return map
}

const pavement = /* glsl */ `
  // Coordinates in metres along the strip. Keep the origin at the timing line.
  float x = vMapUv.x;
  float y = vMapUv.y;
  #ifdef DESCENT
    // Open stations through both gates. The first is just ahead of the car.
    float s = y < lap * .5 ? y - 2.5 : y - lap;
    float width = vRoad.w;
  #else
    float s = y - step(lap * 0.5, y) * lap;
    float width = mix(halfWidth, runwayHalf, vRoad.w);
  #endif
  float edge = abs(x) - width;
  float px = max(0.005, 0.52 * fwidth(x));
  float py = max(0.005, 0.52 * fwidth(y));
  vec4 grit = texture2D(map, vMapUv * tiling(0.183, 0.224));
  vec4 chip = texture2D(map, vMapUv * tiling(0.058, 0.071));
  vec4 tar = texture2D(map, vMapUv * tiling(0.36, 0.031));
  vec4 water = texture2D(map, vMapUv * tiling(0.047, 0.021));
  float grain = 0.65 * grit.b + 0.35 * chip.b;
  #ifdef GRAVEL_RELIEF
    // Keep the long wash channels and let subpixel grains fall back to the
    // average of the print. The two footprints differ most at grazing angles.
    float footprint = max(px,py);
    float fine = 1. - smoothstep(.008,.047,footprint);
    grain = .5 + (.34 + .14 * fine) * (grain - .5);
    float snowCover = 0.;
  #elif defined(MEDIUM_GRAVEL)
    float snowCover = 0.;
  #endif
  #if defined(RUNWAY_FINISH) && !defined(RAIN) && !defined(WINTER)
    // The finer print used to colour both the binder and the chips at
    // full strength. Let its contrast roll off in camera depth while
    // larger grains still read across the full width of the runway.
    float localGrain = 1. - smoothstep(5.,32.,vViewPosition.z);
    grain = .5 + (.69 + .31 * localGrain) * (grain - .5);
  #endif
  float dirt = smoothstep(-0.15, 0.2, edge + (grit.a + chip.b + grain - 1.5) * 0.31);
  #if defined(RUNWAY_FINISH) && !defined(RAIN) && !defined(WINTER)
    // The painted edge line sits .48 m inboard. Confine the chipped
    // perimeter to its outside so the guide remains uninterrupted.
    float cut = edge + .26 * (chip.a - .5) + .16 * (grit.a - .5) + .13 * (grain - .5);
    dirt = mix(dirt,smoothstep(-.22,.16,cut),vRoad.w * smoothstep(-.38,-.14,edge));
  #endif
  float line = width - 0.48;
  float bend = clamp(vRoad.z * 65.0, -1.0, 1.0);
  #ifdef DESCENT
    // Worn tracks and loose gravel in the driving film (docs/field-notes.md).
    // Let the outer tracks converge on the inner pair ahead of the bridge.
    float pair = smoothstep(1.7, 3.6, width);
    float lane = abs(x - pair * (bend * .23 + (water.a - .5) * .53 + (tar.a - .5) * .18));
    float path = min(abs(lane - .8), abs(lane - .8 - 1.54 * pair));
    float rubber = 1. - smoothstep(.03, .46, path);
  #else
    #ifdef UNSEALED
      float lane = abs(x - bend * 1.3 - (water.a - .5) * .78 - (tar.a - .5) * .31);
    #else
      float lane = abs(x - bend * 1.3 - (water.a - .5) * .37);
    #endif
    float path = abs(abs(lane - 2.7) - .82);
    float rubber = 1.0 - smoothstep(.03, .48, path);
  #endif
  // Rolling tires displace the water, leaving four longitudinal streaks.
  float wet = smoothstep(0.4, 0.72, water.a * 0.56 + chip.a * 0.27 + grit.a * 0.17
    + (tar.a - 0.5) * 0.17 - rubber * 0.1);
  #if defined(AIRSTRIP) && !defined(RAIN)
    wet *= smoothstep(.73,.99,lampGlow);
  #endif
  float shine = (0.18 + 0.82 * wet) * (1.0 - dirt);
  #ifdef UNSEALED
    // Eroded tracks with interrupted strings of stone on the crown and
    // along the verges. See the July drive in docs/field-notes.md.
    #ifdef DESCENT
      dirt = smoothstep(-.73, .36, edge + (chip.a + grit.a + grain - 1.5) * .52);
    #else
      dirt = smoothstep(-1.27, .38, edge + (chip.a + grit.a + grain - 1.5) * .76);
    #endif
    float wideRut = 1. - smoothstep(.1, .8, path + .10 * (tar.a - .5));
    float pack = clamp(.47 * wideRut + .44 * rubber + .26 * tar.a - .08, 0., 1.);
    vec2 ground = vRoad.xy;
    vec4 shards = texture2D(gravelMap, ground * .21);
    vec4 crumbs = texture2D(gravelMap, ground.yx * vec2(-.461,.461));
    float bank = smoothstep(.29,.69,path + .29 * (tar.a - .5) + .24 * (chip.a - .5));
    float gather = smoothstep(.32,.78, .58 * chip.a + .42 * grit.a + .22 * (tar.a - .5));
    #ifdef GRAVEL_RELIEF
    // Cross-road washes refill sections of the old ruts. The broad bed
    // governs water and loose stone, the finer tyre cut governs polish.
    float scourDepth = smoothstep(.31,.69,.62 * water.a + .38 * chip.a + .14 * (grit.a - .5));
    float wearDepth = .25 + .68 * scourDepth;
    float wheelBed = wearDepth * (1. - smoothstep(.066,.31 + px,path + .058 * (grit.a - .5)));
    pack *= wearDepth;
    bank = mix(.69,bank,wearDepth);
    // Loose gravel piles on the crown and fans out into the grass at
    // the shoulder. Break the ridge where the wash runs across the road.
    float spine = 1. - smoothstep(.06,.79,abs(x + .53 * (water.a - .5) + .45 * (chip.a - .5)));
    float shoulderDrift = water.a - .5;
    float shoulderFan = smoothstep(-1.57,.12,edge + .91 * shoulderDrift);
    float looseRidge = max(spine * bank,shoulderFan) * gather;
    float exposure = .10 + max(bank,dirt) * (.11 + .44 * gather) + .26 * looseRidge;
    float relief = exposure * (shards.b - .477) + fine * (.24 - .13 * pack) * (crumbs.b - .477);
    float scatter = .36 * (chip.b - .5) + .18 * (grain - .5);
    float flecks = 1. + 1.10 * relief + scatter * (.97 - .41 * pack);
    float wash = .14 * (water.a - .5) + .36 * (tar.a - .5) + .29 * (grit.a - .5);
    vec3 soil = mix(vec3(.266,.216,.154),vec3(.154,.13,.112),scourDepth);
    #ifdef WINTER
      float rut = smoothstep(.15,.78,tar.a * .56 + chip.a * .44);
      vec3 fines = soil * (1. + wash) * (1. - pack * (.10 + .10 * rut) - .05 * wet);
    #else
      vec3 fines = soil * (1. + wash) * (1. - .05 * wet);
    #endif
    float crown = .41 * bank * gather + .47 * looseRidge + .08 * (tar.a - .5);
    vec3 loose = vec3(.311,.271,.216) * (.84 + .33 * chip.a);
    #else
    float exposure = mix(.093, .24 + .94 * gather, max(bank,dirt));
    float relief = exposure * (shards.b - .475) + (.60 - .36 * pack) * (crumbs.b - .475);
    float scatter = .68 * (chip.b - .5) + .54 * (grit.b - .5) + .31 * (grit.r - .5);
    float flecks = max(.21, 1. + 2.08 * relief + scatter * (.92 - .43 * pack));
    // Bare compacted material is darker, finer and warmer than the
    // disturbed ridges. Wash cuts through both paths across the road.
    float wash = .33 * (chip.a - .5) + .28 * (tar.a - .5) + .17 * (grit.a - .5);
    // Mineral fines and displaced gravel stay visible beyond the first mip.
    // Windrows and shallow breaks at the verge soften the racing ribbon.
    float band = smoothstep(.20,.76,chip.a*.6 + tar.a*.4);
    #ifdef MEDIUM_GRAVEL
      // Damp and dry ground lie close to each other, or the road looks wiped with a dirty cloth.
      // Where the rain has spread fresh gravel over yesterday's paths they are nearly gone.
      float regraded = smoothstep(.44,.58,.62 * water.a + .38 * chip.a);
      vec3 soil = mix(vec3(.194,.157,.120),vec3(.242,.204,.156),band);
      vec3 fines = soil * (1. + .5 * wash) * (1. - .27 * pack * (1. - .85 * regraded) - .10 * wet);
      vec3 loose = vec3(.299,.268,.213) * (.90 + .20 * chip.a);
    #else
      vec3 soil = mix(vec3(.168,.132,.101),vec3(.263,.224,.174),band);
      vec3 fines = soil * (1. + wash) * (1. - .36 * pack - .18 * wet);
      vec3 loose = vec3(.299,.268,.213) * (.81 + .38 * chip.a);
    #endif
    float crown = .44 * bank * gather + .10 * (tar.a - .5);
    #endif
    diffuseColor.rgb = mix(fines, loose, max(dirt,crown));
    #if !defined(GRAVEL_RELIEF) || defined(WINTER)
      diffuseColor.rgb *= flecks;
    #endif
    shine = (.035 + wet * (.11 + .19 * pack)) * (1. - dirt);
    float fragment = 1. - smoothstep(.016,.097,max(px,py));
    vec2 chipNormal = ((shards.rg - .502) * exposure + (crumbs.gr - .502) * vec2(.38,-.38))
      * fragment;
    #ifdef DESCENT
      float lower = smoothstep(2750., 5400., y);
      float grass = lower * smoothstep(-.39, .84, edge + 1.21 * (chip.a - .5)
        + .88 * (grit.a - .5) + .51 * (grain - .5) - .34 * (shards.a - .34));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.092,.116,.041) * (.24 + 1.45 * grain), grass);
      chipNormal *= 1. - grass;

      // A compacted crossing and a dark joint at either end of the 8 m
      // deck. These finishes are artistic, the span is from the register.
      float joint = abs(y - ${bridge}.) - ${deckHalfLength}.;
      float deck = 1. - smoothstep(-py, py, joint);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.153,.152,.146) * (.72 + .58 * grain), deck);
      diffuseColor.rgb *= 1. - .49 * stripe(joint, .042, py);
      chipNormal *= 1. - deck;
    #endif
  #else
    vec3 bitumen = vec3(0.052, 0.068, 0.096) * (0.28 + 1.44 * grain)
    * (0.74 + 0.32 * tar.a + 0.2 * chip.a) * (1.0 - rubber * 0.27 - wet * 0.27);
    vec3 gravel = vec3(0.135, 0.138, 0.146) * max(0.16, 2.4 * chip.b + grit.b - 0.75)
    * (0.58 + 0.85 * grit.a);
    #ifdef RUNWAY_FINISH
      float gritBed = smoothstep(.24, .71, .68 * chip.a + .32 * water.a);
      float rubberDust = smoothstep(.33, .74, .64 * tar.a + .36 * grit.a);
      #ifdef RAIN
        float seam = abs(mod(x + .09 * (grit.a - .5) + .16 * (chip.a - .5) + 1.83, 3.66) - 1.83);
        float bond = stripe(seam, .034, px);
        float touchdown = 1. - smoothstep(.12, .51, abs(abs(x) - 1.35 + .36 * (water.a - .5)));
        float wear = vRoad.w * touchdown * rubberDust;
        bitumen *= vec3(1.25, 1.20, 1.07) * (1.15 - .29 * gritBed - .43 * wear - .39 * bond);
      #else
        // Between the strips of rolled asphalt, sealed cracks cross the
        // join. Both the repair interval and the grain tiles close at lap 0.
        float bed = floor((x + 1.83) / 3.66);
        float joinX = x - 3.66 * bed;
        float wander = .14 * (grit.a - .5) + .25 * (chip.a - .5);
        float bond = stripe(joinX + wander,.032,px);
        float contact = abs(abs(x) - 1.35 + .41 * (water.a - .5));
        float touchdown = 1. - smoothstep(.09,.38 + px,contact);
        float wear = vRoad.w * touchdown * (.35 + .65 * rubberDust);
        float interval = lap / floor(lap / 31. + .5);
        float pitch = mod(y + bed * 19. + .56 * joinX + 2.4 * (water.a - .5),interval) - .5 * interval;
        float crack = stripe(pitch + .56 * (chip.a - .5) + .17 * (grit.a - .5),.049,py + .56 * px);
        float repair = crack * (1. - smoothstep(.68,1.78,abs(joinX + .36)));
        float rubberLine = .31 * rubber + .72 * wear;
        // Aggregate shows through the old seal. Break up the long black
        // seam with the same filtered mineral grain as the binder.
        float seal = max(repair * (.62 + .24 * rubberDust),bond * (.27 + .39 * gritBed));
        // Sealant, paler chips and rubber at the touchdown points remain
        // visible in the shadowed half of the runway at dusk.
        vec3 binder = vec3(.074,.079,.083) * (.55 + .90 * grain);
        #ifdef WINTER
          float chips = 1. + .83 * (grit.b - .5) + .27 * (chip.b - .5);
        #else
          float chips = 1. + .43 * localGrain * (grit.b - .5) + .46 * (chip.b - .5)
            + .17 * (water.b - .5);
        #endif
        bitumen = binder * max(.27,chips + .09 * (.5 - gritBed))
          * (1. - .64 * seal) * (1. - .57 * rubberLine);
        shine *= .56 + .33 * wear + .31 * seal;
      #endif
    #endif
    diffuseColor.rgb = mix(bitumen, gravel, dirt);
  #endif
  #ifdef UNSEALED
    // As the shoulder drops, switch to the same world-space chips as
    // the field. Pull turf into the fines in tongues of varying length.
    float worn = edge + .81 * (chip.a - .5) + .73 * (grit.a - .5) + .58 * (grain - .5)
      + .43 * (shards.a - .34);
    #ifdef GRAVEL_RELIEF
      // Extend soil into the verge where rain has washed out the edge.
      worn += 1.31 * (water.a - .5) + .64 * (chip.a - .5);
    #endif
    #ifdef DESCENT
      float verge = smoothstep(.68,1.46,worn);
      float turfZone = lower;
    #else
      float verge = smoothstep(mix(.36,.02,vRoad.w),mix(1.52,.58,vRoad.w),worn);
      float turfZone = 1.;
    #endif
    float roots = turfZone * smoothstep(.43,.88,.76 * chip.a + .41 * grit.a
      + .34 * (grain - .5) - .36 * (shards.a - .34));
    roots *= 1. - .58 * smoothstep(.9,1.66,edge);
    vec3 ballast = mix(vec3(.097,.086,.08),vec3(.144,.127,.093),turfZone)
      * max(.17,1. + 2.36 * (shards.b - .477) + 1.11 * (grain - .5) + .33 * (grit.r - .5));
    vec3 sod = vec3(.126,.154,.056) * (.31 + 1.23 * grain + .53 * (grit.a - .5));
    diffuseColor.rgb = mix(diffuseColor.rgb,mix(ballast,sod,roots),verge);
  #else
    float verge = smoothstep(.88,1.81,edge + .37 * (chip.a + grit.a + grain - 1.5));
    vec3 ballast = vec3(.158,.15,.127) * (.35 + 1.31*grain + .31*(chip.r-.5));
    float roots = smoothstep(.39,.71,chip.a*.73+grit.a*.51+.36*(grain-.5));
    #if defined(RUNWAY_FINISH) && !defined(RAIN) && !defined(WINTER)
      // Here the 2 m verge narrows to .75 m and the apron covers it
      // from about .38 m. Carry the stone colour up to the visible lip.
      verge = mix(verge,smoothstep(.02,.37,cut),vRoad.w);
      roots *= 1. - .84 * vRoad.w;
      ballast *= 1. + .69 * (chip.a - .5) + .53 * (chip.b - .5);
    #endif
    vec3 sod = vec3(.084,.113,.048) * (.39 + 1.06*grain + .42*(grit.a-.5));
    diffuseColor.rgb = mix(diffuseColor.rgb,mix(ballast,sod,roots),verge);
  #endif

  // Paint lives in the same pass as the aggregate, including the grid and
  // timing line. Analytic antialiasing keeps its edges stable on distant crests.
  float paint = 0.0;
  #ifdef GRAVEL_RELIEF
    // The winter shader sets positive snow cover just before the paint.
    // Meltwater darkens the gravel under the broken lip of the plough.
    // Return to the terrain's mud colour before the two-metre shoulder ends.
    float coldBank = step(.001,snowCover);
    #if defined(DESCENT) && !defined(WINTER)
      // Only isolated pockets survive at the edge of the summer pass.
      // Reuse the broad meltwater channels and leave the driving line dry.
      float elevation = cameraPosition.y - dot(vViewPosition,viewMatrix[1].xyz);
      float remnant = smoothstep(.59,.79,.69 * water.a + .31 * chip.a + .21 * (grit.a - .5));
      coldBank = .64 * remnant * smoothstep(-.05,.59,edge) * smoothstep(431.,478.,elevation);
    #endif
    if (edge > -2.1 && edge < 1.8 && coldBank > 0.) {
      float reach = edge + 2.27 * (water.a - .5) + 1.52 * (chip.a - .5)
        + .68 * (grit.a - .5) + .16 * fragment * (shards.a - .34);
      float remnants = smoothstep(.34,.67,.61 * chip.a + .39 * water.a + .22 * (grit.a - .5));
      float cover = smoothstep(-.22,.83,reach) * (.29 + .53 * remnants);
      float slush = 1. - smoothstep(.03,.76,abs(reach - .12));
      float shoulder = smoothstep(-2.1,-1.1,edge) * (1. - smoothstep(.54,1.8,edge));
      float toe = smoothstep(-1.15,-.04,reach) * shoulder * coldBank;
      vec3 frost = mix(vec3(.117,.124,.129),vec3(.594,.696,.798),cover);
      frost *= .91 + .52 * (grit.a - .5) + .37 * (chip.b - .5)
        + fragment * (.93 - .47 * cover) * (shards.b - .477);
      #if defined(DESCENT) && defined(WINTER) && !defined(RAIN)
        // The blade leaves an irregular strip of exposed gravel along
        // the outside of the lane. Keep the wheel tracks clear.
        float cut = edge + .49 * (water.a-.5) + .36 * (chip.a-.5) + .24 * (grit.a-.5);
        float blade = smoothstep(.015,.29,edge) * (1. - smoothstep(.59,1.34,cut))
                    * smoothstep(324.,438.,cameraPosition.y - dot(vViewPosition,viewMatrix[1].xyz));
        vec3 exposed = vec3(.116,.098,.086) * max(.23,.98 + .53 * (chip.b-.5) + 1.74 * (shards.b-.477));
        frost = mix(frost,exposed,.59 * blade);
        cover *= 1. - .57 * blade;
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb,frost,toe);
      snowCover = mix(snowCover,cover,toe);
      shine = mix(shine,.37 * slush,toe);
    }
  #endif
  #ifndef UNSEALED
    float border = stripe(abs(x) - line, 0.093, px);
    float dash = lap / floor(lap / 11.0 + 0.5);
    float center = stripe(x, 0.083, px) * stripe(mod(y + 0.5 * dash, dash) - 0.5 * dash, 1.88, py)
      * smoothstep(4.0, 6.0, abs(s + 1.5));
    // The sprint strip has wide runway dashes rather than a road divider.
    float guide = stripe(x,.187,px) * stripe(mod(s+10.,20.)-10.,4.6,py)
      * smoothstep(5.,8.,abs(s));
    paint = max(mix(center,guide,vRoad.w), border);
  #endif
  #ifdef DESCENT
  if (abs(s) < 6.) {
    float across = stripe(x, width - .28, px);
    if (y < lap * .5) {
      // A single launch box centred on the timed stage.
      float leg = stripe(abs(x) - 1.43, .07, px) * stripe(abs(y) - 1.93, .56, py);
      paint = max(leg, stripe(s, .17, py) * across);
    } else {
      float flag = mod(floor(x / .41) + floor(s / .41), 2.);
      flag = mix(flag, .5, smoothstep(.09, .28, max(px, py)));
      float check = stripe(s, .41, py);
      diffuseColor.rgb *= 1. - .72 * check * across;
      paint = (check * flag + stripe(abs(s) - .53, .069, py)) * across;
    }
  }
  #else
  bool longGrid = gridSlots[0].y < 0.;
  if (abs(s) < (longGrid ? 4. - gridSlots[${localGridSize-1}].y : 23.)) {
    float slotX, localY, legY;
    if (longGrid) {
      // Read the nearest box in constant time. Lane spacing is signed, so
      // mirroring the grid also mirrors its chalk without another draw.
      float pitch = gridSlots[4].y - gridSlots[1].y;
      int row = int(clamp(floor((s - 1.9 - gridSlots[1].y) / pitch + .5), 0., ${localGridSize/3-1}.));
      int first = row * 3;
      float lane = (x - gridSlots[first].x) / (gridSlots[first+1].x - gridSlots[first].x);
      vec2 spot = gridSlots[first + int(clamp(floor(lane + .5), 0., 2.))];
      slotX = abs(x - spot.x);
      localY = abs(s - spot.y - 2.54);
      legY = abs(s - spot.y - 1.9);
    } else {
      float slotY = s + (x < 0.0 ? 4.0 : 8.0);
      slotX = abs(abs(x) - 2.7);
      localY = min(abs(slotY - 2.54), abs(slotY + 6.46));
      legY = min(abs(slotY - 1.9), abs(slotY + 7.1));
    }
    float slot = stripe(localY, 0.086, py) * stripe(slotX, 1.46, px);
    slot = max(slot, stripe(legY, 0.7, py) * stripe(slotX - 1.4, 0.065, px));
    float flag = mod(floor(x / 0.41) + floor(s / 0.41), 2.0);
    flag = mix(flag, 0.5, smoothstep(0.09, 0.28, py));
    float timing = stripe(s, 0.41, py) * flag + stripe(abs(s) - 0.53, 0.069, py);
    paint = max(paint, max(slot * 0.83, timing * stripe(x, line, px)));
  }
  #endif
  paint *= clamp(0.43 + grain * 0.85 + (grit.a - 0.5) * 0.14, 0.12, 1.0);
  #ifdef UNSEALED
    // Loose chalk for a temporary start. Stones break through the marks.
    paint *= smoothstep(.18,.67,shards.b*.41+grain*.56+grit.a*.19);
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.76, 0.77), paint);
  totalEmissiveRadiance += paint * vec3(0.041, 0.052, 0.072);
`

// The gravel tile keeps coverage separate from luminance. Bare fines retain
// their warm colour while exposed chips range from cool slate to pale stone.
const minerals = /* glsl */ `
  #if defined(GRAVEL_RELIEF) && defined(WINTER) && !defined(RAIN)
    // Treat the ice film and the packed snow as one cover. Even a full
    // crust shows the relief of the coarser stones beneath the surface.
    float gravelMask = (1. - max(verge,paint)) * (1. - .46 * max(shine,snowCover));
  #else
    float gravelMask = (1. - max(verge,paint)) * (1. - .86 * shine);
    #ifdef GRAVEL_RELIEF
      gravelMask *= 1. - .85 * snowCover;
    #endif
  #endif
  #ifdef DESCENT
    gravelMask *= (1. - grass) * (1. - deck);
  #endif
  float stoneCover = clamp(exposure * shards.a + (.6 - .36 * pack) * crumbs.a,0.,1.);
  float facet = stoneCover * gravelMask * fragment;
  vec3 mineral = mix(vec3(.67,.91,1.26),vec3(1.17,1.06,.91),smoothstep(-.13,.17,relief));
  #if !defined(GRAVEL_RELIEF) || defined(WINTER)
    diffuseColor.rgb *= mix(vec3(1.),mineral,facet);
  #endif
  roughnessFactor = mix(roughnessFactor,.49 - .13 * shine,facet);
`

// Broader, partly buried faces break up the two finer prints. Rotate their
// slopes back to world space before the road's existing light calculation.
// The offset tap tests for a raised lip between the fines and the sky key.
const stoneRelief = /* glsl */ `
  mat2 strata = mat2(.8,.6,-.6,.8);
  vec4 bedrock = texture2D(gravelMap,(ground * strata) * .119);
  float rock = gravelMask * (1. - .62 * pack) * (1. - .69 * stoneCover)
    * (1. - smoothstep(.015,.102,max(px,py)));
  // Flat shale flakes and their shaded contact rims outlast the small
  // grains at speed. Keep the warmer fines between them.
  float fracture = rock * (bedrock.b - .477);
  #if defined(WINTER) && !defined(RAIN)
    // A broad basalt flake displaces the shallow crust and catches the
    // light on one lip. Its smaller chips retire with the pixel footprint.
    float frostRock = gravelMask * fragment * (.68 + .43 * bank);
    // A packed crust fills the dark hollow around a large flake first.
    // Keep the smaller broken chips and the ruts where tyres cut through.
    float buried = smoothstep(.13,.76,snowCover);
    float flint = (1. - .68 * buried) * (bedrock.b - .477) + .67 * (shards.b - .477);
    diffuseColor.rgb *= 1. + frostRock * clamp(1.82 * flint - (.37 - .32 * buried) * bedrock.a,-.79,.83);
    fracture *= 1. - .46 * buried;
    roughnessFactor = max(roughnessFactor,.84);
  #endif
  roughnessFactor = mix(roughnessFactor,.55,.44 * bedrock.a * rock);
  chipNormal += .64 * rock * (strata * (bedrock.rg - .502));
  vec2 offsetToKey = gravelKey.xz * (.005 / max(.22,gravelKey.y));
  float blocker = texture2D(gravelMap,(ground + offsetToKey) * .21).a;
  float occlusion = max(0.,blocker - shards.a) * exposure * gravelMask * fragment;
  #ifdef WINTER
    diffuseColor.rgb *= 1. + vec3(.82,.96,1.15) * fracture;
    diffuseColor.rgb *= 1. - .21 * occlusion;
  #else
    // Several prints describe the same stone. Accumulate their signed
    // colour changes and bound them together after directional lighting.
    vec3 chipTone = .63 * gravelMask * (flecks - 1.) + .62 * facet * (mineral - 1.)
                  + vec3(.51,.60,.72) * fracture - .15 * occlusion;
  #endif
  #if !defined(RAIN) || !defined(WINTER)
    // On the approach, one pixel spans a whole scatter of loose chips.
    // The blue channel of the largest two prints carries coarser, filtered
    // aggregate. Let the pale upturned lips guide the eye into the bend.
    float sight = smoothstep(9.,22.,vViewPosition.z) * (1. - smoothstep(134.,192.,vViewPosition.z));
    #ifdef WINTER
      float carry = sight * gravelMask;
    #else
      float carry = sight * gravelMask * (1. - coldBank);
    #endif
    float cutLine = path + .24 * (chip.a - .5) + .10 * (tar.a - .5);
    float channel = 1. - smoothstep(.08,.30 + px,cutLine);
    float stratum = .83 * (water.b - .5) + .32 * (tar.b - .5);
    float run = .64 * tar.a + .36 * water.a;
    float shoulderSeam = edge + .5 + .74 * (water.a - .5) + .91 * (chip.a - .5);
    float ditch = 1. - smoothstep(.05,.47,abs(shoulderSeam));
    float bankFace = 1. - smoothstep(.15,.84,abs(shoulderSeam + .7));
    float gritBand = stratum * (.81 + .49 * gather - .53 * channel);
    // Retire isolated chips and edge cuts before they crawl. The broad
    // wheel paths and the overall tone of the shoulder last much longer.
    float resolved = 1. - .87 * smoothstep(.08,.38,footprint);
    #ifdef WINTER
      float berm = 1. - smoothstep(.05,.24 + px,abs(cutLine - .38));
      float pressed = (.33 + .64 * run) * (.15 * berm - .28 * channel);
      float erosion = (.12 * bankFace - .42 * ditch) * (.5 + .83 * run);
      float variation = .32 * (scourDepth - .5) + pressed + resolved * erosion;
      diffuseColor.rgb *= 1. + carry * max(vec3(-.66),variation + resolved * gritBand * vec3(.77,.98,1.22));
    #else
      float erosion = (.09 * bankFace - .14 * ditch) * (.5 + .83 * run);
      diffuseColor.rgb *= 1. + carry * (.32 * (scourDepth - .5) + resolved * erosion);
      chipTone += carry * resolved * gritBand * vec3(.52,.64,.76);
    #endif
  #endif
`

const ripples = /* glsl */ `
  vec2 ripple = (grit.rg - 0.5) + 0.55 * (chip.rg - 0.5);
  #ifdef GRAVEL_RELIEF
    ripple *= (.36 + .24 * fine) * (1. - .53 * shine);
  #endif
`
const reflections = /* glsl */ `
  vec3 worldRipple = vec3(ripple.x, 0.0, ripple.y) * (0.13 - 0.09 * shine + 0.31 * dirt);
  #ifdef UNSEALED
    worldRipple.xz += chipNormal * (.74 - .57 * shine) * (1. - max(verge,paint));
  #endif
  #if defined(RUNWAY_FINISH) && !defined(RAIN)
    // Sealed seams and polished touchdown bands have fewer exposed stones.
    float rough = (1. - max(seal,wear)) * (1. - smoothstep(.025,.17,py));
    worldRipple.xz *= .55 + .93 * rough;
  #endif
  normal = normalize(normal + mat3(viewMatrix) * worldRipple);
  ${raisedSnow}
  float sheen = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
  // In dim light keep the broad blue grazing lobe in standing water.
  // The separate sky and lamp reflections still follow the local film.
  totalEmissiveRadiance += vec3(0.043, 0.084, 0.137) * sheen * sheen
    #if defined(DIM_GRAVEL) && !defined(WINTER)
      * (.23 + .77 * shine * shine)
    #endif
    * (0.22 + shine * 0.9) * (1.0 - dirt) * (grain * 1.8 + 0.1);

  ${gridReflections}
`

// Shallow basins fill between the ruts. On gravel the displaced fines
// hold a thinner film with chips of exposed aggregate breaking through.
const pooling = /* glsl */ `
  float catchment = .54 * water.a + .29 * chip.a + .17 * grit.a + .19 * (tar.a - .5);
  float broken = .37 * (grain - .5) + .14 * (chip.g - .5);
  float pool = smoothstep(.43,.61,catchment - .087 * rubber - broken);
  float seal = (1. - dirt) * (1. - verge);
  #ifdef USE_FOG
    // A shower that comes and goes leaves a dry road (valley-weather.ts): the crown dries first, then the edges, and the
    // puddles last. In every race the number is 0 and the road is wet, as it was.
    seal *= 1. - smoothstep(0.,.45,1.45 * aerialFront.w - .4 * min(1.,abs(x) / width) - .6 * pool);
  #endif
  #ifdef GRAVEL_RELIEF
    // Water collects in the same worn bed. A thin fringe of dark silt
    // stays saturated past each waterline. Soften both where the camera
    // sees more than one change in depth per pixel.
    float basin = catchment + .119 * wheelBed - .068 * bank - .103 * looseRidge
      - .135 * broken - .079 * exposure * (shards.a - .34);
    float margin = .057 + .057 * smoothstep(.018,.165,footprint);
    pool = smoothstep(.55 - margin,.55 + margin,basin);
    float damp = smoothstep(.39 - margin,.521 + margin,basin);
    float film = (.059 + .086 * pack + .16 * damp + .695 * pool) * (1. - .89 * snowCover);
    #ifndef WINTER
      // Damp grit scatters light. Only the deeper basins can hold a
      // continuous film, pierced by the occasional raised flake.
      float tip = fragment * exposure * smoothstep(.24,.86,shards.a);
      film *= (.73 + .27 * pool) * (1. - .38 * tip);
    #endif
    float siltRim = damp * (1. - pool);
    diffuseColor.rgb *= 1. - seal * (.076 + .426 * damp + .114 * siltRim + .193 * pool) * (1. - snowCover);
    chipNormal *= 1. - .83 * pool;
  #elif defined(UNSEALED)
    float film = (.19 + .29 * pack + .53 * pool) * (.89 + .31 * (chip.b - .5));
    diffuseColor.rgb *= 1. - seal * (.27 + .42 * pool);
  #else
    float film = .56 + .42 * pool;
    diffuseColor.rgb *= 1. - seal * (.21 + .45 * pool);
  #endif
  shine = film * seal;
`

// Anchor the wind and expanding drop rings to the world so neither the
// timing seam nor a tight bend changes their phase. Retire the rings once
// their shape falls below a pixel. No additional maps or passes.
const raindrops = /* glsl */ `
  vec2 wetPoint = cameraPosition.xz - (vViewPosition * mat3(viewMatrix)).xz;
  float rainDetail = 1. - smoothstep(.014,.081, max(px,py));
  vec2 slosh = vec2(0.);
  if (rainDetail > 0. && shine > .1) {
    vec2 cells = wetPoint * 1.8;
    vec3 hash = fract(floor(cells).xyx * vec3(.1031,.1030,.0973));
    hash += dot(hash,hash.yzx + 33.33);
    vec3 seed = fract((hash.xxy+hash.yzz)*hash.zyx);
    float life = fract(seed.z + rainTime * (1.13 + seed.y));
    vec2 spot = fract(cells) - .5 + .43 * (seed.xy - .5);
    float r = length(spot);
    float ring = (r - .214 * life) * 36.;
    float crest = ring * (1. - smoothstep(.03,1.48,abs(ring)));
    crest *= smoothstep(0.,.12,life) * (1. - smoothstep(.26,.97,life));
    float wind = sin(dot(wetPoint, vec2(21.7,9.21)) + 4.2 * rainTime + 3.8 * chip.a);
    #ifdef USE_FOG
      // No drops, no rings: the shower may have passed (aerial-fog.ts).
      crest *= aerialVeil.y;
    #endif
    slosh = rainDetail * shine * (.115 * wind + 1.89 * crest * spot / max(.013,r));
    ripple += slosh;
  }
`

// Approximate the fading copper light under the rain front. Use the same
// bearing as the sky so the warm reflection slides across the road in a turn.
const stormLight = /* glsl */ `
  vec3 bounce = reflect(-normalize(vViewPosition),normal) * mat3(viewMatrix);
  float west = max(0.,dot(bounce,rainKey));
  float glow = west * west * west;
  float breakLight = glow * glow * glow * (1. - smoothstep(.035,.43,abs(bounce.y - .136)));
  vec3 slate = mix(vec3(.147,.25,.366),vec3(.022,.063,.114),smoothstep(.02,.84,bounce.y));
  vec3 copper = vec3(.49,.162,.038) * breakLight;
  float reflected = (.22 + .78 * sheen) * shine * (.94 + broken + .35 * (water.a - .5));
  totalEmissiveRadiance += (slate + copper) * reflected;
  totalEmissiveRadiance += vec3(.125,.17,.225) * dot(slosh,slosh) * shine;
`

// The car already carries a sky probe and a sampled horizon for its current
// position in the valley. Share those two maps on wet High racing gravel.
// Broaden the reflection on damp silt and keep the clear image in the pools.
const pooledSky = /* glsl */ `
  vec3 bounce = reflect(-normalize(vViewPosition),normal) * mat3(viewMatrix);
  float bearing = atan(bounce.z,bounce.x) * .15915494;
  float skyline = texture2D(ridgeAngles,vec2(bearing,roadStation)).r;
  float horizonBlur = .139 - .107 * pool;
  float openSky = smoothstep(skyline - horizonBlur,skyline + horizonBlur,bounce.y);
  vec3 clouds = textureLod(paintedSky,bounce,3.72 - 2.85 * pool).rgb;
  float dusk = smoothstep(.56,.99,dot(bounce,rainKey));
  vec3 slopes = vec3(.056,.073,.084) + clouds * .145 + vec3(.128,.047,.015) * dusk;
  vec3 reflected = mix(slopes,clouds,openSky);
  float fresnel = .119 + .65 * sheen * sheen;
  totalEmissiveRadiance += reflected * shine * fresnel;
  totalEmissiveRadiance += vec3(.125,.17,.225) * dot(slosh,slosh) * shine;
`

export const lampStrength: Record<SkyLight, number> = { day: .26, sunset: .72, aurora: 1, rain: 1 }

function roadMaterial(track: Track, countdown: THREE.Uniform<number>, light: SkyLight, gridSlots:Float32Array, lights?: RoadLights,
                      rain?: THREE.Uniform<number>, lampAge?: THREE.Uniform<number>, sky?: ValleySky) {
  const gravel = onGravel(track)
  const detail = gravel ? activeGraphics().shader : 'low'
  if (gravel && detail === 'high' && hasMaterial('gravel-loose') && hasMaterial('gravel-hard') && !isDescent(track)) {
    // PROTOTYPE of the ground lane: one bed of stones, with the chalk of the old shader on top.
    return gravelRoad(track, light, { gridSlots, countdown, lights, rain, lampAge, lampGlow: lampStrength[light],
      gateSpan: gateHalfSpan(track), aggregate: aggregate(true), sky,
      chalk: pavement.slice(pavement.indexOf('  #ifndef UNSEALED\n    float border')) })
  }
  const material = new THREE.MeshStandardMaterial({ map: aggregate(detail === 'high', detail !== 'low'), roughness: 0.56 })
  const finish = detail === 'low' ? '' : minerals + (detail === 'high' ? stoneRelief + aggregateDetail : '')
  const sun = detail === 'high' && !rain && (light === 'day' || light === 'sunset') ? light : undefined
  const keyUniform = detail === 'high' ? '#define GRAVEL_RELIEF\nuniform vec3 gravelKey;\n' : ''
  const mirror = detail === 'high' && rain ? sky : undefined
  // Stage filters the standard map again at scene setup. The extra chip
  // sampler lives in onBeforeCompile, outside that material traversal.
  const chips = gravel ? gravelTexture(material.map!.anisotropy) : undefined
  // The tour releases maps even when it retains compiled programs.
  if (chips) material.map!.addEventListener('dispose', () => chips.dispose())
  const runway = track.id === 'airport', share = nightShare[light]
  const strip = runway && activeGraphics().shader === 'high'
  const descent = isDescent(track)
  const surface = descent ? 'descent-gravel' : runway ? 'runway-pavement' : 'valley-gravel'
  material.customProgramCacheKey = () => surface + (strip ? '-strip' : '') + (lights ? '-lights' : '') + (rain ? '-rain' : '')
    + (detail === 'low' ? '' : '-' + detail) + (mirror ? '-sky' : '') + (sun ? '-' + sun : '') + (share ? '-night' : '')
  material.onBeforeCompile = (shader) => {
    if (detail === 'high') shader.uniforms.gravelKey = { value: skyDirection(track,light) }
    if (strip && !rain) shader.uniforms.runwaySunset = { value: light === 'sunset' }
    if (rain) {
      shader.uniforms.rainTime = rain
      shader.uniforms.rainKey = { value: skyDirection(track,'rain') }
    }
    if (mirror) {
      shader.uniforms.paintedSky = { value: mirror.sky }
      shader.uniforms.ridgeAngles = { value: mirror.ridge }
      shader.uniforms.roadStation = mirror.station
    }
    if (lights) {
      shader.uniforms.carFront = { value: lights.front }
      shader.uniforms.carRear = { value: lights.rear }
      shader.uniforms.carJet = { value: lights.jet }
      shader.uniforms.carBody = { value: lights.body }
      shader.uniforms.carEmission = { value: lights.emission }
      shader.uniforms.carGlare = lights.glare
    }
    if (chips) {
      shader.uniforms.gravelMap = { value: chips }
      shader.uniforms.packedStone = { value: packedStone[light] }
    }
    shader.uniforms.halfWidth = { value: track.width / 2 }
    shader.uniforms.runwayHalf = { value: airstrip.width / 2 }
    Object.assign(shader.uniforms, gridUniforms(track,lampAge))
    shader.uniforms.gateSpan = { value: gateHalfSpan(track) }
    shader.uniforms.gridSlots = { value: gridSlots }
    shader.uniforms.signalCount = countdown
    shader.uniforms.lampGlow = { value: lampStrength[light] }
    shader.uniforms.lap = { value: track.length }
    shader.vertexShader = `attribute vec4 road;
      varying vec4 vRoad;
      ` + shader.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n vRoad = road;')
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          #include <beginnormal_vertex>
          // The last shoulder row shares a normal with a deep buried
          // skirt. Keep that wall from shading the exposed gravel.
          float shoulder = smoothstep(.0,.34, normal.y) * (1. - smoothstep(.55,.96,normal.y));
          objectNormal.y += 1.63 * shoulder;
        `)
    shader.fragmentShader = /* glsl */ `${keyUniform}${gravel ? '#define UNSEALED\nuniform sampler2D gravelMap;\nuniform vec3 packedStone;' : ''}
      ${sun === 'day' ? '#define DAY_GRAVEL' : ''}
      ${detail === 'high' && !sun ? '#define DIM_GRAVEL' : ''}
      ${gravel && detail === 'medium' ? '#define MEDIUM_GRAVEL' : ''}
      ${runway ? '#define AIRSTRIP' : ''}
      ${strip ? '#define RUNWAY_FINISH' : ''}
      ${strip && !rain ? 'uniform bool runwaySunset;' : ''}
      ${descent ? '#define DESCENT' : ''}
      ${rain ? '#define RAIN\nuniform float rainTime;\nuniform vec3 rainKey;' : ''}
      ${mirror ? 'uniform samplerCube paintedSky; uniform sampler2D ridgeAngles; uniform float roadStation;' : ''}
      varying vec4 vRoad;
      ${lights ? roadLightUniforms : ''}
      uniform float halfWidth;
      uniform float runwayHalf;
      ${gridHeader}
      uniform float gateSpan;
      uniform vec2 gridSlots[${localGridSize}];
      uniform float signalCount;
      uniform float lampGlow;
      uniform float lap;
      vec2 tiling(float x, float y) {
        return vec2(x, floor(y * lap + 0.5) / lap);
      }
      float stripe(float coord, float radius, float aa) {
        return (1.0 - smoothstep(radius - aa, radius + aa, abs(coord))) * min(1.0, radius / aa);
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', rain ? pavement + pooling : pavement)
      .replace('#include <tonemapping_fragment>', /* glsl */ `
        #include <tonemapping_fragment>
        ${paintedSnow(light,share)}
        #if defined(UNSEALED) && !defined(SNOW_EDGE)
          // Blend the last half metre into the same unlit gravel as the
          // terrain. The lip follows the scatter, never the tyre paths.
          if (edge > .69) {
            float rim = smoothstep(1.02,1.61,edge + .46 * (grit.a - .5) + .29 * (shards.a - .34));
            // Its colour has the light of this sky in it already.
            vec3 lipLight = vec3(${share ? ((share[0] + share[1]) / 2).toFixed(3) : '1.'});
            #if NUM_SPOT_LIGHTS == 2
              lipLight += lampWash * 1.27;
            #endif
            vec3 tint = packedStone * mix(vec3(.79,.724,.701), vec3(.88,.84,.732), turfZone);
            float gritLight = .84 + .94 * (grain - .5) + .38 * (grit.r - .5)
              + 1.24 * (shards.b - .477) + .34 * (crumbs.b - .477);
            vec3 lip = tint * max(.17, gritLight) * (1. - roots * vec3(.23,.05,.42));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferEOTF(vec4(lip,1.)).rgb * lipLight, rim * .83);
          }
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = clamp(0.62 - shine * 0.42 + (grain - 0.5) * 0.4
          + 0.25 * dirt + 0.09 * paint, 0.17, 0.96);
        #ifdef UNSEALED
          roughnessFactor = min(0.99, roughnessFactor + 0.23);
        #endif
        #if defined(RUNWAY_FINISH) && !defined(RAIN)
          roughnessFactor = min(.95, roughnessFactor + .079 - .041 * wear);
        #endif
        #ifdef RAIN
          roughnessFactor = mix(roughnessFactor,.157 + .114 * (1. - pool),shine);
        #endif
      ` + finish + /* glsl */ `
        #if defined(GRAVEL_RELIEF) && defined(RAIN)
          // At a grazing angle a pixel spans many changes in water depth.
          // Broaden the specular lobe instead of outlining every puddle.
          roughnessFactor = max(roughnessFactor,.2 + .232 * smoothstep(.023,.18,footprint));
        #endif
      `)
      .replace('#include <normal_fragment_maps>', rain
        ? ripples + raindrops + reflections + (mirror ? pooledSky : stormLight) : ripples + reflections)
      // The shared studio environment is tuned for highly reflective paint.
      // Keep the road cool under the night sky without dimming the headlights.
      .replace('#include <aomap_fragment>', /* glsl */ `
        #include <aomap_fragment>
        #ifdef SNOW_EDGE
          vec3 openSky = reflectedLight.indirectDiffuse, openKey = reflectedLight.directDiffuse, openGlint = reflectedLight.directSpecular;
        #endif
        reflectedLight.indirectDiffuse *= mix(vec3(0.51, 0.46, 0.44), vec3(0.20, 0.27, 0.37), lampGlow);
        reflectedLight.indirectSpecular *= mix(vec3(0.38, 0.42, 0.49), vec3(0.18, 0.24, 0.31), lampGlow);
        #if defined(GRAVEL_RELIEF) && defined(RAIN)
          // Avoid a second bright sky lobe on the lip of every puddle.
          reflectedLight.indirectSpecular *= .38;
          reflectedLight.directSpecular *= .47;
        #endif
        #if defined(RUNWAY_FINISH) && !defined(RAIN)
          // Share a program across dry weather. Only a low sun lights the
          // gaps between the stones, including the blue side of the strip.
          float highlight = (.57 + .18 * wear) * (1. - .22 * seal);
          if (runwaySunset) {
            float shade = 1. - smoothstep(.02,.33,dot(reflectedLight.directDiffuse,vec3(.3,.55,.15)));
            float flecks = clamp(.63 + 1.23 * (chip.b - .5) + 1.79 * (grit.b - .5)
                                 - .32 * wear - .47 * bond, .07, 1.53);
            float exposed = (1. - max(dirt,paint)) * (1. - .68 * seal) * (1. - .54 * rubberLine);
            highlight -= exposed * (.23 - .15 * flecks);
            reflectedLight.indirectDiffuse += exposed * (.38 + .62 * shade) * (.34 + .55 * flecks)
              * vec3(.039,.032,.017) * (.6 + .67 * sheen);
          }
          reflectedLight.directSpecular *= highlight;
          reflectedLight.indirectSpecular *= .67;
        #endif
        #if defined(UNSEALED) && !defined(RAIN)
          // Dry fines scatter low sunlight. Keep direct glints on isolated stones.
          reflectedLight.directSpecular *= .12 + .53 * gather;
          reflectedLight.indirectSpecular *= .23;
          ${sun ? gravelSunlight[sun] : ''}
        #endif
        #if defined(DIM_GRAVEL) && !defined(WINTER)
          // Return cool skylight from the coarse gravel between ruts.
          // Grade before adding the twin beams, leaving their cores white.
          float exposedBed = gravelMask * (1. - .56 * pack) * (1. - coldBank);
          #ifdef RAIN
            vec3 diffuseGain = vec3(1.11,.82,.49);
          #else
            vec3 diffuseGain = vec3(.55,.51,.52);
          #endif
          reflectedLight.indirectDiffuse *= 1. + diffuseGain * exposedBed;
          reflectedLight.directDiffuse *= 1. + .68 * diffuseGain * exposedBed;
        #endif
        #if defined(MEDIUM_GRAVEL) && defined(WINTER) && NUM_SPOT_LIGHTS == 2
          // Snow that the tyres have packed throws a little less of the lamps back than the powder beside it.
          reflectedLight.directDiffuse *= 1. - .12 * pack * snowCover;
        #endif
        #if defined(AIRSTRIP) && NUM_SPOT_LIGHTS == 2
          // Bitumen is nearly black, but the stones in it send a lamp's light
          // back to the car it came from.
          reflectedLight.directDiffuse += lampWash * (.022 + .034 * grain) * (1. - paint);
        #endif
        ${detail === 'high' && light !== 'day' ? moonlitGravel : ''}
        ${litSnow(light)}
        ${lights ? gravel && !rain ? detail === 'low' ? gravelLightSpill : '' : roadLightReflections : ''}
      `)
  }
  return material
}

// Group stations into 128 m boxes for both circuits and the descent.
function trimRibbon(mesh: THREE.Mesh, positions: Float32Array, segments: number, columns: number) {
  const block = 64, stride = (columns - 1) * 6
  const boxes: THREE.Box3[] = []
  for (let i = 0; i < segments; i += block) {
    // Both neighbours include the shared end row.
    const points = positions.subarray(i * columns * 3, (i + block + 1) * columns * 3)
    boxes.push(new THREE.Box3().setFromArray(points).expandByScalar(.05))
  }
  trimCourseDraw(mesh, boxes, block * stride)
}

// Accumulate directly into the packed buffer in computeVertexNormals order.
// Keep the area weighting at every shared edge, including the vertical skirts.
function ribbonNormals(p: Float32Array, indices: Uint16Array | Uint32Array) {
  const normals = new Float32Array(p.length)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), face = new THREE.Vector3()
  for (let i = 0; i < indices.length; i += 3) {
    b.fromArray(p, indices[i + 1] * 3)
    a.fromArray(p, indices[i] * 3).sub(b)
    face.fromArray(p, indices[i + 2] * 3).sub(b).cross(a)
    for (let j = i; j < i + 3; ++j) {
      const n = indices[j] * 3
      normals[n] += face.x
      normals[n + 1] += face.y
      normals[n + 2] += face.z
    }
  }
  return new THREE.BufferAttribute(normals, 3)
}

export function roadSurface(track: Track, countdown: THREE.Uniform<number>, light: SkyLight, lights?: RoadLights,
                            rain?: THREE.Uniform<number>, lampAge?: THREE.Uniform<number>, sky?: ValleySky) {
  const h = track.width / 2
  const { descent, start, span, segments } = roadStations(track)
  const terrain = descent ? undefined : terrainFor(track)
  // Signed fractions of driving half-width, shoulder width, and height in metres.
  const section = [
    [-1, -1, -2.5], [-1, -1, -0.28], [-1, -0.45, -0.06], [-1, 0, 0],
    [-0.5, 0, 0], [0, 0, 0], [0.5, 0, 0],
    [1, 0, 0], [1, 0.45, -0.06], [1, 1, -0.28], [1, 1, -2.5],
  ]
  const stationHeights = new Float32Array(segments + 1)
  const count = (segments + 1) * section.length
  const positions = new Float32Array(count * 3)
  const axes = new Float32Array(count * 4)
  const uv = new Float32Array(count * 2)
  const indexCount = segments * (section.length - 1) * 6
  const indices = count >= 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount)
  const sample = makeTrackFrame()
  let cursor = 0
  for (let i = 0; i <= segments; i++) {
    const d = start + span * i / segments
    const { position, right, curvature } = track.at(d, sample)
    stationHeights[i] = position.y
    const runway = runwayBlend(track, d)
    const half = descent ? descentWidth(d) / 2 : THREE.MathUtils.lerp(h, airstrip.width / 2, runway)
    // Leave a 20 cm lip beneath the parapets and the waterway open below.
    const deck = descent ? 1 - THREE.MathUtils.smoothstep(Math.abs(d - bridge), deckHalfLength, 12) : 0
    const shoulder = descent ? 2 - 1.8 * deck : THREE.MathUtils.lerp(2, 0.75, runway)
    // Tuck the toe of the fill behind each abutment before spreading it
    // onto the bank. Only the bottom skirt vertices move.
    const apron = deck > 0 && deck < 1
    const flare = deck > .75 ? .11 : .9
    for (let j = 0; j < section.length; j++) {
      const [lane, verge, dy] = section[j]
      const fill = apron && dy < -1
      const x = lane * half + verge * (shoulder + (fill ? flare : 0))
      const n = i * section.length + j
      const wx = position.x + right.x * x, wz = position.z + right.z * x
      const opening = dy < -1 && terrain && (runway > 0 || terrain.nearbyRiver(wx, wz) < 9.3)
      const drop = fill ? -.7 : opening ? -.54 : THREE.MathUtils.lerp(dy, dy < -1 ? -.26 : 0, deck)
      positions[n * 3] = wx
      positions[n * 3 + 1] = position.y + drop
      positions[n * 3 + 2] = wz
      // The first pair carries the world footprint of the chips. Unfold
      // the steep faces onto that plane, leaving the shared lip fixed.
      const lateral = fill ? lane * (half + shoulder + Math.hypot(flare, drop + .28 * (1 - deck))) : x
      axes[n * 4] = fill ? position.x + right.x * lateral : wx
      axes[n * 4 + 1] = fill ? position.z + right.z * lateral : wz
      axes[n * 4 + 2] = curvature
      axes[n * 4 + 3] = descent ? half : runway
      // Continue lateral metres down the actual incline, even at its steep end.
      uv[n * 2] = lateral
      uv[n * 2 + 1] = d
      if (i < segments && j < section.length - 1) {
        const next = n + section.length
        // Mirror the skirt diagonals so the vertical triangle at each end
        // of the deck sits against the concrete, below the gravel face.
        if (descent && ((j === 0 && d >= bridge - 8 && d < bridge - deckHalfLength) ||
            (j === section.length - 2 && d >= bridge + deckHalfLength && d < bridge + 8))) {
          indices.set([n, n + 1, next + 1, n, next + 1, next], cursor)
          cursor += 6
          continue
        }
        indices[cursor++] = n
        indices[cursor++] = n + 1
        indices[cursor++] = next
        indices[cursor++] = next
        indices[cursor++] = n + 1
        indices[cursor++] = next + 1
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('road', new THREE.BufferAttribute(axes, 4))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('normal', ribbonNormals(positions, indices))
  geometry.normalizeNormals()
  const gridSlots = new Float32Array(localGridSize*2)
  function markGrid(racers:readonly Pick<Racer,'distance'|'lateral'>[]) {
    // The player's permanent seat is zero, but the car starts in the last box.
    if(racers.length!==localGridSize) {
      gridSlots.fill(0)
      return
    }
    for(let i=0;i<localGridSize;i++) {
      const car=racers[(i+1)%localGridSize]
      gridSlots[2*i]=car.lateral
      gridSlots[2*i+1]=car.distance
    }
  }
  const mesh = new THREE.Mesh(geometry, roadMaterial(track, countdown, light, gridSlots, lights, rain, lampAge, sky))
  trimRibbon(mesh, positions, segments, section.length)
  mesh.name = onGravel(track) ? 'Compacted gravel' : 'Rain-polished bitumen'
  return Object.assign(mesh, { stationHeights, markGrid, columns: section.length })
}
