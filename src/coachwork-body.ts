import * as T from 'three'
import { lampGlow } from './body-glow'
import { atlas, makeLivery } from './body-livery'
import { glassBolt } from './bolt-livery'
import { hasBolt } from './cars'
import { BodyMesh, clamp, panelGrids, type P } from './body-mesh'
import type { Glasshouse } from './cabin-glass'
import { joinSheets, plainCopies, type Coach, type Finish } from './coachwork'
import { makeExhaust } from './exhaust'
import { lacquer } from './lacquer'
import { makeRearWiper } from './rear-wiper'
import { roadLamps } from './road-lamps'
import type { Steps } from './steps'
import { Surroundings } from './surroundings'
import type { Car, Tune, Vehicle } from './types'
import type { RoadShell } from './vehicle'
import { vehicleDetail } from './vehicle-detail'
import type { Wing } from './vehicle-finish'

// A road car on a body from its file (src/coachwork.ts), with the kit and the
// wing its tune asks for. Plates, sill lights and the rear wiper are added here
// in the same finishes.

/** The light a corner gets, baked into the body: it shades sky and mirror image, not the sun on an open panel. */
export function bakedLight<M extends T.MeshStandardMaterial>(material: M) {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-baked'
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    shader.vertexShader = 'attribute float bake;\nvarying float openSky;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  openSky = bake;')
    shader.fragmentShader = 'varying float openSky;\n' + shader.fragmentShader.replace('#include <aomap_fragment>', /* glsl */`
      #include <aomap_fragment>
      float skyShare = computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),openSky,material.roughness);
      {
        float sunShare = smoothstep(.02,.34,openSky);
        reflectedLight.indirectDiffuse *= openSky;
        reflectedLight.indirectSpecular *= skyShare;
        reflectedLight.directDiffuse *= sunShare;
        reflectedLight.directSpecular *= sunShare;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= skyShare;
          clearcoatSpecularDirect *= sunShare;
        #endif
      }
    `).replace('#include <opaque_fragment>', /* glsl */`
      // What later layers of polish add before the line below fades in the gaps too.
      vec3 bareLight = outgoingLight;
      #include <opaque_fragment>
      gl_FragColor.rgb = mix(bareLight,gl_FragColor.rgb,skyShare);
    `)
  }
  return material
}

const sides = [-1, 1] as const

/** The surfaces of the cabin, from the tables in the file. */
function glasshouse(coach: Coach, rise: number): Glasshouse {
  const side = coach.net('side'), front = coach.net('front', true), back = coach.net('back', true), roof = coach.net('roof', true)
  const sill = coach.net('sill'), window = coach.net('window'), panes = [coach.net('pane front'), coach.net('pane back')]
  const span = (v: number) => { const a = side.at(0, v)[2], d = side.at(1, v)[2]; return [a, d - a] }
  return {
    side: (s, u, v, out = 0) => { const [x, y, z] = side.at(u, v); return [s * (x + out), y + rise, z] },
    screen: (e, x, v, out = 0) => { const p = (e < 0 ? front : back).at((x + 1) / 2, v); return [p[0], p[1] + rise + out * .7, p[2] + e * out] },
    roof: (x, u) => { const [px, y, z] = roof.at((x + 1) / 2, u); return [px, y + rise, z] },
    window: (u, v) => { const [a, b] = window.at(u, v); return [a, Math.min(b, .975)] },
    pane: (e, u, v) => { const [a, b] = panes[e < 0 ? 0 : 1].at(Math.abs(2 * u - 1), v); return [Math.sign(u - .5) * a, b] },
    posts: coach.measure.posts.map(([wide, foot, lean]) => ({ wide, at: (d, v) => { const [z, long] = span(v); return (foot + lean * v + d - z) / long } })),
    sill: z => sill.at((z + 1.3) / 3.6, .5)[1] + rise,
  }
}

export function* modelledBody(car: Car, tune: Tune, coach: Coach, number: string): Steps<RoadShell> {
  const m = coach.measure, rally = tune.kit === 'rally', turbo = tune.kit === 'turbo', rise = rally ? .052 : 0
  const root = new T.Group(), shell = new T.Group(), g = new BodyMesh(), glow = lampGlow(shell)
  root.name = car.make + ' ' + car.model
  root.userData.lacquer = Surroundings.live
  root.add(shell)
  yield
  const livery = makeLivery(car, tune, number, true)
  yield
  const plain = (name: string, color: string, roughness: number, metalness: number) =>
    bakedLight(new T.MeshStandardMaterial({ name, color, roughness, metalness, side: T.DoubleSide }))
  const tint = new T.Color(tune.paint)
  const coat = (name: string, color: string) => {
    const paint = new T.MeshPhysicalMaterial({ name, color, side: T.DoubleSide,
      roughness: .27, metalness: .49, clearcoat: .86, clearcoatRoughness: .17, specularIntensity: .62 })
    return bakedLight(Surroundings.live ? lacquer(paint, tint, !!m.enamel) : paint)
  }
  const lamps = roadLamps(false, glow.taillights, 1.9), { tail, stop, amber, headlight } = lamps
  if (m.halogen) headlight.color.set('#ffdca6')
  if (m.halogen) glow.headlights.color.set('#ffd29a')
  const paint = coat('Bodywork', tune.paint), wrap = coat('Motorsport wrap', livery ? '#ffffff' : tune.paint)
  wrap.map = livery
  const decal = new T.MeshBasicMaterial({ name: 'Lettering', map: livery, alphaTest: .45, side: T.DoubleSide, toneMapped: false })
  const glass = plain('Privacy glass', '#0d1c2d', .155, .51)
  glass.envMapIntensity = .71
  const lens = plain('Lamp cover', '#dfe8ee', .06, .1), red = plain('Red lens', '#6d0a14', .08, .1)
  const orange = plain('Amber lens', '#d9620a', .08, .1)
  lens.opacity = .13
  red.opacity = .42
  orange.opacity = .52
  for (const cover of [lens, red, orange]) {
    cover.transparent = true
    cover.depthWrite = false
    cover.userData.castShadow = false
  }
  const neon = new T.MeshBasicMaterial({ name: 'Sill LEDs', color: tune.accent, side: T.DoubleSide, toneMapped: false })
  const set: Record<Finish, T.Material> = {
    paint, wrap, glass, lens, red, orange, tail, stop, amber, decal, light: headlight,
    trim: plain('Lower trim', '#1d2126', .62, .10), black: plain('Recesses', '#080a11', .84, .08),
    gloss: plain('Clear-coated carbon', '#0c0f14', .16, .30), chrome: plain('Polished alloy', '#bccbd9', .19, .81),
    steel: plain('Underbody', '#1a1c1f', .70, .45), accent: plain('Accent', tune.accent, .26, .3),
  }
  const { black, chrome } = set
  const W = m.width / 2, T_ = m.length / 2, house = glasshouse(coach, rise)

  // Number plates in a black frame with a rolled steel edge.
  yield
  const plate = (end: number, [, y, z]: P, w: number, h: number) => {
    g.plateRim(chrome, y, z + end * .013, w, h)
    g.box(black, [0, y, z], w + .019, h + .015, .024)
    g.grid(decal, 1, 1, (u, v) => [end * (u - .5) * w, y + (v - .5) * h, z + end * .0132], (u, v) => atlas(2 + 508 * u, 902 - 124 * v))
  }
  const [ahead, behind] = m.plates.map(([x, y, z]): P => [x, y + rise, z])
  plate(-1, ahead, .520, .122)
  plate(1, behind, .520, .125)

  // The lightning on the rear window, a sticker below the wiper.
  if (tune.bolt && hasBolt(car)) {
    const { x, y, width, height } = glassBolt
    g.grid(decal, 16, 6, (u, v) => house.screen(1, 1.84 * (u - .5), .07 + .86 * v, .004), (u, v) => atlas(x + width * u, y + height * (1 - v)))
  }

  if (tune.neon) for (const s of sides) {
    g.beam(neon, [s * (W - .075), .158 + rise, m.front + .47], [s * (W - .075), .158 + rise, m.rear - .47], .014, .012)
  }
  const spoiler = !tune.wing ? '' : tune.spoiler === 'lip' || tune.spoiler === 'gt' ? tune.spoiler : 'blade', kits = [tune.kit, spoiler]
  let wing: Wing | undefined
  if (spoiler === 'blade' || spoiler === 'gt') {
    const [span, y, z, foot] = m.wings[spoiler]
    wing = { span, y: y + rise, z, gt: spoiler === 'gt', foot: [foot[0], foot[1] + rise, foot[2]] }
  }

  // Each pipe burns. The turbo has a second pair beside the first.
  yield
  const pipes = turbo ? m.pair : m.pipes, [px, py, pz] = m.pipes[0], outlets = sides.flatMap(s => pipes.map(([x]) => s * x))
  const emission = new T.Vector4()
  const exhaust = makeExhaust(shell, outlets, py + rise, pz + .01, m.pipe, turbo ? 1.22 : 1.15, emission)
  const lit = ([x, y, z]: P): P => [x, y + rise, z]
  const rig: Vehicle['lamps'] = { emission, frame: shell, front: lit(m.headlamp), rear: lit(m.taillamp), exhaust: [px, py + rise, T_ + .28],
    paint: paint.color, halfWidth: W, brake: false, boosting: false }
  for (const s of sides) glow.add([s * rig.front[0], rig.front[1], rig.front[2]], [s * rig.rear[0], rig.rear[1], rig.rear[2]])
  // The arm and its heating wires lie on the glass, which sits a little below the frame.
  const rearWiper = m.saloon ? undefined : makeRearWiper(shell, g, glass, black, (e, x, v, out = 0) => house.screen(e, x, clamp(v), out - .018), car.id)

  yield
  const made = new T.Group(), close = vehicleDetail(1, 1, 0) as 0 | 1
  yield* g.finishSteps(made)
  const parts = new Map(made.children.map(o => [(o as T.Mesh).material as T.Material, (o as T.Mesh).geometry as T.BufferGeometry]))
  for (const [finish, material] of [...Object.entries(set), ['', neon] as const]) {
    yield
    const own = parts.get(material), sheet = finish ? coach.sheet(close, finish as Finish, kits) : undefined
    if (!own && !sheet) continue
    const geometry = joinSheets(own, sheet, rise), far = finish ? coach.sheet(2, finish as Finish, kits) : undefined
    const grids = own && panelGrids.get(own)
    if (grids) panelGrids.set(geometry, grids)
    plainCopies.set(geometry, { far, rise, shade: joinSheets(own, far, rise) })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = material.name
    shell.add(mesh)
  }
  return { root, front: m.front, rear: m.rear, r: m.r, width: m.width, length: m.length, tyreWidth: rally ? .232 : .257,
    lights: lamps, lamps: rig, exhaust, rearWiper, wing,
    cabin: { belt: m.belt + rise, height: m.height + rise, gutter: m.gutter, cowl: m.cowl, deck: m.deck, roofF: m.roofF, roofR: m.roofR,
      pillar: m.pillar, backlitHatch: !m.saloon, house } }
}
