import * as T from 'three'
import { skyDirection, type SkyLight } from './sky'
import type { Track, TrackFrame } from './types'

export function tyreWake(track: Track, light: SkyLight, motion: boolean, sample: TrackFrame) {
  const dusk = light === 'sunset'
  const night = light === 'aurora'
  return {
    uniforms: {
      rockColour: { value: new T.Color(dusk ? 0xb49c85 : night ? 0x70798c : 0x9c948b) },
      wakeLight: { value: skyDirection(track, light, sample) },
      stopGlow: { value: night ? .26 : dusk ? .18 : .065 },
      wakeMotion: { value: +motion },
    },
    dust: new T.Color(dusk ? 0xe4a878 : night ? 0x9b9ea7 : 0xc1b6a6),
  }
}

// Same 16 staggered pairs, .068 radian half-face and .208 radian rake
// as tractorWheel. Positive U is outboard on both rear tyres. Take the
// derivative before stepping across the offset between rows.
export const lugPrint = /* glsl */ `
  if (phase.y > .23) {
    float swept = phase.x - (.068 + .208 * abs(u)) * (16. / 6.2831853);
    float aa = clamp(.5 * fwidth(swept), .02, .48);
    float ridge = abs(fract(swept + .5 * step(u, 0.)) - .5);
    tread = .44 + .85 * (1. - smoothstep(.185 - aa, .185 + aa, ridge));
    // Three complete scuff tiles per turn. Stay seamless through phase 16.
    grain = phase.x * (3. / 16.);
  }
`

// Horizontal distance in seconds of initial velocity. The first impact
// takes 52% off the speed and the second leaves only a short skid.
export function gravelTravel(age: number, up: number) {
  const first = up / 4.905
  return age - .52 * Math.max(0, age - first) - .42 * Math.max(0, age - 1.34 * first)
}

// Five irregular edges and a short broken ridge. The last four points
// form a soft ground contact, drawn first in the same instanced batch.
export function stoneShape(geometry: T.InstancedBufferGeometry) {
  geometry.setAttribute('position', new T.Float32BufferAttribute([
    .91,.02,.31, .28,-.05,1.20, -.83,.04,.65, -.91,.01,-.59, .40,-.09,-1.03,
    .24,.68,.42, -.19,.54,-.51, -.09,-.68,.04,
    -1,-3,-1, 1,-3,-1, -1,-3,1, 1,-3,1,
  ], 3))
  geometry.setIndex([
    8,10,9, 9,10,11,
    0,5,1, 1,5,2, 2,5,6, 2,6,3, 3,6,4, 4,6,5, 4,5,0,
    0,1,7, 1,2,7, 2,3,7, 3,4,7, 4,0,7,
  ])
}

export const wakeUniforms = /* glsl */ `
  #ifdef GRAVEL
    uniform vec3 wakeLight;
    uniform float stopGlow;
    uniform float wakeMotion;
    #ifdef CHIP
      uniform vec3 rockColour;
      varying vec3 facePosition;
      float travel(float t, float first) {
        return t - .52 * max(0., t - first) - .42 * max(0., t - 1.34 * first);
      }
    #endif
  #endif
`

export const tumble = /* glsl */ `
  // The three sampled heights follow horizontal travel, not elapsed
  // time. An inelastic rebound therefore stays on the local grade.
  float first = shape.y / 4.905;
  float b = max(age - first, 0.);
  float slide = max(0., age - first * 1.34);
  float lift = b > 0. ? max(0., b * (.34 * shape.y - 4.905 * b))
    : age * (shape.y - 4.905 * age);
  float run = travel(age, first);
  #ifdef POWDER
    // Snow breaks up on the first contact. Leave a low expanding puff
    // at the impact rather than carrying a hard chip into a second skip.
    float burst = smoothstep(0., .085, b);
    run = min(age, first) + .08 * b;
    if (b > 0.) lift = .035 * burst;
    pigment.a *= 1. - smoothstep(.0, .085, b);
  #endif
  p.xz += motion.xz * run;
  p.y += motion.y * min(first, run) + shape.z * max(0., run - first);
  pigment.a *= 1. - smoothstep(.63, 1., f);
  vec4 camera;
  if (position.y < -2.) {
    // The ground footprint softens and disappears as the stone rises.
    if (lift >= .19) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    phase.y = -1.;
    local = position.xz;
    vec2 delta = local * (shape.x * 1.85 + .14 * lift) - wakeLight.xz * min(.16, lift * .7);
    p.xz += delta;
    p.y += .005 + dot(delta, shade.yz);
    camera = modelViewMatrix * vec4(p, 1.);
    facePosition = vec3(0.);
    pigment.rgb = vec3(.009,.007,.005);
    pigment.a *= .56 * (1. - smoothstep(.0, .19, lift));
  } else {
    vec3 seed = fract(shape.w * vec3(29.3, 59.7, 17.2));
    #ifdef POWDER
      // Inscribe a soft round cap inside the hull. Retain its real
      // trajectory, the contact shadow and the existing vertex budget.
      local = position.xy * vec2(1.65, 2.22);
      facePosition = vec3(seed.xy, burst);
      p.y += lift + shape.x;
      camera = modelViewMatrix * vec4(p, 1.);
      vec2 size = vec2(1.29 + .53 * seed.z, .9 + .56 * seed.y) + vec2(3.7, 1.5) * burst * wakeMotion;
      camera.xyz += vec3(local * size, position.z) * shape.x;
      pigment.rgb = vec3(.97, 1.02, 1.08);
      pigment.a *= (.7 + .27 * seed.x) * (1. - .61 * burst);
    #else
    // Project the existing flow grain in stone space so that the pits
    // travel with each fragment, even when the camera passes the tyre.
    local = .24 * (position.xz + vec2(.41, -.52) * position.y) + seed.xy;
    vec3 axes = mix(vec3(.68,.52,.70), vec3(1.09,1.13,1.19), seed);
    vec3 chip = position * axes;
    // Split the two rotations. Heavy fragments spin more slowly and
    // settle as they skid. The silhouettes vary even with motion off.
    #ifdef FACETED
      float tumbleTime = min(age, first * 1.34) - .51 * min(b, first * .34);
    #else
      float tumbleTime = age - b * .51 - slide * .39;
    #endif
    float spin = tumbleTime * (16. + 25. * seed.z)
      * (1.17 - 17. * shape.x) * mix(.15, 1., wakeMotion);
    float pitch = shape.w * 61. + spin;
    float yaw = seed.x * 21. + spin * (.27 + seed.y * .62);
    vec2 turn = vec2(cos(pitch), sin(pitch));
    float support = .75;
    #ifdef FACETED
      // Settle onto the nearer flat face after the second contact.
      // Both ends of the hull sit .68 units from the spindle.
      float rest = smoothstep(0., .045, slide) * wakeMotion;
      turn = normalize(mix(turn, vec2(turn.x < 0. ? -1. : 1., 0.), rest));
      support = mix(support, .68 * axes.y, rest);
    #endif
    chip.yz = mat2(turn.x, turn.y, -turn.y, turn.x) * chip.yz;
    chip.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * chip.xz;
    facePosition = chip;
    p.y += lift + shape.x * support;
    camera = modelViewMatrix * vec4(p, 1.);
    vec3 offset = mat3(modelViewMatrix) * chip * shape.x;
    // Limit the streak at the lens so a fast pass still reads as grit.
    vec3 velo = mat3(modelViewMatrix) * (vec3(motion.x,0.,motion.z) - trackingVelocity);
    vec2 projected = velo.xy + camera.xy * velo.z / max(.1, -camera.z);
    vec2 axis = normalize(projected + vec2(.0001));
    offset.xy += axis * dot(axis,offset.xy) * min(.35,.009 * length(projected)) * wakeMotion;
    camera.xyz += offset;
      pigment.rgb = rockColour * shade.x * mix(vec3(.82,.96,1.11),vec3(1.14,1.,.87), seed.y);
    #endif
  }
`

export const stoneLight = /* glsl */ `
  if (phase.y < 0.) {
    c.a *= 1. - smoothstep(.01,1.,dot(local,local));
  } else {
    #ifdef POWDER
      float grain = texture2D(flow, facePosition.xy + local * .135).r - .5;
      float r2 = dot(local,local);
      float cap = smoothstep(-.45, .65, local.y + .43 * (1. - r2) + .24 * grain);
      c.rgb *= mix(vec3(.31,.47,.73), vec3(1.13,1.16,1.19), cap);
      c.a *= 1. - smoothstep(.1, .91, r2 + (.58 + .55 * facePosition.z) * grain);
    #else
    vec3 face = normalize(cross(dFdx(facePosition), dFdy(facePosition)));
    float grain = texture2D(flow, local).r;
    #ifdef FACETED
      // Keep the broken facets legible even at a few pixels across.
      // A pale mineral face catches the sun briefly as the chip rolls.
      float sun = max(0., dot(face, wakeLight));
      float flash = sun * sun;
      flash *= flash * flash * grain * wakeMotion;
      vec3 sky = vec3(.31, .3, .28) + .22 * face.y;
      vec3 key = vec3(1.15, 1., .81);
      c.rgb *= (sky + key * sun) * (.66 + .68 * grain);
      c.rgb += key * (.76 * flash + .23 * max(0.,face.y));
    #else
      vec3 normal = normalize(face + .53 * facePosition);
      float light = .41 + .16 * normal.y + .71 * max(0., dot(normal, wakeLight));
      c.rgb *= light * (.42 + 1.16 * grain);
    #endif
    #endif
  }
`
