import * as T from 'three'
import { chrome, gold, ink, orange, skin, teak, white, type CraftRun, type Hull, type Yard } from './sea-craft-kit'
import type { Parts, Point } from './story-machinery-parts'
import { boatTune, type BoatTune } from './sea-drive'

// The eighteen boats. Every machine keeps its own body and grows what suits it:
// a needle, a lifeboat, a hydrofoil, a puffin, a paddle steamer, a longship.

/** What becomes of a wheel: tuck lies down inside the hull, jet turns its face aft and spins as a turbine, paddle stays up and churns, fan rises on an arm and blows, spare hangs on the stern, float lies on the water outside. */
export type Role = 'tuck' | 'jet' | 'paddle' | 'fan' | 'spare' | 'float' | 'none'
export interface Form {
  /** What it is called, English and Icelandic. */
  name: readonly [string, string]
  hull?: Hull
  front: Role, rear: Role
  /** How high up the vehicle the water stands when it lies still. */
  water: number
  tune: BoatTune
  fit?(yard: Yard, paint: number): void
  /** How the hull throws water: 1 a light speedboat. */
  spray: number
}

const base: Hull = { stem: -3.3, stern: 2.55, beam: 1.16, mid: -.5, keel: -.22, chine: .06, sheer: .60, rise: .26, full: 1.9, split: -1.75, inner: .88, side: white, under: 0x20272e, stripe: white, deck: white, rail: chrome }
const tune = (o: Partial<BoatTune>): BoatTune => ({ ...boatTune, ...o })
const each = (f: (s: 1 | -1) => void) => { f(-1); f(1) }

/** A float with a needle nose on two arms. It swings down and out from under the sill. */
function sponson(yard: Yard, x: number, y: number, z0: number, z1: number, r: number, hue: number, tip: number, a = .16, b = .62) {
  each(s => yard.part('float', p => {
    const long = z1 - z0
    skin(p, (u) => u < .16 ? tip : u > .9 ? ink : hue, 18, 14, (u, v) => {
      const f = Math.max(0, 1 - u / .42), k = Math.sqrt(Math.max(0, 1 - f ** 2.4)) * (u > .94 ? 1 - (u - .94) * 4 : 1), t = v * Math.PI * 2
      const c = Math.cos(t), n = Math.sin(t)
      return [k * r * .86 * Math.sign(c) * Math.abs(c) ** .8, k * r * (n > 0 ? .72 : 1.05) * Math.sign(n) * Math.abs(n) ** .9 + f * f * r * .55, z0 + u * long - (z0 + z1) / 2]
    })
    for (const z of [-long * .16, long * .24]) p.pipe(chrome, .035, [[0, r * .5, z], [-s * .16, r * .95, z], [-s * (x - .62), r * 1.05, z]])
    p.box(white, [r * .5, .02, long * .42], [0, r * .72, long * .14], .008)
  }, { a, b, from: [s * (x - .85), y + .22, (z0 + z1) / 2, 0, 0, s * 1.3], via: [s * (x + .22), y - .10, (z0 + z1) / 2, 0, 0, s * .35], to: [s * x, y, (z0 + z1) / 2] }))
}

/** A ring round a turbine or a fan, with stays. */
function shroud(yard: Yard, x: number, y: number, z: number, r: number, hue: number, cage = false, a = .46, b = .74) {
  each(s => {
    if (x === 0 && s > 0) return
    yard.part('shroud', p => {
      p.add(hue, new T.CylinderGeometry(r * 1.12, r * 1.02, .22, 28, 1, true).rotateX(Math.PI / 2))
      p.add(chrome, new T.TorusGeometry(r * 1.12, .022, 8, 30).translate(0, 0, .11))
      if (cage) {
        for (const k of [.38, .72]) p.add(chrome, new T.TorusGeometry(r * 1.12 * k, .009, 5, 26).translate(0, 0, .14))
        for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI; p.bar(chrome, .009, [-Math.cos(t) * r * 1.1, -Math.sin(t) * r * 1.1, .13], [Math.cos(t) * r * 1.1, Math.sin(t) * r * 1.1, .13], 5) }
      }
    }, { a, b, from: [s * x * .5, y * .7, z - 1.1], via: [s * x, y, z + .5], to: [s * x, y, z] })
  })
}

/** A low rail round the foredeck that stands up. */
function railing(yard: Yard, y: number, z0: number, z1: number, x: number, hue = white) {
  each(s => yard.part('railing', p => {
    const at = (t: number): Point => [0, .34, z0 + (z1 - z0) * t]
    p.bar(hue, .018, at(0), at(1), 8)
    p.bar(hue, .012, [0, .18, z0], [0, .18, z1], 6)
    for (let i = 0; i <= 4; i++) p.bar(hue, .014, [0, 0, z0 + (z1 - z0) * i / 4], at(i / 4), 6)
  }, { a: .62, b: .80, from: [s * x, y, 0, 0, 0, s * 1.5], to: [s * x, y, 0, 0, 0, s * .05] }))
}

/** A beacon that pops up and turns. */
function beacon(yard: Yard, x: number, y: number, z: number, hue: number) {
  const node = yard.part('beacon', p => { p.bar(ink, .085, [0, 0, 0], [0, .05, 0], 16); p.bar(chrome, .05, [0, .05, 0], [0, .07, 0], 12) }, { a: .74, b: .88, from: [x, y - .16, z], to: [x, y, z] })
  const turn = yard.part('beacon light', p => p.add(hue, new T.CapsuleGeometry(.062, .06, 4, 14).translate(0, .13, 0)), { a: .74, b: .88, from: [0, 0, 0], to: [0, 0, 0] }, yard.bright, node)
  yard.alive.push(({ seconds }) => { const s = .84 + .16 * Math.sign(Math.sin(seconds * 9)); turn.scale.setScalar(s) })
}

/** A gun for water that turns up out of the deck. Its muzzle is where the spray starts. */
function cannon(yard: Yard, x: number, y: number, z: number, hue: number) {
  const foot = yard.part('cannon foot', p => { p.bar(ink, .12, [0, 0, 0], [0, .10, 0], 16); p.bar(chrome, .07, [0, .1, 0], [0, .24, 0], 14) }, { a: .52, b: .70, from: [x, y - .3, z], to: [x, y, z] })
  const gun = yard.part('cannon', p => { p.bar(hue, .055, [0, 0, .18], [0, 0, -.52], 14, .042); p.bar(chrome, .066, [0, 0, -.52], [0, 0, -.60], 14); p.oval(hue, [.10, .10, .12], [0, 0, .06]) }, { a: .64, b: .84, from: [0, .26, 0, -1.4], to: [0, .28, 0, .42] }, yard.paint, foot)
  gun.name = 'Boat · muzzle'
}

const row = (n: number, f: (i: number, t: number) => void) => { for (let i = 0; i < n; i++) f(i, n < 2 ? .5 : i / (n - 1)) }

const steamer = (paint: number, o: Partial<Hull> = {}): Hull => ({ ...base, stem: -3.25, stern: 2.15, beam: 1.02, mid: -.7, keel: -.10, chine: .16, sheer: .68, rise: .30, full: 2.5, split: -1.05, inner: .40, rail: white, side: paint, deck: teak, under: 0x2a1f1c, stripe: white, waist: z => z > .10 ? .64 : z > -.35 ? .64 + .36 * ((.10 - z) / .45) : 1, ...o })
const heavy = { length: 5.4, beam: 2.0, draught: .42, rise: .16, lean: .55, turn: 1.18, grip: 2.4 }

const forms: Record<string, (paint: number, accent: number) => Form> = {
  cx30: paint => ({ name: ['Speedboat', 'Hraðbátur'], front: 'tuck', rear: 'jet', water: .20, spray: 1, tune: tune({ top: 34, thrust: 15, draught: .20, rise: .22 }),
    hull: { ...base, stem: -3.55, side: paint, deck: paint, under: 0x1c2227 },
    fit(y) { shroud(y, .60, .34, 2.72, .36, ink); y.wing(2.05, 1.0, 1.08, paint, white); y.lamps(.86, .72, -2.15); y.flag(-.92, .60, 2.36)
      y.part('screen', p => skin(p, 0x9fd3e6, 12, 2, (u, v) => { const t = (u - .5) * 2; return [t * .74, .02 + v * .16, Math.abs(t) ** 2 * .34 + v * .10] }), { a: .66, b: .84, from: [0, .70, -2.28, 1.4], to: [0, .72, -2.42] }) } }),
  volvo: paint => ({ name: ['Lifeboat', 'Björgunarbátur'], front: 'tuck', rear: 'spare', water: .24, spray: 1.25, tune: tune({ top: 29, thrust: 12, draught: .24, rise: .16, lean: .7, beam: 2.6, leap: .92 }),
    hull: { ...base, stem: -3.2, stern: 2.95, beam: 1.26, full: 3.1, sheer: .72, rise: .36, split: -1.85, inner: .86, side: orange, deck: white, stripe: white, under: paint, rail: ink },
    fit(y) {
      each(s => y.tube('fender', orange, .15, [[s * 1.30, .60, 2.86], [s * 1.38, .62, 1.2], [s * 1.38, .64, -.5], [s * 1.22, .76, -1.9], [s * .74, .92, -2.8]], .30, .68, 5, white))
      each(s => y.part('grab rope', p => row(6, i => { const z = 2.4 - i * .78; p.pipe(white, .013, [[s * 1.50, .66, z], [s * 1.54, .50, z - .20], [s * 1.54, .50, z - .56], [s * 1.50, .66, z - .76]], 8) }), { a: .62, b: .80, from: [0, .3, 0], to: [0, 0, 0] }))
      y.part('wheelhouse lamp', p => { p.bar(ink, .15, [0, 0, .10], [0, 0, -.12], 18, .17); p.bar(0xfff6d8, .145, [0, 0, -.12], [0, 0, -.135], 18) }, { a: .68, b: .86, from: [0, 1.40, -.35, 2.6], to: [0, 1.62, -.35] })
      beacon(y, .42, 1.46, .1, 0xff8a1c); beacon(y, -.42, 1.46, .1, 0xff8a1c)
      railing(y, .98, -2.7, -1.9, .72, orange); y.lamps(.95, .84, -1.95); y.flag(0, .72, 2.80, 1.4) } }),
  lancer: (paint, accent) => ({ name: ['Hydroplane', 'Fleytingur'], front: 'tuck', rear: 'jet', water: .16, spray: 1.1, tune: tune({ top: 36, thrust: 16, turn: 1.42, draught: .16, rise: .24, beam: 2.8, lean: .8 }),
    hull: { ...base, stem: -2.95, stern: 2.45, beam: 1.02, full: 1.5, sheer: .52, rise: .10, split: -1.7, inner: .80, side: paint, deck: accent, stripe: ink, under: ink, rail: accent },
    fit(y) { sponson(y, 1.34, .12, -3.3, .5, .25, paint, accent); shroud(y, .56, .32, 2.62, .31, accent); y.wing(2.1, 1.05, 1.18, accent, paint); y.lamps(.8, .58, -1.95); y.flag(.86, .52, 2.3) } }),
  legacy01: paint => ({ name: ['Rubber boat', 'Slöngubátur'], front: 'tuck', rear: 'jet', water: .20, spray: 1.15, tune: tune({ top: 33, thrust: 15, turn: 1.4, draught: .20, leap: 1.06 }),
    hull: { ...base, stem: -3.1, stern: 2.6, beam: 1.04, full: 2.2, sheer: .46, rise: .20, split: -1.8, inner: .82, side: 0x2b333b, deck: 0x3a444d, stripe: gold, under: paint, rail: ink },
    fit(y) { y.tube('rubber', 0x2a323a, .215, [[-1.16, .52, 2.72], [-1.20, .52, 1.0], [-1.20, .54, -.8], [-1.0, .62, -2.1], [-.42, .78, -3.05], [.42, .78, -3.05], [1.0, .62, -2.1], [1.20, .54, -.8], [1.20, .52, 1.0], [1.16, .52, 2.72]], .28, .70, 9, gold)
      shroud(y, .56, .34, 2.86, .33, ink); y.part('arch', p => { p.pipe(chrome, .035, [[-.98, 0, 0], [-.90, .82, .10], [-.6, 1.16, .16], [.6, 1.16, .16], [.90, .82, .10], [.98, 0, 0]], 22); for (const x of [-.4, 0, .4]) { p.bar(ink, .07, [x, 1.21, .22], [x, 1.21, .08], 14); p.bar(0xfff4cf, .062, [x, 1.21, .08], [x, 1.21, .07], 14) } }, { a: .58, b: .82, from: [0, .62, 2.35, 1.5], to: [0, .62, 2.2, -.06] }); y.flag(.74, 1.5, 2.36, .8, .5) } }),
  legacy03: paint => ({ name: ['Hydrofoil', 'Spaðabátur'], front: 'tuck', rear: 'jet', water: .20, spray: .7, tune: tune({ top: 37, thrust: 14, turn: 1.36, grip: 3.2, draught: .20, rise: .74, lean: 1.15, leap: .8 }),
    hull: { ...base, stem: -3.35, beam: 1.10, side: paint, deck: white, stripe: gold, under: white, rail: gold },
    fit(y) {
      for (const [z, w] of [[-1.55, 1.05], [1.9, 1.35]]) each(s => y.part('foil', p => { p.profile(chrome, .035, 0, [[-.16, 0], [.16, 0], [.09, -.86], [-.10, -.86]], .008); skin(p, gold, 4, 4, (u, v) => [-s * w * u, -.86 + .02 * Math.sin(Math.PI * v) - .12 * u * (1 - u), -.12 + .24 * v]) },
        { a: .56, b: .84, from: [s * w * .94, .18, z, 0, 0, s * 1.5], to: [s * w * .94, .10, z, 0, 0, s * .10] }))
      shroud(y, .58, .34, 2.72, .33, gold); y.wing(2.0, 1.0, 1.05, white, gold); y.lamps(.82, .70, -2.05); y.flag(-.9, .60, 2.36) } }),
  corolla: paint => ({ name: ['Outboarder', 'Utanborðsbátur'], front: 'tuck', rear: 'tuck', water: .20, spray: 1, tune: tune({ top: 32, thrust: 17, turn: 1.48, draught: .20, leap: 1.1 }),
    hull: { ...base, stem: -3.15, stern: 2.5, beam: 1.08, full: 2.1, sheer: .58, side: white, deck: teak, stripe: paint, under: paint, rail: paint },
    fit(y) { each(s => { const m = y.part('outboard', p => { p.box(ink, [.34, .42, .44], [0, .34, .10], .09); p.box(paint, [.35, .12, .45], [0, .40, .10], .05); p.box(ink, [.13, .72, .20], [0, -.16, .10], .03); p.oval(ink, [.075, .075, .22], [0, -.44, .14]); p.profile(ink, .02, 0, [[.0, -.44], [.16, -.44], [.12, -.64], [.04, -.64]], .004); for (let i = 0; i < 3; i++) p.box(chrome, [.36, .012, .30], [0, .24 + i * .05, .12], .004) }, { a: .44, b: .76, from: [s * .46, .86, 1.75, 1.9], via: [s * .46, .80, 2.62, 1.5], to: [s * .46, .46, 2.62] })
        const prop = y.part('propeller', p => { for (let i = 0; i < 3; i++) p.add(gold, new T.BoxGeometry(.06, .15, .018).rotateY(.5).translate(0, .09, 0).rotateZ(i * 2.094)) }, { a: .7, b: .76, from: [0, -.44, .38], to: [0, -.44, .38] }, y.paint, m)
        y.alive.push(({ dt, throttle, speed }) => { prop.rotation.z += dt * (8 + 60 * throttle + speed) * s }) })
      y.lamps(.84, .70, -1.95); railing(y, .74, -2.7, -1.9, .60, chrome); y.flag(0, .58, 2.42, 1.2) } }),
  cx3: (paint, accent) => ({ name: ['Catamaran', 'Tvíbytna'], front: 'tuck', rear: 'jet', water: .14, spray: 1.1, tune: tune({ top: 33, thrust: 14, draught: .14, rise: .20, beam: 3.2, lean: .35, grip: 3.4, turn: 1.34 }),
    hull: { ...base, stem: -2.65, stern: 2.35, beam: .98, full: 2.6, keel: .02, chine: .14, sheer: .52, rise: .10, split: -1.75, inner: .78, side: paint, deck: ink, stripe: accent, under: ink, rail: accent },
    fit(y) { sponson(y, 1.42, .08, -3.5, 2.7, .30, paint, accent); shroud(y, 1.42, .16, 2.86, .33, ink); y.wing(1.95, 1.0, 1.2, paint, accent); y.flag(0, .52, 2.2, 1.35) } }),
  rover: paint => ({ name: ['Swamp boat', 'Loftskrúfubátur'], front: 'float', rear: 'fan', water: .22, spray: 1.2, tune: tune({ top: 29, thrust: 13, turn: 1.55, grip: 1.7, draught: .22, rise: .24, lean: .6 }),
    hull: { ...base, stem: -2.75, stern: 2.5, beam: 1.20, mid: -1.2, full: 5, keel: -.10, chine: .04, sheer: .56, rise: .22, split: -1.6, inner: .84, side: paint, deck: 0x8f9a86, stripe: 0xe9e2c8, under: 0x4b5348, rail: 0xe9e2c8 },
    fit(y) { shroud(y, .56, 1.86, 2.36, .42, 0xe9e2c8, true, .50, .78); y.part('fan frame', p => { for (const x of [-1.02, -.1, .1, 1.02]) p.bar(ink, .026, [x, 0, .1], [x, 1.26, 0], 8); p.bar(ink, .026, [-1.02, 1.26, 0], [1.02, 1.26, 0], 8) }, { a: .30, b: .58, from: [0, .58, 2.2, 1.55], to: [0, .58, 2.28] })
      y.part('bow ramp', p => { p.box(0xb9c0b0, [1.9, .05, .84], [0, 0, -.42], .015); for (let i = 0; i < 4; i++) p.box(ink, [1.7, .03, .04], [0, .035, -.16 - i * .18], .005) }, { a: .60, b: .84, from: [0, .80, -2.35, -.1], to: [0, .82, -2.42, 1.05] }); y.lamps(.98, .74, -2.0); y.flag(-1.05, .56, 1.7, 1.5) } }),
  lundi: (paint, accent) => ({ name: ['Puffin boat', 'Lundabátur'], front: 'tuck', rear: 'jet', water: .18, spray: 1, tune: tune({ top: 31, thrust: 15, turn: 1.5, draught: .18, leap: 1.16, length: 4.6 }),
    hull: { ...base, stem: -2.55, stern: 2.2, beam: 1.10, mid: -.3, full: 2.8, sheer: .60, rise: .30, split: -1.4, inner: .84, side: ink, deck: ink, stripe: white, under: white, rail: orange },
    fit(y) {
      // The beak: it opens a little when the boat flies.
      const jaw = (up: number) => y.part('beak', p => { for (const [u0, u1, hue] of [[0, .22, 0x2f4a68], [.22, .32, gold], [.32, 1, orange]] as const) skin(p, hue, 5, 12, (u, v) => { const t = u0 + (u1 - u0) * u, k = (1 - t) ** .62, a = v * Math.PI; return [Math.cos(a) * .17 * k * up, up * (.40 * k * Math.sin(a)) - t * t * .16 * (up > 0 ? 1 : .2), -t * .92] }) },
        { a: .52, b: .82, from: [0, .74, -1.9, up * .3], via: [0, .92, -2.62, up * .9], to: [0, .92, -2.42, 0] })
      const upper = jaw(1), lower = jaw(-1); let gape = 0
      y.alive.push(({ dt, air }, open) => { if (open < .84) return; gape += ((air > .2 ? .42 : .03) - gape) * Math.min(1, dt * 7); upper.rotation.x = gape * .5; lower.rotation.x = -gape * .8 })
      each(s => y.part('eye', p => { p.add(white, new T.SphereGeometry(.13, 16, 10).scale(.45, 1, 1)); p.add(orange, new T.TorusGeometry(.085, .018, 6, 18).rotateY(Math.PI / 2).translate(s * .045, 0, -.01)); p.add(ink, new T.SphereGeometry(.055, 12, 8).scale(.6, 1, 1).translate(s * .045, 0, -.01)) }, { a: .64, b: .84, from: [s * .22, .60, -2.0, 0, 0, s * 2.4], to: [s * .30, .98, -2.12] }))
      each(s => { const w = y.part('puffin wing', p => { skin(p, (u, v) => v > .84 ? white : ink, 10, 8, (u, v) => { const t = u; return [s * t * 1.15, .10 * Math.sin(Math.PI * Math.min(1, t * 1.2)) + .03 * Math.sin(Math.PI * v), (-.42 + .84 * v) * (1 - .62 * t * t) + t * t * .42] }) }, { a: .60, b: .88, from: [s * .82, .64, .55, 0, s * 1.4, -s * .4], to: [s * .98, .70, .30, 0, 0, s * .20] })
        let beat = 0, much = 0
        y.alive.push(({ dt, air, speed }, open) => { if (open < .9) return; const fly = air > .18; much += ((fly ? 1 : .10) - much) * Math.min(1, dt * 6); beat += dt * (fly ? 24 : 3 + speed * .1); w.rotation.z = s * (.20 + Math.sin(beat) * .62 * much) }) })
      each(s => y.part('foot', p => { for (const t of [-.42, 0, .42]) skin(p, orange, 6, 4, (u, v) => [Math.sin(t) * u * .62 + (v - .5) * .26 * (1 - u * .4), .02 * Math.sin(Math.PI * v), -Math.cos(t) * u * .72]); p.bar(orange, .05, [0, 0, 0], [0, .24, .14], 10) }, { a: .30, b: .58, from: [s * .5, .22, 1.4, 1.5], to: [s * .98, .16, 1.75, .06, -s * .2] }))
      shroud(y, .52, .32, 2.38, .34, orange); y.flag(0, .60, 2.05, 1.2, .5); void paint; void accent } }),
  toggi: paint => ({ name: ['Tugboat', 'Dráttarbátur'], front: 'tuck', rear: 'spare', water: .30, spray: 1.4, tune: tune({ top: 26, thrust: 12, turn: 1.2, draught: .30, rise: .12, lean: .45, beam: 2.7, leap: .85 }),
    hull: { ...base, stem: -3.05, stern: 2.85, beam: 1.30, mid: -.2, full: 3.4, keel: -.26, sheer: .82, rise: .46, split: -1.65, inner: .86, side: 0x17395f, deck: teak, stripe: white, under: 0xa32118, rail: ink },
    fit(y) { each(s => row(5, i => y.part('tyre fender', p => { p.add(0x15181c, new T.TorusGeometry(.19, .085, 10, 20).rotateY(Math.PI / 2)); p.pipe(white, .012, [[0, .17, 0], [-s * .02, .36, 0], [-s * .10, .42, 0]], 5) }, { a: .54 + i * .05, b: .70 + i * .05, from: [s * 1.16, .84, 2.2 - i * .86, 0, 0, s * 2.6], to: [s * 1.36, .52, 2.2 - i * .86] })))
      y.funnel(.62, 1.30, 1.55, .19, .95, [paint, white, 0xc8241e]); beacon(y, 0, 2.38, -.6, 0xffa51f); railing(y, 1.12, -2.55, -1.75, .80); y.lamps(1.02, .96, -1.8); y.flag(-.95, .82, 2.55, 1.6)
      y.part('winch', p => { p.bar(ink, .17, [-.26, 0, 0], [.26, 0, 0], 20); p.bar(0xd9b36a, .15, [-.22, 0, 0], [.22, 0, 0], 20); for (const x of [-.29, .29]) p.bar(gold, .22, [x, 0, 0], [x + .03, 0, 0], 20) }, { a: .5, b: .7, from: [0, .70, 2.0], to: [0, 1.02, 2.52] }) } }),
  massey: paint => ({ name: ['Paddle steamer', 'Hjólaskip'], front: 'float', rear: 'paddle', water: .34, spray: 1.5, tune: tune({ ...heavy, top: 26, thrust: 13, draught: .34 }),
    hull: steamer(paint), fit(y) { y.funnel(.0, 1.44, -1.75, .15, 1.15, [paint, white, paint]); railing(y, .90, -2.85, -1.6, .66); y.lamps(.92, .80, -1.35); y.flag(0, .68, 2.05, 1.7, .74) } }),
  'massey-rally': paint => ({ name: ['Icebreaker', 'Ísbrjótur'], front: 'float', rear: 'paddle', water: .36, spray: 1.5, tune: tune({ ...heavy, top: 27, thrust: 14, draught: .36 }),
    hull: steamer(0x1b4f86, { stem: -3.4, full: 2.0, rise: .52, stripe: white, under: paint, deck: white, rail: orange }), fit(y) { beacon(y, .30, 2.72, -.2, 0x4fc3ff); beacon(y, -.30, 2.72, -.2, 0x4fc3ff); railing(y, 1.08, -2.9, -1.6, .64, orange); y.lamps(.92, .84, -1.35); y.flag(0, .68, 2.05, 1.7, .74)
      y.part('ice teeth', p => { for (let i = 0; i < 6; i++) p.add(chrome, new T.ConeGeometry(.07, .26, 6).rotateX(-1.9).translate(0, .16 + i * .13, -.18 * i)) }, { a: .72, b: .9, from: [0, .0, -2.5], to: [0, .06, -2.72] }) } }),
  'massey-rod': paint => ({ name: ['Drag boat', 'Spyrnubátur'], front: 'tuck', rear: 'paddle', water: .24, spray: 1.4, tune: tune({ ...heavy, top: 31, thrust: 18, draught: .24, lean: .8 }),
    hull: steamer(ink, { stem: -3.7, full: 1.4, rise: .10, sheer: .56, deck: paint, stripe: gold, rail: chrome }), fit(y) { sponson(y, 1.30, .14, -3.6, -.2, .27, paint, gold); y.wing(1.9, 1.9, 1.3, paint, gold); y.flag(-.55, .56, 2.05, 1.3) } }),
  'massey-super': paint => ({ name: ['Longship', 'Langskip'], front: 'tuck', rear: 'paddle', water: .30, spray: 1.4, tune: tune({ ...heavy, top: 29, thrust: 15, draught: .30 }),
    hull: steamer(0x7a4a24, { stem: -3.5, full: 1.9, rise: .62, stripe: 0x5c3518, deck: teak, under: 0x3d2413, rail: gold }),
    fit(y) {
      // The dragon unfolds in three lengths of neck and looks where it is going.
      const neck = (hue: number, r: number, l: number) => (p: Parts) => { p.bar(hue, r, [0, 0, 0], [0, l, 0], 16, r * .86); for (let i = 0; i < 3; i++) p.box(gold, [.03, .10, .16], [0, l * (.2 + .3 * i), r * .9], .01) }
      const one = y.part('dragon', neck(0x2f7d3b, .15, .46), { a: .50, b: .68, from: [0, .86, -2.5, -1.7], to: [0, 1.02, -3.02, -.62] })
      const two = y.part('dragon', neck(0x2f7d3b, .13, .42), { a: .58, b: .76, from: [0, .44, 0, 2.6], to: [0, .44, 0, .62] }, y.paint, one)
      const head = y.part('dragon head', p => { p.oval(0x2f7d3b, [.15, .13, .22], [0, .05, -.10]); p.oval(0x3c9a4a, [.10, .07, .20], [0, .05, -.34]); for (const s of [-1, 1]) { p.oval(white, [.045, .05, .045], [s * .10, .14, -.14]); p.oval(ink, [.022, .026, .022], [s * .125, .15, -.17]); p.bar(gold, .026, [s * .07, .15, .04], [s * .16, .38, .16], 8, .004); p.add(white, new T.ConeGeometry(.016, .06, 6).rotateX(Math.PI).translate(s * .05, -.02, -.46)) } }, { a: .66, b: .84, from: [0, .40, 0, 2.4], to: [0, .42, 0, -.06] }, y.paint, two)
      const jaw = y.part('dragon jaw', p => { p.oval(0x2b7236, [.085, .035, .19], [0, 0, -.17]); p.oval(0xd8203a, [.04, .014, .15], [0, .03, -.18]) }, { a: .66, b: .84, from: [0, -.03, -.10], to: [0, -.03, -.10] }, y.paint, head)
      y.alive.push(({ seconds, steer, air }, open) => { if (open < .85) return; head.rotation.y = -steer * .5; head.rotation.z = Math.sin(seconds * 1.7) * .06; jaw.rotation.x = air > .2 ? .55 : .10 + .08 * Math.sin(seconds * 2.3) })
      each(s => row(5, i => y.part('shield', p => { p.add(i % 2 ? paint : gold, new T.CylinderGeometry(.20, .20, .035, 20).rotateZ(Math.PI / 2)); p.add(i % 2 ? gold : paint, new T.TorusGeometry(.19, .018, 6, 22).rotateY(Math.PI / 2)); p.oval(chrome, [.05, .06, .06], [s * .02, 0, 0]) }, { a: .40 + i * .05, b: .56 + i * .05, from: [s * .7, .62, -2.4 + i * .42, 0, 0, s * 2.4], to: [s * (i === 0 ? .86 : 1.06), .66 + (i === 0 ? .12 : 0), -2.32 + i * .42] })))
      const mast = y.part('sail mast', p => { p.bar(teak, .055, [0, 0, 0], [0, 2.1, 0], 12, .04); p.bar(teak, .04, [-1.05, 1.98, 0], [1.05, 1.98, 0], 10); p.oval(gold, [.06, .06, .06], [0, 2.14, 0]) }, { a: .54, b: .80, from: [0, 1.32, -1.5, -1.5], to: [0, 1.32, -1.72, .03] })
      const sail = y.part('sail', p => skin(p, (u) => Math.floor(u * 7.001) % 2 ? white : 0xc8201c, 28, 10, (u, v) => { const x = (u - .5) * 2, full = Math.sin(Math.PI * Math.min(1, v * 1.05 + .02)) * .42 * (1 - .45 * x * x); return [x * (1.0 - .06 * v), -v * 1.34, -full] }), { a: .74, b: .98, from: [0, 1.96, -.05], to: [0, 1.96, -.05], swell: [1, .06, .15], soft: true }, y.paint, mast)
      y.alive.push(({ seconds, speed }, open) => { if (open > .97) sail.scale.z = .55 + Math.min(.6, Math.abs(speed) * .02) + .05 * Math.sin(seconds * 3.1) })
      y.flag(0, .68, 2.05, 1.6, .7) } }),
  'massey-max': paint => ({ name: ['Fireboat', 'Slökkvibátur'], front: 'float', rear: 'paddle', water: .34, spray: 1.5, tune: tune({ ...heavy, top: 28, thrust: 15, draught: .34 }),
    hull: steamer(paint, { stripe: gold, deck: white, under: 0x2a2f35, rail: gold }), fit(y) { cannon(y, .42, .92, -2.35, gold); cannon(y, -.42, .92, -2.35, gold); beacon(y, 0, 2.44, -.1, 0x3b8bff); railing(y, .90, -2.0, -1.2, .92, gold); y.lamps(.95, .80, -1.35); y.flag(0, .68, 2.05, 1.6, .72) } }),
  motorbike: (paint, accent) => ({ name: ['Jet ski', 'Sæþota'], front: 'none', rear: 'none', water: .20, spray: .8, tune: tune({ top: 33, thrust: 18, turn: 1.75, grip: 2.4, draught: .20, rise: .18, length: 3.0, beam: 1.1, lean: 1.5, leap: 1.25 }),
    hull: { ...base, stem: -1.85, stern: 1.42, beam: .56, mid: -.1, keel: -.17, chine: .06, sheer: .50, rise: .24, full: 1.9, split: -.62, inner: .22, side: paint, deck: ink, stripe: white, under: white, rail: accent },
    fit(y) { y.part('nozzle', p => { p.bar(ink, .13, [0, 0, 0], [0, 0, .24], 20, .09); p.add(chrome, new T.TorusGeometry(.10, .02, 8, 20).translate(0, 0, .24)) }, { a: .5, b: .74, from: [0, .16, 1.0], to: [0, .16, 1.40] })
      each(s => y.part('fin', p => p.profile(accent, .03, 0, [[-.30, 0], [.22, 0], [.34, .30], [.12, .30]], .006), { a: .62, b: .84, from: [s * .34, .48, 1.0, 0, 0, s * 1.6], to: [s * .46, .50, 1.0, 0, 0, -s * .22] })); y.flag(0, .50, 1.32, 1.15, .42) } }),
  quad: (paint, accent) => ({ name: ['Balloon boat', 'Belgjabátur'], front: 'float', rear: 'float', water: .20, spray: .9, tune: tune({ top: 29, thrust: 17, turn: 1.7, grip: 2.0, draught: .20, rise: .18, length: 3.2, beam: 2.4, lean: .9, leap: 1.25 }),
    hull: { ...base, stem: -1.75, stern: 1.5, beam: .60, mid: -.1, keel: -.10, chine: .08, sheer: .42, rise: .16, full: 2.4, split: -.70, inner: .26, side: accent, deck: ink, stripe: white, under: ink, rail: paint },
    fit(y) { y.part('nozzle', p => { p.bar(ink, .14, [0, 0, 0], [0, 0, .24], 20, .10); p.add(gold, new T.TorusGeometry(.11, .02, 8, 20).translate(0, 0, .24)) }, { a: .5, b: .74, from: [0, .18, 1.0], to: [0, .18, 1.48] }); y.flag(-.3, .5, 1.30, 1.5, .44) } }),
  six: (paint, accent) => ({ name: ['Hovercraft', 'Svifnökkvi'], front: 'tuck', rear: 'tuck', water: .16, spray: 1.3, tune: tune({ top: 28, thrust: 13, turn: 1.8, grip: 1.15, draught: .16, rise: .22, length: 4.6, beam: 2.6, lean: .4, leap: .9 }),
    fit(y) { const ring: Point[] = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [1.02 * Math.sign(c) * Math.abs(c) ** .55, .20, 1.98 * Math.sign(s) * Math.abs(s) ** .62] })
      y.tube('skirt', 0x20262c, .26, ring, .16, .62, 14, orange, true)
      y.part('deck plate', p => { p.box(accent, [1.9, .05, 3.7], [0, 0, 0], .02); for (const z of [-1.2, -.4, .4, 1.2]) p.box(ink, [1.7, .012, .06], [0, .03, z]) }, { a: .30, b: .54, from: [0, .10, 0], to: [0, .42, 0] })
      y.part('fan pylon', p => { for (const s of [-1, 1]) p.bar(ink, .035, [s * .5, 0, 0], [s * .2, .62, .1], 8); p.box(paint, [.30, .24, .44], [0, .72, .0], .06) }, { a: .42, b: .66, from: [0, .44, 1.75, -1.5], to: [0, .44, 1.82] })
      shroud(y, 0, 1.18, 2.10, .50, orange, true, .5, .78)
      const blades = y.part('fan', p => { for (let i = 0; i < 4; i++) p.add(white, new T.BoxGeometry(.13, .48, .02).rotateY(.45).translate(0, .25, 0).rotateZ(i * Math.PI / 2)); p.oval(ink, [.07, .07, .12], [0, 0, 0]) }, { a: .60, b: .80, from: [0, 1.18, 1.6], to: [0, 1.18, 2.08] })
      y.alive.push(({ dt, throttle }) => { blades.rotation.z += dt * (6 + 34 * throttle) }); y.flag(-.7, .46, 1.6, 1.7, .5) } }),
}

export function formOf(id: string, paint: number, accent: number): Form { return (forms[id] ?? forms.cx30)(paint, accent) }
export const formIds = Object.keys(forms)
export type { CraftRun }
