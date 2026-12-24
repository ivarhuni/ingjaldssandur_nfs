import * as T from 'three'
import { moving, type Mover } from './coach-parts'
import { plainCopies } from './coachwork'
import { bakedLight } from './coachwork-body'
import { rimMetal, type RimLooks } from './farm-wheel'
import { fastNormals } from './fast-normals'
import { standIn } from './forged-wheel'
import { bikeRadius, bikeWheel, wheelWidth } from './motorbike-wheel'
import { roadRim } from './road-rims'
import type { Tune } from './types'

// The wheels of the modelled Surtur (art/blender/machines/surtur.py): cast
// spokes, floating discs and a sprocket with teeth from the file, and round
// tyres whose grooves are cut here. A tyre leans on its shoulder in every bend,
// so its section is the one motorbike.ts rolls on.

const tau = 2 * Math.PI, exposure = 1 / 75
const pattern = { standard: 0, gravel: 1, slick: 2 } as const
/** Pitches round the tyre. */
const pitches = { standard: 13, gravel: 36, slick: 9 } as const

/** Over the crown from rim to rim: half widths across, radii outwards. Across is 0 at the middle, 1 at the shoulder and more down the wall. */
function casing(columns: number, rows: number, knobs: boolean) {
  const walls = 4, across = rows + 1 + 2 * walls, position: number[] = [], uv: number[] = [], index: number[] = []
  const section: [x: number, r: number, v: number][] = []
  for (let k = walls; k > 0; k--) section.push([-(1 - .26 * (k / walls) ** 2), .77 - .092 * k / walls, -1 - .4 * k / walls])
  for (let j = 0; j <= rows; j++) { const b = (j / rows - .5) * Math.PI; section.push([Math.sin(b), 1 - (1 - Math.cos(b)) * .23, 2 * j / rows - 1]) }
  for (let k = 1; k <= walls; k++) section.push([1 - .26 * (k / walls) ** 2, .77 - .092 * k / walls, 1 + .4 * k / walls])
  for (let i = 0; i <= columns; i++) for (const [x, r, v] of section) {
    const a = i / columns * tau
    // Blocks of rubber stand proud of the casing, and show against the road.
    const s = Math.abs(v), row = s < .22 ? 0 : s < .60 ? 1 : 2, u = i / columns * pitches.gravel + (row === 1 ? .5 : 0) + (v < 0 && row ? .5 : 0)
    const deep = knobs && s < .99 && (u % 1 > .62 || Math.abs(s - .24) < .035 || Math.abs(s - .60) < .035) ? .024 : 0
    position.push(x * (1 - deep * s), (r - deep) * Math.cos(a), (r - deep) * Math.sin(a))
    uv.push(i / columns, v)
  }
  for (let i = 0; i < columns; i++) for (let j = 0; j < across - 1; j++) {
    const a = i * across + j, b = a + across
    index.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  fastNormals(g)
  // The last column stands on the first.
  const { normal } = g.attributes, last = columns * across
  for (let j = 0; j < across; j++) {
    const x = normal.getX(j) + normal.getX(last + j), y = normal.getY(j) + normal.getY(last + j), z = normal.getZ(j) + normal.getZ(last + j), l = Math.hypot(x, y, z)
    for (const i of [j, last + j]) normal.setXYZ(i, x / l, y / l, z / l)
  }
  g.setAttribute('bake', new T.Float32BufferAttribute(new Float32Array(position.length / 3).fill(1), 1))
  return g
}
const casings = new Map<string, T.BufferGeometry>()
function casingOf(knobs: boolean) {
  const key = knobs ? 'knobs' : 'round'
  if (!casings.has(key)) {
    const g = casing(knobs ? pitches.gravel * 8 : 128, knobs ? 40 : 26, knobs)
    plainCopies.set(g, { rise: 0, shade: casing(48, 10, false) })
    casings.set(key, g)
  }
  return casings.get(key)!
}

const cuts = /* glsl */`
  #include <color_fragment>
  float bikeLift = 0., bikeShine = 0.;
  {
    float s = abs(bikeTread.y), side = step(0.,bikeTread.y), still = 1. - smoothstep(9.,34.,bikeSpin), wall = smoothstep(.985,1.02,s);
    // Metres round the tyre and across it.
    float round_ = ${(tau * bikeRadius).toFixed(4)}, turn = bikeTread.x * bikePitch, line = s * bikeHalf * 1.32;
    float rubbed = 1. - smoothstep(.30,.72,s), groove = 0., mean_ = 0.;
    #if BIKE_TREAD == 0
      // Water runs out along sickles, left and right in turn, each with a short one beside it.
      float q = fract(turn + side * .5 - .92 * pow(s,1.35)) - .5, q2 = fract(turn + side * .5 + .46 - .80 * pow(s,1.2)) - .5, pitch_ = round_ / bikePitch;
      float w = .0036 * smoothstep(.07,.17,s) * (1. - smoothstep(.72,.86,s)), w2 = .0017 * smoothstep(.36,.44,s) * (1. - smoothstep(.78,.90,s));
      float soft = max(.0007,fwidth(line) + pitch_ * bikePitch * fwidth(bikeTread.x));
      groove = max(1. - smoothstep(w - soft,w + soft,abs(q) * pitch_ * .8),1. - smoothstep(w2 - soft,w2 + soft,abs(q2) * pitch_ * .8)) * step(.0004,w + w2);
      mean_ = 2.4 * (w + w2) / pitch_;
    #elif BIKE_TREAD == 1
      float row = s < .22 ? 0. : s < .60 ? 1. : 2., q = abs(fract(turn + (row == 1. ? .5 : 0.) + (row > 0. ? .5 * (1. - side) : 0.)) - .31);
      float soft = .03 + bikePitch * fwidth(bikeTread.x);
      groove = max(smoothstep(.31 - soft,.31 + soft,q),1. - smoothstep(.02,.055,min(abs(s - .24),abs(s - .60))));
      mean_ = .42;
    #else
      // A slick has two rows of little wells to read the wear from.
      vec2 well = vec2((fract(turn + side * .5) - .5) * round_ / bikePitch,(s - (.34)) * bikeHalf * 1.32);
      groove = 1. - smoothstep(.0022,.0034,length(well));
    #endif
    groove = mix(mean_,groove,still) * (1. - wall);
    vec3 skin = mix(vec3(.0135,.0138,.0145),vec3(.0215,.0210,.0205),rubbed);
    // Little balls of rubber roll up where the lean ends.
    float crumbs = fract(sin(dot(floor(vec2(bikeTread.x * 900.,s * 60.)),vec2(12.99,78.23))) * 43758.5) * still * smoothstep(.62,.80,s) * (1. - smoothstep(.86,.95,s));
    skin *= 1. + .5 * (crumbs - .5) * step(.2,crumbs);
    // Rings on the wall, a raised one where the rim holds it.
    float ring = smoothstep(.02,.0,abs(s - 1.10)) + smoothstep(.02,.0,abs(s - 1.30));
    skin = mix(skin,vec3(.0120,.0124,.0132) * (1. + .35 * ring),wall);
    diffuseColor.rgb = mix(skin,vec3(.0035),groove * .92);
    bikeLift = -.0042 * groove + .0012 * ring * wall + .0005 * crumbs;
    bikeShine = mix(.80,.60,rubbed) + .15 * wall + .15 * groove;
  }
`
const relief = /* glsl */`
  #include <normal_fragment_maps>
  {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), s = cross(dy,normal), t = cross(normal,dx);
    float area = dot(dx,s);
    vec3 slope = (dFdx(bikeLift) * s + dFdy(bikeLift) * t) * sign(area) / max(abs(area),1e-9);
    normal = normalize(normal - slope * min(1.,.8 / max(length(slope),1e-4)));
  }
`

function rubber(tune: Tune, front: boolean, spin: T.IUniform<number>) {
  const tread = tune.tyres ?? 'standard', material = new T.MeshStandardMaterial({ name: 'Tire', roughness: .8 })
  const own = { bikeSpin: spin, bikePitch: { value: pitches[tread] }, bikeHalf: { value: wheelWidth(front) / 2 } }
  // The name of the key brings the dust of the road with it (tread-dust.ts).
  material.customProgramCacheKey = () => 'rolling-tire-bike-cut' + pattern[tread]
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, own)
    shader.vertexShader = 'varying vec2 bikeTread;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  bikeTread = uv;')
    shader.fragmentShader = '#define BIKE_TREAD ' + pattern[tread] + '\nvarying vec2 bikeTread;\nuniform float bikeSpin, bikePitch, bikeHalf;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', cuts).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  roughnessFactor = max(roughnessFactor * step(.82,roughnessFactor),bikeShine);')
      .replace('#include <normal_fragment_maps>', relief)
  }
  return bakedLight(material)
}

export interface SurturWheel { group: T.Group, /** After every turn, with the speed over the road. */ roll(speed: number): void }

export function surturWheel(front: boolean, tune: Tune, mover: Mover): SurturWheel {
  const group = new T.Group(), rim = roadRim('motorbike', tune.rim, tune.finish)!, name = front ? 'front wheel' : 'rear wheel'
  group.name = front ? 'Front wheel' : 'Rear wheel'
  // What stands in for all this on a rival far ahead.
  standIn(group, bikeWheel(front, tune))
  const spin = { value: 0 }, blur = { value: 0 }, half = wheelWidth(front) / 2
  const tyre = new T.Mesh(casingOf(tune.tyres === 'gravel'), rubber(tune, front, spin))
  tyre.name = 'Tire'
  tyre.scale.set(half, bikeRadius, bikeRadius)
  tyre.castShadow = tyre.receiveShadow = true
  const own = tune.finish && tune.finish !== 'stock', face = [rim.face, own ? .28 : .30, own ? .78 : .62] as const
  const look: RimLooks = { gutter: face, dish: face, bright: [rim.cut, .18, .95], nut: [0xb9b7ab, .34, .9], accent: [tune.paint, .32, .1], iron: [rim.edge, .42, .4], dark: [0x040405, .95, 0], letter: [0xe9dec1, .5, 0] }
  const metal = (phase: 'still' | 'turns' | 'swept') => rimMetal({ r: 1, w: 2 }, look, spin, blur, phase, 1, bikeRadius, 40)
  const barrel = metal('still')
  const parts = (kit: string, finish: T.Material) => moving({ ...mover, close: 0, material: f => f === 'rim' ? finish : mover.material(f) }, kit, [0, 0, 0])
  const still = parts(name, barrel), spokes = parts('rim ' + rim.style + '~turning', metal('turns')), swept = parts('rim ' + rim.style + '~swept', metal('swept'))
  for (const mesh of [...still, ...spokes, ...swept]) mesh.castShadow = false
  for (const mesh of spokes) mesh.name = 'Dish'
  for (const mesh of swept) { mesh.name = 'Swept dish'; mesh.visible = false }
  group.add(tyre, ...still, ...spokes, ...swept)
  for (const mesh of group.children) mesh.userData.forged = true
  const pitch = tau / rim.count
  return { group, roll(speed) {
    spin.value = Math.abs(speed) / bikeRadius
    blur.value = T.MathUtils.smoothstep(spin.value * exposure, .10 * pitch, .34 * pitch)
    for (const mesh of spokes) mesh.visible = blur.value < 1
    for (const mesh of swept) mesh.visible = blur.value > 0
  } }
}
