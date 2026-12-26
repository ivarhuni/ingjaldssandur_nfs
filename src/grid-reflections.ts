import { Matrix3, Uniform } from 'three'
import { isDescent } from './descent'
import { gateLift } from './grid-signals'
import type { Track } from './types'

// The gate is plumb even on a grade. Use the actual station and its
// horizontal right/forward axes to keep the reflection still on bends.
function gateFrame(track: Track, station: number, lateral = 0) {
  const {position:p, right:r} = track.at(station)
  return new Uniform(new Matrix3().set(
    r.x, r.z, p.x + r.x * lateral,
    0,   0,   p.y,
    r.z,-r.x, p.z + r.z * lateral,
  ))
}

// One for each road: whoever puts the finish arch away takes its red light off the road with it.
const finishes = new Map<string, Uniform<Matrix3>>()
function finishFrame(track: Track) {
  const known = finishes.get(track.id), frame = known ?? gateFrame(track,track.length)
  if (!known) finishes.set(track.id,frame)
  return frame
}
/** Without its arch the finish lies far off, where nothing of it is seen in the road. */
export function lightFinish(track: Track, stands: boolean) {
  const {position:p, right:r} = track.at(track.length)
  finishFrame(track).value.set(r.x,r.z,p.x + (stands ? 0 : 1e5), 0,0,p.y, r.z,-r.x,p.z)
}

export function gridUniforms(track: Track, lampAge = new Uniform(2)) {
  const open = isDescent(track)
  return {
    startFrame:gateFrame(track,open ? 2.5 : 0),
    ...(open && {
      finishFrame:finishFrame(track),
      pilotFrame:gateFrame(track,2.5 + 12,track.width/2 + 1.81),
    }),
    gridAge:lampAge,
  }
}

export const gridHeader = /* glsl */ `
  uniform mat3 startFrame;
  #ifdef DESCENT
    uniform mat3 finishFrame;
    uniform mat3 pilotFrame;
  #endif
  uniform float gridAge;
  // An elliptical light footprint with a soft falloff, using the nearest
  // active lens in a bank. No loop over countdown lights.
  float gridLobe(vec2 offset, vec2 size) {
    vec2 d = offset / size;
    float f = 1. / (1. + dot(d,d));
    return f * f;
  }
  float towerLobe(vec2 hit, float tier, float firing, float pulse, float jitter) {
    float row = (hit.y - 1.82) / .83;
    float j = clamp(floor(row + .5),0.,tier);
    float flash = 1. + pulse * smoothstep(firing - .82,firing - .15,row);
    return flash * gridLobe(vec2(hit.x,(row - j) * .83),vec2(.283+jitter,.52+jitter));
  }
`

export const gridReflections = /* glsl */ `
  if (abs(s) < 60.0) {
    #ifdef DESCENT
      bool startGate = y < lap * .5;
      mat3 frame = startGate ? startFrame : finishFrame;
    #else
      bool startGate = true;
      mat3 frame = startFrame;
    #endif
    const float lift = ${gateLift};
    vec3 eye = vViewPosition * mat3(viewMatrix);
    vec3 rel = cameraPosition - eye - frame[2];
    vec2 at = vec2(dot(rel,frame[0]), dot(rel,frame[1]));
    float post = abs(at.x) - gateSpan;
    float approach = -at.y;
    vec3 amber = vec3(1.,.056,.006);
    vec3 frost = vec3(.61,.848,1.);
    vec3 lamp = amber;
    float tier = min(2.,3. - signalCount);
    float firing = tier, pulse = 0., power = 0.;
    if (startGate) {
      // Match the one new tier, then the whole bank at launch (grid-signals).
      float age = 13. * gridAge;
      pulse = .36 * age * exp(1. - age);
      power = 1.;
      if (signalCount < .5) {
        lamp = vec3(.035,1.,.64);
        firing = -10.;
        power -= .6 * smoothstep(.65,1.45,gridAge);
      }
    }

    // Tight contact at the steel foot. Direct spill reaches loose stones
    // even where there is too little standing water to mirror the lenses.
    if (abs(approach) < 10.) {
      vec2 foot = vec2(post,approach);
      float grainLight = (.31 + 1.33 * grain) * (1.17 - .39 * wet);
      float shade = gridLobe(foot,vec2(.97,1.58));
      diffuseColor.rgb *= 1. - .78 * shade;
      float bars = gridLobe(foot - vec2(-.32,.79),vec2(1.11,1.46));
      float flood = gridLobe(foot - vec2(-2.04,.32),vec2(1.92,2.65));
      float wash = gridLobe(foot - vec2(-.64,1.54),vec2(1.63,2.21));
      wash *= smoothstep(0.,.93,approach) * (.59 + .205 * tier + .49 * pulse);
      totalEmissiveRadiance += lampGlow * grainLight *
        (amber * (.192 * bars) + frost * (.063 * flood) + lamp * (.132 * power * wash));
    }

    // Intersect the reflected view ray with each bank's physical depth.
    // Use the unperturbed surface for placement, then scatter with the
    // existing stone normals, ruts, wind and raindrops.
    vec3 ray = reflect(-eye,normalize(vNormal * mat3(viewMatrix)));
    float toward = dot(ray,frame[1]);
    float side = sign(toward);
    float depth = approach - side * .5;
    float dry = 1. - shine;
    float jitter = .08 + .14 * dry;
    float scatter = .091 + .31 * dry;
    vec2 shake = vec2(1.2,3.38) * scatter * (ripple + .32 * (vec2(tar.a,grit.a) - .5));
    vec3 image = vec3(0.);
    if (depth * side > 0.) {
      float inv = side / max(.025,abs(toward));
      float t = depth * inv;
      vec2 slope = vec2(dot(ray,frame[0]),ray.y) * inv;
      vec2 hit = vec2(at.x,rel.y) + slope * depth + shake;
      float across = abs(hit.x);
      float h = hit.y - lift;
      float upright = across - gateSpan;
      float rail = gridLobe(vec2(upright,0.),vec2(.21+jitter,1.))
        * stripe(hit.y - 2.98 - .5 * lift,1.79 + .5 * lift,.39);
      float trim = gridLobe(vec2(abs(h-5.94)-.90,0.),vec2(.28+jitter,1.))
        * stripe(across,gateSpan,.45);
      float floods = gridLobe(vec2(upright+2.04,h-4.947),vec2(.77,.75+jitter));
      float bars = gridLobe(vec2(upright,hit.y-.724),vec2(.27+jitter,.34+jitter));
      image = amber * (.17 * rail + .101 * trim + .45 * bars) + frost * (.69 * floods);
      if (power > 0. && approach > .595) {
        vec2 centre = hit - .095 * slope;
        vec2 tower = hit - .228 * slope;
        float col = abs(centre.x) / .635;
        float i = clamp(floor(col + .5),0.,tier);
        vec2 gap = vec2((col - i) * .635,centre.y - lift - 4.92);
        float main = gridLobe(gap,vec2(.198+jitter,.57+jitter));
        main *= 1. + pulse * smoothstep(firing - .82,firing - .15,col);
        float stack = towerLobe(vec2(abs(tower.x) - gateSpan,tower.y),tier,firing,pulse,jitter);
        image += lamp * power * (1.28 * main + 1.11 * stack);
      }
      image *= smoothstep(0.,.044,t) * (1. - smoothstep(4.,8.,t));
    }
    #ifdef DESCENT
      // One right-hand pilot beyond the start is visible from bumper view
      // when the main bank is already overhead. Its frame follows the grade.
      if (startGate && s > -24. && s < 12.) {
        vec3 local = cameraPosition - eye - pilotFrame[2];
        float distanceToFace = -dot(local,pilotFrame[1]) - .728;
        float facing = dot(ray,pilotFrame[1]);
        if (distanceToFace > 0. && facing > .025) {
          float t = distanceToFace / facing;
          vec2 hit = vec2(dot(local + ray * t,pilotFrame[0]),local.y + t * ray.y) + shake;
          float fade = smoothstep(0.,.05,t) * (1. - smoothstep(4.,8.,t));
          fade *= smoothstep(-24.,-15.,s);
          image += lamp * power * (.59 * fade * towerLobe(hit,tier,firing,pulse,jitter));
        }
      }
    #endif
    #ifdef UNSEALED
      #ifdef RAIN
        float surface = .043 + .88 * shine + .17 * shine * shine + .069 * wet;
      #else
        float surface = .027 + .53 * shine + .051 * wet;
      #endif
    #else
      float surface = .062 + 1.09 * shine;
    #endif
    float breakup = clamp(.97 + 2.26 * (grain-.5) + .52 * (chip.a-.5),.08,1.85);
    float fade = 1. - smoothstep(27.,60.,abs(s));
    totalEmissiveRadiance += image * lampGlow * surface * breakup * fade;
  }
`
