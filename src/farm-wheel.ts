import * as T from 'three'
import { coachOf, plainCopies, type Coach, type Sheet } from './coachwork'
import { bakedLight } from './coachwork-body'
import { dirtHeader, standIn, wheelDirt } from './forged-wheel'
import { activeGraphics } from './graphics'
import { grainSteps } from './machine-finish'
import { rimColours } from './road-rims'
import { drain } from './steps'
import { surround, surroundImage, Surroundings } from './surroundings'
import type { Tune } from './types'
import { tractorRoll } from './wheel'

// Tyres that dig and rims that carry a plough, from art/blender/machines/farm.py.
// The file holds one pitch of every tread; here the pitches go round the tyre.
//
// Lugs a hand high make the outline of a tractor. At a walk they bite, one
// after the other. At speed the shutter draws each one out until it nearly
// meets the next, and what is left of the grooves rolls by at a pace a screen
// can show, instead of flickering or standing still.

const tau = 2 * Math.PI, exposure = 1 / 75
const kinds = ['gutter', 'dish', 'bright', 'nut', 'accent', 'iron', 'dark', 'letter'] as const
interface Size { r: number, w: number, pitches: Record<Tread, number>, rim: string }
interface Measure { wheels: Record<string, Size> }
type Tread = 'standard' | 'gravel' | 'slick' | 'rib'

const shelf = new WeakMap<Coach, Map<string, T.BufferGeometry>>()
function kept(coach: Coach, key: string, make: () => T.BufferGeometry) {
  let own = shelf.get(coach)
  if (!own) shelf.set(coach, own = new Map())
  if (!own.has(key)) own.set(key, make())
  return own.get(key)!
}

/** Sheets in the space of a wheel, half its width along x and its radius along y and z, each laid round so many times. */
function around(sheets: readonly { sheet: Sheet, times: number, turned?: boolean }[], { r, w }: Pick<Size, 'r' | 'w'>) {
  const count = sheets.reduce((n, s) => n + s.sheet.bake.length * s.times, 0), corners = sheets.reduce((n, s) => n + s.sheet.index.length * s.times, 0)
  const position = new Float32Array(3 * count), normal = new Float32Array(3 * count), uv = new Float32Array(2 * count), bake = new Float32Array(count), index = new Uint32Array(corners)
  let first = 0, corner = 0
  for (const { sheet, times, turned } of sheets) for (let t = 0; t < times; t++) {
    const n = sheet.bake.length, c = Math.cos(t * tau / times), s = Math.sin(t * tau / times), h = w / 2
    for (let i = 0; i < n; i++) {
      const at = 3 * (first + i), [x, y, z0] = sheet.position.subarray(3 * i, 3 * i + 3), [nx, ny, nz0] = sheet.normal.subarray(3 * i, 3 * i + 3)
      // Lettering for the other side of the tractor runs the other way round.
      const z = turned ? -z0 : z0, nz = turned ? -nz0 : nz0
      position[at] = x / h
      position[at + 1] = (y * c - z * s) / r
      position[at + 2] = (y * s + z * c) / r
      const u = nx * h, v = (ny * c - nz * s) * r, q = (ny * s + nz * c) * r, long = Math.hypot(u, v, q) || 1
      normal[at] = u / long; normal[at + 1] = v / long; normal[at + 2] = q / long
      uv[2 * (first + i)] = sheet.uv[2 * i]; uv[2 * (first + i) + 1] = sheet.uv[2 * i + 1]
      bake[first + i] = sheet.bake[i]
    }
    for (let i = 0; i < sheet.index.length; i += 3) {
      index[corner++] = first + sheet.index[i]
      index[corner++] = first + sheet.index[turned ? i + 2 : i + 1]
      index[corner++] = first + sheet.index[turned ? i + 1 : i + 2]
    }
    first += n
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(position, 3))
  g.setAttribute('normal', new T.BufferAttribute(normal, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setAttribute('bake', new T.BufferAttribute(bake, 1))
  return g.setIndex(new T.BufferAttribute(index, 1))
}

// ---- rubber ---------------------------------------------------------------

interface Roll { frame: T.IUniform<T.Vector3>, load: T.IUniform<number> }

// Where the ground is, in the frame of the turning wheel.
const settle = /* glsl */`
    vec2 p = position.yz, down = vec2(-farmRoll.x,farmRoll.y);
    // A bar smears along its way, its flanks before its tip.
    float draw = (uv.x - 1.) / .45 * step(.5,uv.x) * step(uv.x,1.5) * farmSmear * smoothstep(8.,32.,farmRoll.z);
    p = p * cos(draw) + vec2(-p.y,p.x) * sin(draw);
    float r = length(p), low = dot(down,p), load = farmLoad * smoothstep(.60,.96,low);
    // Rubber gives: the wall bulges and the lugs lie flat for a moment.
    transformed.x *= 1. + .075 * load * smoothstep(.52,.70,r) * (1. - .55 * smoothstep(.80,.92,r));
    transformed.yz = p + down * (smoothstep(.90,.985,low) * min(r - low,.036 * farmLoad));
    farmSection = vec4(position.x,r,low,atan(p.y,p.x));
    farmPlace = vec3(position.x * farmSize.y,position.yz * farmSize.x);
`
const rubberVertex = /* glsl */`
  uniform vec3 farmRoll;
  uniform vec2 farmSize;
  uniform float farmLoad, farmSmear;
  varying vec4 farmSection;
  varying vec3 farmPlace;
  varying vec2 farmPart;
`
const rubberHeader = /* glsl */`
  uniform vec3 farmRoll, farmWord;
  uniform float wheelSpin, farmHold;
  uniform highp sampler3D grain;
  varying vec4 farmSection;
  varying vec3 farmPlace;
  varying vec2 farmPart;
`
const rubberColour = /* glsl */`
  #include <color_fragment>
  float farmLift = 0.;
  {
    float ring = farmSection.y;
    bool lug = farmPart.x > .5 && farmPart.x < 1.5, word = farmPart.x > 1.5;
    // What turns too fast to follow leaves rings.
    float still = 1. - smoothstep(3.,14.,wheelSpin);
    vec3 place = mix(vec3(farmPlace.x,length(farmPlace.yz),.37),farmPlace,step(.5,still));
    vec4 mid = mix(vec4(.5),texture(grain,place * 4.3),abs(still * 2. - 1.) * (.45 + .55 * still)), fine_ = mix(vec4(.5),texture(grain,place * 19. + .3),still);
    vec3 wall = vec3(.0125,.0130,.0142) * (.86 + .30 * mid.g), tip = vec3(.030,.0295,.0290) * (.75 + .5 * fine_.g), deep = vec3(.0065,.0066,.0070);
    vec3 skin = wall;
    // Fields and gravel: earth packed between the lugs, a dry film on the wall that thins towards the rim.
    vec3 earth = mix(vec3(.070,.049,.031),vec3(.128,.099,.069),mid.r);
    if (lug) {
      float worn = smoothstep(.90,1.,farmPart.y);
      skin = mix(deep * 1.8,wall,smoothstep(0.,.5,farmPart.y));
      skin = mix(skin,tip,worn);
      // Stones chew the edges.
      farmLift = .0009 * fine_.g * (1. - .5 * worn) + .0022 * smoothstep(.58,.70,mid.g) * smoothstep(.55,1.,farmPart.y);
      skin = mix(skin,earth,(1. - smoothstep(.0,.62,farmPart.y + (mid.r - .5) * .30)) * .62);
      skin = mix(skin,earth * .8,.10 * mid.r);
      skin = mix(skin,mix(tip,earth,.18) * (.55 + .45 * farmPart.y),.55 * (1. - still));
    } else {
      float bed = farmPart.y;
      // Smooth rubber keeps none of it.
      vec3 packed_ = mix(mix(tip,deep,farmHold),earth,(.16 + .50 * smoothstep(.25,.95,mid.r + .30 * fine_.g)) * farmHold);
      skin = mix(wall,mix(packed_,mix(deep,earth,.36 * farmHold),1. - still),bed);
      float film = smoothstep(.62,.86,ring + (mid.r - .5) * .16) * (1. - bed) * .20 + .06 * mid.r;
      skin = mix(skin,earth,film * (.55 + .45 * fine_.g));
      farmLift = .0030 * bed * mid.g + .0007 * fine_.g;
    }
    if (word) skin = mix(farmWord * (.72 + .4 * mid.g),wall + farmWord * .10,smoothstep(3.,15.,wheelSpin));
    diffuseColor.rgb = skin;
  }
`
const relief = /* glsl */`
  #include <normal_fragment_maps>
  {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), s = cross(dy,normal), t = cross(normal,dx);
    float area = dot(dx,s);
    vec3 slope = (dFdx(farmLift) * s + dFdy(farmLift) * t) * sign(area) / max(abs(area),1e-9);
    normal = normalize(normal - slope * min(1.,.5 / max(length(slope),1e-4)) * (1. - smoothstep(6.,20.,wheelSpin)));
  }
`
const ground = /* glsl */`
  // The road and the mudguard keep light from either end.
  outgoingLight *= 1. - .70 * smoothstep(.74,1.,farmSection.z) - .30 * smoothstep(.45,.95,-farmSection.z);
  #include <opaque_fragment>
`

const words = { standard: '#c9cdd0', gravel: '#d9a03c', slick: '#efe7d2', rib: '#efe7d2' }

function rubber(size: Size, tread: Tread, roll: Roll, spin: T.IUniform<number>) {
  const material = new T.MeshStandardMaterial({ roughness: .86 })
  const own = { farmRoll: roll.frame, farmLoad: roll.load, farmSize: { value: new T.Vector2(size.r, size.w / 2) }, wheelSpin: spin,
    farmWord: { value: new T.Color(words[tread]) }, farmSmear: { value: tread === 'gravel' ? .030 : .062 }, farmHold: { value: tread === 'slick' ? .22 : tread === 'rib' ? .45 : 1 },
    grain: { value: drain(grainSteps()) }, treadPhase: roll.frame }
  // The key and the phase mark it for the dust and snow of tread-dust.ts.
  material.customProgramCacheKey = () => 'rolling-tire1-farm'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, own)
    shader.vertexShader = rubberVertex + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  {\n' + settle + '    farmPart = uv;\n  }')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + rubberHeader).replace('#include <color_fragment>', rubberColour)
      .replace('#include <normal_fragment_maps>', relief).replace('#include <opaque_fragment>', ground)
  }
  return bakedLight(material)
}

// ---- metal ----------------------------------------------------------------

type Look = readonly [colour: T.ColorRepresentation, roughness: number, metalness: number]
export type RimLooks = Record<typeof kinds[number], Look>
function looks(tune: Tune, style: string, red: string): RimLooks {
  const finish = tune.finish ?? 'stock', own = finish === 'stock' ? undefined : rimColours[finish]
  const face: Look = own ? [own.face, .30, .72] : style === 'mesh' ? [0xc98d3a, .30, .78] : style === 'rally' ? [0xe6e6e0, .34, .04] : [0xa9adae, .40, .34]
  const cut: Look = own ? [own.cut, .18, .95] : [0xd9dde0, .16, .95]
  return { gutter: face, dish: face, bright: cut, nut: [0xb9b7ab, .34, .9], accent: [tune.accent, .36, .05], iron: [red, .42, .05], dark: [0x040405, .95, 0], letter: [0xe9dec1, .5, 0] }
}

const metalHeader = /* glsl */`
  uniform vec3 rimTint[${kinds.length}];
  uniform vec2 rimGrain[${kinds.length}];
  uniform float wheelSpin, rimBlur;
  uniform highp sampler3D grain;
  varying vec3 farmPlace;
  varying vec2 farmPart;
  float farmHash() { return fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }
  float rimMetal = 0.;
  ${dirtHeader}
  ${surroundImage}
`
const metalColour = /* glsl */`
  #include <roughnessmap_fragment>
  {
    #ifdef RIM_TURNS
      if (rimBlur > 0. && (rimBlur >= 1. || farmHash() < rimBlur)) discard;
    #endif
    #ifdef RIM_SWEPT
      if (rimBlur < 1. && farmHash() >= rimBlur) discard;
    #endif
    int kind = int(clamp(farmPart.x,0.,${kinds.length}.-.01));
    float worn = clamp((fract(farmPart.x) - .04) / .9,0.,1.), rough = rimGrain[kind].x;
    vec3 base = rimTint[kind];
    rimMetal = rimGrain[kind].y;
    vec4 mid = texture(grain,farmPlace * 6.1), close_ = texture(grain,farmPlace * 27.);
    #ifdef RIM_SWEPT
      // Gaps and metal of one ring melt together. A lens keeps more of the metal.
      float metal_ = pow(clamp(farmPart.y,0.,1.),.72);
      base *= mix(.10,1.,metal_);
      rough = mix(rough,.6,.4);
      worn = 0.;
    #endif
    float edge = worn * .62 + (mid.g - .5) * .80 + (close_.g - .5) * .5, bare = smoothstep(.52,.58,edge);
    base = mix(base,mix(vec3(.12,.10,.09),vec3(.16,.066,.026),smoothstep(.35,.7,mid.r)),bare);
    rimMetal = mix(rimMetal,.4,bare);
    // Mud creeps out from under the tyre and lies in the dish.
    float ring = length(farmPlace.yz) / farmReach, dirt = (1. - smoothstep(.12,.70,openSky)) * (.35 + .65 * mid.r) * .75;
    dirt = max(dirt,smoothstep(.38,.50,ring + (mid.g - .5) * .12) * .42 * smoothstep(.3,.7,mid.g + .2 * close_.g));
    base = mix(base,vec3(.110,.080,.052),dirt * .8);
    rough = mix(rough,.80,max(bare,dirt));
    rimMetal *= 1. - dirt;
    // What this race has laid on it: thick round the lip, thin where the dish turns fast.
    base = soiled(base,ring,.45 + .75 * smoothstep(.34,.52,ring) + .4 * (1. - openSky));
    rough = mix(rough,.86,wheelFilm);
    rimMetal *= 1. - wheelFilm;
    // Inboard the drum and the axle keep it dark and dirty.
    float inner = 1. - smoothstep(-.45,.05,farmPlace.x / farmHalf);
    diffuseColor.rgb = mix(base,vec3(.045,.036,.027),inner * .88);
    rimMetal *= 1. - inner;
    roughnessFactor = mix(rough,.9,inner);
  }
`
const metalMirror = /* glsl */`
  #include <lights_fragment_maps>
  if (surroundOn > 0.) {
    vec3 ray = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,roughnessFactor * roughnessFactor)),viewMatrix);
    radiance = mix(radiance,surroundLight(cameraPosition - vViewPosition * mat3(viewMatrix),ray,roughnessFactor * 7.),1. - smoothstep(.45,.70,roughnessFactor));
  }
`
type Phase = 'still' | 'turns' | 'swept'
/** reach is the radius of the tyre and half the width that lies in the dark on its inner side, both in metres. */
export function rimMetal(size: Pick<Size, 'r' | 'w'>, look: RimLooks, spin: T.IUniform<number>, blur: T.IUniform<number>, phase: Phase, side: number, reach = size.r, half = size.w / 2) {
  // Its name lets the valley give it the filtered sky (valley-reflections.ts).
  const material = new T.MeshStandardMaterial({ name: 'Wheel and hub', metalness: 1 }), live = Surroundings.live
  const own = { rimTint: { value: kinds.map(kind => new T.Color(look[kind][0])) }, rimGrain: { value: kinds.map(kind => new T.Vector2(look[kind][1], look[kind][2])) },
    wheelSpin: spin, rimBlur: blur, grain: { value: drain(grainSteps()) }, farmSize: { value: new T.Vector2(size.r, size.w / 2) }, farmReach: { value: reach }, farmHalf: { value: half },
    ...wheelDirt(material, side) }
  material.customProgramCacheKey = () => 'farm-metal-' + phase + (live ? '-live' : '')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surround, own)
    shader.vertexShader = 'uniform vec2 farmSize;\nvarying vec3 farmPlace;\nvarying vec2 farmPart;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  farmPlace = vec3(position.x * farmSize.y,position.yz * farmSize.x);\n  farmPart = uv;')
    shader.fragmentShader = (phase === 'turns' ? '#define RIM_TURNS\n' : phase === 'swept' ? '#define RIM_SWEPT\n' : '')
      + shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float farmReach, farmHalf;\n' + metalHeader).replace('#include <roughnessmap_fragment>', metalColour)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= rimMetal;')
        .replace('#include <lights_fragment_maps>', live ? metalMirror : '#include <lights_fragment_maps>')
  }
  return bakedLight(material)
}

// ---- putting it together --------------------------------------------------

const names: Record<string, readonly [front: string, rear: string]> = {
  massey: ['massey front', 'massey rear'], 'massey-rally': ['rally front', 'massey rear'], 'massey-rod': ['rod front', 'rod rear'],
  'massey-super': ['super front', 'super rear'], 'massey-max': ['max front', 'max rear'],
}

export type FarmWheel = (dt: number, speed: number, load?: number) => void
/** Puts real rubber and steel on a wheel of wheel.ts. Returns what to call after each setWheelSpeed. */
export function farmWheel(wheel: T.Group, side: -1 | 1, front: boolean, carId: string, tune: Tune, red: string): FarmWheel | undefined {
  const coach = coachOf('farm'), frame = tractorRoll(wheel), name = names[carId]?.[front ? 0 : 1]
  if (!coach || !frame || !name || activeGraphics().model === 'low') return
  const size = (coach.measure as unknown as Measure).wheels[name], kind = tune.tyres ?? 'standard', style = tune.rim ?? 'stock'
  if (!size) return
  // The drag tractors steer on ribs.
  const tread: Tread = kind === 'slick' ? 'slick' : front && ['massey-rod', 'massey-super', 'massey-max'].includes(carId) ? 'rib' : kind
  const lugged = tread === 'standard' || tread === 'gravel', cast = (coach.measure as unknown as Measure).wheels[size.rim] ?? size
  const sheet = (kit: string) => coach.parts([kit])[0]?.sheet
  const ring = sheet(name + ' ' + tread), word = sheet(name + ' ' + (lugged ? 'standard' : 'slick') + ' word')
  const still = sheet(size.rim + ' ' + style), turns = sheet(size.rim + ' ' + style + '~turning'), swept = sheet(size.rim + ' ' + style + '~swept')
  if (!ring || !still || !turns || !swept) return

  const plain = new T.Group()
  plain.name = wheel.name
  plain.add(...wheel.children)
  standIn(wheel, plain)
  const outline = kept(coach, 'shade ' + name + tread, () => around([{ sheet: ring, times: size.pitches[tread] }], size))
  const mesh = (title: string, geometry: T.BufferGeometry, material: T.Material, shadow: boolean) => {
    const o = new T.Mesh(geometry, material)
    o.name = title
    o.castShadow = shadow
    o.receiveShadow = true
    o.userData.forged = true
    wheel.add(o)
    return o
  }
  const spin: T.IUniform<number> = { get value() { return frame.value.z }, set value(_) { /* wheel.ts keeps it */ } }
  const blur = { value: 0 }, roll: Roll = { frame: { value: new T.Vector3(1, 0, 0) }, load: { value: 1 } }
  const tyre = kept(coach, 'tyre ' + name + tread + side, () => {
    const g = around([{ sheet: ring, times: size.pitches[tread] }, ...word ? [{ sheet: word, times: 1, turned: side < 0 }] : []], size)
    plainCopies.set(g, { rise: 0, shade: outline })
    return g
  })
  const casing = mesh('Tire', tyre, rubber(size, tread, roll, spin), true)
  const look = looks(tune, style, red), own = (part: string, s: Sheet) => kept(coach, size.rim + style + part, () => around([{ sheet: s, times: 1 }], cast))
  mesh('Wheel and hub', own('still', still), rimMetal(size, look, spin, blur, 'still', side), false)
  const dish = mesh('Dish', own('turns', turns), rimMetal(size, look, spin, blur, 'turns', side), true), smear = mesh('Swept dish', own('swept', swept), rimMetal(size, look, spin, blur, 'swept', side), false)
  smear.visible = false
  const arms = style === 'rally' ? 12 : 8, pitch = tau / arms
  // A pitch may move on by a third from one frame to the next. Faster than that it seems to stop or run back.
  const eye = tau / size.pitches[tread] * .33 * 60
  let angle = 0
  return (dt, speed, load = 1) => {
    const rate = Math.abs(speed) / size.r
    blur.value = T.MathUtils.smoothstep(rate * exposure, .10 * pitch, .34 * pitch)
    smear.visible = blur.value > 0
    dish.visible = blur.value < 1
    roll.load.value = load
    if (lugged) {
      angle = speed ? (angle - Math.sign(speed) * Math.min(rate, eye) * dt) % tau : dt ? angle : wheel.rotation.x
      casing.rotation.x = angle - wheel.rotation.x
    }
    const turn = wheel.rotation.x + casing.rotation.x
    roll.frame.value.set(Math.cos(turn), Math.sin(turn), rate)
  }
}
