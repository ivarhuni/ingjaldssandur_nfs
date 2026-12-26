import * as T from 'three'
import { perform, type Act } from './cast-acts'
import { CastFigure } from './cast-figure'
import { castMaterial } from './cast-kit'
import type { CastId } from './cast-people'
import { heroPose, makeHeroes } from './cutscene-actors'
import type { FieldContext } from './field'
import { foldPlan, inFold, leaves, wedges } from './herd-fold'
import { Timber } from './herd-walls'
import { dressGround, layerOf } from './material-library'
import type { HeroAct } from './story-acting'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// The fold as one sees it: weathered rails on driven posts, trodden earth, a gate
// with two painted leaves, a board over each heap that needs no letters, and the
// people of the valley leaning on the fence.

const turn = 2 * Math.PI
interface Spot { x: number; z: number }
/** Colours of the three heaps: a board, a ribbon, the leaf that leads there. */
export const heapPaint = [0x2f9e58, 0xf0b429, 0x3a7bd0] as const
const fleece = ['#fbf7ea', '#2a2624', '#8a5a34'] as const

/** A board with one sheep on it, the colour of those that go here. */
function board(heap: 0 | 1 | 2) {
  const root = new T.Group()
  if (typeof document === 'undefined') return root
  const canvas = document.createElement('canvas')
  canvas.width = 384; canvas.height = 288
  const c = canvas.getContext('2d')!, paint = '#' + heapPaint[heap].toString(16).padStart(6, '0')
  c.fillStyle = paint; c.fillRect(0, 0, 384, 288)
  c.strokeStyle = '#fff6df'; c.lineWidth = 14; c.strokeRect(16, 16, 352, 256)
  // Wool, a head that looks at you, two ears, four legs.
  const coat = fleece[heap], skin = heap === 0 ? '#e8c9a2' : heap === 1 ? '#1a1716' : '#50321d'
  c.fillStyle = skin
  for (const x of [138, 172, 216, 250]) c.fillRect(x - 8, 190, 16, 52)
  c.fillStyle = coat
  for (let i = 0; i < 16; i++) { const a = i / 16 * turn; c.beginPath(); c.arc(196 + 78 * Math.cos(a), 146 + 42 * Math.sin(a), 30, 0, turn); c.fill() }
  c.beginPath(); c.ellipse(196, 146, 88, 52, 0, 0, turn); c.fill()
  if (heap === 2) { c.fillStyle = '#efe3c8'; c.beginPath(); c.ellipse(226, 150, 34, 24, .4, 0, turn); c.fill() }
  c.fillStyle = skin
  c.beginPath(); c.ellipse(106, 122, 27, 37, .25, 0, turn); c.fill()
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(106 + s * 33, 104, 19, 9, s * .5, 0, turn); c.fill() }
  c.fillStyle = coat
  c.beginPath(); c.arc(106, 90, 22, 0, turn); c.fill()
  c.fillStyle = heap === 1 ? '#ffd45a' : '#1b1512'
  for (const s of [-1, 1]) { c.beginPath(); c.arc(106 + s * 11, 118, 4.6, 0, turn); c.fill() }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const face = new T.MeshStandardMaterial({ name: 'Heap board', map, roughness: .62 }), wood = new T.MeshStandardMaterial({ name: 'Heap board edge', color: 0x7a6a52, roughness: .9 })
  const mesh = new T.Mesh(new T.BoxGeometry(2.0, 1.5, .07), [wood, wood, wood, wood, face, face])
  mesh.name = 'Heap board'
  mesh.castShadow = true
  root.add(mesh)
  return root
}

/** Bare trodden earth with a ragged edge. */
function trodden(ctx: FieldContext, c: Spot) {
  const rings = 15, round = 56, p: number[] = [], k: number[] = [], index: number[] = []
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= round; j++) {
    const a = turn * j / round, edge = foldPlan.outer + 1.6 + 1.3 * Math.sin(a * 5 + 1) * Math.sin(a * 3) + (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .36 ? 5.4 : 0) + (Math.cos(a) < -.93 ? 9 : 0), r = edge * i / rings
    const { x, z } = inFold(c, a, r)
    p.push(x, ctx.ground(x, z) + .055, z)
    const soft = i >= rings - 1 ? i === rings ? 0 : .55 : 1, damp = .78 + .22 * Math.sin(x * 1.7) * Math.sin(z * 1.3)
    k.push(damp, damp, damp, soft)
    if (i && j) { const q = i * (round + 1) + j, o = q - round - 1; index.push(o - 1, q, q - 1, o - 1, o, q) }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
  g.setAttribute('color', new T.Float32BufferAttribute(k, 4))
  g.setIndex(index)
  const m = dressGround(new T.MeshStandardMaterial({ name: 'Trodden earth', color: ctx.winter ? 0xe8eef2 : 0xffffff, vertexColors: true, transparent: true, roughness: .97, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'mud', { code: `
    // Dry where eighty of them have trodden it hard, wet in the hollows, and strewn with hay.
    float broad = .5 + .5 * sin(at.x * .9 + sin(at.z * .7) * 2.) * sin(at.z * 1.1 + .6 * sin(at.x * .5));
    float fine = .5 + .5 * sin(at.x * 2.9 + 1.7 * sin(at.z * 2.1)) * sin(at.z * 3.3 + at.x * .8);
    g = ground(${layerOf('mud')}, at.xz, dx.xz, dy.xz);
    float wet = smoothstep(.80, .97, broad);
    // Damp, not a mirror: against the sun a mirror here turns white and away from it black.
    g.colour = mix(g.colour * vec3(2.5, 2.55, 2.5) + .022, g.colour * 1.7 + .01, wet);
    g.rough = max(g.rough, .86);
    Ground hay = ground(${layerOf('stubble')}, at.xz, dx.xz, dy.xz);
    hay.colour *= vec3(1.15, 1.05, .85);
    g = groundMix(g, hay, .55 * smoothstep(.42, .78, fine * .6 + (1. - broad) * .5), .05);
    up = groundNormal(up, vec3(1., 0., 0.), vec3(0., 0., 1.), g.slope);` })
  if (m.color.getHex() === 0xffffff && !m.customProgramCacheKey().includes('ground')) m.color.set(0x74603f)
  const mesh = new T.Mesh(g, m)
  mesh.name = 'Trodden earth'
  mesh.receiveShadow = true
  mesh.renderOrder = -1
  return mesh
}

interface Guest { id: CastId; a: number; r: number; /** Looks this way instead of at the gate. */ yaw?: number; acts: readonly Act[]; sing: readonly Act[]; hop: number }
const guests: readonly Guest[] = [
  // Two of them at the race, so near that they could count the curls.
  { id: 'kristjan', a: -.30, r: 10.5, yaw: .9, hop: 0, acts: [{ do: 'point', t: .5, dur: 2 }, { do: 'nod', t: 3.4 }, { do: 'folded', t: 4.6, dur: 4 }], sing: [{ do: 'talk', t: 0 }, { do: 'cheer', t: 0 }] },
  { id: 'arelia', a: .30, r: 10.5, yaw: -.9, hop: .03, acts: [{ do: 'smile', t: 0 }, { do: 'wave', t: 1.5, dur: 2.2, arm: 'R' }, { do: 'clap', t: 6, dur: 3 }], sing: [{ do: 'smile', t: 0 }, { do: 'clap', t: 0 }] },
  // The others all along the ring, where the lens over the gate finds them.
  { id: 'siggi', a: 1.62, r: 19.5, hop: .02, acts: [{ do: 'folded', t: 0, dur: 4 }, { do: 'nod', t: 2 }, { do: 'point', t: 5, dur: 2 }], sing: [{ do: 'talk', t: 0 }, { do: 'cheer', t: 0 }] },
  { id: 'eyrun', a: 1.84, r: 19.5, hop: .05, acts: [{ do: 'hips', t: 0, dur: 3 }, { do: 'cheer', t: 4, dur: 2 }, { do: 'laugh', t: 4.4 }], sing: [{ do: 'talk', t: 0 }, { do: 'clap', t: 0 }] },
  { id: 'una', a: 1.96, r: 19.5, hop: .09, acts: [{ do: 'cheer', t: 1, dur: 2.5 }], sing: [{ do: 'talk', t: 0 }, { do: 'cheer', t: 0 }] },
  { id: 'gummi', a: -1.62, r: 19.5, hop: .03, acts: [{ do: 'hips', t: 0, dur: 5 }, { do: 'thumb', t: 5.4, dur: 2 }], sing: [{ do: 'strum', t: 0 }, { do: 'talk', t: 0 }] },
  { id: 'halla', a: -1.82, r: 19.5, hop: .06, acts: [{ do: 'clap', t: .5, dur: 3 }, { do: 'smile', t: 0 }], sing: [{ do: 'talk', t: 0 }, { do: 'cheer', t: 0 }] },
  { id: 'betty', a: -1.94, r: 19.5, hop: 0, acts: [{ do: 'folded', t: 0, dur: 5 }, { do: 'laugh', t: 3 }], sing: [{ do: 'talk', t: 0 }, { do: 'clap', t: 0 }] },
  { id: 'mundi', a: 2.3, r: 19.5, hop: .04, acts: [{ do: 'wave', t: 0, dur: 3, arm: 'L' }], sing: [{ do: 'talk', t: 0 }, { do: 'clap', t: 0 }] },
]
/** Aron Máni and Jói at the two leaves of the gate. */
const idle: readonly HeroAct[] = (['aron', 'joi'] as const).flatMap((who, k): HeroAct[] => [{ who, t: 1.2 + k, dur: 1.4, do: 'point', face: 'grin' }, { who, t: 4.4 + k * .7, dur: 1.2, do: 'hero', face: 'grin' }, { who, t: 7 - k, dur: .5, do: 'nod' }])
const glad: readonly HeroAct[] = (['aron', 'joi'] as const).flatMap((who, k): HeroAct[] => [{ who, t: .05 + k * .1, dur: 1.38, do: 'hop', face: 'grin' }, { who, t: .1 + k * .1, dur: 1.5, do: 'raise', face: 'grin' }, { who, t: 2.2, dur: 1.4, do: 'wave', face: 'grin' }, { who, t: 4, dur: 1.84, do: 'hop', face: 'grin' }])

/** boards: the two signs over the pens, for whoever sorts at the gate. */
export function foldView(ctx: FieldContext, c: Spot, boards = true) {
  const root = new T.Group(), g = ctx.ground
  root.name = 'Réttin'
  const rails = new Timber(), posts = new Timber(), { inner, outer, mouth, race, wide, bay } = foldPlan
  /** A stretch of fence: a post at each end and rails that follow the ground. */
  const fence = (a: Spot, b: Spot, high = 1.18, many = 4) => {
    const long = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(long / 2.1))
    for (let i = 0; i < n; i++) {
      const p = { x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }, q = { x: a.x + (b.x - a.x) * (i + 1) / n, z: a.z + (b.z - a.z) * (i + 1) / n }, y0 = g(p.x, p.z), y1 = g(q.x, q.z)
      posts.post(p.x, y0 - .25, p.z, high + .42 + .05 * Math.sin(p.x * 7), .07)
      for (let k = 0; k < many; k++) { const h = .20 + k * (high - .2) / (many - 1), w = .016 * Math.sin(p.x * 13 + k * 5); rails.plank([p.x, y0 + h + w, p.z], [q.x, y1 + h - w, q.z], .035, .125) }
    }
    posts.post(b.x, g(b.x, b.z) - .25, b.z, high + .42, .07)
  }
  const ring = (r: number, n: number, open: (a: number) => boolean) => { for (let i = 0; i < n; i++) { const a = turn * i / n, b = turn * (i + 1) / n; if (!open((a + b) / 2)) fence(inFold(c, a, r), inFold(c, b, r)) } }
  const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
  ring(outer, 32, a => off(a, Math.PI) < mouth / outer || off(a, 0) < .36)
  ring(inner, 18, a => off(a, Math.PI) < .32 || off(a, 0) < .16)
  for (const a of wedges) fence(inFold(c, a, inner), inFold(c, a, outer))
  // The race, straight out of the middle, high and narrow; and the bay behind it for the brown ones.
  for (const s of [-1, 1]) {
    const x = c.x + s * wide, z0 = c.z - inner + .1, z1 = c.z - inner - race
    fence({ x, z: z0 }, { x, z: z1 }, 1.25, 5)
    fence(inFold(c, s * .16, inner), { x, z: z0 }, 1.25, 4)
    fence({ x: c.x + s * 2.9, z: c.z - 16.6 }, inFold(c, s * .33, outer), 1.18, 4)
    fence(inFold(c, s * .36, outer), inFold(c, s * .33, bay))
    // The arms that take them in.
    const p = inFold(c, Math.PI + s * mouth / outer, outer)
    fence(p, { x: p.x - s * 7.5, z: p.z + 13 })
  }
  fence(inFold(c, -.33, bay), inFold(c, 0, bay + .5))
  fence(inFold(c, 0, bay + .5), inFold(c, .33, bay))
  const earth = trodden(ctx, c)
  root.add(rails.build('Fold rails'), posts.build('Fold posts'), earth)
  ctx.bare?.(earth)
  // Two leaves, painted like the heap they lead to.
  const leaf = (color: number) => {
    const group = new T.Group(), parts = [new T.BoxGeometry(.09, 1.3, .09).translate(0, .72, 0), new T.BoxGeometry(.07, 1.1, .07).translate(0, .68, -foldPlan.leaf)]
    for (const h of [.25, .6, .95, 1.22]) parts.push(new T.BoxGeometry(.045, .13, foldPlan.leaf).translate(0, h, -foldPlan.leaf / 2))
    parts.push(new T.BoxGeometry(.04, .10, Math.hypot(foldPlan.leaf, .95)).rotateX(-Math.atan2(.95, foldPlan.leaf)).translate(0, .73, -foldPlan.leaf / 2))
    const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({ name: 'Gate paint', color, roughness: .5 }))
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Swinging gate'
    group.add(mesh)
    root.add(group)
    return group
  }
  const gateZ = c.z - inner - race, eastLeaf = leaf(heapPaint[1]), westLeaf = leaf(heapPaint[0])
  eastLeaf.position.set(c.x + wide, g(c.x + wide, gateZ), gateZ)
  westLeaf.position.set(c.x - wide, g(c.x - wide, gateZ), gateZ)
  // The big gate shuts behind them.
  const doors = [-1, 1].map(s => {
    const p = inFold(c, Math.PI + s * mouth / outer, outer), t = new Timber(), group = new T.Group(), long = mouth - .05
    for (const h of [.22, .55, .88, 1.2]) t.plank([0, h, 0], [long, h, 0], .04, .13)
    t.plank([.05, .15, .03], [long - .05, 1.25, .03], .035, .12)
    t.post(0, 0, 0, 1.5, .08).post(long, .1, 0, 1.2, .05)
    group.add(t.build('Fold gate', 'planks', 0xe8d6b4))
    group.position.set(p.x, g(p.x, p.z), p.z)
    root.add(group)
    return { group, s }
  })
  const signs = (boards ? [[0, .47, 11.9], [1, -.47, 11.9]] as const : []).map(([heap, a, r]) => {
    const p = inFold(c, a, r), sign = board(heap), pole = new Timber(), y = g(p.x, p.z)
    for (const s of [-.8, .8]) pole.post(p.x + s, y - .3, p.z, 3.5, .07)
    root.add(pole.build('Sign posts'))
    sign.position.set(p.x, y + 2.35, p.z)
    sign.rotation.y = Math.PI
    root.add(sign)
    return sign
  })
  // Everybody is here.
  const people = typeof document === 'undefined' ? [] : guests.map(w => {
    const figure = new CastFigure(w.id, cloth()), at = inFold(c, w.a, w.r + .25)
    root.add(figure.root)
    return { w, figure, at, yaw: w.yaw ?? Math.atan2(c.x - at.x, c.z - 8 - at.z), seed: w.a * 3 + 5 }
  })
  // And these two run the gate.
  const heroes = typeof document === 'undefined' ? undefined : makeHeroes('sheep'), spots = { aron: { x: c.x + 2.0, z: c.z - 12.15, yaw: Math.PI - .5 }, joi: { x: c.x - 2.05, z: c.z - 12.1, yaw: Math.PI + .5 } }
  if (heroes) {
    root.add(heroes.root)
    for (const who of ['aron', 'joi'] as const) { const { rig } = heroes[who], at = spots[who]; rig.position.set(at.x, g(at.x, at.z), at.z); rig.rotation.set(0, at.yaw, 0) }
  }
  let clock = 0, shut = 0, cheer = 0, joy = 99, was = 0
  return {
    root, signs,
    /** Something went well: arms up. */
    cheer(power = 1) { if (power > .9 && joy > 5.8) joy = 0; cheer = Math.max(cheer, power) },
    update(dt: number, { swing, burst, closed, wants, singing, seen, heroes: here }: { swing: number; /** 1 when the ram has gone through: the leaves fly. */ burst: number; closed: boolean; wants: number; singing: boolean; seen: boolean; heroes: boolean }) {
      root.visible = seen
      if (!seen) return
      clock += dt
      cheer = Math.max(0, cheer - dt * .7)
      shut += ((closed ? 1 : 0) - shut) * (1 - Math.exp(-3.2 * dt))
      const [east, west] = leaves(swing)
      const fling = burst * burst * 1.5 * Math.cos((1 - burst) * 21)
      eastLeaf.rotation.y = -east - fling
      westLeaf.rotation.y = -west + fling
      for (const { group, s } of doors) group.rotation.y = s > 0 ? shut * 0 + (1 - shut) * -1.9 : Math.PI + (1 - shut) * 1.9
      if (heroes) {
        heroes.root.visible = here
        joy += dt
        if (singing && joy > 5.8) joy = 0
        // Whoever stands on the side it swings to gives it a push.
        if (Math.sign(Math.round(swing)) !== was) was = Math.sign(Math.round(swing))
        for (const who of ['aron', 'joi'] as const) {
          const at = spots[who], push = Math.min(1, Math.abs(swing - was) * 1.6), t = joy < 5.8 ? joy : clock % 9
          if (here) { heroes[who].apply(heroPose(who, joy < 5.8 ? glad : idle, t)); heroes[who].rig.rotation.set(push * .16, at.yaw + swing * .22, 0) }
        }
      }
      signs.forEach((sign, i) => { const on = wants === [1, -1][i] ? 1 : 0, k = 1 + on * (.10 + .07 * Math.sin(clock * 9)); sign.scale.setScalar(sign.scale.x + (k - sign.scale.x) * Math.min(1, dt * 12)); sign.rotation.z = on * .05 * Math.sin(clock * 9) })
      people.forEach(({ w, figure, at, yaw, seed }, i) => {
        const t = clock + seed, long = 9, acts = singing || cheer > .3 ? w.sing : w.acts, pose = perform(figure, acts, singing || cheer > .3 ? t % 60 : t % long, {})
        pose.x = at.x; pose.z = at.z; pose.yaw = yaw + .12 * Math.sin(t * .4)
        pose.rise = singing || cheer > .3 ? w.hop * 3 * Math.abs(Math.sin(t * 3.9)) : 0
        figure.plant(pose)
        figure.pose(pose, g)
        void i
      })
    },
  }
}
let shared: T.Material | undefined
const cloth = () => shared ??= castMaterial()
