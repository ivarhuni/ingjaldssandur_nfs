import { EngineCore } from '../../engine-core-worklet.js'
import { engineSpecs } from '../../engine-specs'
import type { Pen } from '../../item-sound-bank'
import { air, drawStrip, stripRate, type Ears, type StripRecipe } from '../../strip-bank'
import { loud } from '../../strip'

// Every sound of the mucking out, drawn from arithmetic: chocolate mousse with hay in
// it, dropped from high up. A blow has a floor one feels (under 120 Hz), a fat body
// (120 to 500, which a small speaker can still play), one small bright slap, and
// then patters with air between them. Short and dry. Nothing is held, nothing
// glides, and nothing low ever flutters: a low tone that beats is a rude noise.

/** thick: how far the peaks are rounded off, so that a blow is broad rather than tall, and a small speaker has something to play. */
interface Blow extends StripRecipe { thick?: number }

/** A lump that has come down: small, round, and gone at once. */
function pat(p: Pen, at: number, size: number) {
  const f = p.between(175, 330) * (1.25 - .35 * size)
  p.tone(at, { f, to: f * .55, sweep: .03, peak: .55 * size, attack: .0025, decay: .045 })
  air(p, at, { f: p.between(620, 1150), to: 420, q: .8, peak: .34 * size, attack: .0015, decay: .028 })
}
/** What the crown throws up comes down again: fewer and smaller, never evenly. */
function patters({ left, right, mid }: Ears, count: number, from: number, to: number, size: number) {
  for (let i = 0; i < count; i++) {
    const u = (i + .15 + .7 * mid.random()) / count
    pat([left, mid, right][Math.floor(3 * mid.random())], from + (to - from) * u ** 1.35, size * (1 - .55 * u) * mid.between(.55, 1))
  }
}
/** The body of a blow. deep: where it comes to rest, Hz. */
function mass({ mid, both }: Ears, at: number, deep: number, size: number, long: number, slap: number) {
  mid.tone(at, { f: deep * 2.7, to: deep, sweep: long * .34, peak: .8 * size, attack: .003, decay: long, drive: 1.9 })
  mid.tone(at + .004, { f: deep * 5.2, to: deep * 2.6, sweep: .05, peak: .42 * size, attack: .004, decay: long * .5, drive: 1.2 })
  air(mid, at, { f: 420, to: 150, q: .6, pass: 'low', peak: .85 * size, attack: .003, decay: long * .8 })
  both(p => {
    air(p, at + .003, { f: p.between(620, 800), to: 300, q: .7, peak: .8 * size, attack: .004, decay: long * .5 })
    // The slap: the one bright thing, and it is over before one has thought of it.
    air(p, at, { f: p.between(1300, 1700), to: 780, q: .7, peak: slap, attack: .0006, decay: .042 })
  })
}
/** Something that sticks and slips, a few times and never evenly: wood, rubber, a leaf spring. */
function rub(p: Pen, at: number, long: number, hz: number, body: readonly number[], peak: number) {
  for (let t = 0; t < long; t += p.between(.5, 1.75) / hz) {
    // Every slip is somewhere else on it, so that no line runs through.
    const u = t / long, k = peak * Math.sin(Math.PI * Math.min(1, u * .9 + .08)) * p.between(.35, 1), place = p.between(.8, 1.25)
    for (const [i, f] of body.entries()) p.tone(at + t, { f: f * place * p.between(.94, 1.06), peak: k / (1 + .7 * i), attack: .0008, decay: .015 })
    air(p, at + t, { f: body[1] * 1.7, q: .8, peak: k * .35, attack: .0004, decay: .006 })
  }
}
/** Soft wood on wood, wrapped in wool. */
function bonk(p: Pen, at: number, f: number, size: number) {
  p.tone(at, { f: f * 1.25, to: f, sweep: .02, peak: .85 * size, attack: .005, decay: .17, drive: 1.2 })
  p.ring(at, [f * 2.42, f * 4.1], .34 * size, .075, .02)
  air(p, at, { f: 460, to: 220, q: .6, pass: 'low', peak: .5 * size, attack: .004, decay: .06 })
}
const straw = (p: Pen, at: number, count: number, span: number, peak: number) => p.grains(at, { count, span, lo: 1900, hi: 6200, peak, decay: .008 })
/** Suction: air that finds its way in under it, louder and louder, and is cut off. */
const suck = (p: Pen, at: number, long: number, from: number, to: number, peak: number) => air(p, at, { f: from, to, sweep: long, q: .75, peak, attack: long, decay: .016 })

/** A level that comes and goes in a loop without a seam: [times round, where it begins, how much]. */
function swell(seconds: number, waves: readonly (readonly [turns: number, late: number, size: number])[], level: number) {
  const table = Float32Array.from({ length: 1025 }, (_, i) => waves.reduce((sum, [turns, late, size]) => sum + size * Math.sin(6.28318530718 * turns * i / 1024 + late), level))
  return (t: number) => table[Math.round(t / seconds * 1024)]
}

const recipes = {
  // The pop is .12 s after the beginning. Small and quick, or a whole armful.
  schlupp: { seconds: .52, takes: 3, lufs: -18.5, wide: .7, draw({ mid, both }) {
    both(p => suck(p, 0, .115, 260, p.between(520, 680), .62))
    const f = mid.between(178, 222)
    mid.tone(.12, { f, to: f * 2.1, sweep: .028, peak: .95, attack: .0015, decay: .06 })
    mid.tone(.123, { f: 128, to: 78, sweep: .05, peak: .6, attack: .003, decay: .12, drive: 1.3 })
    both(p => air(p, .12, { f: p.between(900, 1250), to: 500, q: .7, peak: .4, attack: .0008, decay: .03 }))
    // It lies on the blade and wobbles twice.
    mid.tone(.25, { f: 96, to: 74, peak: .2, attack: .012, decay: .07 })
    straw(mid, .13, 4, .14, .1)
  } },
  schluppBig: { seconds: .72, takes: 2, lufs: -16, wide: .8, draw({ mid, both }) {
    both(p => suck(p, 0, .118, 170, p.between(420, 540), .75))
    const f = mid.between(116, 140)
    mid.tone(.12, { f, to: f * 2.2, sweep: .036, peak: 1, attack: .0018, decay: .085, drive: 1.2 })
    mid.tone(.125, { f: 104, to: 54, sweep: .07, peak: .85, attack: .004, decay: .19, drive: 1.6 })
    both(p => air(p, .12, { f: p.between(760, 1000), to: 380, q: .7, peak: .5, attack: .001, decay: .045 }))
    mid.tone(.31, { f: 78, to: 60, peak: .3, attack: .016, decay: .1 })
    straw(mid, .14, 7, .22, .1)
  } },
  // A dollop from the fan, or off a boot.
  dollop: { seconds: .36, takes: 4, lufs: -23, wide: .8, draw(e) {
    mass(e, 0, e.mid.between(84, 104), .8, .1, .22)
    patters(e, 1 + Math.floor(2 * e.mid.random()), .1, .26, .4)
  } },
  splat: { seconds: 1.05, takes: 4, lufs: -17.2, thick: 2.2, wide: 1, draw(e, take) {
    mass(e, 0, e.mid.between(50, 57), 1, .24, .85)
    // The edge of it folds over once and lies down.
    mass(e, e.mid.between(.062, .085), 74, .38, .11, .1)
    patters(e, 3 + take % 4, .2, .86, .5)
    straw(e.mid, .05, 5, .3, .07)
  } },
  giant: { seconds: 1.7, takes: 2, lufs: -13.9, thick: 3.2, wide: 1.1, draw(e) {
    mass(e, 0, 44, 1.1, .4, .95)
    mass(e, .095, 58, .6, .24, .22)
    patters(e, 8, .34, 1.45, .55)
    straw(e.mid, .06, 10, .5, .07)
  } },
  // A whole lorry of it in one body: a big drum wrapped in wool, folding once.
  load: { seconds: 2.7, lufs: -9.2, thick: 3.6, wide: 1.2, draw(e) {
    mass(e, 0, 34, 1.15, .72, 1)
    mass(e, .13, 46, .8, .42, .26)
    mass(e, .30, 62, .34, .2, .06)
    patters(e, 11, .62, 1.9, .5)
    straw(e.mid, .1, 16, .8, .07)
    // One comes late.
    pat(e.mid, 2.32, .55)
  } },
  // The cork of the biggest bottle there is.
  plopp: { seconds: 1.0, lufs: -10.5, thick: 2.4, wide: .6, draw({ mid, both }) {
    mid.tone(0, { f: 126, to: 330, sweep: .06, peak: 1, attack: .003, hold: .02, decay: .15, drive: 1.3 })
    mid.tone(.004, { f: 262, to: 640, sweep: .055, peak: .5, attack: .003, decay: .09 })
    both(p => {
      air(p, 0, { f: 540, to: 1300, sweep: .06, q: .7, peak: .62, attack: .002, decay: .05 })
      air(p, .05, { f: 420, to: 180, q: .6, pass: 'low', peak: .5, attack: .02, decay: .14 })
    })
    // The air closes behind it.
    mid.tone(.15, { f: 132, to: 56, sweep: .08, peak: .5, attack: .008, decay: .2, drive: 1.8 })
    pat(mid, .62, .34)
  } },
  flap: { seconds: .7, takes: 3, lufs: -17, thick: 2.6, wide: .9, draw(e) {
    const { mid, both } = e
    both(p => {
      air(p, 0, { f: p.between(1150, 1500), to: 560, q: .7, peak: .95, attack: .0006, decay: .06 })
      air(p, .012, { f: 700, to: 320, q: .7, peak: .5, attack: .003, decay: .09 })
    })
    mid.tone(0, { f: 230, to: 104, sweep: .04, peak: .9, attack: .0015, decay: .11, drive: 1.5 })
    // What it sat down on gives a dull knock.
    mid.ring(.002, [mid.between(300, 350), 655], .3, .06, .02)
    patters(e, 2, .28, .55, .32)
  } },
  // A shovelful has landed: the bed knocks on its springs, and once more, softer.
  bonk: { seconds: .8, takes: 3, lufs: -19, wide: .5, draw({ mid }) {
    const f = mid.between(108, 124)
    bonk(mid, 0, f, .9)
    rub(mid, .15, .12, 105, [430, 890, 1420], .2)
    bonk(mid, .36, f * 1.12, .3)
  } },
  // Down to the stops: wood, iron, mirrors, and up again.
  squat: { seconds: 1.5, takes: 2, lufs: -14, thick: 1.8, wide: .8, draw({ mid, left, right }) {
    bonk(mid, 0, 82, 1.1)
    mid.tone(0, { f: 98, to: 44, sweep: .08, peak: .8, attack: .003, decay: .26, drive: 1.8 })
    rub(mid, .14, .2, 84, [310, 640, 1180], .34)
    // The two mirrors fold.
    left.ring(.17, [560, 930], .4, .05, .02)
    right.ring(.26, [610, 985], .36, .05, .02)
    bonk(mid, .46, 98, .5)
    rub(mid, .62, .12, 96, [350, 720, 1260], .18)
    bonk(mid, .92, 112, .2)
  } },
  creak: { seconds: .2, takes: 6, lufs: -25, wide: .4, draw({ mid }, take) { rub(mid, .002, mid.between(.075, .13), 118 + 9 * take, [430 + 22 * take, 800 + 41 * take, 1310], .6) } },
  // One stroke there and one back.
  wiper: { seconds: 1.0, takes: 2, lufs: -23, wide: .9, draw({ mid, left, right }) {
    for (const [at, ear] of [[0, left], [.45, right]] as const) {
      for (const p of [mid, ear]) air(p, at, { f: 1250, to: 1650, q: .7, peak: .5, attack: .07, hold: .12, decay: .12 })
      air(mid, at + .05, { f: 420, q: .7, peak: .4, attack: .05, hold: .1, decay: .1 })
      bonk(mid, at + .33, 176, .3)
    }
  } },
  // Air out of the brakes, and the front goes down on its knees.
  sigh: { seconds: 1.0, takes: 2, lufs: -23, wide: 1, draw({ mid, both }) {
    air(mid, 0, { f: 900, q: .8, peak: .5, attack: .0006, decay: .014 })
    both(p => {
      air(p, .01, { f: p.between(2300, 2700), to: 1500, q: .45, peak: .5, attack: .012, hold: .07, decay: .3 })
      air(p, .01, { f: 800, q: .6, peak: .26, attack: .02, hold: .05, decay: .2 })
    })
    rub(mid, .36, .14, 92, [360, 720, 1200], .16)
    bonk(mid, .56, 96, .5)
  } },
  // One pulse of the beaters: two egg whisks as tall as a man.
  fwop: { seconds: .34, takes: 4, lufs: -26, wide: .8, draw({ mid, both }) {
    mid.tone(0, { f: 116, to: 68, sweep: .05, peak: .7, attack: .008, decay: .09, drive: 1.3 })
    both(p => air(p, 0, { f: p.between(420, 560), to: 860, sweep: .07, q: .7, peak: .6, attack: .03, decay: .13 }))
    straw(mid, .05, 5, .14, .1)
  } },
  pat: { seconds: .16, takes: 8, lufs: -30, wide: .5, draw({ mid }) { pat(mid, 0, .8) } },
  // A bar of birch on a felt hammer. Struck once, let go.
  mallet: { seconds: .5, lufs: -22, wide: .3, draw({ mid }) {
    mid.tone(0, { f: 392, peak: .8, attack: .002, decay: .3 })
    mid.tone(0, { f: 392 * 3.93, peak: .13, attack: .001, decay: .05 })
    mid.tone(0, { f: 196, peak: .16, attack: .004, decay: .12 })
    air(mid, 0, { f: 900, q: .7, peak: .22, attack: .0006, decay: .012 })
  } },
  umbrella: { seconds: .62, lufs: -16, thick: 1.8, wide: 1, draw({ mid, left, right, both }) {
    mid.ring(0, [930], .35, .03, .01)
    air(mid, .01, { f: 1500, q: .7, peak: .25, attack: .02, decay: .05 })
    // FWUP: a whole room of air under the cloth.
    mid.tone(.08, { f: 152, to: 74, sweep: .06, peak: .95, attack: .004, decay: .13, drive: 1.5 })
    both(p => {
      air(p, .07, { f: 420, to: 1150, sweep: .05, q: .6, peak: .8, attack: .018, decay: .09 })
      air(p, .085, { f: 1700, q: .7, peak: .4, attack: .001, decay: .03 })
    })
    for (let i = 0; i < 6; i++) air(i % 2 ? left : right, .13 + .032 * i + .01 * mid.random(), { f: 1400, q: 1, peak: .16, attack: .0005, decay: .012 })
  } },
  // Two bottoms on a clean floor.
  bump: { seconds: .42, takes: 3, lufs: -16, thick: 2, wide: .4, draw({ mid }) {
    mid.tone(0, { f: 230, to: 94, sweep: .045, peak: 1, attack: .005, decay: .12, drive: 1.6 })
    air(mid, 0, { f: 480, to: 210, q: .6, pass: 'low', peak: 1, attack: .005, decay: .09 })
    mid.ring(.006, [212, 437], .5, .08, .03)
  } },
  // A thread of it snaps.
  snap: { seconds: .09, takes: 4, lufs: -31, wide: .3, draw({ mid }) {
    const f = mid.between(520, 760)
    mid.tone(0, { f, to: f * 1.5, sweep: .012, peak: .6, attack: .001, decay: .02 })
    air(mid, 0, { f: 1500, q: .8, peak: .3, attack: .0004, decay: .008 })
  } },
  tick: { seconds: .22, takes: 4, lufs: -23, thick: 1.4, wide: .3, draw({ mid }) {
    const f = mid.between(205, 245)
    mid.ring(0, [f, f * 2.6], .7, .07, .02)
    air(mid, 0, { f: 1050, to: 600, q: .7, peak: .6, attack: .0006, decay: .026 })
  } },
  // The latch, a breath, then both leaves against the wall.
  door: { seconds: 1.2, lufs: -16.5, thick: 1.8, wide: .9, draw({ mid, left, right }) {
    mid.ring(0, [330, 760], .4, .05, .02)
    air(mid, 0, { f: 1100, q: .8, peak: .35, attack: .0006, decay: .02 })
    rub(mid, .2, .2, 70, [290, 560, 940], .12)
    for (const [at, p, f] of [[.74, left, 148], [.82, right, 132]] as const) { bonk(p, at, f, .9); bonk(mid, at, f, .6); air(mid, at, { f: 620, q: .6, peak: .5, attack: .002, decay: .05 }) }
  } },
  // A flat star lets go of the wall, slides, and drops off.
  slide: { seconds: 1.15, takes: 2, lufs: -21, wide: .8, draw({ mid, both }) {
    both(p => air(p, 0, { f: 460, to: 300, q: .6, peak: .5, attack: .16, hold: .3, decay: .34 }))
    straw(mid, .1, 12, .6, .05)
    mid.tone(.86, { f: 170, to: 330, sweep: .03, peak: .7, attack: .002, decay: .05 })
    pat(mid, .93, .7)
  } },
  hay: { seconds: .6, takes: 3, lufs: -26, wide: 1.1, draw({ both }) {
    both(p => {
      for (let i = 0; i < 3; i++) air(p, .03 + .12 * i + .05 * p.random(), { f: p.between(1700, 2300), q: .5, peak: .3, attack: .05, decay: .13 })
      p.grains(.02, { count: 16, span: .4, lo: 1900, hi: 6400, peak: .14, decay: .007 })
    })
  } },
  // The empty wagon shakes itself like a wet dog, and one straw flies off.
  shake: { seconds: 1.15, lufs: -18, thick: 1.6, wide: 1.1, draw({ mid, left, right }) {
    for (let i = 0; i < 7; i++) {
      const at = .02 + .098 * i + .012 * mid.random(), k = Math.sin(Math.PI * (i + 1) / 8), p = i % 2 ? right : left
      bonk(p, at, mid.between(122, 150), .75 * k)
      air(p, at, { f: 780, to: 460, q: .7, peak: .5 * k, attack: .012, decay: .05 })
      p.ring(at + .01, [mid.between(470, 560)], .22 * k, .04, .02)
    }
    pat(mid, .98, .35)
  } },
  // Cloth on glass, round and round. It does not squeak.
  polish: { seconds: .8, takes: 2, lufs: -26, wide: .8, draw({ left, right }) {
    for (let i = 0; i < 4; i++) for (const [p, k] of [[left, i % 2 ? .4 : 1], [right, i % 2 ? 1 : .4]] as const) air(p, .02 + .18 * i, { f: i % 2 ? 1500 : 1150, q: .8, peak: .5 * k, attack: .05, hold: .03, decay: .07 })
  } },
  // Drops off a sleeve after the gust.
  drips: { seconds: 1.7, lufs: -27, wide: 1, draw({ mid, left, right }) {
    for (let i = 0; i < 13; i++) {
      const u = i / 13, f = mid.between(430, 980), p = [left, mid, right][Math.floor(3 * mid.random())]
      p.tone(.02 + 1.5 * u ** 1.5 + .03 * mid.random(), { f, to: f * 1.55, sweep: .018, peak: .5 * (1 - .6 * u) * mid.between(.4, 1), attack: .001, decay: .032 })
    }
  } },
  // ---- what goes on while something is done: noise whose level moves, never a pitch.
  // One gust of water: a barrel, not a hiss.
  gust: { seconds: 1.9, loop: true, lufs: -17, wide: 1, draw({ mid, both }) {
    mid.bed({ f: 380, q: .5, pass: 'low', peak: 1.5 })
    both(p => {
      p.bed({ f: 1500, q: .4, peak: .42 })
      for (let i = 0; i < 42; i++) { const f = p.between(320, 900); p.tone(p.random() * 1.9, { f, to: f * 1.5, sweep: .02, peak: .2 * p.random(), attack: .001, decay: .03 }) }
    })
  } },
  // A blade on wet boards catches and lets go.
  scrape: { seconds: 2.9, loop: true, lufs: -26, wide: .7, draw({ mid, both }) {
    const shape = swell(2.9, Array.from({ length: 5 }, (_, i) => [2 + 3 * i, 6.3 * mid.random(), .2 / (1 + .3 * i)] as const), .55)
    both(p => p.bed({ f: 720, q: .6, pass: 'low', peak: .8, shape }))
    mid.bed({ f: 210, q: .6, pass: 'low', peak: .9, shape })
    for (let i = 0; i < 20; i++) air(mid, mid.random() * 2.9, { f: mid.between(300, 800), q: 1, peak: .16, attack: .004, decay: .03 })
  } },
  // Fat tyres: over boards, gravel, grass. Low and far down.
  wheel: { seconds: 3.3, loop: true, lufs: -28, wide: .8, draw({ mid, both }) {
    const shape = swell(3.3, [[3, 1, .08], [5, 4, .07], [8, 2, .05]], .8)
    mid.bed({ f: 125, q: .6, pass: 'low', peak: 2.2, shape })
    both(p => {
      p.bed({ f: 420, q: .6, pass: 'low', peak: .5, shape })
      for (let i = 0; i < 26; i++) air(p, p.random() * 3.3, { f: p.between(260, 760), q: 1.1, peak: .15 * p.random(), attack: .003, decay: .025 })
    })
  } },
  // Drops on the roof boards, thick and thin: each its own dull knock.
  roof: { seconds: 5.7, loop: true, lufs: -27, wide: 1.1, draw({ both }) {
    both(p => {
      p.bed({ f: 900, q: .4, peak: .05 })
      for (let i = 0; i < 163; i++) {
        const at = p.random() * 5.7, f = p.between(230, 700), k = .06 + .5 * p.random() ** 3
        p.tone(at, { f, peak: k * .5, attack: .001, decay: .022 })
        air(p, at, { f: f * 2.2, q: .7, peak: k, attack: .0006, decay: .014 })
      }
    })
  } },
  // ---- what came later stands last: the place in this list is the seed.
  // Two waves have run together: broader than the giant, and it rolls over the edge.
  wall: { seconds: 2.2, lufs: -12.4, thick: 3.4, wide: 1.25, draw(e) {
    mass(e, 0, 39, 1.1, .54, .9)
    mass(e, .11, 52, .75, .34, .24)
    mass(e, .24, 66, .36, .2, .08)
    patters(e, 10, .5, 1.75, .52)
    straw(e.mid, .08, 13, .7, .07)
  } },
  // Both lorries empty at once: the greatest of the day. It goes on under one's feet a little longer than one expects.
  tip: { seconds: 3.6, lufs: -7.4, thick: 4, wide: 1.3, draw(e) {
    mass(e, 0, 30, 1.2, 1.02, 1)
    mass(e, .14, 40, .9, .66, .3)
    mass(e, .34, 54, .5, .4, .1)
    patters(e, 14, .9, 2.7, .55)
    straw(e.mid, .1, 20, 1.1, .07)
    pat(e.mid, 3.16, .6)
  } },
  // One dollop goes over to the other lorry: off the heap with a small pop, and a breath of air behind it.
  toss: { seconds: .36, takes: 4, lufs: -21, wide: .6, draw({ mid, both }) {
    const f = mid.between(205, 262)
    both(p => suck(p, 0, .045, 300, 560, .4))
    mid.tone(.048, { f, to: f * 1.8, sweep: .026, peak: .9, attack: .0015, decay: .055 })
    mid.tone(.05, { f: 128, to: 82, sweep: .04, peak: .5, attack: .003, decay: .08 })
    both(p => air(p, .07, { f: p.between(620, 760), q: .6, peak: .34, attack: .03, decay: .09 }))
  } },
  // Woollen socks on clean boards: a hop, and the bit it slides.
  hop: { seconds: .34, takes: 5, lufs: -20, thick: 1.4, wide: .5, draw({ mid, both }) {
    mid.tone(0, { f: mid.between(168, 196), to: 92, sweep: .035, peak: .9, attack: .005, decay: .07, drive: 1.2 })
    mid.ring(.004, [mid.between(222, 250), 468], .3, .055, .02)
    air(mid, 0, { f: 440, to: 230, q: .6, pass: 'low', peak: .7, attack: .005, decay: .05 })
    both(p => air(p, .05, { f: p.between(700, 840), to: 480, q: .7, pass: 'low', peak: .13, attack: .03, decay: .07 }))
  } },
  // The wagon hops and kicks one whole lump straight up out of itself.
  kick: { seconds: .95, takes: 3, lufs: -15, thick: 1.8, wide: .7, draw({ mid, left, right }) {
    bonk(mid, 0, 88, 1)
    left.ring(.004, [mid.between(300, 340), 705], .32, .06, .02)
    const f = mid.between(142, 166)
    mid.tone(.07, { f, to: f * 2.1, sweep: .032, peak: .9, attack: .002, decay: .08, drive: 1.2 })
    air(mid, .07, { f: 980, to: 520, q: .7, peak: .7, attack: .0008, decay: .035 })
    rub(mid, .2, .1, 98, [370, 760, 1240], .2)
    // It comes down on its wheels again.
    bonk(mid, .4, 104, .45)
    right.ring(.405, [mid.between(340, 380)], .2, .05, .02)
  } },
  // One small flower opens where nobody expects it.
  pling: { seconds: .42, lufs: -20, wide: .3, draw({ mid }) {
    mid.tone(0, { f: 1176, peak: .75, attack: .0015, decay: .15 })
    mid.tone(0, { f: 588, peak: .3, attack: .002, decay: .1 })
    mid.tone(0, { f: 1176 * 2.76, peak: .1, attack: .001, decay: .03 })
    air(mid, 0, { f: 1500, q: .7, peak: .2, attack: .0006, decay: .01 })
  } },
} as const satisfies Readonly<Record<string, Blow>>

export type Clip = keyof typeof recipes
export const clips: Readonly<Record<Clip, Blow>> = recipes
export const clipNames = Object.keys(recipes) as Clip[]
export const takesOf = (name: Clip) => clips[name].takes ?? 1
export function drawClip(name: Clip, take = 0) {
  const { thick, lufs } = clips[name], ears = drawStrip(clips[name], 1 + clipNames.indexOf(name) * 6007, take)
  if (!thick) return ears
  const both = [ears.left, ears.right]
  let peak = 1e-9
  for (const x of both) for (const v of x) peak = Math.max(peak, Math.abs(v))
  for (const x of both) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(thick * x[i] / peak)
  loud(both, lufs, .95, stripRate)
  return ears
}

export type Machine = 'loader' | 'lorry' | 'massey'
export type Gait = 'idle' | 'work'
/** One diesel for all of them: played slower it is a bigger machine, faster a smaller one. gain: beside the strip as it is drawn. */
export const machines: Readonly<Record<Machine, { rate: number, gain: number }>> = {
  loader: { rate: 1.22, gain: .72 }, lorry: { rate: .64, gain: 1.15 }, massey: { rate: 1, gain: .7 },
}
export const gaits = ['idle', 'work'] as const
const turning: Readonly<Record<Gait, { rpm: number, pedal: number, lufs: number }>> = { idle: { rpm: 650, pedal: 0, lufs: -30 }, work: { rpm: 1060, pedal: .42, lufs: -26 } }
/** Standing and pulling are two strips, and one goes over into the other: no pitch is ever bent.
    Whole turns of the crank, joined where they are alike. */
export function drawEngine(gait: Gait) {
  // No turbo and no whine: a diesel that has all day.
  const { rpm, pedal, lufs } = turning[gait], rate = stripRate, core = new EngineCore(rate, { ...engineSpecs.massey, turbo: 0 })
  const long = Math.round(Math.round(2.6 * rpm / 120) * 120 / rpm * rate), join = Math.round(.09 * rate), block = 128
  const left = new Float32Array(block), right = new Float32Array(block), out = new Float32Array(long + join)
  let still = 0, before = 0
  // It has run for a while before anybody listens.
  for (let b = -Math.ceil(rate * .6 / block); b * block < out.length; b++) {
    core.render(left, right, rpm, pedal, 0, 0)
    for (let k = 0; k < block; k++) {
      const x = .5 * (left[k] + right[k]), i = b * block + k
      still = .9955 * still + x - before
      before = x
      if (i >= 0 && i < out.length) out[i] = still
    }
  }
  const loop = out.slice(0, long)
  for (let i = 0; i < join; i++) { const u = i / join * Math.PI / 2; loop[i] = loop[i] * Math.sin(u) + out[long + i] * Math.cos(u) }
  loud([loop, loop.slice()], lufs, .9)
  return loop
}
