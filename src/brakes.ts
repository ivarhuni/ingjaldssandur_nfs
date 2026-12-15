import { Uniform, Vector4 } from 'three'

export type BrakeAxle = 'front' | 'rear'

// A visual temperature, independent of the tyre simulation. At a given road
// speed, solve the constant heat input and proportional cooling analytically.
export function brakeHeat(heat: number, dt: number, speed: number, braking: boolean, axle: BrakeAxle) {
  if (!(dt > 0)) return speed === 0 ? 0 : heat
  const v = Math.min(70, Math.abs(speed))
  const work = braking ? Math.max(0, v - 3) * (axle === 'front' ? .034 : .024) : 0
  const rate = .23 + v * .007 + work
  return heat + (work / rate - heat) * -Math.expm1(-rate * dt)
}

export class DiscBrake {
  readonly frame: Uniform<Vector4>

  constructor(private axle: BrakeAxle) {
    this.frame = new Uniform(new Vector4(1, 0, axle === 'front' ? 1 : -1, 0))
  }

  update(roll: number, dt: number, speed: number, braking: boolean) {
    const frame = this.frame.value
    frame.x = Math.cos(roll)
    frame.y = Math.sin(roll)
    frame.w = brakeHeat(frame.w, dt, speed, braking, this.axle)
  }
}

// Reconstruct the two recessed planes even between fast-moving spokes.
// Transform the caliper into the non-rotating upright's reference frame.
export const brakeVars = /* glsl */ `
  uniform vec4 brakeFrame;
  varying vec4 brakePlane;
  varying float brakeDepth;
`
export const brakeVertex = /* glsl */ `
  brakeDepth = position.x;
  brakePlane.xy = position.yz * local.x + local.yz * (.362 - position.x);
  vec2 upright = position.yz * local.x + local.yz * (.55 - position.x);
  brakePlane.zw = mat2(brakeFrame.x, brakeFrame.y, -brakeFrame.y, brakeFrame.x) * upright;
  brakePlane.w *= brakeFrame.z;
`

export const brakeFragment = /* glsl */ `
  vec4 plane = brakePlane / max(.01, hub.x);
  float disc = length(plane.xy);
  float aa = clamp(fwidth(disc), .0015, .035);
  float hotMetal = 0.;
  float bridge = 0.;
  float visibleDisc = mix(1. - smoothstep(.56, .598, brakeDepth), .84, spin)
    * smoothstep(.06, .23, hub.x) * (1. - smoothstep(.68, .716, ring));
  if (visibleDisc > .001 && disc > .22 && disc < .78) {
    // Staggered drill holes stay dark when stationary. The swept brake
    // track develops a hotter outer edge and cooler concentric scoring.
    float track = smoothstep(.372-aa, .395+aa, disc) * (1. - smoothstep(.584-aa, .615+aa, disc));
    float polish = 1. - smoothstep(.002,.017,aa);
    float bands = sin(disc * 428.) * .09 + sin(disc * 191.) * .12;
    float groove = min(abs(disc-.548),abs(disc-.458));
    float worn = 1. - smoothstep(.003,.011+aa,groove);
    float bore = mix(smoothstep(.02,.10,vColor.r),1.,spin);
    diffuseColor.rgb *= 1. + visibleDisc * track * polish * (bands - .23*worn);
    // Ten bronze bobbins locate the floating disc on the dark carrier.
    if (disc < .37 && spin < .99) {
      float pinAngle = mod(atan(plane.y,plane.x) + .31416,.62832) - .31416;
      float pin = length(vec2(.319*pinAngle,disc-.319));
      float seat = 1. - smoothstep(.028-aa,.028+aa,pin);
      vec3 brass = mix(vec3(.014,.017,.02),vec3(.66,.41,.159),1. - smoothstep(.017-aa,.017+aa,pin));
      brass *= .16 + .84 * smoothstep(.008-aa,.008+aa,pin);
      diffuseColor.rgb = mix(diffuseColor.rgb, brass, seat * visibleDisc * (1.-spin));
    }
    float heat = smoothstep(.13, .77, brakeFrame.w);
    float grip = smoothstep(.36,.51,disc) * (1. - smoothstep(.56,.63,disc));
    float hot = heat * (.34 + .66*grip) * (1. + polish * (bands - .21*worn));
    vec3 glow = vec3(3.55, .018 + .41 * hot * hot, .008 + .021 * hot * hot);
    vec3 ember = glow * hot * hot * track * bore;
    // The caliper is fixed to the upright, in front of the hot iron and
    // behind the spokes. Offset its two rounded halves to form the bridge.
    vec2 pad = vec2(plane.z, plane.w - .518 + .72 * plane.z * plane.z);
    float caliper = 0.;
    if (abs(pad.x) < .34 && abs(pad.y) < .21) {
      vec2 q = abs(pad) - vec2(.20,.068);
      float edge = length(max(q,vec2(0.))) + min(max(q.x,q.y),0.) - .063;
      caliper = 1. - smoothstep(-aa,aa,edge);
      float bevel = smoothstep(-.026,-.013,edge) * (1. - smoothstep(-.009,.0,edge));
      float recess = 1. - smoothstep(-aa,aa,max(abs(pad.y)-.041,abs(pad.x)-.139));
      float cut = abs(mod(pad.x - pad.y*.52 + .019,.038)-.019);
      float marks = (1. - smoothstep(.006-aa,.006+aa,cut)) * (1. - smoothstep(.053,.06,abs(pad.x)));
      float bolt = length(vec2(abs(pad.x)-.19,pad.y));
      float ridge = 1. - smoothstep(.004,.019+aa, abs(abs(pad.x)-.157));
      vec3 gold = vec3(.84,.178,.011) * (.85 + .34*cos(31.*pad.y) - .45*ridge);
      gold *= .35 + .65 * smoothstep(-.013,.005,-edge);
      diffuseColor.rgb *= 1. - .54 * visibleDisc * (1. - smoothstep(-.01,.045,edge));
      gold = mix(gold, vec3(1.,.66,.25), bevel);
      gold = mix(gold, mix(vec3(.013,.016,.02),vec3(.9,.9,.88),marks), recess);
      gold = mix(gold,vec3(.61,.69,.72),1. - smoothstep(.022-aa,.022+aa,bolt));
      gold *= .1 + .9*smoothstep(.01-aa,.01+aa,bolt);
      bridge = visibleDisc * caliper;
      diffuseColor.rgb = mix(diffuseColor.rgb, gold, bridge);
      totalEmissiveRadiance += gold * bridge * (.13 + .21 * heat);
    }
    hotMetal = visibleDisc * track * heat * (1. - caliper);
    totalEmissiveRadiance += visibleDisc * ember * (1. - caliper);
    // Low warm bounce from the barrel onto the inner faces of the spokes.
    totalEmissiveRadiance += vec3(.09,.009,.002) * heat * heat * track * (1. - visibleDisc);
  }
`
