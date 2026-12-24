import * as T from 'three'

// What happened to a car on the way: soot of a blast, a ring of dust or a wash
// of sea water, and the scrape along a rail. A race only ever adds to the list,
// each with the metre it happened at, so whoever draws the car at some metre of
// the race, live or in a replay, finds the marks it carried there. They wear
// off within a lap. None of it reaches the driver or the way the car drives.

export type ScarKind = 'soot' | 'dust' | 'wash' | 'scrape'
export interface Scar {
  kind: ScarKind
  /** Metres into the race, and for a scrape the metre it ended at. */
  at: number
  to: number
  /** Where on the body: -1 left to 1 right, -1 nose to 1 tail. */
  x: number
  z: number
  /** 0 to 1. */
  hard: number
}
export interface Scarred { distance: number, scars?: Scar[] }
const most = 12

function add(car: Scarred, kind: ScarKind, x: number, z: number, hard: number) {
  const list = car.scars ??= []
  list.push({ kind, at: car.distance, to: car.distance, x, z, hard })
  if (list.length > most) list.shift()
}

/** What each weapon leaves. Bullets of peat and straw leave nothing. */
const leaves: Readonly<Record<string, ScarKind | undefined>> = {
  bazooka: 'soot', homing: 'soot', mine: 'soot', firework: 'soot', jet: 'soot', shockwave: 'dust', balebomb: 'dust', wave: 'wash', egg: 'dust', slurry: 'wash', waffle: 'dust', ram: 'dust', geyser: 'wash',
}
const strength: Readonly<Record<string, number>> = { wobble: .45, bounce: .6, spin: .85, flip: 1 }

/** A weapon has hit this car. from is where it came from, in metres of the road. */
export function scorch(car: Scarred & { lateral: number }, weapon: string, reaction: string, from: { distance?: number, lateral?: number }) {
  const kind = leaves[weapon]
  if (!kind) return
  const ahead = (from.distance ?? car.distance - 3) - car.distance, beside = (from.lateral ?? car.lateral) - car.lateral
  add(car, kind, Math.max(-1, Math.min(1, beside / 1.2)) || .3, ahead > .5 ? -1 : 1, strength[reaction] ?? .6)
}

/** The body rubs on a rail, a fence or another car. Called again and again while it lasts. */
export function scrape(car: Scarred, side: number, hard: number) {
  if (!(hard > .12) || !side) return
  const x = Math.sign(side), last = car.scars?.findLast(s => s.kind === 'scrape' && s.x === x)
  if (last && car.distance - last.to < 10 && car.distance >= last.to) {
    last.to = car.distance
    last.hard = Math.max(last.hard, Math.min(1, hard))
  } else add(car, 'scrape', x, 0, Math.min(1, hard))
}

/** What the shader draws of it. */
export interface Marks {
  /** The two freshest blasts: place across and along, 1 if it is dust instead of soot, and how much is left of it. */
  readonly blasts: readonly [T.Vector4, T.Vector4]
  /** How much each still glows, then the scrape on the left and on the right. */
  readonly glow: T.Vector4
  wash: number
}
export const makeMarks = (): Marks => ({ blasts: [new T.Vector4(), new T.Vector4()], glow: new T.Vector4(), wash: 0 })

const fade = (metres: number, from: number, to: number) => 1 - T.MathUtils.smoothstep(metres, from, to)
export function marksAt(scars: readonly Scar[] | undefined, distance: number, into: Marks): Marks {
  const { blasts, glow } = into
  into.wash = 0
  if (glow.lengthSq() || blasts[0].w || blasts[1].w) { glow.setScalar(0); blasts[0].setScalar(0); blasts[1].setScalar(0) }
  if (!scars) return into
  let n = 0
  for (let i = scars.length - 1; i >= 0; i--) {
    const { kind, at, to, x, z, hard } = scars[i], since = distance - at
    // It has not happened yet at this point of a replay.
    if (since < 0) continue
    if (kind === 'scrape') {
      const side = x < 0 ? 'z' : 'w', left = (.22 + .78 * hard) * Math.min(1, (Math.min(distance, to) - at + 4) / 12) * fade(distance - to, 700, 2600)
      glow[side] = Math.max(glow[side], left)
    } else if (kind === 'wash') into.wash = Math.max(into.wash, Math.exp(-since / 600))
    else if (n < 2) {
      const left = hard * fade(since, 500, 2400)
      if (left <= 0) continue
      blasts[n].set(x, z, kind === 'dust' ? 1 : 0, left)
      if (kind === 'soot') glow[n ? 'y' : 'x'] = hard * Math.exp(-since / 38)
      n++
    }
  }
  return into
}
