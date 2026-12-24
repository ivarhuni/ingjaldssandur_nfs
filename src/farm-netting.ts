import * as T from 'three'
import { hasFarmModel } from './farm-models'
import { farmsModelled } from './farm-stand'
import { gathered, type Thing } from './farm-things'
import { activeGraphics } from './graphics'
import type { FarmKit, Frame } from './farm-kit'
import type { Steps } from './steps'
import type { SkyLight } from './sky'

// Icelandic sheep fencing: round posts, netting with its wires closer together
// at the foot, one strand of barbed wire above it, and wool where the ewes have
// squeezed by. The netting is one strip per run. Its wires are worked out per
// pixel from their real thickness, so they never flicker and turn into a thin
// veil far off.

/** Netting along a pasture, or the green garden wire round the house at Brekka. */
export type Wire = 'pasture' | 'garden'
interface Post { p: Frame, height: number, gate: boolean }
interface Run { wire: Wire, posts: Post[] }

export interface FenceTold { garden: boolean, owner: readonly number[], posts: readonly { x: number, y: number, z: number, gate: boolean }[], net: T.BufferGeometry }

const top = { pasture: .92, garden: .56 }, barb = 1.10
const runs = new WeakMap<FarmKit, Run[]>()

const wobble = ({ x, z }: T.Vector3, k: number) => { const s = Math.sin(x * 12.9898 * k + z * 78.233) * 43758.5453; return s - Math.floor(s) }

/** One more post, joined to the last one when it is given. False when there is no model of a post. */
export function wired(p: Frame, prev: Frame | null, gate: boolean, wire: Wire = 'pasture') {
  if (!farmsModelled() || !hasFarmModel('post')) return false
  const { kit } = p
  let list = runs.get(kit)
  if (!list) {
    const all = list = [] as Run[]
    runs.set(kit, all)
    kit.last(function* () {
      runs.delete(kit)
      for (const run of all) yield* finish(kit, run)
    })
  }
  const last = list.at(-1), post = { p, height: 1, gate }
  if (prev && last?.wire === wire && last.posts.at(-1)?.p === prev) last.posts.push(post)
  else list.push({ wire, posts: [post] })
  return true
}

function* finish(kit: FarmKit, { wire, posts }: Run): Steps<void> {
  const things: Thing[] = [], garden = wire === 'garden', n = posts.length, owner: number[] = []
  const along = (i: number) => {
    const a = posts[Math.max(0, i - 1)].p.origin, b = posts[Math.min(n - 1, i + 1)].p.origin
    const v = b.clone().sub(a).setY(0)
    return v.lengthSq() ? v.normalize() : new T.Vector3(1, 0, 0)
  }
  const turned = (i: number, yaw = 0) => { const v = along(i); return Math.atan2(-v.z, v.x) + yaw }
  posts.forEach(({ p, gate }, i) => {
    const a = wobble(p.origin, 1), b = wobble(p.origin, 1.7), c = wobble(p.origin, 2.3)
    const stout = gate || posts[i + 1]?.gate || !garden && (!i || i === n - 1)
    const at = (yaw: number) => p.at(0, 0, 0, yaw - p.yaw)
    if (stout) things.push({ p: at(a * 6), id: 'strainer', size: garden ? [.55, .62, .55] : [1, 1, 1], tone: garden ? .55 : 1. + .35 * b })
    else {
      // Bought posts, and among them driftwood that somebody split himself.
      const girth = garden ? .62 + .12 * a : a > .8 ? 1.5 + .4 * b : .92 + .25 * b
      things.push({ p: at(a * 6.28), id: 'post', rx: (b - .5) * .09, rz: (c - .5) * .09,
        size: [girth, garden ? .54 + .03 * b : .95 + .12 * c, girth], tone: garden ? .55 + .12 * c : .95 + .55 * c })
    }
    // A stay on the slant holds the end of a run against the pull of the wire.
    if (!garden && n > 2 && (!i || i === n - 1)) {
      const s = i ? -1 : 1, v = along(i).multiplyScalar(s), foot = kit.height(p.origin.x + v.x * 1.02, p.origin.z + v.z * 1.02)
      const stay = p.at(0, 0, 0, turned(i, s > 0 ? 0 : Math.PI) - p.yaw)
      stay.origin.addScaledVector(v, 1.02).setY(foot)
      things.push({ p: stay, id: 'post', rz: Math.atan2(1.02, .95 + p.origin.y - foot), size: [.9, 1.1, .9], tone: 1.05 })
    }
    if (gate && i) {
      const from = posts[i - 1].p.origin, gap = from.clone().setY(0).distanceTo(p.origin.clone().setY(0))
      const hinge = posts[i - 1].p.at(0, 0, 0, Math.atan2(from.z - p.origin.z, p.origin.x - from.x) - posts[i - 1].p.yaw)
      hinge.origin.lerp(p.origin, .16 / gap)
      things.push({ p: hinge, id: 'gate', rz: Math.atan2(p.origin.y - from.y, gap), size: [(gap - .33) / 3.7, 1, 1] })
    }
    // Wool, more of it in some fields than in others.
    if (!garden && i && !gate) for (let k = 0; k < 3; k++) {
      const t = wobble(p.origin, 3.1 + k), h = wobble(p.origin, 5.3 + k)
      if (h > .34) continue
      const from = posts[i - 1].p.origin, tuft = p.kit.world.ground(from.x + (p.origin.x - from.x) * t, from.z + (p.origin.z - from.z) * t, turned(i))
      tuft.origin.y += k ? .28 + h : barb - .035
      things.push({ p: tuft, id: 'wool', size: .8 + t * .8, tone: .8 + .2 * t })
    }
    while (owner.length < things.length) owner.push(i)
  })
  const high = activeGraphics().model === 'high'
  const name = garden ? 'Farms · garden fence' : 'Farms · fence'
  const lod = yield* gathered(kit, name, things, high ? [14, 75, 900] : [4, 40, 600])
  if (n > 1) {
    const net = new T.Mesh(strip(kit, wire, posts, lod.position, high ? 6 : 3), netting(kit.light, wire, kit.winter))
    net.name = name + ' · netting'
    // Every distance but the last empty one shows it: a run is never bare posts.
    lod.levels.slice(0, -1).forEach(({ object }, i) => object.add(i ? net.clone() : net))
    // A car that drives into it: which things hang on which post, and the netting they carry (crash-fence.ts).
    lod.userData.fence = { garden, owner, posts: posts.map(({ p, gate }) => ({ x: p.origin.x, y: p.origin.y, z: p.origin.z, gate })), net: net.geometry } satisfies FenceTold
  }
  kit.add(lod)
}

/** Netting and barbed wire hung between the posts, along the ground below it. */
function strip(kit: FarmKit, wire: Wire, posts: readonly Post[], from: T.Vector3, steps: number) {
  const position: number[] = [], uv: number[] = [], index: number[] = []
  const garden = wire === 'garden', side = new T.Vector3()
  let run = 0
  for (let i = 1; i < posts.length; i++) {
    const a = posts[i - 1].p.origin, b = posts[i].p.origin, long = Math.hypot(b.x - a.x, b.z - a.z)
    side.set(b.z - a.z, 0, a.x - b.x).normalize()
    const slack = wobble(b, 7), sag = garden ? .012 : .02 + .055 * slack * slack
    const bands = posts[i].gate ? [] : garden ? [[.03, top.garden, 0]] : [[.035, top.pasture, 0], [barb - .03, barb + .03, 10]]
    for (const [low, high, place] of bands) {
      const first = position.length / 3
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, drop = 4 * sag * t * (1 - t), bulge = garden ? .03 : .047 + .05 * Math.sin(Math.PI * t) * (wobble(b, 9) - .4)
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, line = a.y + (b.y - a.y) * t
        // The foot follows the ground, the upper edge the posts.
        const ground = Math.min(line + .12, Math.max(line - .25, kit.height(x, z)))
        for (const h of [low, high]) {
          const y = place ? line + h - drop * 1.3 : h === low ? ground + low : line + high - drop
          position.push(x + side.x * bulge - from.x, y - from.y, z + side.z * bulge - from.z)
          uv.push(run + long * t, place ? place + h - barb : h - low)
        }
        if (k) { const c = first + 2 * k; index.push(c - 2, c, c - 1, c - 1, c, c + 1) }
      }
    }
    run += long
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('normal', new T.Float32BufferAttribute(position.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
  g.setIndex(index)
  return g
}

const paints = new Map<string, T.MeshLambertMaterial>()
function netting(light: SkyLight, wire: Wire, winter: boolean) {
  const key = light + wire + winter
  const old = paints.get(key)
  if (old) return old
  const garden = wire === 'garden'
  const material = new T.MeshLambertMaterial({ name: 'Farms · netting', transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true })
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 wireAt;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nwireAt = uv;')
    shader.fragmentShader = (garden ? '#define GARDEN\n' : '') + (winter ? '#define FROST\n' : '') + /* glsl */`
      varying vec2 wireAt;
      // The share of a pixel that a wire of this width covers.
      float strand(float d, float w, float px) { return min(1., w / px) * clamp(.5 + (max(w,px) * .5 - abs(d)) / px, 0., 1.); }
      float wireHash(float x) { return fract(sin(x * 127.1) * 43758.5453); }
    ` + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      vec2 px = fwidth(wireAt) + 1e-5;
      float cover, old = wireHash(floor(wireAt.x / 4.12));
      vec3 zinc = mix(vec3(.50,.53,.54), vec3(.27,.17,.11), smoothstep(.45,1.,old) * .8);
      #ifdef FROST
        const float fat = .0042;
        zinc = mix(zinc, vec3(.86,.90,.96), .6);
      #else
        const float fat = .0029;
      #endif
      if (wireAt.y > 5.) {
        // Two strands twisted together with a knot of four points every 11 cm.
        vec2 q = vec2(wireAt.x, wireAt.y - 10.);
        cover = strand(q.y + .0012 * sin(q.x * 190.), fat, px.y);
        float knot = (fract(q.x / .11) - .5) * .11, near = 1. - smoothstep(.013,.015,abs(q.y));
        float p2 = max(px.x,px.y);
        cover = max(cover, near * max(strand(knot - q.y * .45, .0022, p2), strand(knot + .004 + q.y * .5, .0022, p2)));
        cover = max(cover, strand(q.y, .0062, px.y) * (1. - smoothstep(.007,.009,abs(knot))));
      } else {
        #ifdef GARDEN
          // Hexagons would be lost at this size: a green lattice of 5 cm.
          vec2 cell = wireAt / .05;
          vec2 d = (fract(cell + .5) - .5) * .05;
          cover = 1. - (1. - strand(d.x, .0016, px.x)) * (1. - strand(d.y, .0016, px.y));
          cover = max(cover, strand(wireAt.y - .515, .004, px.y));
          zinc = vec3(.055,.15,.075);
        #else
          // Wires 9 cm apart at the foot and 16 at the top, stays every 15.
          float y = wireAt.y, k = (sqrt(.0081 + .024 * y) - .09) / .012;
          float gap = .09 + .012 * k, bent = .006 * sin(wireAt.x * 41.) * wireHash(floor(k) + 3.);
          float level = (fract(k + .5) - .5) * gap + bent;
          float stay = (fract(wireAt.x / .15 + .06 * (wireHash(floor(k)) - .5)) - .5) * .15;
          float across = strand(level, k < .5 || k > 6.4 ? fat * 1.35 : fat, px.y), upright = strand(stay, fat * .92, px.x);
          cover = 1. - (1. - across) * (1. - upright);
          // The hinged knots.
          cover = max(cover, (1. - smoothstep(.004,.0065 + px.x,length(vec2(stay,level)))) * min(1.,.012 / (px.x + px.y)));
        #endif
      }
      diffuseColor = vec4(zinc, cover);
      if (cover < .004) discard;
    `).replace('#include <normal_fragment_begin>', /* glsl */`
      // A round wire catches light from wherever it comes.
      vec3 normal = normalize(normalize(vViewPosition) + normalize(vNormal));
      vec3 nonPerturbedNormal = normal;
    `)
  }
  material.customProgramCacheKey = () => 'farm-netting' + garden + winter
  paints.set(key, material)
  material.addEventListener('dispose', () => paints.delete(key))
  return material
}
