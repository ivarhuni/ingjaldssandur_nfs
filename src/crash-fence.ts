import { Vector3 } from 'three'
import type { Actor } from './crash-cast'
import { away, type Blow, type Play, type Theatre } from './crash-acts'
import type { Fence, FenceSpan } from './crash-stands'
import { colours } from './crash-mess'
import { Fleck } from './toy-flecks'

// Fences. The netting gives and springs back, or two posts fly off ahead of the
// car and the wire lies down until nobody is near.

const { sin, cos, exp, abs, min, max, hypot, PI } = Math

/** Moves the netting between two posts: move(t, high) from post to post and from the ground to the top wire. */
function shape(span: FenceSpan, move: (t: number, high: number, out: { x: number, y: number, z: number }) => void) {
  const { fence, first, each, bands } = span, net = fence.told.net.getAttribute('position'), to = net.array as Float32Array, { original } = fence, steps = each / 2 - 1
  for (let band = 0; band < bands; band++) for (let k = 0; k <= steps; k++) for (let h = 0; h < 2; h++) {
    const i = 3 * (first + band * each + 2 * k + h)
    way.x = way.y = way.z = 0
    move(k / steps, band ? 1 : h, way)
    to[i] = original[i] + way.x; to[i + 1] = original[i + 1] + way.y; to[i + 2] = original[i + 2] + way.z
  }
  const flat = net as typeof net & { addUpdateRange(at: number, n: number): void }
  flat.addUpdateRange(3 * first, 3 * each * bands)
  net.needsUpdate = true
}
const way = { x: 0, y: 0, z: 0 }
const spanAt = (f: Fence, i: number) => f.spans.find(s => s.i === i)

/** Which play a fence answers with. */
export type FenceAct = 'sling' | 'popped'

export function* fencePlay(s: Theatre, span: FenceSpan, b: Blow, act: FenceAct): Play {
  const { fence, a, b: c } = span, long = hypot(c.x - a.x, c.z - a.z), t0 = min(.85, max(.15, ((b.x - a.x) * (c.x - a.x) + (b.z - a.z) * (c.z - a.z)) / (long * long)))
  const left = fence.posts[span.i - 1], right = fence.posts[span.i]
  const peak = (t: number) => t < t0 ? t / t0 : (1 - t) / (1 - t0)
  s.sound.play('twang', b.x, b.z, 1, fence.garden ? 1.7 : 1)
  if (act === 'sling') {
    // The wire goes along, as far as it will, and then it wants to be straight again.
    const near = [left, right].map(p => p && !p.busy ? s.whole(p) : undefined), deep = min(2.4, .7 + b.speed * .07)
    const pull = (d: number) => {
      shape(span, (t, high, out) => { const k = d * peak(t) ** .8; out.x = b.dx * k; out.z = b.dz * k; out.y = -.25 * abs(k) * high })
      for (const p of near) if (p) { p.bend(b.dx * d * .32, b.dz * d * .32); p.draw() }
    }
    for (let t = 0; t < .16;) { t += yield; pull(deep * sin(min(1, t / .16) * PI / 2)) }
    // Whoever stops on the wire holds it down: it springs when he has gone on.
    const over = () => { const u = min(1, max(0, ((s.car.x - a.x) * (c.x - a.x) + (s.car.z - a.z) * (c.z - a.z)) / (long * long))); return hypot(s.car.x - a.x - u * (c.x - a.x), s.car.z - a.z - u * (c.z - a.z)) < s.car.long + .7 }
    while (over()) yield
    s.mess.bits(Fleck.Petal, 14, b.x, a.y + .7, b.z, b.dx * 5, b.dz * 5, .08, colours.feather, { up: 4 })
    for (let t = 0; t < 1.3;) { t += yield; pull(deep * exp(-3.4 * t) * cos(24 * t)) }
    shape(span, () => {})
    for (const p of near) p?.still(), p?.draw()
    return
  }
  // The posts and how high each of them is, for the netting between them.
  const n = fence.told.posts.length, high = new Map<number, number>(), actors = new Map<number, Actor>()
  const from = max(0, span.i - 1), to = min(n - 1, span.i)
  for (let i = from; i <= to; i++) { const p = fence.posts[i]; if (!p || p.busy) continue; const actor = s.whole(p); if (actor) actors.set(i, actor) }
  const hang = () => {
    for (let i = from; i <= to + 1; i++) {
      const own = spanAt(fence, i)
      if (!own) continue
      const l = high.get(i - 1) ?? 0, r = high.get(i) ?? 0
      shape(own, (t, h, out) => { out.y = (l + (r - l) * t) * (.35 + .65 * h) })
    }
  }
  // Two posts are off, head over heels, and the wire lies down.
  s.sound.play('crack', b.x, b.z, .8, 1.2)
  const start = [...actors].map(([i, p]) => ({ i, p, vx: b.dx * (5 + b.speed * .4) + (s.dice() - .5) * 5 - b.dz * (i < span.i ? 3 : -3), vz: b.dz * (5 + b.speed * .4) + (s.dice() - .5) * 5 + b.dx * (i < span.i ? 3 : -3), up: 6 + 4 * s.dice(), spin: 9 + 8 * s.dice() }))
  for (const { p } of start) { p.about = .5; s.mess.bits(Fleck.Clod, 16, p.x, p.y + .05, p.z, b.dx * 4, b.dz * 4, .06, colours.earth, { up: 5 }) }
  const down = new Set<number>()
  for (let t = 0; t < 1.5;) {
    const dt = yield
    t += dt
    for (const o of start) {
      const { p, i } = o
      if (down.has(i)) continue
      o.up -= 21 * dt
      p.x += o.vx * dt; p.z += o.vz * dt; p.y += o.up * dt
      const g = s.ground(p.x, p.z)
      // It comes down on its point, sticks there and shivers.
      if (p.y < g && o.up < 0) { down.add(i); p.y = g - .12; p.turn.identity(); p.spin(axis(b), .35); s.sound.play('twang', p.x, p.z, .5, 1.9); s.sound.play('tok', p.x, p.z, .6) } else p.spin(axis(b), t * o.spin)
      p.draw()
      high.set(i, -.8 * min(1, t / .25))
    }
    hang()
  }
  yield* away(s, b.x, b.z)
  high.clear()
  for (let i = from; i <= to + 1; i++) { const own = spanAt(fence, i); if (own) shape(own, () => {}) }
  for (const p of actors.values()) { p.still(); p.draw() }
}
const across = new Vector3()
/** The axis that a thing turns about when it is thrown forward. */
const axis = (b: Blow) => across.set(b.dz, 0, -b.dx)
