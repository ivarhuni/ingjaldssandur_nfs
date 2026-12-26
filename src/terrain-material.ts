import * as THREE from 'three'
import { rainFront, showerLight } from './rain-front'
import { airstrip } from './airstrip'
import { activeGraphics } from './graphics'
import { distanceLight, escarpment, hillsideNormal, mountainGLSL, mountainRelief, pastureLight, reliefSteps, riverFace } from './alpine-relief'
import { passScree } from './pass-scree'
import { snowBasins, snowLight, winterBasin } from './terrain-from-ice'
import { basaltBeds, erosionTexture, rockGLSL, rockShading, rockSteps, rockTexture } from './rock-relief'
import { gravelSteps, gravelTexture, packedStone } from './road-gravel'
import type { SkyLight } from './sky'
import { turfGLSL, turfSteps, turfTexture } from './turf'
import { hayGLSL, hayTexture } from './hayfields'
import { surfGLSL } from './water-material'
import { coastalSand } from './coastal-sand'
import { valleyLightGLSL } from './valley-light'
import { brekkaBank, brekkaHills, brekkaRelief, brekkaSteps } from './brekka-hills'
import { airfieldGLSL, fieldSteps, fieldTexture, type FieldFrame } from './airfield-fields'
import { noiseSteps, terrainNoise, repeatTile } from './surface-noise'
import { drain, type Steps } from './steps'
import { swardGLSL } from './meadow-colour'
import { tidy, tidyGLSL } from './meadow-tidy'
import { plainMeadowGLSL } from './plain-meadow'
import { across } from './meadow-size'
import { lampMap, lampUniforms, nightShare, paintedGLSL } from './lamp-light'
// Installs the direction-aware fog chunks that stormFog also calls.
import './aerial-fog'
export { surfaceTexture } from './surface-noise'

// A repeatable relief map for the rock faces. Cut the coarse rock into
// uneven, slightly slanted blocks, then split them with smaller joints.
// Work once per session. No marching or cell search in the fragment shader.
let outcrop: Uint8Array<ArrayBuffer> | undefined
function* splitBasalt(): Steps<Uint8Array<ArrayBuffer>> {
  const size = 256
  const noise = terrainNoise()
  const index = (x: number, y: number) => (x & 255) + ((y & 255) << 8)
  const read = (x: number, y: number, c: number) => noise[4 * index(x,y) + c] / 255 - .5
  const relief = new Float32Array(size * size)
  const data = new Uint8Array(relief.length * 4)
  function block(x: number, y: number, cells: number) {
    const u = x * cells, v = y * cells
    const a = Math.floor(u), b = Math.floor(v), mask = cells - 1
    let first = 8, second = 8, depth = 0
    for (let j = b - 1; j <= b + 1; j++) {
      for (let i = a - 1; i <= a + 1; i++) {
        const k = (i & mask) * 3, l = (j & mask) * 3
        const dx = u - i - .5 - .82 * read(k,l,2)
        const dy = v - j - .5 - .82 * read(k+1,l,2)
        const d = dx * dx + dy * dy
        if (d < first) {
          second = first
          first = d
          depth = read(k+2,l,2)
        } else if (d < second) second = d
      }
    }
    return .64 * depth + Math.min(.39, (second - first) * 1.59) - .32 * first
  }
  for (let y = 0; y < size; y++) {
    if (y % 4 === 0) yield
    for (let x = 0; x < size; x++) {
      const i = index(x,y)
      const u = (x + 3.9 * read(x,y,0) + 1.6 * read(x,y,3)) / size
      const v = (y + 3.8 * read(x,y,1) + .69 * read(x,y,2)) / size
      relief[i] = block(u,v,32) + .52 * block(v,-u,64)
      data[4*i] = noise[4*i]
      data[4*i+1] = noise[4*i+1]
    }
  }
  const byte = (v: number) => Math.max(0,Math.min(255,128 + v * 213))
  for (let y = 0; y < size; y++) {
    if (y % 64 === 0) yield
    for (let x = 0; x < size; x++) {
      const i = index(x,y)
      // Upper edges see the sky. The other component responds to the
      // lateral key light, which changes with the selected sky.
      const lip = relief[index(x,y-1)] - relief[index(x,y+1)]
      data[4*i+2] = byte(relief[index(x-1,y)] - relief[index(x+1,y)])
      data[4*i+3] = byte(.58 * (relief[i] - .24) + .81 * lip)
    }
  }
  return data
}
const basaltTexture = () => repeatTile(outcrop ??= drain(splitBasalt()))

/** Every print of the ground ahead of its material, a little at a time. */
export function* terrainPrints(runway: FieldFrame): Steps<void> {
  yield* noiseSteps()
  outcrop ??= yield* splitBasalt()
  if (activeGraphics().shader === 'high') {
    yield* rockSteps()
    yield* reliefSteps()
  }
  yield* brekkaSteps()
  yield* gravelSteps()
  yield* turfSteps()
  yield* fieldSteps(runway)
}

const vertexShader = /* glsl */`
  attribute vec4 relief;
  varying vec3 point;
  varying vec4 coverage;
  varying vec3 slope;
  #include <common>
  #include <shadowmap_pars_vertex>
  #include <fog_pars_vertex>
  void main(){
    vec4 worldPosition = vec4(position,1.);
    vec3 transformedNormal = normalMatrix * normal;
    #include <shadowmap_vertex>
    point = position;
    coverage = relief;
    slope = normal;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    #ifdef USE_FOG
      // Cold, clear air over a denser low valley haze.
      float range = length(mvPosition.xyz);
      float thinning = .36 + .32 * smoothstep(1800., 5300., range);
      vFogDepth = range * (1. - thinning * smoothstep(120., 480., point.y));
    #endif
  }
`

// Open a view through the haze between the separate squalls. Keep
// the near ground and the far clip plane at their usual fog depths.
export const stormFog = /* glsl */`
  #if defined(RAIN) && defined(USE_FOG) && defined(FOG_EXP2)
    gl_FragColor.rgb = sunAgain(gl_FragColor.rgb,point,slope,moon,time);
    float opening = smoothstep(62.,246.,point.y)*(1.-smoothstep(3350.,5900.,range));
    float depthInFog = vFogDepth*(1.-opening*(.57-.19*rag));
    float fogFactor = aerialAmount(fogDensity,depthInFog,vAerialRay);
    gl_FragColor.rgb = mix(gl_FragColor.rgb,aerialColour(fogColor,vAerialRay,fogFactor),fogFactor);
  #else
    #include <fog_fragment>
  #endif
  ${showerLight}
`

// Below standing grass (meadow.ts) the soil lies in the shade of the blades.
const meadowShade = /* glsl */`
    #if defined(HIGH_PASTURE) && !defined(WINTER)
      if (meadowDepth > 0. && range < 92.) {
        float sward = textureLod(meadowPlan,vec2(point.x,-point.z) * ${(1 / across).toFixed(8)},0.).a;
        col *= 1. - meadowDepth * vec3(1.,.86,1.1) * mix(.30,.09,smoothstep(5.,30.,range)) * smoothstep(.04,.34,sward) * (1. - smoothstep(58.,92.,range));
      }
    #endif
    `

/** The painted ground of Medium and Low seen from the air: dozens of tiles of its one noise picture lie in view at once, side by side like a wallpaper. Far away the same picture lies over itself, larger and turned, and the tiles no longer show (test/ground-tiles.test.ts). The fine stones, too small to be seen from there, give way to larger ones. */
const farGround = /* glsl */`
    vec2 widerUV = mat2(.267,-.964,.964,.267) * base / 283. + broad.gr;
    vec2 coarseUV = (mat2(.939,.343,-.343,.939) * base + 130. * broad.rg + vec2(0.,.6) * p.y) / vec2(163.,271.);
    vec2 widerX = dFdx(widerUV), widerY = dFdy(widerUV), coarseX = dFdx(coarseUV), coarseY = dFdy(coarseUV);
    float aloft = smoothstep(90.,380.,range), lying = .8 * smoothstep(.90,.985,n.y);
    if (aloft > 0.) {
      vec4 wider = textureGrad(noiseMap,widerUV,widerX,widerY);
      // Level heath lies calm from up there, as on High: what is left of a pattern shows least where there is least of it.
      mottle = mix(mottle,average + (.72 - .42 * lying) * (mottle + wider - 2. * average),aloft);
      rubble = mix(rubble,mix(textureGrad(noiseMap,coarseUV,coarseX,coarseY),average,.62 * lying),aloft);
    }
    // These three are drawn on the face of a cliff. On level ground they lie down as stripes from one end to the other.
    gully = mix(gully,average,lying); scarp = mix(scarp,average,lying);`

const terrainFragment = (detailed: boolean) => /* glsl */`
  uniform sampler2D noiseMap;
  uniform sampler2D outcrop;
  ${detailed ? 'uniform sampler2D meadowPlan;\n  uniform float meadowDepth;' : ''}
  uniform sampler2D brekkaRelief;
  uniform sampler2D flakes;
  uniform vec3 packedStone;
  uniform vec3 moon;
  uniform vec2 origin;
  uniform float time;
  uniform vec4 strip;
  uniform vec2 dimensions;
  varying vec3 point;
  varying vec4 coverage;
  varying vec3 slope;
  #include <common>
  #include <packing>
  #include <shadowmap_pars_fragment>
  #include <fog_pars_fragment>
  #ifdef LAMPS
    uniform vec2 nightShare;
    ${paintedGLSL}
  #endif
  #ifdef VALLEY_LIGHT
    ${valleyLightGLSL}
  #endif
  ${detailed ? rainFront : ''}
  ${surfGLSL}
  ${airfieldGLSL}
  ${hayGLSL}
  ${turfGLSL}${detailed ? rockGLSL + mountainGLSL + swardGLSL : tidyGLSL + plainMeadowGLSL}
  // A second pass over the scene would cost most on the open coast. A
  // rough reflection of the sky and key light only needs the viewing ray.
  vec3 strand(vec3 base, vec3 shale, vec3 horizon, vec4 mottle, vec4 turf,
              vec4 grit, float range, float footprint) {
    float y = point.y;
    // Follow the bend of the beach in height space. Stretch the irregular
    // patches parallel to the surf and use the finer channels for beading.
    vec2 tide = vec2(base.x / 81., 1.67 * y) + .19 * mottle.rg;
    vec4 wash = texture2D(noiseMap,tide);
    vec4 vein = texture2D(noiseMap,vec2(base.x / 21.,3.74 * y) + .21 * wash.rg);
    float salt = .33 * (wash.r - .5) + .13 * (wash.g - .43) + .061 * (vein.r - .5);
    float drift = .33 * (mottle.r - .5) + .078 * (turf.g - .43);
    float hollow = y + drift + salt + .036 * (turf.r - .5) + .018 * (grit.a - .5);
    // The last swash crossed older, drying lobes. Their edges separate in
    // the hollows and join on raised sand, leaving a trace of darker silt.
    float runup = hollow + .12 * (mottle.g - .43);
    float tidemark = y + .092 * sin(.093 * base.x + 5. * mottle.r) - .46 * drift + .65 * salt;
    float blur = min(.13, .049 * footprint);
    float dry = .29 * smoothstep(.25,.52,tidemark) + .42 * smoothstep(.45-blur,.62+blur,runup)
              + .29 * smoothstep(.69,1.04,hollow);
    float stain = 1. - smoothstep(.005,.031+blur,abs(runup-.56));
    stain += .8 * (1. - smoothstep(.008,.067+blur,abs(tidemark-.82)));
    stain *= smoothstep(.28,.58,wash.r) * (1. - smoothstep(.6,2.4,footprint));
    // A few short, wind-combed patches above the last wash.
    float ridge = base.z * 18.6 - base.x * 5.2 + 11. * turf.r + 19. * mottle.g;
    float comb = sin(ridge) * (1. - smoothstep(.035,.15,footprint)) * smoothstep(.36,.63,turf.r);
    float grains = .22 * (grit.b - .5) + .12 * (grit.a - .5) + .098 * (turf.b - .5);
    // Dark specks between pale grains. Fade with both the
    // filtered noise and the pixel footprint before individual flecks crawl.
    float pepper = 1. - smoothstep(.084,.29,grit.b + .17 * (turf.b - .5));
    float shell = smoothstep(.71,.94,grit.b);
    grains += (.143 * shell - .19 * pepper) * (1. - smoothstep(.011,.062,footprint));
    // Yellow shell sand in every light and on every quality: the same as LAND_STRAND under High.
    // By night it lies as dark as there, or it would look like new snow.
    vec3 drySand = vec3(.430,.392,.290);
    vec3 wetSand = vec3(.212,.196,.158);
    vec3 gleam = vec3(.47,.61,.71);
    #ifdef DAY
      drySand = vec3(.90,.805,.635);
      wetSand = vec3(.555,.472,.350);
      gleam = vec3(.91,.86,.64);
    #elif defined(SUNSET)
      drySand = vec3(.852,.678,.490);
      wetSand = vec3(.432,.334,.254);
      gleam = vec3(.98,.589,.25);
    #elif defined(RAIN)
      drySand = vec3(.695,.637,.508);
      wetSand = vec3(.318,.284,.222);
      gleam = vec3(.916,.631,.423);
    #endif
    vec3 sand = mix(wetSand,drySand,dry);
    sand *= 1. + .26 * (mottle.r - .5) + .17 * (turf.g - .43) + .19 * (wash.r - .5)
          + grains + .048 * comb * dry - .112 * stain;

    // Broken ribbons of iron-brown wrack in front of the shingle. Follow
    // the upper shore and let the existing river margins interrupt them.
    if (y > .85) {
      float ridgeY = y + .87 * drift + .27 * (mottle.g - .43) + .32 * salt;
      float fleck = wash.a + .59 * (turf.a - .5) + .43 * (grit.a - .5);
      float debris = abs(ridgeY - 1.43 + .14 * (turf.r - .5) + .056 * (fleck - .5));
      float seam = 1. - smoothstep(.004,.049 + .56 * blur,debris);
      float tangle = smoothstep(.229,.64,mottle.r + .55 * (mottle.g - .5) + .54 * (wash.r - .5));
      float wrack = seam * tangle * smoothstep(.23,.71,fleck + .69 * (vein.r - .45));
      float bank = smoothstep(1.64,2.34,ridgeY + .56 * (mottle.g - .43) + .25 * (fleck - .5));
      float stones = smoothstep(.37,.91,fleck + .51 * (wash.g - .43));
      float margin = smoothstep(3.,7.,coverage.z);
      vec3 rust = mix(shale * vec3(.81,.52,.31),drySand * vec3(.48,.29,.16),wash.r);
      sand = mix(sand,rust,wrack * margin);
      vec4 chip = texture2D(outcrop,base.xz / 6.7 + wash.rg * .068);
      float rim = 1.04 * (chip.a - .5) + .71 * (chip.b - .5) * moon.x;
      vec3 stone = mix(shale,drySand,.25) * (1. + rim);
      sand = mix(sand,stone,bank * (.36 + .63 * stones) * margin);
    }

    if (y < .96) {
      vec3 wave = surfWave(point.x, -y / .046, time);
      float fade = 1. - smoothstep(450.,950.,length(cameraPosition.xz - point.xz));
      float rim = y - wave.x * fade * (1. - smoothstep(.276,.414,y));
      float edge = 1. - smoothstep(.008,.058,rim + .016 * (vein.a - .5));
      float furrow = .41 * (wash.g - .43) + .14 * (vein.g - .43) + .07 * (vein.a - .5);
      // Narrow, darker fingers point back down the beach as the thin film
      // drains. The higher wrack and the combed sand above it stay still.
      vec2 drainUV = vec2((base.x + .099 * base.z)/5.8,base.z/10.7) + .21 * wash.rg + .05 * turf.rg;
      vec4 tail = texture2D(noiseMap,drainUV);
      float run = tail.r + .44 * (tail.a - .5) + .23 * (turf.r - .5);
      float detail = 1. - smoothstep(.016,.12,footprint);
      float streak = smoothstep(.638,.89,run) * detail;
      furrow += .078 * streak + .09 * (tail.r - .5) * detail;
      float backwash = hollow + furrow - (.55 * wave.x - .081 * wave.z) * fade;
      float film = 1. - smoothstep(.12,.25,backwash);
      float streams = y + 1.23 * salt + furrow + .084 * (turf.r - .5);
      float pools = 1. - smoothstep(.24-blur,.32+blur,streams);
      float wet = max(edge,max(film,.92*pools));
      // A receding crest can expose a second lip in front of a shallow
      // pool. The sand there is still flooded, even at the lowest trough.
      wet = mix(1.,wet * (1. - .33 * streak * (1. - edge)),smoothstep(.068,.226,y));
      wet *= 1. - smoothstep(.59,.95,y);
      sand *= 1. - .141 * streak * (1. - smoothstep(.39,.69,y));
      // At the live lip the flat film shares the sea's reflected horizon
      // and key light. Ripples return as water drains off the strand.
      vec3 sight = normalize(point - cameraPosition);
      vec2 ripple = vec2(.092,.126) * (wash.gr - vec2(.43,.5)) + .066 * (vein.ra - .5);
      ripple *= (1. - edge) * (1. - smoothstep(145.,490.,range));
      vec3 bounce = reflect(sight, normalize(vec3(ripple.x,1.,ripple.y)));
      float sheen = pow(1. - clamp(bounce.y,0.,1.), 3.);
      float cloud = .16 + .41 * (wash.r - .5) + .28 * (mottle.r - .5) + .22 * (vein.r - .5);
      vec3 sky = horizon * (.86 + cloud * (1. - edge) - .15 * bounce.y);
      float key = max(dot(bounce,moon),0.);
      #ifdef DAY
        sky += vec3(-.039,.008,.073) * (1. - edge);
      #elif defined(SUNSET)
        sky += vec3(.21,.076,-.019) * (1. - edge) * smoothstep(.55,.99,key);
      #elif defined(RAIN)
        sky += vec3(.33,.069,-.034) * smoothstep(.72,.98,key) * (1. - edge);
      #else
        // Only the soft green of the lower curtain survives the rough sand.
        float bow = .241 + .103 * bounce.x * bounce.z + .043 * (wash.g - .43);
        float arch = 1. - smoothstep(.025,.16,abs(bounce.y - bow));
        sky += vec3(-.046,.171,.049) * arch * (.57 + .82 * wash.g) * (1. - edge);
      #endif
      float hot = pow(key,83.);
      sand = mix(sand,wetSand,edge);
      // Without the detail wet sand keeps more of its own colour, or it is all sky.
      sand = mix(sand,sky,(.14 + .72 * sheen + .26 * (1. - sheen) * (1. - edge)) * wet${detailed ? '' : ' * .38'});
      sand += gleam * hot * wet;
    }
    ${detailed ? coastalSand : ''}return sand;
  }
  void main() {
    vec3 p = point;
    p.xz += origin;
    vec3 n = normalize(slope);
    float altitude = p.y;
    float range = length(cameraPosition - point);
    vec2 base = p.xz;${detailed ? hillsideNormal : ''}

    vec2 driftField = (texture2D(noiseMap, base / 1820.).rg - .5) * 112.;
    vec4 broad = texture2D(noiseMap, mat2(.947,-.322,.322,.947) * (base + ${detailed ? '' : '2. * '}driftField) / 726.);
    vec4 mottle = texture2D(noiseMap, mat2(.77,.638,-.638,.77) * (base / 118.) + broad.rg * ${detailed ? '.41' : '.70'});
    // Dissolve the tiled microtexture before its regular spacing becomes
    // visible across whole fields in daylight and high camera angles.
    vec4 average = vec4(.50,.423,.50,.50);
    // Once a layer has faded to its mean, avoid even its anisotropic
    // lookup. Take derivatives before the two distance branches.
    vec2 turfUV = base / 8.1, gritUV = base / 2.1;
    vec2 turfX = dFdx(turfUV), turfY = dFdy(turfUV);
    vec2 gritX = dFdx(gritUV), gritY = dFdy(gritUV);
    vec4 turf = average, grit = average;
    if (range < 104.) turf = mix(textureGrad(noiseMap,turfUV,turfX,turfY),average,smoothstep(17.,104.,range));
    if (range < 56.) grit = mix(textureGrad(noiseMap,gritUV,gritX,gritY),average,smoothstep(9.,56.,range));
    // Project across the cliff face. Gullies run down the fall line, but
    // successive basalt shelves remain nearly horizontal across the valley.
    vec2 warp = (broad.rg - .5) * 31.;
    float crossSlope = dot(base, vec2(.61,.83));
    #ifdef DESCENT
      // The pass looks lengthwise along several kilometres of one slope.
      // Bow the gully projection so a single tile cannot repeat in rows.
      warp += driftField * 2.7 + (broad.gr - .5) * 93. + (mottle.rg - .5) * 15.;
      crossSlope += driftField.y * 1.7 + (broad.g - .43) * 45.;
    #endif
    vec4 gully = texture2D(noiseMap, vec2(crossSlope + warp.x, p.y + warp.y) / vec2(127.,485.));
    vec4 scarp = texture2D(noiseMap, vec2(crossSlope, p.y - .015 * p.x) / vec2(56.,23.));
    // One more mip-filtered lookup covers the gap between individual grass
    // blades and the broad colour of the valley. A slight shear over the
    // hillside breaks up the regular spacing of the horizontal rock strata.
    vec2 cut = mat2(.31,-.951,.951,.31) * base;
    cut.y += .49 * p.y;
    vec4 rubble = texture2D(noiseMap, (cut + 23. * broad.gr + 3.7 * mottle.rg) / vec2(48.,82.));${detailed ? '' : farGround}
    float gritLight = (rubble.b - .5) * .64 + (rubble.a - .5) * .44 + (mottle.b - .5) * .37;
    ${detailed ? /* glsl */`
    // Raw white noise belongs to close stones. The same print used to
    // drive the whole valley, stamping grain onto fields and distant ice.
    gritLight *= .16 + .19 * (1. - smoothstep(8.,46.,range));
    turf.ba = mix(vec2(.5),turf.ba,.31);
    grit.ba = mix(vec2(.5),grit.ba,.44);
    ` : ''}float veins = (rubble.g - .43) + .44 * (mottle.g - .43);
    // The long axis of the valley runs roughly north to south. Project
    // joints down both sets of faces and blend by exposure at the head,
    // keeping the vertical grain out of the horizontal beds.
    vec2 alongFace = base + .11 * driftField + 7.5 * (broad.gr - .5) + 2.75 * mottle.gr;
    float jointY = altitude + 6.3 * (gully.g - .45) + 1.8 * mottle.r;
    vec2 weight = n.xz * n.xz;
    vec4 joint = mix(texture2D(outcrop, vec2(alongFace.x, jointY) / vec2(192.,371.)),
                     texture2D(outcrop, vec2(alongFace.y, jointY) / vec2(146.,461.)),
                     (weight.x + .0001) / (weight.x + weight.y + .0002));
    ${detailed ? '' : 'joint = mix(joint,average,lying);\n    '}float sideLight = dot(moon.xz,vec2(-n.z,n.x)) * inversesqrt(weight.x + weight.y + .025);
    float stoneLight = joint.a - .5 + .69 * (joint.b - .5) * sideLight;${detailed ? '\n    stoneLight *= .41;' : ''}
    // Successive lava beds crop out in dark steps, broken at the gullies.
    // A thin sky-facing edge catches light above each shadowed face. Filter
    // the rim and secondary seams by their projected thickness.
    float level = altitude - .015 * p.x + .022 * p.z + 11. * broad.r + 2.8 * mottle.g;
    float bedPixel = fwidth(level);
    float layer = level + 1.44 * scarp.g + .89 * joint.a + 4.6 * (gully.r - .5);
    float phase = .122 * layer + .92 * sin(.048 * layer) + .52 * broad.g;
    float secondary = sin(.345 * layer + .73 * cos(.141 * layer));${detailed ? /* glsl */`
    // Read the beds from the escarpment's irregular column instead of a
    // sine ladder, whose spacing repeated down every face. Each bed stays
    // near level along a face: only a gentle, smooth warp of about one bed
    // lip moves it (never the white-noise channel, which shreds the ledges
    // into speckle). The column's own lip marks the sky-facing rim. It
    // fills the upper half of the tile; the escarpment keeps the lower.
    float bedRow = (bedStretch * layer + 14. * (broad.r - .5)) / columnHeight;
    vec4 bed = textureGrad(basaltBeds,vec2(.5,.5 + .5 * max(bedRow,.5 / columnHeight)),vec2(0.,.5 * dFdx(bedRow)),vec2(0.,.5 * dFdy(bedRow)));
    float ledge = bedLedge(bed) + .72 * (scarp.r - .5)
                - 1.15 * (joint.g - .43) + 1.6 * (broad.g - .43);
    float rim = smoothstep(.12,.55,bed.g);` : /* glsl */`
    float ledge = sin(phase) + .39 * secondary + .72 * (scarp.r - .5)
                - 1.15 * (joint.g - .43) + 1.6 * (broad.g - .43);
    float rim = smoothstep(.47,.88,ledge) * (1. - smoothstep(.92,1.25,ledge));
    rim *= smoothstep(-.1,.62,-cos(phase));`}
    rim *= 1. - smoothstep(.8,4.8,bedPixel);
    float shelf = smoothstep(.13,.46,ledge + .74 * (gully.r - .5));
    float slopeBreak = n.y + (mottle.g - .43) * .51 + (gully.g - .46) * .48 + .26 * (joint.r - .5);
    float steep = 1. - smoothstep(.65,.972,n.y);
    float apron = 1. - smoothstep(88.,235.,altitude + 175. * (joint.r - .5));
    float rock = (1. - smoothstep(.765,.934,slopeBreak - .06 * shelf - .045 * apron)) * smoothstep(39.,115.,altitude);
    rock = max(rock, smoothstep(158.,353., altitude + (broad.r - .5) * 214.));
    float sun = max(0., dot(${detailed ? 'faceNormal' : 'n'}, moon));
    #ifdef VALLEY_LIGHT
      // Ground palettes are in display space. Soften the linear-light
      // attenuation on the key, keeping the skylight in sheltered gullies.
      float mountainLight = sqrt(valleySun(point));
      sun *= mountainLight;
    #endif
    vec3 light = ${detailed ? 'vec3(.39,.49,.507) + .08 * faceNormal.y + sun * vec3(.483,.53,.583)'
                    : 'vec3(.55 + .60 * sun + .12 * n.y)'};
    float frost = (1. - smoothstep(.30, .55, n.y)) * .55;
    float shade = .78 + .51 * (1. - coverage.w);
    // Scree fans cross weaker beds. Long notches in the more resistant
    // faces stay in shadow while iron-brown seams catch direct light.
    float flutes = -.26 * stoneLight + .87 * (joint.g - .43) + .79 * (gully.g - .43);
    float chips = .36 * stoneLight + .31 * (scarp.a - .5) + .4 * (rubble.g - .43);
    float facets = .43 * gritLight + .46 * veins + chips;
    float cracks = smoothstep(.10,.32,flutes + .53 * chips);
    float exposed = smoothstep(.1,.79,steep + .7 * (joint.r - .5) + .49 * (broad.g - .46));
    float cliff = clamp(.25 * steep + .87 * shelf * exposed * (1. - .75 * apron) + .44 * (mottle.r - .5),0.,1.);
    float iron = smoothstep(.11,.59,(gully.r - .5) + .44 * secondary + .79 * (broad.g - .46));
    vec3 talus = mix(vec3(.199,.211,.224),vec3(.256,.211,.182),min(1.,iron + .33 * apron));
    vec3 face = mix(vec3(.076,.088,.116),vec3(.152,.131,.126),iron);
    vec3 basalt = mix(talus,face,cliff);
    basalt *= shade * max(.23,1. + (.23 + .51 * cliff) * stoneLight + 1.02 * facets - .41 * cracks + .82 * (joint.r - .5)
                        + .69 * (mottle.g - .43) + .43 * (gully.r - .5));
    basalt += vec3(.089,.095,.091) * rim * exposed * (.79 + .62 * sun) * (1. - .68 * cracks);
    vec2 chipUV = (base + altitude * vec2(.13,-.16) + .51 * rubble.rg) / vec2(21.,32.);
    vec2 chipX = dFdx(chipUV), chipY = dFdy(chipUV);
    if (rock > 0. && range < 260.) {
      vec2 chips = textureGrad(outcrop,chipUV,chipX,chipY).ba - .5;
      float grain = ${detailed ? '0.' : 'textureGrad(noiseMap,chipUV * 4.2,chipX * 4.2,chipY * 4.2).a - .5'};
      float chip = chips.y + chips.x * (.26 + .59 * sun);
      basalt *= max(.38,1. + (1.12 * chip + .67 * grain) * (1. - smoothstep(70.,260.,range)));
    }
    ${detailed ? 'float snow = 0.; vec3 ice = vec3(1.);' : /* glsl */`// Last snow lies in the radial grooves and on the tops of each ledge.
    #ifdef DESCENT
      // Wind scours individual ledges and packs the broad hollows. Retain
      // the snow line, breaking its regular contours with the exposure.
      float drift = 124. * (gully.r - .5) + 119. * (mottle.g - .45) + 132. * (mottle.r - .5)
                  + 171. * (broad.r - .5) + 91. * (broad.g - .43) + 64. * (scarp.r - .5)
                  + 212. * (coverage.w - .49) + 42. * veins + 2.1 * driftField.x;
      float scour = 17. + shelf * (11. + 19. * broad.g);
    #else
      float drift = 292. * (gully.r - .5) + 118. * (mottle.g - .45)
                  + 140. * (broad.r - .5) + 81. * (scarp.r - .5) + 132. * (coverage.w - .49);
      float scour = shelf * 54.;
    #endif
    #ifndef WINTER
      // In summer the level heath has thawed. A whole white plain in the shade of a hill looked like a blue lake there.
      scour += 230. * smoothstep(.90,.985,n.y);
    #endif
    float snow = smoothstep(363., 405., altitude + drift + (n.y - .74) * 227. - scour);
    snow *= 1. - frost;
    #ifndef WINTER
      // The season decides what lies there, never the quality: in summer only what the gullies under the rim have kept, as on High.
      snow *= smoothstep(.50,.66,gully.r + .12 * (mottle.r - .5)) * (1. - smoothstep(.86,.95,n.y))
        * (1. - smoothstep(-.35,.30,dot(normalize(n.xz + 1e-4),normalize(vec2(.45,.9)))));
    #endif
    vec3 ice = mix(vec3(.374,.489,.623), vec3(.768,.853,.902),
                   smoothstep(.43, .86, n.y) * (.69 + .52 * gully.r));
    ice *= .82 + .29 * scarp.r + .17 * scarp.a;`}

    float grass = clamp(broad.r + (mottle.r - .5) * .56 + (mottle.g - .42) * .26
                  + (turf.r - .5) * .49, 0., 1.);
    vec3 meadow = mix(vec3(.068,.126,.132), vec3(.294,.303,.226), grass);
    #ifdef DAY
      light = ${detailed ? 'vec3(.472,.559,.684) + .13 * faceNormal.y + sun * vec3(.863,.754,.567)'
                    : 'vec3(.53,.61,.69) + .13 * n.y + sun * vec3(.72,.659,.535)'};
      meadow = mix(vec3(.226,.331,.203),vec3(.548,.535,.323),grass);
      basalt *= vec3(1.77,1.65,1.44);
      ice = mix(ice,vec3(.899,.933,.982),.58) * .84;
    #elif defined(SUNSET)
      light = ${detailed ? 'vec3(.476,.472,.59) + .18 * faceNormal.y + sun * vec3(1.28,.67,.313)'
                    : 'vec3(.525,.517,.593) + .19 * n.y + sun * vec3(1.18,.588,.293)'};
      meadow = ${detailed ? 'mix(vec3(.192,.254,.179),vec3(.543,.441,.243),grass)' : '// The blue sky overhead still reaches the grass, or it was brown.\n        mix(vec3(.205,.290,.245),vec3(.560,.500,.335),grass)'};
      basalt *= vec3(1.93,1.63,1.36);
      ice *= vec3(1.06,.965,.898);
    #elif defined(RAIN)
      // Low, oblique light through the opening in the cloud bank. The
      // exposed shelves pick up a cool sheen through the wet moss.
      light = ${detailed ? 'vec3(.455,.568,.69) + .107 * faceNormal.y + sun * vec3(.772,.578,.424)'
                    : 'vec3(.475,.569,.635) + .124 * n.y + sun * vec3(.835,.484,.314)'};
      meadow = mix(vec3(.087,.182,.149),vec3(.404,.385,.207),grass);
      basalt *= vec3(1.14,1.19,1.15);
      float glaze = smoothstep(.04,.42,facets + .18 * shelf - .34 * cracks);
      basalt += vec3(.064,.105,.126) * glaze * (.3 + steep);
      ice *= vec3(.905,.94,.953);
    ${detailed ? /* glsl */`#elif defined(AURORA)
      // Approximate the broad arc to the moon's right. Let snow pick up
      // its green light while leeward banks retain their midnight blue.
      vec2 arc = vec2(-moon.z,moon.x);
      float glow = smoothstep(.026,.72,.31 * faceNormal.y + dot(arc,faceNormal.xz));
      light += vec3(-.026,.186,.054) * glow * (.87 + .13 * sin(.044 * time));
    ` : ''}#endif
    ${detailed ? '' : /* glsl */`// Wind-packed snow retains a subtle blue shade in the narrow gullies.
    // Only its reflectance varies, leaving the surveyed skyline untouched.
    ice *= vec3(.982,.988,.993) + .14 * facets - vec3(.163,.14,.11) * cracks;
    #ifdef DESCENT
      // The sastrugi stay fixed to the pass. Stretch the grain along the
      // ridges and let the underlying slope and larger drifts bend them.
      vec2 across = mat2(.905,-.425,.425,.905) * base;
      across.x += .23 * altitude + 2.8 * mottle.r + .49 * rubble.r;
      vec2 windUV = across / vec2(6.7,24.);
      vec2 windX = dFdx(windUV), windY = dFdy(windUV);
      float span = fwidth(across.x);
      float pixelMetres = max(length(dFdx(base)), length(dFdy(base)));
      float crest = 0., glint = 0.;
      if (snow > 0. && range < 155.) {
        vec4 pack = textureGrad(noiseMap, windUV, windX, windY);
        float ripple = across.x * 13.1 + 9. * pack.r + 1.9 * turf.r;
        float ridges = sin(ripple) * (1. - smoothstep(.033,.137,span));
        float broken = smoothstep(.25,.68,pack.g);
        float relief = .63 * ridges * broken + 1.22 * (pack.r - .5) + .73 * (pack.g - .43);
        float grain = .48 * (pack.a - .5) + .25 * (turf.a - .5) + .26 * (grit.r - .5);
        crest = (relief + grain) * (1. - smoothstep(45.,155.,range));
        #if defined(DAY) || defined(SUNSET)
          // Filter the crystals out before their footprint becomes subpixel.
          float crystals = smoothstep(.665,.855,.64 * turf.b + .36 * pack.b);
          glint = crystals * (1. - smoothstep(.035,.12,pixelMetres));
        #endif
      }
      float lit = smoothstep(.025,1.59 * moon.y, sun + .18 * crest);
      #ifdef SUNSET
        // Sky light fills the lee side even when the low sun is warm.
        ice *= mix(vec3(.70,.852,1.046), vec3(1.074,1.02,.981), lit);
      #else
        ice *= mix(vec3(.737,.857,.988), vec3(1.046,1.038,1.016), lit);
      #endif
      ice *= 1. + .21 * crest;
      ice += vec3(.25,.232,.192) * glint * lit;
    #endif
    `}// Moss in damp hollows, ochre grass and shingle among the larger tufts.
    float bog = smoothstep(.025,.26,.73 * veins + .36 * (mottle.a - .5) - .67 * (broad.r - .5));
    float heath = .36 * gritLight + .44 * veins + .135 * (mottle.a - .5);
    meadow *= vec3(1.04,1.045,1.02) + heath - vec3(.30,.22,.12) * bog;
    meadow += vec3(.048,.023,-.019) * smoothstep(.5,.78,rubble.r + .56 * (mottle.r - .5));
    meadow *= .79 + .32 * turf.g + .28 * mottle.r + .38 * (grit.a - .5) + .49 * (turf.b - .5);
    meadow *= 1. - smoothstep(130., 270., altitude) * .25;
    // Carry the motion of the verge tufts out over the hayfields. The
    // same wind bends a long swath, changing reflected light while the
    // darker soil underneath stays fixed. Filter out fast, tiny ripples.
    vec2 gustUV = (mat2(.921,-.39,.39,.921) * base + vec2(time * 6.1,0.)
                  + 8.3 * broad.gr + 1.45 * mottle.rg) / vec2(74.,205.);
    vec2 gustSpan = max(fwidth(gustUV),vec2(.005,.001));
    float exposure = smoothstep(1.,8.,coverage.y) * smoothstep(4.,14.,altitude)
                   * (1. - smoothstep(87.,214.,altitude)) * (1. - smoothstep(530.,1300.,range));
    float gust = .31;
    if (exposure > 0.) {
      vec2 bend = textureGrad(noiseMap,gustUV,vec2(gustSpan.x,0.),vec2(0.,gustSpan.y)).rg;
      gust = smoothstep(.4,.72,bend.r + .27 * (bend.g - .43));
      meadow *= 1. + .104 * (gust - .31) * exposure * (1. - .49 * bog);
    }
    float pasture = smoothstep(3.8,9.,altitude) * smoothstep(.5,3.2,coverage.y)
                  * smoothstep(2.9,6.7,coverage.z) * (1. - smoothstep(.04,.4,coverage.x))
                  * smoothstep(.87,.969,n.y) * (1. - smoothstep(109.,156.,altitude));
    ${detailed ? pastureLight : ''}meadow = hayfields(meadow,base,pasture,gust,range,broad,mottle,turf,gritLight);
    meadow *= turfLight(base,range,pasture,gust,turf,rubble);
    ${detailed ? '' : `#ifndef WINTER
      meadow = plainMeadow(meadow,base,range,pasture,hayLie,broad,mottle,turf);
    #endif
    `}    #if defined(HIGH_PASTURE) && !defined(WINTER)
    {
      // A low, patchy mat remains between the individual verge stems
      // and the large sweeps of meadow colour farther up the valley.
      vec2 drift = mat2(.57,.822,-.822,.57) * base + vec2(.7,-.4) * altitude
                 + 6. * broad.rg + .82 * mottle.gr;
      vec2 fieldX = dFdx(drift), fieldY = dFdy(drift);
      float sward = pasture * smoothstep(2.,9.,range) * (1.-smoothstep(300.,620.,range));
      if (sward > .001) {
        vec2 bedScale = vec2(39.,21.);
        vec4 root = textureGrad(erosion,drift/bedScale,fieldX/bedScale,fieldY/bedScale) - .5;
        // Use the directional stem print for clusters of blades. The
        // mip average is neutral, leaving only the broader folds at range.
        vec2 earScale = vec2(8.,11.);
        vec2 tips = textureGrad(stems,drift.yx/earScale,fieldX.yx/earScale,fieldY.yx/earScale).rg
                  - vec2(.387,.056);
        float stand = smoothstep(-.13,.24,root.b+.21*root.a+.23*veins);
        vec3 stalk = vec3(1.) + vec3(.17,.115,.038)*(stand-.5);
        stalk += dot(root.rga,vec3(.19,.2,.24));
        stalk += (1.07+.29*gust)*tips.r + vec3(.46,.29,-.07)*tips.g;
        // The side of a cut facing the sun glints under a low camera.
        // Let the dry tufts stand out but keep the soil below in shade.
        #ifdef DAY
          stalk /= 1.+1.22*max(0.,meadow.g-.395);
        #endif
        meadow *= mix(vec3(1.),clamp(stalk,vec3(.67),vec3(1.27)),sward);
      }
      // Use height across the slope, rather than stretching a plan view
      // of the turf all the way up a steep cut. The texture axes run along
      // the valley and uphill. Warp the contours around small depressions.
      vec2 bank = vec2(dot(base,vec2(.35,.937)),2.84*altitude+.12*dot(base,vec2(.937,-.35)));
      vec2 tufts = (bank + 17.*broad.gr + 2.1*mottle.rg) / vec2(83.,37.);
      vec2 bankX = dFdx(tufts), bankY = dFdy(tufts);
      float rough = smoothstep(.003,.019,1.-n.y) * (1.-smoothstep(121.,233.,altitude))
                  * smoothstep(5.,10.,coverage.y) * smoothstep(3.,6.,coverage.z)
                  * (1.-smoothstep(330.,899.,range)) * (1.-rock);
      if (rough > .001) {
        vec4 hummock = textureGrad(erosion,tufts,bankX,bankY) - .5;
        float lit = dot(hummock.rg,vec2(.17,.37)) + .29*hummock.a;
        float straw = smoothstep(-.15,.27,hummock.b + .63*(mottle.g-.56) + .31*(broad.r-.5));
        meadow *= 1. + rough * (lit + vec3(.31,.21,.064)*(straw-.45));
      }
    }
    #endif
    ${detailed ? `#ifndef WINTER
      meadow = sward(meadow);
    #endif
    ` : ''}${detailed ? '' : /* glsl */`#if defined(DESCENT) && !defined(WINTER)
      // Between the stones of the level heath grows moss.
      rock *= 1. - .62 * smoothstep(.90,.985,n.y) * smoothstep(.40,.60,mottle.r + .5 * (broad.g - .43) + .4 * veins) * smoothstep(300.,350.,altitude);
    #endif
    `}vec3 col = mix(meadow, basalt, rock);
    ${detailed ? '' : /* glsl */`#if defined(DESCENT) && !defined(WINTER)
      // Green cushions of moss on the heath, as on High: without them the thawed stone looked like autumn.
      float cushions = smoothstep(.41,.57,.45 * mottle.g + .55 * turf.r + .30 * (broad.r - .5)) * smoothstep(.87,.96,n.y) * smoothstep(285.,340.,altitude);
      #ifdef SUNSET
        vec3 cushion = vec3(.33,.46,.19);
      #else
        vec3 cushion = vec3(.35,.46,.19);
      #endif
      col = mix(col, cushion * (.72 + .56 * turf.g), .7 * cushions * (1. - snow));
    #endif`}
    ${brekkaHills(detailed)}${detailed ? escarpment + rockShading + snowBasins : ''}
    ${detailed ? /* glsl */`#ifdef CLOUD_LIGHT
    float shadow = 0.;
    #else` : 'col = mix(col, ice, snow);'}
    vec2 wind = vec2(6.4,2.7) * time;
    float cloud = texture2D(noiseMap, (base + p.y * .18 + wind) / 980., 3.).r;
    float shadow = smoothstep(.29, .71, cloud) * smoothstep(90.,315.,altitude);
    ${detailed ? '#endif' + snowLight : 'col *= light * shade * (1.04 - .185 * shadow);'}
    float sand = smoothstep(.26,.74,coverage.x + .26 * (mottle.g - .45));
    float bank = (1. - smoothstep(2.,6.,coverage.z + 1.6 * (mottle.r - .5)));
    #ifdef DESCENT
      // Interrupt the smooth turf line at the lip of the river cut.
      float crumble = 3.6 * (turf.r - .5) + 2.3 * veins + 1.5 * gritLight + .35 * (grit.a - .5);
      bank = 1. - smoothstep(2.5,5.5,coverage.z + clamp(crumble,-1.3,1.3) - 1.2 * steep);
    #endif
    // From the air one sees how far out the river has laid its stones: ragged tongues, not a rim as wide as a wall.
    float overhead = smoothstep(.10,.35,(cameraPosition.y - point.y) / range) * smoothstep(40.,90.,range);
    bank = max(bank, overhead * smoothstep(1.5,3.,coverage.y) * (1. - smoothstep(5.2,6.9,coverage.z + 3.4 * (mottle.r - .5) + 2.6 * (broad.g - .43))));
    float gravel = max(bank, 1. - smoothstep(.2, 1.48, coverage.y + turf.g * .46));
    gravel = max(gravel, 1. - smoothstep(2.7,4.8,p.y + (mottle.r - .5) * 5.));
    vec3 shale = vec3(.15,.182,.212) * (.19 + .61 * turf.g + grit.a * .76 + grit.b * .45);
    shale *= 1. + .61 * gritLight + .62 * veins;
    // Irregular bars of lighter gravel in the otherwise flat alluvium.
    float bars = .62 * (broad.g - .43) + .64 * (mottle.r - .5) + .51 * (mottle.g - .43);
    shale *= 1. + bars * vec3(1.16,.98,.77) * (1. - smoothstep(3.,9.,p.y));
    // The river carries down brown rhyolite with the black basalt. Its bars are warm beside the water, and only the beach keeps the cold tone.
    shale *= mix(vec3(1.17,1.02,.86),vec3(1.),sand);
    vec3 haze = vec3(.413,.539,.647);
    #ifdef DAY
      haze = vec3(.77,.843,.866);
      shale *= vec3(2.57,2.27,1.98) * light;
    #elif defined(SUNSET)
      haze = vec3(.856,.647,.608);
      shale *= vec3(2.18,1.75,1.57) * light;
    #elif defined(RAIN)
      haze = vec3(.451,.553,.616);
      shale *= vec3(1.28,1.24,1.19) * light;
    #endif
    // coverage.y starts at the outside of the two-metre shoulder. The road
    // dips under the soil just before that edge. Match its chip positions
    // in local world space, then let the broken cut run into grass or snow.
    vec2 relative = point.xz - strip.xy;
    float along = dot(relative, vec2(strip.w, -strip.z));
    float lateral = dot(relative, strip.zw);
    vec2 stoneUV = point.xz * .21;
    vec2 dx = dFdx(stoneUV), dy = dFdy(stoneUV);
    float contact = .49 + .51 * smoothstep(-.86,.43,coverage.y);
    bool atLip = coverage.y > -.94 && coverage.y < 2.1 && range < 158. && coverage.z > 4. && sand < 1.;
    bool onBank = false;
    #ifdef DESCENT
      onBank = abs(point.x - 741.) < 55. && abs(point.z - 2008.) < 60. && coverage.y > 0. && range < 375.;
    #endif
    vec4 chip = vec4(0.);
    if (atLip || onBank) chip = textureGrad(flakes,stoneUV,dx,dy);
    if (atLip) {
      float airfield = max(max(-along,along-dimensions.x),abs(lateral)-dimensions.y*.5-6.);
      float verge = smoothstep(-.94,-.49,coverage.y) * (1. - smoothstep(1.3,2.1,coverage.y))
                  * (1. - smoothstep(65.,158.,range)) * smoothstep(4.,6.9,coverage.z)
                  * smoothstep(2.,6.,airfield) * smoothstep(3.2,7.,altitude) * (1. - sand);
      float rag = 2.4 * (turf.r-.5) + 1.17 * (mottle.g-.43) + .58 * (grit.r-.5);
      float lip = coverage.y + rag + .41 * (turf.a-.5) + .22 * (grit.a-.5)
                + .13 * (grit.b-.5) - .16 * (chip.a-.34);
      float bare = 1. - smoothstep(-.06,1.07,lip);
      float dust = .48*(grit.b-.5) + .24*(turf.b-.5) + .37*(grit.a-.5) + .21*(turf.g-.43);
      float cold = smoothstep(142.,278.,altitude);
      vec3 earth = packedStone * mix(vec3(.88,.84,.732),vec3(.79,.724,.701),cold);
      float glint = dot(chip.rg-.5,moon.xz);
      float stone = 1.94 * (chip.b-.477) + .76 * glint;
      float scatter = smoothstep(.19,.77,turf.g + .64*(grit.r-.5) + .26*(mottle.r-.5));
      float value = .99 + .36*(mottle.r-.5) + .43*(turf.r-.5) + dust + (.42+.55*scatter)*stone;
      earth *= max(.24,value);
      float roots = (1. - cold) * (1. - chip.a) * smoothstep(.17,.64,turf.g + .31 * (grit.a - .5));
      col = mix(col,earth,verge * bare * (1. - .44 * roots));
      gravel *= 1. - verge;
      contact = mix(contact,.84 + .16 * smoothstep(-.26,.45,coverage.y),verge);
    }
    col = mix(col, shale, gravel);
    ${detailed ? passScree : ''}
    #ifdef DESCENT
      // Lower hairpin. A wedge of loose stone spreads from the higher
      // road toward the tip. Leave a dark, broken lip below the turf.
      if (onBank) {
        float west = max(0., 755. - point.x);
        float foot = point.z - 1994.5 + .0044 * west * west;
        float top = 2028. - .288 * (point.x - 752.) - point.z;
        float blend = smoothstep(689.,725.,point.x) * (1. - smoothstep(779.,789.,point.x))
                    * smoothstep(0.,5.,min(top,foot)) * smoothstep(0.,1.6,coverage.y)
                    * (1. - smoothstep(190.,375.,range));
        float flakesLight = 1.9 * (chip.b - .477) + .74 * dot(chip.rg - .5,moon.xz);
        float debris = .77 * gritLight + .34 * (grit.b-.5) + .38 * (turf.a-.5) + .76 * flakesLight;
        float edge = 3.7 * (mottle.r-.5) + 1.9 * (turf.r-.5) + .87 * (grit.a-.5) + .47 * debris;
        float lip = 1. - smoothstep(1.92,3.86,coverage.y + 1.7 * edge + 2.8 * (rubble.r - .5));
        lip *= smoothstep(0.,6.,top - foot);
        float width = mix(3.,18.,smoothstep(704.,779.,point.x));
        float spill = 1. - smoothstep(-3.,3.,top - width + 3.5 * edge + 6. * veins);
        float ochre = smoothstep(.27,.74,turf.g + .41 * (rubble.a - .5) + 1.1 * (mottle.r - .5));
        vec3 moss = meadow * light * mix(vec3(.96,.92,.8),vec3(1.19,1.02,.88),ochre);
        moss *= max(.39,.97 + .48 * debris + .4 * (turf.r - .5) + .35 * (grit.g - .43));
        vec3 stone = packedStone * mix(vec3(.89,.822,.774),vec3(.49,.392,.336),lip);
        stone *= max(.21,1. + debris + .58 * veins + .49 * (turf.r - .5));
        stone += packedStone * smoothstep(.49,.91,chip.a + .35 * (grit.a - .5)) * (.245 + .19 * lip);
        col = mix(col,mix(moss,stone,max(lip,spill)),blend * .91);
      }
      if (coverage.z < 7. && altitude > .2 && range < 420.) {
        // Project fine seams across the exposed face, so the strata survive
        // even on the nearly vertical cut below the bridge. Small offsets
        // let adjacent pieces of rock break at different heights.
        float cutWeight = smoothstep(.2,1.4,altitude) * (1. - smoothstep(220.,420.,range));
        float fracture = .41 * (turf.g - .43) + .51 * (mottle.r - .5) + .046 * (turf.a - .5);
        float ledgeY = altitude + .028 * p.x + .013 * p.z + fracture;
        vec4 chips = texture2D(noiseMap,vec2(dot(base,vec2(.72,.69)),ledgeY) / vec2(14.,3.3));
        float seam = sin(8.6 * ledgeY + 1.37 * sin(3.2 * ledgeY) + 1.8 * (chips.r - .5));
        float recess = smoothstep(.21,.82,seam + .72 * (chips.g - .43));
        float scale = 1. - smoothstep(68.,186.,range);
        float relief = .67 * (chips.r - .5) + .54 * (chips.g - .43) + .34 * (chips.a - .5);
        relief += .3 * (chips.b - .5) + .18 * (grit.b - .5) - .28 * recess * scale;
        vec3 face = mix(vec3(.175,.191,.221),vec3(.465,.458,.427),smoothstep(.28,.68,chips.r));
        face *= light * max(.24,1.07 + relief + .5 * gritLight);
        float rockFace = smoothstep(.05,.58,steep + .5 * veins + .22 * (turf.g - .43));
        col = mix(col,face,rockFace * bank * .86 * cutWeight);
        float moss = smoothstep(.052,.29,veins + .9 * (chips.g - .43) - .18 * steep + .44 * (turf.r - .5));
        float ledges = smoothstep(.63,2.66,coverage.z) * smoothstep(1.,4.,coverage.y);
        col = mix(col,meadow * light * vec3(.87,.91,.67),moss * ledges * bank * .87 * cutWeight);
        // Splash marks cling to the low ledges, with a broken, very dark
        // waterline beneath the damp mineral stain.
        float height = coverage.z + .23 * (chips.g - .43) + .29 * fracture + .09 * (grit.a - .5);
        float splash = 1. - smoothstep(.19,.67,height);
        float soaked = 1. - smoothstep(.02,.24,height);
        col *= 1. - (splash * vec3(.46,.41,.34) + soaked * .26) * cutWeight;
        col += haze * splash * smoothstep(.63,.92,chips.a) * .105 * cutWeight;
      }
    #endif
    ${brekkaBank}${detailed ? riverFace : ''}
    float footprint = max(fwidth(p.z), fwidth(p.x) * .28);
    if (sand > 0.) {
      vec3 ivory = strand(p, shale, haze, mottle, turf, grit, range, footprint);
      col = mix(col, ivory, sand * (1. - bank));
    }
    // Baked roadside and under-bridge contact darkening.
    col *= contact;

    // IS 50V runway, including the gravel flare at the Ástún access.
    // Resolve the boundary in metres even on coarse distant triangles.
    col = farmland(col, packedStone, along, lateral, broad, mottle, turf, grit);
    if (abs(lateral) < 27. && along > -8. && along < dimensions.x + 8.) {
      float flare = 6. * (1. - smoothstep(lateral < 0. ? 30. : 20.,36.,along));
      float edge = max(max(-along,along-dimensions.x),abs(lateral)-dimensions.y*.5-flare);
      float rough = 1.35 * (mottle.r - .5) + .86 * (turf.g - .44) + .74 * (grit.b - .5);
      float stripWeight = 1. - smoothstep(-.39,.51,edge + rough);
      // The same strip as the High ground: two pale wheel tracks in a worn middle, and grass coming in from the sides.
      float off = abs(lateral + .8 * sin(along * .011) + .7 * (turf.r - .5));
      float worn = smoothstep(4.,11.,off + 7. * (mottle.r-.48)) * mix(.45,1.,smoothstep(190.,490.,along) * (1. - smoothstep(565.,678.,along)));
      worn *= smoothstep(.22,.61,mottle.g + .21 * turf.r);
      float wheels = max((.35 + 1.3 * mottle.r) * .55 * exp(-1.5 * (off - 1.25) * (off - 1.25)),.42 * (1. - smoothstep(2.2,6.,off + 2. * (mottle.g-.45))));
      vec3 apron = packedStone * (.62 + .35*mottle.r + .38*turf.r + .4*(grit.a-.5) + .56*(grit.b-.5)
                               + .33*(mottle.g-.45) + .24*(turf.b-.5)) * vec3(1.05,1.,.90) * (.84 + .38 * wheels);
      vec3 shortGrass = meadow * light * vec3(.94,1.07,.94);
      col = mix(col, shortGrass, .72 * (1. - smoothstep(1.,5.6,edge + rough)));
      col = mix(col, apron, stripWeight * (1. - .84*worn));
    }

    ${detailed ? winterBasin : ''}float mist = exp(-abs(p.y - 48. - broad.r * 105.) * .024)
               * smoothstep(240., 970., range) * (.17 + .25 * mottle.r);${detailed ? meadowShade : ''}
    #ifdef RAIN
      // The same wind field as the moving cloud shadows. Let the mist
      // collect between ridges and break around the nearer hilltops.
      float rag = smoothstep(.25,.64,cloud + .37 * (mottle.r - .5));
      float height = 245. + 146. * broad.r + 94. * (cloud - .5);
      float veil = 1. - smoothstep(0.,132.,abs(p.y - height));
      mist += veil * rag * smoothstep(194.,854.,range) * ${detailed ? '.43*(1. - .8*aerialVeil.z)' : '.52'};
      col *= (1.06 - .14 * rag);
    #endif
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      DirectionalLightShadow key = directionalLightShadows[0];
      vec4 projected = vDirectionalShadowCoord[0];
      float edge = max(abs(projected.x-.5),abs(projected.y-.5));
      if(edge<.5) {
        float strength = getShadow(directionalShadowMap[0], key.shadowMapSize, key.shadowIntensity,
                                   key.shadowBias, key.shadowRadius, projected);
        #ifdef VALLEY_LIGHT
          strength = mix(1.,strength,mountainLight);
        #endif
        col *= 1.-${detailed ? 'vec3(.376,.33,.226)' : '.33'}*(1.-strength)*(1.-smoothstep(.41,.5,edge));
      }
    #endif
    ${detailed ? /* glsl */`#ifdef RAIN
      // A low sun behind the driver catches a few shelves and the
      // meadow underneath the bow, leaving wet ravines cool.
      float split = smoothstep(.42,.63,cloud+.19*(mottle.r-.48));
      float lit = (1.-split)*smoothstep(.02,.54,sun)*smoothstep(21.,156.,range);
      col += (col*vec3(.62,.27,.06)+vec3(.046,.019,.008))*lit;
    #endif
    ` : ''}${detailed ? distanceLight : ''}col = mix(col, haze, mist);
    gl_FragColor = sRGBTransferEOTF(vec4(col, 1.));
    #ifdef LAMPS
      vec3 painted = gl_FragColor.rgb;
      gl_FragColor.rgb = underLamps(painted,point,n,mix(nightShare.x,nightShare.y,smoothstep(.0,.75,sun)),3.6);
      ${detailed ? '' : /* glsl */`#if defined(AURORA) && !defined(WINTER)
        // The sky's share: the green light of the curtain on the fields, or field and road would run together in brown-black.
        // Pale gravel has enough of the moon and keeps its own tone.
        gl_FragColor.rgb += painted * vec3(.28,.81,.44) * (.6 + .4 * n.y) * (1. - snow) / (1. + 22. * dot(painted,vec3(.3,.5,.2)));
      #endif`}
    #endif
    #include <colorspace_fragment>
    ${detailed ? stormFog : '#include <fog_fragment>'}
  }
`

const standardTerrain = terrainFragment(false)
const detailedTerrain = terrainFragment(true)

export function terrainMaterial(texture: THREE.Texture, moon: THREE.Vector3, origin: THREE.Vector2,
                                time: THREE.Uniform<number>, runway: FieldFrame, light: SkyLight) {
  const detailed = activeGraphics().shader === 'high'
  const material = new THREE.ShaderMaterial({
    defines: { [light.toUpperCase()]: 1, DESCENT: !!runway.continuation, HIGH_PASTURE: detailed, ...(light !== 'day' && { LAMPS: 1 }) },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      ...((light === 'day' || light === 'sunset') && {valleyCeiling: {value:null}}),
      noiseMap: { value: texture },
      outcrop: { value: basaltTexture() },
      ...(detailed && {
        basaltBeds: { value: basaltBeds() },
        erosion: { value: erosionTexture(terrainNoise()) },
        brokenRock: { value: rockTexture() },
        mountainRelief: { value: mountainRelief() },
        meadowPlan: { value: null }, meadowDepth: { value: 0 },
      }),
      brekkaRelief: { value: brekkaRelief() },
      flakes: { value: gravelTexture() },
      packedStone: { value: packedStone[light] },
      farms: { value: fieldTexture(runway) },
      hay: { value: hayTexture() }, ...(!detailed && tidy.mownOn(origin)),
      stems: { value: turfTexture() },
      moon: { value: moon },
      origin: { value: origin }, time,
      strip: { value: new THREE.Vector4(runway.south.x,runway.south.z,runway.right.x,runway.right.z) },
      dimensions: { value: new THREE.Vector2(airstrip.length,airstrip.width) },
      nightShare: { value: new THREE.Vector2(...nightShare[light] ?? [1,1]) }, lampMap, ...lampUniforms,
    },
    vertexShader, fragmentShader: detailed ? detailedTerrain : standardTerrain,
    lights: true, fog: true, toneMapped: false,
  })
  return material
}
