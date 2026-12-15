import { Color, Vector4 } from 'three'
import type { Car, Tune } from './types'
import type { WheelFinish } from './wheel'
import { turbineCount, turbinePoints, turbineQuads, turbineSweep } from './turbine'

type Point = [number, number, number]
const tau = Math.PI * 2
const point = (x: number, r: number, a: number): Point => [x, r * Math.cos(a), r * Math.sin(a)]

// Radii are fractions of the tyre radius. Plane and depth are measured in
// half-widths. The exposure uses the same pitch and alloy as the physical face.
function family(style: Exclude<Tune['rim'], 'stock'>,
                count: number, face: number, cut: number, edge: number,
                coverage: number, sweep: number, lugs = 5) {
  const deep = style === 'mesh' || style === 'clover'
  const seat = deep ? .611 : .694
  const plane = deep ? .723 : .856
  const color = new Color(face).lerp(new Color(cut), .18)
  const metal = new Vector4(color.r, color.g, color.b, count)
  return { style, count, face, cut, edge, seat, plane, deep, lugs, metal,
    profile: new Vector4(seat, plane, coverage, sweep) }
}

export type RoadRim = ReturnType<typeof family>
const families: Partial<Record<Car['id'], RoadRim>> = {
  volvo:    family('mesh',   12, 0xd79e4d,0xffdf88,0x79491c, .43,  .20),
  cx30:     family('fork',    5, 0x4d5865,0xe4eef5,0x202936, .30,  .14),
  motorbike:family('fork',    5, 0x646d78,0xe4eef5,0x202936, .30,  .14),
  lancer:   family('rally',   6, 0xe4e5e1,0xf9faf5,0x656a72, .36,  .02, 4),
  legacy01: family('sweep',   8, 0xa97446,0xe9bd81,0x4b3022, .40, -.21),
  legacy03: family('pair',    5, 0xdda438,0xfde698,0x75461b, .38,  .05),
  corolla:  family('clover',  4, 0x838995,0xf5f6ee,0x292c3a, .46,  .05, 4),
  rover:    family('sweep',   8, 0xf0e4bf,0xfff9e8,0x7f6b44, .40, -.21),
  cx3:      family('blade',   7, 0x394554,0xd9e5ec,0x1a202b, .47,  .34),
  lundi:    family('rally',   6, 0xf7fafc,0xffffff,0x415d79, .36,  .02),
  toggi:    family('sweep',   8, 0x9db6b9,0xfff2d5,0x00616b, .40, -.21, 8),
}
export const rimColours = {
  bronze:   { face: 0xc58042, cut: 0xffcc82, edge: 0x61311c },
  graphite: { face: 0x303845, cut: 0x737f8e, edge: 0x10151d },
  polished: { face: 0xe7eff5, cut: 0xffffff, edge: 0x737d88 },
}
const patterns = [...Object.values(families),
  family('turbine', turbineCount, 0x7194ad, 0xf6fbff, 0x273645, .49, turbineSweep[2])]

// Keep the car's bolt circle when fitting a different casting. The material
// uniform for its moving exposure must match the paint on the actual spokes.
export function roadRim(id: Car['id'], style: Tune['rim'] = 'stock', finish: Tune['finish'] = 'stock') {
  const base = families[id]
  const rim = style === 'stock' ? base : patterns.find(r => r.style === style)
  if (!rim) return
  const lugs = base?.lugs ?? 5
  if (finish === 'stock') return rim.lugs === lugs ? rim : { ...rim, lugs }
  const colours = rimColours[finish]
  const tint = new Color(colours.face).lerp(new Color(colours.cut), .18)
  return { ...rim, ...colours, lugs, metal: new Vector4(tint.r, tint.g, tint.b, rim.count) }
}

export function buildRoadRim(alloy: WheelFinish, trim: WheelFinish, rim: RoadRim) {
  const { style, count, face, cut, edge, seat, deep, lugs } = rim
  const centre = deep ? .689 : .767
  const outer = deep ? .768 : .917
  // Trade four divisions of the turned lip for the turbine's curved bevels.
  const n = style === 'turbine' ? 32 : 36
  alloy.band(.92,.753, .974,.743,0x939da9,n)
  alloy.band(.974,.743, .983,.731,0xe2e5e6,n)
  trim.band(.983,.731, .983,.722,0xffffff,n)
  if (deep) {
    alloy.band(.983,.722, .943,.715,0x737b87,36)
    alloy.band(.943,.715, .806,.672,0xc8cbd0,36)
    alloy.band(.806,.672, .789,.656,0x3c4147,36)
    alloy.band(.789,.656, .786,seat,face,36)
    alloy.band(.786,seat, .702,.603,edge,36)
  } else {
    alloy.band(.983,.722, .965,.712,0x303645,n)
    alloy.band(.965,.712, .942,seat,face,n)
    alloy.band(.942,seat, .74,.679,edge,n)
  }

  alloy.sweep = 1
  // Each spoke is a shallow casting with two sloping facets. All facets
  // share real edges, including the diamond-cut highlight on the leading edge.
  const spoke = (a: number, b: number, r: number, R: number, x: number, X: number,
                 u: number, v: number, bevel = .26, inset = false) => {
    const left = (t: number, recess: number) => point(x-recess,r,a+u*t)
    const right = (t: number, recess: number) => point(X-recess,R,b+v*t)
    const strip = (l: number, h: number, depth: number, end: number, color: number) =>
      alloy.quad([left(l,depth), right(l,depth), right(h,end), left(h,end)],color)
    strip(-1.07,-1,.112,.031,edge)
    strip(-1,-1+bevel,.031,0,cut)
    strip(-1+bevel,.79,0,0,face)
    strip(.79,1,0,.022,inset ? cut : edge)
    strip(1,1.07,.022,.112,edge)
    if (inset) {
      // A shallow pocket through the central web.
      alloy.quad([left(-.4,-.003), right(-.18,-.003), right(.18,-.003), left(.4,-.003)],edge)
    }
  }
  for (let i = 0; i < count; i++) {
    const a = tau*i/count
    switch (style) {
      case 'turbine':
        alloy.sector(turbinePoints,turbineQuads,[face,cut,edge],a)
        break
      case 'mesh':
        for (const s of [-1,1]) {
          // Offset the crossing webs axially so they catch light separately.
          spoke(a+s*.048,a+s*.658,.173,seat+.014,centre-.036,outer+s*.014,.095,.029,.40)
        }
        break
      case 'fork':
        spoke(a,a+.065,.142,.347,centre-.041,.849,.365,.219,.39,true)
        for (const s of [-1,1]) {
          spoke(a+.065+s*.098,a+.147+s*.292,.341,seat+.016,.848,outer,.119,.068,.46)
        }
        break
      case 'rally':
        spoke(a,a+.02,.15,seat+.014,centre-.044,outer,.384,.132,.25)
        if (i === 0) for (const r of [.505,.55]) {
          const x = centre-.044 + (outer-centre+.044)*(r-.15)/.558 + .011
          alloy.quad([point(x,r,a-.103),point(x+.008,r+.022,a-.103),
                      point(x+.008,r+.022,a+.126),point(x,r,a+.126)],0xbd1c21)
        }
        break
      case 'sweep':
        spoke(a,a-.19,.16,.432,centre-.04,.89,.30,.124,.36)
        spoke(a-.19,a-.22,.432,seat+.012,.89,outer,.124,.097,.36)
        break
      case 'pair':
        for (const s of [-1,1]) {
          spoke(a+s*.101,a+.05+s*.223,.161,seat+.015,centre-.047,outer,.108,.055,.37)
        }
        break
      case 'clover':
        spoke(a+.785,a+.835,.157,seat+.012,centre-.024,outer,.45,.241,.36,true)
        break
      case 'blade':
        spoke(a,a+.25,.17,.49,centre-.023,.885,.31,.166,.73)
        spoke(a+.25,a+.485,.49,seat+.018,.885,outer,.166,.18,.73)
        break
    }
  }
  alloy.sweep = 0
  // Recessed lug seats, hex nuts and a machined centre-lock surround.
  alloy.band(centre-.27,.207,centre,.207,0x20232c,24)
  alloy.band(centre,.207,centre+.032,.19,cut,24)
  alloy.disc(centre+.032,0,0,.19,style === 'mesh' ? face : 0x343c48,24)
  alloy.sweep = 1
  for (let i = 0; i < lugs; i++) {
    const a = tau*(i+.5)/lugs
    alloy.disc(centre+.035,.145,a,.038,0x131823,8)
    alloy.disc(centre+.089,.145,a,.025,0xcdd1d3,6,.057,0x686f7a)
  }
  alloy.sweep = 0
  trim.band(centre+.032,.098,centre+.072,.086,0xffffff,24)
  alloy.disc(centre+.072,0,0,.086,0x131925,24)
  alloy.disc(centre+.082,0,0,.059,cut,16)
  alloy.disc(centre+.085,0,0,.049,0x161e29,16)
  trim.disc(centre+.088,0,0,.032,0xffffff,12)
}

// Shared by all the finishes. Burnish the visible lip, then integrate
// projected spoke coverage over the rotor without spinning the caliper.
export const shutterSpeed = 174
export const rimVars = /* glsl */ `
  varying vec2 rimPoint;
  uniform float rimPhase;
  uniform vec4 rimMetal;
  uniform vec4 rimProfile;
`
export const rimFragment = /* glsl */ `
  float coverage = rimProfile.z;
  float seat = rimProfile.x;
  float stepSize = clamp(fwidth(ring), .0015, .035);
  float radius = length(rimPoint);
  float aaRim = clamp(fwidth(radius), .0015, .035);
  if (brakeDepth < .41 && brakeDepth > .21) diffuseColor.rgb *= .72;
  if (radius > seat-.024 && radius < .745 && brakeDepth > .67) {
    // Lathe marks and flush stainless fasteners in the bolted insert.
    // Filter the two lathe pitches independently. At half a cycle per
    // pixel even a small camera movement can invert the bright rings.
    vec2 phase = vec2(551.,225.);
    vec2 cycles = aaRim * phase * (1./6.2831853);
    vec2 polish = 1. - smoothstep(vec2(.25),vec2(.5),cycles);
    diffuseColor.rgb *= .98 + dot(vec2(.26,.13)*polish,sin(radius*phase));
    if (seat < .65 && abs(radius-.635) < .024) {
      float a = mod(atan(rimPoint.y,rimPoint.x)+.15708,.31416)-.15708;
      float hole = length(vec2(.635*a,radius-.635));
      float bolt = 1. - smoothstep(.002,.021,abs(radius-.635));
      float sweep = smoothstep(2.,14.,wheelSpin);
      float seatMask = 1. - smoothstep(.017-aaRim,.017+aaRim,hole);
      float pin = 1. - smoothstep(.011-aaRim,.011+aaRim,hole);
      vec3 steel = mix(vec3(.012,.015,.02),vec3(.68,.72,.78),pin);
      steel *= .18 + .82*smoothstep(.004-aaRim,.004+aaRim,hole);
      diffuseColor.rgb = mix(diffuseColor.rgb*(1.-.18*sweep*bolt),steel,seatMask*(1.-sweep));
    }
  }
  float shadow = 0.;
  if (wheelSpin > 2. && hub.x > .06 && ring > .076 && ring < .79) {
    float pitch = rimMetal.w;
    float shutter = smoothstep(2., ${shutterSpeed}./pitch, wheelSpin);
    float edge = 1. - smoothstep(seat-.018,seat+.014,ring);
    spin = shutter * edge * smoothstep(.076,.101,ring) * smoothstep(.06,.23,hub.x);
    float rotor = smoothstep(.343,.38,ring) * (1. - smoothstep(.581,.617,ring));
    float hubCap = 1. - smoothstep(.184,.222,ring);
    float bolt = 1. - smoothstep(.009,.039,abs(ring-.145));
    vec2 upright = mat2(brakeFrame.x,brakeFrame.y,-brakeFrame.y,brakeFrame.x)*hub.yz;
    // Conventional spokes use linear rake. Turbine vanes bend back through
    // a minimum, so their swept highlight follows the baked Blender profile.
    float rake = rimProfile.w * ring;
    bool turbine = rimProfile.w > 1.;
    if (turbine) rake = (rake + (${turbineSweep[1].toFixed(4)})) * ring + (${turbineSweep[0].toFixed(4)});
    float angle = pitch * (atan(upright.y,upright.x) - rake);
    float spoke = cos(angle + rimPhase);
    float polish = 1. - smoothstep(.0015,.012,stepSize);
    float machining = (sin(ring*361.) * .078 + sin(ring*167.)*.049) * polish;
    float holes = min(abs(ring-.458),abs(ring-.548));
    float channel = 1.-smoothstep(.0,.018,holes);
    vec3 iron = vec3(.022,.03,.044) + vec3(.146,.156,.169)*rotor*(1.-.31*channel);
    float falloff = 1. - (turbine ? .48 : .74)*smoothstep(36.,157.,wheelSpin);
    float lanes = .73 + (.46 + .78*spoke)*falloff;
    shadow = .48 * spoke * falloff;
    float gloss = .68 + .14*smoothstep(.34,.66,ring) + machining;
    vec3 rim = iron + rimMetal.rgb * gloss * lanes * coverage * (.47 + .53*rotor);
    #ifdef RIM_HIGH
      // The spokes cross in front of the brake track. Shade the iron as
      // well as the metal crossing it, or dark castings disappear at speed.
      // Use the existing four-hertz exposure, never the true wheel phase.
      float resolved = 1. - smoothstep(.22,1.4,stepSize * pitch / ring);
      float web = smoothstep(-.56,.87,spoke);
      float cut = web * (1. - smoothstep(.46,.99,spoke));
      float strength = resolved * (.38 + .62 * falloff);
      float shade = (.32 + .53 * web) * strength;
      vec3 glint = vec3(.26,.31,.37) + .57 * rimMetal.rgb;
      rim -= iron * shade;
      rim += glint * (.39 * cut + .07 * web) * strength;
      shadow = mix(shadow,(web - .5) * 1.52,strength);
    #endif
    rim = mix(rim,vec3(.022,.035,.051) + vec3(.19)*bolt + .2*rimMetal.rgb,hubCap);
    rim += vec3(.29)*(1.-smoothstep(.004,.016,abs(ring-.198)));
    diffuseColor.rgb = mix(diffuseColor.rgb,rim,spin);
  }
  vec3 spunFace = diffuseColor.rgb;
`
export const rimHeat = /* glsl */ `
  // Part of a hot disc is hidden by the metal crossing it during exposure.
  float masked = spin * coverage * (1. + shadow);
  diffuseColor.rgb = mix(diffuseColor.rgb,spunFace,masked);
  totalEmissiveRadiance *= 1. - masked;
  bridge *= 1. - masked;
`
