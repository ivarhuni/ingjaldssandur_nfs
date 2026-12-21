import { Vector3, Vector4 } from 'three'
import { lensCentre, spread } from './vehicle-light'
import type { Vehicle } from './types'

// One centre + signed half-span per pair, for each of the four grid slots.
// These buffers belong to a race. The ghost has no physical light sources.
const slots = 4
const bank = () => Array.from({ length: slots }, () => new Vector4(0, 0, 0, 0))
export class RoadLights {
  readonly front = bank()
  readonly rear = bank()
  readonly jet = bank()
  readonly body = bank()
  readonly emission = bank()
  private centre = new Vector3()

  private place(out: Vector4, car: Vehicle, pair: Vehicle['lamps']['front'], brake = false) {
    const p = lensCentre(this.centre, car, pair)
    out.set(p.x, p.y, p.z, brake ? -pair[0] : pair[0])
  }

  update(cars: readonly Vehicle[]) {
    for (let i = 0; i < slots; ++i) {
      const car = cars[i]
      if (!car?.root.visible) {
        this.front[i].w = this.rear[i].w = this.jet[i].w = 0
        this.emission[i].set(0,0,0,0)
        continue
      }
      const { front, rear, exhaust, paint, halfWidth, brake, emission } = car.lamps
      this.place(this.front[i], car, front)
      this.place(this.rear[i], car, rear, brake)
      const output = this.emission[i]
      output.copy(emission)
      if (output.z + output.w > 0) this.place(this.jet[i], car, exhaust)
      else this.jet[i].w = 0
      this.body[i].set(paint.r, paint.g, paint.b, halfWidth)
    }
  }
}

export const roadLightUniforms = /* glsl */ `
  uniform vec4 carFront[${slots}];
  uniform vec4 carRear[${slots}];
  uniform vec4 carJet[${slots}];
  uniform vec4 carBody[${slots}];
  uniform vec4 carEmission[${slots}];

  #ifdef GRAVEL_RELIEF
    // At one lamp height behind the lens its squared distance to the
    // ground doubles. Preserve the wider pool of the high tractor lamps.
    float rearReturn(float run, float height, float charge) {
      float h2 = height * height;
      return mix(1.06,1.69,charge) * h2 / (h2 + .54 * run * run);
    }
  #endif

  float lampPair(vec3 delta, vec3 horizontal, vec3 vertical, vec2 halfSpan, vec2 jitter, vec2 radius) {
    vec2 centre = vec2(dot(delta, horizontal), dot(delta, vertical)) + jitter;
    vec2 left = (centre - halfSpan) / radius;
    vec2 right = (centre + halfSpan) / radius;
    vec2 lobe = 1.0 / (1.0 + vec2(dot(left, left), dot(right, right)));
    return dot(lobe, lobe + 0.22);
  }
`

// The low beams have a wide fan below the cut-off. Use the real pair in
// view space so suspension, steering and the hidden bumper camera agree.
// Three still supplies the close-range core and specular highlights.
export const dippedBeams = /* glsl */ `
  #if NUM_SPOT_LIGHTS == 2
  {
    #if defined(DIM_GRAVEL) && !defined(RAIN)
      // Let moonlight graze the loose stone. Keep the wet wheel paths
      // dark and taper to the undisturbed hillside at the shoulder.
      float road = 1. - smoothstep(-.83,.64,edge);
      float faces = fragment * (.78 * (bedrock.b - .477) + .47 * (shards.b - .477));
      float facing = dot(chipNormal,gravelKey.xz) * (.48 - .32 * snowCover);
      float value = 1. + gravelMask * (clamp(faces + facing,-.46,.61) - .12 * pack);
      vec3 moon = mix(vec3(1.),vec3(.78,.77,.76) * value,road);
      reflectedLight.directDiffuse *= moon;
      reflectedLight.indirectDiffuse *= moon;
      reflectedLight.directSpecular *= 1. - .56 * road;
      reflectedLight.indirectSpecular *= 1. - .56 * road;
    #endif
    vec3 axis = -.5 * (spotLights[0].direction + spotLights[1].direction);
    vec3 delta = geometryPosition - .5 * (spotLights[0].position + spotLights[1].position);
    float run = dot(delta,axis);
    float reach = spotLights[0].distance;
    if (run > 1. && run < reach) {
      vec3 baseline = spotLights[1].position - spotLights[0].position;
      float span = length(baseline);
      vec3 across = baseline / max(.001, span);
      float height = dot(delta,cross(across,axis));
      float lateral = dot(delta,across);
      float offset = .5 * span + ${spread} * run;
      vec2 cones = abs(lateral + vec2(-offset,offset)) / (.32 + run);
      vec2 fan = 1. - smoothstep(.095,.51,cones);
      vec2 core = 1. - smoothstep(.022,.165,cones);
      float focus = dot(fan,vec2(.24)) + dot(core,vec2(.26));
      #if defined(DIM_GRAVEL) && !defined(RAIN)
        // Keep the pair distinct without whitening the gravel between
        // them. A wide, softer fringe lights the outside of the turn.
        float arc = .23 + .041 * run;
        vec2 cores = 1. - smoothstep(.27, .94, abs(lateral + vec2(-1.,1.) * (offset + .047 * run)) / (arc * 2.4));
        float fringe = 1. - smoothstep(.21,1.03,abs(lateral) / (.32 + run));
        focus = .29 * focus + dot(cores,vec2(.31)) + .15 * fringe;
      #endif
      // Lift the cut-off slightly toward the right shoulder. Feather the
      // last stones where the ribbon gives way to the unlit hillside.
      float cutoff = 1. - smoothstep(.023 * run,.057 * run,height - clamp(.045 * lateral,-.15,.15));
      float dip = smoothstep(-.31 * run,-.065 * run,height);
      float range = 1. - smoothstep(.22 * reach,reach,run);
      range *= 1. - smoothstep(-1.4,.81,edge);
      float face = clamp(.79 - 3.55 * dot(normal,axis),.19,1.57);
      // Neutralise some of the blue already baked into the snow. Wet
      // gravel absorbs more of the beam, especially in the wheel paths.
      vec3 balance = mix(vec3(1.02,1.,1.02),vec3(1.38,1.03,.81),snowCover);
      vec3 light = spotLights[0].color * balance * (.052 * lampGlow);
      #if defined(DIM_GRAVEL) && !defined(RAIN)
        light *= 1.76 - 1.07 * snowCover;
      #endif
      #ifdef RAIN
        light *= 1. + .68 * (1. - snowCover);
      #endif
      reflectedLight.directDiffuse += diffuseColor.rgb * light * focus * face * dip * cutoff * range;
    }
  }
  #endif
`

// Rough aggregate catches light in short, broken pools. Work in each car's
// local footprint instead of tracing the mirror ray used on sealed roads.
// The gravel shader already sampled the ruts, chips and wetness above.
export const gravelLightSpill = /* glsl */ `
  {
    vec3 eye = vViewPosition * mat3(viewMatrix);
    vec3 point = cameraPosition - eye;
    vec3 upRoad = normalize(vNormal * mat3(viewMatrix));
    vec3 spill = vec3(0.);
    vec2 scatter = .31 * ripple + .16 * (grit.ab - .5);
    for (int i = 0; i < ${slots}; ++i) {
      vec4 back = carRear[i];
      vec3 d = back.xyz - point;
      if (back.w == 0. || dot(d,d) > 225.) continue;
      vec4 front = carFront[i];
      vec3 axis = front.xyz - back.xyz;
      vec3 across = normalize(cross(axis, upRoad));
      float lateral = dot(d,across) + scatter.x;
      if (abs(lateral) > 3.8) continue;
      vec3 forward = cross(upRoad,across);
      float along = dot(d,forward);
      float nose = -along - dot(axis,forward);
      bool white = nose > along;
      float run = (white ? nose : along) + scatter.y;
      if (run < -.42 || run > (white ? 8. : 4.8)) continue;
      float offset = abs(lateral) - (white ? front.w : abs(back.w));
      // The higher tractor lamps cast softer, wider pools. Lamp height
      // follows the sprung body even when it pitches into a descent.
      float height = clamp(dot(white ? front.xyz - point : d, upRoad),.2,1.65);
      float spread = (white ? .35 : .22) + .127 * height + .174 * max(run,0.);
      float pair = offset / spread;
      float falloff = white ? .16 * (run - 1.47) : .68 * (run - .69);
      float cone = 1. / (1. + pair * pair + falloff * falloff);
      float fade = smoothstep(-.42,.48,run) * (1. - smoothstep(.39,1.,run / (white ? 8. : 4.8)));
      fade *= (1. - smoothstep(2.42,3.8,abs(lateral))) * (1.22 - .28 * height);
      vec4 light = carEmission[i];
      vec3 tint = white ? mix(vec3(.14,.234,.32),vec3(.38,.24,.103),light.y)
        : vec3(1.,.016,.022) * mix(.279,.92,light.x);
      #ifdef GRAVEL_RELIEF
        // Powder scatters a stop lamp across many facets. Keep most
        // of the coloured return in the exposed, damp wheel paths.
        if (!white) tint *= rearReturn(run,height,light.x) * (1. - .22 * snowCover);
        if (!white) {
          // The lens has a narrow core and a broader return scattered
          // across the rut. Leave dark gravel between the two hot spots.
          float core = 1. / (1. + 3.8 * pair * pair + .8 * falloff * falloff);
          tint *= 1.32 + core * (2.1 + 1.4 * snowCover);
        }
      #endif
      spill += tint * cone * cone * fade;
      vec4 jet = carJet[i];
      if (!white && jet.w > 0.) {
        vec3 exhaust = jet.xyz - point;
        float trail = dot(exhaust,forward) + scatter.y;
        float tip = (abs(dot(exhaust,across) + scatter.x) - jet.w) * 3.46;
        float depth = 1.29 * (trail - .31);
        float plume = 1. / (1. + tip * tip + depth * depth);
        vec3 fire = vec3(.035,.55,1.48) * light.z + vec3(2.59,.59,.038) * light.w;
        spill += fire * plume * plume * smoothstep(-.47,.13,trail);
      }
    }
    float tooth = clamp(.8 + 2.7 * (grain - .5) + 1.15 * (grit.a - .5)
                        + .74 * (chip.b - .5),.08,1.83);
    #ifdef GRAVEL_RELIEF
    // Water between stones catches the lamps. Dry chips scatter little
    // light back at the driver, and powder hides the damp layer beneath.
    float filmReturn = wet * wet * (.082 + .54 * pack);
    float catchLight = (.052 + .071 * pack + filmReturn * (.55 + .72 * sheen)) * tooth;
    catchLight = mix(catchLight, .111 + .063 * tooth, snowCover);
    #else
    float catchLight = (.32 + .36 * pack + shine * (.72 + .61 * sheen)) * tooth;
    #endif
    catchLight *= (1. - .89 * dirt) * (1. - verge) * lampGlow * lampGlow;
    totalEmissiveRadiance += spill * catchLight;
  }
`

// Evaluate both lenses against the ray reflected in the local road plane.
// In the plane of incidence the error is scaled by cos(view angle), so at
// grazing angles the highlight lengthens naturally. No mirrored scene pass.
export const roadLightReflections = /* glsl */ `
  vec3 roadEye = vViewPosition * mat3(viewMatrix);
  vec3 point = cameraPosition - roadEye;
  vec3 upRoad = normalize(vNormal * mat3(viewMatrix));
  vec3 ray = normalize(roadEye);
  float cosine = clamp(dot(ray, upRoad), 0.0, 1.0);
  vec3 horizon = cross(ray, upRoad);
  float sine = max(length(horizon), 0.0001);
  horizon /= sine;
  vec3 towardEye = cross(upRoad, horizon);
  vec3 vertical = towardEye * cosine + upRoad * sine;
  float spread = 1.0 - shine;
  vec2 jitter = ripple * (vec2(0.23, 0.31) + vec2(0.33, 0.5) * spread);
  #ifdef RAIN
    // Small waves break the long images of the lenses into horizontal
    // flakes. Keep some coherence between flakes on the same puddle.
    jitter = ripple * vec2(.27,.59) + vec2(tar.a - .5,chip.a - .5) * vec2(.176,.31);
  #endif
  vec3 gleam = vec3(0.0);
  vec3 bodyTint = vec3(0.0);
  float shade = 0.0;
  for (int i = 0; i < ${slots}; ++i) {
    vec4 back = carRear[i];
    vec3 d = back.xyz - point;
    float distance2 = dot(d, d);
    if (back.w == 0.0 || distance2 > 625.0) continue;
    vec4 front = carFront[i];
    vec3 axis = front.xyz - back.xyz;
    vec3 across = normalize(cross(axis, upRoad));
    vec3 forward = cross(upRoad, across);
    float lengthCar = dot(axis, forward);
    float along = dot(d, forward);
    float facing = dot(ray, forward);

    // Interrupt strong sky glints under the car, stretching the silhouette
    // towards the lens on the same wet patches that pick up the lights.
    if (distance2 < 81.0) {
      vec4 finish = carBody[i];
      vec3 under = d + towardEye * min(2.15, 0.46 * sine / max(0.05, cosine));
      float lateral = abs(dot(under, across)) - finish.w;
      float end = abs(dot(under, forward) + 0.5 * lengthCar) - 0.5 * lengthCar;
      float footprint = (1.0 - smoothstep(-0.39, 0.37, lateral + jitter.x))
        * (1.0 - smoothstep(-0.34, 1.03, end + jitter.y));
      shade = max(shade, footprint);
      float sill = 1.0 - smoothstep(0.12, 0.75, abs(max(lateral, end) + jitter.x));
      #if defined(GRAVEL_RELIEF) || defined(RUNWAY_FINISH)
        // Only a continuous film can carry the colour of the lower
        // panels. Bare gravel and dry bitumen still get the occlusion.
        #ifdef RAIN
          #ifdef GRAVEL_RELIEF
            // A near-vertical view sees through the shallow film. Only
            // glancing rays carry a strong image of the painted sill.
            float returnView = .14 + .86 * sheen * sheen;
            bodyTint += finish.rgb * footprint * pool * (.006 + .048 * sill) * returnView;
          #else
            bodyTint += finish.rgb * footprint * pool * (.012 + .073 * sill);
          #endif
        #endif
      #else
        bodyTint += finish.rgb * footprint * (0.025 + 0.20 * sill);
      #endif
    }

    bool white = facing > 0.0;
    float exposed = white ? -along - lengthCar : along;
    if (exposed < -0.55) continue;
    vec3 lens = white ? front.xyz - point : d;
    #ifdef RAIN
      // Grazing specular streaks follow the reflected ray. Pull their
      // bearing toward the vehicle as its rear swings out of line, and
      // stretch the vertical lobe for the rain-swept surface.
      vec3 lateralRay = mix(horizon,across * sign(facing),.37);
      vec3 longRay = vertical - towardEye * (.51 * cosine);
      vec2 radius = vec2(.135 + .094 * spread + .017 * max(0.,exposed),.51 + .24 * spread);
    #else
      vec3 lateralRay = horizon;
      vec3 longRay = vertical;
      vec2 radius = vec2(0.149 + 0.088 * spread + 0.014 * max(0.0, exposed), 0.27 + 0.17 * spread);
    #endif
    vec2 offset = vec2(dot(across,lateralRay),dot(across,longRay));
    float span = white ? front.w : abs(back.w);
    float fade = smoothstep(-0.55, 0.14, exposed) * smoothstep(0.012, 0.56, abs(facing))
      * (1.0 - smoothstep(121.0, 625.0, distance2));
    vec4 light = carEmission[i];
    vec3 colour = white ? mix(vec3(1.51,2.35,3.),vec3(3.31,2.19,.98),light.y)
      : vec3(1.,.012,.024) * mix(1.24,4.8,light.x);
    vec2 lensRadius = radius;
    #if defined(GRAVEL_RELIEF) || defined(RUNWAY_FINISH)
      // Puddles resolve a pair of narrow, broken vertical streaks.
      // Outside standing water only the brightest centre is visible.
      if (!white) {
        #ifdef RAIN
          #ifdef GRAVEL_RELIEF
            // Narrow highlights follow each lens through broken water.
            // The outer ring warms as the brake lights come on.
            float height = clamp(dot(d,upRoad),.2,1.65);
            vec3 lensTint = mix(vec3(.84,.099,.034),vec3(.91,.188,.098),light.x);
            colour = colour.r * lensTint * (.11 + .55 * pool);
            colour *= (1. - .43 * snowCover) * rearReturn(exposed,height,light.x);
            lensRadius *= vec2(.45,1.26);
          #else
            colour *= .14 + .25 * pool;
            lensRadius *= vec2(.48,1.07);
          #endif
        #else
          colour *= .075 + .22 * wet;
          lensRadius *= vec2(.55, .87);
        #endif
      }
    #endif
    gleam += colour * fade * lampPair(lens, lateralRay, longRay, offset * span, jitter, lensRadius);
    vec4 jet = carJet[i];
    if (!white && jet.w > 0.0) {
      #ifdef RAIN
        float core = lampPair(jet.xyz - point,lateralRay,longRay,offset * jet.w,jitter,radius * vec2(.84,1.18));
        vec3 fire = vec3(.047,.98,3.35) * light.z + vec3(5.6,1.24,.054) * light.w;
        gleam += fire * core * fade * (1. - smoothstep(4.,11.,exposed));
      #else
        if (exposed < 6.0) {
          float core = lampPair(jet.xyz - point, horizon, vertical, offset * jet.w, jitter, radius * 0.73);
          vec3 fire = vec3(.07,.60,2.75) * light.z + vec3(4.75,.99,.044) * light.w;
          gleam += fire * core * fade * (1.0 - smoothstep(3.0, 6.0, exposed));
        }
      #endif
    }
  }
  float mask = (1.0 - dirt) * (0.19 + 0.81 * shine);
  #ifdef RAIN
    mask *= clamp(.92 + .65 * (grit.a - .5) + .54 * (chip.b - .5) + .22 * pool,.33,1.38);
  #endif
  float visibility = 1.0 - 0.93 * shade * min(1., mask);
  // The reflected silhouette blocks the sky. The gravel visible
  // through shallow water already receives the actual chassis shadow.
  #if defined(GRAVEL_RELIEF) && defined(RAIN)
    float bedVisibility = mix(1.,visibility,.34 + .66 * sheen);
  #else
    float bedVisibility = visibility;
  #endif
  reflectedLight.indirectDiffuse *= bedVisibility;
  reflectedLight.directDiffuse *= bedVisibility;
  reflectedLight.directSpecular *= visibility;
  reflectedLight.indirectSpecular *= visibility;
  totalEmissiveRadiance *= visibility;
  totalEmissiveRadiance += (gleam * lampGlow + bodyTint) * mask * (0.13 + grain * 1.65);
`
