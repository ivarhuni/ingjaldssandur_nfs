import * as T from 'three'
import { ringUpload } from './ring-upload'
import { dip, spread } from './vehicle-light'
import { airstrip } from './airstrip'
import { bridge, deckHalfLength, descentWidth, isDescent } from './descent'
import { bridgeGravel } from './road-624'
import { onGravel, roadStations, runwayBlend } from './road-surface'
import { openGround } from './open-contact'
import { landAt } from './terrain-height'
import { extraRoom } from './open-verges'
import { isRacingTrack, makeTrackFrame } from './tracks'
import { fordDepth } from './race-fords'
import { makeJumpPose } from './race-jumps'
import { liftOffRoad } from './set-piece-director'
import { ContactOnset, LandingOnset, type Impact, type ImpactCause } from './impact-events'
import { bankTravel, bladeTravel, gravelTravel, lugPrint, stoneLight, stoneShape, tumble, tyreWake, wakeUniforms } from './tyre-wake'
import { rainEmitter, rainFragment, rainVertex } from './rain-spray'
import { particleDetail } from './particle-detail'
import { activeGraphics } from './graphics'
import { dustHeaps, dustVolumes } from './dust-cloud'
import { Sparks } from './sparks'
import { AirField } from './air-field'
import { aloft } from './aloft'
import { Grain } from './grains'
import { GivesWay, type MovingCar } from './gives-way'
import { skyDirection, type SkyLight } from './sky'
import type { SceneState } from './replay'
import { rearFootprints } from './rear-footprints'
import { standingGrass } from './meadow-size'
export { rearFootprints } from './rear-footprints'
import type { Track, TrackFrame, Vehicle } from './types'

const clamp = (v: number) => Math.max(0, Math.min(1, v))

// A small tileable noise field, independent of camera motion. Its fine grains
// and broader billows share a lookup in the spray and tread fragment shaders.
function turbulentMap(random: () => number, soft: boolean) {
  const size = 128
  const data = new Uint8Array(size * size)
  const field = Float32Array.from({ length: size * size }, random)
  const value = (x: number, y: number, n: number) => field[(x % n) + (y % n) * n]
  function octave(x: number, y: number, n: number) {
    x *= n / size
    y *= n / size
    const i = Math.floor(x), j = Math.floor(y)
    let u = x - i, v = y - j
    if (soft) {
      u *= u * (3 - 2 * u)
      v *= v * (3 - 2 * v)
    }
    return ((1 - u) * value(i, j, n) + u * value(i + 1, j, n)) * (1 - v)
      + ((1 - u) * value(i, j + 1, n) + u * value(i + 1, j + 1, n)) * v
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Keep the same seeded field for retries. High gravel uses smoothly
    // interpolated turbulence down to the smallest eddy, without white noise.
    data[x + size * y] = 255 * (soft
      ? .51 * octave(x, y, 8) + .31 * octave(x, y, 16) + .14 * octave(x, y, 32) + .04 * octave(x, y, 64)
      : .38 * octave(x, y, 8) + .28 * octave(x, y, 16)
        + .16 * octave(x, y, 32) + .1 * octave(x, y, 64) + .08 * field[x + size * y])
  }
  const map = new T.DataTexture(data, size, size, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Keep a fixed bank of lamp poses for the physical grid. Evaluate light on
// moving particles, so an already airborne cloud can enter a following beam.
function sprayLights(light: SkyLight) {
  const bank = () => Array.from({ length: 4 }, () => new T.Vector3())
  const frames = Array.from({ length: 4 }, () => new T.Matrix4())
  const front = bank(), rear = bank(), jet = bank()
  const charge = Array.from({ length: 4 }, () => new T.Vector4())
  const count = { value: 0 }
  const uniforms = {
    sprayCount: count, sprayFrame: { value: frames }, sprayPower: { value: charge },
    sprayFront: { value: front }, sprayRear: { value: rear }, sprayJet: { value: jet },
    sprayExposure: { value: light === 'day' ? .25 : light === 'sunset' ? .62 : light === 'rain' ? .88 : 1 },
  }
  function update(cars?: readonly Vehicle[]) {
    count.value = 0
    if (!cars) return
    for (let i = 0; i < cars.length && i < frames.length; i++) {
      // The player continues to light the road from the bumper camera.
      if (i && !cars[i].root.visible) continue
      const { lamps } = cars[i]
      const j = count.value++
      lamps.frame.updateWorldMatrix(true, false)
      frames[j].copy(lamps.frame.matrixWorld).invert()
      front[j].fromArray(lamps.front)
      rear[j].fromArray(lamps.rear)
      jet[j].fromArray(lamps.exhaust)
      charge[j].copy(lamps.emission)
    }
  }
  function reset() {
    count.value = 0
    for (let i = 0; i < frames.length; i++) {
      frames[i].identity()
      front[i].setScalar(0)
      rear[i].setScalar(0)
      jet[i].setScalar(0)
      charge[i].set(0, 0, 0, 1)
    }
  }
  return { uniforms, update, reset }
}

// Lens pairs are symmetric in the sprung frame. Fold across the centreline
// to shade each vertex with the nearer lens. This work stays off fragments.
const illumination = /* glsl */ `
  uniform int sprayCount;
  uniform float sprayExposure;
  uniform mat4 sprayFrame[4];
  uniform vec3 sprayFront[4], sprayRear[4], sprayJet[4];
  uniform vec4 sprayPower[4];
  uniform vec2 recycle; // next write position, reciprocal capacity

  // Four cars sliding together can fill the ring faster than the last
  // clods settle. Fade their final slots without affecting a quiet wake.
  float beforeReuse() {
    float remaining = fract((float(gl_InstanceID) - recycle.x) * recycle.y);
    return smoothstep(.055, .19, remaining);
  }

  #ifdef WATER_WAKE
    uniform vec3 waterKey;
    float waterRim(vec3 source) {
      float rim = max(0., dot(normalize(source - cameraPosition), waterKey));
      return .86 + .68 * rim * rim;
    }
  #endif

  #if defined(GRAVEL) && defined(CHIP)
    float seatClearance = 1.;
  #endif
  vec3 scatterLight(vec3 point, vec3 colour) {
    vec3 beam = vec3(0.);
    float tail = 0., flame = 0., ember = 0.;
    for (int i = 0; i < 4; i++) {
      if (i >= sprayCount) break;
      vec3 p = (sprayFrame[i] * vec4(point, 1.)).xyz;
      p.x = abs(p.x);
      #if defined(GRAVEL) && defined(CHIP)
        // The lamp transform already follows the sprung body. Dissolve
        // grit above the sill before it reaches an open seat or rider.
        if (p.y > .35) {
          vec2 seat = vec2(p.x, max(0., abs(p.z - .21) - .52));
          float clear = smoothstep(.31, .86, dot(seat, seat));
          seatClearance = min(seatClearance, mix(1., clear, smoothstep(.35, .56, p.y)));
        }
      #endif
      vec4 power = sprayPower[i];
      float distanceAhead = sprayFront[i].z - p.z;
      if (distanceAhead > 0.) {
        if (distanceAhead > 32.) continue;
        vec2 cone = p.xy - sprayFront[i].xy;
        cone += vec2(-${spread},${dip}) * distanceAhead;
        cone /= vec2(.56,.64) + vec2(.187,.104) * distanceAhead;
        float head = exp2(-1.24 * dot(cone,cone)) * (1. - smoothstep(3.,32.,distanceAhead));
        head *= smoothstep(0.,.45,distanceAhead);
        vec3 tint = mix(vec3(.48,.71,1.), vec3(1.,.61,.255), power.y);
        beam = max(beam, head * tint);
      } else {
        vec3 d = p - sprayRear[i];
        if (d.z < -1. || d.z > 6.) continue;
        float back = max(0., d.z);
        vec2 cone = d.xy / (vec2(.75,1.32) + vec2(.35,.16) * back);
        float pool = smoothstep(-.98,.27,d.z) * (1. - smoothstep(1.,5.8,back));
        #ifdef GRAVEL
          // Tail lamps are weak. Dust takes their red in the first metre and
          // then has only the sky and whoever drives behind.
          pool *= .17 * exp2(-2.1 * back);
        #endif
        tail = max(tail, pool * exp2(-dot(cone,cone)) * (.12 + .88 * power.x));
        if (power.z + power.w > .001) {
          vec3 gas = p - sprayJet[i];
          gas.xy /= .55 + .275 * max(0.,gas.z);
          float trail = smoothstep(-.52,.43,gas.z) * (1. - smoothstep(1.3,4.5,gas.z));
          trail *= exp2(-dot(gas.xy,gas.xy));
          flame = max(flame, trail * power.z);
          ember = max(ember, trail * power.w);
        }
      }
    }
    #ifdef GRAVEL
      // Opaque grit reflects less of the coloured spill than suspended water.
      #ifdef PLUME
        tail *= .69;
      #else
        tail *= .58;
      #endif
      flame *= .78;
      ember *= .78;
      beam *= .7;
    #endif
    vec3 spill = .76 * beam + vec3(1.28,.043,.014) * tail
      + vec3(.024,.45,1.66) * flame + vec3(1.65,.395,.045) * ember;
    vec3 tint = vec3(.05,.73,.79) * tail + vec3(.65,.16,0.) * flame + vec3(0.,.23,.70) * ember;
    return colour * (1. - sprayExposure * min(tint, vec3(.83))) + spill * sprayExposure;
  }
`

const vertex = /* glsl */ `
  ${wakeUniforms}
  uniform float seconds;
  uniform vec3 trackingVelocity;
  attribute vec4 birth;   // world position + emission time
  attribute vec4 motion;  // velocity (or skid endpoint) + lifespan
  attribute vec4 shape;   // parameters specific to each pool
  attribute vec4 shade;
  #ifdef FIELD_PRINT
    attribute vec2 camber;
  #endif
  #ifdef PLUME
    varying vec2 eddy;
    uniform vec3 splitLane;
  #endif
  varying vec2 local;
  varying vec4 pigment;
  varying vec2 phase;

  void main() {
    float age = seconds - birth.w;
    float f = age / max(0.001, motion.w);
    if (age < 0.0 || f >= 1.0) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    vec3 p = birth.xyz;
    vec2 q = position.xy;
    local = q;
    pigment = shade;
    phase = vec2(f, shape.w);
    #if !defined(GRAVEL) && (defined(CLOUD) || defined(CHIP))
      // A negative noise seed selects water within the existing dust and
      // debris pools. For water, shade stores tail, headlight and glint levels.
      bool wet = shape.w < 0.;
      if (wet) {
        float red = shade.r * (1. - smoothstep(.025, .185, age));
        vec3 sky = vec3(.34, .49, .69) + vec3(.42, .55, .63) * shade.g;
        #ifdef WATER_WAKE
          // The damp runway catches the moon between headlamp beams.
          sky *= waterRim(birth.xyz);
        #endif
        pigment.rgb = sprayCount > 0 ? sky : mix(sky, vec3(1., .09, .058), red) * shade.b;
      }
    #endif
    #ifdef PRINT
      // Interpolate both edges using the original wheel headings at the
      // endpoints, so neighbouring segments still meet on a slide.
      float along = q.y * 0.5 + 0.5;
      p = mix(p, motion.xyz, along);
      #ifdef FIELD_PRINT
        // Each endpoint carries the contact in the sign of its pressure.
        // Join neighbouring segments even while only one end is in grass.
        float grass = step(mix(shade.x, shade.y, along), -.0001);
        float crossStep = q.x * (1. + .54 * grass);
        p.xz += crossStep * mix(shape.xy, shape.zw, along);
        p.y += crossStep * mix(camber.x, camber.y, along);
      #else
        p.xz += q.x * mix(shape.xy, shape.zw, along);
      #endif
      // Negative steps suppress chevrons, including on wide slicks.
      phase = vec2(shade.z + abs(shade.w) * along, 0.);
      #ifdef GRAVEL
        phase.y = shade.w < 0. ? 0. : length(shape.xy);
      #endif
      pigment = vec4(.009, .012, .018, mix(shade.x, shade.y, along) * (1. - smoothstep(.36, 1., f)));
      #ifdef SOFT_PRINT
        // Use the actual contact on the ground for the scuff field. This
        // stays continuous across yaw changes and adjacent segments.
        pigment.rg = p.xz * .243;
        if (shade.w < 0.) {
          // Both ends of a shared join have the same contact time. As
          // loose material settles the fresh print tapers to a softer rut.
          float settled = smoothstep(.013, .16, age - shade.w * (1. - along));
          local.x *= 1. + .37 * settled;
          pigment.a *= 1. - .38 * settled;
        }
      #endif
      #ifdef FIELD_PRINT
        // World-space fibres stay in place as a tyre slides over them.
        pigment = vec4(p.xz * .243, grass, pigment.a);
        if (grass > 0.) {
          pigment.a = abs(mix(shade.x, shade.y, along)) * (1. - smoothstep(.18, .94, f));
          local = q;
        }
      #endif
      vec4 camera = modelViewMatrix * vec4(p, 1.);
    #elif defined(CLOUD)
      // The heavy spray initially follows the car but quickly loses speed.
      float drag = (1.0 - exp(-5.3 * age)) * .18868;
      p += motion.xyz * drag;
      #ifdef GRAVEL
        // Fine dust lifts over the skirt of heavier sand. Phase offsets
        // keep neighbouring billows from curling at exactly the same time.
        #ifdef PLUME
          // Keep the head of the plume narrow at the tread. Fine material
          // rides up over a low rolling foot, then drifts with the wind.
          float loft = step(.6,abs(shape.y));
          // Give each tread its own rolling eddy in the direction the
          // tyre threw the grit. The foot pushes out first. Air curls
          // over it, then the two slow together as drag takes over.
          float spin = (17. + 8. * fract(shape.w * .37)) * drag * wakeMotion;
          float curl = sin(spin);
          float roll = 1. - cos(spin);
          vec2 drift = motion.xz * inversesqrt(4. + dot(motion.xz,motion.xz));
          float radius = shape.x * (.33 + 1.82 * sqrt(f) + .16 * f);
          // The first tenth of a second is what the chase lens sees.
          // Air piles up behind the tyre, then sheds its vertical speed.
          float surge = 1. - smoothstep(.035, .17, age);
          float height = .041 + drag * shape.z * (1.12 + .14 * curl + (.23 + .48 * loft) * surge);
          height += radius * (.041 + .14 * loft) * roll;
          p.xz += drift * radius * (.32 * curl + .16 * roll * (1. - loft));
          p.xz += vec2(-.921,-.389) * (age - drag) * (.5 + 1.65 * loft) * wakeMotion;
          #ifdef POWDER
            // Tread ejects a short, dense skirt. The fine layer rolls
            // off it and stays in the accelerating wake a little longer.
            float flight = smoothstep(.005, .17, age);
            height = max(.045, height * (.58 + .63 * loft) - age * age * (2.6 - 1.68 * loft));
            radius *= .74 + .11 * loft;
            // Loosen the cloud as it leaves the wheel. At low speeds let
            // the tread show through until the powder moves past the arch.
            float clearWheel = max(flight, smoothstep(32., 144., dot(motion.xz, motion.xz)));
            pigment.a *= (.79 + .42 * fract(shape.w * .721)) * (.56 + .44 * clearWheel);
            p.xz += motion.xz * (.017 * loft * flight) * wakeMotion;
          #endif
          // Carry the two strata through the existing phase record.
          phase.y = (2. * loft - 1.) * (shape.w + 1.);
        #else
          float curl = sin(shape.w + age * 12.) * wakeMotion;
          float radius = shape.x * (.46 + 1.86 * sqrt(f));
          float height = .064 + drag * shape.z * (1. + .22 * curl);
        #endif
      #else
        float radius = shape.x * (.49 + 1.44 * sqrt(f));
        float height = wet ? .063 + drag * shape.z : max(.106 + age * shape.z + 1.38 * drag, radius * .317);
      #endif
      p.y += height;
      vec4 camera = modelViewMatrix * vec4(p, 1.);
      // Incline the cloud away from the eye, with its near edge just above
      // the road. A vertical sprite would be cut in half by the depth buffer.
      vec3 up = mat3(modelViewMatrix) * vec3(0., 1., 0.);
      vec3 away = normalize(vec3(0., 0., -1.) + up * up.z);
      vec3 right = cross(away, up);
      #ifdef GRAVEL
        vec3 sun = mat3(modelViewMatrix) * wakeLight;
        float rim = q.x * dot(sun, right) + q.y * (.77 + .31 * dot(sun, away));
        #ifdef PLUME
          // Backlight the fine upper edge. The darker foot still picks
          // up the real tail lights and following headlights below.
          float back = max(0., dot(sun, away));
          back *= back;
          #ifndef POWDER
            // The sun catches the crest without turning the whole fan
            // into a bright veil over the gravel.
            radius *= 1. - .09 * back;
            pigment.a *= 1. - .21 * back;
          #endif
          pigment.rgb *= max(.31, .89 + .71 * rim + .63 * back);
          float sweep = dot(right, mat3(modelViewMatrix) * motion.xyz);
          // Rotate the turbulent core in opposite senses on the two
          // sides. Only the silhouette and density use screen space.
          float turn = (.41 + .17 * loft) * spin * clamp(sweep * .32, -1., 1.);
          eddy = vec2(cos(turn), sin(turn));
          // Keep the foot at the contact patch. The crest peels outward
          // with the lateral throw, leaving a gap behind the differential.
          float lean = clamp(sweep * .084, -.87, .87) * (1. + .21 * curl) * (1. - f) * wakeMotion;
          #ifdef POWDER
            // Lay the heavy band almost parallel to the ground. A lighter
            // crest shears outwards higher up as it catches the air.
            camera.xyz += right * (q.x * (.89 + .34 * f) + lean * (.4 + .47 * q.y)) * radius
              + q.y * (up * min(height * .88, radius * (.29 + .45 * loft))
                    + away * radius * (.79 - .34 * loft));
          #else
            camera.xyz += right * (q.x * (1.03 + .23 * f) + lean * (.43 + .76 * q.y)) * radius
              + q.y * (up * min(height * .94, radius * abs(shape.y)) + away * radius * (1.13 - .54 * loft));
          #endif
          pigment.a *= mix(.53, 1., wakeMotion) * (.65 + .49 * smoothstep(0., .061, f) + .26 * surge)
            * (1. - smoothstep(.06, .93, f));
        #else
          pigment.rgb *= max(.17, .81 + .86 * rim + .27 * dot(sun, away));
          pigment.a *= mix(.67, 1., wakeMotion);
          camera.xyz += right * (q.x + .22 * q.y * curl) * radius * (1.03 + .58 * f)
            + q.y * (up * min(height * .86, radius * abs(shape.y)) + away * radius * 1.08);
        #endif
        // A negative aspect ratio means the stop lamps were lit at birth.
        if (sprayCount == 0 && shape.y < 0.) pigment.rgb += vec3(1., .04, .02) * stopGlow * (1. - smoothstep(.02, .135, age));
      #else
        camera.xyz += right * q.x * radius * (1.08 + .35 * f)
          + q.y * (up * min(height * .656, radius * shape.y) + away * radius * 1.32);
      #endif
      #ifndef PLUME
        pigment.a *= (.63 + .37 * smoothstep(0., .08, f)) * pow(1. - f, 1.45);
      #endif
    #elif defined(GRAVEL)
      ${tumble}
    #else
      // Flight above the local road plane, then one short inelastic bounce.
      float up = shape.y;
      float first = (up + sqrt(up * up + 19.62 * shape.z)) / 9.81;
      float b = max(age - first, 0.0);
      float lift = age < first ? shape.z + age * (up - 4.905 * age)
        : b * (.33 * (9.81 * first - up) - 4.905 * b);
      p += motion.xyz * (age - b * .36);
      p.y += max(0., lift) - shape.z;
      vec4 camera = modelViewMatrix * vec4(p, 1.);
      vec3 trajectory = motion.xyz;
      trajectory.y += b > 0. ? .33 * (9.81 * first - up) - 9.81 * b : up - 9.81 * age;
      #ifdef CHIP
        if (wet) trajectory -= trackingVelocity;
      #endif
      vec3 velo = mat3(modelViewMatrix) * trajectory;
      vec2 projected = velo.xy + camera.xy * velo.z / max(.1, -camera.z);
      vec2 axis = normalize(projected + vec2(.0001));
      #ifdef SPARK
        float halfLength = shape.x + clamp(length(projected) * .013, .026, .183);
        pigment.a *= (.9 + .1 * sin(85. * age + shape.w)) * (1.0 - f * f);
      #else
        float halfLength = wet ? shape.x + min(.093, length(projected) * -.0038 * shape.w)
          : shape.x * 1.31 + min(.042, length(projected) * .0024);
        #ifdef WATER_WAKE
          if (wet) halfLength *= 1. - .48 * smoothstep(1., 2.2, shade.b);
        #endif
        pigment.a *= 1. - smoothstep(.48, 1., f);
      #endif
      camera.xy += axis * halfLength * q.y + vec2(axis.y, -axis.x) * shape.x * q.x;
    #endif
    #if defined(CLOUD) || defined(CHIP)
      pigment.a *= beforeReuse();
      if (sprayCount > 0) {
        #ifdef CLOUD
          // Sample across the inclined mist so a lamp grazes its near edge.
          vec3 world = cameraPosition + camera.xyz * mat3(viewMatrix);
          vec3 lit = scatterLight(mix(p, world, .66), pigment.rgb);
          #if defined(PLUME) && !defined(POWDER)
            // A headlight grazing warm grit still picks up its colour.
            pigment.rgb = mix(pigment.rgb, lit, .79);
          #else
            pigment.rgb = lit;
          #endif
        #else
          #ifdef GRAVEL
            if (phase.y >= 0.) pigment.rgb = mix(pigment.rgb, scatterLight(p, pigment.rgb), .58);
            pigment.a *= seatClearance;
          #else
            pigment.rgb = scatterLight(p, pigment.rgb);
          #endif
        #endif
        #ifndef GRAVEL
          if (wet) pigment.rgb *= shade.b;
        #endif
      }
    #endif
    // Clear close spray before it reaches the lens, especially on bumper cam.
    #ifdef PLUME
      // Hold the sides of the fan in the near field. Further ahead,
      // thin the centre for a following driver's view into the bend.
      float corridor = 1. - smoothstep(.05, .23, abs(camera.x) / max(1., -camera.z));
      float farLane = smoothstep(6., 14., -camera.z);
      pigment.a *= mix(1.27 - .47 * corridor, .81 - .45 * corridor, farLane)
        * smoothstep(1.55, 3.68, -camera.z) * (1. - smoothstep(55., 87., -camera.z));
      // Screen halves are narrow. Thin a rival's distant cloud in this
      // lens, leaving the fan at either driver's own tyres untouched.
      float ahead = dot(splitLane, vec3(p.xz, 1.));
      pigment.a *= 1. - .54 * smoothstep(2.5, 7.6, ahead);
    #else
      pigment.a *= smoothstep(.55, 2.6, -camera.z) * (1. - smoothstep(67., 112., -camera.z));
    #endif
    gl_Position = projectionMatrix * camera;
  }
`

const fragment = /* glsl */ `
  ${wakeUniforms}
  uniform sampler2D flow;
  #ifdef FIELD_PRINT
    uniform vec3 straw;
  #endif
  #ifdef PLUME
    varying vec2 eddy;
  #endif
  varying vec2 local;
  varying vec4 pigment;
  varying vec2 phase;
  void main() {
    vec4 c = pigment;
    #ifdef PRINT
      float u = local.x;
      #ifdef FIELD_PRINT
        float field = pigment.b;
        float pressure = pigment.a;
        vec2 fibres = mat2(1.59,1.41,-1.13,2.8) * pigment.rg;
        c.rgb = vec3(.009, .012, .018);
      #endif
      float grain = phase.x * .41;
      #ifdef SOFT_PRINT
        float tread = 1.;
      #else
        float tread = .72 + .28 * smoothstep(.085, .16, abs(fract(u * 2.6) - .5));
      #endif
      #ifdef GRAVEL
        ${lugPrint}
      #endif
      #ifdef SOFT_PRINT
        // One ground sample varies both width and pressure, with no
        // continuous outline at either edge of the strip.
        vec2 contact = pigment.rg;
      #else
        vec2 contact = vec2(u * 1.1, grain);
      #endif
      #ifdef FIELD_PRINT
        contact = mix(contact, fibres, field);
      #endif
      float scuff = texture2D(flow, contact).r;
      #ifdef SOFT_PRINT
        float edge = abs(u) * (1.36 - .56 * scuff);
        float bed = 1. - smoothstep(.02, .8, edge);
        #ifdef POWDER
          // Leave undisturbed snow visible at the edges. A painted white
          // rim would stay conspicuous even in deep shadow at dusk.
          c.rgb = vec3(.037,.051,.078);
        #else
          c.rgb = mix(vec3(.2,.144,.094), vec3(.042,.028,.018), bed);
        #endif
        c.a *= tread * max(0., .95 * scuff - .12) * bed;
      #else
        c.a *= tread * (.4 + scuff) * (1. - smoothstep(.68, 1., abs(u)));
      #endif
      #ifdef FIELD_PRINT
        // The flattened blade tips catch light along one lip. Beneath
        // them the compressed strip is darker, broken by clumps and lugs.
        float fibre = smoothstep(.28,.72,scuff);
        float blade = u + .46 * (fibre - .5);
        float bedShade = (1. - smoothstep(.15, .94, abs(blade))) * (.29 + .64 * fibre);
        float lip = (1. - smoothstep(.025,.38,abs(blade-.39))) * (.042 + .51 * fibre * fibre);
        // A lug presses the bed, but the bent tips span the gaps.
        // Fade both before the edge of the strip, even on a dense clump.
        float tips = lip * mix(1., tread, .24);
        float pressed = bedShade * tread;
        float shoulder = 1. - smoothstep(.64,.985,abs(u));
        vec3 grassColour = straw * mix(vec3(.026,.044,.018),vec3(1.),tips / max(.001,tips+pressed));
        c.rgb = mix(c.rgb,grassColour,field);
        c.a = mix(c.a, min(.87, pressure * (tips + pressed)) * shoulder,field);
      #endif
    #elif defined(CLOUD)
      vec2 offset = vec2(phase.y * .71, phase.y);
      #ifdef PLUME
        // Advect one coherent fold over the other, using the same two
        // filtered flow samples. The envelope reaches zero inside the quad.
        float loft = step(0., phase.y);
        float turn = phase.x * wakeMotion;
        vec2 core = mat2(eddy.x, eddy.y, -eddy.y, eddy.x) * local;
        #ifdef POWDER
          // Keep fine grains inside each larger pocket of powder. A weaker
          // warp lets the grains separate instead of stretching into ribbons.
          vec2 field = offset + core * vec2(.36, .24);
          float fold = texture2D(flow, field - vec2(.06,.19) * turn).r - .5;
          vec2 grains = offset + mat2(1.89,.78,-.51,1.17) * local;
          float swirl = texture2D(flow, grains + .051 * fold - vec2(.08,.32) * turn).r - .5;
        #else
          vec2 field = offset + core * vec2(.136 + .063 * loft, .18);
          float fold = texture2D(flow, field - vec2(.06,.19) * turn).r - .5;
          float swirl = texture2D(flow, mat2(1.7,1.1,-1.1,1.7) * field + vec2(.18,.26) * fold
            - vec2(.04,.27) * turn).r - .5;
        #endif
        float across = local.x * local.x;
        float rise = local.y + (.39 + .13 * loft) * across - .56 * fold;
        float r2 = across + rise * rise;
        float edge = max(abs(local.x), abs(local.y));
        float falloff = (1. - smoothstep(.04, .91, r2 - .38 * swirl)) * (1. - smoothstep(.73, 1., edge));
        #ifdef POWDER
          // Fine airborne snow holds the blue sky even in the arch's
          // shadow. A few sharp crystals catch the key over that soft bed.
          // Separate the two scales with the same pair of flow samples.
          float fleck = smoothstep(.105, .295, swirl + .33 * fold);
          float crest = smoothstep(-.38, .52, rise + .28 * fold + .12 * loft);
          float mist = (1. - smoothstep(.01, 1., r2 - .17 * fold)) * (1. - smoothstep(.71, 1., edge));
          mist *= (.35 + .13 * loft) * clamp(.94 + 1.58 * fold, .31, 1.36);
          vec3 sky = mix(vec3(.10,.21,.38), vec3(.34,.53,.79), crest);
          vec3 powder = mix(sky, c.rgb * vec3(.71,.86,.98), .32);
          vec3 ice = c.rgb * mix(vec3(.64,.81,.99), vec3(1.39,1.4,1.43), crest);
          c.rgb = mix(powder, ice + vec3(.08,.12,.14) * (1. - turn), fleck);
          c.a *= mist + (.95 - .22 * loft) * fleck * falloff;
        #else
          float crest = smoothstep(-.31, .48, rise + .66 * swirl);
          c.rgb *= mix(vec3(.39,.37,.34), vec3(1.72,1.54,1.33), crest);
          // Keep the thin, backlit tip translucent even where a following
          // headlight catches it. Otherwise its wisps clip into white bands.
          float hot = crest * smoothstep(.62, 1.65, c.r);
          c.rgb *= 1. - .24 * hot;
          c.a *= 1. - .31 * hot;
          c.a *= falloff * clamp(.94 + 1.08 * fold + .67 * swirl, .17, 1.44);
          c.rgb *= 1. + .32 * fold + .14 * swirl;
        #endif
      #elif defined(GRAVEL)
        vec2 field = offset + local * vec2(.224, .173);
        float cloud = texture2D(flow, field - phase.xx * vec2(.08,.16)).r;
        float eddy = texture2D(flow, field * 2.73 + .19 * cloud - phase.xx * .28).r;
        float r = length(local) + (.51 - cloud) * .68 + (.49 - eddy) * .39;
        c.a *= (1. - smoothstep(.05, .95, r)) * (.24 + 1.46 * eddy);
        c.rgb *= .38 + 1.17 * cloud + .54 * (eddy - .5);
      #else
      // Stretch the same two noise reads into fine strands for the wake.
      vec2 field = offset + local * (phase.y < 0. ? vec2(.57, .083) : vec2(.167));
      float cloud = texture2D(flow, field + vec2(phase.x * .07, -.151 * phase.x)).r;
      float eddy = texture2D(flow, field * 2.12 - phase.xx * .132).r;
      float density = clamp(.37 + cloud * .82 + eddy * .66, 0., 1.52);
      if (phase.y < 0.) density *= .56 + .76 * smoothstep(.34, .7, eddy);
      float r = length(local) + (.48 - cloud) * .41 + (.51 - eddy) * .163;
      c.a *= (1. - smoothstep(.04, .98, r)) * density;
      c.rgb *= .697 + .57 * eddy;
      #endif
    #elif defined(SPARK)
      float heat = 1. - length(local * vec2(.84, .58));
      c.rgb = mix(c.rgb, vec3(1., .83, .44), smoothstep(.24, .98, heat) * (1. - phase.x));
      c.a *= smoothstep(.018, .55, heat) * (.76 + .24 * local.y);
    #elif defined(GRAVEL)
      ${stoneLight}
    #else
      if (phase.y < 0.) {
        c.a *= (1. - smoothstep(.02, 1., dot(local, local))) * (.77 + .23 * local.y);
      } else {
        float r = abs(local.x) + .61 * abs(local.y);
        c.rgb *= .51 + .67 * step(local.x, .17 - local.y * .49);
        c.a *= 1. - smoothstep(.77, 1.22, r);
      }
    #endif
    gl_FragColor = c;
    #include <colorspace_fragment>
  }
`

type Effect = 'PRINT' | 'CLOUD' | 'CHIP' | 'SPARK'

// Birth records form a fixed-size ring. Only freshly emitted ranges travel
// to the GPU. Existing particles continue moving against a single time uniform.
function layer(root: T.Group, kind: Effect, capacity: number, order: number,
  seconds: { value: number }, noise: T.Texture, wake?: ReturnType<typeof tyreWake>, rain?: { value: number },
  bank?: (x:number, z:number, rx:number, rz:number) => number) {
  const geometry = new T.InstancedBufferGeometry()
  const stones = !!wake && kind === 'CHIP'
  if (stones) stoneShape(geometry)
  else {
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
  }
  const stride = bank ? 18 : 16
  const data = new Float32Array(capacity * stride)
  const buffer = new T.InstancedInterleavedBuffer(data, stride)
  if (bank) geometry.setAttribute('camber', new T.InterleavedBufferAttribute(buffer, 2, 16))
  buffer.setUsage(T.DynamicDrawUsage)
  const upload = ringUpload(buffer, capacity)
  for (const [i, name] of ['birth', 'motion', 'shape', 'shade'].entries())
    geometry.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, 4 * i))
  const material = new T.ShaderMaterial({
    uniforms: { seconds, flow: { value: noise }, ...wake?.uniforms },
    defines: wake ? { [kind]: 1, GRAVEL: 1 } : { [kind]: 1 },
    vertexShader: (kind === 'CHIP' || kind === 'CLOUD' ? illumination : '') + (rain ? rainVertex : vertex),
    fragmentShader: rain ? rainFragment : fragment,
    transparent: true, depthWrite: false, side: stones ? T.FrontSide : T.DoubleSide,
    blending: kind === 'SPARK' ? T.AdditiveBlending : T.NormalBlending,
    polygonOffset: kind === 'PRINT', polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  if (rain) material.uniforms.activity = rain
  const recycle = kind === 'CLOUD' || kind === 'CHIP' ? new T.Vector2(0, 1 / capacity) : undefined
  if (recycle) material.uniforms.recycle = { value: recycle }
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Wheel effect ' + kind
  mesh.frustumCulled = mesh.visible = false
  geometry.instanceCount = 0
  mesh.renderOrder = order
  root.add(mesh)
  let cursor = 0, dirty = 0, expiry = 0
  return {
    mesh, material,
    // How many times longer than it was thrown for it stays in the air.
    linger: 1,
    add(x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, life: number,
      a: number, b: number, c: number, d: number, r: number, g: number, blue: number, alpha: number) {
      life *= this.linger
      let i = cursor * stride
      data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = start
      data[i++] = vx; data[i++] = vy; data[i++] = vz; data[i++] = life
      data[i++] = a; data[i++] = b; data[i++] = c; data[i++] = d
      data[i++] = r; data[i++] = g; data[i++] = blue; data[i++] = alpha
      if (bank) {
        data[i++] = r < 0 ? bank(x,z,a,b) : 0
        data[i] = g < 0 ? bank(vx,vz,c,d) : 0
      }
      geometry.instanceCount = Math.max(geometry.instanceCount, cursor + 1)
      cursor = (cursor + 1) % capacity
      expiry = Math.max(expiry, start + life)
      dirty++
    },
    reset() {
      cursor = dirty = expiry = geometry.instanceCount = 0
      if (recycle) recycle.x = 0
      mesh.visible = false
      buffer.clearUpdateRanges()
      // The grid primes each layer with one instance before the first tick.
      data.fill(0)
      buffer.needsUpdate = true
    },
    flush() {
      mesh.visible = seconds.value < expiry
      if (!mesh.visible) {
        geometry.instanceCount = cursor = 0
      } else upload(cursor, dirty)
      if (recycle) recycle.x = cursor
      dirty = 0
    },
  }
}

// The far end of the last tread print. A wheel lays its next print from
// here once it has rolled one print spacing further.
export function printTrail() {
  return { x: 0, y: 0, z: 0, rx: 0, rz: 0, opacity: 0, phase: 0, time: 0, run: 0 }
}
type Trail = ReturnType<typeof printTrail>
type Contact = { x: number, y: number, z: number, rx: number, rz: number, opacity: number }

// How the print's pattern phase advances: by wheel distance, by tractor
// lug (wrapping every 16), or as a negative time or distance span that
// suppresses chevrons on soft gravel and on wide slicks.
export const PrintStep = { Distance: 0, Lug: 1, Time: 2, Slick: 3 } as const
type PrintStep = typeof PrintStep[keyof typeof PrintStep]

// Lay one stretched print per `spacing` metres of wheel path, so the
// number per metre is the same at any frame rate. The wheel moved from
// `from` to the given contact this frame; the phase ran from p0 to p1.
export function layPrints(marks: ReturnType<typeof layer>, trail: Trail, from: Contact, p0: number,
  x: number, y: number, z: number, rx: number, rz: number, opacity: number, p1: number,
  travel: number, spacing: number, now: number, dt: number, life: number, mode: PrintStep) {
  trail.run += travel
  while (trail.run >= spacing) {
    trail.run -= spacing
    const t = 1 - trail.run / travel
    const ex = from.x + (x - from.x) * t, ey = from.y + (y - from.y) * t, ez = from.z + (z - from.z) * t
    // Turn the contact strip with the wheel, keeping its width.
    let erx = from.rx + (rx - from.rx) * t, erz = from.rz + (rz - from.rz) * t
    const w0 = Math.hypot(from.rx, from.rz), w1 = Math.hypot(rx, rz), span = Math.hypot(erx, erz)
    if (span > 1e-9) {
      const width = (w0 + (w1 - w0) * t) / span
      erx *= width
      erz *= width
    }
    const eo = from.opacity + (opacity - from.opacity) * t
    const time = now - dt * (1 - t)
    let phase = p0 + (p1 - p0) * t
    if (mode === PrintStep.Lug) phase %= 16
    if (Math.abs(eo) > .04 || Math.abs(trail.opacity) > .04) {
      let step = phase - trail.phase
      if (mode === PrintStep.Lug && step < 0) step += 16
      else if (mode === PrintStep.Time) step = -(time - trail.time)
      else if (mode === PrintStep.Slick) step = -step
      marks.add(trail.x, trail.y, trail.z, time, ex, ey, ez, life,
        trail.rx, trail.rz, erx, erz, trail.opacity, eo, trail.phase, step)
    }
    trail.x = ex; trail.y = ey; trail.z = ez; trail.rx = erx; trail.rz = erz
    trail.opacity = eo; trail.phase = phase; trail.time = time
  }
}

// A wheel that is not laying prints drags the trail's end along with it.
export function holdTrail(trail: Trail, x: number, y: number, z: number, rx: number, rz: number,
  opacity: number, phase: number, time: number) {
  trail.x = x; trail.y = y; trail.z = z; trail.rx = rx; trail.rz = rz
  trail.opacity = opacity; trail.phase = phase; trail.time = time; trail.run = 0
}

function tyre() {
  return { x: 0, y: 0, z: 0, rx: 0, rz: 0, opacity: 0, clouds: 0, stones: 0, print: printTrail() }
}

function driverState() {
  return {
    left: tyre(), right: tyre(), lug: 0, shear: 0, ready: false, suspended: false, speed: 0, lateral: 0, distance: 0, sideSpeed: 0,
    position: new T.Vector3(), ahead: new T.Vector3(), across: new T.Vector3(), bend: 0,
    landing: new LandingOnset(), landed: 0, field: false,
  }
}

// A racing grid and a Free Roam car use the same lighting and water
// shaders. The field only needs two axles and never needs a race station.
function airborne(root:T.Group, track:Track, light:SkyLight, seconds:{value:number}, noise:T.Texture,
  clouds:number, chips:number, wake?:ReturnType<typeof tyreWake>, rain?:{value:number}) {
  // Only increase individual drops and grit. Leave the larger billows and
  // sheets alone so a following driver can still see through the wake.
  const detail = particleDetail()
  const haze = layer(root, 'CLOUD', clouds, 1, seconds, noise, rain ? undefined : wake, rain)
  const gravel = layer(root, 'CHIP', chips * detail.density, 2, seconds, noise, rain ? undefined : wake, rain)
  if ((rain || (!wake && light === 'aurora')) && activeGraphics().particles === 'high') {
    const waterKey = { value: skyDirection(track, light) }
    for (const layer of [haze, gravel]) {
      layer.material.defines.WATER_WAKE = 1
      layer.material.uniforms.waterKey = waterKey
    }
  }
  const lamps = sprayLights(light)
  Object.assign(haze.material.uniforms, lamps.uniforms)
  Object.assign(gravel.material.uniforms, lamps.uniforms)
  const trackingVelocity = new T.Vector3()
  gravel.material.uniforms.trackingVelocity = { value: trackingVelocity }
  return { haze, gravel, lamps, trackingVelocity, detail }
}

// Races and Free Roam share the grade-aware two-hop trajectory.
// Racing can also lift clumps using the load and the packed wheel line.
function gravelEmitter(haze: ReturnType<typeof layer>, gravel: ReturnType<typeof layer>,
  dust: T.Color, random: () => number, height: (x: number, z: number, slot: number) => number,
  descent: boolean, powder = false) {
  const ricochet = !!gravel.material.defines.FACETED && !powder
  // Where the meadow stands its own blades are torn out (grass-clippings.ts), and few stones lie in it.
  const sward = !powder && standingGrass()
  return function emit(mist: boolean, px: number, py: number, pz: number, start: number,
    vx: number, vy: number, vz: number, f: T.Vector3, fast: number, slip: number,
    intensity: number, heavy: boolean, i: number, width: number, load = 0, brake = false,
    throwStrength = 0, local = i === 0, turf = 0) {
    if (descent) intensity *= bridgeGravel(px, pz)
    // Advance the same random sequence across the deck, without writing
    // new particles or clearing those still airborne from the approach.
    if (mist) {
      const rolling = random() < .48
      // Out of standing grass comes a little dry soil, no green smoke.
      if (sward) { intensity *= 1 - .93 * turf; turf *= .3 }
      const size = (.52 + random() * .43) * (1 + .21 * slip)
      const lift = (rolling ? 1.22 : 2.7) + random() * (rolling ? 1.55 : 4.3)
      const alpha = intensity * (!local ? .225 : heavy ? .33 : .385) * (.46 + .67 * fast + .32 * slip + .22 * load)
      // Match the two strata to the road. Coarser grit falls
      // back near the tread. Pale powder hangs above it longer.
      const { r, g, b } = dust
      const tone = rolling ? .69 : 1.04
      const life = (rolling ? .29 : .45) + .24 * random(), phase = random() * 100
      if (!intensity) return
      // Extra lateral load lifts the light fraction into a curling crest.
      // Keep heavier particles low and thicken the denser skirt instead.
      const rise = lift * (.47 + .7 * fast + .45 * slip) * (1 + (rolling ? .12 : .55) * throwStrength)
      haze.add(px, py, pz, start, vx, vy, vz, life,
        size, (brake ? -1 : 1) * (rolling ? .47 : .89), rise * (1 - .52 * turf),
        phase, r * tone * (1 - .36 * turf), g * tone, b * (rolling ? .61 : 1.04) * (1 - .48 * turf),
        alpha * (1 + .58 * throwStrength) * (1 - .77 * turf))
    } else {
      // Reuse the heavy end of the same distribution for clods. At
      // 1.35 m/s or less their two hops fit inside the existing lifetime.
      // Fine grit has a steeper launch and disperses into the plume.
      const weight = random() ** 2
      const coarse = weight > 1 - .72 * throwStrength
      const radius = (.0065 + weight * (heavy ? .0235 : .016)) * width
      const size = coarse ? (.014 + .009 * weight + .004 * throwStrength) * (powder ? 1.32 : 1)
        : radius * (1 + throwStrength * (powder ? .94 : .81))
      const angle = random()
      let up = coarse ? .55 + .8 * angle
        : .21 + angle ** 1.72 * (.68 + 3.24 * fast + 1.18 * slip)
          * (1 - .55 * weight) * (heavy ? 1.12 : 1) + .43 * throwStrength
      const albedo = coarse ? .12 + 1.45 * random() ** 2 : .19 + .88 * random() ** 1.58
      let life = Math.min(.46, up * 1.34 / 4.905 + .058 + .081 * random())
      const spin = random()
      if (!intensity || (sward && spin < turf * .85)) return
      // Turf shears at the roots. Damp crumbs travel a shorter distance.
      // Use the same random draw for the torn tips, without advancing the
      // gravel sequence differently when a tyre crosses the grass line.
      const clipping = spin < turf * .62
      const releaseSpeed = 1 - turf * (clipping ? .23 : .28)
      vx *= releaseSpeed
      vz *= releaseSpeed
      // Light clippings shed speed quickly. A single flight and a short
      // rest take the place of the two hops of a pebble. Reuse the
      // sampled angle and mass, so no later random choices change.
      const drag = 3.88 - .94 * weight
      if (clipping) {
        up = Math.min(2.34, .76 + .98 * up)
        life = up / 4.905 + .09
      }
      if (coarse) {
        // Heavy chips and soft clumps leave the tread with less speed.
        // Keep them inside the steeper fan of fast, fine grit.
        const release = (powder ? .71 : .83) - .22 * weight
        vx *= release
        vz *= release
      }
      // Each hop joins two sampled heights. Store both slopes
      // in the existing 16-float record, measured in metres of
      // rise per second of travel at the original velocity.
      const range = clipping ? bladeTravel(life, up, drag) : gravelTravel(life, up)
      const scale = 1 / (1 - f.y * f.y)
      const hit = Math.min(range, up / 4.905)
      const y0 = height(px, pz, i)
      const hx = px + vx * hit, hz = pz + vz * hit
      const y1 = height(hx, hz, i)
      const after = range - hit
      let dx = f.x * f.y * scale, dz = f.z * f.y * scale
      let skip = 0
      if (ricochet && (clipping || after > .0001)) {
        // Sample the bevel where the chip actually lands. The axle's
        // forward vector alone cannot see the crossfall of a shoulder.
        dx = (height(hx + .125, hz, i) - y1) * 8
        dz = (height(hx, hz + .125, i) - y1) * 8
        skip = bankTravel(after, up, dx, dz)
      }
      const rise = after > .0001
        ? (height(px + vx * range - dx * skip, pz + vz * range - dz * skip, i) - y1) / after : 0
      gravel.add(px, y0, pz, start, vx, (y1 - y0) / hit, vz, life,
        size, up, clipping ? drag : rise, spin, clipping ? -albedo : albedo, dx, dz, intensity * (local ? .96 : .74))
    }
  }
}

// `prints` adds the circuits' tread-print layer, the same shader and so
// the same program. Drift draws its own contact patches and passes false.
export function fieldLayers(root:T.Group, light:SkyLight, track:Track,
  ground:(x:number,z:number)=>number, prints=false) {
  let seed=track.seed
  function random() {
    seed=(Math.imul(1664525,seed)+1013904223)|0
    return (seed>>>0)/4294967296
  }
  const seconds={value:0}
  const plume=light!=='rain' && activeGraphics().particles==='high'
  const noise=turbulentMap(random,plume)
  const capacity=activeGraphics().particles==='high' ? 8192 : 4096
  if(light==='rain') {
    const layers=airborne(root,track,light,seconds,noise,112,288,undefined,{value:1})
    const rain=rainEmitter(layers.haze,layers.gravel,random,layers.detail,true)
    const marks=prints ? layer(root,'PRINT',capacity,-1,seconds,noise) : undefined
    return {...layers,seconds,random,rain,dust:undefined,marks,plume}
  }
  const wake=tyreWake(track,light,true,makeTrackFrame())
  const filmed=plume && activeGraphics().shader==='high'
  const layers=airborne(root,track,light,seconds,noise,filmed ? 420 : 96,160,wake)
  if (plume) layers.haze.material.defines.PLUME=1
  if (filmed) {
    dustVolumes(layers.haze,illumination,seconds,roadDust)
    wake.dust.setRGB(1,1,1)
  }
  const dust=gravelEmitter(layers.haze,layers.gravel,wake.dust,random,ground,isDescent(track))
  const marks=prints ? layer(root,'PRINT',capacity,-1,seconds,noise,wake) : undefined
  if (marks && plume) marks.material.defines.SOFT_PRINT=1
  return {...layers,seconds,random,dust,rain:undefined,marks,plume}
}

/** What the roads here are made of, dry, and what lies on them in winter. */
const roadDust = 0xb39f82, powderSnow = 0xf2f7ff
/** The finest of it, which is what hangs in the air: paler and greyer than the road it comes from. */
const fineDust = 0xbcae98

export function throwsClippings(track: Track, light: SkyLight, winter: boolean) {
  return !!track.openSides && !winter && (standingGrass() || light !== 'rain' && onGravel(track) && activeGraphics().particles === 'high')
}

export function makeSpray(track: Track, light: SkyLight = 'aurora', motion = true, heights?: Float32Array,
  winter = false, playerPack = true) {
  const root = new T.Group()
  root.name = 'Road spray'
  const seconds = { value: 0 }
  let seed = track.seed
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const unsealed = onGravel(track)
  const plume = unsealed && light !== 'rain' && activeGraphics().particles === 'high'
  const noise = turbulentMap(random, plume)
  const emissionSeed = seed
  const airfield = track.id === 'airport'
  const dampAsphalt = !unsealed && light === 'aurora'
  const sample = makeTrackFrame()
  const wake = unsealed ? tyreWake(track, light, motion, sample) : undefined
  // High detail keeps a whole drifting lap of prints; the ring recycles the oldest.
  const fieldPrint = track.openSides && !winter && activeGraphics().particles === 'high'
  // A flat mark cuts into a bank on the uphill side. Measure the rise
  // across the tyre once at emission. Shared endpoints use the same
  // sample in both segments, even when the outboard direction changes.
  const bank = fieldPrint ? (x:number, z:number, rx:number, rz:number) => {
    const land = landAt(track)
    return .5 * (land.height(x+rx,z+rz) - land.height(x-rx,z-rz))
  } : undefined
  const marks = layer(root, 'PRINT', activeGraphics().particles === 'high' ? 8192 : 4096, -1, seconds, noise, wake, undefined, bank)
  if (fieldPrint) {
    marks.material.defines.FIELD_PRINT = 1
    marks.material.uniforms.straw = { value: new T.Color({day:0xb4bf73, sunset:0xd39655, rain:0x526852, aurora:0x547068}[light]) }
  }
  // Saturated gravel throws muddy water in the same two pools as asphalt.
  // Keep lug imprints but skip the dry billows and stone geometry entirely.
  const rain = light === 'rain' ? { value: +motion } : undefined
  const filmed = plume && activeGraphics().shader === 'high'
  const {haze,gravel,lamps,trackingVelocity,detail}=airborne(root,track,light,seconds,noise,filmed ? dustHeaps : 448,608,wake,rain)
  const powder = winter && plume
  if (plume) {
    haze.material.defines.PLUME = 1
    gravel.material.defines.FACETED = 1
    if (throwsClippings(track, light, winter) && !standingGrass()) gravel.material.defines.CUT_GRASS = 1
    marks.material.defines.SOFT_PRINT = 1
    if (!powder && light === 'sunset') wake?.dust.setHex(0xe19b64)
  }
  if (powder && wake) {
    haze.material.defines.POWDER = 1
    gravel.material.defines.POWDER = 1
    marks.material.defines.POWDER = 1
    wake.dust.setHex(light === 'sunset' ? 0xffe9d7 : light === 'aurora' ? 0xb5d2f8 : 0xe8f4ff)
    wake.uniforms.rockColour.value.lerp(wake.dust,.69)
  }
  if (filmed && wake) {
    dustVolumes(haze, illumination, seconds, powder ? powderSnow : roadDust)
    // The volume is lit by the sky itself: only the tone of a throw is left.
    wake.dust.setRGB(1, 1, 1)
  }
  // On High the dust itself is air that the cars go through. In rain it carries
  // the mist off the tyres, and on asphalt nothing until something burns there.
  // The other cars of a network race throw theirs into the air of the first four.
  const real = activeGraphics().shader === 'high' && activeGraphics().particles === 'high'
  const own = !real || !playerPack ? undefined : filmed && wake ? new AirField(track, powder ? 'snow' : 'dust', powder ? powderSnow : fineDust)
    : new AirField(track, 'mist', rain ? 0xaeb8c0 : 0xb5b1aa)
  if (own) root.add(own.root)
  const air = own ?? (real ? aloft.air : undefined), dusty = filmed && !!wake && !!air
  const grains = air?.grains
  // Broken basalt, a few of them rusty; earth with its roots; hay and grass; packed snow.
  const stones = [0x8d867c, 0xa79b8a, 0xb5a791, 0x776f66, 0x9c7f66, 0x5e5954], earth = [0x5a4836, 0x6b5740, 0x4a3d2f], leaves = [0x54702a, 0x6b843a, 0x8d8a4c, 0x455f24], lumps = [0xf1f4f9, 0xe4ecf6]
  const some = (list: readonly number[]) => list[Math.floor(random() * list.length)]
  const field: (MovingCar & { away: number })[] = []
  // What stands beside the road and breaks. Its pieces fly by the clock of the spray.
  const gives = playerPack ? new GivesWay(seconds, air, root) : undefined
  /** One grain off the ground at a place: how it is flung, and what lies there. wild is how much of it is loose earth. */
  function fling(x: number, y: number, z: number, start: number, vx: number, up: number, vz: number, turf: number, wild: number, big = 1) {
    if (!grains) return
    const lot = random(), green = random() < turf, stay = 3.2 + 4.6 * random()
    if (green && random() < .62) grains.add(Grain.Blade, x, y + .03, z, start, vx * 1.25, up * 1.5, vz * 1.25, .016 + .034 * random(), stay, some(leaves), lot, y)
    else if (powder && random() < .86) grains.add(Grain.Snow, x, y + .02, z, start, vx, up, vz, (.010 + .040 * random() ** 4) * big, stay, some(lumps), lot, y)
    else if (green || random() < wild) grains.add(Grain.Clod, x, y + .02, z, start, vx * .9, up, vz * .9, (.009 + .026 * random() ** 3) * big, stay, some(earth), lot, y)
    else {
      // Most are chips, few are stones. What nobody could see lying there goes first.
      const chip = random() ** 4
      grains.add(Grain.Pebble, x, y + .02, z, start, vx, up, vz, (.0045 + .0145 * chip) * big, 1.5 + 1.2 * random() + 5 * chip, some(stones), lot, y)
    }
  }
  const splash = rain && rainEmitter(haze, gravel, random, detail)
  const sparks = layer(root, 'SPARK', 160, 3, seconds, noise)
  const steel = activeGraphics().shader === 'high' ? new Sparks(3072, 'Crash sparks', 'crash sparks', seconds) : undefined
  if (steel) root.add(steel.mesh)
  // Steel on steel throws a shower. High has room for all of it.
  function spark(x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, life: number,
    size: number, up: number, height: number, lot: number, r: number, g: number, blue: number, alpha: number) {
    if (!steel) return sparks.add(x, y, z, start, vx, vy, vz, life, size, up, height, lot, r, g, blue, alpha)
    for (let k = 0; k < 7; k++) {
      const push = .35 + 1.25 * random(), wild = 3.4
      steel.add(x, y, z, start, vx * push + wild * (random() - .5), vy * push, vz * push + wild * (random() - .5), life * (.8 + 2.2 * random() ** 2),
        .0028 + .0062 * random() ** 3, up * (.5 + random()) + 1.1 * random(), height, lot + k, 1, .40 + .16 * random(), .09, .6 + .4 * random())
    }
  }
  const slots = Array.from({ length: 4 }, driverState)
  const jump = isRacingTrack(track) ? makeJumpPose() : undefined
  // Height above a jump's road for the car offSurface last sampled.
  let lifted = 0
  function offSurface({ distance, lateral, speed, car }: SceneState['player']) {
    lifted = 0
    if (!jump) return false
    // A ring, or any piece while it lifts the car, covers the old road.
    // The ford's own wake takes over until the rear axle clears the far bank.
    const lift = liftOffRoad(track, distance, lateral, speed, jump)
    if (lift >= 0) {
      lifted = lift
      return true
    }
    return fordDepth(track, distance, lateral) > 0 || fordDepth(track, distance - rearFootprints[car.id][0], lateral) > 0
  }
  let nextStrike = new Float32Array(slots.length ** 2)
  const edge = track.width / 2
  // Same stations and piecewise linear heights as roadSurface(). A plane
  // through the car centre misses the ground on the inside of graded bends.
  const { descent, start, span, segments: sections } = roadStations(track)
  const height = heights ?? new Float32Array(sections + 1)
  if (!heights) for (let i = 0; i <= sections; i++) height[i] = track.at(start + i * span / sections, sample).position.y
  function ground(distance: number, verge: number, depth = 1) {
    // At launch the rear axle is on the approach. Wrapping those negative
    // metres would put the first gravel plume down by the finish line.
    const u = (distance - start) / span
    const s = (descent ? clamp(u) : (u % 1 + 1) % 1) * sections
    const i = Math.min(sections - 1, Math.floor(s))
    const drop = Math.max(verge, 0) / 15 + Math.max(verge - .9, 0) * .1333
    return height[i] + (height[i + 1] - height[i]) * (s - i) - drop * depth
  }
  // Project the short path from the wheel onto the graded road ribbon.
  // A straight tangent is noticeably wrong at the crest of a tight bend.
  function chipHeight(x: number, z: number, slot: number) {
    const { ahead, across, position, bend, distance: station, lateral } = slots[slot]
    const dx = x - position.x, dz = z - position.z
    const along = (dx * ahead.x + dz * ahead.z) / (1 - ahead.y * ahead.y)
    const cross = dx * across.x + dz * across.z + lateral
    const d = along / Math.max(.65, 1 - cross * bend)
    let offset = cross - .5 * bend * d * along
    let at = station + d
    // Reproject at the landing site if the road turns significantly or
    // the flight reaches the steep shoulder beyond the running surface.
    if (Math.abs(bend * d) > .04 || Math.abs(offset) > edge - .5) {
      const frame = track.at(at, sample)
      const ex = x - frame.position.x, ez = z - frame.position.z
      offset = ex * frame.right.x + ez * frame.right.z
      const f = frame.forward
      at += (ex * f.x + ez * f.z) / ((1 - f.y * f.y) * Math.max(.65, 1 - offset * frame.curvature))
    }
    const half = descent ? descentWidth(at) / 2 : edge
    const verge = Math.abs(offset) - half
    if (verge <= 0) return ground(at, 0)
    if (track.openSides) return openGround(track, at, offset, x, z, ground(at, 0))
    // Follow the two bevels of the gravel mesh and the narrow bridge lip.
    const deck = descent ? 1 - T.MathUtils.smoothstep(Math.abs(at - bridge), deckHalfLength, 12) : 0
    const shoulder = 2 - 1.8 * deck
    return ground(at, 2 * verge / shoulder, 1 - deck)
  }

  const scatterGravel = wake && !rain && gravelEmitter(haze, gravel, wake.dust, random, chipHeight, descent, powder)
  const sunlitGravel = playerPack && plume && light === 'day' && !winter && !descent && isRacingTrack(track)
  // The racing foley's onset rule, so sparks start on the frame the crash sounds.
  const onset = new ContactOnset()

  // Previews without vehicle models retain a simple beam at the contact
  // patch. The race supplies physical lamps to the vertex shader instead.
  function backlight(race: SceneState, source: number, x: number, z: number) {
    if (lamps.uniforms.sprayCount.value) return 0
    let light = 0
    for (let j = 0; j < race.racers.length; j++) {
      if (j === source || slots[j].suspended) continue
      const car = race.racers[j]
      if (car.finished !== null && race.time - car.finished > 3) continue
      const { position, ahead, across } = slots[j]
      const dx = x - position.x, dz = z - position.z
      const distance = dx * ahead.x + dz * ahead.z - car.halfLength
      if (distance < 0 || distance > 32) continue
      const offset = Math.abs(dx * across.x + dz * across.z - car.yaw * distance)
      light = Math.max(light, clamp(1 - (offset - 1) / (1 + .24 * distance)) * (1 - distance / 32))
    }
    return light
  }

  // Contacts and landings reuse the wheel pools: no new layer or program.
  // Gravel courses throw their own dust colour. Rain soaks it entirely.
  function dust(driver: number, x: number, y: number, z: number, vx: number, vz: number,
    amount: number, mist: boolean) {
    if (rain) return
    const start = seconds.value - .02 * random()
    if (air && mist) air.puff(x, z, .5 + .25 * random(), vx * .6, vz * .6, 1.2 + 2 * amount, .5, .16 * amount, .3 + .4 * amount)
    else if (grains) for (let k = 0; k < 4; k++) fling(x, y, z, start, vx * (.5 + random()) + 3 * (random() - .5), 1 + 3.4 * random() * (.5 + amount), vz * (.5 + random()) + 3 * (random() - .5), 0, .3, 1.3)
    else if (scatterGravel) {
      scatterGravel(mist, x, y, z, start, vx, 0, vz, slots[driver].ahead, .6, 1, amount, false, driver, 1)
    } else if (mist) {
      haze.add(x, y, z, start, vx, 0, vz, .5 + .35 * random(), .7 + .45 * random(), .55 + .2 * random(),
        .35 + .6 * random(), random() * 100, .62, .56, .47, .34 * amount)
    } else {
      const light = .18 + .4 * random() ** 2
      gravel.add(x, y + .023, z, start, vx, 0, vz, .22 + .24 * random(), .007 + .012 * random(),
        .9 + 1.8 * random(), .023, random(), light, light * .96, light * .9, .7 * amount)
    }
  }

  // Steel throws sparks. A wooden fence knocks loose dust and grit with a
  // third of the sparks, and bodywork scrapes both sparks and dust.
  function strike(slot: number, driver: number, state: ReturnType<typeof driverState>, across: number, ahead: number,
    magnitude: number, speed: number, cause: ImpactCause) {
    if (magnitude < .143 || nextStrike[slot] > seconds.value) return
    nextStrike[slot] = seconds.value + .19
    const { position: p, ahead: f, across: r } = state
    const fence = cause === 'fence'
    const all = 9 + Math.floor(33 * magnitude)
    const count = fence ? Math.ceil(all / 3) : all
    if (cause !== 'steel') {
      const x = p.x + r.x * across + f.x * ahead, z = p.z + r.z * across + f.z * ahead
      const y = state.field ? chipHeight(x, z, driver) : p.y
      const puffs = (fence ? 5 : 3) + Math.floor((fence ? 9 : 5) * magnitude)
      for (let j = 0; j < puffs; j++) {
        const v = speed * (.05 + .3 * random()), out = (random() - .5) * 2.4
        const l = (random() - .5) * .9
        dust(driver, x + f.x * l, y, z + f.z * l, f.x * v + r.x * out, f.z * v + r.z * out, magnitude, true)
      }
      if (fence) for (let j = 6 + Math.floor(14 * magnitude); j > 0; j--) {
        const v = speed * (.04 + .22 * random()), out = (random() - .5) * 5.2
        dust(driver, x, y, z, f.x * v + r.x * out, f.z * v + r.z * out, magnitude, false)
      }
    }
    for (let j = 0; j < count; j++) {
      const height = .16 + random() * .343
      const l = ahead + (random() - .5) * .417
      const v = speed * (.081 + random() * .338) - random() * 7
      const side = (random() - .5) * 9.1
      const x = p.x + r.x * across + f.x * l, z = p.z + r.z * across + f.z * l
      const y = state.field ? chipHeight(x, z, driver) : p.y + f.y * l
      spark(x, y + height, z,
        seconds.value - .042 * random(), v * f.x + side * r.x, v * f.y, v * f.z + side * r.z,
        .16 + random() * .354, .008 + random() * .012, random() * (2.3 + magnitude * 1.7) - .95,
        height, random() * 6.28, 1, .124 + random() * .23, .014, .82 + random() * .18)
    }
  }

  // The physics impact envelope belongs to the player. For a collision between
  // rivals, check the same chassis dimensions and incoming relative velocities.
  function contacts(race: SceneState, dt: number, cause?: ImpactCause, second?: ImpactCause) {
    const drivers = race.racers
    const impact = onset.step(race.impact, dt) ? race.impact : 0
    // The live race names the player's surface: the stage passes it beside
    // the interpolated view, and the second driver's in split screen.
    // Rivals and replays keep steel.
    const kind = cause ?? (race as { impactKind?: ImpactCause }).impactKind
    for (let i = 0; i < drivers.length; i++) {
      const a = drivers[i], state = slots[i]
      if (!state.ready || a.finished !== null) continue
      const side = Math.sign(a.lateral)
      // The painted line is no longer a fence. A slide in the pasture
      // should only throw sparks at the real outer edge or another car.
      const limit = state.field ? a.limit + extraRoom(track, a.distance, side < 0 ? -1 : 1) : a.limit
      if (limit - Math.abs(a.lateral) < .17) {
        const hit = i === 0 ? impact : clamp((state.sideSpeed - a.sideSpeed) * side / 7)
        strike(i * slots.length + i, i, state, side * a.halfWidth, (random() - .5) * a.halfLength, hit, a.speed,
          i === 0 && kind ? kind : i === 1 && second ? second : 'steel')
      }
      for (let j = i + 1; j < drivers.length; j++) {
        const b = drivers[j], other = slots[j]
        if (!other.ready || b.finished !== null) continue
        const d = b.distance - a.distance
        const gap = descent ? d : d - Math.round(d / track.length) * track.length
        const offset = b.lateral - a.lateral
        const length = a.halfLength + b.halfLength
        const width = a.halfWidth + b.halfWidth + Math.min(.45, Math.abs(a.yaw - b.yaw) * 1.25)
        if (Math.abs(gap) > length + .135 || Math.abs(offset) > width + .13) continue
        const nose = length - Math.abs(gap) < width - Math.abs(offset)
        const closing = nose ? Math.sign(gap) * (state.speed - other.speed)
          : Math.sign(offset) * (state.sideSpeed - other.sideSpeed)
        const hit = i === 0 ? impact : clamp(closing / 9)
        if (hit && (i === 0 || Math.abs(state.speed - a.speed) + Math.abs(state.sideSpeed - a.sideSpeed) > .53))
          strike(i * slots.length + j, i, state, nose ? offset * .5 : Math.sign(offset) * a.halfWidth,
            nose ? Math.sign(gap) * a.halfLength : gap * .5, hit, a.speed, 'car')
      }
    }
  }

  // Compression sweeps a ring out from the tyres. Each shoulder sends
  // a low skip through it on gravel, or a curtain of droplets in rain.
  // Keep a separate frame while chipHeight resamples the shared one.
  const landing = makeTrackFrame()
  function touchdown(driver: number, car: SceneState['player'], weight: number, local: boolean) {
    const frame = track.at(car.distance, landing)
    const { forward: f, right: r } = frame
    const p = frame.position.addScaledVector(r, car.lateral)
    // Out in the heath it tears the turf open: blades and clods, more of them and larger than the stones of the road.
    const wild = car.heath ?? 0, turf = winter || rain ? 0 : .8 * wild, bits = Math.round(7 + 6 * wild), big = 1.35 + .75 * wild
    const puffs = 10 + Math.floor(10 * weight)
    for (let j = 0; j < puffs; j++) {
      const angle = 2 * Math.PI * (j + .4 * random()) / puffs
      const c = Math.cos(angle), s = Math.sin(angle)
      const across = c * (car.halfWidth + .2), along = s * (car.halfLength + .1)
      const out = 1.6 + 2.6 * weight * random(), carry = car.speed * .35
      const x = p.x + r.x * across + f.x * along, z = p.z + r.z * across + f.z * along
      const y = slots[driver].field ? chipHeight(x, z, driver) : wild && car.stand !== undefined ? car.stand : p.y + f.y * along
      const kick = out * (local ? 2.7 : 1.6), travel = s * out + carry
      const vx = r.x * c * kick + f.x * travel, vy = f.y * travel, vz = r.z * c * kick + f.z * travel
      const amount = .6 + .4 * weight
      if (plume && scatterGravel) {
        // It is pressed out from under the car on all sides and rolls over itself.
        if (air) air.puff(x, z, .6, vx * .62 + f.x * carry, vz * .62 + f.z * carry, 1.1 + 2.2 * weight, .9, .13 * amount, .3 + .25 * weight)
        else scatterGravel(true, x, y, z, seconds.value, vx, vy, vz, f, .65, 1, amount,
          false, driver, 1, Math.abs(c), car.brake, weight, local)
        if (grains) for (let k = 0; k < bits; k++) fling(x, y, z, seconds.value, vx * (.4 + .9 * random()), (1 + 3.2 * weight) * (.4 + random()), vz * (.4 + .9 * random()), turf, .3 + .5 * wild, big)
        else scatterGravel(false, x, y, z, seconds.value, vx, 0, vz, f, .65, 1, amount,
          false, driver, detail.width, 0, false, weight, local)
      } else if (rain && haze.material.defines.WATER_WAKE) {
        const side = c < 0 ? -1 : 1
        const mud = +unsealed
        haze.add(x, y, z, seconds.value, vx, vy, vz, .34 + .15 * random(),
          side * (.59 + .41 * weight), r.x, r.z, 1 + 99 * random(), 0, 0, mud, .55 * amount)
        for (let k = 0; k < 3; k++) {
          gravel.add(x, y + .024, z, seconds.value, vx + 4 * random() - 2, vy, vz + 4 * random() - 2,
            .16 + .039 * random(), .009 + .006 * random(), 2 + 4 * random(), random(), random(), 0, 0, mud, .68 * amount)
        }
        // Wet earth comes off in lumps.
        if (grains && wild) for (let k = 0; k < 6; k++) fling(x, y, z, seconds.value, vx * (.4 + .9 * random()), (1 + 3.2 * weight) * (.4 + random()), vz * (.4 + .9 * random()), 0, .92 * wild, big)
      } else dust(driver, x, y, z, vx, vz, amount, true)
    }
  }

  // A split frame advances one cloud bank. Each lens sees the spray lit
  // by its own neighbours, with streaks relative to its own velocity.
  function follow(player: SceneState['player'], frame: TrackFrame, nearby: readonly Vehicle[]) {
    const { speed, sideSpeed } = player
    const forward = Math.sqrt(Math.max(0, speed * speed - sideSpeed * sideSpeed))
    trackingVelocity.copy(frame.forward).multiplyScalar(forward).addScaledVector(frame.right, sideSpeed)
    const { forward: f, position: p } = frame
    wake?.uniforms.splitLane.value.set(f.x, f.z, -(f.x * p.x + f.z * p.z))
    lamps.update(nearby)
  }

  function update(dt: number, race: SceneState, animate = motion, vehicles?: readonly Vehicle[],
    nearby?: readonly Vehicle[], cause?: ImpactCause, secondCause?: ImpactCause, secondDrifting?: boolean) {
    if (wake) {
      wake.uniforms.wakeMotion.value = +animate
      if (secondDrifting === undefined) wake.uniforms.splitLane.value.setScalar(0)
    }
    if (rain) rain.value = +animate
    if (!(dt > 0)) return
    const widthScale = animate ? detail.width : 1
    const split = secondDrifting !== undefined
    if (!split) lamps.update(nearby ?? vehicles)
    seconds.value += dt
    own?.begin(seconds.value)
    const drivers = race.racers
    if (slots.length < drivers.length) {
      while (slots.length < drivers.length) slots.push(driverState())
      nextStrike = new Float32Array(slots.length ** 2)
    }
    for (let i = 0; i < drivers.length; i++) {
      const car = drivers[i], state = slots[i]
      // Seat history must not follow a lamp slot when an overtake changes
      // the nearest three. Re-enter with a fresh contact, never a long skid.
      const off = offSurface(car)
      // The heath throws a car as well (rough-body.ts). Nothing leaves a tyre that hangs in the air.
      const flies = !off && (car.air ?? 0) > .05
      if (flies) lifted = car.air!
      const unlit = !!(i && nearby && vehicles && !nearby.includes(vehicles[i]))
      // Wait for actual tread contact. The sound detector's five-centimetre
      // threshold can fire several frames before a shallow approach ends.
      state.landed = off && lifted > 0 && lifted <= .05 ? 0 : state.landing.step(lifted, dt)
      state.suspended = unlit || off || flies
      if (state.suspended) {
        state.landed = 0
        state.ready = false
        continue
      }
      const frame = track.at(car.distance, sample)
      state.position.copy(frame.position).addScaledVector(frame.right, car.lateral)
      state.ahead.copy(frame.forward)
      state.across.copy(frame.right)
      state.bend = frame.curvature
      state.field = !!track.openSides && (i === 0 || (split && i === 1))
      // Recovery and long suspended frames must never draw a connecting line.
      if (Math.abs(car.distance - state.distance) > Math.max(3, car.speed * dt + 1.5)
        || Math.abs(car.lateral - state.lateral) > 1.69 || dt > .16) state.ready = false
      // Rebase chipHeight before the first touchdown burst, even when
      // there was no wheel contact for the entire length of the ramp.
      state.distance = car.distance
      state.lateral = car.lateral
    }
    contacts(race, dt, cause, secondCause)
    for (let i = 0; i < drivers.length; i++) {
      if (slots[i].landed && race.countdown <= 0) touchdown(i, drivers[i], slots[i].landed, i === 0 || (split && i === 1))
    }
    for (let i = 0; i < drivers.length; i++) {
      const driver = drivers[i], state = slots[i]
      if (state.suspended) continue
      const { speed, lateral, distance, sideSpeed, brake } = driver, yaw = driver.yaw + (driver.attitude ?? 0)
      const local = i === 0 || (split && i === 1)
      // Split the extra camera-car detail equally, so the two local
      // plumes share the same rings and lifetime budget as before.
      const share = local ? (split ? .5 : 1) : 0
      const { position: p, ahead: f, across: r } = state
      if (!split && i === 0) {
        const forward = Math.sqrt(Math.max(0, speed * speed - sideSpeed * sideSpeed))
        trackingVelocity.copy(f).multiplyScalar(forward).addScaledVector(r, sideSpeed)
      }
      const [axle, halfTrack, tread, radius] = rearFootprints[driver.car.id]
      const heavy = !!radius
      const slick = heavy && !!vehicles?.[i]?.root.userData.slick
      const tractorTread = heavy && !!wake && !slick
      const cs = Math.cos(yaw), sn = Math.sin(yaw)
      const gripLoss = sideSpeed - speed * sn
      const drifting = i === 0 ? race.drifting : i === 1 && secondDrifting
      const slide = drifting ? 1 : clamp((Math.abs(gripLoss) - 2.1) / 6)
      const braking = brake ? clamp((state.speed - speed) / (dt * 12)) : 0
      const launch = clamp((speed - state.speed) / (dt * 9)) * clamp((13 - speed) / 9)
      const pedalSlip = Math.max(.88 * braking, .44 * launch)
      let slip = Math.max(slide, pedalSlip)
      // Both rear spindles roll at speed / radius, including in a slide.
      // Keep the phase bounded but let one strip cross the seam unwrapped.
      const lug = state.lug
      let advance = 0
      if (radius) {
        advance = speed * dt * 16 / (2 * Math.PI * radius)
        state.lug = (lug + advance) % 16
        // The scored drift begins well before full lateral breakaway.
        // Ease the tread pressure and ejection rate as traction returns.
        const load = Math.max(.18 * slide, T.MathUtils.smoothstep(Math.abs(gripLoss), .7, 8.5), pedalSlip)
        if (!state.ready || speed <= 1) state.shear = 0
        else state.shear += (load - state.shear) * -Math.expm1(-(load > state.shear ? 20 : 13) * dt)
        slip = state.shear
      }
      const fast = clamp(speed / 43)
      const active = state.ready && speed > 1 && race.countdown <= 0 &&
        (driver.finished === null || race.time - driver.finished < 3)
      // A single centreline rear tyre leaves one neutral plume.
      for (let side = halfTrack ? -1 : 0; side <= 1; side += 2) {
        const wheel = side < 0 ? state.left : state.right
        const along = -axle * cs - side * halfTrack * sn
        const across = side * halfTrack * cs - axle * sn
        const alongRoad = along / Math.max(.7, 1 - state.bend * (lateral + across))
        const offset = lateral + across - .5 * state.bend * alongRoad * alongRoad
        const station = distance + alongRoad
        // Match the widening and raised shoulders on the runway, including
        // its section behind the grid and the seam on subsequent laps.
        const runway = airfield ? runwayBlend(track, (station % span + span) % span) : 0
        const half = descent ? descentWidth(station) / 2 : edge + (airstrip.width / 2 - edge) * runway
        const verge = Math.abs(offset) - half
        const shoulder = clamp((verge + .5 - .4 * runway) * 1.23)
        const loose = unsealed ? 1 : shoulder
        const turf = state.field && !winter && !rain ? T.MathUtils.smoothstep(verge, .35, 1.85) : 0
        const x = p.x + r.x * across + f.x * along
        const z = p.z + r.z * across + f.z * along
        const y = (state.field ? openGround(track, station, offset, x, z, ground(station, 0))
          : ground(station, verge)) + .015
        // Positive U on each tractor footprint points outboard, matching
        // the mirrored wheel meshes and their half-step between lug rows.
        const width = tread * (heavy ? side * .5 : .57)
        const rx = (r.x * cs - f.x * sn) * width
        const rz = (r.z * cs - f.z * sn) * width
        const dx = x - wheel.x, dy = y - wheel.y, dz = z - wheel.z
        const travel = active ? Math.sqrt(dx * dx + dy * dy + dz * dz) : 0
        const intensity = clamp((speed - 1) / 8)
        // A sliding tyre can still leave rubber on the deck. Dry loose
        // tread marks fade at the joint along with the spray.
        const grit = descent && !rain ? bridgeGravel(x, z) : 1
        // Road tyres leave a readable rut on loose ground; lugs already press deeper.
        const scuff = grit * (loose * (tractorTread ? .236 + .054 * fast : .21 + .1 * fast) + shoulder * .12)
        // On open ground, press blades beside the tyre. Use the same ring
        // and spacing. Road and snow prints retain their usual pressure.
        const press = fieldPrint && state.field && verge > (2 - 1.25 * runway)
        const mark = active ? intensity * (press ? standingGrass() ? 0 : -(.53 + .22 * slip) : clamp((heavy ? .68 : .89) * slip + scuff)) : 0
        // Stamp by distance, not by frame, so a drift stays readable behind
        // the car. Dry High road tyres use the spare lug step for duration.
        if (active) {
          const lifetime = heavy ? 6 + 6 * clamp(slip / .34) : slip > .34 ? 12 : 6
          layPrints(marks, wheel.print, wheel, tractorTread ? lug : distance - travel, x, y, z, rx, rz, mark,
            tractorTread ? lug + advance : distance, travel, playerPack ? .9 / (1 + share) : .9, seconds.value, dt, lifetime,
            tractorTread ? PrintStep.Lug : plume ? PrintStep.Time : slick ? PrintStep.Slick : PrintStep.Distance)
        } else holdTrail(wheel.print, x, y, z, rx, rz, mark, tractorTread ? state.lug : distance, seconds.value)
        if (travel > .016 && splash) {
          splash(wheel, dx, dy, dz, travel, f, r, side, tread, speed, slip, gripLoss, loose, rx, rz,
            brake ? .61 : .087, backlight(race, i, x, z), local, animate, seconds.value, dt, split)
          // The finest of the water stays up as a mist that the next car tears open.
          if (air && animate) air.puff(x - f.x * .5, z - f.z * .5, .5 + .15 * +heavy, f.x * speed * .34 + r.x * side * (.8 + 2.2 * fast), f.z * speed * .34 + r.z * side * (.8 + 2.2 * fast),
            (local ? .5 : .9) + (local ? 1 : 2) * fast, .75, travel * intensity * (.05 + .17 * fast * fast + .12 * slip) * (heavy ? 1.4 : 1), .30 + .22 * fast)
        } else if (travel > .016) {
          // Emit by distance and interpolate birth times within the frame. The
          // particle spacing stays even at racing speeds and low frame rates.
          const churn = (heavy ? 1.28 : 1) * (1 + .65 * slip + .36 * shoulder)
          const wet = dampAsphalt && loose === 0
          const beam = wet ? backlight(race, i, x, z) : 0
          let water = 0
          // Follow the wheel paths in the surface shader. A packed rut
          // yields less powder and fewer stones than the loose centre.
          const bend = T.MathUtils.clamp(state.bend * 65, -1, 1)
          const pair = descent ? T.MathUtils.smoothstep(half, 1.7, 3.6) : 1
          const lane = Math.abs(offset - bend * (descent ? pair * .23 : 1.3))
          const path = descent ? Math.min(Math.abs(lane - .8), Math.abs(lane - .8 - 1.54 * pair))
            : Math.abs(Math.abs(lane - 2.7) - .82)
          const inRut = 1 - T.MathUtils.smoothstep(path, .03, descent ? .46 : .48)
          if (wet) water = clamp((speed - 4) / 26) * (.8 + .2 * fast) * (1 - .22 * inRut)
          const packed = inRut * (1 - .8 * slip)
          // Loose snow lifts readily at the verge. The packed wheel line
          // gives up much less, with some dark grit still breaking through.
          const powderLift = powder ? .82 + .19 * shoulder - .44 * packed : 1
          // Spend the finest highlights close to the player's camera. Short
          // lives keep a four-car wake inside the shared debris ring.
          const load = clamp(side * gripLoss / 7)
          // At cruising speed in sunlight, leave the wheel channels visible
          // through both dust layers. A loaded tyre throws its full fan.
          const clear = sunlitGravel && animate && local && !brake && !heavy
            ? T.MathUtils.smoothstep(fast, .3, .92) * (1 - clamp(slip * 2.5)) * (1 - load) : 0
          const mistLift = powderLift * (plume ? 1 - .37 * slip : 1) * (1 - .35 * clear)
          // A real slide puts more loose material under the outside wheel.
          // Fling that fan wider, keeping the two existing emission rates.
          // On the first few metres the tyre can shear gravel hard even
          // though the car itself is slow. The flare dies as it hooks up.
          const drive = Math.max(fast * (.32 + .23 * slip + .45 * load), .74 * launch)
          const throwStrength = plume && animate ? drive * (local ? 1 : .36) : 0
          const fanSpeed = side * 6.6 * throwStrength
          // The tread pries larger pieces loose under load. Most stay
          // embedded in packed ruts, even with a little wheel slip.
          const grit = throwStrength ? clamp((throwStrength - .18) * 1.22 + .22 * shoulder) * (1 - .8 * packed) : 0
          const chipSpeed = side * (3.3 * throwStrength + (powder ? 2.65 : 8.7) * grit)
          const cloudRate = travel * churn * (wake ? (.94 + .48 * share) * (1 + .22 * load) * (1 - .27 * packed)
            : wet ? 1.58 * water : loose ? .878 + .292 * loose : .86 * slip)
          const chipRate = travel * churn * (wake ? (1.48 + (1.12 + 2.33 * fast) * share) * (animate ? 1 : .64) * (1 - .48 * packed)
            : wet ? (3.2 + 6.3 * share) * water : loose ? .42 + 1.23 * loose + .56 * fast : 0)
          const spread = tractorTread ? side * (2.2 + 4.85 * fast + 1.25 * slip + .6 * load) + gripLoss * .29
            : wake ? side * (1.4 + 3.7 * fast + 1.75 * slip + .6 * load) + gripLoss * .52
            : side * (1.26 + 1.8 * fast + 1.61 * slip) - gripLoss * .286
          const tint = brake ? .058 : 0
          if (air && dusty) {
            // The tyre tears a sheet off the road and throws it back and out. It
            // carries on the way it was thrown until the air has stopped it.
            const n = Math.max(1, Math.ceil(travel / .38)), work = intensity * (.30 + .52 * fast + .85 * slip + .22 * load) * (heavy ? 1.35 : 1) * (1 - .45 * packed) * (1 - .8 * turf) * (powder ? 1.15 : 1)
            const away = side * (.5 + 2.1 * fast + 1.2 * slip) + gripLoss * .34, along = speed * (.20 + .10 * slip)
            const vx = f.x * along + r.x * away, vz = f.z * along + r.z * away
            for (let k = 0; k < n; k++) {
              const t = (k + .5) / n
              air.puff(wheel.x + dx * t, wheel.z + dz * t, .44 + .12 * slip + .1 * +heavy, vx, vz, (local ? .45 : .8) + (local ? .9 : 1.7) * fast + 1.1 * slip, .8,
                work * travel / n * (.44 + .2 * +heavy), .20 + .10 * fast + .14 * slip + .1 * +heavy)
            }
            // The larger stones leave the tread one by one.
            const seen = local ? 1 : air.near(x, z)
            const torn = travel * (local ? 6.6 : 4.2) * seen * intensity * (.42 + .8 * fast + 3.1 * slip + 1.3 * load + .9 * shoulder) * (1 - .55 * packed) + wheel.stones, some_ = Math.floor(torn)
            wheel.stones = torn - some_
            for (let j = 0; j < some_; j++) {
              const t = random(), u = random() - .5, lazy = random(), high = random()
              const fore = speed * (.08 + .44 * lazy), aside = side * (.3 + 3.2 * fast + 2.4 * slip) * random() + (random() - .5) * (1.4 + 1.8 * fast) + gripLoss * (.25 + .4 * random())
              fling(wheel.x + dx * t + u * rx * 1.6, wheel.y + dy * t, wheel.z + dz * t + u * rz * 1.6, seconds.value - dt * (1 - t), f.x * fore + r.x * aside,
                .7 + high * high * (1.6 + 3.6 * fast + 2.4 * slip), f.z * fore + r.z * aside, turf, .10 + .4 * shoulder, heavy ? 1.45 : 1)
            }
          }
          for (let pass = 0; pass < 2; pass++) {
            const mist = pass === 0
            if (dusty) break
            const throwSpeed = mist ? fanSpeed : chipSpeed
            const alongAxle = tractorTread || (!mist && throwStrength > 0)
            const rate = mist ? cloudRate : chipRate * (animate ? detail.density : 1)
            const total = rate + (mist ? wheel.clouds : wheel.stones)
            const count = Math.floor(total)
            if (mist) wheel.clouds = total - count
            else wheel.stones = total - count
            for (let j = 1; j <= count; j++) {
              const t = clamp(1 - (total - j) / rate)
              const start = seconds.value - dt * (1 - t)
              // Large lugs shed fine dust from the shoulder. Throw chips
              // across the full contact strip, even at substantial yaw.
              const u = heavy ? (mist && wake ? .17 + .82 * random() : 2 * random() - 1)
                : (random() - .5) * (plume ? tread / width : tread)
              const px = wheel.x + dx * t + u * (heavy || plume ? wheel.rx + (rx - wheel.rx) * t : r.x)
              const py = wheel.y + dy * t
              const pz = wheel.z + dz * t + u * (heavy || plume ? wheel.rz + (rz - wheel.rz) * t : r.z)
              const v = mist ? speed * (.12 + .36 * random()) : speed * (.025 + .24 * random()) - 2.4 * random()
              const scatter = wake ? (mist ? 5.2 : 10.5) : (mist ? 1.52 : wet ? 9.8 : 5.7)
              const out = spread * (.6 + random()) + sideSpeed * .29 + (random() - .5) * scatter + throwSpeed
              const forwardSpeed = alongAxle ? v * cs - out * sn : v
              const outwardSpeed = alongAxle ? v * sn + out * cs : out
              const vx = f.x * forwardSpeed + r.x * outwardSpeed
              const vy = f.y * forwardSpeed
              const vz = f.z * forwardSpeed + r.z * outwardSpeed
              if (scatterGravel) {
                // Churn already increases the number of overlapping plumes
                // on a slide. Keep the lead car visible through both rows.
                const strength = intensity * (mist ? mistLift : powder ? .58 + .38 * grit : 1)
                scatterGravel(mist, px, py, pz, start, vx, vy, vz, f, fast, slip, strength, heavy, i, widthScale,
                  load, brake, mist ? throwStrength : grit, local, plume ? turf : 0)
              } else if (wet) {
                const tail = brake ? .85 : .21
                if (mist) {
                  // A fine fan swept outwards by the tread, staying low as
                  // it spreads. The heavier gravel plumes still rise freely.
                  const scale = (heavy ? 1.2 : 1) * (.57 + .24 * random()) * (1 + .22 * slip)
                  haze.add(px, py, pz, start, vx, vy, vz, .38 + .22 * random(),
                    scale, .46, 1.14 + random() * 1.17 + slip * .57, -1 - random() * 100,
                    tail, beam, 1, (.24 + .11 * slip + .07 * beam) * water)
                } else {
                  // End the drop before first ground contact. Only stones
                  // and sparks bounce, and the fine mist outlives the glint.
                  const up = .91 + random() * (.57 + 3.25 * fast + .86 * slip)
                  const glint = random() ** 2
                  gravel.add(px, py + .023, pz, start, vx, vy, vz, Math.min(.248, up / 4.905),
                    (.004 + random() * .008) * widthScale, up, .023, -.24 - random() * .76,
                    tail, beam, .92 + glint * 1.28, (.31 + glint * .55 + beam * .12) * water * widthScale)
                }
              } else if (mist) {
                const scale = (heavy ? 1.25 : 1) * (.556 + .374 * random()) * (1 + .3 * slip)
                const alpha = intensity * (.168 + .137 * loose + .141 * slip + .086 * shoulder) * (.69 + .47 * fast)
                haze.add(px, py, pz, start, vx, vy, vz,
                  .336 + .147 * loose + random() * .288, scale, .48 + random() * .22,
                  .159 + random() * .49 + slip * .486, random() * 100,
                  .429 + tint + .024 * loose - .16 * turf, .536 - .14 * loose, .684 - .355 * loose - .17 * turf,
                  alpha * (1 - .75 * turf))
              } else {
                const brightness = random() ** 2
                const light = .063 + .415 * brightness + .199 * (1 - loose)
                gravel.add(px, py + .023, pz, start, vx, vy, vz,
                  .168 + random() * .266, (.006 + .014 * random()) * (.77 + .37 * loose) * widthScale,
                  .67 + random() * (1.51 + fast * 1.36 + slip * 1.49), .023, random(),
                  light * (1 - .41 * turf), light * (1.09 - .17 * loose), light * (1.21 - .43 * loose - .58 * turf),
                  intensity * (.34 + .55 * loose))
              }
            }
          }
        }
        wheel.x = x; wheel.y = y; wheel.z = z; wheel.rx = rx; wheel.rz = rz
        wheel.opacity = mark
      }
      if (gives && speed > 1.5) {
        const forward = Math.sqrt(Math.max(0, speed * speed - sideSpeed * sideSpeed)), from = (j: number) => { const o = slots[j].position; return (p.x - o.x) ** 2 + (p.z - o.z) ** 2 }
        field.push({ x: p.x, y: p.y, z: p.z, fx: f.x, fz: f.z, vx: f.x * forward + r.x * sideSpeed, vz: f.z * forward + r.z * sideSpeed,
          halfWidth: driver.halfWidth, halfLength: driver.halfLength, height: heavy ? 2.6 : 1.5, away: Math.min(from(0), split ? from(1) : Infinity) })
      }
      if (air && speed > 1.5) {
        const forward = Math.sqrt(Math.max(0, speed * speed - sideSpeed * sideSpeed))
        air.car(p.x, p.z, driver.halfWidth, driver.halfLength, f.x * forward + r.x * sideSpeed, f.z * forward + r.z * sideSpeed)
        // The wake rolls it up: behind the lens for whoever drives, in full sight for the next.
        const rolls = driver.halfLength + (local ? 9.5 : 4.5)
        air.puff(p.x - f.x * rolls, p.z - f.z * rolls, 1.5, f.x * forward * .14, f.z * forward * .14, 1 + (heavy ? 4.2 : 3.2) * clamp(forward / 43), .4 * clamp(forward / 30), 0, 0)
        if (own && (i === 0 || split && i === 1)) own.ahead[i].copy(track.at(distance + 45 + forward * .9, sample).position)
      }
      state.speed = speed
      state.sideSpeed = sideSpeed
      state.ready = true
    }
    if (animate) gives?.step(field)
    if (grains) {
      if (own) grains.among(field.sort((a, b) => a.away - b.away))
      grains.flush()
    }
    field.length = 0
    marks.flush()
    haze.flush()
    gravel.flush()
    sparks.flush()
    steel?.flush()
  }
  // Retry stays on the same road and in the same weather. Keep its four
  // buffers, flow map and sampled grade, then restart the emission sequence.
  function reset() {
    seconds.value = 0
    onset.reset()
    seed = emissionSeed
    nextStrike.fill(0)
    trackingVelocity.setScalar(0)
    wake?.uniforms.splitLane.value.setScalar(0)
    for (let i = 0; i < slots.length; ++i) slots[i] = driverState()
    if (wake) wake.uniforms.wakeMotion.value = +motion
    if (rain) rain.value = +motion
    lamps.reset()
    own?.reset()
    gives?.reset()
    marks.reset()
    haze.reset()
    gravel.reset()
    sparks.reset()
    steel?.reset()
  }
  // A world event from the impact bus (an item blast, a break) at its own
  // position, from the same pools: steel sparks, wood and straw dust and
  // grit, everything else both. Drawn with the next update's upload.
  function burst(e: Readonly<Impact>) {
    const m = e.intensity
    if (m <= 0) return
    const start = seconds.value
    const dusty = e.cause !== 'steel'
    if (e.cause !== 'fence' && e.cause !== 'bale' && e.cause !== 'landing' && e.cause !== 'water' && e.cause !== 'snow') {
      for (let j = 8 + Math.floor(28 * m); j > 0; j--) {
        const a = random() * 6.283, v = 3 + 9 * m * random()
        spark(e.x + (random() - .5) * .3, e.y + .2 + .4 * random(), e.z + (random() - .5) * .3,
          start - .03 * random(), Math.cos(a) * v, 0, Math.sin(a) * v,
          .2 + random() * .4, .008 + random() * .012, random() * (2.3 + m * 1.7) - .5,
          .4, random() * 6.28, 1, .124 + random() * .23, .014, .82 + random() * .18)
      }
    }
    if (dusty) for (let j = 5 + Math.floor(14 * m); j > 0; j--) {
      const a = random() * 6.283, v = 1 + 5 * m * random()
      dust(0, e.x, e.y, e.z, Math.cos(a) * v, Math.sin(a) * v, m, j % 3 !== 0)
    }
  }
  return { root, update, reset, burst, follow, light, air: own, gives }
}
