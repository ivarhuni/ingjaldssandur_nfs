import * as T from 'three'
import type { Meeting } from './bump-watch'
import type { Car } from './types'
import { cabinFor } from './vehicle-finish'

// What a driver thinks of being hit, said without a word: an arm in a sleeve of
// the car's own colour comes out of the side window with a big white glove on it.
// Whoever was driven into shakes a fist. Whoever did it waves, and his car rocks
// with laughter. Whoever has made a perfect shove punches the air. Picture and
// horn ask the same questions here, so they agree.

export type Mood = 'fist' | 'laugh' | 'cheer'
/** Seconds between the knock and the answer, and how long each of them lasts. */
export const answerDelay = .38
export const answerTime:Readonly<Record<Mood, number>> = {fist:1.7, laugh:1.45, cheer:1.5}
/** Seconds one driver keeps his hands on the wheel afterwards. */
export const answerRest = 3.5
/** How hard a knock has to be before anybody says anything about it. */
export const worthIt = .28

/** Whether the first of the two drove into the second: he came from behind, or he was the one who steered across. */
export function firstDidIt({nose, gap}:Pick<Meeting, 'nose' | 'gap'>, first:{sideSpeed?:number}, second:{sideSpeed?:number}) {
  return nose ? gap > 0 : Math.abs(first.sideSpeed ?? 0) >= Math.abs(second.sideSpeed ?? 0)
}

/** Where the arm is after so many seconds: how far out of the window, and how it leans forward and outward (radians). */
export interface Wave { out:number, forward:number, side:number }
export function waveAt(mood:Mood, t:number, to:Wave):Wave {
  const long = answerTime[mood], e = T.MathUtils.smoothstep(t, 0, .16) * T.MathUtils.smoothstep(long - t, 0, .20)
  to.out = 1.18 * e
  if (mood === 'fist') { to.forward = .34 * Math.sin(t * 25) * e + .12; to.side = .62 + .05 * Math.sin(t * 13) }
  else if (mood === 'laugh') { to.forward = .05; to.side = .70 + .46 * Math.sin(t * 14) * e }
  // Straight up, three times.
  else { to.forward = -.05; to.side = .34; to.out = e * (.80 + .42 * Math.abs(Math.sin(t * 6.6))) }
  return to
}
/** When a car that laughs rocks, in seconds after the wave began: with the three quick notes of its horn. */
export const chuckles = [0, .125, .25, .52, .645, .77] as const

const shoulder = new T.Vector3()
/** The sill of the driver's window in the space of the body. A tractor has him further back, a motorbike has no window. */
export function windowOf(id:Car['id'], body:T.Object3D):T.Vector3 {
  const cabin = cabinFor.get(body as T.Group)
  if (cabin) return shoulder.set(-cabin.gutter - .09, cabin.belt + .05, cabin.pillar - .28)
  if (id === 'motorbike') return shoulder.set(-.20, 1.24, .02)
  const driver = body.getObjectByName('Driver and steering wheel') as T.Mesh | undefined, eye = (driver?.geometry.boundingSphere?.center.y ?? 1.58) + .21
  return shoulder.set(-.57, eye - .30, .72)
}

/** An elbow at the origin, a forearm up along y and a glove at its end, a third larger than life. Sleeve and glove are finishes of whoever paints them. */
export function arm(open:boolean, piece:(g:T.BufferGeometry, part:'sleeve' | 'glove' | 'cuff') => T.BufferGeometry) {
  const parts = [
    piece(new T.CylinderGeometry(.066, .088, .50, 12, 1).translate(0, .25, 0), 'sleeve'),
    piece(new T.SphereGeometry(.088, 12, 7), 'sleeve'),
    piece(new T.TorusGeometry(.078, .026, 7, 14).rotateX(Math.PI / 2).translate(0, .50, 0), 'cuff'),
  ]
  const ball = (x:number, y:number, z:number, rx:number, ry:number, rz:number, lean = 0) => parts.push(piece(new T.SphereGeometry(1, 11, 8).scale(rx, ry, rz).rotateZ(lean).translate(x, y, z), 'glove'))
  if (open) {
    ball(0, .63, 0, .118, .122, .062)
    for (let i = 0; i < 4; i++) ball((i - 1.5) * .071, .80 - .018 * Math.abs(i - 1.5) ** 2, 0, .034, .095, .036, -(i - 1.5) * .17)
    ball(.145, .655, .01, .036, .085, .038, -.95)
  } else {
    ball(0, .64, 0, .128, .120, .112)
    for (let i = 0; i < 4; i++) ball((i - 1.5) * .060, .672, -.088, .036, .062, .044)
    ball(.095, .655, -.085, .036, .080, .038, .75)
  }
  return parts
}
