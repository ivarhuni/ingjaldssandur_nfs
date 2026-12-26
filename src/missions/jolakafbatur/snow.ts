import type { WebGLProgramParametersWithUniforms } from 'three'
import type { MeshStandardMaterial } from 'three'
import { ridgeGLSL } from '../../snow-skin'

// The snow on the ice of the fjord: the wind ridges of the valley's own snow
// (snow-skin.ts), raked by the same low moon, and what the snowmobile and the
// sledge have pressed into it on their way to the hole. It is worked out for each
// point of the picture, so it is as sharp beside the lens as far away.

/** Where the snowmobile stands beside the first hole. It has come over the ice from behind there, in one long bend. */
export const parked={x:3.35,z:-6.5,yaw:-1.02} as const
/** Out of its tail, and how the way bends: metres aside for a metre squared. */
const tail={x:-Math.sin(parked.yaw),z:Math.cos(parked.yaw)} as const, bends=.0065
/** Metres from the middle of the track, at a place on the ice, and metres behind the machine. */
export function trackAt(x:number,z:number) {
  const dx=x-parked.x, dz=z-parked.z, along=dx*tail.x+dz*tail.z
  return {along,off:dx*tail.z-dz*tail.x+bends*along*along}
}
const f=(n:number)=>n.toFixed(5)

const head=/* glsl */`
  uniform sampler2D bedTile;
  ${ridgeGLSL}
  // One groove: half its floor, its wall, the rim beside it, all in metres.
  float groove(float off, float floor_, float wall, float rim, float deep, float lip) {
    float past = off - floor_ - wall;
    return past > 0. ? lip*(1. - smoothstep(0.,rim,past)) : mix(-deep,lip,smoothstep(-wall,0.,past));
  }
  // What skis, belt and runners have pressed into the snow, in metres.
  float pressedAt(vec2 q) {
    float high = 0.;
    vec2 o = q - vec2(${f(parked.x)},${f(parked.z)});
    float along = dot(o,vec2(${f(tail.x)},${f(tail.z)})), off = o.x*${f(tail.z)} - o.y*${f(tail.x)} + ${f(bends)}*along*along;
    if (along > -.9 && abs(off) < .85) {
      float far = smoothstep(-.9,-.5,along)*(1. - smoothstep(150.,190.,along)), a = abs(off), lump = .8 + .4*texture2D(bedTile,q*.9).r;
      float belt = groove(a,.237,.07,.10,.085 + .010*sin(along*25.),.035*lump), ski = groove(abs(a - .565),.055,.045,.06,.050,.022*lump);
      high = (abs(a - .565) < .16 ? ski : belt)*far;
      // Out in front of the belt only the skis have been.
      if (along < .1 && a < .42) high *= smoothstep(-.1,.1,along);
    }
    // The sledge was let go beside the machine and pulled round to the planks by hand.
    float back = q.y + 6.3, side = abs(abs(q.x - .22*back*back*step(back,0.)) - .33);
    if (back > -2.6 && q.y < -4.75 && side < .16) high = min(high,groove(side,.034,.034,.07,.042,.008*(.4 + 1.2*texture2D(bedTile,q*2.1).r))*smoothstep(-2.6,-2.2,back));
    return high;
  }
`
/** Its ridges, crumbs and tracks turn the surface, and the moon finds them. */
export function windSnow<M extends MeshStandardMaterial>(material:M):M {
  const before=material.onBeforeCompile, key=material.customProgramCacheKey.bind(material)
  material.onBeforeCompile=function(shader:WebGLProgramParametersWithUniforms,renderer) {
    before.call(material,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',()=>head.replace('uniform sampler2D bedTile;','')+'float snowRut = 0., snowRaked = 0., snowShade = 1.; vec3 snowUp;\nvoid main() {')
      .replace('#include <normal_fragment_maps>',()=>/* glsl */`#include <normal_fragment_maps>
      {
        vec3 w = (vec4(-vViewPosition,0.)*viewMatrix).xyz; vec2 q = (w + cameraPosition - subHome).xz, dx = dFdx(q), dy = dFdy(q);
        float range = length(w), wide = max(length(dx),length(dy)), near = 1. - smoothstep(20.,46.,range);
        vec4 broad = texture2D(bedTile,q*.045) - .5, mid = texture2D(bedTile,q*.31) - .5;
        float lot = texture2D(bedTile,q*.012 + .3).r, tall = .125*near*(1. - smoothstep(.15,.6,wide*1.82));
        // It blows along the fjord's side here: ridges that ran across the picture were waves of a sea.
        const vec2 wind = vec2(.940,-.342), other = vec2(.996,-.087);
        // The rise of the snow along x and z, metres a metre: drifts, then patches of ridges with smooth snow between them.
        vec2 s = broad.rg*.10 + mid.rg*.075*near, bend = 1.6*vec2(broad.r,broad.g);
        float one = smoothstep(.50,.60,lot), two = 1. - smoothstep(.37,.47,lot);
        if (tall > 0. && one > 0.) s += one*ridge(q,wind,dot(q,wind)*1.8182 + 1.8*bend.x + 1.1*mid.g,0.)*tall*wind*1.8182;
        if (tall > 0. && two > 0.) s += two*ridge(q,other,dot(q,other)*2.1739 - 1.8*bend.y + 1.1*mid.r,5.)*tall*other*2.1739;
        // Lumps as big as a fist, and crumbs near the lens.
        // Two sizes, each turned its own way: one alone shows the edge of its picture over and over.
        if (range < 26.) s += ((texture2D(bedTile,mat2(.8,.6,-.6,.8)*q*.83).br - .5)*.13 + (texture2D(bedTile,mat2(.28,.96,-.96,.28)*q*2.27).rb - .5)*.09)*(1. - smoothstep(9.,26.,range));
        // A track is seen as far as a point of the picture is finer than it.
        float e = max(.02,.5*wide), seen = 1. - smoothstep(.10,.32,wide);
        if (seen > 0.) {
          float here = pressedAt(q);
          vec2 fall = vec2(pressedAt(q + vec2(e,0.)) - pressedAt(q - vec2(e,0.)),pressedAt(q + vec2(0.,e)) - pressedAt(q - vec2(0.,e)))/(2.*e);
          snowRut = smoothstep(.008,.05,-here)*seen;
          s = s*(1. - .7*snowRut) + clamp(fall,-1.4,1.4)*seen;
          #if NUM_DIR_LIGHTS > 0
            // The wall towards the moon throws its shade on the floor.
            vec3 sun = (vec4(directionalLights[0].direction,0.)*viewMatrix).xyz;
            vec2 way = sun.xz/max(.05,length(sun.xz)); float rise = sun.y/max(.05,length(sun.xz));
            if (here < -.004) snowShade = 1. - .55*clamp(max(pressedAt(q + way*.07) - here - .07*rise,pressedAt(q + way*.18) - here - .18*rise)/.02,0.,1.)*seen;
          #endif
        }
        snowUp = normal; snowRaked = near;
        normal = normalize(normal - (viewMatrix*vec4(s.x,0.,s.y,0.)).xyz);
        #if NUM_DIR_LIGHTS > 0
          // No crumb turns further from the moon than to a third of what flat snow gets: past that lay black specks.
          normal = normalize(normal + directionalLights[0].direction*max(0.,.34*dot(snowUp,directionalLights[0].direction) - dot(normal,directionalLights[0].direction)));
        #endif
      }`)
      // The moon stands low: a side that turns to it is bright, and only the sky looks at the other.
      .replace('#include <aomap_fragment>',()=>/* glsl */`#include <aomap_fragment>
      #if NUM_DIR_LIGHTS > 0
        { float flat_ = dot(snowUp,directionalLights[0].direction), faces = dot(normal,directionalLights[0].direction);
          // The shaded side keeps half of what flat snow has, as in the valley.
          float lit = flat_ + mix(1.,1.9,snowRaked)*(faces - flat_), least = max(.04,.5*flat_);
          lit = lit < flat_ ? flat_ - least + least*exp((lit - flat_)/least) : lit;
          reflectedLight.directDiffuse *= snowShade*clamp(lit/max(.04,faces),0.,3.);
          // And the bright side of the sky is the moon's: below High the sky gives nearly all the light there is.
          reflectedLight.indirectDiffuse *= 1. + .55*snowRaked*(clamp(lit/max(.04,flat_),.5,1.5) - 1.); }
      #endif
      reflectedLight.directDiffuse *= mix(vec3(1.),vec3(.77,.83,.92),snowRut);reflectedLight.indirectDiffuse *= mix(vec3(1.),vec3(.70,.78,.90),snowRut);`)
  }
  material.customProgramCacheKey=()=>key()+'|wind-1'
  return material
}
