import * as T from 'three'
import { Parts } from './story-machinery-parts'

// Tools that fit both pairs of hands. Metres at grandfather's size; +z is where it
// points, +y up. The origin is the right hand's grip.
export interface Tool {
  readonly name: ToolName
  readonly root: T.Group
  /** Where the left hand holds it. */
  readonly left: T.Vector3
  /** What does the work: the nozzle, the bristles, the edge. */
  readonly tip: T.Vector3
  /** Where a hose comes in, if one does. */
  readonly tail?: T.Vector3
  /** Kilograms, as the hands feel them: a heavy tool starts and stops slowly. */
  readonly weight: number
  /** Held along the forearm like a gun, or like a stick across the body. */
  readonly hold: 'gun' | 'stick' | 'hand'
  /** Its own moving part: turns the nozzles, spins the roller, closes the shears, 0 to 1. */
  act(value: number): void
}
export type ToolName = 'lance' | 'foamer' | 'wiper' | 'brush' | 'roller' | 'paintbrush' | 'hammer' | 'saw' | 'shears' | 'shovel' | 'spanner' | 'sponge' | 'snake'
const steel = 0xc9d2d8, dark = 0x1b222b, yellow = 0xffc51f, red = 0xd82330, wood = 0xc08a4e, blue = 0x1f7fd0, cream = 0xfff3dc
/** The four nozzles of the lance, in the order they turn: needle, blade, fan, shower. */
export const nozzles = [
  { name: 'nál', colour: 0xe5262f, wide: .016, tall: .016 }, { name: 'hnífur', colour: 0xffb31a, wide: .115, tall: .014 },
  { name: 'vifta', colour: 0x2fae4e, wide: .20, tall: .030 }, { name: 'sturta', colour: 0xf4f7fa, wide: .27, tall: .20 },
] as const

let shared: T.MeshStandardMaterial | undefined
const finish = () => shared ??= new T.MeshStandardMaterial({ vertexColors: true, metalness: .25, roughness: .42 })
type Build = Omit<Tool, 'root' | 'name' | 'act'> & { act?: (v: number) => void }

const makers: Record<ToolName, (p: Parts, root: T.Group, m: T.Material) => Build> = {
  lance(p, root, m) {
    // A pistol of yellow plastic, a long bright tube, and a drum of four nozzles.
    p.box(yellow, [.052, .075, .20], [0, .055, .03], .016)
    p.box(dark, [.040, .135, .050], [0, -.035, -.035], .014, .25)
    p.box(dark, [.014, .060, .016], [0, -.005, .020], .004, -.2)
    p.bar(steel, .011, [0, .06, .10], [0, .06, .86], 12)
    p.bar(dark, .021, [0, .06, .30], [0, .06, .50], 14)
    p.bar(red, .024, [0, .06, .285], [0, .06, .305], 14)
    p.bar(dark, .016, [0, .055, -.07], [0, .035, -.13], 10)
    p.finish(root, 'Lance', m)
    const drum = new T.Group()
    drum.position.set(0, .06, .86)
    p.bar(dark, .040, [0, 0, 0], [0, 0, .055], 18)
    nozzles.forEach(({ colour }, i) => { const a = i * Math.PI / 2, x = .024 * Math.sin(a), y = .024 * Math.cos(a); p.bar(colour, .013, [x, y, .045], [x, y, .085], 10, .009) })
    p.finish(drum, 'Nozzles', m)
    root.add(drum)
    return { left: new T.Vector3(0, .06, .40), tip: new T.Vector3(0, .084, .95), tail: new T.Vector3(0, .035, -.13), weight: 2.6, hold: 'gun', act: v => { drum.rotation.z = v * Math.PI * 2 } }
  },
  foamer(p, root, m) {
    p.box(blue, [.055, .080, .20], [0, .055, .03], .018)
    p.box(dark, [.040, .135, .050], [0, -.035, -.035], .014, .25)
    p.bar(steel, .012, [0, .06, .10], [0, .06, .30], 12)
    p.bar(dark, .022, [0, .06, .28], [0, .06, .42], 14)
    // A wide mouth, and a bottle of pink soap under it.
    p.bar(cream, .030, [0, .06, .42], [0, .06, .56], 18, .062)
    p.bar(dark, .022, [0, .06, .36], [0, -.02, .36], 12)
    p.bar(0xff7fb4, .055, [0, -.21, .36], [0, -.03, .36], 18)
    p.oval(0xff9cc6, [.055, .030, .055], [0, -.03, .36])
    p.box(cream, [.082, .070, .082], [0, -.13, .36], .012)
    p.bar(dark, .016, [0, .055, -.07], [0, .035, -.13], 10)
    p.finish(root, 'Foam cannon', m)
    return { left: new T.Vector3(0, .03, .31), tip: new T.Vector3(0, .06, .57), tail: new T.Vector3(0, .035, -.13), weight: 3, hold: 'gun' }
  },
  wiper(p, root, m) {
    p.bar(red, .017, [0, 0, -.10], [0, 0, .24], 12)
    p.bar(steel, .010, [0, 0, .24], [0, 0, .33], 10)
    p.box(steel, [.36, .022, .022], [0, 0, .34], .004)
    p.box(dark, [.37, .010, .036], [0, 0, .362], .002)
    p.finish(root, 'Wiper', m)
    return { left: new T.Vector3(0, 0, .12), tip: new T.Vector3(0, 0, .38), weight: .5, hold: 'stick' }
  },
  brush(p, root, m) {
    p.bar(wood, .017, [0, 0, -.35], [0, 0, .72], 12)
    p.box(blue, [.30, .07, .10], [0, 0, .77], .02)
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) p.bar(i % 2 ? cream : 0x8fd0ff, .013, [-.128 + i * .032, -.022 + j * .022, .81], [-.140 + i * .035, -.030 + j * .030, .90], 6, .017)
    p.finish(root, 'Brush', m)
    return { left: new T.Vector3(0, 0, .34), tip: new T.Vector3(0, 0, .90), weight: 1.2, hold: 'stick' }
  },
  roller(p, root, m) {
    p.bar(red, .018, [0, 0, -.12], [0, 0, .12], 12)
    p.pipe(steel, .006, [[0, 0, .12], [0, 0, .24], [.16, 0, .27], [.16, 0, .36], [.12, 0, .38]], 24)
    p.finish(root, 'Roller', m)
    const sleeve = new T.Group()
    sleeve.position.set(0, 0, .38)
    p.bar(cream, .042, [-.115, 0, 0], [.115, 0, 0], 20)
    for (const x of [-.117, .117]) p.bar(dark, .022, [x - .003, 0, 0], [x + .003, 0, 0], 12)
    p.finish(sleeve, 'Sleeve', m)
    root.add(sleeve)
    return { left: new T.Vector3(0, 0, -.08), tip: new T.Vector3(0, 0, .42), weight: .8, hold: 'stick', act: v => { sleeve.rotation.x = v } }
  },
  paintbrush(p, root, m) {
    p.bar(wood, .012, [0, 0, -.12], [0, 0, .05], 12, .020)
    p.box(steel, [.075, .024, .045], [0, 0, .075], .004)
    p.box(0x3a2a1c, [.070, .018, .075], [0, 0, .132], .008)
    p.finish(root, 'Paintbrush', m)
    return { left: new T.Vector3(0, 0, -.06), tip: new T.Vector3(0, 0, .17), weight: .3, hold: 'hand' }
  },
  hammer(p, root, m) {
    p.bar(wood, .015, [0, 0, -.10], [0, 0, .24], 12)
    p.bar(red, .018, [0, 0, -.11], [0, 0, .03], 12)
    p.box(steel, [.034, .13, .040], [0, 0, .255], .008)
    p.bar(steel, .021, [0, -.065, .255], [0, -.085, .255], 14)
    p.finish(root, 'Hammer', m)
    return { left: new T.Vector3(0, 0, .10), tip: new T.Vector3(0, -.085, .255), weight: 1.1, hold: 'hand' }
  },
  saw(p, root, m) {
    p.box(0xd8862f, [.028, .12, .12], [0, .01, -.02], .012)
    p.box(dark, [.030, .050, .055], [0, .012, -.02], .010)
    p.profile(steel, .004, 0, [[.03, .07], [.60, .035], [.60, -.012], [.03, -.055]], 0)
    for (let i = 0; i < 26; i++) p.bar(steel, .006, [0, -.052 + i * .0016, .05 + i * .021], [0, -.066 + i * .0016, .056 + i * .021], 4, .001)
    p.finish(root, 'Saw', m)
    return { left: new T.Vector3(0, .05, .10), tip: new T.Vector3(0, -.04, .32), weight: .9, hold: 'hand' }
  },
  shears(p, root, m) {
    p.box(0x2f8f5b, [.060, .055, .20], [0, 0, 0], .022)
    p.box(steel, [.075, .012, .055], [0, -.012, .125], .003)
    p.finish(root, 'Shears', m)
    const comb = new T.Group()
    comb.position.set(0, 0, .15)
    for (let i = 0; i < 9; i++) p.bar(steel, .004, [-.034 + i * .0085, 0, 0], [-.034 + i * .0085, 0, .045], 5, .001)
    p.finish(comb, 'Comb', m)
    root.add(comb)
    return { left: new T.Vector3(0, 0, -.06), tip: new T.Vector3(0, -.01, .20), weight: .8, hold: 'hand', act: v => { comb.position.x = .004 * Math.sin(v * 40) } }
  },
  shovel(p, root, m) {
    p.bar(wood, .017, [0, 0, -.55], [0, 0, .50], 12)
    p.bar(wood, .015, [-.06, 0, -.55], [.06, 0, -.55], 10)
    p.box(steel, [.27, .012, .31], [0, -.006, .66], .006)
    for (const s of [-1, 1]) p.box(steel, [.012, .055, .31], [s * .135, .018, .66], .005)
    p.box(steel, [.27, .055, .012], [0, .018, .505], .005)
    p.finish(root, 'Shovel', m)
    return { left: new T.Vector3(0, 0, .28), tip: new T.Vector3(0, 0, .80), weight: 2, hold: 'stick' }
  },
  spanner(p, root, m) {
    p.box(steel, [.030, .010, .24], [0, 0, .04], .004)
    p.bar(steel, .030, [0, -.006, .175], [0, .006, .175], 18)
    p.box(steel, [.020, .013, .035], [.022, 0, .205], .003); p.box(steel, [.020, .013, .035], [-.022, 0, .205], .003)
    p.finish(root, 'Spanner', m)
    return { left: new T.Vector3(0, 0, -.05), tip: new T.Vector3(0, 0, .20), weight: .7, hold: 'hand' }
  },
  /** The end of a hose with a will of its own: a brass nozzle whose two tap knobs look back at you. */
  snake(p, root, m) {
    p.bar(0xd9a441, .034, [0, 0, -.16], [0, 0, -.02], 18, .046)
    p.bar(red, .052, [0, 0, -.03], [0, 0, .02], 20)
    p.bar(0xd9a441, .046, [0, 0, .02], [0, 0, .17], 18, .026)
    p.bar(dark, .020, [0, 0, .165], [0, 0, .178], 14)
    for (const s of [-1, 1]) { p.bar(0xd9a441, .010, [s * .030, .025, -.005], [s * .046, .062, -.005], 8); p.oval(0xffffff, [.027, .029, .027], [s * .050, .075, .0]); p.oval(0x14181d, [.012, .014, .010], [s * .052, .078, .022]) }
    p.finish(root, 'Snake', m)
    return { left: new T.Vector3(0, 0, .11), tip: new T.Vector3(0, 0, .19), tail: new T.Vector3(0, 0, -.16), weight: 2.2, hold: 'stick' }
  },
  sponge(p, root, m) {
    p.box(yellow, [.17, .075, .12], [0, 0, .10], .024)
    p.box(0x3fae6a, [.172, .020, .122], [0, -.040, .10], .008)
    p.finish(root, 'Sponge', m)
    return { left: new T.Vector3(0, 0, .05), tip: new T.Vector3(0, -.05, .10), weight: .3, hold: 'hand' }
  },
}
export function makeTool(name: ToolName): Tool {
  const root = new T.Group(), { act, ...rest } = makers[name](new Parts(), root, finish())
  root.name = 'Tool · ' + name
  root.traverse(o => { if (o instanceof T.Mesh) o.castShadow = true })
  return { name, root, ...rest, act: act ?? (() => {}) }
}
