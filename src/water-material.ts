import * as THREE from 'three'
import { highlandMist } from './highland-mist'
import { valleyLightGLSL } from './valley-light'
import { rainFront, showerLight } from './rain-front'
import { activeGraphics } from './graphics'
import { deckGLSL, reflectDeck } from './tidal-span'
import { tidalMaps, tidalSteps } from './tidal-profile'
import { bayFinish, baySurface, riverFinish, riverLight, shoreFinish, tidalLight } from './tidal-light'
import type { SkyLight } from './sky'
import { coastRidge, coastRidgeGLSL } from './coast-ridge'
import { farReflection, seesFjord } from './far-coast'
import type { terrainFor } from './terrain-height'
import type { Steps } from './steps'
import type { Track } from './types'
// Installs the direction-aware fog chunks that the bay fog also calls.
import './aerial-fog'

// Wave-peak tint, in display-referred colour like the rest of the bay.
// Green-teal light through a thin crest; hue about 143 degrees, clear of
// the boost pads' cyan (about 180 to 184 degrees).
export const crestGlow = { day: [.05,.12,.075], sunset: [.055,.13,.08] } as const
const vec = (c: readonly number[]) => 'vec3(' + c.join(',') + ')'
// A sun or moon low behind a swell crest that faces the viewer shines
// through its thin top. Day and sunset only; the surf-zone swell is zero
// offshore, and the same shelter term dims it under the mirrored ridges.
export const crestLight = /* glsl */`
          #if defined(DAY) || defined(SUNSET)
          {
            #ifdef SUNSET
              const vec3 crestGlow = ${vec(crestGlow.sunset)};
            #else
              const vec3 crestGlow = ${vec(crestGlow.day)};
            #endif
            float lip = smoothstep(.3,.92,swell.x) * smoothstep(-.1,.45,swell.y);
            // Mostly the low sun behind the crest; skylight alone shows a little.
            float backlit = .25 + .75 * smoothstep(-.2,.9,dot(normalize(eye.xz),normalize(moon.xz)));
            float lowSun = 1. - smoothstep(.2,.7,moon.y);
            colour += crestGlow * lip * backlit * (.35 + .65 * lowSun) * shelter;
          }
          #endif
`

// Shared with the wet strand. x is local easting, d is positive offshore,
// and the last component points landward as a crest approaches.
export const surfGLSL = /* glsl */`
  vec3 surfWave(float x, float d, float t) {
    // Longshore interference breaks the front into shorter groups.
    // Crest the wind wave without pushing water through the upper beach.
    // The run-up crosses a gently sloping beach. Stretch the wave
    // over the last metres to avoid a second dry lip under the trough.
    d *= .24 + .76*smoothstep(3.,17.,abs(d));
    float crossSea = sin(.135*d + .067*x + .625*t);
    float phase = .382*d + 1.25*t + 1.31*sin(.031*x + .112*t)
                + .48*crossSea + .29*sin(.12*x + .057*d - .33*t);
    float swell = sin(phase);
    float group = .80 + .20*sin(.080*d + .025*x + .47*t);
    float crest = swell + .15*(2.*swell*swell-1.);
    return vec3(.188*group*crest + .071*crossSea, swell, cos(phase));
  }
`

// Short waves ride the two existing currents. The finer train travels with
// the slower one. Filter by its travel as well as its projected footprint.
const capillaries = /* glsl */ `
        vec2 shortScale = sea ? vec2(13.,7.) : vec2(4.2,8.6);
        vec4 creases = movingNoise((crossing + .37 * eddy) / shortScale,
                                  (.02 + .069 * abs(current)) / shortScale);
        shortSlope += vec2(creases.a - .5,creases.g - .46) * .16
                    * (1. - smoothstep(.033,.27,wavePixel));`

// In the bay these slopes bend the existing sky and cliff reflection.
// Elsewhere use the same key and horizon as the wet edge. The wash, foam
// and bank shadows are still applied on top of the glints.
const waveLight = /* glsl */ `
        float resolved = 1. - smoothstep(.11,.84,wavePixel);
        shortSlope *= resolved;
        #ifdef BAY
        if (!sea)
        #endif
        {
          vec3 faceNormal = normalize(vec3(shortSlope.x,1.,shortSlope.y + ripple));
          float skyFacing = dot(ray.xz,shortSlope);
          float crestLight = max(0.,dot(reflect(ray,faceNormal),moon));
          float grazingLight = clamp(1. + ray.y,0.,1.);
          col += (skyFacing > 0. ? horizon - col : col) * (1.72 * skyFacing * grazingLight);
          col += sparkle * (.09 + .18 * grazingLight) * pow(crestLight,78.) * resolved;
        }`

/** What the material below reads, painted ahead. */
export function* waterPrints(track: Track, sky?: THREE.CubeTexture): Steps<void> {
  if (activeGraphics().shader === 'high') yield* tidalSteps(!!sky && seesFjord(track))
}
export function waterMaterial(texture: THREE.Texture, moon: THREE.Vector3, time: THREE.Uniform<number>,
                              light: SkyLight, land: ReturnType<typeof terrainFor>, sky?: THREE.CubeTexture) {
  const coast = sky && seesFjord(land.track)
  const quality = activeGraphics().shader
  const high = quality === 'high'
  const fine = quality !== 'low'
  const wideBeach = high && land.shoreline(0) < -1000
  const seaSlope = fine ? ' + vec3(shortSlope.x,0.,shortSlope.y)' : ''
  const shortWaves = fine ? /* glsl */ `
        vec2 waveSpan = fwidth(p);
        float wavePixel = max(waveSpan.x,waveSpan.y);
        vec2 shortSlope = .115 * vec2(wave.a + chop.g - .96,wave.r - chop.a);`
    + (quality === 'high' ? capillaries : '') + waveLight : ''
  const material = new THREE.ShaderMaterial({
    defines: { [light.toUpperCase()]: 1, BAY: !!coast },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      noiseMap: { value: texture },
      deckCentre:{value:null}, deckAcross:{value:null},
      ...(high && (light === 'day' || light === 'sunset') && {valleyCeiling:{value:null}}),
      ...tidalMaps(land.track,high,!!coast),
      ...(coast ? { coastSky:{value:sky}, ...coastRidge(land), ...farReflection(land.track) } : {}),
      moon: { value: moon },
      time,
    },
    fog: true, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 rapid;
      varying vec4 channel;
      varying vec3 point;
      varying vec2 coord;
      varying vec2 swell;
      uniform float time;
      #include <fog_pars_vertex>
      ${surfGLSL}
      void main(){
        point = position;
        coord = uv;
        swell = vec2(0.);
        channel = rapid;
        if (uv.x > 2.) {
          float d = uv.y;
          vec3 wave = surfWave(point.x,d,time);
          // Inland of the last run-up the sea mesh lies under the sand.
          // Stop it rising through the river that cuts across that strip.
          float zone = smoothstep(-9.,-6.,d) * (1. - smoothstep(37.,77.,d))
                     * (1. - smoothstep(450.,950.,length(cameraPosition.xz - point.xz)));
          // Height and direction of the same travelling swell. Interpolate
          // both so the breaking lip follows the displaced mesh at all times.
          swell = wave.yz * zone;
          point.y += wave.x * zone;
        } else {
          // A few centimetres of standing chop in fast water. Leave the
          // shoreline vertices buried and the broad, slow reaches level.
          point.y += .072 * rapid.x * (1. - abs(uv.x)) * sin(uv.y * .59 + 2.7 * time);
        }
        vec4 mvPosition = modelViewMatrix * vec4(point,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      varying vec4 channel;
      varying vec3 point;
      varying vec2 coord;
      varying vec2 swell;
      uniform sampler2D noiseMap;
      uniform vec3 moon;
      uniform float time;
      #include <fog_pars_fragment>
      // Suppress detail that moves more than a texel in a tenth of a
      // second. At grazing angles the pixel footprint dominates instead.
      vec4 movingNoise(vec2 uv, vec2 travel) {
        vec2 footprint = max(fwidth(uv), travel);
        return textureGrad(noiseMap, uv, vec2(footprint.x,0.), vec2(0.,footprint.y));
      }
      ${high ? /* glsl */`
      #ifdef VALLEY_LIGHT
        ${valleyLightGLSL}
      #endif
      ${highlandMist}` : ''}
      ${high ? tidalLight + deckGLSL : ''}
      #ifdef BAY
        uniform samplerCube coastSky;
        uniform sampler2D farProfile;
        uniform vec2 farOffset;
        ${coastRidgeGLSL}

        // The projected area of a ripple can be far thinner than a pixel
        // looking down the road. Gradually trade chop for broad wind lanes.
        vec3 fjord(vec3 eye, float range, vec4 wind, vec4 big, vec4 small,
                   vec2 swell, vec3 sparkle, vec3 horizon, float detail${fine ? ', vec2 shortSlope' : ''}) {
          float offshore = coord.y;
          float deep = smoothstep(12.,135.,offshore);
          vec2 p = point.xz;
          vec2 lane = p + vec2(-1.24,-2.13)*time;
          vec4 breeze = texture2D(noiseMap, (mat2(.93,.37,-.37,.93) * lane
                        + 225.*wind.rg) / vec2(730.,168.)) - vec4(.5,.46,.5,.5);
          float slope = dot(breeze.rga, vec3(.21,.067,.10));
          float crossWind = .142*wind.r + .165*wind.a;
          float band = sin(.057*p.x + .147*p.y + 1.2*time + 7.*breeze.r);
          float far = 1.-smoothstep(280.,2300.,range);
          vec2 windUV = (lane + vec2(1.18*wind.r,3.7*wind.g)) / vec2(51.,17.);
          vec4 facets = movingNoise(windUV,vec2(.0018,.008)) - .5;
          float skin = .9*facets.r + .46*facets.g + .26*facets.a;
          float surface = .055*swell.y + slope + .018*band*far + .85*crossWind + .16*skin;
          vec2 wrinkle = vec2(big.r+small.g-.96,big.g+small.r-.96);
          wrinkle += vec2(.64,.91)*(big.ab+small.ba-1.)*detail;
          ${high ? baySurface : `vec3 normal = normalize(vec3(.054*wind.g + .42*slope + .079*wrinkle.x,
                                      1.,surface + .128*wrinkle.y)${seaSlope});`}
          vec3 bounce = reflect(eye,normal);
          // Rough patches show adjacent facets of the sky rather than a
          // perfect mirror. Self-occluded facets go dark at grazing angles.
          float above = abs(bounce.y);
          vec3 ray = vec3(bounce.x,above,bounce.z);
          vec3 cloud = sRGBTransferOETF(vec4(textureLod(coastSky,ray,
                                    1.03 + 1.5*(1.-far)).rgb,1.)).rgb;
          vec2 ridge = seaRidge(point.x,offshore,ray.xz);
          float mountain = smoothstep(.005,.03,ridge.x) * (1.-smoothstep(ridge.x-.037,ridge.x+.037,above));
          float mist = smoothstep(310.,5000.,ridge.y);
          // Sauðanes is across the open water, beyond the local height
          // grid. Keep the open north and west free of mirrored terrain.
          vec2 base = point.xz + farOffset;
          vec2 projected = base + ray.xz * max(1300.,6150.-dot(base,ray.xz));
          float bearing = atan(projected.x,-projected.y)*.63661977;
          float height = textureLod(farProfile,vec2((180.*bearing+.5)/181.,.5),0.).r*.125;
          float distant = smoothstep(.004,.033,height)*(1.-smoothstep(height-.025,height+.037,above));
          distant *= 1.-smoothstep(.91,1.,bearing);
          mountain = max(mountain,.87*distant);
          float shininess = clamp(.89 + 1.21*eye.y + 1.6*surface,0.,1.);
          vec3 blue = vec3(.047,.138,.21);
          vec3 teal = vec3(.067,.268,.281);
          vec3 flank = vec3(.127,.183,.213);
          float glass = .48;
          #ifdef DAY
            blue = vec3(.069,.232,.34);
            teal = vec3(.128,.349,.333);
            flank = vec3(.254,.30,.269);
            glass = .42;
          #elif defined(SUNSET)
            blue = vec3(.138,.172,.261);
            teal = vec3(.147,.304,.321);
            flank = vec3(.231,.201,.234);
            glass = .60;
          #elif defined(RAIN)
            blue = vec3(.062,.145,.181);
            teal = vec3(.087,.239,.247);
            flank = vec3(.15,.192,.206);
            glass = .50;
          #endif
          vec3 reflected = mix(cloud,mix(flank,horizon,mist*.58),mountain);
          float shelter = (1.-.67*mountain) * (.69+.31*smoothstep(-.12,.054,bounce.y));
          vec3 colour = mix(teal,blue,deep);
          colour = mix(colour,reflected,glass*(.34+.66*shininess));
          colour *= (.97 + .095*swell.x + 1.40*surface + .21*skin + .22*wrinkle.y)
                    * (.78 + .22*shelter);
          // Highlight is attached to the actual key, and breaks into
          // smaller streaks in the direction of travel of the short waves.
          float angle = max(0.,dot(bounce,moon));
          float path = pow(max(0.,dot(normalize(eye.xz),normalize(moon.xz))),48.);
          ${high ? bayFinish : `float glint = .22*pow(angle,55.) + .53*pow(angle,410.);
          glint += .22*path*smoothstep(-.015,.063,surface+.13*wrinkle.y);
          #ifdef RAIN
            glint *= .64;
          #endif
          float edgeLight = smoothstep(.11,.52,skin + .32*wrinkle.y + .12*band*far);
          colour += sparkle * (glint + .25*edgeLight*far) * shelter;`}
          // After the High finish, which replaces most of the bay colour.
          ${crestLight}
          return colour;
        }
      #endif
      ${high ? rainFront : ''}
      ${high ? riverLight : ''}
      ${wideBeach ? surfGLSL : ''}
      void main(){
        vec3 sightline = point - cameraPosition;
        vec3 ray = normalize(sightline);
        bool sea = coord.x > 2.;
        vec2 crests = swell;
        ${wideBeach ? `// On long routes only one row of vertices reaches the beach.
        // Recover the same travelling crest on the sparse ocean ribbon.
        if (sea && coord.y < 77.) {
          float activeSurf = smoothstep(-6.,1.,coord.y) * (1.-smoothstep(37.,77.,coord.y));
          crests = surfWave(point.x,coord.y,time).yz * activeSurf;
        }` : ''}
        float turbulence = channel.x;
        // UV distance grows upstream, so positive advection carries foam to
        // the mouth. The broader swell travels inwards from the fjord.
        vec2 p = sea ? point.xz : vec2(coord.x * 7.,coord.y);
        vec2 current = sea ? vec2(-.42, -1.13) : vec2(.025, 1.56);
        vec2 scale = sea ? vec2(67.,31.) : vec2(13.,26.);
        vec2 tidal = p + current * time;
        vec2 crossing = p + current * (.69 * time);
        vec4 wind = vec4(0.);
        vec4 bed = vec4(0.);
        if (sea) {
          // Two oblique trains of ripples cross a much larger moving swell.
          // A coarse mip bends their paths so the tile doesn't form a grid
          // in the sun's reflection when looking down from the cliffs.
          wind = textureLod(noiseMap,mat2(.86,-.51,.51,.86) * tidal / vec2(513.,276.),2.5) - vec4(.5,.46,.5,.5);
          vec2 drift = wind.rg;
          tidal = mat2(.956,.293,-.293,.956) * tidal + drift * vec2(34.,27.);
          crossing = mat2(.824,-.566,.566,.824) * crossing - drift.yx * vec2(21.,14.);
        } else {
          // Shallow runs break over features fixed to the bed. Warp the
          // two moving currents in opposite directions around those shoals.
          bed = texture2D(noiseMap,point.xz / vec2(17.,13.)) - vec4(.5,.46,.5,.5);
          vec2 rock = bed.rg * (.36 + 1.26 * turbulence);
          tidal += rock;
          crossing -= rock.yx * .63;
        }
        vec4 wave = movingNoise(tidal / scale, vec2(.09,.21) / scale);
        vec2 eddy = (wave.rg - .5) * vec2(.53,.88);
        vec4 chop = movingNoise((crossing + eddy) / (scale * .43), vec2(.18,.44) / scale);
        float detail = 1. - smoothstep(.58, 2.2, fwidth(p.y));
        float ripple = (wave.r + chop.r - 1.) * .224 + (chop.g - .43) * .091 * detail;
        ripple += (.103 * (wave.a - .5) + .094 * (chop.a - .5)) * detail;
        if (sea) {
          float swellLight = .117 * wind.r + .087 * wind.a
                           + (.146 * (wave.a - .5) + .09 * (chop.a - .5)) * detail;
          ripple = mix(ripple,swellLight,smoothstep(6.,53.,coord.y));
          ripple *= 1. - smoothstep(52., 267., coord.y);
        } else {
          ripple = ripple * .76 + (.065 + .115 * turbulence) * bed.a;
        }
        float fresnel = clamp(.86 + ray.y * 1.42 + ripple * 3.7 + crests.x * .13 - crests.y * .11, 0., 1.);
        // A level mirror seen from below saturates to sky blue. Between
        // steep rock walls most reflected light comes from the stone.
        fresnel *= 1. - .82 * channel.w;
        vec3 col = mix(vec3(.043,.138,.195), vec3(.348,.511,.637), fresnel);
        vec3 sparkle = vec3(.43,.53,.58);
        vec3 washTint = vec3(.776,.877,.914);
        vec3 strand = vec3(.234,.267,.287);
        vec3 horizon = vec3(.413,.539,.647);
        vec3 gleam = vec3(.47,.61,.71);
        #ifdef DAY
          col = mix(vec3(.092,.298,.34), vec3(.493,.686,.788), fresnel);
          sparkle = vec3(.687,.649,.528);
          washTint = vec3(.953,.976,.98);
          strand = vec3(.411,.398,.352);
          horizon = vec3(.77,.843,.866);
          gleam = vec3(.91,.86,.64);
        #elif defined(SUNSET)
          col = mix(vec3(.18,.231,.329), vec3(.667,.525,.511), fresnel);
          sparkle = vec3(.95,.577,.262);
          washTint = vec3(.945,.818,.73);
          strand = vec3(.338,.283,.277);
          horizon = vec3(.856,.647,.608);
          gleam = vec3(.98,.589,.25);
        #elif defined(RAIN)
          // A warm band breaks up on the moving water under the gap
          // in the western clouds. Use the same sky tint on the wet sand.
          float west = max(0.,dot(ray.xz, normalize(moon.xz)));
          float gap = smoothstep(.72,.98,west) * smoothstep(.34,.96,fresnel);
          col = mix(vec3(.046,.125,.168),vec3(.377,.524,.578),fresnel);
          col += gap * vec3(.34,.077,-.037) * (.64 + .63 * wave.r);
          sparkle = vec3(.776,.479,.275);
          washTint = vec3(.766,.891,.924);
          strand = vec3(.216,.258,.258);
          horizon = vec3(.451,.553,.616);
          gleam = vec3(.916,.631,.423);
        #endif
        float spec = max(0.,dot(ray.xz, normalize(moon.xz)));
        col += pow(spec,40.) * smoothstep(.014,.12,ripple) * sparkle;${shortWaves}

        #ifdef BAY
          if (sea) col = fjord(ray,length(sightline),wind,wave,chop,crests,sparkle,horizon,detail${fine ? ',shortSlope' : ''});
        #endif
        float foam = 0.;
        if (sea && coord.y < 66.) {
          // The strand falls 4.6 cm per metre. Use the displaced height
          // for the edge of the wash, even when the wave is retreating.
          float margin = coord.y + point.y * 21.74;
          float shallow = 1. - smoothstep(7., 56., margin);
          vec2 backwash = vec2(p.x - .13 * time, p.y - .19 * time - point.y * 3.7);
          vec4 lace = movingNoise((backwash + eddy * 1.72) / vec2(12.,9.),vec2(.07,.13) / vec2(12.,9.));
          float drift = (wave.r-.5)*2.1 + (lace.a-.5)*1.05 + (chop.g-.46)*1.61;
          // Keep the water dark behind each breaking crest. Stagger its
          // white lip along the wave, then let a lacy wake drain away.
          float lip = 1.06 - 2.85*crests.y + drift;
          float height = crests.x + .17*crests.y;
          float face = smoothstep(.14,.94,height + .31*(wave.g-.46));
          float bore = smoothstep(-.47,.34,lip) * (1.-smoothstep(.72,2.44,lip));
          float froth = lace.g + .52*(lace.a-.5) + .3*(chop.a-.5);
          float lacework = smoothstep(.34,.67,froth + .22*(wave.g-.46));
          float surge = .12 + .88*smoothstep(.32,.59,.56*wave.r+.43*wind.r+.44*lace.r);
          // Thin broken streaks at the contact line. Keep the contrast
          // in the coarse wave groups when the foreground recedes.
          vec2 waterUV = vec2(point.x + .13*time + drift*.56, coord.y + 3.2*time + drift*.41);
          vec4 spray = movingNoise(waterUV/vec2(9.5,4.8),vec2(.006,.025));
          float fleck = .89*(spray.r-.5) + .62*(spray.g-.46) + .38*(spray.a-.5);
          lacework = clamp(lacework + 1.27*fleck,0.,1.);
          col *= 1.+shallow*(.17*fleck+.095*(spray.a-.5));
          float plume = smoothstep(.0,1.1,lip) * (.08 + .73*lacework);
          float breaker = max(bore*(.64+.49*lacework+.94*fleck),plume) * face * shallow * surge;
          float edge = margin + .82*drift + .57*fleck - 1.;
          float rim = 1.-smoothstep(.13,.85,abs(edge));
          float wash = smoothstep(-.10,.7,edge)*(1.-smoothstep(.9,5.6,edge));
          foam = max(breaker,max(rim*(.63+.37*lacework),wash*(.12+.73*lacework)));
          ${high ? shoreFinish : ''}
          foam *= smoothstep(.06,.66,margin) * (1.-smoothstep(405.,975.,length(sightline)));
          float trough = 1.-smoothstep(.06,1.42,abs(lip + .53));
          col += vec3(.025,.072,.052) * shallow * (.8+wave.r) * (.68+.32*crests.x);
          col *= 1.-.41*trough*face*shallow;
          // A negative margin is normally occluded. Where the river has
          // cut a channel the water remains visible behind the wash.
          // Match the sky and key-light reflection on the adjoining sand.
          // Otherwise each retreat exposes a bright flickering waterline.
          float film = smoothstep(-1.65,-.22,margin) * (1. - smoothstep(.17,1.88,margin));
          float grazing = clamp(1. + ray.y,0.,1.);
          vec3 wetEdge = mix(strand, horizon * (.86 + ray.y * .15), .14 + .72 * grazing * grazing * grazing);
          wetEdge += gleam * pow(max(0.,dot(ray * vec3(1.,-1.,1.),moon)),83.);
          col = mix(col,wetEdge * (.89 + .22 * lace.r),film);
        } else if (!sea) {
          // Follow the river UVs through bends. Warp a narrow, fast set of
          // streaks around the slower current to split and rejoin the flow.
          float run = p.y + current.y * time;
          vec2 downstream = vec2(p.x + .81 * eddy.y + .16 * (wave.a - .5),run + eddy.x);
          downstream += bed.rg * (.36 + .52 * turbulence);
          vec2 stretch = vec2(8.7,42.);
          vec4 streak = movingNoise(downstream / stretch,vec2(.063,.21) / stretch);
          float riffle = sin(1.74 * run + wave.g * 9.2 + streak.r * 13. + p.x * 1.11);
          float bank = smoothstep(.42,.85,abs(coord.x));
          float white = .61 * wave.r + .25 * chop.g + .22 * wave.g + .73 * (streak.g - .46);
          white += .11 * bank + (.09 * riffle + .17 * (wave.a - .5) + .24 * (streak.a - .5)) * detail;
          // Standing crests pick up and shed patches of aerated water.
          // The low-frequency pulse moves downstream with each surge.
          float pulse = sin(.41 * run + 2.4 * wave.r + .33 * p.x);
          float crossChop = sin(4.15 * run + .58 * p.x + 5.1 * bed.r + 2.7 * wave.r);
          float crest = .34 * bed.r + .72 * bed.g + .44 * bed.a + .09 * pulse;
          float froth = .47 * white + .48 * (wave.g + streak.a - .45) + crest;
          float breaking = turbulence * smoothstep(.34,.92,froth + .17 * crossChop * detail);
          float frothDetail = clamp(.72 + .55 * bed.a + .4 * bed.b, .33, .94);
          foam = .62 * smoothstep(.65,.97,white);
          foam += (1. - foam) * frothDetail * breaking;
          col *= 1.03 + .36 * (streak.r - .5) + .21 * (streak.a - .5) - .23 * bank;
          col += vec3(.018,.023,.028) * riffle * detail + vec3(.013,.055,.049) * turbulence;
          float sheen = crest + ripple + .18 * turbulence * crossChop;
          col += sparkle * (.13 + .28 * turbulence) * smoothstep(.25,.52,sheen) * detail;
          #ifdef DESCENT
            // A deep cold thread beneath the sky reflection, then reflected
            // bank shadow and a thin wake where the current shears the rock.
            float edge = channel.z + .064 * bed.r + .025 * riffle * detail;
            float shallows = smoothstep(.4,.97,edge);
            vec3 bottom = vec3(.039,.122,.158) + vec3(.047,.09,.073) * (bed.r + .51);
            col = mix(col,bottom,(1. - .74 * fresnel) * (.5 - .32 * shallows));
            col *= 1. - .4 * shallows;
            float swash = .47 * bed.g + .56 * (wave.g - .45) + .33 * (chop.r - .5);
            float runup = edge + .096 * turbulence + .064 * channel.y + .19 * bed.a;
            float rim = smoothstep(.704,.946,runup + .41 * swash);
            float frothLine = smoothstep(-.148,.17,swash + .51 * (streak.a - .5) + .23 * bed.a);
            float splash = (.129 + .81 * frothLine) * rim;
            float trail = smoothstep(.52,.91,runup) * smoothstep(.021,.27,swash + .11 * crossChop * detail);
            foam = max(foam * (1. - .56 * shallows),max(splash,trail * .83));
          #endif
          ${high ? riverFinish : ''}
          // High opposing banks and the deck shelter the narrowest reach.
          vec3 shade = vec3(1.) - channel.y * vec3(.52,.48,.41);
          col *= shade;
          washTint *= shade;
        }
        col = mix(col,washTint,clamp(foam,0.,1.));
        // Rock breaks through the stream behind Ástún. Keep the dark bed
        // fixed as the existing two currents run around and over the bars.
        float pixel = min(.7,fwidth(coord.x));
        if (channel.w > 0.) {
          float thread = abs(coord.x + .82 * bed.r + .43 * bed.g);
          float width = .29 + .32 * bed.g - .18 * bed.r;
          float edge = .63 + .45 * bed.a + .48 * bed.g + .24 * bed.r;
          if (thread > edge + 1.2 * (1. - channel.w)) discard;
          float wet = 1. - smoothstep(width - .08 - .5 * pixel,width + .09 + .5 * pixel,thread);
          float broken = smoothstep(-.10,.23,.63 * bed.a + bed.g + .42 * bed.r);
          float shine = wet * (.24 + .71 * broken) * (1. - .43 * pixel);
          float grit = clamp(.53 + .49 * bed.b + .58 * bed.a + .71 * bed.r,.06,.99);
          vec3 stone = strand * (.21 + .56 * grit) * (1. - .25 * wet);
          col = mix(col,mix(stone,col,shine),channel.w);
        }
        ${high ? 'if (!sea) lowCloud(col,ray,length(sightline),point.y,1.);' : ''}
        gl_FragColor = sRGBTransferEOTF(vec4(col,1.));
        #include <colorspace_fragment>
        #if defined(BAY) && defined(USE_FOG) && defined(FOG_EXP2)
          // Leave a darker waterline below the far cliff. Keep the full
          // atmospheric fade towards the open, seaward horizon.
          float fog = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          if (sea) {
            vec2 dir = normalize(ray.xz);
            fog *= 1.-.38*smoothstep(.20,.46,dir.x)*(1.-smoothstep(-.17,.24,dir.y));
          }
          gl_FragColor.rgb = mix(gl_FragColor.rgb,aerialColour(fogColor,vAerialRay,fog),fog);
        #else
          #include <fog_fragment>
        #endif
        ${high ? showerLight : ''}
      }
    `,
  })
  if (high) reflectDeck(material,land)
  return material
}
