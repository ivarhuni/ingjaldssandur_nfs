import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { aloft } from './aloft'
import { FireClouds } from './fire-cloud'
import { glowGLSL, glowUniforms } from './glow-lights'
import { Grains } from './grains'
import { GroundMap, groundCells, groundSize } from './ground-map'
import { drawFirst, drawLate, laidSmoke, lateUniforms } from './late-light'
import type { Track } from './types'
import { volumes, volumeSky } from './volume-atlas'

// The air round the cars, as something that moves. Dust, powder snow and smoke
// near the ground are not sprites here but a sheet of air seen from above: how
// much hangs over every spot, how high it reaches, which way it goes. Wheels
// throw into it, cars push it aside and drag it along, a blast sends a ring
// through it, the wind has the rest. The lens then looks through that sheet with
// real depth: the sun comes in from its side, the near billow shades the far
// one, and the road below lies in its shadow.
//
// The sheet rolls along with the car. A place keeps its cell while it is inside,
// so what hangs there stays there. One sheet for every lens; both take the same
// throws, and time passes only in step().

const cells = 512, cell = groundSize / cells
/** Seconds the dust, snow or mist hangs before a third of it is left. */
export const hangs = { dust: 4.6, snow: 3.4, mist: 1.3 } as const
export type AirKind = keyof typeof hangs
/** Throws a frame can hold. The grid of twelve uses about three hundred. */
const throws = 900, floats = 12
/** Grains the ring holds: about five seconds of a grid of twelve. */
const grainRoom = 24576
/** Frames that may wait for a lens to be drawn: a tab in the background, a film that skips. */
const waiting = 96
type Frame = { seconds: number, list: Float32Array, count: number }
/** Forms of a throw. */
const Form = { Ball: 0, Car: 1, Ring: 2 } as const

const vertexShader = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'

// Everything the frame throws in, gathered in two sheets: how much comes in and
// how hard the air is pushed.
const throwVertex = /* glsl */`
  in vec4 place, push, load;
  uniform float size;
  out vec2 off;
  flat out vec4 form, motion, brings;
  void main() {
    float reach = place.w < .5 ? place.z*2.3 : place.w < 1.5 ? load.x + 7.5 : place.z + load.w*2.2;
    off = position.xy*reach;
    form = place;
    motion = push;
    brings = load;
    gl_Position = vec4((place.xy + off/size)*2. - 1.,0.,1.);
  }
`
const throwFragment = /* glsl */`
  in vec2 off;
  flat in vec4 form, motion, brings;
  uniform float dt;
  layout(location=0) out vec4 come;  // how much dust, push along x and z, how firm the push is
  layout(location=1) out vec4 bring; // its height, push upwards, how much is swept away, its soot
  void main() {
    if (form.w < .5) {
      float w = exp(-dot(off,off)/(form.z*form.z));
      float m = brings.x*w, firm = motion.w*w;
      come = vec4(m,firm*motion.xy,firm);
      bring = vec4(m*brings.y,firm*motion.z,brings.w*w,m*brings.z);
    } else if (form.w < 1.5) {
      // A car: it carries the air inside its own outline, throws it to the
      // sides at the nose and draws it along behind.
      float speed = length(motion.xy), fast = min(speed/40.,1.2);
      vec2 ahead = motion.xy/max(speed,.01), right = vec2(-ahead.y,ahead.x);
      float along = dot(off,ahead), side = dot(off,right), out_ = side < 0. ? -1. : 1., s = abs(side), W = form.z, L = brings.x;
      float body = (1. - smoothstep(W - .15,W + .35,s))*(1. - smoothstep(L - .2,L + .5,abs(along)));
      float nose = smoothstep(L - 1.5,L - .3,along)*(1. - smoothstep(L + .3,L + 1.6,along))*(1. - smoothstep(W + .3,W + 1.5,s));
      float flank = smoothstep(W - .1,W + .25,s)*(1. - smoothstep(W + .5,W + 1.5,s))*(1. - smoothstep(L - .4,L + .4,abs(along)));
      float behind = -along - L;
      float wide = W*(1. + .10*max(behind,0.));
      float wake = step(0.,behind)*exp(-behind/3.6)*(1. - smoothstep(wide*.6,wide*1.35,s));
      float firm = min(1.,body + .55*nose + .35*flank + .7*wake)*min(1.,speed*.25);
      vec2 way = motion.xy*(.85*body + .10*nose + .16*flank + .46*wake)
        + right*out_*speed*(.22*nose + .09*flank - .07*wake*smoothstep(0.,wide,s));
      float up = fast*(.6*nose + 2.1*wake);
      come = vec4(0.,way/max(body + nose + flank + wake,.2)*firm,firm);
      bring = vec4(0.,up*firm,(1. - exp(-dt*fast*(11.*body + 4.*wake*exp(-behind*.8)))),0.);
    } else {
      // The front of a blast. It sweeps its inside clean and piles up what it meets.
      float d = length(off), w = exp(-pow((d - form.z)/brings.w,2.));
      vec2 way = off/max(d,.05)*motion.x;
      float firm = motion.w*w;
      come = vec4(brings.x*w,firm*way,firm);
      bring = vec4(brings.x*w*brings.y,firm*motion.z,(1. - smoothstep(form.z - brings.w*1.6,form.z - brings.w*.2,d))*motion.y,brings.x*w*brings.z);
    }
  }
`

const stepShader = /* glsl */`
  layout(location=0) out vec4 lies;  // how much hangs over this spot, how high, how far it has come
  layout(location=1) out vec4 moves; // which way it goes: x, z, upwards; soot
  uniform sampler2D lay, move, come, bring;
  uniform highp sampler3D noise;
  uniform ivec4 corners; // of the sheet now and before
  uniform vec4 pace;     // seconds of this step, metres across, one over how long it hangs, the clock
  uniform vec2 wind;
  const int N = ${cells};
  void main() {
    ivec2 t = ivec2(gl_FragCoord.xy), at = corners.xy + (((t - corners.xy) % N) + N) % N;
    float dt = pace.x;
    vec2 here = (vec2(at) + .5)*(pace.y/float(N));
    bool old = all(greaterThanEqual(at,corners.zw)) && all(lessThan(at,corners.zw + N));
    vec4 a = vec4(0.,.3,0.,0.), b = vec4(wind,0.,0.);
    if (old) {
      vec4 now = texelFetch(move,t,0);
      // Small eddies ride on the large motion. They tear it into tongues.
      vec2 rel = now.xy - wind;
      vec3 q = vec3(here*.085,pace.w*.045);
      vec2 eddy = vec2(textureLod(noise,q,0.).g,textureLod(noise,q.yxz + .37,0.).g) - .5;
      vec2 fine = vec2(textureLod(noise,q*vec3(3.1,3.1,2.) + .13,0.).g,textureLod(noise,q.yxz*vec3(3.1,3.1,2.) + .71,0.).g) - .5;
      vec2 v = now.xy + (eddy*2.6 + fine*1.3)*(.35 + .42*min(length(rel),8.));
      vec2 back = (here - v*dt)/pace.y;
      a = textureLod(lay,back,0.);
      b = textureLod(move,back,0.);
      a.zw += v*dt;
    }
    vec4 e = texelFetch(come,t,0), f = texelFetch(bring,t,0);
    // Coarse dust falls out first, and what is thin soon cannot be seen.
    // A thick cloud thins out fast, as it grows and rains stones; a haze hangs.
    float m = max(0.,a.x*exp(-dt*(pace.z*(1. + .8*exp(-a.x*9.)) + 2.1*a.x)) - dt*.004)*(1. - min(1.,f.z));
    float sum = m + e.x, share = m/max(sum,1e-5);
    float h = sum > 1e-4 ? mix(f.x/max(e.x,1e-5),a.y,share) : a.y;
    if (e.x < 1e-5) h = a.y;
    a.zw *= share;
    float soot = sum > 1e-4 ? (m*b.w + f.w)/sum : 0.;
    vec3 v = b.xyz;
    if (e.w > 1e-4) v = mix(v,vec3(e.yz,f.y)/e.w,min(e.w,1.));
    v.xy = wind + (v.xy - wind)*exp(-dt*1.7);
    v.z *= exp(-dt*1.75);
    h = clamp(h + (v.z + .10)*dt,.12,5.5);
    lies = vec4(min(sum,1.5),h,a.zw);
    moves = vec4(v,soot);
  }
`

// How much sun is left at the foot, at a third and near the top of the dust over
// every spot: a walk towards the sun over the sheet itself.
const shadeShader = /* glsl */`
  layout(location=0) out vec4 left_;
  uniform sampler2D lay;
  uniform vec3 volumeSun;
  uniform float size;
  void main() {
    vec2 uv = gl_FragCoord.xy/vec2(textureSize(lay,0))*2.;
    vec4 a = textureLod(lay,uv,0.);
    float flat_ = max(length(volumeSun.xz),.05), climb = max(volumeSun.y,.05)/flat_;
    vec2 way = volumeSun.xz/flat_;
    float reach = min(5./climb,26.);
    vec3 from = vec3(.0,.35,.8)*a.y, sum = vec3(0.);
    float last = 0.;
    const int steps = 14;
    for (int i=0;i<steps;i++) {
      float k = (float(i) + .5)/float(steps), d = reach*k*k + .1, l = (d - last)*sqrt(1. + climb*climb);
      last = d;
      vec4 s = textureLod(lay,uv + way*d/size,min(3.,k*3.));
      vec3 y = (from + d*climb)/max(s.y,.15);
      sum += s.x/max(s.y,.15)*(1. - smoothstep(vec3(.55),vec3(1.2),y))*l;
    }
    left_ = vec4(exp(-sum*2.4)*.9 + .1*exp(-sum*.3),1.);
  }
`

const marchShader = /* glsl */`
  layout(location=0) out vec4 smoke;
  uniform highp sampler2D distances, ground;
  uniform sampler2D lay, move, shade;
  uniform highp sampler3D noise;
  uniform vec4 box, divide, own, middle;   // our part of the picture; the line between two lenses; our car; middle of the sheet, metres across
  uniform vec4 slope;                       // pixel to slope
  uniform mat4 lens;
  uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround, pigment, sootPigment, sunny, shady;
  uniform float clock;
  uniform vec3 gaze; // where the road goes out of sight in this picture, and whether anybody drives
  ${glowGLSL}
  const int STEPS = 30;
  float hg(float c, float g) { return (1. - g*g)/pow(1. + g*g - 2.*g*c,1.5); }
  void main() {
    smoke = vec4(0.);
    ivec2 half_ = ivec2(gl_FragCoord.xy)*2;
    if ((dot(vec2(half_*2) + 1.,divide.xy) + divide.z)*divide.w < 0.) return;
    float wall = texelFetch(distances,min(half_,textureSize(distances,0) - 1),0).r;
    vec2 q = (gl_FragCoord.xy - box.xy)/box.zw*2. - 1.;
    vec3 eye = lens[3].xyz, ray = mat3(lens)*vec3(q*slope.xy + slope.zw,-1.);
    float size = middle.z, flat_ = length(ray.xz), long_ = length(ray);
    // Where the sheet ends in this direction.
    vec2 rel = eye.xz - middle.xy;
    vec2 way = mix(vec2(-1.),vec2(1.),step(0.,ray.xz)), toEdge = max((way*size*.485 - rel)/(ray.xz + way*1e-5),0.);
    float far = min(min(toEdge.x,toEdge.y),wall), near = 1.3;
    if (far <= near) return;
    // Look once along the way for where there is anything at all.
    float first = 1e5, last = 0., top = -1e5;
    const int LOOK = 18;
    // The samples follow a geometric progression. Its ratio is constant
    // down the ray. Keep the end fixed on the surface despite rounding.
    float scanStep = log2(far/near)/float(LOOK), scan = exp2(scanStep), before = near;
    // A geometric step grows by the same number of mip levels each
    // time. The old .35 m floor already clamped to level zero.
    float scanLevel = log2(max(1e-8, near*(scan - 1.)*flat_*2.9)) - .6;
    for (int i=1;i<=LOOK;i++) {
      float d = i == LOOK ? far : before*scan, mid = .5*(d + before);
      vec3 p = eye + ray*mid;
      vec2 uv = p.xz/size;
      vec4 a = textureLod(lay,uv,clamp(scanLevel + float(i - 1)*scanStep,0.,5.));
      if (a.x > .0035) {
        float g = textureLod(ground,uv,0.).r, lowest = min(eye.y + ray.y*d,eye.y + ray.y*before);
        if (lowest < g + a.y*1.5 + .5) { first = min(first,before); last = max(last,d); top = max(top,g + a.y*1.45 + .12); }
      }
      before = d;
    }
    if (last <= 0.) return;
    // Then only from where the sight goes in under its top, or to where it comes out.
    // A step in clear air is a step the dust lacks, and that shows as a weave.
    float through = (top - eye.y)/(abs(ray.y) < 1e-4 ? 1e-4 : ray.y);
    if (eye.y > top) { if (ray.y >= 0.) return; first = max(first,through); }
    else if (ray.y > 0.) last = min(last,through);
    first = max(first,near);
    last = max(last,first*1.04);
    int order = (half_.x/2 & 3) | ((half_.y/2 & 3) << 2);
    const float bayer[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
    float jitter = (bayer[order] + .5)/16.;
    vec3 sun = normalize(volumeSun);
    float c = dot(ray/long_,sun);
    // Dust sends most of the light on. Against the sun a plume glows.
    float phase = min(.46*hg(c,.62) + .54*hg(c,-.12),2.7);
    float left = 1., span = log2(last/first)/float(STEPS);
    float stride = exp2(span), phaseStep = exp2(span*jitter);
    float footprint = max(1e-8, first*(stride - 1.)*flat_);
    float layLevel = log2(footprint*2.9) - 1.6, noiseLevel = log2(footprint*8.);
    float car = own.w > 0. ? 1. - smoothstep(.30,1.05,length((vec2(half_) + .5 - own.xy)*own.z*vec2(1.,1.25))) : 0.;
    // Fewer steps than this draw a weave into it (measured against 120 of them).
    vec3 light = vec3(0.), here = vec3(0.);
    bool known = false;
    before = first;
    for (int i=0;i<STEPS;i++) {
      float d = before*phaseStep, next = i == STEPS - 1 ? last : before*stride, len = (next - before)*long_;
      vec3 p = eye + ray*d;
      vec2 uv = p.xz/size;
      float lod = clamp(layLevel + float(i)*span,0.,4.);
      before = next;
      vec4 a = textureLod(lay,uv,lod);
      if (a.x < .003) continue;
      float g = textureLod(ground,uv,0.).r, h = max(a.y,.12), y = (p.y - g)/h;
      if (y > 1.45 || y < -.6) continue;
      y = max(y,0.);
      // It is made of billows. They were born where the wheel threw them and go
      // where the air goes, so the pattern travels with them.
      vec3 n = vec3(p.x - a.z,(p.y - g)*.9 - clock*.10,p.z - a.w);
      float coarse = noiseLevel + float(i)*span;
      vec3 q1 = n*.21, q2 = n*.63 + .31;
      float big = textureLod(noise,q1,clamp(coarse - 1.2,0.,5.)).b, small = textureLod(noise,q2,clamp(coarse + .4,0.,6.)).b;
      float body = .60*big + .40*small;
      // Whole at its foot, torn at the top, and full of holes once it is thin.
      float rim = mix(.25,.66,smoothstep(.0,1.2,y)) + .24*(1. - smoothstep(.0,.20,a.x));
      float dense = smoothstep(rim - .08,rim + .20,body);
      if (dense < .004) continue;
      dense *= a.x/h*1.9*(1. - .55*y);
      // Out of the way close to the lens, in front of our own car, and thinner over the lane ahead.
      float ours = car*(1. - smoothstep(-.6,.6,d - own.w));
      dense *= smoothstep(1.2,3.6,d)*(1. - .70*ours);
      float stop = 1. - exp(-dense*len);
      // A step that adds next to nothing takes the light of the one before. Leaving
      // out more than that, say every second one, draws a weave into the dust.
      if (!known || left*stop > .012) {
      known = true;
      // The next billow towards the sun stands in its light.
      float ahead = .60*textureLod(noise,q1 + sun*.060,clamp(coarse - 1.2,0.,5.)).b + .40*textureLod(noise,q2 + sun*.10,clamp(coarse + .4,0.,6.)).b;
      float lit = mix(.08,1.,smoothstep(.22,.98,.56 + 3.0*(body - ahead)));
      vec3 s = textureLod(shade,uv,0.).rgb;
      float open = y < .35 ? mix(s.x,s.y,y/.35) : mix(s.y,s.z,min(1.,(y - .35)/.45));
      vec4 b = textureLod(move,uv,lod);
      vec3 stuff = mix(pigment,sootPigment,clamp(b.w,0.,1.));
      // The sun side in the colour of the sun, the rest in that of the sky.
      here = stuff*(volumeKey*sunny*(phase*open*lit) + volumeDome*shady*((.57 + .68*min(y,1.))*mix(.78,1.,lit)) + volumeGround*.42*(1. - min(y,1.)));
      if (glowCount > 0) {
        // A fire lights the dust round it. Close to the lens the same light would
        // turn the whole road into one bright sheet, so there it takes less of it.
        // And dust stays dust: the red of a lamp or the pink of a drift is seen in
        // the flame itself, and behind the car only as a breath of it.
        vec3 fire = glowing(p);
        fire = mix(vec3(dot(fire,vec3(.35,.50,.15))),fire,.42);
        float most = .28 + .05*d;
        here += stuff*fire*(most/(most + max(fire.r,max(fire.g,fire.b))))*(.55 + .45*lit);
      }
      }
      light += left*stop*here;
      left *= 1. - stop;
      if (left < .03) break;
    }
    float cover = 1. - left;
    // The road and whatever stands low on it lie in the shade of the dust.
    if (wall < 1e4) {
      vec3 p = eye + ray*wall;
      vec2 uv = p.xz/size;
      if (all(lessThan(abs(p.xz - middle.xy),vec2(size*.48)))) {
        float up = p.y - textureLod(ground,uv,0.).r;
        vec3 s = textureLod(shade,uv,1.).rgb;
        float shut = (1. - mix(s.x,s.z,clamp(up/1.6,0.,1.)))*(1. - smoothstep(1.2,2.6,up))*smoothstep(.02,.25,volumeSun.y)*.5;
        cover = 1. - left*(1. - shut);
      }
    }
    // Whoever drives can always see through it.
    // Nothing hangs before the next two seconds of the road.
    float side = abs(q.x*slope.x + slope.z), corridor = 1. - smoothstep(.05,.30,side), key = gaze.z*(1. - smoothstep(.70,1.75,length((q - gaze.xy)/vec2(.32,.25))));
    float most = mix(mix(.88,.66,corridor),.15,key);
    float keep = most*(1. - exp(-cover*1.55/most))/(1. - exp(-1.55/most));
    keep = min(keep,cover);
    smoke = vec4(light*(keep/max(cover,1e-4)),keep);
  }
`

// The walk starts at one of sixteen places, in a pattern that repeats every four
// pixels, so the mean over four by four is exact and nothing grainy is left.
const smoothShader = /* glsl */`
  layout(location=0) out vec4 smoke;
  uniform highp sampler2D distances;
  uniform sampler2D raw;
  // One over the distance runs evenly over anything flat, however steeply it
  // falls away from the lens. So a road counts as one thing and keeps its even
  // mean, and only a true edge parts what lies on its two sides.
  float close(ivec2 c) { return 1./min(texelFetch(distances,clamp(c*2,ivec2(0),textureSize(distances,0) - 1),0).r,400.); }
  float slant(float a, float b, float c) { return abs(b - a) < abs(c - b) ? b - a : c - b; }
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(raw,0) - 1;
    // Most of a picture has nothing hanging in it. A look between four pixels sees them all, so four looks see the sixteen.
    vec2 one = 1./vec2(hi + 1), at = vec2(p)*one;
    smoke = vec4(0.);
    if (textureLod(raw,at - one,0.).a + textureLod(raw,at + one,0.).a + textureLod(raw,at + vec2(one.x,-one.y),0.).a + textureLod(raw,at + vec2(-one.x,one.y),0.).a == 0.) return;
    float z = close(p);
    vec2 g = vec2(slant(close(p - ivec2(1,0)),z,close(p + ivec2(1,0))),slant(close(p - ivec2(0,1)),z,close(p + ivec2(0,1))));
    vec4 sum = vec4(0.);
    float all_ = 0.;
    for (int y=-2;y<2;y++) for (int x=-2;x<2;x++) {
      ivec2 c = clamp(p + ivec2(x,y),ivec2(0),hi);
      float w = 1. - smoothstep(.06,.22,abs(close(c) - z - dot(g,vec2(x,y)))/z) + 1e-4;
      sum += texelFetch(raw,c,0)*w;
      all_ += w;
    }
    smoke = sum/all_;
  }
`

const layShader = /* glsl */`
  uniform highp sampler2D distances;
  uniform sampler2D volume;
  void main() {
    // The same here: one look between the four nearest says whether there is anything.
    if (textureLod(volume,gl_FragCoord.xy*.5/vec2(textureSize(volume,0)),0.).a == 0.) discard;
    vec2 at = gl_FragCoord.xy*.5 - .5;
    ivec2 q = ivec2(floor(at)), hi = textureSize(volume,0) - 1, far = textureSize(distances,0) - 1;
    vec2 f = at - vec2(q);
    float z = 1./min(texelFetch(distances,ivec2(gl_FragCoord.xy),0).r,400.), mean = 0.;
    vec4 near_, part, sum = vec4(0.);
    for (int i=0;i<4;i++) {
      ivec2 o = ivec2(i & 1,i >> 1), c = clamp(q + o,ivec2(0),hi);
      part[i] = (o.x == 1 ? f.x : 1. - f.x)*(o.y == 1 ? f.y : 1. - f.y);
      near_[i] = 1./min(texelFetch(distances,min(c*2,far),0).r,400.);
      mean += near_[i]*part[i];
    }
    // On anything flat the four agree with what lies here, and it is a plain blend. At an edge the wrong side is left out.
    float edge = smoothstep(.04,.14,abs(mean - z)/z), all_ = 0.;
    for (int i=0;i<4;i++) {
      float w = part[i]*mix(1.,1./(1. + 60.*abs(near_[i] - z)/z),edge) + 1e-4;
      sum += texelFetch(volume,clamp(q + ivec2(i & 1,i >> 1),ivec2(0),hi),0)*w;
      all_ += w;
    }
    gl_FragColor = sum/all_;
    if (gl_FragColor.a < .002) discard;
  }
`

const sheet = (n: number, count: number, name: string, mips = false) => {
  const target = new T.WebGLRenderTarget(n, n, { count, type: T.HalfFloatType, depthBuffer: false, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping,
    minFilter: mips ? T.LinearMipMapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: mips })
  target.textures.forEach((t, i) => { t.name = `${name} ${i}` })
  return target
}
const quad = (name: string, fragmentShader: string, uniforms: Record<string, T.IUniform>) => new FullScreenQuad(new T.ShaderMaterial({ name: 'Air | ' + name, glslVersion: T.GLSL3,
  vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending }))

/** The same over what is there already. */
const over = (name: string, fragmentShader: string, uniforms: Record<string, T.IUniform>) => {
  const q = quad(name, fragmentShader, uniforms)
  Object.assign(q.material, laidSmoke)
  return q
}

/** The sheet of one lens. */
class Sheet {
  readonly ground: GroundMap
  now = sheet(cells, 2, 'Air', true)
  before = sheet(cells, 2, 'Air', true)
  readonly shade = sheet(cells / 2, 1, 'Sun through the dust')
  readonly corner = { x: 0, z: 0 }
  readonly was = { x: 0, z: 0 }
  readonly eye = new T.Vector3()
  seconds = -1
  fresh = true
  constructor(track: Track) { this.ground = new GroundMap(track) }
  dispose() {
    this.ground.dispose()
    for (const t of [this.now, this.before, this.shade]) t.dispose()
  }
}

const bearing = new T.Vector3()

export class AirField {
  readonly root = new T.Group()
  private readonly sheets: Sheet[] = []
  private readonly frames: Frame[] = []
  private frame = -1
  private readonly buffer = new T.InstancedInterleavedBuffer(new Float32Array(throws * floats), floats)
  private readonly thrown: T.WebGLRenderTarget
  private readonly throwing: { scene: T.Scene, mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>, camera: T.Camera }
  private readonly step_: FullScreenQuad
  private readonly shade_: FullScreenQuad
  private readonly march: FullScreenQuad
  private readonly smooth: FullScreenQuad
  private readonly laid: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private raw?: T.WebGLRenderTarget
  private soft?: T.WebGLRenderTarget
  private readonly clock = { value: 0 }
  private readonly lenses = new WeakMap<T.Camera, Sheet>()
  /** The lie of the land round the lens that draws. */
  readonly ground = (camera: T.Camera) => (this.lenses.get(camera) ?? this.sheets[0])?.ground
  /** What is solid in it: gravel, clods, grass, snow, splinters. */
  readonly grains: Grains
  /** What burns in it. */
  readonly fires: FireClouds
  /** Where the road of each driver goes out of sight. What hangs before it stays thin. */
  readonly ahead = [new T.Vector3(), new T.Vector3()] as const
  /** Metres a second the wind has this dust. */
  readonly wind = new T.Vector2(-1.25, -.53)

  constructor(private readonly track: Track, kind: AirKind, pigment: T.ColorRepresentation, soot: T.ColorRepresentation = 0x2a2622) {
    this.root.name = 'Air'
    this.grains = new Grains(grainRoom, this.ground, this.clock, this.wind)
    this.root.add(this.grains.mesh)
    this.fires = new FireClouds(this.wind)
    aloft.air = this
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.thrown = new T.WebGLRenderTarget(cells, cells, { count: 2, type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter })
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    ;['place', 'push', 'load'].forEach((name, i) => geometry.setAttribute(name, new T.InterleavedBufferAttribute(this.buffer, 4, i * 4)))
    const material = new T.ShaderMaterial({ name: 'Air | what is thrown', glslVersion: T.GLSL3, vertexShader: throwVertex, fragmentShader: throwFragment, uniforms: { size: { value: groundSize }, dt: { value: 0 } },
      depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor })
    const mesh = new T.Mesh(geometry, material), scene = new T.Scene()
    mesh.frustumCulled = false
    scene.add(mesh)
    this.throwing = { scene, mesh, camera: new T.Camera() }
    const none = () => ({ value: null as T.Texture | null }), noise = { value: volumes.noise.texture }
    this.step_ = quad('a step', stepShader, { lay: none(), move: none(), come: { value: this.thrown.textures[0] }, bring: { value: this.thrown.textures[1] }, noise,
      corners: { value: new T.Vector4() }, pace: { value: new T.Vector4(0, groundSize, 1 / hangs[kind], 0) }, wind: { value: this.wind } })
    this.shade_ = quad('sun through it', shadeShader, { lay: none(), size: { value: groundSize }, volumeSun: volumeSky.volumeSun })
    this.march = over('the walk', marchShader, { ...volumeSky, distances: lateUniforms.distances, divide: lateUniforms.divide, own: lateUniforms.own, lay: none(), move: none(), shade: none(), ground: none(), noise,
      box: { value: new T.Vector4() }, middle: { value: new T.Vector4() }, slope: { value: new T.Vector4() }, lens: { value: new T.Matrix4() }, clock: { value: 0 },
      gaze: { value: new T.Vector3() }, ...glowUniforms, pigment: { value: new T.Color(pigment) }, sootPigment: { value: new T.Color(soot) },
      // Snow scatters blue deep inside and takes the yellow out of the sun; dust leaves both as they are.
      sunny: { value: kind === 'snow' ? new T.Vector3(.84, .96, 1.24) : new T.Vector3(1, 1, 1) }, shady: { value: kind === 'snow' ? new T.Vector3(.86, 1.02, 1.30) : kind === 'mist' ? new T.Vector3(.97, 1, 1.04) : new T.Vector3(1.10, 1, 1.12) } })
    this.smooth = quad('evened', smoothShader, { distances: lateUniforms.distances, raw: none() })
    const triangle = new T.BufferGeometry()
    triangle.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.laid = new T.Mesh(triangle, new T.ShaderMaterial({ ...laidSmoke, name: 'Air', vertexShader, fragmentShader: layShader, depthTest: false, uniforms: { distances: lateUniforms.distances, volume: none() } }))
    this.laid.name = 'Air | dust and snow'
    this.laid.frustumCulled = false
    drawLate(this.laid, 'smoke', 'dust')
    drawFirst(this.laid, (r, camera, box, seat) => this.look(r, camera, box, seat))
    this.root.add(this.laid)
    triangle.addEventListener('dispose', () => this.release())
  }

  private add(form: number, x: number, z: number, size: number, a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) {
    const frame = this.frames[this.frame]
    if (!frame || frame.count === throws) return
    if ((frame.count + 1) * floats > frame.list.length) {
      const more = new Float32Array(Math.min(throws * floats, frame.list.length * 2))
      more.set(frame.list)
      frame.list = more
    }
    const { list } = frame
    let o = frame.count++ * floats
    list[o++] = x; list[o++] = z; list[o++] = size; list[o++] = form
    list[o++] = a; list[o++] = b; list[o++] = c; list[o++] = d
    list[o++] = e; list[o++] = f; list[o++] = g; list[o] = h
  }
  /** Dust at a spot: how it moves, how much hangs over it, how high it reaches, how much of it is soot. */
  puff(x: number, z: number, radius: number, vx: number, vz: number, rise: number, firm: number, amount: number, height: number, soot = 0) {
    this.add(Form.Ball, x, z, Math.max(radius, cell * 1.3), vx, vz, rise, firm, amount, height, soot, 0)
  }
  /** A car on its way through. */
  car(x: number, z: number, halfWidth: number, halfLength: number, vx: number, vz: number) {
    if (vx * vx + vz * vz > 1) this.add(Form.Car, x, z, halfWidth, vx, vz, 0, 1, halfLength, 0, 0, 0)
  }
  /** The front of a blast, so far out and so thick, moving so fast. sweep is the share of the dust inside that goes in this step. */
  ring(x: number, z: number, radius: number, thick: number, speed: number, rise: number, firm: number, sweep: number, amount: number, height: number, soot = 0) {
    this.add(Form.Ring, x, z, radius, speed, sweep, rise, firm, amount, height, soot, thick)
  }

  /** Seconds of the whole effect. Set by whoever throws. */
  get seconds() { return this.clock.value }
  /** How close a place is to a lens: 1 beside it, nothing at a hundred metres. */
  near(x: number, z: number) {
    let near = 0
    for (const s of this.sheets) if (!s.fresh) near = Math.max(near, 1 - (Math.hypot(x - s.eye.x, z - s.eye.z) - 22) / 78)
    return Math.min(1, Math.max(0, near))
  }

  /** A new frame. What was thrown before stays until each lens has taken it in. */
  begin(seconds: number) {
    this.clock.value = seconds
    this.frame = (this.frame + 1) % waiting
    const frame = this.frames[this.frame] ??= { seconds, list: new Float32Array(64 * floats), count: 0 }
    frame.seconds = seconds
    frame.count = 0
  }
  reset() {
    this.frames.length = 0
    this.frame = -1
    this.clock.value = 0
    this.grains.reset()
    this.fires.clear()
    for (const s of this.sheets) { s.fresh = true; s.seconds = -1 }
  }

  /** What is thrown into this lens's square, with a copy on the far side of a seam. */
  private gather(s: Sheet, { list, count }: Frame, first: boolean) {
    const { buffer } = this, out = buffer.array as Float32Array, half = groundSize / 2
    const mx = s.corner.x * cell + half, mz = s.corner.z * cell + half
    let n = 0
    for (let i = 0; i < count; i++) {
      const o = i * floats, form = list[o + 3], x = list[o], z = list[o + 1]
      const reach = form === Form.Ball ? list[o + 2] * 2.3 : form === Form.Car ? list[o + 8] + 7.5 : list[o + 2] + list[o + 11] * 2.2
      if (Math.abs(x - mx) > half - 1 || Math.abs(z - mz) > half - 1) continue
      const u = x / groundSize - Math.floor(x / groundSize), v = z / groundSize - Math.floor(z / groundSize), k = reach / groundSize
      const su = u < k ? 1 : u > 1 - k ? -1 : 0, sv = v < k ? 1 : v > 1 - k ? -1 : 0
      for (let a = 0; a < (su ? 2 : 1); a++) for (let b = 0; b < (sv ? 2 : 1); b++) {
        if (n === throws) break
        const w = n++ * floats
        for (let c = 2; c < floats; c++) out[w + c] = list[o + c]
        out[w] = u + a * su
        out[w + 1] = v + b * sv
      }
    }
    // The first time, behind the loading screen, one of no size: so its program is there before the start.
    if (first && !n) {
      out.fill(0, 0, floats)
      n = 1
    }
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, n * floats)
    buffer.needsUpdate = true
    this.throwing.mesh.geometry.instanceCount = n
    return n
  }

  /** Let time pass for one lens. Call before its picture, never while drawing. */
  step(r: T.WebGLRenderer, camera: T.PerspectiveCamera, seat: 0 | 1 = 0) {
    camera.updateMatrixWorld()
    const s = this.sheets[seat] ??= new Sheet(this.track), e = camera.matrixWorld.elements
    // Most of the square lies ahead.
    bearing.set(-e[8], 0, -e[10]).normalize()
    s.eye.set(e[12], e[13], e[14])
    this.lenses.set(camera, s)
    // Everything thrown since this lens last looked, oldest first.
    const due: Frame[] = []
    for (let i = 1; i <= waiting; i++) {
      const frame = this.frames[(this.frame + i) % waiting]
      if (frame && frame.seconds > s.seconds) due.push(frame)
    }
    if (s.fresh && !due.length) due.push({ seconds: this.seconds, list: new Float32Array(0), count: 0 })
    // A pause or a photograph: the dust stands where it is, and so does its map of the ground.
    if (!due.length) return
    s.ground.follow(e[12] + bearing.x * groundSize * .34, e[14] + bearing.z * groundSize * .34, s.fresh)
    const target = r.getRenderTarget(), clear = r.autoClear, alpha = r.getClearAlpha()
    r.getClearColor(before)
    r.autoClear = false
    r.setClearColor(0, 0)
    try {
      for (const frame of due) this.pass(r, s, frame)
      ;(this.shade_.material as T.ShaderMaterial).uniforms.lay.value = s.now.textures[0]
      r.setRenderTarget(s.shade)
      this.shade_.render(r)
    } finally {
      r.setRenderTarget(target)
      r.setClearColor(before, alpha)
      r.autoClear = clear
    }
  }

  private pass(r: T.WebGLRenderer, s: Sheet, frame: Frame) {
    const first = s.fresh, dt = first ? 1 / 60 : Math.min(.05, frame.seconds - s.seconds)
    s.was.x = s.corner.x
    s.was.z = s.corner.z
    s.corner.x = s.ground.corner.x * (cells / groundCells)
    s.corner.z = s.ground.corner.z * (cells / groundCells)
    s.seconds = frame.seconds
    s.fresh = false
    const n = this.gather(s, frame, first)
    this.throwing.mesh.material.uniforms.dt.value = dt
    r.setRenderTarget(this.thrown)
    r.clear(true, false, false)
    if (n) r.render(this.throwing.scene, this.throwing.camera)
    const u = (this.step_.material as T.ShaderMaterial).uniforms
    u.lay.value = s.now.textures[0]
    u.move.value = s.now.textures[1]
    // A sheet that was elsewhere, or nowhere, starts with clean air.
    u.corners.value.set(s.corner.x, s.corner.z, first ? s.corner.x + cells * 4 : s.was.x, first ? s.corner.z + cells * 4 : s.was.z)
    u.pace.value.x = dt
    u.pace.value.w = frame.seconds
    r.setRenderTarget(s.before)
    this.step_.render(r)
    const swap = s.now
    s.now = s.before
    s.before = swap
  }

  /** The walk through it, at a quarter of the picture's size. */
  private look(r: T.WebGLRenderer, camera: T.PerspectiveCamera, box: T.Vector4, seat: 0 | 1) {
    const s = this.sheets[seat], { distances } = lateUniforms
    if (!s || !distances.value) return
    const { width, height } = distances.value.image as { width: number, height: number }, w = Math.ceil(width / 2), h = Math.ceil(height / 2)
    if (this.raw?.width !== w || this.raw.height !== h) {
      this.raw?.dispose()
      this.soft?.dispose()
      const make = (name: string) => {
        const t = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter })
        t.texture.name = name
        return t
      }
      this.raw = make('Air, walked')
      this.soft = make('Air')
    }
    const { uniforms: u } = this.march.material as T.ShaderMaterial, p = camera.projectionMatrix.elements, clear = r.autoClear
    u.lay.value = s.now.textures[0]
    u.move.value = s.now.textures[1]
    u.shade.value = s.shade.texture
    u.ground.value = s.ground.texture
    u.box.value.copy(box).multiplyScalar(.5)
    u.middle.value.set(s.corner.x * cell + groundSize / 2, s.corner.z * cell + groundSize / 2, groundSize, 0)
    u.slope.value.set(1 / p[0], 1 / p[5], p[8] / p[0], p[9] / p[5])
    u.lens.value.copy(camera.matrixWorld)
    u.clock.value = s.seconds
    gaze.copy(this.ahead[seat]).applyMatrix4(camera.matrixWorldInverse)
    const driven = lateUniforms.own.value.w > 0 && gaze.z < -8
    gaze.applyMatrix4(camera.projectionMatrix)
    u.gaze.value.set(T.MathUtils.clamp(gaze.x, -.8, .8), T.MathUtils.clamp(gaze.y, -.4, .8), driven ? 1 - .8 * this.fires.fresh(seat) : 0)
    r.autoClear = false
    try {
      for (const [target, pass] of [[this.raw!, this.march], [this.soft!, this.smooth]] as const) {
        target.viewport.copy(u.box.value).floor()
        target.scissor.copy(target.viewport)
        target.scissorTest = true
        r.setRenderTarget(target)
        if (pass === this.smooth) (pass.material as T.ShaderMaterial).uniforms.raw.value = this.raw!.texture
        else {
          // What burns lies behind the dust of the cars.
          r.getClearColor(before)
          const alpha = r.getClearAlpha()
          r.setClearColor(0, 0)
          r.clear(true, false, false)
          r.setClearColor(before, alpha)
          this.fires.draw(r, camera, seat, u.box.value, u.slope.value, u.gaze.value)
        }
        pass.render(r)
      }
    } finally { r.autoClear = clear }
    this.laid.material.uniforms.volume.value = this.soft!.texture
  }

  private release() {
    for (const s of this.sheets) s.dispose()
    for (const t of [this.thrown, this.raw, this.soft]) t?.dispose()
    this.fires.dispose()
    if (aloft.air === this) delete aloft.air
    for (const q of [this.step_, this.shade_, this.march, this.smooth]) { q.material.dispose(); q.dispose() }
    this.throwing.mesh.geometry.dispose()
    this.throwing.mesh.material.dispose()
    this.grains.mesh.geometry.dispose()
  }
}
const before = new T.Color(), gaze = new T.Vector3()
