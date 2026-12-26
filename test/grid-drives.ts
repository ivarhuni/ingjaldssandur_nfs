import { Group, type Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { parapet } from '../src/bridge-parapet'
import { solid, touching, type Hull, type Touch } from '../src/crash-shapes'
import { closeCrash, openCrash } from '../src/crash-world'
import { bridge, deckHalfLength } from '../src/descent'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { openStrand } from '../src/sea-play'
import type { terrainFor } from '../src/terrain-height'

// A default car drives in Free Roam from every spot of a grid round one place, with the world that answers, and is looked at in every picture and where it stops.

type Land = ReturnType<typeof terrainFor>
type At = (x: number, z: number) => number
export interface Start { x: number, z: number, yaw: number, name: string, speed?: number }
export interface Report { drives: number, fetched: number, stood: number, bad: string[], ends: string[], /** The hardest knock of every drive that was not fetched, 0 to 1, and how far it came along the bridge. */ knocks: { start: Start, hit: number, along: number }[] }
const { position: p, right: r, forward: f } = road624.at(bridge), deckYaw = Math.atan2(f.x, -f.z), slab = Math.atan2(-r.z, r.x)
/** Metres along the bridge and to its right, from its middle. */
export const fromDeck = (x: number, z: number) => [(x - p.x) * f.x + (z - p.z) * f.z, (x - p.x) * r.x + (z - p.z) * r.z] as const
const beam = .9, nose = 2.1, track = .79, front = 1.33, rear = 1.33
const walls = [-1, 1].map(side => solid(0, p.x + side * r.x * (parapet.inner + parapet.thick / 2), p.z + side * r.z * (parapet.inner + parapet.thick / 2), slab, parapet.thick / 2, deckHalfLength, -999, 999))

/** wide and back: metres beside the axis and before the middle of the bridge, first, last and step. */
export function bridgeStarts(wide: readonly [number, number, number], back: readonly [number, number, number], turns = [0], speed = 0) {
  const starts: Start[] = []
  for (const way of [1, -1]) for (const turn of turns) for (let a = back[0]; a <= back[1]; a += back[2]) for (let w = wide[0]; w <= wide[1] + 1e-9; w += wide[2])
    starts.push({ x: p.x - way * a * f.x + w * r.x, z: p.z - way * a * f.z + w * r.z, speed, yaw: deckYaw + (way > 0 ? 0 : Math.PI) + turn, name: (way > 0 ? 'down' : 'up') + ' the valley from ' + a.toFixed(2) + ' m before the bridge, ' + w.toFixed(2) + ' m beside' + (turn ? ', turned ' + turn : '') + (speed ? ', at ' + speed + ' m/s' : '') })
  return starts
}

export function drives(land: Land, sheet: At, road: At, starts: readonly Start[], { gas = 78, frames = 260, hands }: { gas?: number, frames?: number, /** Drives another way: what she does on every frame. */ hands?: (k: number) => object } = {}): Report {
  const scene = new Group(), root = new Group(), ground = drivingSurface(road624), car = cars[0]
  scene.add(root)
  const world = openCrash({ root, track: road624, ground, light: 'day', winter: false, car, draw() {} } as unknown as FieldContext, () => undefined)!
  const report: Report = { drives: 0, fetched: 0, stood: 0, bad: [], ends: [], knocks: [] }, hull: Hull = { x: 0, z: 0, fx: 0, fz: 0, wide: beam, long: nose, low: 0, high: 1 }, touch: Touch = { nx: 0, nz: 0, deep: 0, px: 0, pz: 0 }
  const field = { ...openStrand(land), pace: { height: land.height, road: land.nearbyRoad } }
  try {
    for (const start of starts) {
      const run = new RoamDrive(field, car, makeTune(car))
      Object.assign(run, { x: start.x, z: start.z, yaw: start.yaw, speed: start.speed ?? 0 })
      const say = (what: string, k: number) => { const [a, w] = fromDeck(run.x, run.z); report.bad.push(start.name + ': ' + what + ' on frame ' + k + ' at ' + run.x.toFixed(2) + ' ' + run.z.toFixed(2) + ' (' + a.toFixed(2) + ' along, ' + w.toFixed(2) + ' aside)') }
      let still = 0, k = 0, good = true, hit = 0, on = false
      report.drives++
      for (; k < frames && still < 75 && good; k++) {
        run.update(1 / 60, { steer: k < Math.min(gas, 85) && k % 42 === 0 ? .11 : 0, throttle: k < gas ? 1 : 0, brake: 0, handbrake: k >= gas, reset: false, ...hands?.(k) } as Parameters<RoamDrive['update']>[1])
        if (run.recovered) break
        hit = Math.max(hit, run.impact)
        still = k >= gas && run.speed === 0 ? still + 1 : 0
        const { x, z, yaw } = run, fx = Math.sin(yaw), fz = -Math.cos(yaw), [a, w] = fromDeck(x, z)
        Object.assign(hull, { x, z, fx, fz })
        for (const wall of walls) if (touching(hull, wall, touch) && touch.deep > .06) { say('body ' + touch.deep.toFixed(2) + ' m in the parapet', k); good = false; break }
        // Whoever is between the parapets leaves by the ends.
        if (Math.abs(a) < deckHalfLength) { if (Math.abs(w) < parapet.inner) on = true; else if (on && good) { say('over the parapet', k); good = false } } else on = false
        const lean = Math.abs(ground(x - fz, z + fx) - ground(x + fz, z - fx)) / 2
        if (good && Math.abs(a) < deckHalfLength && Math.abs(w) < parapet.inner && lean > .05) { say('leans ' + lean.toFixed(2) + ' on the deck', k); good = false }
      }
      world.retired(run)
      if (run.recovered) { report.fetched++; continue }
      report.knocks.push({ start, hit, along: fromDeck(run.x, run.z)[0] })
      if (!good) continue
      report.stood++
      // Where it stands, as the field puts it there (roam.ts) and the world lifts it (crash-stance.ts).
      const { x, z, yaw } = run, fx = Math.sin(yaw), fz = -Math.cos(yaw), a = ground(x + front * fx, z + front * fz), b = ground(x - rear * fx, z - rear * fz), side = (ground(x - fz, z + fx) - ground(x + fz, z - fx)) / 2
      const plane = (u: number, v: number) => (a + b) / 2 + (a - b) / (front + rear) * v + side * u, place = (u: number, v: number) => [x + v * fx - u * fz, z + v * fz + u * fx] as const
      const lift = Math.max(0, ...[-1, 1].flatMap(u => [-rear, front].map(v => ground(...place(u * track, v)) - plane(u * track, v))))
      // Four wheels never all touch where the ground is twisted. Three do.
      const tyres = [-track, track].flatMap(u => [-rear, front].map(v => { const [q, s] = place(u, v); return plane(u, v) + lift - Math.max(road(q, s), land.height(q, s)) })).sort((i, j) => i - j), air = Math.max(tyres[2], tyres[3] - .4)
      let gravel = -9
      for (const u of [-beam, beam]) for (let v = -1.5; v <= 1.5; v += .3) { const [q, s] = place(u, v); gravel = Math.max(gravel, sheet(q, s) - plane(u, v) - lift) }
      const slope = Math.max(Math.abs(side), Math.abs(a - b) / (front + rear)), [along, aside] = fromDeck(x, z)
      report.ends.push([start.name, x.toFixed(2), z.toFixed(2), 'along', along.toFixed(2), 'aside', aside.toFixed(2), 'air', air.toFixed(2), 'gravel', gravel.toFixed(2), 'slope', slope.toFixed(2)].join(' '))
      if (air > .3) say('tyres in the air: ' + tyres.map(t => t.toFixed(2)), k)
      else if (gravel > .5) say('the river ' + gravel.toFixed(2) + ' m up its side', k)
      else if (slope > .7) say('stands on its nose, slope ' + slope.toFixed(2), k)
    }
  } finally { closeCrash() }
  return report
}
