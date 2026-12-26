import * as T from 'three'
import { farmLayers, farmSheets } from './farm-sheets'
import { span } from './farm-models'
import { roomGLSL } from './farm-rooms'
import { activeGraphics } from './graphics'
import { homesGLSL, homesLit } from './lit-homes'
import type { SkyLight } from './sky'

// One paint for everything that stands on a farm. Each corner says what it is
// made of (the order of SURFACES in art/blender/farms/kit.py), its colour, how
// open it is to the sky, where rain has run, what the lamps reach and how worn
// it is, so a whole house is one draw.

// Metres of one tile; roughness, relief, brightness and share of metal.
const table: Record<string, [layer: typeof farmLayers[number], u: number, v: number, rough: number, relief: number, tone: number, metal: number]> = {
  render: ['render', .9, .9, .93, .62, 1.1, 0],
  smooth: ['smooth', 1.7, 1.7, .84, .5, 1.1, 0],
  iron: ['iron', .608, 2.432, .46, .30, .62, .12],
  paint: ['paint', .6, 1.1, .42, .32, .8, 0],
  wood: ['wood', .34, 1.5, .82, .7, .95, 0],
  metal: ['metal', .8, .8, .44, .3, 1., .45],
  rubber: ['rubber', .5, .5, .68, .7, .9, 0],
  turf: ['turf', .7, .7, .97, 1.1, 1.8, 0],
  stone: ['stone', 1.1, 1.1, .9, 1., 1.5, 0],
  cloth: ['cloth', .22, .22, .95, .3, .8, 0],
  glass: ['smooth', 1.9, 1.9, .045, .015, 0, 0],
  lamp: ['smooth', 1, 1, .5, 0, 0, 0],
  snow: ['snow', 1.6, 1.6, .75, .5, .6, 0],
  ice: ['snow', .7, .7, .12, .4, .3, 0],
  earth: ['earth', .8, .8, .95, 1., 1.5, 0],
  leaf: ['turf', .4, .4, .8, .8, 1.4, 0],
}
export const farmSurfaces = Object.keys(table)
const surface = (name: string) => farmSurfaces.indexOf(name)
const list = (type: string, name: string, of: (row: typeof table[string]) => string) =>
  `const ${type} ${name}[${farmSurfaces.length}] = ${type}[${farmSurfaces.length}](${Object.values(table).map(of).join(', ')});\n`
const f = (x: number) => x.toFixed(4)

const head = /* glsl */`
  uniform highp sampler2DArray farmSheets;
  uniform float farmNight, farmRain, farmSnow;
  uniform vec4 farmLamp;
  uniform vec3 farmSkyLight, farmFill;
  flat varying int farmMake;
  varying vec2 farmAt;
  varying vec4 farmTint;
  varying vec3 farmMarks;
  varying vec3 farmUp;
  varying vec3 farmPlace;
  // How far this lamp, or this window, is on in its home, and the lamp of the yard.
  flat varying vec2 farmPower;
  ${list('int', 'farmLayer', r => String(farmLayers.indexOf(r[0])))}
  ${list('vec2', 'farmTile', r => `vec2(${f(1 / r[1])}, ${f(1 / r[2])})`)}
  ${list('vec4', 'farmLook', r => `vec4(${r.slice(3).map(x => f(x as number)).join(', ')})`)}
  vec2 farmLean = vec2(0.);
  float farmRough = .8, farmMetal = 0., farmOpen = 1., farmGloss = 1.;
  vec3 farmGlow = vec3(0.);
  ${roomGLSL}
`

// Colour, roughness, metal and slope, ahead of the lights.
const base = /* glsl */`
  {
    vec4 look = farmLook[farmMake];
    vec4 fine = texture(farmSheets, vec3(farmAt * farmTile[farmMake], float(farmLayer[farmMake])));
    vec3 broad = texture(farmSheets, vec3(farmAt * .137 + farmPlace.xz * .013, ${f(farmLayers.length - 1)})).rgb;
    vec3 wide = texture(farmSheets, vec3(farmAt.yx * .031 + .37, ${f(farmLayers.length - 1)})).rgb;
    float stain = farmMarks.x, wear = farmMarks.z, up = smoothstep(.35,.85,farmUp.y);
    vec3 col = farmTint.rgb;
    col *= 1. + (fine.b - .502) * 2. * look.z;
    farmLean = (fine.rg - .502) * 2. * look.y;
    farmRough = look.x + (.5 - fine.b) * .3;
    farmMetal = look.w;
    farmOpen = farmTint.a;
    if (farmMake == ${surface('render')} || farmMake == ${surface('smooth')}) {
      // Walls: the wash has faded in clouds, rain has drawn grey tears below
      // the sills, and earth and green have splashed up from the ground.
      // Lime wash is never as bright as paper, or the sun would burn it out.
      col *= .84 + .09 * (wide.b - .5) + .05 * (broad.b - .5);
      float tears = stain * (.07 + .27 * smoothstep(.34,.78,broad.g)) * (.75 + .5 * broad.r);
      vec3 grime = farmMake == ${surface('render')} ? vec3(.50,.485,.42) : vec3(.44,.43,.38);
      col = mix(col, col * grime, clamp(tears,0.,.85));
      col = mix(col, vec3(.105,.125,.062), smoothstep(.60,1.1,stain * .72 + broad.b * .5) * .42);
      if (farmMake == ${surface('render')}) {
        // A barn was cast in lifts between boards, and has been patched since.
        float old = smoothstep(.6,.85,wear), lift_ = abs(fract(farmAt.y / 1.05 + .08) - .5) * 1.05, thin = max(.012, fwidth(farmAt.y) * .8);
        float seam = (1. - smoothstep(thin, thin * 2.2, .525 - lift_)) * min(1., .012 / thin) * smoothstep(.30,.62,broad.r + .3 * wide.b);
        col *= 1. - old * (.20 * seam + .10 * smoothstep(.40,.75,wide.b) + .07 * smoothstep(.50,.80,broad.b));
        col = mix(col, col * vec3(.93,.94,.95) + .02, old * smoothstep(.60,.70,wide.r) * .35);
      }
      // Where feet and wheels go the skin is rubbed down to the stones.
      if (farmMake == ${surface('smooth')}) col *= 1. - wear * .18 * smoothstep(.42,.75,broad.b) * step(.45,wear);
      farmRough += .08 * stain;
    } else if (farmMake == ${surface('iron')}) {
      // Waves 76 mm apart and 18 mm deep, drawn as a slope that fades out
      // well before a wave is as narrow as three pixels, or it would shimmer.
      float wave = farmAt.x * ${f(1 / .076)}, px = fwidth(wave);
      float seen = 1. - smoothstep(.12,.31,px);
      farmLean.x += .68 * sin(wave * 6.2831853) * seen;
      farmOpen *= mix(.86, .79 + .21 * cos(wave * 6.2831853), seen);
      farmRough = mix(.62, .42, seen) + (.5 - fine.b) * .4;
      // Sun has bleached whole sheets differently.
      float sheet = fract(sin(dot(floor(vec2(farmAt.x * ${f(1 / .608)}, farmAt.y * ${f(1 / 2.432)})), vec2(12.99,78.23))) * 43758.5);
      col *= .93 + .14 * sheet * wear + .12 * (wide.b - .5);
      col = mix(col, vec3(dot(col,vec3(.33))) * 1.25, .22 * wear * smoothstep(.4,.8,broad.b + .3 * (sheet - .5)));
      float rust = smoothstep(1.02 - wear, 1.42 - wear, fine.a + .55 * broad.b + .25 * (broad.g - .5)) * smoothstep(.02,.3,wear);
      vec3 oxide = mix(vec3(.21,.070,.026), vec3(.34,.145,.055), broad.r);
      col = mix(col, oxide * (.8 + .5 * fine.b), rust * .88);
      farmRough = mix(farmRough,.92,rust);
      farmMetal *= 1. - rust;
    } else if (farmMake == ${surface('metal')}) {
      float rust = smoothstep(.95 - wear * .8, 1.3 - wear * .6, fine.a * .8 + .55 * broad.b) * smoothstep(.02,.25,wear);
      col = mix(col, mix(vec3(.19,.066,.025), vec3(.33,.14,.05), broad.r), rust * .9);
      col *= 1. - .3 * stain;
      farmRough = mix(farmRough,.93,rust);
      farmMetal *= 1. - rust;
    } else if (farmMake == ${surface('paint')}) {
      col *= .97 + .08 * (broad.b - .5);
      float bare = smoothstep(.55,.9,fine.a) * smoothstep(.3,.9,wear);
      col = mix(col, vec3(.30,.27,.22), bare * .8);
      col = mix(col, col * vec3(.60,.58,.50), stain * .7);
      farmRough = mix(farmRough,.85,bare);
    } else if (farmMake == ${surface('wood')}) {
      // Weather takes the paint off and leaves the silver of the wood.
      float bare = smoothstep(.62 - .35 * wear, .98 - .3 * wear, broad.g * .55 + broad.b * .35 + (fine.b - .5) * .5 + .25 * fine.a) * smoothstep(.05,.6,wear);
      col = mix(col, vec3(.255,.245,.225) * (.80 + .4 * fine.b), bare * .66);
      col = mix(col, vec3(.13,.14,.085), stain * .75);
    } else if (farmMake == ${surface('stone')}) {
      col = mix(col, mix(vec3(.42,.43,.36), vec3(.36,.30,.10), step(.6,broad.b)), fine.a * .55 * (.4 + .6 * up));
      col = mix(col, vec3(.08,.10,.035), smoothstep(.35,.8,stain + .4 * (broad.b - .5)));
    } else if (farmMake == ${surface('turf')} || farmMake == ${surface('leaf')}) {
      col *= vec3(.86,.9,.8) + vec3(.42,.26,.12) * wide.b * (.6 + .8 * fine.a);
    }
    if (farmMake != ${surface('glass')} && farmMake != ${surface('lamp')}) {
      // At night pale walls step back, so that the windows and the lamps speak.
      col *= 1. - .30 * farmNight * farmNight;
      // Rain soaks what drinks and shines on what does not.
      float drinks = smoothstep(.5,.85,look.x);
      col *= 1. - farmRain * mix(.12,.38,drinks) * (.6 + .4 * farmOpen);
      farmRough = mix(farmRough, farmRough * mix(.45,.62,drinks), farmRain * (.45 + .55 * up));
      if (farmSnow > 0. && farmMake != ${surface('snow')} && farmMake != ${surface('ice')}) {
        float lies = up * smoothstep(.34,.7,farmTint.a) * smoothstep(.16,.42, broad.b * .6 + wide.b * .5 + .3 * up - .28);
        // A dusting on every ledge and in the stipple of the walls.
        lies = max(lies, .5 * smoothstep(.02,.5,farmUp.y) * smoothstep(.5,.8,broad.b));
        // It slides off warm iron, so the farms keep the colour of their roofs.
        lies *= farmMake == ${surface('iron')} ? .16 : farmMake == ${surface('leaf')} ? .2 : 1.;
        if (farmMake == ${surface('leaf')}) col = mix(col, vec3(.40,.33,.19) * (.7 + .6 * fine.b), .75);
        vec4 crust = texture(farmSheets, vec3(farmPlace.xz * .62, ${f(farmLayers.indexOf('snow'))}));
        col = mix(col, vec3(.80,.85,.92) * (.94 + .12 * crust.b), lies);
        farmLean = mix(farmLean, (crust.rg - .502) * .7, lies);
        farmRough = mix(farmRough,.72,lies);
        farmMetal *= 1. - lies;
        farmOpen = mix(farmOpen, 1., lies * .5);
      }
    }
    if (farmMake == ${surface('snow')}) col *= .96 + .1 * broad.b;
    diffuseColor.rgb = col;
  }
`

// Slopes along the texture turned into a normal, as Three does for its maps.
const relief = /* glsl */`
  if (farmMake != ${surface('lamp')}) {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(farmAt), st1 = dFdy(farmAt);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 along = q1p * st0.x + q0p * st1.x, rise = q1p * st0.y + q0p * st1.y;
    float size = max(dot(along,along), dot(rise,rise));
    if (size > 0.) {
      float k = inversesqrt(size);
      normal = normalize(normal + (along * farmLean.x + rise * farmLean.y) * k);
    }
  }
`

const glow = /* glsl */`
  if (farmMake == ${surface('lamp')}) {
    // Unlit glass by day, a small hot light by night.
    totalEmissiveRadiance += diffuseColor.rgb * 5.5 * farmNight * farmPower.x;
    diffuseColor.rgb = mix(vec3(.62,.60,.54), diffuseColor.rgb * .6, farmNight * farmPower.x);
  } else if (farmMake == ${surface('glass')}) {
    vec3 inward = normalize(-farmUp), lens = normalize(farmPlace - cameraPosition);
    vec3 across = normalize(vec3(-inward.z,0.,inward.x) + vec3(1e-5,0.,0.));
    vec3 ray = vec3(dot(lens,across), dot(lens,cross(inward,across)) * -1., max(.05,dot(lens,inward)));
    float sheen = pow(1. - clamp(ray.z,0.,1.), 5.);
    totalEmissiveRadiance += farmRoom(farmAt, farmTint.rg * 2., farmTint.b, ray, farmMarks.x * farmPower.x, farmMarks.z) * (1. - .08 - .9 * sheen);
    diffuseColor.rgb = vec3(0.);
    farmOpen = max(farmOpen, .75);
  } else totalEmissiveRadiance += diffuseColor.rgb * farmMarks.y * farmMarks.y * farmNight * farmPower.x * vec3(1.9,1.12,.50);
`

const shade = /* glsl */`
  {
    // Light that has bounced once more between pale walls keeps corners open.
    vec3 tone = clamp(diffuseColor.rgb,0.,.9);
    vec3 open = max(vec3(farmOpen), ((farmOpen * (2.0404 * tone - .3324) - (4.7951 * tone - .6417)) * farmOpen + (2.7552 * tone + .6903)) * farmOpen);
    reflectedLight.indirectDiffuse *= open * farmFill;
    // Half of what a wall sees is grass and gravel, and that takes the blue out of its shade.
    reflectedLight.indirectDiffuse *= mix(vec3(1.10,1.,.84), vec3(1.), max(farmNight, smoothstep(.25,.8,abs(farmUp.y))));
    if (farmLamp.w > 0.) {
      // The lamp over the yard reaches the walls round it.
      vec3 to = farmLamp.xyz - farmPlace;
      float far2 = dot(to,to), face = dot(normalize((vec4(normal,0.) * viewMatrix).xyz), to * inversesqrt(far2));
      reflectedLight.directDiffuse += tone * vec3(1.,.72,.40) * farmLamp.w * farmPower.y * clamp(.12 + .88 * face,0.,1.) * (.4 + .6 * farmOpen) / (1. + .16 * far2) * smoothstep(900.,200.,far2);
    }
    reflectedLight.indirectSpecular *= clamp(pow(clamp(dot(normal,normalize(vViewPosition)),0.,1.) + farmOpen, exp2(-16. * material.roughness - 1.)) - 1. + farmOpen, 0., 1.);
    float sunny = smoothstep(.03,.30,farmOpen);
    reflectedLight.directDiffuse *= sunny;
    reflectedLight.directSpecular *= sunny;
  }
`

function replace(source: string, anchor: string, text: string) {
  const next = source.replace(anchor, () => text)
  if (next === source) throw Error('Three has moved ' + anchor)
  return next
}

/** How much of a lamp's light counts under each sky. */
export const lampShare = (light: SkyLight) => light === 'day' ? 0 : light === 'sunset' ? .5 : light === 'rain' ? .62 : 1

/** High gathers the light that comes from all sides from its own night sky. Medium has one bright room for it, whatever the hour, and in that the walls stood white at midnight. This makes a night of it. */
export const roomAtNight = [.04, .15, .34] as const
/** Under the northern lights the valley round a house is dark, and so is the house. */
export const nightFill = .62
/** What the walls keep, colour by colour, of the light that comes from all sides. */
export const wallTint = (light: SkyLight): readonly [number, number, number] => light === 'aurora' && activeGraphics().shader !== 'high' ? roomAtNight : [1, 1, 1]

/** For a film that lets the day come, or go, over a valley that was lit for the night: the walls follow the light it sets. 'aurora' is the night they were built with. */
export function wallsLight(world: T.Object3D | null | undefined) {
  const walls = new Map<{ value: T.Vector3 }, T.Vector3>()
  let previous: SkyLight = 'aurora'
  return (light: SkyLight) => {
    if (light === previous) return
    previous = light
    if (light !== 'aurora') world?.traverse(o => {
      for (const { userData } of [(o as T.Mesh).material ?? []].flat()) {
        const fill = userData.farm?.farmFill as { value: T.Vector3 } | undefined
        if (fill && !walls.has(fill)) walls.set(fill, fill.value.clone())
      }
    })
    for (const [{ value }, night] of walls) light === 'aurora' ? value.copy(night) : value.set(...wallTint(light)).multiplyScalar(nightFill)
  }
}

/** The way clothes blow, across and along the valley. */
const wind = ['.96', '.28']

export function farmSurface(light: SkyLight, winter = false, clock: T.IUniform<number> = { value: 0 }) {
  const material = new T.MeshStandardMaterial({ name: 'Farms · surfaces', roughness: .8 })
  const uniforms = {
    farmSheets: farmSheets.map,
    farmNight: { value: lampShare(light) },
    farmClock: clock,
    farmFill: { value: new T.Vector3(...wallTint(light)).multiplyScalar(light === 'aurora' ? nightFill : 1) },
    /** The lamp over the yard: where it hangs and how strong it is. */
    farmLamp: { value: new T.Vector4() },
    farmRain: { value: light === 'rain' ? 1 : 0 },
    farmSnow: { value: winter ? 1 : 0 },
    farmHomes: homesLit,
    farmSkyLight: { value: new T.Color(...({ day: [.62, .74, .92], sunset: [.62, .44, .40], rain: [.30, .35, .40], aurora: [.035, .055, .085] } as const)[light]) },
  }
  material.userData.farm = uniforms
  material.customProgramCacheKey = () => 'farm-surface'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = /* glsl */`
      attribute vec4 tint, make;
      attribute vec4 homeTurn;
      uniform float farmClock;
      flat varying int farmMake;
      flat varying vec2 farmPower;
      varying vec2 farmAt;
      varying vec4 farmTint;
      varying vec3 farmMarks, farmUp, farmPlace;
      ${homesGLSL}
    ` + replace(shader.vertexShader, '#include <begin_vertex>', /* glsl */`
      #include <begin_vertex>
      if (int(make.x * 255. + .5) == ${surface('cloth')} && make.w > 0.) {
        // Cloth on a line, wool on a wire: free at the foot, held above.
        float gust = .62 + .38 * sin(farmClock * .71 + position.x * .11) * sin(farmClock * .37 + 1.3);
        float slow = sin(farmClock * 2.3 + position.x * 1.9 + position.z * 1.3), quick = sin(farmClock * 6.1 + position.x * 4.1 + position.z * 3.3 - make.w * 3.);
        float out_ = make.w * gust * (.34 + .17 * slow + .07 * quick);
        transformed += vec3(${wind[0]},0.,${wind[1]}) * out_;
        transformed.y += out_ * out_ * .62;
      }
      vec3 home = vec3(0.,0.,1.);
      float homeCandle = 0.;
      if (homeTurn.y > 0.) {
        home = farmWay((modelMatrix * vec4(transformed,1.)).xz);
        homeCandle = farmCandle(homeTurn, normalize((mat3(modelMatrix) * normal).xz), home.xy);
        // A kilometre away the pane would be lost between two pixels. While its house is dark it keeps a size one can see.
        float away = distance(cameraPosition.xz, home.xy), grown = mix(clamp(away * .0006 / tint.r, 1., 4.), 1., home.z) - 1.;
        transformed += grown * vec3(normal.z * uv.x, uv.y, -normal.x * uv.x) * ${f(span)} + normal * min(1.,grown) * (.4 + .0015 * away);
      }
    `).replace('#include <project_vertex>', () => /* glsl */`
      #include <project_vertex>
      farmMake = int(make.x * 255. + .5);
      farmAt = uv * ${f(span)};
      // Paint is mixed by eye, light is not. A pane keeps its measures as they are.
      farmTint = vec4(farmMake == ${surface('glass')} ? tint.rgb : pow(tint.rgb,vec3(2.2)), tint.a);
      farmMarks = make.yzw;
      #ifdef USE_INSTANCING
        farmUp = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        farmPlace = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;
      #else
        farmUp = normalize(mat3(modelMatrix) * normal);
        farmPlace = (modelMatrix * vec4(transformed,1.)).xyz;
      #endif
      if (homeTurn.y <= 0.) home = farmWay(farmPlace.xz);
      float homeYard = farmOn(0., home.z);
      farmPower = vec2(homeTurn.x > 0. && homeTurn.x < 1. ? max(farmOn(homeTurn.x, home.z), homeCandle) : homeYard, homeYard);
    `)
    let s = head + shader.fragmentShader
    s = replace(s, '#include <map_fragment>', base)
    s = replace(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(farmRough,.04,1.);')
    s = replace(s, '#include <metalnessmap_fragment>', 'float metalnessFactor = farmMetal;')
    s = replace(s, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + relief)
    s = replace(s, '#include <emissivemap_fragment>', glow)
    // Two panes with air between them throw back three times what one skin does.
    s = replace(s, '#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nif (farmMake == ${surface('glass')}) material.specularColor = vec3(.12);`)
    s = replace(s, '#include <aomap_fragment>', shade)
    shader.fragmentShader = s
  }
  return material
}
