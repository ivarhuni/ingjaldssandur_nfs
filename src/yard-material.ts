import * as T from 'three'
import { lampLayer, ledLayer, filmLayer } from './yard-kit'
import { warmSkins, placeSkins, skinNames, yardUniforms } from './yard-skins'
import { activeGraphics } from './graphics'
import type { SkyLight } from './sky'

// One material for everything built in the yard. A corner says which surface it
// wears, what it was painted and how worn it is. Paint sits on top of the
// surface and lets go where that surface gives it least hold, so rust, zinc or
// grey wood shows through in flakes with a crisp edge, never as a blend.
// Rain runs over it, snow lies on it and dust gathers on what lies flat.

const n = (name:typeof skinNames[number]) => skinNames.indexOf(name).toFixed(1)
const lampFrom = (lampLayer-.5).toFixed(1), ledFrom = (ledLayer-.5).toFixed(1), filmFrom = (filmLayer-.5).toFixed(1)

const vertexHead = /* glsl */`
  attribute vec2 skinUv;
  attribute vec4 skin, tint, silk;
  uniform float yardTime, yardWind;
  varying vec2 vSkinUv, deckUV;
  flat varying float vLayer;
  varying vec3 vSkin;
  varying vec4 vTint, lamps;
  varying vec3 yardPlace;
  varying float vBillow;
`
const vertexBody = /* glsl */`
  #include <begin_vertex>
  vSkinUv = skinUv;
  vLayer = skin.x;
  vSkin = skin.yzw / 255.;
  vTint = tint;
  lamps=silk;
  deckUV=uv;
  vBillow = 0.;
  if (skin.x == ${n('cloth')}) {
    // Tone tells how far a corner of cloth is from what it is tied to.
    float loose = vSkin.z, phase = dot(position.xz,vec2(.71,.53)) * 1.3;
    float gust = .62 + .38 * sin(yardTime * .7 + phase * .21);
    float wave = sin(yardTime * 6.1 - loose * 5.5 + phase) * .6 + sin(yardTime * 9.7 - loose * 8. + phase * 1.7) * .4;
    // How steeply it stands to the wave, for the light on its folds.
    vBillow = (3.3 * cos(yardTime * 6.1 - loose * 5.5 + phase) + 3.2 * cos(yardTime * 9.7 - loose * 8. + phase * 1.7)) * loose * .15 * gust * yardWind;
    transformed += normal * wave * loose * .34 * gust * yardWind;
    transformed.y += (.5 * sin(yardTime * 4.3 - loose * 4. + phase) - .35) * loose * loose * .22 * yardWind;
  }
  yardPlace = (modelMatrix * vec4(transformed,1.)).xyz;
`

const fragmentHead = /* glsl */`
  uniform sampler2DArray yardColour, yardRelief;
  uniform float yardOn, yardTime, yardNight;
  uniform vec3 yardGround;
  uniform vec4 yardMean[${skinNames.length}];
  varying vec2 vSkinUv, deckUV;
  flat varying float vLayer;
  varying vec3 vSkin;
  varying vec4 vTint, lamps;
  varying vec3 yardPlace;
  varying float vBillow;
  float yardHold = 0., yardMetal = 0., yardRough = .7, yardShade = 1., yardSnow = 0., yardWet = 0.;
  vec2 yardTilt = vec2(0.);
  float yardHash(vec2 p) { vec3 v = fract(p.xyx * vec3(.1041,.1031,.1011)); v += dot(v,v.yzx + 19.17); return fract((v.x + v.z) * v.y); }
  float yardNoise(vec2 p) {
    vec2 f = fract(p), i = floor(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(yardHash(i),yardHash(i + vec2(1,0)),f.x),mix(yardHash(i + vec2(0,1)),yardHash(i + vec2(1,1)),f.x),f.y);
  }
  // A sliding car over two curved tracks, on a diamond with a black edge.
  vec3 yardSkid(vec2 q, vec3 ground) {
    float edge = abs(q.x) + abs(q.y), aa = clamp(.5 * fwidth(edge),.004,.08);
    vec2 p = vec2(abs(q.x + .21 * (q.y - .19)),q.y - .19);
    float body = max(p.x - .43,abs(p.y + .073) - .125), roof = max(p.x + .36 * p.y - .36,abs(p.y - .145) - .145);
    float car = max(min(body,roof),-max(p.x + .36 * p.y - .255,abs(p.y - .141) - .075));
    float wheel = max(abs(p.x - .31) - .072,abs(p.y + .182) - .083);
    float path = abs(abs(q.x - .11 * sin(10. * q.y)) - .255 - .18 * q.y) - .06;
    float ink = min(min(car,wheel),max(path,abs(q.y + .303) - .27));
    float black = max(1. - smoothstep(-aa,aa,ink),smoothstep(.84 - aa,.84 + aa,edge) * (1. - smoothstep(.92 - aa,.92 + aa,edge)));
    return mix(ground,vec3(.006),black);
  }
  float yardStar(vec2 p, float r) {
    p.x = abs(p.x);
    p -= 2. * max(dot(vec2(.809,-.588),p),0.) * vec2(.809,-.588);
    p -= 2. * max(dot(vec2(-.809,-.588),p),0.) * vec2(-.809,-.588);
    p = vec2(abs(p.x),p.y - r);
    vec2 ba = .46 * vec2(.588,.809) - vec2(0.,1.);
    float h = clamp(dot(p,ba) / dot(ba,ba),0.,r);
    return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
  }
  // A board of lights: 1 to 3 chevrons that run, place in metres; 4 a star and
  // 5 an arrow, one half height to a unit; 6 chevrons that run out from the middle.
  vec3 yardBoard(vec2 place, float kind, vec3 ink) {
    vec2 cell = place / .052, spot = fract(cell) - .5;
    vec2 at = (floor(cell) + .5) * .052;
    float lit;
    if (kind < 1.5) lit = step(.55,fract((at.y + abs(at.x) * .75) * .72 - yardTime * 1.9));
    else if (kind < 2.5) lit = step(.5,fract(at.x * .9 - yardTime * 1.4));
    else if (kind < 3.5) lit = step(.5,fract((at.x + at.y) * 1.1 - yardTime * 1.1));
    else if (kind < 4.5) {
      float beat = step(.5,fract(yardTime * 1.1));
      lit = step(yardStar(at + vec2(0.,.06),.80 + .10 * beat),0.);
      lit = max(lit,step(yardStar(vec2(abs(at.x) - 1.28,at.y + .02),.34 - .08 * beat),0.));
    } else if (kind < 5.5) lit = max(step(abs(at.x),.20) * step(abs(at.y + .36),.46),step(abs(at.x) + .95 * (at.y - .05),.72) * step(.02,at.y));
    else lit = step(.42,fract((at.x + abs(at.y) * .8) * 2.4 - yardTime * 1.6));
    float fine = 1. - smoothstep(.25,1.1,max(length(dFdx(cell)),length(dFdy(cell))));
    float bead = mix(.42,1.55 * smoothstep(.42,.24,length(spot)),fine);
    return ink * bead * mix(.016,1.,lit);
  }
`

// Runs where Three has mixed the vertex colours: base colour, and everything the later parts need.
const colour = (deck:string) => /* glsl */`
  #include <color_fragment>
  {
    float layer = min(vLayer,${(skinNames.length-1).toFixed(1)}), wear = vSkin.x, tone = vSkin.z;
    vec3 paint = pow(vTint.rgb,vec3(2.2));
    float up = inverseTransformDirection(normalize(vNormal),viewMatrix).y;
    float patchy = yardNoise(yardPlace.xz * 2.3) * .6 + yardNoise(yardPlace.xz * 7.1) * .4;
    float snowOnDeck = 1.;
    if (vLayer > ${lampFrom}) {
      yardRough = .32;
      yardShade = vSkin.y;
      if (vLayer > ${ledFrom} && vLayer < ${filmFrom}) {
        diffuseColor.rgb = vec3(.006);
        totalEmissiveRadiance += yardBoard(vSkinUv,vSkin.z * 255.,paint) * mix(4.6,4.2,yardNight);
      } else if (vLayer > ${filmFrom}) {
        if (vSkin.z < .01) paint = yardSkid(vSkinUv,paint);
        diffuseColor.rgb = paint;
        float facing = clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.);
        totalEmissiveRadiance += paint * facing * mix(.10,.85,yardNight) * (1. - smoothstep(60.,170.,length(vViewPosition)));
      } else {
        // A lamp in a chase runs ahead of the car that comes: tone is its place in the row.
        float beat = tone > .004 ? .18 + 1.25 * pow(.5 + .5 * cos(6.2832 * (tone * 4. - yardTime * .9)),3.) : 1.;
        diffuseColor.rgb = paint * .5;
        totalEmissiveRadiance += lamps.rgb * beat;
      }
    } else {
      vec4 base = yardMean[int(layer + .5)], relief = vec4(.5,.5,base.a,1.);
      base.a = .5;
      if (yardOn > .5) {
        base = texture(yardColour,vec3(vSkinUv,layer));
        relief = texture(yardRelief,vec3(vSkinUv,layer));
      }
      if (layer == ${n('net')}) { if (base.a < .42) discard; }
      yardTilt = relief.xy * 2. - 1.;
      if (layer == ${n('cloth')}) yardTilt.x += clamp(vBillow,-.85,.85) * (gl_FrontFacing ? 1. : -1.);
      yardRough = relief.z;
      yardShade = relief.w * clamp(vSkin.y,0.,1.);
      float drab = max(base.r,max(base.g,base.b)) - min(base.r,min(base.g,base.b));
      float bare = 1. - smoothstep(.02,.085,drab);
      yardMetal = layer < .5 ? .72 * bare : layer < 1.5 ? .78 : layer < 2.5 ? .82 * bare : layer == ${n('sheet')} ? .7 * bare : 0.;
      float coated = vTint.a, dirt = 0., gloss = 0.;
      // Old rust is brown, only the fresh kind is orange.
      if (layer < .5) base.rgb = mix(vec3(dot(base.rgb,vec3(.3,.6,.1))),base.rgb,.62) * .74;
      ${deck}
      if (layer > ${n('rope')} - .5 && coated > 0.) {
        // Dyed right through.
        base.rgb *= paint * 1.12;
      } else if (coated > 0.) {
        #ifdef YARD_PLAIN
          gloss *= .2;
        #endif
        float edge = clamp(fwidth(base.a) * .9,.015,.22);
        // Whole stretches are as good as new; others the salt got to.
        wear *= .35 + 1.3 * smoothstep(.30,.80,yardNoise(yardPlace.xz * .62 + yardPlace.y * .83));
        yardHold = smoothstep(wear - edge,wear + edge,base.a + .0001) * coated;
        // Sun and salt bleach a coat unevenly.
        float bleach = yardNoise(yardPlace.xz * 1.7 + yardPlace.y * 1.3);
        vec3 coat = mix(paint,vec3(dot(paint,vec3(.3,.6,.1))) * 1.15 + .03,.10 + .16 * bleach) * (.9 + .16 * tone);
        // Where it is about to go it is dull and stained.
        coat = mix(coat,coat * vec3(.72,.60,.52),(1. - smoothstep(wear,wear + .16,base.a)) * step(.02,wear) * .75);
        // Red lead comes to light first, bare steel only in the middle of a chip.
        if (layer < .5) coat = mix(vec3(.26,.036,.020),coat,smoothstep(wear + min(.012,wear * .3),wear + min(.05,wear * .55),base.a));
        base.rgb = mix(base.rgb,coat,yardHold);
        yardMetal *= 1. - yardHold;
        yardRough = mix(yardRough,.40 - .25 * gloss + .18 * bleach,yardHold);
        yardTilt *= 1. - .45 * yardHold;
      }
      diffuseColor.rgb = base.rgb * (layer == ${n('cloth')} ? 1. : layer == ${n('stone')} ? .58 + .72 * tone : .86 + .28 * tone);

      // What lies on it.
      float level = smoothstep(.55,.92,up);
      float dust = level * smoothstep(.42,.86,patchy) * (layer > ${n('rope')} - .5 ? .13 : .42);
      dust = max(dust,dirt);
      #ifdef YARD_RAIN
        dust *= .3;
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.235,.187,.135),dust);
      yardRough = mix(yardRough,.93,dust);
      yardMetal *= 1. - dust;
      #ifdef YARD_RAIN
        // Water darkens what is open and lies in what is low.
        float pool = level * smoothstep(.50,.66,patchy + .16 * (.5 - base.a));
        float open = smoothstep(.2,.8,vSkin.y);
        yardWet = open * mix(.55,1.,pool);
        diffuseColor.rgb *= mix(1.,.62,yardWet * (1. - .6 * yardHold) * (1. - yardMetal));
        yardRough = mix(yardRough,mix(yardRough * .55,.05,pool),yardWet);
        yardTilt *= 1. - .85 * pool * open;
      #endif
      #ifdef YARD_WINTER
        float lies = smoothstep(.45,.80,up + .28 * (patchy - .5)) * smoothstep(.35,.7,vSkin.y) * snowOnDeck;
        yardSnow = lies * smoothstep(.20,.34,patchy + .25 * (up - .8));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.80,.85,.93) * (.93 + .12 * patchy),yardSnow);
        yardRough = mix(yardRough,.78,yardSnow);
        yardMetal *= 1. - yardSnow;
        yardTilt *= 1. - .8 * yardSnow;
        // Rime on whatever faces the wind.
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.74,.80,.88),.13 * smoothstep(.3,.8,patchy) * vSkin.y);
      #endif
    }
  }
`

const relief = /* glsl */`
  #include <normal_fragment_maps>
  if (vLayer < ${lampFrom}) {
    // Tangents out of the picture's own run over the surface.
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(vSkinUv), st1 = dFdy(vSkinUv);
    vec3 q1perp = cross(q1,normal), q0perp = cross(normal,q0);
    vec3 tangent = q1perp * st0.x + q0perp * st1.x, bitangent = q1perp * st0.y + q0perp * st1.y;
    float det = max(dot(tangent,tangent),dot(bitangent,bitangent));
    float size = det == 0. ? 0. : inversesqrt(det);
    normal = normalize(normal * sqrt(max(.04,1. - dot(yardTilt,yardTilt))) + (tangent * yardTilt.x + bitangent * yardTilt.y) * size);
  }
`
const shaded = /* glsl */`
  #include <aomap_fragment>
  reflectedLight.indirectDiffuse *= yardShade;
  // The sunlit meadow lights whatever hangs over it from below.
  reflectedLight.indirectDiffuse += material.diffuseColor * yardGround * yardShade * smoothstep(.35,-.9,inverseTransformDirection(normal,viewMatrix).y);
  reflectedLight.indirectSpecular *= yardShade * yardShade;
`

export interface YardLook {
  light:SkyLight, winter:boolean
  /** Paint on a driven deck: GLSL that may change paint, coated, wear, dirt and snowOnDeck, with its own head. */
  deck?:{ head:string, body:string, uniforms:Record<string,{value:unknown}>, key:string }
}
/** Seconds shared by everything that waves or blinks. Set once a frame by whoever owns the course (yardClock). */
const clock = {value:0}, wind = {value:1}
export function yardClock(seconds:number, motion = true) {
  clock.value = seconds
  wind.value = motion ? 1 : .15
}

export function yardMaterial({light,winter,deck}:YardLook) {
  warmSkins()
  const material = new T.MeshStandardMaterial({roughness:.7,metalness:0})
  material.name = 'Yard'
  const rain = light==='rain'
  const defines:Record<string,number> = {}
  if(rain) defines.YARD_RAIN = 1
  if(winter) defines.YARD_WINTER = 1
  // Without the sky's reflection a gloss coat only makes hard patches of sun.
  if(activeGraphics().shader==='low') defines.YARD_PLAIN = 1
  const night = {value:light==='aurora' ? 1 : light==='rain' ? .5 : light==='sunset' ? .35 : 0}
  const bounce = {value:new T.Vector3(...(winter ? [.95,1.05,1.2] : light==='day' ? [.62,.70,.40] : light==='sunset' ? [.42,.30,.26] : light==='rain' ? [.20,.24,.20] : [.035,.055,.06]))}
  material.customProgramCacheKey = () => 'yard' + (rain ? '-rain' : '') + (winter ? '-winter' : '') + (defines.YARD_PLAIN ? '-plain' : '') + (deck ? '-' + deck.key : '')
  material.onBeforeCompile = shader => {
    shader.defines = {...shader.defines,...defines}
    Object.assign(shader.uniforms,yardUniforms,{yardTime:clock,yardWind:wind,yardNight:night,yardGround:bounce},deck?.uniforms)
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <begin_vertex>',vertexBody)
    shader.fragmentShader = fragmentHead + (deck?.head ?? '') + shader.fragmentShader
      .replace('#include <color_fragment>',()=>colour(deck?.body ?? ''))
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = yardRough;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = yardMetal;')
      .replace('#include <normal_fragment_maps>',relief)
      .replace('#include <aomap_fragment>',shaded)
  }
  return material
}
/** Put on every mesh of a course that might be drawn first: gets the pictures onto the graphics card. */
export function carrySkins(mesh:T.Mesh) {
  const before = mesh.onBeforeRender
  mesh.onBeforeRender = (renderer,scene,camera,geometry,material,group) => {
    placeSkins(renderer)
    before.call(mesh,renderer,scene,camera,geometry,material,group)
  }
  return mesh
}
