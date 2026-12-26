import * as T from 'three'
import type { SkyLight } from './sky'
import './hdr'

// Every lamp in the valley, as the materials see them.
//
// The machine that is driven has real headlamps, whatever it is: one cone from
// each glass that lies on the ground (coneShape), worked out for every pixel, and
// two tail lamps that redden what is just behind them. All other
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
/** Which way the tail lamps look, half the distance between them. A trailer has its own (vehicle-light.ts). */
export const tailSlot = auroraSlot + 4
const slots = tailSlot + 1
/**
 * 0 middle of the pair, half the distance between them
 * 1 to the right, kind of lamp  2 up, strength of the dipped beam: 1 is the cone alone, 2 in a race with its skirt  3 ahead, strength of the main beam
 * 4 the map: its corner east and south, 1 over its size, 1 when it is there
 * 5 height that the map counts from, how much colour the night takes, metres the cone is long, how much reflective film gives back
 * 6 colour of the lamps, their power
 * 7 the tail lamps: middle of the pair, strength. tailSlot, the last one, has the rest of them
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

/** Kinds of lamp: a car's LED or xenon, old halogen, the round lamps of a tractor, a motorcycle's single one. They differ in colour alone. The search lamp under a helicopter looks down and has a pattern of its own. */
export const lampKinds = { led: 0, halogen: 1, work: 2, bike: 3, search: 4 } as const
export type LampKind = Exclude<keyof typeof lampKinds, 'search'>

/**
 * The one cone of the whole game. It is the light that arrives, not the light that
 * leaves: an eye at night levels what is near against what is far, so nothing here
 * falls with the square. It begins small at the glass, is best a few metres on and
 * ends softly. What stands up in it, a post, a sheep, a bank of snow, is lit too.
 */
export const coneShape = {
  /** Slope of its side: 15 degrees, where half the light is left. */
  side: .282, glass: .12,
  /** Slopes above the lamp between which it ends. */
  over: [.03, .17],
  /** Share of the light at the glass, and metres to where it has all of it. */
  near: .32, best: 5.5,
  /** Metres to where it begins to fade, and how long it is. Towards its sides it ends sooner, so its end is round. */
  fades: 11, long: 25, round: .16,
} as const
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** The same cone for a test or a rule: metres to the right of one lamp, above it and ahead of it. */
export function coneLight(x: number, y: number, z: number, long: number = coneShape.long) {
  const { side, glass, over, near, best, fades, round } = coneShape
  if (z < .02) return 0
  const q = (x / (glass + side * z)) ** 2
  return 2 ** -(q * q) * (1 - step(over[0], over[1], y / (z + .5))) * (near + (1 - near) * step(0, best, z)) * (1 - step(fades, 1.2 * long, z * (1 + round * q)))
}
const f = (n: number) => n.toFixed(4)

// Shared by the pixels of the world and the map.
export const beamGLSL = /* glsl */`
  // v: metres to the right of one lamp, above it and ahead of it.
  float lampCone(vec3 v, float reach) {
    float q = v.x / (${f(coneShape.glass)} + ${f(coneShape.side)} * v.z);
    q *= q;
    if (v.z < .02 || q > 5.) return 0.;
    return exp2(-q * q) * (1. - smoothstep(${f(coneShape.over[0])},${f(coneShape.over[1])},v.y / (v.z + .5)))
      * mix(${f(coneShape.near)},1.,smoothstep(0.,${f(coneShape.best)},v.z)) * (1. - smoothstep(${f(coneShape.fades)},1.2 * reach,v.z * (1. + ${f(coneShape.round)} * q)));
  }
`

// The helicopter's round lamp, and the main beam of a race.
const farGLSL = /* glsl */`
  float lampPattern(vec2 a, float dipped, float mainBeam) {
    float x2 = a.x * a.x, y = a.y + .040;
    // A bright heart in a wide soft disc.
    float light = .95 * exp(-x2 * 9. - y * y * 120.) + .46 * exp(-x2 * 1.2 - max(0.,-y) * 6.);
    light *= 1. - smoothstep(.03,.30,a.y);
    float high = 1.15 * exp(-x2 * 95. - a.y * a.y * 240.) + .20 * exp(-x2 * 9. - a.y * a.y * 60.);
    return light * dipped + high * mainBeam;
  }
  float lampThrow(vec3 v, float dipped, float mainBeam) {
    if (v.z < .12) return 0.;
    float light = lampPattern(v.xy / v.z,dipped,mainBeam);
    // A real lamp fades with the square. The eye of a night driver evens that out a little.
    return light * smoothstep(.12,.9,v.z) / (pow(dot(v,v),.70) + 2.);
  }
`

export const lampGLSL = /* glsl */`
  uniform vec4 lampData[${slots}];
  ${beamGLSL}
  ${farGLSL}
  vec3 lampFrame(vec3 place) {
    vec3 d = place - lampData[0].xyz;
    return vec3(dot(d,lampData[1].xyz),dot(d,lampData[2].xyz),dot(d,lampData[3].xyz));
  }
  // How much of a lamp at x = side the vehicles ahead leave for a place.
  float lampShade(vec3 v, float side) {
    if (lampData[9].w <= 0.) return 1.;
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
  /** Light of the player's own pair on a surface that faces it, white = 1. v: where that is, from the middle of the pair. */
  float ownAhead(vec3 v) {
    if (v.z < .02 || lampData[2].w + lampData[3].w <= 0.) return 0.;
    float h = lampData[0].w, reach = lampData[5].z;
    vec3 a = vec3(v.x + h,v.yz), b = vec3(v.x - h,v.yz);
    if (lampData[1].w > 3.5) {
      float power = lampData[6].w * (lampThrow(a,lampData[2].w,lampData[3].w) + lampThrow(b,lampData[2].w,lampData[3].w));
      return power / (1. + power * .05);
    }
    float left = 0., right = 0., skirt = 0., burns = min(1.,lampData[2].w);
    if (v.z < 1.2 * reach) {
      left = burns * lampCone(a,reach); right = burns * lampCone(b,reach);
      // In a race eleven others stand in the cone. A low soft skirt beside it shows the road and who drives there.
      if (lampData[2].w > 1.) skirt = (lampData[2].w - 1.) * .30 * lampCone(vec3(v.x * .36,v.yz),reach);
    }
    if (lampData[3].w > 0. && v.z < 260.) {
      // Far down a straight road, in a race. Paint a few metres ahead gets a hundred
      // times the light of the road out there: the eye levels that.
      vec2 most = 170. * vec2(lampThrow(a,0.,lampData[3].w),lampThrow(b,0.,lampData[3].w));
      left += most.x / (1. + .3 * most.x); right += most.y / (1. + .3 * most.y);
    }
    if (left + right + skirt < 1e-4) return 0.;
    return lampData[6].w * (left * lampShade(v,-h) + right * lampShade(v,h) + skirt);
  }
  float ownLamps(vec3 place) { return ownAhead(lampFrame(place)); }
  /** Red on what is just behind the tail lamps, gone within a car's length. */
  float ownBehind(vec3 place) {
    if (lampData[7].w <= 0.) return 0.;
    vec3 d = place - lampData[7].xyz, way = lampData[${tailSlot}].xyz, high = lampData[2].xyz;
    float back = dot(d,way);
    if (back < -.3 || back > 4.5) return 0.;
    float side = max(0.,abs(dot(d,cross(high,way))) - lampData[${tailSlot}].w), up = dot(d,high) - back * dot(way,high);
    return lampData[7].w * smoothstep(-.3,.6,back) * (1. - smoothstep(.6,4.5,back)) * exp(-side * side / (.25 + .22 * max(0.,back))) * (1. - smoothstep(-.1,.7,up));
  }
  /** The driver's own lamps, white = 1: the cone before the machine, the red behind it. v is lampFrame(place), from is where the light comes from. */
  vec3 ownLight(vec3 place, vec3 v, out vec3 from) {
    from = lampData[0].xyz;
    if (v.z >= 0.) return lampData[6].rgb * ownAhead(v);
    from = lampData[7].xyz;
    return vec3(1.,.030,.018) * ownBehind(place);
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
    // Glass beads return a cone of a few degrees: nothing from close by, a spark from far off,
    // and from further than the cone lights the ground.
    vec3 v = lampFrame(place);
    float back = 0., q = v.x / (.4 + .45 * v.z);
    if (v.z > .5 && v.z < 260. && lampData[2].w > 0.) back = 160. * lampData[6].w * exp2(-q * q * q * q) * (1. - smoothstep(.12,.45,v.y / v.z)) / (pow(dot(v,v),.70) + 2.);
    back *= lampData[5].w * exp((dot(a,b) - 1.) * 420.);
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
  // lampFrom points where most of it comes from, in the axes of the valley.
  vec3 lampWash = vec3( 0. ), lampDiffuse = vec3( 0. ), lampSpecular = vec3( 0. ), lampWhole = vec3( 0. ), lampFrom = vec3( 0. );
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
    vec3 lampV = lampFrame( lampPlace ), lampAt;
    vec3 lampOwn = ownLight( lampPlace, lampV, lampAt ) * LAMP_OPEN;
    if ( lampOwn.r > 1e-4 ) {
      directLight.color = lampOwn;
      directLight.direction = normalize( normalize( ( viewMatrix * vec4( lampAt, 1. ) ).xyz - geometryPosition ) + geometryNormal * .34 );
      directLight.visible = true;
      lampWash = directLight.color * max( 0., dot( geometryNormal, directLight.direction ) );
      lampFrom = lampOwn.r * normalize( lampAt - lampPlace );
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
    #if NUM_SPOT_LIGHT_MAPS > 0
      vec3 lampSide, lampTone = otherLamps( spotLightMap[ 0 ], lampPlace, lampSide ) * LAMP_OPEN;
      if ( lampTone.r + lampTone.g + lampTone.b > 1e-4 ) {
        directLight.color = lampTone;
        directLight.direction = normalize( mat3( viewMatrix ) * normalize( lampSide ) + geometryNormal * .34 );
        directLight.visible = true;
        lampWash += lampTone * max( 0., dot( geometryNormal, directLight.direction ) );
        lampFrom += dot( lampTone, vec3( .33 ) ) * normalize( lampSide );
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
    vec3 from, toward, light = ownLight(place,lampFrame(place),from);
    if (light.r > 1e-4) light *= lampFacing(from - place,normal);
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
