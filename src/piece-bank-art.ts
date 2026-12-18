import * as T from 'three'
import { coral, snow } from './race-festival-kit'
import type { BankContact, BankLayout, BankProfile, BankSection, BankSectionScratch } from './piece-bank'
import type { ArtContext, PieceArt, PieceSpec } from './set-piece'
import type { SceneState } from './replay'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// The bank kind's base meshes in plain festival timber and canvas, bold
// enough to read from 90 m: a planked surface that follows the pose
// exactly, canvas stripes above the reach of the wheels, a painted rail
// along the top edge, timber cladding down the back and a row of bulbs.
// Track costumes dress them in their own files. Two parts answer the cars:
// the bulbs run a chase of light with the cars, and the outer wheels of a
// raised car throw plank dust, more the higher it rides. Each piece is one
// timber draw, one bulb draw and one dust draw.

export interface BankReader {
  layout(track: Track, spec: PieceSpec): BankLayout
  section(layout: BankLayout, station: number, out?: BankSectionScratch): BankSection
  contact(layout: BankLayout, section: BankSection, lateral: number, out: BankContact): BankContact
}

// Per piece at its longest on the widest road, as test/piece-bank.test.ts
// measures them, with every dust puff alive; a berm mostly raises one side
// at a time. The timber and canvas use the plain festival program
// (unpatched vertex-colour standard material, front side, no maps), which
// the air kind's timber in src/piece-air-art.ts already counts once for the
// registry. The bulbs and the dust share one new program: an instanced
// standard material with instance colours, patched so the instance colour
// also scales the glow.
export const bankBudgets: Readonly<Record<BankProfile, { readonly draws: number, readonly triangles: number, readonly programs: number }>> = {
  wall: {draws: 3, triangles: 32000, programs: 1},
  pipe: {draws: 3, triangles: 44000, programs: 1},
  berm: {draws: 3, triangles: 29000, programs: 1},
}

const timber = 0xa8673a, plank = 0xc58a52, dark = 0x6e3f24, straw = 0xe2bf66, sawdust = 0xf0c27e
// Metres between rows along the road, and the widest cell across it.
const rows: Readonly<Record<BankProfile, number>> = {wall: 2, pipe: 3, berm: 2.5}
const cell = .8
// The planks sit this far above the pose so the base road never shows
// through; the cladding runs this far below the road into the ground.
const lift = .03, footing = -6
// Rows between battens, and between bulbs.
const every = 3, bulbRows = 2

type V = T.Vector3

class Mesher {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly index: number[] = []
  private readonly paint = new T.Color()

  private vertex(p: V, n: V) {
    const light = .91 + .09 * n.y, c = this.paint
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.color.push(c.r * light, c.g * light, c.b * light)
    return this.position.length / 3 - 1
  }

  // Two triangles over a, b (one row) and c, d (the next), facing the
  // side the normals point to.
  quad(hex: number, a: V, b: V, c: V, d: V, na: V, nb: V = na, nc: V = na, nd: V = na) {
    this.paint.setHex(hex)
    const face = b.clone().sub(a).cross(c.clone().sub(a))
    const out = face.dot(na) + face.dot(nb) + face.dot(nc) + face.dot(nd) >= 0
    const [i, j, k, l] = [this.vertex(a, na), this.vertex(b, nb), this.vertex(c, nc), this.vertex(d, nd)]
    if (out) this.index.push(i, j, k, j, l, k)
    else this.index.push(i, k, j, j, k, l)
  }

  box(hex: number, size: readonly [number, number, number], centre: V) {
    this.paint.setHex(hex)
    const g = new T.BoxGeometry(...size).translate(centre.x, centre.y, centre.z)
    const p = g.attributes.position, n = g.attributes.normal, base = this.position.length / 3
    const a = new T.Vector3(), b = new T.Vector3()
    for (let i = 0; i < p.count; i++) this.vertex(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i))
    for (const i of g.index!.array) this.index.push(base + i)
    g.dispose()
  }

  get triangles() { return this.index.length / 3 }

  finish(parent: T.Group, name: string, material: T.Material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, material)
    mesh.name = name
    parent.add(mesh)
    return mesh
  }
}

// Evenly spaced values from a to b, no cell wider than the limit.
function spaced(a: number, b: number, widest: number) {
  const n = Math.max(1, Math.ceil((b - a) / widest - 1e-9))
  return Array.from({length: n + 1}, (_, i) => a + (b - a) * i / n)
}

interface Sheet { readonly side: number, readonly across: number[], readonly full: number }

function sheets(layout: BankLayout): Sheet[] {
  const {profile, knee, full, extent} = layout
  // The wall planks from just inside its knee; the pipe and berms from the
  // trough or centre line, so the two sides meet and never overlap.
  const from = profile === 'wall' ? knee - 1 : 0
  // A wall keeps to 24 cells a row however far inside its knee starts.
  const widest = profile === 'wall' ? Math.max(cell, (extent - from) / 22) : cell
  const across = [...spaced(from, full, widest), ...spaced(full, extent, widest).slice(1)]
  const fullAt = across.indexOf(full)
  const sides = profile === 'wall' ? [layout.side] : [-1, 1]
  return sides.map(side => ({side, across, full: fullAt}))
}

// A bulb's world position and its station along the lap.
interface Bulb { readonly at: V, readonly station: number }

function buildPiece(track: Track, spec: PieceSpec, read: BankReader, wood: Mesher, bulbs: Bulb[]) {
  const layout = read.layout(track, spec), profile = layout.profile
  const n = Math.max(2, Math.ceil(spec.span / rows[profile] - 1e-9))
  const frame = makeTrackFrame(), contact: BankContact = {right: 0, up: 0, angle: 0, side: 1}
  const rail = profile === 'berm' ? {colour: straw, size: .45} : {colour: coral, size: .3}
  for (const sheet of sheets(layout)) {
    const m = sheet.across.length
    // Surface points and the road under each row.
    const grid: V[][] = [], road: V[] = [], outward: V[] = [], raised: boolean[] = []
    for (let j = 0; j <= n; j++) {
      const s = spec.start + spec.span * j / n
      track.at(s, frame)
      const section = read.section(layout, s)
      const row: V[] = []
      let top = 0
      for (const a of sheet.across) {
        read.contact(layout, section, section.centre + sheet.side * a, contact)
        row.push(frame.position.clone().addScaledVector(frame.right, contact.right).setY(frame.position.y + contact.up))
        top = Math.max(top, contact.up)
      }
      grid.push(row)
      road.push(frame.position.clone())
      outward.push(frame.right.clone().multiplyScalar(sheet.side))
      raised.push(top > .005)
    }
    // Normals from the grid: across towards the right, along the road.
    const normals = grid.map((row, j) => row.map((_, i) => {
      const across = row[Math.min(m - 1, i + 1)].clone().sub(row[Math.max(0, i - 1)]).multiplyScalar(sheet.side)
      const ahead = grid[Math.min(n, j + 1)][i].clone().sub(grid[Math.max(0, j - 1)][i])
      return across.cross(ahead).normalize()
    }))
    const deck = grid.map((row, j) => row.map((p, i) => p.clone().addScaledVector(normals[j][i], lift)))
    // A berm leaves a side flat on the road where the bend turns away.
    const shown = (j: number) => profile !== 'berm' || raised[j] || raised[j + 1]
    for (let j = 0; j < n; j++) {
      if (!shown(j)) continue
      const band = Math.floor(j / 2) % 2
      for (let i = 0; i < m - 1; i++) {
        const hex = i < sheet.full ? (band ? plank : timber) : (band ? snow : coral)
        wood.quad(hex, deck[j][i], deck[j][i + 1], deck[j + 1][i], deck[j + 1][i + 1],
          normals[j][i], normals[j][i + 1], normals[j + 1][i], normals[j + 1][i + 1])
      }
      // Cladding from the top edge into the ground, facing out.
      const e0 = deck[j][m - 1], e1 = deck[j + 1][m - 1]
      const f0 = e0.clone().setY(road[j].y + footing), f1 = e1.clone().setY(road[j + 1].y + footing)
      wood.quad(timber, e0, e1, f0, f1, outward[j], outward[j + 1], outward[j], outward[j + 1])
      // A square rail along the top edge, its faces along the surface's
      // normal and across it.
      const corners = [j, j + 1].map(k => {
        const e = deck[k][m - 1], normal = normals[k][m - 1]
        const across = deck[k][m - 1].clone().sub(deck[k][m - 2]).normalize()
        const centre = e.clone().addScaledVector(normal, rail.size).addScaledVector(across, -rail.size)
        return {normal, across, at: (u: number, v: number) => centre.clone().addScaledVector(normal, u * rail.size).addScaledVector(across, v * rail.size)}
      })
      const [r0, r1] = corners
      for (const [u0, v0, u1, v1, axis, sign] of [[1, -1, 1, 1, 'normal', 1], [-1, -1, -1, 1, 'normal', -1], [-1, 1, 1, 1, 'across', 1], [-1, -1, 1, -1, 'across', -1]] as const) {
        const n0 = r0[axis].clone().multiplyScalar(sign), n1 = r1[axis].clone().multiplyScalar(sign)
        wood.quad(rail.colour, r0.at(u0, v0), r0.at(u1, v1), r1.at(u0, v0), r1.at(u1, v1), n0, n0, n1, n1)
      }
      if (j % every === 0) {
        const e = deck[j][m - 1], bottom = road[j].y + footing
        wood.box(dark, [.32, e.y - bottom, .32], e.clone().addScaledVector(outward[j], .2).setY((e.y + bottom) / 2))
      }
      if (j % bulbRows === 0) {
        const e = deck[j][m - 1]
        bulbs.push({at: e.clone().addScaledVector(normals[j][m - 1], 2 * rail.size + bulbWave.radius + .02), station: spec.start + spec.span * j / n})
      }
    }
  }
}

// The chase of light. From `behind` metres after a car to `ahead` metres
// before it, each fading out over the next `fade`, bands of coloured light
// run along the rail at `pace` times the car's speed, `length` metres
// apart, so they pull ahead of it down the whole visible rail. A crest
// lights a band of two or three round bulbs in the next colour of the
// festival row and swells them, while the bulbs between dim. Each bulb
// takes the wave of the car that reaches it best, the nearer one on a tie,
// and the ghost of a time trial counts as a car. The pattern is a function
// of the stations alone, so every view and every machine in a LAN race
// shows the same wave, and a stopped car holds it still. A fixed bulb
// blinks pace x speed / length times a second: 2.6 at 45 m/s, 2.8 at the
// 48.8 m/s a car reaches on a pipe. `radius` is a resting bulb's.
export const bulbWave = {ahead: 90, behind: 12, fade: 30, pace: 1.5, length: 26, crest: 1.1, trough: .25, swell: 1.6, radius: .3} as const
// The bulbs' own paint and glow, in linear light.
const bulbColour = new T.Color(0xfff1c8), bulbGlow = new T.Color(0xffcf8a)
// Coral, gold and sea green. The instance colour multiplies the bulb's
// warm paint and glow, so each is divided by the glow: the crest's glow is
// then the pure colour, its off channels near zero, and its brightest
// channel stays near 1, under the tone mapper's shoulder, so the hue holds
// by day and by night.
const crestColours = ([[1, .09, .02], [1, .55, 0], [0, .78, .42]] as const)
  .map(rgb => [rgb[0] / bulbGlow.r, rgb[1] / bulbGlow.g, rgb[2] / bulbGlow.b] as const)

// Plank dust: puffs per second for each metre the outer wheels stand above
// the old road, up to `most`, at full rate from `moving` m/s. A piece
// keeps `capacity` puffs; when all are in the air a wheel waits.
export const plankDust = {perMetre: 30, most: 110, moving: 10, capacity: 128, least: .03} as const
// Pale shades only: a dark puff in shade reads as a thrown stone.
const dustColours = [sawdust, sawdust, straw, 0xeab47a] as const
// Wheels' half track and reach along the car: the motorbike's in line, the
// rest a typical car's (src/road-contact.ts).
const wheelSide = .8, wheelReach = 1.3, bikeSide = .07, bikeReach = .735

// One shader change shared by the bulbs and the dust: the instance colour
// scales the glow as well as the paint. Both materials hold this same
// function, so they compile one program.
function glowByInstance(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n\ttotalEmissiveRadiance *= vColor.rgb;\n#endif')
}

const smooth = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)

interface Piece {
  readonly spec: PieceSpec
  readonly layout: BankLayout
  readonly bulbs: T.InstancedMesh
  readonly bulbStation: Float32Array
  readonly bulbAt: Float32Array
  // Metres between neighbouring bulbs.
  readonly spacing: number
  steady: boolean
  readonly dust: T.InstancedMesh
  // Per puff: position, velocity, age, life, size, spin axis and rate, colour.
  readonly position: Float32Array
  readonly velocity: Float32Array
  readonly age: Float32Array
  readonly life: Float32Array
  readonly size: Float32Array
  readonly spin: Float32Array
  readonly colour: Float32Array
  live: number
  // Puffs owed to each racer, and which wheel throws next.
  owed: Float32Array
  wheel: number
  seed: number
}

const hash = (id: string) => {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

export function makeBankArt(track: Track, specs: readonly PieceSpec[], ctx: ArtContext, read: BankReader): PieceArt {
  const root = new T.Group()
  root.name = 'Festival bank pieces'
  const matrix = new T.Matrix4(), turn = new T.Quaternion(), place = new T.Vector3(), scale = new T.Vector3(), axis = new T.Vector3()
  const rest = bulbWave.radius
  const wood = new T.MeshStandardMaterial({vertexColors: true, roughness: .74, metalness: .04,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1})
  wood.name = 'Festival timber and canvas'
  // Rough, so a crest's colour is not washed white by sun or sky highlights.
  const lamps = new T.MeshStandardMaterial({color: bulbColour, roughness: .8, metalness: 0, emissive: bulbGlow,
    emissiveIntensity: ctx.light === 'day' ? .7 : 1.2})
  lamps.name = 'Festival bulbs'
  lamps.onBeforeCompile = glowByInstance
  // A warm glow keeps the puffs sawdust-coloured under any sky and lets
  // them show at night.
  const dustPaint = new T.MeshStandardMaterial({color: 0xffffff, roughness: .95, metalness: 0,
    emissive: ctx.light === 'day' ? 0x5a3c1a : 0x9a5e22})
  dustPaint.name = 'Festival plank dust'
  dustPaint.onBeforeCompile = glowByInstance
  // One round shape for bulbs and puffs: 80 faces with sphere normals, so
  // both read as balls, not as faceted chunks.
  const round = new T.IcosahedronGeometry(1, 1), normals = round.attributes.normal
  for (let i = 0; i < normals.count; i++) axis.fromBufferAttribute(round.attributes.position, i).normalize().toArray(normals.array, 3 * i)
  const L = track.length
  const pieces: Piece[] = []
  for (const spec of specs) {
    const group = new T.Group()
    group.name = 'Bank piece · ' + spec.id
    // The director finds a piece's node by its id and culls it by distance.
    group.userData.piece = spec.id
    const timberParts = new Mesher(), lights: Bulb[] = []
    buildPiece(track, spec, read, timberParts, lights)
    timberParts.finish(group, spec.profile + ' · timber and canvas', wood)
    const bulbs = new T.InstancedMesh(round, lamps, lights.length)
    bulbs.name = spec.profile + ' · bulbs'
    bulbs.userData.piece = spec.id
    bulbs.instanceMatrix.setUsage(T.DynamicDrawUsage)
    bulbs.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * lights.length).fill(1), 3)
    bulbs.instanceColor.setUsage(T.DynamicDrawUsage)
    const bulbStation = new Float32Array(lights.length), bulbAt = new Float32Array(3 * lights.length)
    lights.forEach(({at, station}, i) => {
      bulbStation[i] = station
      at.toArray(bulbAt, 3 * i)
      bulbs.setMatrixAt(i, matrix.makeScale(rest, rest, rest).setPosition(at))
    })
    // Room for the swollen crests.
    bulbs.computeBoundingSphere()
    bulbs.boundingSphere!.radius += rest * bulbWave.swell + .1
    group.add(bulbs)
    const n = plankDust.capacity
    const dust = new T.InstancedMesh(round, dustPaint, n)
    dust.name = spec.profile + ' · plank dust'
    dust.userData.piece = spec.id
    dust.instanceMatrix.setUsage(T.DynamicDrawUsage)
    dust.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * n).fill(1), 3)
    dust.instanceColor.setUsage(T.DynamicDrawUsage)
    // Puffs fly anywhere along the piece; nothing is gained by culling them.
    dust.frustumCulled = false
    dust.count = 0
    group.add(dust)
    root.add(group)
    // Metres between neighbouring bulbs, as buildPiece places them.
    const spacing = spec.span / Math.max(2, Math.ceil(spec.span / rows[spec.profile as BankProfile] - 1e-9)) * bulbRows
    pieces.push({spec, layout: read.layout(track, spec), bulbs, bulbStation, bulbAt, spacing, steady: true, dust,
      position: new Float32Array(3 * n), velocity: new Float32Array(3 * n), age: new Float32Array(n), life: new Float32Array(n),
      size: new Float32Array(n), spin: new Float32Array(4 * n), colour: new Float32Array(3 * n), live: 0,
      owed: new Float32Array(16), wheel: 0, seed: hash(spec.id)})
  }

  // Signed metres from b to a along the lap, the short way round.
  const apart = (a: number, b: number) => {
    const d = ((a - b) % L + L) % L
    return d > L / 2 ? d - L : d
  }
  // Racers' lap stations, reused every frame: `count` racers, then the
  // ghost's station while it is drawn, so `waving` cars drive the bulbs.
  let stations = new Float64Array(17), count = 0, waving = 0
  const gather = (scene: SceneState, ghost: number) => {
    const racers = scene.racers
    count = racers ? racers.length : 1
    if (stations.length < count + 1) stations = new Float64Array(count + 1)
    for (let i = 0; i < count; i++) stations[i] = (racers ? racers[i] : scene.player).distance
    waving = count
    if (Number.isFinite(ghost)) stations[waving++] = ghost
  }
  // How fully a car's wave reaches a bulb `d` metres ahead of it.
  const reachOf = (d: number) => smooth(1 - (d >= 0 ? d - bulbWave.ahead : -d - bulbWave.behind) / bulbWave.fade)

  function hold(piece: Piece) {
    const {bulbs, bulbAt} = piece, colour = bulbs.instanceColor!.array as Float32Array
    colour.fill(1)
    for (let i = 0; i < bulbs.count; i++) bulbs.setMatrixAt(i, matrix.makeScale(rest, rest, rest).setPosition(bulbAt[3 * i], bulbAt[3 * i + 1], bulbAt[3 * i + 2]))
    bulbs.instanceMatrix.needsUpdate = true
    bulbs.instanceColor!.needsUpdate = true
    piece.steady = true
  }

  function wave(piece: Piece, motion: boolean) {
    const {spec, bulbs, bulbStation, bulbAt} = piece
    const {ahead, behind, fade, pace, length, crest, trough, swell} = bulbWave, spacing = piece.spacing
    // Is any car near enough to touch the wave?
    let near = false
    if (motion) for (let c = 0; c < waving && !near; c++) {
      const x = apart(stations[c], spec.start)
      near = x > -ahead - fade && x < spec.span + behind + fade
    }
    if (!near) {
      if (!piece.steady) hold(piece)
      return
    }
    piece.steady = false
    const colour = bulbs.instanceColor!.array as Float32Array
    for (let i = 0; i < bulbs.count; i++) {
      // The car whose wave reaches this bulb best, the nearer on a tie, by
      // signed metres from car to bulb: two cars never leave a dim patch
      // between their waves.
      let d = Infinity, from = 0, reach = -1
      for (let c = 0; c < waving; c++) {
        const x = apart(bulbStation[i], stations[c]), r = reachOf(x)
        if (r > reach || (r === reach && Math.abs(x) < Math.abs(d))) { d = x; from = stations[c]; reach = r }
      }
      // Phase from the piece's start, so the start line never jumps it. A
      // crest is full within half a bulb's spacing of its centre and half
      // at one spacing, so it always lights a band of two or three bulbs.
      const phase = (bulbStation[i] - spec.start - pace * apart(from, spec.start)) / length
      const k = Math.floor(phase + .5), peak = smooth(1.5 - Math.abs(phase - k) * length / spacing)
      const bright = 1 + reach * (trough + (crest - trough) * peak - 1), tint = crestColours[((k % 3) + 3) % 3]
      const mix = reach * peak
      for (let j = 0; j < 3; j++) colour[3 * i + j] = bright * (1 + (tint[j] - 1) * mix)
      const grow = rest * (1 + swell * mix)
      matrix.makeScale(grow, grow, grow).setPosition(bulbAt[3 * i], bulbAt[3 * i + 1], bulbAt[3 * i + 2])
      bulbs.setMatrixAt(i, matrix)
    }
    bulbs.instanceMatrix.needsUpdate = true
    bulbs.instanceColor!.needsUpdate = true
  }

  const frame = makeTrackFrame(), contact: BankContact = {right: 0, up: 0, angle: 0, side: 1}
  const scratch: BankSectionScratch = {centre: 0, right: 0, left: 0}
  const random = (piece: Piece) => {
    piece.seed = (Math.imul(piece.seed, 1664525) + 1013904223) >>> 0
    return piece.seed / 4294967296
  }
  const paint = new T.Color()

  // One puff from the outer wheel of a racer at station s and lateral
  // `lateral`, `h` metres above the old road.
  function puff(piece: Piece, s: number, lateral: number, speed: number, side: number, reach: number) {
    const i = piece.live++
    const along = piece.wheel++ % 2 ? reach : -reach
    track.at(s + along, frame)
    read.contact(piece.layout, read.section(piece.layout, s + along, scratch), lateral + side, contact)
    const h = contact.up, sin = Math.sin(contact.angle) * contact.side, cos = Math.cos(contact.angle)
    const {position: p, right: r, forward: f} = frame
    // The surface's normal leans off the bank towards the road.
    const nx = -r.x * sin, ny = cos, nz = -r.z * sin
    // Flung on with most of the car's speed, so a puff trails the wheel
    // and dies before the chase camera reaches it.
    const out = 1.5 + 2 * random(piece), carry = speed * (.75 + .15 * random(piece)), lift = .6 + .3 * h
    const across = (random(piece) - .5) * 1.6
    piece.position[3 * i] = p.x + r.x * contact.right + nx * .15
    piece.position[3 * i + 1] = p.y + h + ny * .15
    piece.position[3 * i + 2] = p.z + r.z * contact.right + nz * .15
    piece.velocity[3 * i] = f.x * carry + nx * out + r.x * across
    piece.velocity[3 * i + 1] = f.y * carry + ny * out + lift
    piece.velocity[3 * i + 2] = f.z * carry + nz * out + r.z * across
    piece.age[i] = 0
    piece.life[i] = .4 + .2 * random(piece) + .02 * Math.min(h, 6)
    piece.size[i] = (.09 + .035 * Math.min(h, 6)) * (.75 + .5 * random(piece))
    axis.set(random(piece) - .5, random(piece) - .5, random(piece) - .5).normalize()
    piece.spin[4 * i] = axis.x
    piece.spin[4 * i + 1] = axis.y
    piece.spin[4 * i + 2] = axis.z
    piece.spin[4 * i + 3] = (random(piece) - .5) * 14
    paint.setHex(dustColours[Math.floor(random(piece) * dustColours.length)])
    piece.colour[3 * i] = paint.r
    piece.colour[3 * i + 1] = paint.g
    piece.colour[3 * i + 2] = paint.b
  }

  // Throw new puffs from every raised racer on the piece.
  function emit(piece: Piece, scene: SceneState, dt: number) {
    const {spec, layout} = piece, racers = scene.racers
    if (piece.owed.length < count) piece.owed = new Float32Array(count)
    for (let c = 0; c < count; c++) {
      const racer = racers ? racers[c] : scene.player
      const x = apart(stations[c], spec.start)
      const speed = racer.speed ?? 0, lateral = racer.lateral ?? 0
      if (!(x >= 0 && x < spec.span) || !(speed > 0)) { piece.owed[c] = 0; continue }
      const s = spec.start + x, bike = racer.car?.id === 'motorbike'
      const reach = bike ? bikeReach : wheelReach, half = bike ? bikeSide : wheelSide
      // The outer wheel: towards the wall, or up whichever side of the
      // trough or centre line the car rides.
      const section = read.section(layout, s, scratch)
      const side = layout.profile === 'wall' ? layout.side : lateral - section.centre < 0 ? -1 : 1
      read.contact(layout, section, lateral + side * half, contact)
      const h = contact.up
      if (h < plankDust.least) { piece.owed[c] = 0; continue }
      const rate = Math.min(plankDust.most, plankDust.perMetre * h) * Math.min(1, speed / plankDust.moving)
      piece.owed[c] += rate * dt
      while (piece.owed[c] >= 1 && piece.live < plankDust.capacity) {
        piece.owed[c] -= 1
        puff(piece, s, lateral, speed, side * half, reach)
      }
      // A full pool forgets the debt rather than bursting later.
      piece.owed[c] = Math.min(piece.owed[c], 1)
    }
  }

  function fly(piece: Piece, dt: number) {
    const {position: p, velocity: v, age, life, size, spin, colour, dust} = piece
    const drag = Math.max(0, 1 - .6 * dt)
    for (let i = 0; i < piece.live; i++) {
      age[i] += dt
      if (age[i] >= life[i]) {
        // Move the last puff into this slot.
        const last = --piece.live
        for (let j = 0; j < 3; j++) {
          p[3 * i + j] = p[3 * last + j]
          v[3 * i + j] = v[3 * last + j]
          colour[3 * i + j] = colour[3 * last + j]
        }
        for (let j = 0; j < 4; j++) spin[4 * i + j] = spin[4 * last + j]
        age[i] = age[last]
        life[i] = life[last]
        size[i] = size[last]
        i--
        continue
      }
      v[3 * i] *= drag
      v[3 * i + 1] = v[3 * i + 1] * drag - 4.5 * dt
      v[3 * i + 2] *= drag
      for (let j = 0; j < 3; j++) p[3 * i + j] += v[3 * i + j] * dt
    }
    const tint = dust.instanceColor!.array as Float32Array
    for (let i = 0; i < piece.live; i++) {
      // Each puff swells fast, holds and shrinks away.
      const t = age[i] / life[i], grow = size[i] * (t < .18 ? t / .18 : 1 - ((t - .18) / .82) ** 2)
      turn.setFromAxisAngle(axis.set(spin[4 * i], spin[4 * i + 1], spin[4 * i + 2]), spin[4 * i + 3] * age[i])
      matrix.compose(place.set(p[3 * i], p[3 * i + 1], p[3 * i + 2]), turn, scale.set(grow, grow, grow))
      dust.setMatrixAt(i, matrix)
      tint[3 * i] = colour[3 * i]
      tint[3 * i + 1] = colour[3 * i + 1]
      tint[3 * i + 2] = colour[3 * i + 2]
    }
    if (dust.count || piece.live) {
      dust.instanceMatrix.needsUpdate = true
      dust.instanceColor!.needsUpdate = true
    }
    dust.count = piece.live
  }

  function clear(piece: Piece) {
    piece.live = 0
    piece.dust.count = 0
    piece.owed.fill(0)
    piece.wheel = 0
    piece.seed = hash(piece.spec.id)
    hold(piece)
  }

  return {
    root,
    // Every racer's station drives the bulbs and every raised racer throws
    // dust, so split screen and LAN show the same reactions. The ghost of a
    // time trial, while drawn, drives the bulbs too; it throws no dust, as
    // it raises no spray on the road. Only a frame that advances time
    // (dt > 0) moves the dust; the second view of a split screen passes 0.
    // Motion off holds the bulbs steady; the dust still flies, as the
    // road's own spray does.
    update(dt, scene, motion, ghost = NaN) {
      gather(scene, ghost)
      for (const piece of pieces) {
        wave(piece, motion)
        if (!(dt > 0)) continue
        emit(piece, scene, dt)
        fly(piece, dt)
      }
    },
    reset() {
      for (const piece of pieces) clear(piece)
    },
  }
}
