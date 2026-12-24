import * as T from 'three'
import type { AirField } from './air-field'
import { Grain, type GrainCar } from './grains'
import { impacts, type ImpactCause } from './impact-events'
import { Pieces, plastic, type PieceWays } from './pieces'

// What stands beside the road and gives way when a car runs into it: marker
// posts now, fences, boards, flags and bales by the same rule. Whoever builds
// such a thing leaves a list of them with its root (standing); the race that
// drives there takes the lists of its valley (take) and asks once a step which
// car touches what. The thing itself disappears, its parts leave with the push
// of the car (pieces.ts), earth and splinters with them, and everybody hears it.
//
// It is only to be seen and heard: no car loses speed, no simulation knows. A
// new start puts everything back.

export interface Hit {
  /** Speed of the car, metres a second along x and z, and its length. */ vx: number, vz: number, speed: number
  /** From the middle of the car's flank or nose out to the thing. */ ox: number, oz: number
  /** Seconds of the race's air. */ now: number
}
export interface Standing {
  x: number, y: number, z: number
  /** Metres round its foot that a car must not enter. */ reach: number
  /** Which kind of part it is made of, and how those stand. */ part: string, parts: readonly T.Matrix4[]
  color?: number
  cause: ImpactCause, /** 0 to 1: how loud, how much of the lens shakes. */ weight: number
  /** Put it up, or take it away. */ stand(up: boolean): void
  down?: boolean
}
/** A kind of part: its shape about its own middle, its material, how it flies. */
export interface PartKind { geometry: T.BufferGeometry, material: T.Material, ways?: PieceWays, room?: number }

export interface Stands { kinds: Readonly<Record<string, PartKind>>, list: readonly Standing[] }
/** Leave what can break with the object that draws it. */
export function standing(root: T.Object3D, stands: Stands) { root.userData.standing = stands }

export interface MovingCar extends GrainCar { vx: number, vz: number }

const cell = 8, key = (x: number, z: number) => (Math.floor(x / cell) + 32768) * 65536 + Math.floor(z / cell) + 32768
const way = new T.Vector3(), spin = new T.Vector3()

export class GivesWay {
  readonly root = new T.Group()
  private readonly pieces = new Map<string, Pieces>()
  private readonly cells = new Map<number, Standing[]>()
  private readonly fallen: Standing[] = []
  private heard = -1
  private seed = 1

  /** home is what the pieces are drawn with, once there is anything that can break. */
  constructor(private readonly seconds: { value: number }, private readonly air?: AirField, private readonly home?: T.Object3D) { this.root.name = 'Broken pieces' }

  /** Everything under a root that can break, whole again. */
  take(root: T.Object3D) {
    const ground = this.air?.ground ?? (() => undefined)
    root.traverse(o => {
      const stands = o.userData.standing as Stands | undefined
      if (!stands) return
      for (const [name, { geometry, material, ways = plastic, room = 48 }] of Object.entries(stands.kinds)) if (!this.pieces.has(name)) {
        const made = new Pieces(geometry, material, room, `Pieces | ${name}`, ways, ground, this.seconds)
        this.pieces.set(name, made)
        this.root.add(made.mesh)
        if (!this.root.parent) this.home?.add(this.root)
      }
      for (const s of stands.list) {
        if (s.down) { s.down = false; s.stand(true) }
        const at = key(s.x, s.z), list = this.cells.get(at)
        if (list) list.push(s)
        else this.cells.set(at, [s])
      }
    })
  }

  private lot() { return (this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0) / 4294967296 }

  /** Which car touches what, once for each step of the race. */
  step(cars: readonly MovingCar[]) {
    if (this.cells.size) for (const car of cars) {
      const speed = Math.hypot(car.vx, car.vz)
      if (speed < 2) continue
      const far = car.halfLength + 1
      for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) {
        const list = this.cells.get(key(car.x + x * cell, car.z + z * cell))
        if (list) for (const s of list) {
          if (s.down) continue
          const dx = s.x - car.x, dz = s.z - car.z
          if (dx * dx + dz * dz > (far + s.reach) ** 2 || Math.abs(car.y - s.y) > 1.1) continue
          const along = dx * car.fx + dz * car.fz, across = dx * -car.fz + dz * car.fx
          if (Math.abs(along) > car.halfLength + s.reach || Math.abs(across) > car.halfWidth + s.reach) continue
          const side = across < 0 ? -1 : 1
          this.break(s, { vx: car.vx, vz: car.vz, speed, ox: -car.fz * side, oz: car.fx * side, now: this.seconds.value })
        }
      }
    }
    for (const p of this.pieces.values()) p.flush()
  }

  /** It breaks. */
  break(s: Standing, { vx, vz, speed, ox, oz, now }: Hit) {
    s.down = true
    s.stand(false)
    this.fallen.push(s)
    const hard = Math.min(1, speed / 45), pieces = this.pieces.get(s.part), grains = this.air?.grains
    for (const matrix of s.parts) {
      const a = this.lot(), b = this.lot(), c = this.lot()
      // It is knocked forward and up, a little slower than the car, and out of its way.
      way.set(vx * (.52 + .34 * a) + ox * (1.2 + 4.5 * b * hard), 2.2 + 4.6 * hard * (.5 + c), vz * (.52 + .34 * a) + oz * (1.2 + 4.5 * b * hard))
      // Hit low down, its foot goes first and its head comes back over the car.
      spin.set(-vz, (this.lot() - .5) * speed * .8, vx).normalize().multiplyScalar(5 + 9 * hard * (.6 + .8 * this.lot()))
      pieces?.add(matrix, now, way, spin, 14 + 8 * this.lot(), s.y, s.color, this.lot())
    }
    if (grains) for (let i = 0; i < 18; i++) {
      const lift = this.lot(), wild = 3.2
      grains.add(i % 3 ? Grain.Clod : Grain.Pebble, s.x, s.y + .05, s.z, now, vx * .4 * this.lot() + ox * 2 + wild * (this.lot() - .5), 1 + 4 * lift * (.4 + hard), vz * .4 * this.lot() + oz * 2 + wild * (this.lot() - .5),
        .010 + .028 * this.lot() ** 3, 5 + 6 * this.lot(), i % 2 ? 0x5a4836 : 0x6b5740, this.lot(), s.y)
    }
    this.air?.puff(s.x, s.z, .6, vx * .3 + ox * 2, vz * .3 + oz * 2, 1.6 + 1.4 * hard, .8, .05 + .09 * hard, .5)
    // Two in the same moment sound like one.
    if (now - this.heard > .07 || now < this.heard) {
      this.heard = now
      impacts.emit({ kind: 'crash', intensity: s.weight * (.35 + .65 * hard), x: s.x, y: s.y + .6, z: s.z, cause: s.cause })
    }
  }

  flush(warm = false) { for (const p of this.pieces.values()) p.flush(warm) }

  reset() {
    for (const s of this.fallen) { s.down = false; s.stand(true) }
    this.fallen.length = 0
    this.seed = 1
    this.heard = -1
    for (const p of this.pieces.values()) p.reset()
  }
}
