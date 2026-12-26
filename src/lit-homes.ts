import * as T from 'three'
import { readSeen } from './cutscene-seen'
import { plotName } from './farm-footing'
import { farmSheet, span, type Sheet } from './farm-models'
import type { Glow } from './lamp-field'
import { neon, type NeonBook, type NeonPlace } from './neon-save'

// A dark farm is dark and a lit farm is home. Every house of the valley follows
// the sign of its place: while the sign is out there is one candle in one
// window; when it burns, the lamp at the door, the windows and the lamp of the
// yard come on one after the other. The paint of the farms (farm-surface.ts)
// asks here how far that has come, and so does the light on the ground.

/** Whose sign each dwelling follows. What stands nearest to a dwelling goes with it. */
const dwellings: Readonly<Record<string, NeonPlace>> = {
  brekka: 'brekka', astun: 'astun', saebol: 'saebol', west: 'saebol', south: 'saebol', vonarland: 'hall', hraun: 'hraun',
}
const room = Object.keys(dwellings).length
const places = [...new Set(Object.values(dwellings))]

/** Seconds from the gas in the sign to the lamp at the door, to each window from the door outwards, and to the lamp of the yard. */
export const homeBeats = { porch: 1.2, windows: [1.45, 1.79, 2.05, 2.33, 2.59, 2.84], yard: 3.05 } as const
/** How long a lamp takes to come up, and the whole house to go dark. */
const warm = .11, dark = .2
const first = homeBeats.porch - .02, length = homeBeats.yard + warm + .02 - first
/** Where on the way from 0 to 1 something comes on that comes on after so many seconds. */
export const turnAt = (seconds: number) => (seconds - first) / length
const yard = turnAt(homeBeats.yard)
/** What one candle gives of the lamp's light. */
const candle = 1 / 3

/** How far on a lamp is when its house has come so far. Exactly 1 in a house that is all lit. */
export const lampAt = (turn: number, power: number) => power >= 1 ? 1 : T.MathUtils.smoothstep(power, turn, turn + warm / length)

/** Is a mission being played? It brought its own light and has every house lit. A drive between two farms is none. */
const stands = (name: string) => typeof document !== 'undefined' && !!document.getElementsByClassName?.(name).length
const missionRuns = () => stands('mission-kit') && !stands('valley-drive')
/** How the houses stand in a film that has brought signs of its own. A place left out follows the valley's sign. */
export type FilmHomes = Readonly<Partial<Record<NeonPlace, boolean>>>
let filmed: FilmHomes | undefined
/** A film says it with every picture, and nothing when it has ended. */
export const showHomes = (homes?: FilmHomes) => { filmed = homes }
const openingSeen = () => readSeen().includes('s01-myrkrid')

/** The houses' own clock: 0 is a candle, 1 is home. */
export class HomePower {
  readonly of = new Map<NeonPlace, number>()
  private readonly signs = new Map<NeonPlace, { lit: boolean, at: number, from: number }>()
  private last = -Infinity
  private asked = -Infinity
  private seen = false
  private mission = false
  private showing = false
  private free = true
  constructor(private readonly book: NeonBook = neon, private readonly opened = openingSeen, private readonly playing = missionRuns,
    private readonly film = () => filmed) {}

  /** now in seconds, moved in another valley than the last picture. True when something has changed. */
  update(now: number, moved = false) {
    const gap = now - this.last
    if (Math.abs(gap) < .004 && !moved) return false
    // After a pause in drawing it is another valley, or another evening: it opens as it is.
    const opens = !(gap >= 0 && gap < .5)
    this.last = now
    if (opens) this.mission = false
    if (opens || now - this.asked > .5) {
      this.asked = now
      this.seen = this.opened()
    }
    // The card of a mission stands over its valley, and there every house stays lit. A scene that follows it within
    // half a second, as on Low, has another valley or signs of its own: the house at a lever is dark until it is pulled.
    const playing = this.playing(), { showing } = this.book
    if (!playing && (moved || showing && !this.showing)) this.mission = false
    this.showing = showing
    this.mission ||= playing
    // Every house is lit inside a mission, whatever its signs do, and until the family
    // has seen the lights go out. A film shows the valley of its own evening.
    const film = this.film(), free = !film && (this.mission || !this.seen && !this.book.showing)
    const at = opens || free !== this.free
    this.free = free
    let changed = false
    for (const place of places) {
      const state = this.book.state(place), sign = this.signs.get(place)
      const lit = film?.[place] ?? (free || (state === 'stutter' ? sign?.lit ?? true : state === 'on'))
      let power = this.of.get(place) ?? 1
      if (!sign || at) {
        this.signs.set(place, { lit, at: -Infinity, from: 0 })
        power = lit ? 1 : 0
      } else {
        if (sign.lit !== lit) Object.assign(sign, { lit, at: now, from: power })
        const t = now - sign.at
        power = lit ? Math.max(sign.from, T.MathUtils.clamp((t - first) / length, 0, 1)) : Math.min(sign.from, 1 - T.MathUtils.clamp(t / dark, 0, 1))
      }
      if (this.of.get(place) !== power) { this.of.set(place, power); changed = true }
    }
    return changed
  }
}
const power = new HomePower()

const nowhere = 1e7
/** For every paint of the farms: where each dwelling stands (east, south) and how far its lamps have come. */
export const homesLit = { value: Array.from({ length: room }, () => new T.Vector4(nowhere, nowhere, 1, 0)) }

/** farmWay: where the home beside this spot stands, and how far it has come. farmOn: how far on a lamp of it is that has this turn.
    farmCandle: what the candle in this window gives, seen from the lens. */
export const homesGLSL = /* glsl */`
  uniform vec4 farmHomes[${room}];
  vec3 farmWay(vec2 at) {
    float near = 1e20;
    vec3 home = vec3(0.,0.,1.);
    for (int i = 0; i < ${room}; i++) {
      vec2 to = at - farmHomes[i].xy;
      float d = dot(to,to);
      if (d < near) { near = d; home = farmHomes[i].xyz; }
    }
    return home;
  }
  // What was made without a turn burns with the lamp of the yard.
  float farmOn(float turn, float way) {
    float at = turn <= 0. || turn >= 1. ? ${yard.toFixed(5)} : turn;
    return way >= 1. ? 1. : smoothstep(at, at + ${(warm / length).toFixed(5)}, way);
  }
  float farmCandle(vec4 turn, vec2 wall, vec2 home) {
    // Whoever looks at a dark house sees one candle: the one in the wall that is turned to him.
    vec2 to = cameraPosition.xz - home;
    float away = length(to), ahead = dot(wall,to) / away, side = wall.x * to.y - wall.y * to.x;
    float seen = smoothstep(.69, .725, ahead > 0. ? max(ahead, side > 0. ? turn.z : turn.w) : 0.);
    // Near by it is a glow in a room. From the other end of the valley there is nothing beside it but the dark.
    return seen * mix(turn.y, 1., smoothstep(300., 900., away));
  }
`

interface Home { place: NeonPlace, x: number, z: number }
/** Something outside the paint that burns with a home: k from 0 to 1. */
interface Lamp { home: Home, turn: number, set(k: number): void }
interface Valley { homes: Home[], lamps: Lamp[], byHand?: boolean }
/** The yards of one scenery share one key (FarmKit.valley). */
const valleys = new WeakMap<object, Valley>()
let drawn: Valley | undefined

function follow(valley: Valley) {
  const changed = power.update(performance.now() / 1000, drawn !== valley)
  if (!changed && drawn === valley) return
  drawn = valley
  homesLit.value.forEach((spot, i) => {
    const home = valley.homes[i]
    if (home) spot.set(home.x, home.z, power.of.get(home.place)!, 0)
    else spot.set(nowhere, nowhere, 1, 0)
  })
  for (const { home, turn, set } of valley.lamps) set(lampAt(turn, power.of.get(home.place)!))
}

const nearest = (homes: readonly Home[], x: number, z: number) =>
  homes.reduce<Home | undefined>((a, b) => !a || (b.x - x) ** 2 + (b.z - z) ** 2 < (a.x - x) ** 2 + (a.z - z) ** 2 ? b : a, undefined)
/** Metres from the middle of a dwelling to the farthest light at one of its own doors. */
const doors = 11.6
const turnOf = (home: Home, x: number, z: number) => Math.hypot(home.x - x, home.z - z) < doors ? turnAt(homeBeats.porch) : yard

/** The light on the ground before the doors goes with the lamp it falls from. */
function followPools(valley: Valley, mesh: T.Mesh, glows: readonly Glow[] = []) {
  if (!glows.length || !valley.homes.length) return
  // The ground that was fitted to a house carries its lamps and its shade in one (farm-footing.ts).
  const fitted = mesh.name === plotName
  const { position, color } = mesh.geometry.attributes, turns = new Float32Array(position.count)
  const ends = glows.map(glow => {
    const home = nearest(valley.homes, glow.x, glow.z)!, turn = turnOf(home, glow.x, glow.z)
    // Whoever keeps this glow keeps this very colour (lamp-places.ts).
    const full = new T.Color(glow.colour), colour = full.clone()
    glow.colour = colour
    valley.lamps.push({ home, turn, set: k => { colour.copy(full).multiplyScalar(k) } })
    return { x: glow.x, z: glow.z, turn }
  })
  for (let i = 0; i < position.count; i++) if (fitted || color.getX(i) > .5) {
    const x = position.getX(i), z = position.getZ(i)
    turns[i] = ends.reduce((a, b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (a.x - x) ** 2 + (a.z - z) ** 2 ? b : a).turn
  }
  mesh.geometry.setAttribute('homeTurn', new T.BufferAttribute(turns, 1))
  if (fitted) {
    const plot = mesh.material as T.ShaderMaterial
    plot.uniforms.farmHomes = homesLit
    plot.vertexShader = 'attribute float homeTurn;\n' + homesGLSL + plot.vertexShader.replace('burning = 1.;',
      'burning = farmOn(homeTurn, farmWay((modelMatrix * vec4(position,1.)).xz).z);')
    return
  }
  const paint = mesh.material as T.MeshBasicMaterial
  paint.customProgramCacheKey = () => 'farm-pools'
  paint.onBeforeCompile = shader => {
    shader.uniforms.farmHomes = homesLit
    shader.vertexShader = 'attribute float homeTurn;\n' + homesGLSL + shader.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\nif (homeTurn > 0.) vColor.a *= farmOn(homeTurn, farmWay((modelMatrix * vec4(position,1.)).xz).z);')
  }
}

/** The church has a paint of its own, and in it one number for all its light. It burns with the wave over Sæból. */
function followChurch(valley: Valley, mesh: T.Mesh) {
  const paint = mesh.material as T.Material, before = paint.onBeforeCompile, home = valley.homes.find(h => h.place === 'saebol')
  if (!home) return
  const inside: { value: number, full: number }[] = []
  let now = 1
  valley.lamps.push({ home, turn: yard, set: k => { now = k; for (const lamp of inside) lamp.value = lamp.full * k } })
  paint.onBeforeCompile = (shader, renderer) => {
    before.call(paint, shader, renderer)
    const full = shader.uniforms.interior.value as number, lamp = { value: full * now, full }
    shader.uniforms.interior = lamp
    inside.push(lamp)
  }
}

/** One window of a dwelling: the middle of its glass, which way it looks, when it comes on and what it keeps in the dark.
    Over the corner to either side its candle stands in for a wall that has none: past is 1 there. */
export interface HomeWindow { x: number, y: number, z: number, nx: number, nz: number, turn: number, candle: number, past: readonly [number, number] }
/** far: metres to the lamp at the nearest door. */
export type Room = HomeWindow & { lit: boolean, far: number }
/** A window that nobody has given its turn yet. */
export const roomAt = (x: number, y: number, z: number, nx: number, nz: number, lit: boolean, doors: readonly (readonly number[])[]): Room =>
  ({ x, y, z, nx, nz, turn: turnAt(homeBeats.windows.at(-1)!), candle: 0, past: [0, 0], lit, far: Math.min(40, ...doors.map(([a, b]) => Math.hypot(a - x, b - z))) })

interface Pane { x: number, y: number, z: number, nx: number, nz: number, wide: number, high: number, lit: number }
/** The panes of a sheet of corners. A corner of glass says how far it lies from the middle of its pane. */
function panesOf({ position, normal, uv, tint, make }: Pick<Sheet, 'position' | 'normal' | 'uv' | 'tint' | 'make'>, glass: number) {
  const panes: Pane[] = [], at = new Int32Array(position.length / 3).fill(-1), found = new Map<string, number>()
  for (let i = 0; i < at.length; i++) if (make[4 * i] === glass) {
    const nx = normal[4 * i] / 127, nz = normal[4 * i + 2] / 127, u = uv[2 * i] / 32767 * span, v = uv[2 * i + 1] / 32767 * span
    const x = position[3 * i] - nz * u, y = position[3 * i + 1] - v, z = position[3 * i + 2] + nx * u
    const key = [x, y, z].map(k => Math.round(k * 8)).join() + wallOf({ nx, nz })
    let n = found.get(key)
    if (n === undefined) {
      found.set(key, n = panes.length)
      panes.push({ x, y, z, nx, nz, wide: tint[4 * i] / 255 * 2, high: tint[4 * i + 1] / 255 * 2, lit: make[4 * i + 1] })
    }
    at[i] = n
  }
  return { panes, at }
}
const walls = ['south', 'north', 'east', 'west'] as const
type Wall = typeof walls[number]
const wallOf = ({ nx, nz }: { nx: number, nz: number }): Wall => Math.abs(nx) > Math.abs(nz) ? nx > 0 ? 'east' : 'west' : nz > 0 ? 'south' : 'north'
const next: Readonly<Record<Wall, Wall>> = { south: 'west', west: 'north', north: 'east', east: 'south' }

const windowsOf = new Map<string, HomeWindow[]>()
/** Every window of a dwelling. Each wall lights up from the lamp at the door outwards, the ground floor first. */
export function homeWindows(id: string, glass: number, lamp: number): readonly HomeWindow[] {
  const known = windowsOf.get(id), sheet = farmSheet(id, 0)
  if (known || !sheet) return known ?? []
  // Panes with no more than a bar between them are one window.
  const { panes } = panesOf(sheet, glass), groups: Pane[][] = []
  for (const p of panes) {
    const near = groups.filter(group => group.some(q => {
      const dx = p.x - q.x, dz = p.z - q.z, along = Math.abs(dz * p.nx - dx * p.nz)
      return p.nx * q.nx + p.nz * q.nz > .9 && Math.abs(dx * p.nx + dz * p.nz) < .3 &&
        along < p.wide + q.wide + .24 && Math.abs(p.y - q.y) < p.high + q.high + .24
    }))
    for (const group of near.slice(1)) { near[0].push(...group); groups.splice(groups.indexOf(group), 1) }
    if (near.length) near[0].push(p)
    else groups.push([p])
  }
  const doors: number[][] = []
  for (let i = 0; i < sheet.position.length / 3; i++) if (sheet.make[4 * i] === lamp) doors.push([sheet.position[3 * i], sheet.position[3 * i + 2]])
  const list = groups.map(group => {
    const mean = (of: (p: Pane) => number) => group.reduce((sum, p) => sum + of(p), 0) / group.length
    const [x, y, z, nx, nz] = [mean(p => p.x), mean(p => p.y), mean(p => p.z), mean(p => p.nx), mean(p => p.nz)]
    return roomAt(x, y, z, nx, nz, group.some(p => p.lit > 0), doors)
  })
  inTurn(list)
  windowsOf.set(id, list)
  return list
}
/** Gives every window of one house its turn, and one on each side the candle. */
export function inTurn(list: readonly Room[]) {
  // Some rooms are never lit. They take nobody's place in the row.
  const rooms = list.filter(w => w.lit), floor = Math.min(...rooms.map(w => w.y)), last = homeBeats.windows.length - 1
  const sides = Object.fromEntries(walls.map(wall => [wall, rooms.filter(w => wallOf(w) === wall && w.far > 1)
    .sort((a, b) => a.far - b.far + (Number(a.y - floor > 1.7) - Number(b.y - floor > 1.7)) * 100)])) as Record<Wall, typeof rooms>
  const front = wallOf([...rooms].sort((a, b) => a.far - b.far)[0])
  // The small window beside the door comes with its lamp.
  for (const w of rooms) if (w.far <= 1) w.turn = turnAt(homeBeats.porch)
  for (const wall of walls) sides[wall].forEach((w, i, { length }) => {
    const beat = wall === front ? length < last ? i * last / length : i : (i + .5) * (last + 1) / length
    w.turn = turnAt(homeBeats.windows[Math.min(last, Math.floor(beat))])
  })
  // A candle for each wall, on the ground floor by the door, where one sits, and never in an annex
  // that the house itself hides. Only one of them is ever seen.
  const reach = (w: HomeWindow) => w.x * w.nx + w.z * w.nz
  for (const wall of walls) if (sides[wall].length) {
    const before = walls.find(w => next[w] === wall)!, front = Math.max(...sides[wall].map(reach)) - .6
    Object.assign(sides[wall].find(w => reach(w) > front)!, { candle, past: [next[wall], before].map(w => Number(!sides[w].length)) })
  }
}

/** Writes into every corner of a dwelling when what it belongs to comes on. Barns and yards need nothing: they go with the lamp of the yard. */
export function homeShape(id: string, shape: T.BufferGeometry, glass: number, lamp: number) {
  if (!dwellings[id] || shape.getAttribute('homeTurn')) return
  const windows = homeWindows(id, glass, lamp), array = (name: string) => (shape.getAttribute(name) as T.BufferAttribute).array
  const { panes, at } = panesOf({ position: array('position'), normal: array('normal'), uv: array('uv'), tint: array('tint'), make: array('make') } as Sheet, glass)
  // The plainer copies have the same windows a little elsewhere.
  const own = panes.map(p => windows.reduce<{ w?: HomeWindow, d: number }>((best, w) => {
    const d = (w.x - p.x) ** 2 + (w.y - p.y) ** 2 + (w.z - p.z) ** 2 + (w.nx * p.nx + w.nz * p.nz > .7 ? 0 : 400)
    return d < best.d ? { w, d } : best
  }, { d: Infinity }).w)
  const turns = new Uint8Array(4 * at.length), porch = Math.max(1, Math.round(255 * turnAt(homeBeats.porch)))
  for (let i = 0; i < at.length; i++) {
    const window = own[at[i]]
    turns[4 * i] = window ? Math.round(255 * window.turn) : porch
    if (window?.candle) turns.set([Math.round(255 * window.candle), 255 * window.past[0], 255 * window.past[1]], 4 * i + 1)
  }
  shape.setAttribute('homeTurn', new T.BufferAttribute(turns, 4, true))
}

/** A building of a farm has been stood: kit is the yard it was built with, scenery the key all of its yards share. */
export function homeStands(kit: object, scenery: object, id: string, at: T.Vector3, lod: T.LOD) {
  let valley = valleys.get(scenery)
  if (!valley) valleys.set(scenery, valley = { homes: [], lamps: [] })
  const { homes } = valley, all = valley
  if (dwellings[id]) homes.push({ place: dwellings[id], x: at.x, z: at.z })
  // Three asks every building for its copy before each picture is drawn.
  const update = lod.update.bind(lod)
  lod.update = camera => { follow(all); update(camera) }
  if (yards.has(kit)) return
  yards.add(kit)
  lod.addEventListener('added', function first() {
    lod.removeEventListener('added', first)
    // The light on the ground is the last thing a yard is given (farm-kit.ts).
    const root = lod.parent!
    root.addEventListener('childadded', ({ child }) => {
      if (child.name === 'Farm contact shadows' || child.name === plotName) followPools(all, child as T.Mesh, root.userData.glows)
      if (child.name === 'Farms · insects') {
        const home = nearest(homes, child.position.x, child.position.z), { glow } = ((child.children[0] as T.Points).material as T.ShaderMaterial).uniforms, full = glow.value
        if (home) all.lamps.push({ home, turn: yard, set: k => { glow.value = full * k } })
      }
      if (child.name === 'Sæbólskirkja · concrete and glazing') followChurch(all, child as T.Mesh)
    })
  })
}
const yards = new WeakSet<object>()

/** A house of this scenery was built by hand, as they all are on Low (home-by-hand.ts). */
export function homeByHand(scenery: object, id: string, at: T.Vector3) {
  let valley = valleys.get(scenery)
  if (!valley) valleys.set(scenery, valley = { homes: [], lamps: [] })
  valley.byHand = true
  if (dwellings[id]) valley.homes.push({ place: dwellings[id], x: at.x, z: at.z })
}
/** Does this scenery have a house that was built by hand? */
export const isByHand = (scenery: object) => !!valleys.get(scenery)?.byHand
/** Its things look up, before each picture, how far their home has come. */
export function followsHome(scenery: object, mesh: T.Mesh) {
  const valley = valleys.get(scenery)!
  mesh.onBeforeRender = () => follow(valley)
}
/** For a light on the ground that somebody else has drawn: before each picture, how far on the lamp of that yard is. Where the houses are models it burns on. */
export function followsYardLamp(mesh: T.Mesh, place: NeonPlace, set: (k: number) => void) {
  mesh.onBeforeRender = () => set(drawn?.byHand ? lampAt(yard, power.of.get(place) ?? 1) : 1)
}
/** The light on the ground of such a yard, and the church. */
export function yardByHand(scenery: object, root: T.Object3D, glows: readonly Glow[]) {
  const valley = valleys.get(scenery)
  // Where the houses are models, their yards have done this already.
  if (!valley?.byHand) return
  for (const child of root.children as T.Mesh[]) {
    if (child.name === 'Farm contact shadows' || child.name === plotName) followPools(valley, child, glows)
    else if (child.name === 'Sæbólskirkja · concrete and glazing') followChurch(valley, child)
    else continue
    followsHome(scenery, child)
  }
}
