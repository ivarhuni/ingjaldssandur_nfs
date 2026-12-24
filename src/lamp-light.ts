import * as T from 'three'
import type { SkyLight } from './sky'
import './hdr'

// Every lamp in the valley, as the materials see them.
//
// The car that is driven has two real headlamps: a pattern with a flat cut-off,
// a hot spot each and a wide low spill, worked out for every pixel. All other
// lamps (eleven rivals, tail lamps, flames, festival bulbs, windows) are drawn
// from above into one small map round the lens (lamp-field.ts): how much light
// arrives at a place, from which side and up to what height. A material reads
// that map twice, however many lamps there are.
//
// Three has room for this without another light. The two spot lights of the
// valley stay in the scene and stand for "there are headlamps here"; the first
// of them carries the map. What follows replaces what Three does with them, in
// every material alike, so no material gains a variant.

/** Vehicles ahead whose bodies stand in the way of the player's own beams. */
export const lampBlockers = 4
/** Light of the aurora (aurora-light.ts): for each colour the side it comes from and what all sides get, then the waves it runs in. */
export const auroraSlot = 8 + 2 * lampBlockers
const slots = auroraSlot + 4
/**
 * 0 middle of the pair, half the distance between them
 * 1 to the right, kind of lamp  2 up, strength of the dipped beam  3 ahead, strength of the main beam
 * 4 the map: its corner east and south, 1 over its size, 1 when it is there
 * 5 height that the map counts from, how much colour the night takes, -, how much reflective film gives back
 * 6 colour of the lamps, their power
 * 8.. vehicles in the way, in the lamps' own axes: middle and half width; half length, top, bottom, 1 when there is one
 */
const data = new Float32Array(4 * slots)
data[4 * 5 + 3] = 150
// A typed array is handed on by reference where Three copies vectors, so all
// materials read these same numbers (compare aerial-fog.ts).
export const lampUniforms = { lampData: { value: data } }
/** The map, for shaders that are not lit by Three. */
export const lampMap: { value: T.Texture | null } = { value: null }

export function setLamp(slot: number, x: number, y: number, z: number, w: number) {
  const i = 4 * slot
  data[i] = x; data[i + 1] = y; data[i + 2] = z; data[i + 3] = w
}
export const lampNumber = (slot: number, at: number) => data[4 * slot + at]

/** Kinds of lamp: a car's LED or xenon, old halogen, the round lamps of a tractor, a motorcycle's single one. */
export const lampKinds = { led: 0, halogen: 1, work: 2, bike: 3 } as const
export type LampKind = keyof typeof lampKinds

// The pattern a lamp throws on a wall, by the slope to the right and up. ECE
// dipped beams: flat on the side of oncoming cars, up at the verge, sharp at
// the top. Shared by the pixels of the world, the map and the tests.
export const beamGLSL = /* glsl */`
  float lampPattern(vec2 a, float kind, float dipped, float mainBeam) {
    float x2 = a.x * a.x;
    float light;
    if (kind < 1.5) {
      // The step at the middle: a short ramp for LEDs, a long one of 15 degrees for halogen.
      float cut = kind < .5 ? mix(-.0095,.013,smoothstep(-.012,.040,a.x)) : -.0095 + clamp(a.x * .20,0.,.075);
      float below = cut - a.y, soft = kind < .5 ? .0075 : .014;
      float under = smoothstep(-soft,soft,below);
      float b = max(0.,below);
      float hot = exp(-(a.x - .015) * (a.x - .015) * (kind < .5 ? 36. : 62.) - b * b * 420.);
      float spill = exp(-x2 * 1.5 - b * 9.) + .30 * exp(-x2 * .45 - b * 3.4);
      light = under * (1.05 * hot + .34 * spill)
        // What the glass scatters above the edge finds signs, wires and mist.
        + .0125 * exp(-x2 * 2.2) * (1. - smoothstep(.10,.55,a.y));
    } else {
      // Round lamps without a cut-off: a bright heart that points at the
      // ground some way off, in a wide soft disc. A motorcycle has only one.
      bool one = kind > 2.5;
      float y = a.y + (one ? .020 : .040);
      light = (one ? 2.1 : .95) * exp(-x2 * (one ? 20. : 9.) - y * y * (one ? 300. : 120.))
            + (one ? .62 : .46) * exp(-x2 * (one ? 1.9 : 1.2) - max(0.,-y) * 6.);
      light *= 1. - smoothstep(one ? .01 : .03,one ? .12 : .30,a.y);
    }
    float high = 1.15 * exp(-x2 * 95. - a.y * a.y * 240.) + .20 * exp(-x2 * 9. - a.y * a.y * 60.);
    return light * dipped + high * mainBeam;
  }
  // v: metres to the right of one lamp, above it and ahead of it.
  float lampThrow(vec3 v, float kind, float dipped, float mainBeam) {
    if (v.z < .12) return 0.;
    float light = lampPattern(v.xy / v.z,kind,dipped,mainBeam);
    // A real lamp fades with the square. The eye of a night driver evens that out a little.
    return light * smoothstep(.12,.9,v.z) / (pow(dot(v,v),.70) + 2.);
  }
`

export const lampGLSL = /* glsl */`
  uniform vec4 lampData[${slots}];
  ${beamGLSL}
  vec3 lampFrame(vec3 place) {
    vec3 d = place - lampData[0].xyz;
    return vec3(dot(d,lampData[1].xyz),dot(d,lampData[2].xyz),dot(d,lampData[3].xyz));
  }
  // How much of a lamp at x = side the vehicles ahead leave for a place.
  float lampShade(vec3 v, float side) {
    float open = 1.;
    for (int i=0;i<${lampBlockers};i++) {
      vec4 body = lampData[${8} + 2*i], size = lampData[${9} + 2*i];
      if (size.w <= 0. || v.z < body.z) continue;
      // Slide back along the ray to the middle of the body.
      float k = body.z / v.z, soft = .045 + .16 * (1. - k);
      vec2 q = vec2(side + (v.x - side) * k,v.y * k);
      float beside = 1. - smoothstep(body.w - soft,body.w + soft,abs(q.x - body.x));
      float height = (1. - smoothstep(size.y - soft,size.y + soft,q.y)) * smoothstep(size.z - soft,size.z + soft,q.y);
      open *= 1. - beside * height * size.w * smoothstep(body.z + size.x * .55,body.z + size.x * 1.05,v.z);
    }
    return open;
  }
  /** Light of the player's own pair on a surface that faces it, white = 1. */
  float ownLamps(vec3 place) {
    if (lampData[2].w + lampData[3].w <= 0.) return 0.;
    vec3 v = lampFrame(place);
    if (v.z < .12 || v.z > 260.) return 0.;
    float h = lampData[0].w, kind = lampData[1].w;
    float left = lampThrow(vec3(v.x + h,v.yz),kind,lampData[2].w,lampData[3].w);
    float right = lampThrow(vec3(v.x - h,v.yz),kind,lampData[2].w,lampData[3].w);
    if (left + right < 1e-5) return 0.;
    float power = lampData[6].w * (left * lampShade(v,-h) + right * lampShade(v,h));
    // Paint a few metres ahead gets a hundred times the light of the road
    // out there. The eye behind the wheel levels that, and so does this.
    return power / (1. + power * .05);
  }
  /** Light of all other lamps. toward points at them, in metres. */
  vec3 otherLamps(sampler2D map, vec3 place, out vec3 toward) {
    toward = vec3(0.,1.,0.);
    if (lampData[4].w <= 0.) return vec3(0.);
    vec2 q = (place.xz - lampData[4].xy) * lampData[4].z, e = min(q,1. - q);
    float rim = min(e.x,e.y);
    if (rim <= .004) return vec3(0.);
    vec4 side = textureLod(map,vec2(q.x * .5 + .5,q.y),0.);
    if (side.w < 1e-4) return vec3(0.);
    vec4 tone = textureLod(map,vec2(q.x * .5,q.y),0.);
    float share = 1. / side.w, over = place.y - lampData[5].x - side.z * share, top = max(.05,tone.a * share);
    toward = vec3(side.x * share,clamp(-over,.12,40.),side.y * share);
    // Eleven pairs on one stretch of road are not eleven times as bright to an eye.
    vec3 light = tone.rgb / (1. + .055 * dot(tone.rgb,vec3(.33)));
    return light * (1. - smoothstep(0.,top,over)) * smoothstep(.004,.07,rim);
  }
  /** Light of the curtains on a surface that faces this way. It runs over the land in long soft waves, as they dance. */
  vec3 auroraOn(vec3 normal, vec3 place) {
    vec4 n = vec4(normal,1.), run = lampData[${auroraSlot + 3}];
    vec3 light = max(vec3(0.),vec3(dot(lampData[${auroraSlot}],n),dot(lampData[${auroraSlot + 1}],n),dot(lampData[${auroraSlot + 2}],n)));
    float wave = sin(dot(place.xz,run.xy) + run.z + 1.6*sin(dot(place.xz,run.yx*vec2(-.7,.8)) - .6*run.z));
    return light * (1. + run.w * wave);
  }
  /** Prism film, cat's eyes and number plates send light back to where it came from. eye is the lens. */
  float lampReturn(vec3 place, vec3 eye) {
    vec3 a = normalize(lampData[0].xyz - place), b = normalize(eye - place);
    // Glass beads return a cone of a few degrees: nothing from close by, a spark from far off.
    float back = ownLamps(place) * lampData[5].w * exp((dot(a,b) - 1.) * 420.);
    return back / (1. + back);
  }
`

const begin = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )', end = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'
// Light that grazes the road finds the sunny side of every stone, which one
// normal for each pixel cannot know. Leaning the ray a little towards the
// surface keeps the road lit far out and the relief in it deep.
//
// Lamps come last, so that what is there before them is the moon and the sky:
// eyes see little colour by those.
const lit = /* glsl */`
#if ( NUM_SPOT_LIGHTS == 2 ) && defined( RE_Direct )
  // A cabin says here how much of what is outside gets in (cockpit/material.ts).
  #ifndef LAMP_OPEN
    #define LAMP_OPEN 1.
  #endif
  // What the lamps alone gave: a surface may shade the moon and them each in its own way.
  // lampWhole is all direct light as it stood then, for whoever divides a colour out of it again (grime.ts).
  vec3 lampWash = vec3( 0. ), lampDiffuse = vec3( 0. ), lampSpecular = vec3( 0. ), lampWhole = vec3( 0. );
  {
    if ( lampData[ 5 ].y > 0. ) {
      const vec3 rods = vec3( .16, .60, .24 );
      reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, vec3( .80, 1., 1.24 ) * dot( reflectedLight.directDiffuse, rods ), lampData[ 5 ].y );
      // White paint and plastic do not shine by themselves out there.
      reflectedLight.directDiffuse /= 1. + 5. * lampData[ 5 ].y * dot( reflectedLight.directDiffuse, rods );
      reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, vec3( .80, 1., 1.24 ) * dot( reflectedLight.indirectDiffuse, rods ), lampData[ 5 ].y );
      reflectedLight.indirectDiffuse += auroraOn( geometryNormal * mat3( viewMatrix ), cameraPosition + geometryPosition * mat3( viewMatrix ) ) * LAMP_OPEN * BRDF_Lambert( material.diffuseColor );
    }
    lampDiffuse = reflectedLight.directDiffuse;
    lampSpecular = reflectedLight.directSpecular;
    vec3 lampPlace = cameraPosition + geometryPosition * mat3( viewMatrix );
    float lampPower = ownLamps( lampPlace ) * LAMP_OPEN;
    if ( lampPower > 1e-4 ) {
      directLight.color = lampData[ 6 ].rgb * lampPower;
      directLight.direction = normalize( normalize( ( viewMatrix * vec4( lampData[ 0 ].xyz, 1. ) ).xyz - geometryPosition ) + geometryNormal * .34 );
      directLight.visible = true;
      lampWash = directLight.color * max( 0., dot( geometryNormal, directLight.direction ) );
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
    #if NUM_SPOT_LIGHT_MAPS > 0
      vec3 lampSide, lampTone = otherLamps( spotLightMap[ 0 ], lampPlace, lampSide ) * LAMP_OPEN;
      if ( lampTone.r + lampTone.g + lampTone.b > 1e-4 ) {
        directLight.color = lampTone;
        directLight.direction = normalize( mat3( viewMatrix ) * normalize( lampSide ) + geometryNormal * .34 );
        directLight.visible = true;
        lampWash += lampTone * max( 0., dot( geometryNormal, directLight.direction ) );
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    #endif
    lampWhole = reflectedLight.directDiffuse;
    lampDiffuse = lampWhole - lampDiffuse;
    lampSpecular = reflectedLight.directSpecular - lampSpecular;
  }
#endif
`

const once = (text: string, from: string, to: string) => {
  if (text.split(from).length !== 2) throw Error('Unexpected Three chunk: ' + from)
  return text.replace(from, () => to)
}
// Install once on import, like the fog in aerial-fog.ts.
if (!T.ShaderChunk.lights_pars_begin.includes('lampPattern')) {
  const chunk = T.ShaderChunk, light = chunk.lights_fragment_begin, a = light.indexOf(begin), b = light.indexOf(end)
  if (a < 0 || b < a) throw Error('Unexpected Three chunk: lights_fragment_begin')
  chunk.lights_fragment_begin = light.slice(0, a) + light.slice(b)
  chunk.lights_fragment_end += lit
  chunk.lights_pars_begin += `
#if NUM_SPOT_LIGHTS == 2
${lampGLSL}
#endif
`
  // The map is read by its place in the valley. No vertex has to carry a coordinate for it.
  chunk.shadowmap_pars_vertex = once(chunk.shadowmap_pars_vertex, '#if NUM_SPOT_LIGHT_COORDS > 0', '#if NUM_SPOT_LIGHT_COORDS > 9')
  chunk.shadowmap_pars_fragment = once(chunk.shadowmap_pars_fragment, '#if NUM_SPOT_LIGHT_COORDS > 0', '#if NUM_SPOT_LIGHT_COORDS > 9')
  chunk.shadowmap_vertex = once(chunk.shadowmap_vertex.replace('|| ( NUM_SPOT_LIGHT_COORDS > 0 )', ''), '#if NUM_SPOT_LIGHT_COORDS > 0', '#if NUM_SPOT_LIGHT_COORDS > 9')
  chunk.worldpos_vertex = chunk.worldpos_vertex.replace(' || NUM_SPOT_LIGHT_COORDS > 0', '')
  for (const shader of Object.values(T.ShaderLib)) if ('spotLights' in shader.uniforms) Object.assign(shader.uniforms, lampUniforms)
  Object.assign(T.UniformsLib.lights, lampUniforms)
}

/** How much of the light that is painted into a colour is left when the moon has the valley to itself: shade, and what faces the moon. */
export const nightColour = .58
export const nightShare: Partial<Record<SkyLight, readonly [number, number]>> = { aurora: [.20, .74] }

/** For shaders that paint their own ground or leaves, in linear light. */
export const paintedGLSL = /* glsl */`
  uniform sampler2D lampMap;
  ${lampGLSL}
  float lampFacing(vec3 toward, vec3 normal) {
    // Leaves and tufts have no one side to them.
    if (dot(normal,normal) < .25) return .5;
    return max(0.,dot(normalize(normalize(toward) + .34 * normal),normal));
  }
  // Eyes see little colour by moonlight, and what they see is cool.
  vec3 moonlit(vec3 own) { return mix(own,vec3(.80,1.,1.24) * dot(own,vec3(.16,.60,.24)),.5); }
  // own is the colour as it was painted for this sky, share what the night leaves
  // of it, gain how much more than that it gives back in full light.
  vec3 underLamps(vec3 own, vec3 place, vec3 normal, float share, float gain) {
    float power = ownLamps(place);
    vec3 light = vec3(0.), toward;
    if (power > 0.) light = lampData[6].rgb * (power * lampFacing(lampData[0].xyz - place,normal));
    vec3 tone = otherLamps(lampMap,place,toward);
    light += tone * lampFacing(toward,normal);
    // Snow has light to spare, and its folds would be lost in it.
    vec3 left = own;
    if (share < .99) {
      left = moonlit(own) * share;
      left /= 1. + 2.6 * dot(left,vec3(.3,.5,.2));
      if (lampData[5].y > 0.) left += own * auroraOn(dot(normal,normal) < .25 ? vec3(0.,.8,0.) : normal,place);
    }
    return left + own * gain * .3183 * light / (1. + 1.6 * dot(own,vec3(.3,.5,.2)));
  }
`

export type Finish = {
  /** How much more light a thing gives back in full light than its painted colour has. */
  gain?: number
  /** What the night leaves of it, instead of the share of the land. */
  share?: number
  /** Road signs and plates are covered with film that sends the lamps back to the driver. */
  film?: number
}
/**
 * Things that carry their light in their colour (grass tufts, stones, signs) and
 * are not lit by Three. At night they go dark with the land and answer the lamps.
 */
export function underLamps(material: T.Material, light: SkyLight, { gain = 4, share, film = 0 }: Finish = {}) {
  const basic = material instanceof T.MeshBasicMaterial
  // The mark lies where a car that goes back on the shelf loses it with its hooks (pristine.ts).
  if (light === 'day' || material.userData.lamplit || !(basic || material instanceof T.ShaderMaterial)) return
  material.userData.lamplit = true
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey
  const night = nightShare[light], left = (night ? share ?? (night[0] + night[1]) / 2 : 1).toFixed(3)
  // Three's own key reads the hook. Keep the one it had.
  material.customProgramCacheKey = function () {
    return (key === T.Material.prototype.customProgramCacheKey ? compile.toString() : key.call(this)) + '-lamps-' + [left, gain, film].join('-')
  }
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    Object.assign(shader.uniforms, lampUniforms, { lampMap })
    // Wherever a corner lands, that is its place for the lamps too.
    const seen = basic ? '#include <project_vertex>' : /gl_Position\s*=\s*projectionMatrix\s*\*\s*([^;]+);/
    shader.vertexShader = 'varying vec3 vLampSeen;\n' + shader.vertexShader.replace(seen, (all, corner?: string | number) =>
      all + `\n vLampSeen = (${typeof corner === 'string' ? corner : 'mvPosition'}).xyz;`)
    const own = basic ? 'outgoingLight' : 'gl_FragColor.rgb', before = basic ? '#include <opaque_fragment>' : '#include <colorspace_fragment>'
    shader.fragmentShader = 'varying vec3 vLampSeen;\n' + paintedGLSL + shader.fragmentShader.replace(before, () =>
      `{
        vec3 lampPlace = cameraPosition + vLampSeen * mat3(viewMatrix), painted = ${own};
        ${own} = underLamps(painted,lampPlace,vec3(0.),${left},${gain.toFixed(2)});
        ${film ? `${own} += painted * (${film.toFixed(2)} * lampReturn(lampPlace,cameraPosition));` : ''}
      }
      ${before}`)
  }
  material.needsUpdate = true
}
