import * as T from 'three'
import type { BrakeAxle } from './brakes'
import { coachOf, plainCopies, type Coach } from './coachwork'
import { bakedLight } from './coachwork-body'
import { shutterSpeed, type RoadRim } from './road-rims'
import type { Steps } from './steps'
import { surround, surroundImage } from './surroundings'
import type { Tune } from './types'
import { roadWheelMotion } from './wheel'

// Real wheels for the road cars, drawn in art/blender/fleet/wheel.py: a forged
// casting with its lip and nuts, a tyre with its lugs cut out, a drilled disc
// and a calliper that stays still. The wheel of wheel.ts leaves the scene. It
// still shapes the distant copy of the car and the shadow.
//
// A picture is taken with the shutter open, so what turns must smear. The
// spokes give way to a surface that knows, for every radius, which part of the
// way round is metal, and so how much of the opening they covered meanwhile.

/** Every finish on a wheel. The number in a corner picks one. */
const kinds = ['flank', 'face', 'edge', 'lip', 'barrel', 'dark', 'cut', 'nut', 'accent', 'iron', 'black', 'hole', 'body', 'letters', 'seat', 'pin'] as const
type Kind = typeof kinds[number]
const code = (kind: Kind) => kinds.indexOf(kind)
const is = (...names: Kind[]) => names.map(name => `abs(partKind.z - ${code(name)}.) < .5`).join(' || ')
const tau = 2 * Math.PI, bins = 64
// Five arms are five soft blades at 50 km/h and close to a ring from 100.
export const exposure = 1 / 100

// Parts of the file as one geometry in the space of a wheel: half its width along x, its radius along y and z.
function piece(coach: Coach, names: readonly string[], tyre = false) {
  const { r, half } = coach.measure as unknown as { r: number, half: number }
  const found = coach.parts(names), count = found.reduce((n, { sheet }) => n + sheet.bake.length, 0)
  const position = new Float32Array(3 * count), normal = new Float32Array(3 * count), part = new Float32Array(count), bake = new Float32Array(count)
  const calm = new Float32Array(count), uv = new Float32Array(2 * count), index = new Uint32Array(found.reduce((n, { sheet }) => n + sheet.index.length, 0))
  let first = 0, corner = 0
  for (const { finish, sheet } of found) {
    const own = tyre ? ['rubber', 'tread', 'letters'].indexOf(finish) : kinds.indexOf(finish as Kind)
    for (let i = 0; i < sheet.bake.length; i++) {
      const at = first + i, [x, y, z] = sheet.normal.subarray(3 * i), long = Math.hypot(x * half, y * r, z * r)
      position.set([sheet.position[3 * i] / half, sheet.position[3 * i + 1] / r, sheet.position[3 * i + 2] / r], 3 * at)
      normal.set([x * half / long, y * r / long, z * r / long], 3 * at)
      // The cutter leaves flanks, faces and bright edges on one casting.
      part[at] = finish === 'alloy' ? sheet.uv[2 * i] : own
      bake[at] = sheet.bake[i]
    }
    // The shade a turning part gets is that of its whole way round.
    const rings = new Map<number, [sum: number, n: number]>(), ring = (i: number) => {
      const [x, y, z] = sheet.position.subarray(3 * i)
      return Math.round(Math.hypot(y, z) * 400) * 1000 + Math.round(x * 400)
    }
    for (let i = 0; i < sheet.bake.length; i++) {
      const own = rings.get(ring(i)) ?? [0, 0]
      own[0] += sheet.bake[i]
      own[1]++
      rings.set(ring(i), own)
    }
    for (let i = 0; i < sheet.bake.length; i++) {
      const [sum, n] = rings.get(ring(i))!
      calm[first + i] = sum / n
    }
    uv.set(sheet.uv, 2 * first)
    for (const i of sheet.index) index[corner++] = first + i
    first += sheet.bake.length
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(position, 3))
  g.setAttribute('normal', new T.BufferAttribute(normal, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.setAttribute('part', new T.BufferAttribute(part, 1))
  g.setAttribute('bake', new T.BufferAttribute(bake, 1))
  g.setAttribute('calm', new T.BufferAttribute(calm, 1))
  return g.setIndex(new T.BufferAttribute(index, 1))
}

/** Where the metal of a wheel is, for every radius: summed along the way from arm to arm, less the mean. The share of any stretch is then two looks at the table. */
export function armTable(rows: number, bins: number, row: (j: number) => Float32Array, pitch: (j: number) => number) {
  const sums = new Uint16Array(bins * rows * 2)
  for (let j = 0; j < rows; j++) {
    const metal = row(j), mean = metal.reduce((a, b) => a + b, 0) / bins
    let sum = 0
    for (let i = 0; i < bins; i++) {
      const step = (metal[i] - mean) * pitch(j) / bins
      sums[2 * (j * bins + i)] = T.DataUtils.toHalfFloat(sum + step / 2)
      sums[2 * (j * bins + i) + 1] = T.DataUtils.toHalfFloat(mean)
      sum += step
    }
  }
  const table = new T.DataTexture(sums, bins, rows, T.RGFormat, T.HalfFloatType)
  table.wrapS = T.RepeatWrapping
  table.magFilter = table.minFilter = T.LinearFilter
  table.needsUpdate = true
  return table
}

/** What the arms of a casting leave behind when it spins: a turned surface and, for every radius on it, where the metal is. */
function sweep(coach: Coach, style: string) {
  const { r, half } = coach.measure as unknown as { r: number, half: number }
  const { data, shape: [rows, wide], arms } = coach.table(style)
  const row = (j: number) => data.subarray(j * wide, (j + 1) * wide)
  // The arms begin where the first gap opens and end where the last one closes.
  let from = 0, to = rows - 1
  while (from < rows - 1 && row(from + 1)[2] > .995) from++
  while (to > 0 && row(to - 1)[2] > .995) to--
  const around = 72, position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  for (let j = 0; j <= to; j++) {
    const [radius, x] = row(j), before = row(Math.max(0, j - 1)), after = row(Math.min(to, j + 1))
    const slope = (after[1] - before[1]) / (after[0] - before[0]), long = Math.hypot(half, slope * r)
    // It covers the nuts, and beyond them lies on the metal.
    const lift = radius < .069 ? .0017 : .0003
    for (let i = 0; i <= around; i++) {
      const a = i * tau / around, y = Math.cos(a), z = Math.sin(a)
      position.push((x + lift) / half, y * radius / r, z * radius / r)
      normal.push(half / long, -slope * r * y / long, -slope * r * z / long)
      uv.push(0, (j + .5) / rows)
      if (i === around || j === to) continue
      const p = j * (around + 1) + i, q = p + around + 1
      index.push(p, q, p + 1, q, q + 1, p + 1)
    }
  }
  const surface = new T.BufferGeometry()
  surface.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  surface.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  surface.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  surface.setAttribute('bake', new T.Float32BufferAttribute(new Float32Array(position.length / 3).fill(1), 1))
  surface.setIndex(index)
  const table = armTable(rows, bins, j => row(j).subarray(3), () => tau / arms)
  table.name = 'Swept ' + style
  return { surface, table, arms, span: new T.Vector2(row(from)[0] / r, row(to)[0] / r) }
}

// Shapes are the same on every car, whatever its colours.
interface Shapes { rim: T.BufferGeometry, swept: ReturnType<typeof sweep> }
const shelf = new WeakMap<Coach, Map<string, unknown>>()
function kept<V>(coach: Coach, key: string, make: () => V) {
  let own = shelf.get(coach)
  if (!own) shelf.set(coach, own = new Map())
  if (!own.has(key)) own.set(key, make())
  return own.get(key) as V
}

// ---- colours ------------------------------------------------------------

type Look = [colour: T.Color, roughness: number, metalness: number]
function looks(rim: RoadRim, tune: Tune): Record<Kind, Look> {
  const c = (value: T.ColorRepresentation) => new T.Color(value), grey = (v: number) => c(0).setRGB(v, v * 1.02, v * 1.06)
  const face = c(rim.face), edge = c(rim.edge), cut = c(rim.cut)
  // White wheels are painted. All others are bare metal under a clear coat.
  const painted = (tune.finish ?? 'stock') === 'stock' && Math.min(face.r, face.g) > .6
  const front = face.clone().lerp(cut, painted ? .1 : .6)
  return {
    flank: painted ? [front.clone().multiplyScalar(.86), .36, .05] : [edge, .34, .62],
    face: painted ? [front, .29, .05] : [front, .25, .95],
    edge: painted ? [front, .24, .05] : [cut, .15, 1],
    lip: painted ? [front, .22, .05] : [grey(.80), .17, 1],
    barrel: [grey(.15), .42, .85], dark: [grey(.014), .3, .3], cut: [grey(.84), .13, 1], nut: [grey(.6), .2, 1],
    accent: [c(tune.accent), .36, .1], iron: [c(0).setRGB(.33, .322, .315), .34, .95], black: [grey(.011), .8, 0], hole: [grey(.004), .9, 0],
    body: [c(tune.accent), .3, .06], letters: [grey(.82), .5, 0], seat: [grey(.02), .4, .4], pin: [grey(.5), .24, 1],
  }
}

// ---- what the road leaves on it ------------------------------------------

/** Film, mud of the left and the right side, and mud on the tail (src/grime.ts), and the colours of both. */
export interface WheelDirt { load: T.IUniform<T.Vector4>, air: T.IUniform<T.Vector4>, tone: T.IUniform<T.Color>, earth: T.IUniform<T.Color> }
const clean = new T.Vector4(), used = new T.Vector4(.20), soot = new T.Color(.034, .028, .025)
/** Washed, as in the garage. Only the brakes have left a breath of their dust on the rear rims. */
const spotless = (rear = false): WheelDirt => ({ load: { value: rear ? used : clean }, air: { value: clean }, tone: { value: soot }, earth: { value: soot } })
const dirt = new WeakMap<T.Material, WheelDirt>()
/** Lets the metal of a wheel take the dirt of its car. No program changes: a clean wheel only carries none. */
export function soilWheel(material: T.Material, { load, air, tone, earth }: { load: T.Vector4, air: T.Vector4, tone: T.Color, earth: T.Color }) {
  const own = dirt.get(material)
  if (!own) return
  own.load.value = load
  own.air.value = air
  own.tone.value = tone
  own.earth.value = earth
}
/** For wheels that are drawn elsewhere (src/farm-wheel.ts): the metal is known to soilWheel from here on. */
export function wheelDirt(material: T.Material, side: number) {
  const film = spotless()
  dirt.set(material, film)
  return dirtUniforms(film, side)
}
const dirtUniforms = (own: WheelDirt, side: number) => ({ wheelLoad: own.load, wheelAir: own.air, wheelTone: own.tone, wheelEarth: own.earth, wheelSide: { value: side } })
export const dirtHeader = /* glsl */`
  uniform vec4 wheelLoad, wheelAir;
  uniform vec3 wheelTone, wheelEarth;
  uniform float wheelSide;
  float wheelFilm = 0., wheelMatt = .86;
  // It packs into the barrel and the corners. A spinning face throws most of it off again.
  vec3 soiled(vec3 metal, float ring, float hold) {
    float mud = wheelSide < 0. ? wheelLoad.y : wheelLoad.z;
    // Snow is thrown out into the bed of the rim, melts at the brake and freezes there.
    float ice = wheelAir.y * wheelLoad.x * smoothstep(.50,.70,ring);
    float thick = hold * (.95 * wheelLoad.x + 1.2 * mud) + 1.3 * ice;
    wheelFilm = 1. - exp(-thick);
    wheelMatt = .86 - .58 * ice;
    return mix(metal,mix(wheelTone * .86,wheelEarth,.75 * mud) * (1. + .35 * ice),wheelFilm);
  }
`

/** Dirt for plain metal that turns, such as the wheels of the motorbike. ring: GLSL for how far out a place is, 0 to 1. */
export function dirtyMetal(material: T.MeshStandardMaterial, ring: string) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey(), film = spotless()
  dirt.set(material, film)
  material.customProgramCacheKey = () => key + '-soiled'
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, dirtUniforms(film, 1))
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + dirtHeader)
      .replace('#include <roughnessmap_fragment>', `{ float out_ = ${ring}; diffuseColor.rgb = soiled(diffuseColor.rgb,out_,.40 + .5 * smoothstep(.5,.7,out_)); }
        float roughnessFactor = mix(roughness,wheelMatt,wheelFilm);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1. - wheelFilm);')
  }
}

// ---- the metal ----------------------------------------------------------

const metalVertex = /* glsl */`
  attribute float part, calm;
  uniform float wheelSpin;
  uniform vec3 wheelTint[${kinds.length}];
  uniform vec2 wheelGrain[${kinds.length}];
  varying vec3 partTint, partKind, axle, radial;
  varying vec2 wheelPoint;
`
const metalPlace = /* glsl */`
  #include <beginnormal_vertex>
  int kind = int(part + .5);
  partTint = wheelTint[kind];
  partKind = vec3(wheelGrain[kind],part);
  wheelPoint = position.yz;
  axle = normalMatrix * vec3(1.,0.,0.);
  radial = normalMatrix * vec3(0.,position.yz);
`
const metalHeader = /* glsl */`
  uniform float wheelSpin, armBlur;
  uniform vec2 armSpan;
  uniform vec4 brakeFrame;
  varying vec3 partTint, partKind, axle, radial;
  varying vec2 wheelPoint;
  ${surroundImage}
  ${dirtHeader}
`
const metalColour = /* glsl */`
  #include <color_fragment>
  float ring = length(wheelPoint), travel = smoothstep(2.,14.,wheelSpin);
  float gone = partKind.z < 2.5 ? (ring > armSpan.x && ring < armSpan.y ? armBlur : 0.) : ${is('nut', 'hole', 'pin', 'accent')} ? travel : 0.;
  // What replaces the arms lies over them before they go.
  gone = clamp(2. * gone - 1.,0.,1.);
  if (gone > 0. && (gone >= 1. || fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))) < gone)) discard;
  diffuseColor.rgb = partTint;
  bool iron = ${is('iron')};
  vec3 ember = vec3(0.);
  // The pads keep the disc bright.
  if (!iron) diffuseColor.rgb = soiled(diffuseColor.rgb,ring,${is('barrel', 'dark')} ? 1.1 : ${is('lip')} ? .50 : ${is('body', 'letters', 'seat', 'pin')} ? .38 : ${is('flank')} ? .75 : .42 + .5 * smoothstep(.55,.68,ring));
  if (iron) {
    // Scored by the pads. The four rows of holes run into rings.
    float fine = 1. - smoothstep(.002,.013,fwidth(ring)), score = sin(ring * 428.) * .07 + sin(ring * 191.) * .1;
    vec4 row = abs(ring - vec4(.3638,.4130,.4623,.5087));
    float drilled = dot(sqrt(max(vec4(9.2e-5) - row * row,0.)),vec4(1.)) * 10.19 / ring;
    diffuseColor.rgb *= (1. + fine * score) * (1. - .85 * travel * drilled);
    // Hard braking makes it glow, the outer edge first.
    float heat = smoothstep(.30,.95,brakeFrame.w), hot = heat * (.34 + .66 * smoothstep(.36,.5,ring));
    ember = vec3(2.3,.012 + .30 * hot * hot,.005 + .016 * hot * hot) * hot * hot * (1. + fine * score);
  }
  totalEmissiveRadiance += ember;
`
const metalNormal = /* glsl */`
  #include <normal_fragment_maps>
  if (iron) {
    // Fine grooves run round the disc, so light spreads across them in two fans.
    vec3 along = normalize(cross(axle,radial)), sight = normalize(vViewPosition);
    normal = normalize(mix(normal,cross(cross(along,sight),along),.45));
  }
`
// Where a cube of the surroundings is drawn for the paint, bare metal looks into it too.
const metalMirror = /* glsl */`
  #include <lights_fragment_maps>
  if (surroundOn > 0.) {
    vec3 ray = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,roughnessFactor * roughnessFactor)),viewMatrix);
    radiance = surroundLight(cameraPosition - vViewPosition * mat3(viewMatrix),ray,roughnessFactor * 6.);
  }
  // Metal looks like metal, even in the greenest field under the bluest sky.
  radiance = mix(radiance,vec3(dot(radiance,vec3(.2126,.7152,.0722))),iron ? .78 : ${is('lip', 'cut', 'edge')} ? .70 : .45);
`

interface Turning { spin: T.IUniform<number>, blur: T.IUniform<number>, span: T.IUniform<T.Vector2>, frame: T.IUniform<T.Vector4> }

function metal(look: Record<Kind, Look>, turning: Turning, side: number, rear = false) {
  // Its name lets the valley give it the filtered sky (valley-reflections.ts).
  const material = new T.MeshStandardMaterial({ name: 'Wheel and hub' })
  const own = { wheelTint: { value: kinds.map(kind => look[kind][0]) }, wheelGrain: { value: kinds.map(kind => new T.Vector2(look[kind][1], look[kind][2])) },
    wheelSpin: turning.spin, armBlur: turning.blur, armSpan: turning.span, brakeFrame: turning.frame }
  const film = spotless(rear)
  dirt.set(material, film)
  Object.assign(own, dirtUniforms(film, side))
  material.customProgramCacheKey = () => 'forged-metal'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surround, own)
    shader.vertexShader = metalVertex + shader.vertexShader.replace('#include <beginnormal_vertex>', metalPlace)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  openSky = mix(openSky,calm,smoothstep(2.,14.,wheelSpin));')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + metalHeader)
      .replace('#include <color_fragment>', metalColour)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(partKind.x,wheelMatt,wheelFilm);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = partKind.y * (1. - wheelFilm);')
      .replace('#include <normal_fragment_maps>', metalNormal)
      .replace('#include <lights_fragment_maps>', metalMirror)
  }
  return bakedLight(material)
}

// ---- the spokes at speed ------------------------------------------------

// Flat faces mirror what is beside the wheel. Their rolled edges turn to every side in the
// meantime and gather the whole sky.
const smearMirror = /* glsl */`
  #include <lights_fragment_maps>
  {
    vec3 out_ = inverseTransformDirection(geometryNormal,viewMatrix), above = normalize(out_ * .7 + vec3(0.,1.,0.)), sky = radiance;
    if (surroundOn > 0.) {
      vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
      radiance = surroundLight(point,inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix),roughnessFactor * 6.);
      sky = surroundLight(point,above,5.);
    }
    #ifdef USE_ENVMAP
      else sky = getIBLIrradiance((viewMatrix * vec4(above,0.)).xyz) * RECIPROCAL_PI;
    #endif
    radiance = mix(radiance,sky * 1.8,.5);
    radiance = mix(radiance,vec3(dot(radiance,vec3(.2126,.7152,.0722))),.72);
  }
`

function smear(look: Record<Kind, Look>, turning: Turning, phase: T.IUniform<number>, swept: Shapes['swept'], rim: RoadRim, side: number) {
  const [face, roughness, metalness] = look.face
  const material = new T.MeshStandardMaterial({ name: 'Wheel and hub', color: face, roughness: roughness + .05, metalness, transparent: true, depthWrite: false })
  const own = { armTable: { value: swept.table }, armFlank: { value: look.flank[0] }, armEdge: { value: look.edge[0] }, armSpan: turning.span,
    // Arms from here to the next like it, how many stand between, and the nuts.
    armCount: { value: new T.Vector3(swept.arms, ['fork', 'mesh', 'pair'].includes(rim.style) ? 2 : 1, rim.style === 'rally' || rim.style === 'clover' ? 4 : 5) },
    wheelSpin: turning.spin, armBlur: turning.blur, rimPhase: phase }
  const film = spotless()
  dirt.set(material, film)
  Object.assign(own, dirtUniforms(film, side))
  material.customProgramCacheKey = () => 'forged-smear'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surround, own)
    shader.vertexShader = 'varying vec3 axle, radial;\nvarying vec3 wheelPoint;\n' + shader.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */`
      #include <beginnormal_vertex>
      wheelPoint = vec3(position.yz,uv.y);
      axle = normalMatrix * vec3(1.,0.,0.);
      radial = normalMatrix * vec3(0.,position.yz);
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */`
      #include <common>
      uniform sampler2D armTable;
      uniform vec3 armFlank, armEdge, armCount;
      uniform float wheelSpin, armBlur, rimPhase;
      uniform vec2 armSpan;
      varying vec3 axle, radial, wheelPoint;
      ${surroundImage}
      ${dirtHeader}
    `).replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      {
        float ring = length(wheelPoint.xy), pitch = 6.2831853 / armCount.x, angle = atan(wheelPoint.y,wheelPoint.x);
        // Once the wheel turns too fast to follow, the lanes between the arms drift by at a calm pace (wheel.ts).
        if (wheelSpin * armCount.x >= ${shutterSpeed}.) angle += rimPhase / armCount.x;
        float arc = max(wheelSpin * ${exposure.toFixed(5)},1.5 * length(fwidth(wheelPoint.xy)) / ring);
        vec2 a = texture2D(armTable,vec2((angle + .5 * arc) / pitch,wheelPoint.z)).rg;
        vec2 b = texture2D(armTable,vec2((angle - .5 * arc) / pitch,wheelPoint.z)).rg;
        float share = clamp(a.g + (a.r - b.r) / arc,0.,1.);
        // Arms are deep: from the side their flanks close more of the gap.
        vec3 sight = normalize(vViewPosition), out_ = normalize(axle), along = normalize(cross(axle,radial));
        float lean = abs(dot(sight,along)) / max(abs(dot(sight,out_)),.1);
        float wall = min((1. - share) * .9,.070 * lean * armCount.y / (pitch * ring)) * step(armSpan.x,ring);
        diffuseColor.rgb = mix(diffuseColor.rgb,armEdge,.16);
        // The nuts of the hub leave one dim ring.
        float d = ring - .1623;
        diffuseColor.rgb *= 1. - .8 * armCount.z * sqrt(max(.00117 - d * d,0.)) / (3.1415927 * ring);
        diffuseColor.rgb = mix(armFlank * .5,diffuseColor.rgb,share / (share + wall));
        diffuseColor.rgb = soiled(diffuseColor.rgb,ring,.45 + .5 * smoothstep(.55,.68,ring));
        // A lens sees bright metal longer than the dark behind it.
        diffuseColor.a = pow(share + wall,.66) * min(2. * armBlur,1.);
      }
    `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness,wheelMatt,wheelFilm);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1. - wheelFilm);')
      .replace('#include <lights_fragment_maps>', smearMirror)
  }
  return bakedLight(material)
}

// ---- the tyre -----------------------------------------------------------

const tyrePlace = /* glsl */`
  #include <begin_vertex>
  {
    vec2 p = position.yz, down = vec2(-brakeFrame.x,brakeFrame.y);
    float r = length(p);
    // The lugs run together at speed. The casing swells until it closes the grooves.
    p *= 1. + uv.y * smoothstep(2.,24.,wheelSpin) / max(r,.01);
    r = length(p);
    float low = dot(down,p), load = tyreLoad * smoothstep(.73,.95,low);
    transformed.x *= 1. + .068 * load * smoothstep(.75,.875,r);
    // In a bend the road holds the tread while the rim pushes on: the outer tyre is dragged in under the car, the inner one out.
    transformed.x -= .32 * (tyreLoad - 1.) * smoothstep(.60,1.,low);
    transformed.yz = p + down * (smoothstep(.88,.985,low) * min(r - low,.024 * tyreLoad));
    tyreSection = vec4(position.x,r,low,part);
    tyreSkin = vec2(step(.0001,uv.y),part > .5 && part < 1.5 ? bake : 1.);
    if (part > .5 && wheelSpin >= (part > 1.5 ? 16. : 24.)) transformed = vec3(0.);
    // Nor does the shade of any one lug stay in its place. What closes a groove lies in the open.
    openSky = mix(openSky,mix(calm,1.,step(.0001,uv.y)),smoothstep(2.,24.,wheelSpin));
  }
`
const tyreColour = /* glsl */`
  #include <color_fragment>
  {
    float travel = smoothstep(2.,24.,wheelSpin), blurred = smoothstep(2.,14.,wheelSpin), across = abs(tyreSection.x), r = tyreSection.y;
    vec3 wall = vec3(.0145,.0155,.018), worn = vec3(.0265,.027,.0285), deep = vec3(.0032,.0034,.0037);
    // The word on the wall becomes a faint band.
    wall += tyreWord * .038 * blurred * smoothstep(.812,.828,r) * (1. - smoothstep(.872,.888,r));
    // Of the grooves only those that run round the tyre stay.
    float groove = min(abs(across - tyreLines.x),abs(across - tyreLines.y));
    vec3 run = mix(deep * 1.7,worn * .84,smoothstep(.013,.030,groove));
    vec3 skin = mix(wall,mix(deep,run,travel),tyreSkin.x);
    if (tyreSection.w > 1.5) skin = mix(tyreWord,wall,blurred);
    else if (tyreSection.w > .5) skin = mix(deep,worn,smoothstep(.25,.95,tyreSkin.y));
    diffuseColor.rgb = skin;
  }
`
const words = { standard: '#d9dee2', gravel: '#e3ac4e', slick: '#f1ead6' }
const lines = { standard: [.1518, .4420], gravel: [.0973, .4825], slick: [9, 9] }

function rubber(kind: Tune['tyres'], turning: Turning, load: T.IUniform<number>) {
  const material = new T.MeshStandardMaterial({ roughness: .84 })
  const own = { wheelSpin: turning.spin, brakeFrame: turning.frame, tyreLoad: load, tyreWord: { value: new T.Color(words[kind]) }, tyreLines: { value: new T.Vector2(...lines[kind]) } }
  // The key marks it for the dust and snow of tread-dust.ts.
  material.customProgramCacheKey = () => 'rolling-tire0-forged'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, own)
    shader.vertexShader = `attribute float part, calm;
      uniform float wheelSpin, tyreLoad;
      uniform vec4 brakeFrame;
      varying vec4 tyreSection;
      varying vec2 tyreSkin;
    ` + shader.vertexShader.replace('#include <begin_vertex>', tyrePlace)
    shader.fragmentShader = `uniform float wheelSpin;
      uniform vec3 tyreWord;
      uniform vec2 tyreLines;
      varying vec4 tyreSection;
      varying vec2 tyreSkin;
    ` + shader.fragmentShader.replace('#include <color_fragment>', tyreColour).replace('#include <opaque_fragment>', /* glsl */`
      // The road and the arch keep light from either end.
      outgoingLight *= 1. - .76 * smoothstep(.76,1.,tyreSection.z) - .61 * smoothstep(.36,.94,-tyreSection.z);
      #include <opaque_fragment>
    `)
  }
  return bakedLight(material)
}

// ---- putting it together ------------------------------------------------

const plains = new WeakMap<T.Object3D, T.Group>()
/** The simple wheel a modelled one took the place of, for the distant copy of the car. */
export const plainWheel = (wheel: T.Object3D) => plains.get(wheel)
/** Another workshop's wheel hands in the simple one it replaced (farm-wheel.ts). */
export const standIn = (wheel: T.Object3D, plain: T.Group) => { plains.set(wheel, plain) }

// Only its outline matters.
function shade(wheel: T.Group) {
  const parts = wheel.children.slice(0, 2).map(o => (o as T.Mesh).geometry as T.BufferGeometry)
  const g = new T.BufferGeometry(), index: number[] = [], position: number[] = []
  for (const part of parts) {
    const first = position.length / 3
    for (const v of part.attributes.position.array) position.push(v)
    for (const i of part.index!.array) index.push(first + i)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  return g.setIndex(index)
}

/** Puts real parts on a wheel of wheel.ts and its hub. Returns what to call after each setWheelSpeed. */
// What every wheel of a kind shares.
const sweptOf = (coach: Coach, style: string) => kept(coach, 'swept ' + style, () => sweep(coach, style))
const outlineOf = (coach: Coach, style: string, kind: string, wheel: T.Group) => kept(coach, 'shade ' + style + kind, () => shade(wheel))
const castingOf = (coach: Coach, style: string) => kept(coach, 'rim ' + style, () => piece(coach, ['', style]))
const tyreOf = (coach: Coach, kind: string, hand: string, outline: ReturnType<typeof shade>) => kept(coach, 'tyre ' + kind + hand, () => {
  const g = piece(coach, [kind, kind + ' ' + hand], true)
  plainCopies.set(g, { rise: 0, shade: outline })
  return g
})

/** Makes the shared parts one at a time, for forgeWheel to find. */
export function* forgeSteps(wheel: T.Group, side: -1 | 1, tune: Tune): Steps<void> {
  const coach = coachOf('wheels'), motion = roadWheelMotion(wheel)
  if (!coach || !motion || !wheel.parent) return
  const { style } = motion.rim, kind = tune.tyres ?? 'standard'
  sweptOf(coach, style)
  yield
  const outline = outlineOf(coach, style, kind, wheel)
  yield
  tyreOf(coach, kind, side > 0 ? 'right' : 'left', outline)
  yield
  castingOf(coach, style)
  yield
}

export function forgeWheel(wheel: T.Group, side: -1 | 1, axle: BrakeAxle, tune: Tune): (() => void) | undefined {
  const coach = coachOf('wheels'), motion = roadWheelMotion(wheel)
  if (!coach || !motion || !wheel.parent) return
  const { rim, spin, phase, frame, load } = motion, { style } = rim, kind = tune.tyres ?? 'standard', hand = side > 0 ? 'right' : 'left'
  const swept = sweptOf(coach, style), look = looks(rim, tune)
  const turning: Turning = { spin, frame, blur: { value: 0 }, span: { value: swept.span } }

  const plain = new T.Group()
  plain.name = wheel.name
  const outline = outlineOf(coach, style, kind, wheel)
  plain.add(...wheel.children)
  plains.set(wheel, plain)
  const mesh = (name: string, geometry: T.BufferGeometry, material: T.Material, shadow: boolean) => {
    const o = new T.Mesh(geometry, material)
    o.name = name
    // Shadows.prepare enables opaque metals unless their material opts out.
    // The tyre already casts the complete wheel outline, hub included.
    if (!shadow) material.userData.castShadow = false
    o.castShadow = shadow
    o.receiveShadow = true
    o.userData.forged = true
    return o
  }
  const tyre = tyreOf(coach, kind, hand, outline), casting = castingOf(coach, style)
  const layer = mesh('Swept spokes', swept.surface, smear(look, turning, phase, swept, rim, side), false)
  layer.visible = false
  wheel.add(mesh('Tire', tyre, rubber(kind, turning, load), true), mesh('Wheel and hub', casting, metal(look, turning, side, axle === 'rear'), false), layer)

  // Six pistons, behind the front axle and ahead of the rear one. They do not turn.
  const still: Turning = { ...turning, spin: { value: 0 }, blur: { value: 0 } }
  const calliper = mesh('Calliper', kept(coach, 'calliper ' + hand, () => piece(coach, ['calliper', 'calliper ' + hand])), metal(look, still, side), false)
  calliper.scale.copy(wheel.scale)
  if (axle === 'rear') calliper.rotation.x = Math.PI
  wheel.parent.add(calliper)

  const pitch = tau / swept.arms
  return () => {
    // An arm has blurred once it crosses a good part of its own width while the shutter is open.
    turning.blur.value = T.MathUtils.smoothstep(spin.value * exposure, .045 * pitch, .10 * pitch)
    layer.visible = turning.blur.value > 0
  }
}
