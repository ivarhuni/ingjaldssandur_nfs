import * as T from 'three'
import { grimeTile } from './grime-tile'
import { hotPaint } from './hot-paint'
import type { Marks } from './scars'

// The dirt a vehicle picks up, laid over whatever its panels are made of. It is
// a layer of its own: the material below is lit as if it were clean, and a matt
// film, thicker or thinner, covers it just before the picture. Where it lies
// follows the air: up from the wheels along the flank, thick along the hem, all
// over the tail, where the wake folds down, and hardly at all on the roof.
// Places are metres on the body: x right, y up, z towards the tail.

/** What one vehicle carries. Every one of its materials reads the same objects. */
export interface GrimeUniforms {
  [name: string]: T.IUniform
  /** Dry film, fresh mud from the left and the right wheels, and mud on the tail, 0 to 1 each. */
  grimeLoad: T.IUniform<T.Vector4>
  /** Rain, snow, snow on the roof, and 1 while there are marks of the race to draw, 0 to 1 each. */
  grimeAir: T.IUniform<T.Vector4>
  /** How hot the metal is that a nitro burns on, 0 to 1. */
  grimeHot: T.IUniform<number>
}
/** Front axle, rear axle, wheel radius, half width. Nose, tail, roof and belt line. */
export interface GrimeShape { axles: T.Vector4, body: T.Vector4, /** Where a hand opens the boot. The last number is 1 if that is known. */ touch: T.Vector4 }

export function grimeUniforms({ axles, body, touch }: GrimeShape, tone: T.Color, earth: T.Color, fill: T.Color, marks: Marks): GrimeUniforms {
  return {
    grimeTile: { value: grimeTile() },
    grimeAxles: { value: axles }, grimeBody: { value: body }, grimeTouch: { value: touch }, grimeBlast: { value: marks.blasts }, grimeGlow: { value: marks.glow },
    grimeTone: { value: tone }, grimeEarth: { value: earth }, grimeFill: { value: fill },
    grimeLoad: { value: new T.Vector4() }, grimeAir: { value: new T.Vector4() }, grimeHot: { value: 0 },
  }
}

const vertexHeader = /* glsl */`
  uniform mat4 grimeFrame;
  varying vec3 grimeAt, grimeFace;
`
const vertexPlace = /* glsl */`
  #include <begin_vertex>
  grimeAt = (grimeFrame * vec4(position,1.)).xyz;
  grimeFace = mat3(grimeFrame) * normal;
`

const header = /* glsl */`
  varying vec3 grimeAt, grimeFace;
  uniform sampler2D grimeTile;
  uniform vec4 grimeAxles, grimeBody, grimeLoad, grimeAir, grimeTouch;
  uniform vec4 grimeBlast[2], grimeGlow;
  uniform vec3 grimeTone, grimeEarth, grimeFill;
  uniform float grimeHot;
  // Share of the surface it hides, how much of that is mud, its height in metres and its colour.
  float grimeCover = 0., grimeMud = 0., grimeRise = 0.;
  vec3 grimeColour = vec3(0.), grimeEmber = vec3(0.);

  // open: 1 on a free panel, 0 deep in a gap. facing: how squarely it is seen. keep: 1 where a sign must stay readable.
  void layGrime(vec3 n, float open, float facing, float keep, float wiped) {
    vec3 p = grimeAt, dx = dFdx(p), dy = dFdy(p);
    float r = grimeAxles.z, side = abs(p.x) / grimeAxles.w;
    vec2 behind = p.z - grimeAxles.xy;
    vec3 w = abs(n);
    float back = smoothstep(.10,.62,n.z), flank = smoothstep(.30,.78,w.x), up = smoothstep(.35,.85,n.y);

    // ---- where the air leaves it ----
    // A wheel throws a fan that climbs as it travels and thins out.
    vec2 begin = smoothstep(vec2(.62*r),vec2(1.12*r),behind);
    vec2 fade = begin * exp(-max(behind - r,0.) * vec2(.52,.75));
    fade.x *= 1. - .6 * begin.y;
    vec2 top = r * (vec2(1.15,1.45) + vec2(1.75,1.70) * smoothstep(vec2(0.),vec2(1.9,1.1),behind));
    float y = max(p.y,0.);

    // ---- what it is made of ----
    // One look for the clouds and splashes and one along the stream lines, for each side that shows.
    vec4 stuff = vec4(0.);
    // Four fingers have opened the boot.
    vec2 hand = p.xy - grimeTouch.xy;
    if (grimeTouch.w > 0. && back > .1 && abs(hand.x) < .062 && abs(hand.y) < .10) {
      float finger = clamp(floor(hand.x / .026 + 2.),0.,3.), off = hand.x - (finger - 1.5) * .026 - (.04 + .07 * finger) * hand.y;
      float tip = .040 + .013 * sin(finger * 2.1 + .6);
      float stroke = (1. - smoothstep(.0062,.0105,length(vec2(off,max(hand.y - tip,0.))))) * smoothstep(-.052,-.012,hand.y);
      wiped = max(wiped,(.52 + .16 * sin(finger * 2.7)) * back * stroke);
    }
    float drawn = 0., share = 0.;
    vec3 seen = w * w * w;
    seen /= seen.x + seen.y + seen.z;
    float spread = 1. + .42 * clamp(behind.x,0.,1.7) + .5 * max(behind.y,0.);
    if (seen.x > .04) {
      stuff += seen.x * textureGrad(grimeTile,vec2(p.z,p.y - .13*p.z) * 1.1,vec2(dx.z,dx.y) * 1.1,vec2(dy.z,dy.y) * 1.1);
      drawn += seen.x * textureGrad(grimeTile,vec2(p.z * .42 + .37,(p.y - .3*r) / spread * 1.35),vec2(dx.z,dx.y),vec2(dy.z,dy.y)).g;
      share += seen.x;
    }
    if (seen.y > .04) {
      stuff += seen.y * textureGrad(grimeTile,p.zx * 1.1 + .31,dx.zx * 1.1,dy.zx * 1.1);
      drawn += seen.y * textureGrad(grimeTile,vec2(p.z * .4,p.x * 1.3) + .53,dx.zx,dy.zx).g;
      share += seen.y;
    }
    if (seen.z > .04) {
      stuff += seen.z * textureGrad(grimeTile,p.yx * vec2(-1.1,1.1) + .67,dx.yx * 1.1,dy.yx * 1.1);
      drawn += seen.z * textureGrad(grimeTile,vec2(p.y * .5,p.x * 1.1) + .19,dx.yx,dy.yx).g;
      share += seen.z;
    }
    stuff /= share;
    drawn /= share;
    float cloud = stuff.r - .5, line = drawn - .5;

    // ---- how thick ----
    float h = y + (cloud * .42 + line * .55) * r;
    vec2 climb = max(h,0.) / top, fan = fade * exp(-1.9 * climb * climb) * (1. + 1.9 * line + .5 * cloud);
    float hem = exp(-max(h - .42*r,0.) / (.40*r));
    float arch = min(length(vec2(behind.x,y - r)),length(vec2(behind.y,y - r))) - r;
    float lip = exp(-max(arch - .03,0.) / .055) * smoothstep(-.4*r,.3*r,y);
    float beside = flank * (.05 + .13 * smoothstep(grimeAxles.x,grimeAxles.y,p.z) + 1.25 * max(fan.x,fan.y) + .85 * hem * (1. + 1.1 * line) + .40 * lip);
    // Behind the roof the wake folds down and lays it on glass, lamps and boot alike.
    float high = clamp(y / grimeBody.z,0.,1.), aft = smoothstep(grimeAxles.y * .35,grimeAxles.y * 1.05,p.z);
    float tail = back * aft * (.44 + .52 * exp(-max(h - .9*r,0.) / (.9*r)) - .10 * smoothstep(.5,1.,high) + .20 * smoothstep(.5,1.,side)) * (1. + 1.0 * cloud + .5 * line) * .74;
    // It creeps round the corner, and settles on every ledge down there.
    float round_ = flank * smoothstep(grimeBody.y - .55,grimeBody.y - .02,p.z + .1 * cloud) * (.62 - .3 * high);
    float ledge = up * aft * (1. - smoothstep(.72,.98,high)) * .75;
    float nose = smoothstep(.2,.8,-n.z) * smoothstep(grimeAxles.x * .7,grimeAxles.x * 1.2,p.z) * (.10 + .5 * hem);
    float above = up * (.10 + .10 * cloud + .07 * line);
    // The wing stands in clean air.
    float clear = 1. - .85 * smoothstep(.90,.99,high);
    #ifdef GRIME_RELIEF
      float gap = 1. - smoothstep(.30,.75,open);
    #else
      // Coarse panels know their gaps only roughly.
      float gap = .4 * (1. - smoothstep(.10,.80,open));
    #endif
    float thick = beside + max(tail,max(round_,ledge)) * clear + nose + above;
    thick += gap * (.04 + .22 * (1. - smoothstep(.45,.75,high)) + .75 * thick);
    #ifdef GRIME_FAR
      // The wheels of a far copy turn in the same mesh. They get an even film.
      if (arch < .015 && side > .62) thick = .42;
    #endif
    thick *= grimeLoad.x * (.52 + .72 * stuff.r + .24 * stuff.a) * (1. - .72 * keep) * (1. - .93 * wiped);
    // What the wheels spit: drops that dried where they hit, most of them low down behind a wheel.
    float hit = clamp(max(1.3 * max(fan.x,fan.y),max(.8 * hem,.5 * tail)) - .12,0.,1.) * (1. - .8 * keep);
    float spat = smoothstep(.98 - .82 * hit * grimeLoad.x,1.06 - .74 * hit * grimeLoad.x,stuff.b);
    thick += .55 * spat * (.4 + grimeLoad.x);

    // ---- fresh mud, thick enough to stand out ----
    float wet = grimeAir.x;
    float load = mix(grimeLoad.y,grimeLoad.z,smoothstep(-.16,.16,p.x));
    vec2 throw_ = fade * exp(-1.5 * climb * climb);
    float mudFan = max(throw_.x,throw_.y) * (1. + 1.6 * line);
    float reach = max(flank * max(1.5 * mudFan,max(1.15 * hem,1.0 * lip)),back * aft * 1.1 * (1. - smoothstep(.22,1.0,high + .35 * cloud + .2 * line)));
    reach = max(reach,.8 * nose) * load * (1. - .85 * keep);
    float clod = max(stuff.b,.80 * smoothstep(.22,.92,stuff.r + .8 * line));
    float mud = smoothstep(1.03 - .90 * reach,1.13 - .82 * reach,clod + .10 * stuff.a);
    float deep = smoothstep(1.08 - .90 * reach,1.50 - .82 * reach,clod + .16 * stuff.a);

    float snowy = grimeAir.y;
    if (snowy > 0.) {
      // Packed snow: in the arches, in every corner low down, along the sill and on the ledges of the tail.
      float pack = snowy * grimeLoad.x * max(max(1.55 * lip * flank,1.25 * hem * flank * (.7 + stuff.r)),max(1.5 * gap * (1. - smoothstep(.30,.72,high)),ledge * (.45 + 1.5 * stuff.r) + .75 * back * aft * exp(-max(h - .7*r,0.) / (.55*r))));
      float lump = smoothstep(1.02 - .80 * pack,1.16 - .74 * pack,.55 + .62 * (stuff.r - .3) + .20 * line + .10 * stuff.b) * (1. - smoothstep(0.,.30,keep)) * (1. - wiped);
      mud = max(mud,lump);
      deep = max(deep,lump * smoothstep(.2,.9,pack));
    }

    // A film looks thicker the flatter one looks along it.
    float film = 1. - exp(-.86 * thick * mix(1.,1. / max(facing,.24),.5));
    grimeCover = 1. - (1. - min(film,.80)) * (1. - .96 * mud);
    grimeMud = mud;
    grimeRise = mud * (.0008 + .0034 * deep + .0005 * stuff.a) + .00035 * spat;
    vec3 dust = grimeTone * (.80 + .34 * stuff.r + .12 * line) * mix(1.,.70,hem * .6 + .3 * gap);
    dust = mix(dust,mix(grimeTone,grimeEarth,.62),.6 * spat);
    // It dries from the rim inwards.
    vec3 earth = mix(mix(grimeTone,grimeEarth,.5),grimeEarth,smoothstep(.0,.45,deep + .8 * wet)) * (.80 + .40 * stuff.a);
    grimeColour = mix(dust,earth,mud);
    if (grimeAir.z > 0.) {
      // What fell on it while it stood. It breaks up from the edges and the front.
      float lie = grimeAir.z * smoothstep(.55,.90,n.y) * smoothstep(.42,.55,high) * (1. - wiped);
      float left_ = lie * 1.9 - .90 + 1.1 * (stuff.r - .5) + .25 * line - .45 * smoothstep(.72,1.,side) * (1. - .5 * grimeAir.z);
      float cap = smoothstep(.0,.10,left_);
      grimeCover = mix(grimeCover,1.,cap);
      grimeMud = max(grimeMud,cap);
      grimeRise += .014 * smoothstep(0.,.55,left_) + .0012 * cap * stuff.a;
      grimeColour = mix(grimeColour,vec3(.80,.84,.89),cap);
    }
    if (grimeAir.w > 0.) {
      // Soot shoots out in rays from where it burst, black in the middle, with a ring of pale ash.
      for (int i = 0; i < 2; i++) {
        vec4 b = grimeBlast[i];
        if (b.w <= 0.) continue;
        vec3 centre = vec3(b.x * .62 * grimeAxles.w,grimeBody.z * .48,b.y > 0. ? grimeBody.y - .22 : grimeBody.x + .35), d = p - centre;
        d.z *= .62;
        float size = (.30 + .34 * b.w) * (.5 + 1.5 * r), far = length(d) / size;
        if (far > 2.2) continue;
        vec2 around = vec2(d.x + .5 * d.z,d.y) / max(length(d),.02);
        float ray = textureGrad(grimeTile,around * .31 + .17 * float(i),vec2(.002),vec2(.002)).r - .5;
        float q = far + 1.25 * ray * smoothstep(.15,.9,far) + .42 * cloud + .16 * line;
        float black = (1. - smoothstep(.30,1.02,q)) * (1. - b.z), ash = smoothstep(.72,1.02,q) * (1. - smoothstep(1.06,1.46,q)) * (.40 + .12 * b.z);
        float whole = max(black * .94,ash) * min(1.,1.6 * b.w) * (1. - .75 * keep) * (1. - .6 * wiped);
        vec3 burnt = mix(mix(vec3(.30,.27,.24),grimeTone,b.z),vec3(.0085,.0080,.0078),black);
        grimeColour = mix(grimeColour,burnt,whole / max(whole + grimeCover * (1. - whole),1e-3));
        grimeCover = whole + grimeCover * (1. - whole);
        // For a moment its rim glows where it still burns.
        float heat = i == 0 ? grimeGlow.x : grimeGlow.y, rim = 1. - smoothstep(.010,.085,abs(q - .70 - .24 * (1. - heat)));
        grimeEmber += vec3(1.9,.30 + .34 * heat,.03) * heat * heat * rim * smoothstep(.50,.74,stuff.a * .6 + stuff.r * .55) * (1. - keep) * (1. - b.z);
      }
      // Down to the primer where a rail has dragged along the widest part of the body.
      float rub = p.x < 0. ? grimeGlow.z : grimeGlow.w;
      if (rub > 0. && flank > .2) {
        float at = (p.y - .92*r - .26) / (.10 + .05 * rub);
        float cut = textureGrad(grimeTile,vec2(p.z * .16 + (p.x < 0. ? .3 : .8),p.y * 3.1),vec2(dx.z * .16,dx.y * 3.1),vec2(dy.z * .16,dy.y * 3.1)).g;
        float reach_ = rub * exp(-at * at) * smoothstep(.70,.90,side) * smoothstep(.28,.52,stuff.r + .35 * rub) * flank;
        float bare = smoothstep(.82 - .38 * reach_,.90 - .38 * reach_,cut) * step(.12,reach_) * (1. - .85 * keep);
        grimeColour = mix(grimeColour,mix(vec3(.15,.158,.17),vec3(.27,.283,.306),stuff.a),bare);
        grimeCover = max(grimeCover * (1. - bare),.92 * bare);
        grimeMud = max(grimeMud,bare);
        grimeRise -= .0005 * bare;
      }
    }
  }
`

// Relief, from the change in height across a pixel.
const lay = (terms: Terms) => /* glsl */`
  if (grimeLoad.x + grimeLoad.y + grimeLoad.z + grimeAir.z + grimeAir.w > 0.) {
    layGrime(normalize(grimeFace) * (gl_FrontFacing ? 1. : -1.),${terms.open},abs(dot(normalize(vViewPosition),normal)),${terms.keep},${terms.wiped});
    #ifdef GRIME_RELIEF
    if (grimeMud > 0.) {
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), s = cross(dy,normal), t = cross(normal,dx);
      float area = dot(dx,s);
      normal = normalize(normal - sign(area) * (dFdx(grimeRise) * s + dFdy(grimeRise) * t) / max(abs(area),.00001) * .8);
    }
    #endif
  }
`
interface Terms { open: string, keep: string, wiped: string }

// The film under light. What the clean surface got of it is divided out again,
// so shadows, lamps and the shade of a gap reach the dirt just the same.
const floor_ = /* glsl */`
  #include <lights_physical_fragment>
  material.diffuseColor = max(material.diffuseColor,vec3(.003));
  material.roughness = mix(material.roughness,.85,.6 * grimeCover);
  #ifdef USE_CLEARCOAT
    material.clearcoatRoughness = mix(material.clearcoatRoughness,.55,.75 * grimeCover);
  #endif
`
const cover = (open: string, hot: string) => /* glsl */`
  if (grimeCover > 0.) {
    #if defined(RIVAL_PANELS) || defined(FIELD_TRACTOR)
      if (signalKind > 1.5) grimeCover *= .6;
    #endif
    vec3 sun = reflectedLight.directDiffuse / material.diffuseColor;
    vec3 sky = (irradiance + iblIrradiance) * RECIPROCAL_PI * (.35 + .65 * ${open});
    // In the shade the road gives it back some of its warmth. Snow stays blue there.
    sky = mix(sky,vec3(dot(sky,vec3(.2126,.7152,.0722))) * vec3(1.10,1.,.90),.55 - .35 * grimeAir.y);
    #if NUM_SPOT_LIGHTS == 2
      // By the moon the eye has mixed the paint's colours already (lamp-light.ts). Dividing
      // red paint out of that would turn the dust green, so only its amount is taken back.
      if (lampData[5].y > 0.) {
        const vec3 rods = vec3(.16,.60,.24), pale = vec3(.80,1.,1.24);
        float kept = dot(reflectedLight.directDiffuse,rods) / max(dot(lampWhole,rods),1e-6);
        float moon = dot(max(lampWhole - lampDiffuse,0.),rods) / dot(material.diffuseColor,rods);
        sun = kept * (lampDiffuse / material.diffuseColor + pale * moon / (1. + 5. * lampData[5].y * moon * dot(grimeColour,rods)));
        sky = mix(sky,pale * dot(sky,rods),lampData[5].y);
      }
    #endif
    vec3 lit = grimeColour * (sun + sky);
    #ifdef RE_IndirectSpecular
      // Wet dirt shines at a flat angle.
      if (grimeAir.x > 0.) lit += grimeAir.x * radiance * (.070 + .55 * pow(1. - saturate(dot(geometryNormal,geometryViewDir)),4.));
    #endif
    lit += grimeEmber;
    #ifdef OPAQUE
      vec3 luma = vec3(.2126,.7152,.0722);
      gl_FragColor.rgb = mix(gl_FragColor.rgb,lit,grimeCover);
      gl_FragColor.a = mix(gl_FragColor.a,1. - dot(sky,luma) / max(dot(sun + sky,luma),1e-4),grimeCover);
    #else
      float whole = grimeCover + gl_FragColor.a * (1. - grimeCover);
      gl_FragColor.rgb = mix(gl_FragColor.rgb * gl_FragColor.a,lit,grimeCover) / max(whole,1e-4);
      gl_FragColor.a = whole;
    #endif
  }
  ${hot}
  #include <tonemapping_fragment>
`
// A lamp shines through it. A sign is printed in the light of the day already.
const veil = (lamp: boolean) => /* glsl */`
  if (grimeLoad.x + grimeLoad.y + grimeLoad.z + grimeAir.w > 0.) {
    layGrime(normalize(grimeFace) * (gl_FrontFacing ? 1. : -1.),1.,1.,${lamp ? '.25' : 'grimeKeep(vMapUv)'},0.);
    gl_FragColor.rgb = mix(gl_FragColor.rgb${lamp ? ' * (1. + .35 * grimeCover)' : ''},grimeColour * grimeFill,${lamp ? 'min(grimeCover * .62,.34)' : 'grimeCover * .9'});
  }
  #include <tonemapping_fragment>
`

// The race number, the maker's badge and the names stay readable, softly.
const keepWrap = /* glsl */`
  float grimeKeep(vec2 uv) {
    vec2 ink = vec2(uv.x,1. - uv.y) * vec2(2048.,1024.);
    vec2 row = min(abs(ink.y - vec2(174.,316.)),abs(ink.y - vec2(558.,700.)));
    vec2 inset = max(abs(ink.x - vec2(623.,740.)) / vec2(126.,181.),row / vec2(108.,19.));
    return 1. - smoothstep(.82,1.5,min(inset.x,inset.y));
  }
`
// The rear wiper has kept its own fan of the glass clean, all but a line at either end.
const wipedFan = /* glsl */`
  uniform vec4 wipedAt, wipedBlade;
  uniform float wipedArc;
  float grimeWiped() {
    vec3 delta = grimeAt - wipedAt.xyz;
    vec2 p = vec2(-delta.x,dot(delta.yz,wipedBlade.xy));
    float far = length(p);
    if (grimeAt.z < 0. || p.y < -.02 || delta.z < -wipedAt.w || far > wipedAt.w + .02) return 0.;
    float angle = atan(p.y,p.x);
    return smoothstep(wipedBlade.z - .004,wipedBlade.z + .008,far) * (1. - smoothstep(wipedAt.w - .010,wipedAt.w + .002,far))
      * smoothstep(-.01,.03,angle) * (1. - smoothstep(wipedArc - .03,wipedArc + .01,angle));
  }
`
// One mesh for a whole car: its signs are told by their marks (src/grid-detail.ts).
const farSigns = /* glsl */`
  float farKeep = 0.;
  bool farGlass = false;
  #ifdef RIVAL_PANELS
    farGlass = surfaceFinish.z > 1.5 && surfaceFinish.z < 2.5;
  #endif
  #ifdef USE_MAP
    if (signalKind > .5 && signalKind < 1.5) farKeep = .55;
    #ifdef RIVAL_PANELS
      else if (signalKind < .5 && surfaceFinish.z < 1.5 && vMapUv.x >= 0.) farKeep = grimeKeep(vMapUv);
    #elif !defined(FIELD_TRACTOR)
      else if (signalKind < .5 && vMapUv.x >= 0.) farKeep = grimeKeep(vMapUv);
    #endif
  #endif
`
// The number on the mudguard of a tractor stands half a radian behind the top of the wheel (src/tractor-guards.ts).
const keepGuard = /* glsl */`
  float grimeKeep(vec2 uv) {
    vec2 spot = abs(vec2((abs(uv.x - .5) - .252) / .185,(atan(grimeAt.z - grimeAxles.y,grimeAt.y - grimeAxles.z) - .501) / .25));
    return 1. - smoothstep(.80,1.25,max(spot.x,spot.y));
  }
`
const keepPrint = /* glsl */`
  float grimeKeep(vec2 uv) { return .30; }
`

export type GrimeKind = 'panel' | 'lens' | 'wrap' | 'guard' | 'glass' | 'lamp' | 'print' | 'far'

/** Where a rear wiper turns and how far it reaches (src/rear-wiper.ts). */
export interface WipedFan { spindle: T.Vector4, blade: T.Vector4, arc: number }

export function layDirt(material: T.Material, uniforms: GrimeUniforms, kind: GrimeKind, frame: T.Matrix4, relief: boolean, fan?: WipedFan) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey(), baked = key.includes('-baked')
  const lit = material instanceof T.MeshStandardMaterial, wrap = (kind === 'wrap' || kind === 'guard') && lit && !!material.map
  material.customProgramCacheKey = () => key + '-grime-' + kind + (wrap ? '-sign' : '') + (relief ? '-relief' : '') + (fan ? '-fan' : '')
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms, { grimeFrame: { value: frame } },
      fan && { wipedAt: { value: fan.spindle }, wipedBlade: { value: fan.blade }, wipedArc: { value: fan.arc } })
    shader.vertexShader = vertexHeader + shader.vertexShader.replace('#include <begin_vertex>', vertexPlace)
    let fragment = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + '#define GRIME_LAYER\n' + (relief ? '#define GRIME_RELIEF\n' : '') + (kind === 'far' ? '#define GRIME_FAR\n' : '') + header
      + (kind === 'print' ? keepPrint : wrap && kind === 'guard' ? keepGuard : wrap || kind === 'far' ? keepWrap : '') + (fan ? wipedFan : ''))
    if (lit) {
      const open = baked ? 'openSky' : '1.'
      const far = kind === 'far', glass = far ? 'farGlass' : 'true'
      const keep = wrap ? 'grimeKeep(vMapUv)' : kind === 'glass' ? '.18' : kind === 'lens' ? '.60' : far ? 'farKeep' : '0.'
      fragment = fragment.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (far ? farSigns : '') + lay({ open, keep, wiped: fan ? '(' + glass + ' ? grimeWiped() : 0.)' : '0.' }))
        .replace('#include <lights_physical_fragment>', floor_).replace('#include <tonemapping_fragment>', cover(open, kind === 'panel' || wrap || far ? hotPaint(far ? 'farGlass' : 'false') : ''))
    } else fragment = fragment.replace('#include <tonemapping_fragment>', veil(kind !== 'print'))
    shader.fragmentShader = fragment
  }
  material.needsUpdate = true
}
