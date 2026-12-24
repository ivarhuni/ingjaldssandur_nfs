import * as T from 'three'
import type { FieldContext } from './field'
import { Flames } from './flames'
import { GlowLights } from './glow-lights'
import { activeGraphics } from './graphics'
import { Timber } from './herd-walls'
import { Sparks } from './sparks'

// The fire at the fold. All afternoon it is a stack of driftwood that somebody has
// piled up behind the fence. When the flock is half sorted it is lit, it leaps up
// with every good run at the gate, and in the evening everybody sings beside it.

const turn = 2 * Math.PI
const up = new T.Vector3(0, 1, 0), from = new T.Vector3(), way = new T.Vector3(), warm = new T.Color(0xff8a34)
const wave = (t: number, n: number) => Math.sin(t * (5.1 + .7 * n) + n * 2.4) * .5 + Math.sin(t * (9.7 + 1.3 * n) + n * 5.1) * .5
/** The bed of the fire: where round the middle, how long, how broad. */
type Tongue = readonly [angle: number, out: number, long: number, wide: number]
const bed: readonly Tongue[] = [[0, 0, 2.3, .46], ...Array.from({ length: 5 }, (_, i): Tongue => [turn * i / 5 + .3, .50 + .14 * (i % 2), 1.2 + .4 * (i * 7 % 3) / 2, .34])]
/** And licks that tear loose from it, rise and are gone. */
const licks = 13, all = bed.length + licks

export function foldFire(ctx: Pick<FieldContext, 'ground'>, at: { x: number; z: number }) {
  const root = new T.Group(), { x, z } = at, y = ctx.ground(x, z)
  root.name = 'Eldurinn'
  const wood = new Timber()
  // A cone of driftwood, crossed below, with what was left over leaning on it.
  for (let i = 0; i < 13; i++) {
    const a = turn * i / 13 + .2 * Math.sin(i * 9), r = 1.25 + .2 * Math.sin(i * 5), high = 1.9 + .45 * Math.sin(i * 3.1)
    wood.plank([x + r * Math.cos(a), y + .02, z + r * Math.sin(a)], [x - .16 * Math.cos(a), y + high, z - .16 * Math.sin(a)], .13, .15)
  }
  for (let i = 0; i < 4; i++) { const a = turn * i / 4 + .5; wood.plank([x + 1.3 * Math.cos(a), y + .16 + .12 * i, z + 1.3 * Math.sin(a)], [x - 1.2 * Math.cos(a + .2), y + .2 + .12 * i, z - 1.2 * Math.sin(a + .2)], .16, .17) }
  root.add(wood.build('Wood for the fire', 'driftwood'))
  const high = typeof document !== 'undefined' && activeGraphics().shader === 'high'
  const flames = high ? new Flames(all, 'Fire at the fold', 'flames') : undefined, glow = high ? new GlowLights() : undefined, sparks = high ? new Sparks(420, 'Sparks of the fire', 'tyre sparks') : undefined
  // Light alone turns pale before an evening sky, so it also hides a little of what stands behind it.
  if (flames && glow && sparks) root.add(flames.mesh, flames.hides(.7), glow.mesh, sparks.mesh)
  // Where nobody has the time to walk through gas: cones of light that lick.
  const plain = high ? undefined : new T.InstancedMesh(new T.ConeGeometry(1, 1, 7, 3, true).translate(0, .5, 0), new T.MeshBasicMaterial({ name: 'Plain fire', color: 0xff7a22, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), all)
  if (plain) { plain.name = 'Plain fire'; plain.visible = plain.frustumCulled = false; root.add(plain) }
  const m = new T.Matrix4(), turned = new T.Quaternion(), big = new T.Vector3()
  let clock = 0, heat = 0, kick = 0, owed = 0, first = true
  return {
    root,
    /** Something went well: it leaps up. */
    flare(power = 1) { kick = Math.max(kick, power) },
    update(dt: number, lit: boolean) {
      const cold = heat < .004
      if (lit && heat === 0) kick = 1.6
      clock += dt
      heat += ((lit ? 1 : 0) - heat) * (1 - Math.exp(-1.1 * dt))
      kick = Math.max(0, kick - dt * (kick > 1 ? 1.1 : .75))
      if (!lit && cold && !first) return
      const size = heat * (.86 + .34 * kick)
      flames?.begin(); glow?.begin()
      if (flames) flames.seconds.value = clock * .13
      const burn = (i: number, l: number, wide: number, power: number) => {
        flames?.burn(from, way, l, wide, i < bed.length ? 0xffa238 : 0xff8420, power * .62, { lot: i * 13, ragged: 2.6, white: .10 })
        if (plain) plain.setMatrixAt(i, m.compose(from, turned.setFromUnitVectors(up, way), big.set(wide * 1.2, Math.max(.001, l * .8), wide * 1.2)))
      }
      bed.forEach(([a, r, long, wide], i) => {
        const w = wave(clock, i), lean = r ? -.24 : 0
        from.set(x + Math.cos(a) * r, y + .22, z + Math.sin(a) * r)
        way.set(Math.cos(a) * lean + .12 * wave(clock * .6, i + 3), 1, Math.sin(a) * lean + .12 * wave(clock * .5, i + 7)).normalize()
        burn(i, long * size * (1 + .22 * w), wide * (.6 + .4 * size), heat * (.62 + .16 * w))
      })
      for (let k = 0; k < licks; k++) {
        // Each its own pace and its own way up; at the foot of the next life it starts somewhere else.
        const life = clock * (.95 + .5 * ((k * .618) % 1)) + k * .377, u = life % 1, n = Math.floor(life) * 7 + k * 3, a = n * 2.399, r = .55 * ((n * .618) % 1) * (1 - .5 * u), s = Math.sin(Math.PI * Math.min(1, u * 1.15 + .08))
        from.set(x + Math.cos(a) * r + .16 * Math.sin(u * 7 + k) + .25 * u * u, y + .4 + 2.5 * u * size, z + Math.sin(a) * r + .16 * Math.cos(u * 6 + k * 2))
        way.set(.30 * Math.sin(u * 9 + k * 1.7) + .12, 1, .30 * Math.cos(u * 8 + k * 2.3)).normalize()
        burn(bed.length + k, (.35 + 1.15 * s) * size, (.10 + .20 * s) * (1.1 - .5 * u), heat * .85 * Math.max(0, s))
      }
      if (plain) { plain.visible = heat > .02; plain.instanceMatrix.needsUpdate = true }
      if (glow) { const f = 1 + .13 * wave(clock, 11); glow.add(x, y + 1.9, z, 15 + 4 * kick, warm, heat * f * (.95 + .7 * kick)); glow.add(x, y + .5, z, 4.5, warm, heat * f * 1.4, false) }
      if (sparks) {
        sparks.seconds.value = clock
        for (owed += dt * heat * (34 + 300 * kick); owed >= 1; owed--) {
          const a = turn * Math.random(), r = .7 * Math.random(), out = .3 + 1.5 * Math.random() ** 2
          sparks.add(x + r * Math.cos(a), y + 1.2 + Math.random(), z + r * Math.sin(a), clock - dt * Math.random(), out * Math.cos(a) + .5, 0, out * Math.sin(a) + .2, 1.1 + 1.5 * Math.random(), .006 + .007 * Math.random(), 5 + (4.5 + 3 * kick) * Math.random(), 1.5, turn * Math.random(), 1, .42, .12, .4)
        }
        sparks.flush(first)
      }
      flames?.end(first); glow?.end(first)
      first = false
    },
    dispose() { glow?.begin(); glow?.end() },
  }
}
