import { fastNormals } from './fast-normals'
import * as T from 'three'
import { blue, coral, gold, ink, mint, plum, rose, sea, snow, wood } from './race-festival-kit'
import { Parts, tau, type Point } from './story-machinery-parts'
import type { ArtContext, PieceArt, PieceSpec } from './set-piece'
import type { SceneState } from './replay'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// Each cut of canvas lives in one of two indexed batches: fixed or moving.
// Both use K1's plain front-side vertex-colour standard program. Folded
// silk has two faces in the geometry, never a second material pass.
export const dressBudgets = {
  tunnel: {draws: 2, triangles: 24000, programs: 0},
  run: {draws: 2, triangles: 10000, programs: 0},
} as const

const sides = [-1, 1] as const
const rainbow = [coral, 0xff8020, gold, mint, sea, blue, plum]
const brass = 0xe69732, pine = 0x155752, ice = 0xabfffa, violet = 0xb081ff
const {sin, cos, PI} = Math
const smooth = T.MathUtils.smoothstep

function hexPaint(paint: string) {
  let value = 0
  for (let i = 1; i <= 6; i++) {
    const c = paint.charCodeAt(i)
    value = value * 16 + (c <= 57 ? c-48 : (c | 32)-87)
  }
  return value
}

// A view samples absolute time. The other seat can sample the same scene
// in either order, even on a different lap and with zero elapsed time.
class View {
  time = 0
  second = false
  motion = false
  driver = 0
  readonly paint = new T.Color()
  private scene?: SceneState

  constructor(private length: number, private start: number) {}

  sample(scene?: SceneState, motion = false) {
    this.scene = scene
    this.motion = motion
    this.time = motion ? scene?.time ?? 0 : 0
    this.second = !!scene && scene.player.distance >= this.length
    this.driver = scene ? scene.player.distance % this.length - this.start : 0
    this.paint.setHex(motion && scene?.player.car?.paint ? hexPaint(scene.player.car.paint) : snow)
  }

  // Maximum response over the whole field. Open doors before the first
  // car arrives and leave them open until even the last camera has gone.
  near(s: number, lead = 10, trail = 6, ease = 24) {
    if (!this.motion || !this.scene) return 1
    const cars = this.scene.racers, length = this.length
    let best = Infinity
    for (let i = -1; i < (cars?.length ?? 0); i++) {
      const d = this.start + s - (i < 0 ? this.scene.player : cars[i]).distance
      const delta = d - length * Math.round(d / length)
      best = Math.min(best, Math.max(delta - lead, -delta - trail))
      if (best <= 0) return 1
    }
    return 1 - smooth(best, 0, ease)
  }

  // near() for many stations, written in place so that no fraction is
  // returned across a call: a boxed return allocates on every update.
  nearAll(out: Float64Array, stations: readonly number[], lead: number, trail: number, ease: number) {
    const scene = this.scene, length = this.length
    for (let k = 0; k < stations.length; k++) {
      if (!this.motion || !scene) { out[k] = 1; continue }
      let best = Infinity
      for (let i = -1; i < scene.racers.length && best > 0; i++) {
        const d = this.start + stations[k] - (i < 0 ? scene.player : scene.racers[i]).distance
        const delta = d - length * Math.round(d / length)
        best = Math.min(best, Math.max(delta - lead, -delta - trail))
      }
      const t = best <= 0 ? 0 : best >= ease ? 1 : best / ease
      out[k] = 1 - t * t * (3 - 2 * t)
    }
  }

  // Light the gate just in front of the driver, including in split view.
  wave(s: number, ahead = 16) {
    return this.motion ? 1 - smooth(Math.abs(s - this.driver - ahead), 1, 28) : .75
  }
}

class Pose {
  readonly offset = new T.Vector3()
  readonly rotation = new T.Euler()
  readonly size = new T.Vector3()
  readonly light = new T.Color()
  clear() {
    this.offset.set(0, 0, 0)
    this.rotation.set(0, 0, 0)
    this.size.setScalar(1)
    this.light.setScalar(1)
  }
}

type Animate = (pose: Pose, view: View) => void
type Tick = (view: View) => void

// Coordinates at the cutting table: right, up, minus station. Only the
// build samples the track, including the tight bend behind the waterfall.
class Canvas extends Parts {
  private count = 0
  private cuts: {first: number, end: number, pivot: Point, animate: Animate}[] = []

  override add(hex: number, g: T.BufferGeometry) {
    g.deleteAttribute('uv')
    super.add(hex, g)
    this.count += g.attributes.position.count
  }

  move(pivot: Point, animate: Animate, draw: () => void) {
    const first = this.count
    draw()
    this.cuts.push({first, end: this.count, pivot, animate})
  }

  ovalAt(hex: number, at: Point, rx: number, ry = rx, rz = rx, n = 8) {
    this.add(hex, new T.SphereGeometry(1, n, Math.ceil(n / 2)).scale(rx, ry, rz).translate(...at))
  }

  ring(hex: number, at: Point, rx: number, ry: number, tube: number, arc = PI, n = 24) {
    this.add(hex, new T.TorusGeometry(rx, tube, 6, n, arc).scale(1, ry / rx, 1).translate(...at))
  }

  // A strip can carry a painted gradient across the fold. Separate back
  // vertices keep both sides lit even on the inside of the windsock.
  silk(hex: number, rows: Point[][], dyes?: readonly number[]) {
    const width = rows[0].length, n = rows.length * width
    const points = rows.flat(2), indices: number[] = []
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < width; i++) {
      const d = j * width + i, a = d - width - 1, b = a + 1, c = d - 1
      indices.push(a, b, c, c, b, d, n+a, n+c, n+b, n+c, n+d, n+b)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points.concat(points), 3))
    g.setIndex(indices)
    fastNormals(g)
    this.add(hex, g)
    if (dyes) {
      const color = new T.Color()
      for (let i = 0; i < 2 * n; i++) {
        color.setHex(dyes[i % width])
        g.attributes.color.setXYZ(i, color.r, color.g, color.b)
      }
    }
  }

  cut(hex: number, outline: [number, number][], z: number, depth = .15) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
    this.add(hex, new T.ExtrudeGeometry(shape, {depth, bevelEnabled: false}).translate(0, 0, z - depth / 2))
  }

  // A flat shape lying face up, its outline's y axis pointing down the road.
  lay(hex: number, outline: [number, number][], at: Point) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
    this.add(hex, new T.ShapeGeometry(shape).rotateX(-PI/2).translate(...at))
  }

  hang(group: T.Group, material: T.Material, track: Track, spec: PieceSpec, label: string): Tick | undefined {
    if (!this.count) return
    const mesh = this.finish(group, label, material)
    mesh.userData.piece = spec.id
    const g = mesh.geometry, frame = makeTrackFrame()
    const pos = g.attributes.position as T.BufferAttribute, col = g.attributes.color as T.BufferAttribute
    const world = (x: number, y: number, z: number) => {
      track.at(spec.start - z, frame)
      const p = frame.position.addScaledVector(frame.right, x)
      p.y += y
      return p
    }
    for (let i = 0; i < pos.count; i++) {
      const p = world(pos.getX(i), pos.getY(i), pos.getZ(i))
      pos.setXYZ(i, p.x, p.y, p.z)
    }
    fastNormals(g)
    g.computeBoundingSphere()
    if (!this.cuts.length) return
    // Enclose the doors' swing, rising balloons and travelling foam.
    g.boundingSphere!.radius += 32
    const normal = g.attributes.normal as T.BufferAttribute
    const rest = pos.clone(), normals = normal.clone(), colors = col.clone()
    for (const attr of [pos, normal, col]) attr.setUsage(T.DynamicDrawUsage)
    const cuts = this.cuts.map(cut => {
      const origin = world(...cut.pivot)
      const basis = new T.Matrix4().makeRotationY(Math.atan2(-frame.right.z, frame.right.x)).setPosition(origin)
      return {...cut, basis, inverse: basis.clone().invert(), last: new T.Matrix4().multiplyScalar(0), tint: new T.Color()}
    })
    const pose = new Pose(), matrix = new T.Matrix4(), lighting = new T.Matrix3()
    // Work on the typed arrays with the matrices in locals: the attribute
    // accessors box their doubles whenever the optimiser does not inline them.
    const P = pos.array as Float32Array, N = normal.array as Float32Array, C = col.array as Float32Array
    const R = rest.array as Float32Array, RN = normals.array as Float32Array, RC = colors.array as Float32Array
    return view => {
      let moved = false, lit = false
      for (let i = 0; i < cuts.length; i++) {
        const cut = cuts[i]
        pose.clear()
        cut.animate(pose, view)
        matrix.makeRotationFromEuler(pose.rotation).scale(pose.size).setPosition(pose.offset)
        if (!cut.last.equals(matrix)) {
          cut.last.copy(matrix)
          matrix.premultiply(cut.basis).multiply(cut.inverse)
          lighting.getNormalMatrix(matrix)
          const m = matrix.elements, n = lighting.elements
          const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6]
          const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14]
          const n0 = n[0], n1 = n[1], n2 = n[2], n3 = n[3], n4 = n[4], n5 = n[5], n6 = n[6], n7 = n[7], n8 = n[8]
          for (let k = cut.first * 3, end = cut.end * 3; k < end; k += 3) {
            const x = R[k], y = R[k+1], z = R[k+2]
            P[k] = m0*x + m4*y + m8*z + m12
            P[k+1] = m1*x + m5*y + m9*z + m13
            P[k+2] = m2*x + m6*y + m10*z + m14
            const a = RN[k], b = RN[k+1], c = RN[k+2]
            const u = n0*a + n3*b + n6*c, v = n1*a + n4*b + n7*c, w = n2*a + n5*b + n8*c
            const scale = 1 / (Math.sqrt(u*u + v*v + w*w) || 1)
            N[k] = u * scale
            N[k+1] = v * scale
            N[k+2] = w * scale
          }
          moved = true
        }
        if (!cut.tint.equals(pose.light)) {
          cut.tint.copy(pose.light)
          const r = pose.light.r, g = pose.light.g, b = pose.light.b
          for (let k = cut.first * 3, end = cut.end * 3; k < end; k += 3) {
            C[k] = RC[k] * r
            C[k+1] = RC[k+1] * g
            C[k+2] = RC[k+2] * b
          }
          lit = true
        }
      }
      if (moved) pos.needsUpdate = normal.needsUpdate = true
      if (lit) col.needsUpdate = true
    }
  }
}

interface Kit {
  fixed: Canvas
  moving: Canvas
  edge: number
  // Half the road and the verge a vehicle's outer side can reach
  // (src/race.ts:130-133). Solid art stays outside it below 4.6 m.
  half: number
  reach: number
  span: number
  night: boolean
  // The road's mean heading change per metre, right positive, over the
  // length metres from s metres in.
  bend: (s: number, length: number) => number
  heading: (s: number) => T.Vector3
}

// Carry a cut t metres down the road along the arc of its own station,
// so a flock or a petal keeps its place across a gentle bend.
function carry(pose: Pose, t: number, k: number) {
  const a = k * t
  if (Math.abs(a) < 1e-7) pose.offset.z -= t
  else {
    pose.offset.z -= sin(a) / k
    pose.offset.x += (1 - cos(a)) / k
  }
  pose.rotation.y -= a
}

function arch(p: Canvas, s: number, x: number, hex: number, radius = .22, rise = 6, beam = 5) {
  for (const side of sides) p.bar(hex, radius, [side*x, -5, -s], [side*x, beam, -s], 6)
  p.ring(hex, [0, beam, -s], x, rise, radius)
}

function star(p: Canvas, at: Point, size: number, hex = snow) {
  const [x, y, z] = at
  p.cut(hex, Array.from({length: 8}, (_, i) => {
    const r = i % 2 ? size * .26 : size
    return [x + r * cos(i * PI/4), y + r * sin(i * PI/4)]
  }), z, .09)
}

function lantern(p: Canvas, x: number, y: number, s: number, size: number, hex: number) {
  p.ovalAt(hex, [x, y, -s], size, size * 1.23, size, 9)
  for (const sign of sides)
    p.bar(brass, size * .63, [x, y + sign * size, -s], [x, y + sign * size * 1.2, -s], 8)
  p.bar(gold, size * .05, [x, y - size, -s], [x, y - size * 1.86, -s], 5, size * .14)
  p.add(snow, new T.TorusGeometry(size, .045, 4, 9).rotateX(PI/2).translate(x, y, -s))
}

function northernLights({fixed, moving, edge, span, night}: Kit) {
  const dancers = [rose, gold, sea, mint, violet]
  for (let i = 0; i < 20; i++) {
    const s = span * i / 19
    arch(fixed, s, edge, night ? 0x313363 : wood, .22, 7)
    for (const side of sides) {
      fixed.box(pine, [.74, 6, .74], [side*edge, 0, -s])
      fixed.box(brass, [.82, .27, .82], [side*edge, 2.9, -s])
    }
    for (const side of [-1, 0, 1]) {
      const x = edge * side * .73, y = side ? 7.55 : 9.7
      const at: Point = [x, y, -s]
      fixed.bar(brass, .06, at, [x, side ? 9.9 : 12, -s], 5)
      moving.move(at, (p, v) => {
        p.rotation.z = .12 * sin(1.65 * v.time - i)
        p.light.setHex(v.second ? dancers[(i + side + 1) % 5] : night ? ice : side ? 0xff9838 : 0xffdf72)
          .multiplyScalar(1.5 + 5 * v.wave(s))
      }, () => {
        if (night) star(moving, at, side ? .9 : 1.3)
        else lantern(moving, x, y, s, side ? 1 : 1.3, snow)
      })
    }
  }
  if (!night) return
  // A reflection in the silk skirts at the verge echoes the high
  // curtains. The green hem leads the eye without covering the gravel.
  for (const side of sides) for (let j = 0; j < 64; j++) {
    const s = span*j/64
    const hem = (t: number): Point[] => {
      const x = side*(edge+.55), y = 1.16+.43*sin(t*.44+side), z = -span*t/64
      return [[x,-.57,z],[x,y-.19,z],[x,y,z],[x,y+.13,z]]
    }
    moving.move([0,0,-s], (p,v) => {
      p.light.setScalar(.88 + 3*v.wave(s))
    }, () => moving.silk(ice,[hem(j),hem(j+1)],[0x122646,0x137a76,0x4fffc1,ice]))
  }
  // Folded silk. Each pleat has a luminous lower hem fading up through
  // jade to indigo.
  for (const side of sides) for (let j = 0; j < 128; j++) {
    const s = j * span / 128
    const fold = (t: number): Point[] => {
      const k = t * span / 128, phase = k * .062 + side
      const x = side * (4.5 + 4 * sin(phase) + .8 * cos(t * 1.7))
      // A shallow droop keeps the lowest pleat above the road's corridor.
      const y = 7.8 + 1.35 * cos(phase * 2) - .9 * (x/edge)**4
      return [[x, y, -k], [x, y + .32, -k], [x + side * .6, y + 2, -k],
        [x + side, y + 6, -k], [x + side*2, y + 8 + 2*sin(phase), -k]]
    }
    moving.move([0, 12, -s], (p, v) => {
      p.offset.y = .65 * sin(v.time * 1.2 - s * .09 + side)
      p.light.setScalar((1.3 + 2.4 * v.wave(s)) * (.86 + .24 * cos(j * 2.3 - v.time)))
    }, () => moving.silk(ice, [fold(j), fold(j + 1)], side > 0
      ? [ice, 0x5affbf, 0x12ed95, 0x134996, 0x302760]
      : [0xffdbff, 0xff88ec, 0x9b53ff, 0x4842b0, 0x231b55]))
  }
}

// The windsock is open at both ends. The cut of the lip, the eyes and
// the fins read from outside. Inside, scales catch the passing light.
function cod({fixed, moving, edge, span}: Kit) {
  const silver = 0xc3f8da, jade = 0x059b82
  const radius = edge + 2.2
  const section = (u: number, angle: number, inset = 0): Point => {
    const r = radius + 1.4 * sin(PI * u) - inset
    return [r * cos(angle), 3 + (r - 1) * sin(angle), -span * u]
  }
  // Half the windsock's width at height y, u of the way through.
  const skin = (u: number, y: number) => {
    const r = radius + 1.4 * sin(PI * u)
    return r * Math.sqrt(Math.max(0, 1 - ((y - 3) / (r - 1))**2))
  }
  for (let i = 0; i < 32; i++) {
    const s = (i + .5) * span / 32
    moving.move([0, 3, -s], (p, v) => {
      const fill = v.near(s, 44, span, 55)
      p.size.y = .87 + .13 * fill
      p.light.setScalar(.83 + .28 * fill + .7 * v.wave(s, 6))
    }, () => {
      const row = (u: number) => Array.from({length: 19}, (_, j) => section(u, (j - 1) * PI/16))
      moving.silk(jade, [row(i/32), row((i+1)/32)],
        [pine, jade, jade, silver, silver, jade, pine, jade, jade, pine, jade, jade, pine, jade, silver, silver, jade, jade, pine])
    })
    // Scalloped seams turn into travelling bands of light.
    moving.move([0, 3, -s], (p, v) => {
      p.light.setScalar(1 + 3.2 * v.wave(s, 14))
    }, () => {
      for (let j = 0; j < 12; j++) {
        const band = (t: number) => {
          const a = (j+t) * PI/12, u = (i + .25 + .48 * sin(t*PI))/32
          return [section(u, a, 1.08), section(u + .002, a, 1.04), section(u + .008, a, 1)]
        }
        moving.silk(silver, [band(0), band(.5), band(1)], [pine, silver, i % 3 ? jade : gold])
      }
    })
  }
  for (const side of sides) {
    const x = side * radius
    fixed.ovalAt(jade, [x, 9.6, -6], 5.1, 5.2, 8, 14)
    fixed.ovalAt(gold, [x, 10, .4], 3.5, 3.5, 2, 14)
    fixed.ovalAt(snow, [x, 10, 1.1], 3, 3, 2, 14)
    fixed.ovalAt(ink, [x-side*.55, 10, 2.35], 1.98, 2, 1.26, 14)
    fixed.ovalAt(snow, [x-side*1.15, 10.8, 3.4], .58)
    // Fanned pectoral fins and a forked tail clear of the driving line.
    for (const tail of [false, true]) {
      const s = tail ? span - 17 : 14
      moving.move([x, 6, -s], (p, v) => {
        p.rotation.z = side * (.1 + .21 * sin(v.time * 2 + side) + .42 * v.near(s))
      }, () => {
        for (let j = 0; j < 6; j++) {
          // Root each rib on the skin's outer face at its own height.
          const rib = (k: number): Point[] => [[side*(skin((s+k*1.2)/span, 6+k*.55) + .2), 6+k*.55, -s-k*1.2],
            [x + side*(tail ? 10 : 8)*sin((k+1)*.4), 2+2.4*k, -s-16+1.6*k]]
          moving.silk(j % 2 ? jade : silver, [rib(j), rib(j+1)])
        }
      })
    }
    for (let i = 0; i < 22; i++) fixed.ovalAt(i%2 ? silver : gold, [side*(radius-.28), 1.2, -i*span/22], .42)
  }
  arch(fixed, 0, radius, 0xf59748, 1.2, radius-1, 3)
  arch(fixed, -1, radius, 0xffde85, .46, radius-1, 3)
  arch(fixed, span, radius, jade, .8, radius-1, 3)
  // Three little silver kites as the windsock fills on lap two.
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 5, s = span * (.18 + i * .3)
    moving.move([x, 8, -s], (p, v) => {
      p.size.setScalar(v.second ? 1 : 0)
      p.offset.y = .65 * sin(v.time * 2 + i)
      p.rotation.y = .25 * sin(v.time * 3 + i)
    }, () => {
      moving.ovalAt(silver, [x, 8, -s], 2.5, 1.25, .96, 10)
      moving.ovalAt(ink, [x-1.35, 8.34, .79-s], .31)
      moving.cut(jade, [[x+1.7, 8], [x+3.9, 9.4], [x+3.9, 6.6]], -s)
    })
  }
}

// A pair of hinged grass doors, each with a lit round window. The hinge
// is outboard of the gravel and the whole leaf turns away from the driver.
function doors({fixed, moving, edge}: Kit, s: number) {
  const x = edge + .7
  arch(fixed, s, x, wood, .68, 8)
  arch(fixed, s-.55, x, brass, .18, 8)
  for (const side of sides) {
    const leaf: [number, number][] = [[0, -1], [side*x, -1]]
    for (let j = 0; j <= 10; j++) leaf.push([side*x*cos(j*PI/20), 5 + 8*sin(j*PI/20)])
    moving.move([side*x, 0, -s], (p, v) => {
      p.rotation.y = -side * PI/2 * v.near(s, 65, 27, 55)
    }, () => {
      moving.cut(0x469348, leaf, -s, .65)
      for (let j = 0; j < 7; j++) {
        const h = 5 + 7.95 * Math.sqrt(1 - (j/7)**2)
        moving.box(0x275d3b, [.16, h, .86], [side*x*j/7, h/2, -s])
      }
      const at: Point = [side*x*.48, 6, .55-s]
      moving.ovalAt(gold, at, 1.79, 1.79, .16, 14)
      moving.ring(wood, at, 1.8, 1.8, .25, tau)
      moving.box(wood, [.19, 3.6, .19], [at[0], 6, .76-s])
      moving.box(wood, [3.6, .19, .19], [at[0], 6, .76-s])
      moving.ovalAt(brass, [side*1.3, 2.2, .58-s], .47)
    })
  }
  if (!s) {
    fixed.bar(wood, .33, [0, 15, 0], [0, 15, 2.6], 6)
    fixed.ring(brass, [0, 15, 2.6], 2, 2, .21, tau)
    star(fixed, [0, 15, 2.85], 2.4, gold)
  }
}

function elfHill(kit: Kit) {
  const {fixed, moving, span} = kit
  const edge = kit.edge + .85 // Leave room for the crystals' inward lean.
  // Two nested skins: a turf roof over a vault of midnight basalt.
  const vault = (u: number, outer: boolean): Point[] => {
    const lip = Math.min(1, 8*u, 8*(1-u)), w = edge + 1.4 + (outer ? 11 : 0)
    const points: Point[] = [[w, -6, -span*u]]
    for (let j = 0; j <= 16; j++) {
      const a = j*PI/16
      points.push([w*cos(a), 4.8 + sin(a) * (outer ? 14 + 5*lip : 9 + lip * sin(j*4+u*32)), -span*u])
    }
    points.push([-w, -6, -span*u])
    return points
  }
  for (let i = 0; i < 32; i++) {
    for (const outer of [true, false]) fixed.silk(outer ? (i%2 ? 0x629542 : 0x729f47) : (i%2 ? 0x292c54 : 0x202344),
      [vault(i/32, outer), vault((i+1)/32, outer)])
  }
  for (const u of [0, 1]) {
    fixed.silk(0x548333, [vault(u, false), vault(u, true)])
    doors({...kit,edge}, u*span)
    for (let j = 0; j < 19; j++) {
      const a = (j+1)*PI/20
      fixed.ovalAt(j%3 ? 0x659e44 : 0x86bb4b,
        [(edge+9)*cos(a), 4+12.6*sin(a), -u*span], 2.5, 1.9+.68*sin(4*j), 2.3, 7)
    }
    for (const side of sides) for (let i = 0; i < 6; i++) {
      const x = side*(edge + 3 + i*1.8)
      fixed.ovalAt(i%2 ? 0x478b49 : 0x79af50, [x, 0, -u*span], 2.7, 9-i, 3.5)
    }
  }
  for (let i = 0; i < 16; i++) {
    const s = span*(i+.5)/16
    for (const side of sides) {
      // Houses cling to each wall on offset shelves. Round-topped
      // windows are small beside the road-sized door at either end.
      const x = side*(edge+.23)
      for (let j = 0; j < 3; j++) {
        const z = -s + 4*(j-1), h = 3.5 + 1.7*sin(j*3+i*5+side)
        fixed.box(j%2 ? 0x563a60 : 0x24456a, [1.75, h+2, 3.6], [x, h/2-1, z])
        fixed.add(0x346d65, new T.ConeGeometry(2.8, 2.7, 5).scale(.53, 1, 1).translate(x, h+1.3, z))
        moving.move([x, h, z], (p, v) => {
          const beat = v.second ? sin(4*v.time - j*2 - i)**4 : 0
          p.light.setScalar(2.2 + 3*v.wave(s) + 2.5*beat)
        }, () => {
          for (const a of sides) for (const b of sides)
            moving.box(j%2 ? 0xffb741 : 0xffdb76, [.15, .72, .59], [x-side*.9, h-1+a*.57, z+b*.81])
        })
      }
      moving.move([x, 0, -s], (p, v) => {
        p.light.setScalar(1.2 + 2.7*v.wave(s))
      }, () => {
        for (let j = -1; j <= 1; j++) {
          const h = j ? 4 : 7 + 1.3*cos(i*3)
          moving.add(j ? violet : ice, new T.OctahedronGeometry(1).scale(.82,h,.93)
            .rotateZ(side * (.14 + .1*j)).translate(side*(edge-.05), 1.6, 1.65*j-s))
        }
      })
    }
    for (let j = -2; j <= 2; j++) {
      const x = 3.45*j, y = 8.9 + .37*j*j + .45*sin(i+j)
      const at: Point = [x,y,-s]
      fixed.bar(brass,.029,at,[x,14,-s],4)
      moving.move(at, (p,v) => {
        p.rotation.z = .16*sin(v.time*1.6-j)
        p.light.setScalar(1.45 + 3*v.wave(s))
      }, () => star(moving, at, j ? .48 : 1.03, j ? ice : gold))
    }
  }
}

function waterfall({fixed, moving, edge, span}: Kit) {
  const bend = span * .75
  for (let i = 0; i < 22; i++) {
    const s = bend * i / 22
    for (const side of sides) {
      const x = side*(edge+1.85), y = 3.7 + (i%4)*.52
      fixed.bar(wood, .25, [x,-5,-s], [x,y+2,-s], 6)
      fixed.box(brass, [1.9,.19,.26], [x-side*.58, y+1.55, -s])
      moving.move([x,y+1.55,-s], (p,v) => {
        p.rotation.z = side*.12*sin(v.time*1.6-i)
        p.light.setScalar(1.4+5*v.wave(s))
      }, () => lantern(moving, x-side*1.15, y, s, .81, i%2 ? gold : 0xff9654))
    }
  }
  // The cut behind the falls: dark, overhanging basalt on the inside,
  // gaps between chords of water on the outside. Keep spray outboard.
  for (let i = 0; i < 23; i++) {
    const s = bend + (span-bend)*i/22
    fixed.add(i%2 ? 0x31415a : 0x293552, new T.DodecahedronGeometry(1)
      .scale(5.1, 16, 5).rotateZ(.13).translate(edge+5, 5, -s))
    fixed.add(0x344261, new T.DodecahedronGeometry(1)
      .scale(17, 6, 6.6).rotateZ(-.07).translate(2, 15.6, -s))
    fixed.bar(wood, .24, [-edge, -4, -s], [-edge, 1.5, -s], 6)
    if (i) fixed.box(brass, [.23,.21,(span-bend)/22+.08], [-edge,1.35,-s+(span-bend)/44])
    for (let j = 0; j < 3; j++) {
      const z = -s + j*1.95, x = -edge-2-.65*cos(i*2+j)
      const ribbon = (y: number, dx = 0): Point[] => [[x+dx, y, z-1.06], [x+dx+.24,y,z], [x+dx,y,z+1.06]]
      moving.move([x,0,z], (p,v) => {
        p.offset.x = .24 * sin(v.time*2 + i+j)
        p.light.setScalar((v.second ? 2.1 : 1) + .55*sin(1.8*v.time-i))
      }, () => moving.silk(sea, [ribbon(-3,.88),ribbon(3+.7*cos(i+j)),ribbon(15.3+.5*sin(i+j),-.74)],
        [0x2564bb, j%2 ? sea : ice, 0x5dd9ff]))
      moving.move([x,0,z], (p,v) => {
        p.offset.y = 12 - ((v.time*13 + i*7 + j*5.7) % 17)
        p.light.setScalar(3)
      }, () => moving.ovalAt(ice, [x+.84, 0, z], .24, 1.8+j*.73, .34, 5))
      moving.move([x,0,z], (p,v) => {
        p.offset.y = .44 * sin(3*v.time+i+j)
        p.light.setScalar(v.second ? 3 : 1.36)
      }, () => {
        moving.ovalAt(ice, [x+.4, .3, z], 1.45, 1.5+.4*cos(i+j), 2)
        if (!j) star(moving, [x+.91, 3.3, z], .59, snow)
      })
    }
  }
  // Bring the arc out in front of the basalt so all seven bands are
  // visible together from the lantern climb.
  const bow = bend-10
  for (let i = 0; i < 7; i++) {
    moving.move([0,3,-bow], (p,v) => {
      p.light.setScalar(1.65 + 1.2*v.wave(bow))
    }, () => moving.ring(rainbow[i], [0, 2.9, -bow], edge+3.6-i*.57, 10.1-i*.57, .33))
  }
  for (const side of sides) for (let j = 0; j < 7; j++) {
    const x = side*(edge+.88+j*.67)
    moving.move([x,0,-bow], (p,v) => {
      p.offset.y = .34*sin(v.time*3+j)
      p.light.setScalar(1.6)
    }, () => {
      moving.ovalAt(j%2 ? snow : ice, [x,.8,-bow], 1.36,2.2+.42*cos(j*2),2.5)
      moving.ovalAt(ice,[x,3.36+.65*sin(j),1.5-bow],.24,.44,.24,5)
    })
  }
}

function pinwheels({fixed, moving, edge, span, bend}: Kit) {
  for (let i = 0; i < 6; i++) {
    const s = i*span/5
    for (const side of sides) {
      const x = side*(edge-4), at: Point = [x, 10.7, -s]
      fixed.bar(wood, .24, [side*edge,-5,-s-.5], [side*edge,7,-s-.5])
      fixed.bar(wood, .25, [side*edge,7,-s-.5], [x,10.7,-s-.5])
      moving.move(at, (p,v) => {
        const gust = v.motion ? smooth(v.driver-s, -33, 20) : 0
        p.rotation.z = side * (v.time*.9 + gust*tau*(v.second ? 2 : 1))
      }, () => {
        for (let j = 0; j < 6; j++) {
          const tip = (a: number,r: number,z: number): Point => [x+r*cos(a),10.7+r*sin(a),z-s]
          const a = j*PI/3
          moving.silk(rainbow[(i+j)%7], [[at,tip(a,.9,.45)], [tip(a,4.5,0),tip(a+.8,3.9,.68)]])
          moving.silk(snow, [[at,tip(a+.5,1,.3)], [tip(a+.8,3.9,.68),tip(a+1,2.8,.1)]])
        }
        moving.ovalAt(gold, at, .8)
      })
    }
    if (i === 5) break
    const gap = span/5
    // Bunting closes the roof: across each pair, along each side and
    // crossing over the middle to the next pair.
    const hub = (side: number, s: number): Point => [side*(edge-4), 10.7, -s-1.1]
    bunting(fixed, hub(-1,s), hub(1,s), 2.2, 9, snow, i)
    for (const side of sides) {
      bunting(fixed, hub(side,s), hub(side,s+gap), 2.6, 12, snow, i+side+1)
      bunting(fixed, hub(side,s), hub(-side,s+gap), 1.4, 14, snow, i+3, .8)
      // Small pinwheels on posts in the gaps.
      for (const u of [1/3, 2/3]) {
        const at: Point = [side*(edge+.6), 7, -s-u*gap], k = i*2+(u > .5 ? 1 : 0)
        fixed.bar(wood, .14, [at[0],-4,at[2]-.3], [at[0],7,at[2]-.3], 5)
        moving.move(at, (p,v) => { p.rotation.z = -side*(v.time*2.6 + k) }, () => {
          for (let j = 0; j < 6; j++) {
            const tip = (a: number, r: number, z: number): Point => [at[0]+r*cos(a), 7+r*sin(a), at[2]+z]
            const a = j*PI/3
            moving.silk(rainbow[(k+j)%7], [[at, tip(a,.4,.2)], [tip(a,1.7,0), tip(a+.8,1.4,.3)]])
          }
          moving.ovalAt(gold, at, .32, .32, .32, 6)
        })
      }
    }
    // Petals the size of a door stream down the middle on the boost wind.
    const k = bend(s, gap)
    for (let j = 0; j < 16; j++) {
      const at: Point = [((j*5)%9 - 4)*.9, 7.1 + (j%3)*.95, -s]
      moving.move(at, (p,v) => {
        carry(p, (v.time*13 + j*gap/16) % gap, k)
        p.rotation.z += v.time*2.4 + j
      }, () => moving.ovalAt(rainbow[(i+j)%7], at, 2, .7, .12, 6))
    }
  }
}

function wave({fixed, moving, span, edge: post}: Kit) {
  const edge = post + 1.25 // The fish swim on the inside of the silk.
  for (let i = 0; i < 15; i++) arch(fixed, i*span/14, edge, 0x23699e, .19, 7)
  for (let i = 0; i < 64; i++) {
    const s = span*i/64
    const crest = (t: number): Point[] => {
      const a = .42*sin(t*.23), z = -t*span/64
      const points: Point[] = [[-edge,-2,z],[-edge,4,z]]
      for (let k = 0; k <= 10; k++) {
        const b = PI-k*(2.6+a)/10
        points.push([edge*cos(b), 5 + 6.9*sin(b), z])
      }
      return points
    }
    moving.move([0,5,-s], (p,v) => {
      const wash = v.wave(s, 22)
      p.offset.y = .33*cos(v.time*2-i*.4) + .72*wash
      p.light.setScalar(.85 + wash*1.7)
    }, () => {
      moving.silk(sea, [crest(i), crest(i+1)], [pine, blue, blue, sea, ice, sea, blue, blue, sea, sea, ice, ice, snow])
      const lip = crest(i)[12]
      moving.ovalAt(ice, lip, .94, .84, 3.8)
      if (!(i%3)) moving.ovalAt(snow, [lip[0]-.6,lip[1]-.72,lip[2]], .64)
    })
    // Lap two: big golden fish leap through the crest, above the corridor.
    if (!(i%4)) {
      const x = -edge*.9 + 1.7, y = 8.1, at: Point = [x, y, -s]
      moving.move(at, (p,v) => {
        p.size.setScalar(v.second ? 1 : 0)
        p.offset.y = .7*sin(i+v.time*1.6)
        p.rotation.y = .3*sin(v.time*2+i)
      }, () => {
        moving.ovalAt(gold, at, 1.5, 2.3, 5, 10)
        moving.silk(coral, [[[x,y-.5,-s+4.6],[x,y+.5,-s+4.6]], [[x,y-2.4,-s+7.4],[x,y+2.4,-s+7.4]]])
        moving.ovalAt(snow, [x+1.2,y+.7,-s-2.9], .55, .55, .55, 8)
        moving.ovalAt(ink, [x+1.55,y+.75,-s-3], .3, .3, .3, 6)
      })
    }
  }
}

function trolls({fixed, moving, edge, span}: Kit) {
  for (let i = 0; i < 10; i++) for (const side of sides) {
    const s = span*i/10 + (side+1)*3
    const x = side*(edge+3.1), moss = i%2 ? 0x5c893d : 0x467547
    fixed.add(0x565273, new T.DodecahedronGeometry(1).scale(5,11.4,7)
      .rotateZ(side*.16).translate(x+side*1.55, 5.6,-s))
    fixed.ovalAt(moss, [x,14,-s], 6,3.4,7.4)
    fixed.ovalAt(0x514961, [x-side*4,15,-s], 6.3,3.6,5.8)
    if (i%2 === 0) {
      fixed.ovalAt(0x807480, [x,7.4,6-s], 1.47,1.1,1.8)
      for (const b of sides) {
        const at: Point = [x+b*1.74,9.5,5.84-s]
        fixed.ovalAt(moss, [at[0],10.85,at[2]], 1.8,.59,.9)
        moving.move(at, (p,v) => {
          p.size.y = b === side ? 1 : .12 + .88*v.near(s,36,6,30)
        }, () => {
          moving.ovalAt(snow, at, 1.2,1.14,.8)
          moving.ovalAt(ink, [at[0]-side*.31,9.4,at[2]+.71], .57)
        })
      }
      moving.move([x,5.1,6-s], (p,v) => {
        p.size.y = .18 + .82*v.near(s,18,0,22)
      }, () => {
        moving.ovalAt(ink, [x,5.1,6.2-s], 1.76,1.89,1)
        moving.ovalAt(rose, [x,4.1,6.91-s], 1,.69,.32)
      })
    }
    moving.move([side*edge, 2, -s], (p,v) => {
      p.light.setScalar(1+6*v.wave(s))
    }, () => {
      for (let j = 0; j < 4; j++) moving.ovalAt(mint, [side*edge, 2+.48*cos(j+i), -s-j*3], .36)
    })
    for (let j = 0; j < 4; j++) {
      const at: Point = [side*(edge+.48),10,-s-j*1.3]
      moving.move(at, (p,v) => {
        p.offset.y = -11*((v.time*.69 + j*.21 + i*.3)%1)**2
        p.rotation.x = v.time*2.8
      }, () => moving.add(0xb2a7a5, new T.OctahedronGeometry(.28).translate(...at)))
    }
  }
}

// Painted wooden Masseys, parked outside the stacks. Empty steel cabs.
function parade(p: Canvas, x: number, z: number) {
  const red = 0xd51c29, steel = 0x85969e
  p.box(red, [2.5,1.7,6], [x,2,z])
  p.box(ink, [2,1.2,.16], [x,2,z+3])
  p.box(red, [3.1,.27,3], [x,5.5,z-1.3])
  for (const a of sides) {
    p.box(steel, [2.5,.17,.17], [x,5.26,z-1.3+a*1.21])
    p.box(steel, [.17,.17,2.42], [x+a*1.24,5.26,z-1.3])
    p.ovalAt(snow, [x+a*.79,2.25,z+3.16], .29)
    for (const b of sides) {
      p.box(steel, [.17,2.7,.17], [x+a*1.24,4.18,z-1.3+b*1.21])
      const r = b>0 ? .92 : 1.55
      p.bar(ink, r, [x+a*1.05,r,z+b*2.04], [x+a*2,r,z+b*2.04], 12)
      p.bar(red, r*.57, [x+a*2,r,z+b*2.04], [x+a*2.1,r,z+b*2.04], 10)
    }
  }
}

// A spoked wagon wheel standing beside the bed, turning about its axle.
function wagonWheel(p: Canvas, at: Point, r: number) {
  const [x, y, z] = at
  p.add(0x6e3f1c, new T.TorusGeometry(r, .4, 6, 22).rotateY(PI/2).translate(x, y, z))
  p.add(gold, new T.TorusGeometry(r - .5, .14, 4, 22).rotateY(PI/2).translate(x, y, z))
  for (let k = 0; k < 10; k++) p.bar(coral, .2, at, [x, y + (r - .3)*sin(k*PI/5), z + (r - .3)*cos(k*PI/5)], 5)
  p.ovalAt(brass, at, .75, .75, .75, 8)
}

// Heyvagninn's wagon: wheels outside the sideboards, shafts reaching
// forward from the bed and hay ladders at both ends of the load.
function wagon({fixed, moving, edge, span}: Kit) {
  const board = edge + 4.75, r = 3.8
  for (const side of sides) {
    for (const s of [7, span / 2, span - 7]) {
      const at: Point = [side*(board + 1), r, -s]
      fixed.bar(ink, .3, [side*board, r, -s], [side*(board + 1.6), r, -s], 6)
      moving.move(at, (p, v) => { p.rotation.x = v.time * .45 }, () => wagonWheel(moving, at, r))
    }
    // Shafts run forward towards the approaching cars, well off the road.
    fixed.bar(wood, .3, [side*board, 1.6, 0], [side*(edge + 1.8), .9, 14], 7)
    fixed.ovalAt(brass, [side*(edge + 1.8), .9, 14.1], .4, .4, .4, 6)
    for (const s of [-.6, span + .6]) {
      fixed.bar(wood, .3, [side*board, 1, -s], [side*board, 17, -s], 6)
    }
  }
  for (const s of [-.6, span + .6]) for (const y of [13.6, 15.2, 16.8])
    fixed.bar(wood, .22, [-board, y, -s], [board, y, -s], 6)
}

function bales({fixed, moving, edge, span}: Kit, hay: boolean) {
  const n = hay ? 10 : 13
  for (let i = 0; i < n; i++) {
    const s = span*(i+.5)/n, depth = span/n
    const wool = hay ? (i%2 ? 0xe7ac38 : 0xffcc50) : (i%2 ? 0xf9edcd : 0xfffcee)
    for (const side of sides) {
      const x = side*(edge+1.9)
      if (hay || i%3) fixed.box(wood, [4.8,1.1,depth], [x,1,-s])
      if (!hay && !(i%3)) parade(fixed, x, depth*.31-s)
      for (let j = hay || i%3 ? 0 : 2; j < 3; j++) {
        const y = 3.1+j*3.1
        fixed.ovalAt(wool, [x,y,-s], 2.5,2.3,depth*.45)
        fixed.box(hay ? wood : pine, [4.98,.23,depth*.58], [x,y,-s])
      }
      if (hay) {
        // Red sideboards between stakes along the wagon bed.
        const board = side*(edge + 4.75)
        fixed.box(coral, [.28, 2.6, depth + .02], [board, 2.4, -s])
        fixed.box(0xa3141f, [.32, .28, depth + .02], [board, 3.75, -s])
        fixed.box(wood, [.42, 5.4, .42], [board, 2.3, -s + depth/2])
      }
    }
    moving.move([0,11,-s], (p,v) => {
      p.rotation.z = .055*sin(v.time*1.7-i)
      p.light.setScalar(.95 + v.wave(s)*.89)
    }, () => {
      for (let j = -2; j <= 2; j++) {
        const x = j*edge*.49
        moving.ovalAt(wool, [x,11.5,-s], edge*.34,2.55,depth*.61)
      }
      // The load overhangs the sideboards and rises in a heap.
      if (hay) for (const side of sides) {
        moving.ovalAt(wool, [side*(edge + 5.2),10.6,-s], 2.6,2.4,depth*.58, 8)
        moving.ovalAt(i%2 ? 0xf2bd45 : 0xe0a232, [side*edge*.45,14,-s], edge*.4,1.8,depth*.55, 8)
      }
      star(moving, [0,8.6,-s], 1.24, hay ? snow : gold)
    })
    if (hay && i === 0) wagon({fixed, moving, edge, span} as Kit)
    if (hay) for (let j = 0; j < 10; j++) {
      const x = (j%2 ? 1 : -1) * (edge + .45), z = depth*(j/10-.5)-s
      moving.move([x,9,z], (p,v) => {
        p.offset.y = -10*((v.time*.48 + j*.37 + i*.09)%1)
        p.offset.x = .39*sin(v.time*2+j)
        p.rotation.z = v.time*3+j
      }, () => moving.bar(gold,.061,[x-.44,9,z],[x+.44,9,z],4))
    }
  }
}

// A tern seen from above: swept wings and a forked tail. It hangs as a
// flag and lies on the grass as the flock's shadow.
const ternHalf: [number, number][] = [[.11,.8],[.2,.5],[1,.58],[1.78,.36],[.95,.16],[.24,0],[.15,-.42],
  [.55,-1.22],[.06,-.6]]
const ternOutline: [number, number][] = [[0,1.05], ...ternHalf, [0,-.52],
  ...ternHalf.map(([x, y]): [number, number] => [-x, y]).reverse()]
const ternAt = (x: number, y: number, size: number, flip = 1) =>
  ternOutline.map(([a, b]): [number, number] => [x + a*size, y + flip*b*size])

// A cartoon tern flying down the road: white body, black cap, coral beak,
// forked tail and two wings that beat about the body's axis.
// The wings beat sin(time * rate + phase) * amplitude about the body's axis.
function tern(p: Canvas, at: Point, size: number, pose: Animate, amplitude: number, rate: number, phase: number, pivot = at) {
  const [x, y, z] = at, k = size
  p.move(pivot, pose, () => {
    p.ovalAt(snow, at, .3*k, .3*k, .95*k, 6)
    p.ovalAt(ink, [x, y+.12*k, z-.72*k], .25*k, .21*k, .32*k, 5)
    p.bar(coral, .09*k, [x, y+.04*k, z-1.02*k], [x, y-.02*k, z-1.55*k], 4, .015*k)
    p.silk(snow, [[[x-.06*k,y,z+.75*k],[x+.06*k,y,z+.75*k]], [[x-.45*k,y+.05*k,z+1.6*k],[x+.45*k,y+.05*k,z+1.6*k]]])
  })
  for (const side of sides) p.move(pivot, (q, v) => {
    pose(q, v)
    if (q.size.x) q.rotation.z += side * amplitude * sin(v.time * rate + phase)
  }, () => p.silk(snow, [
    [[x+side*.22*k,y,z-.45*k],[x+side*.22*k,y,z+.35*k]],
    [[x+side*1.2*k,y+.18*k,z-.32*k],[x+side*1.25*k,y+.2*k,z+.42*k]],
    [[x+side*2.3*k,y+.08*k,z+.2*k],[x+side*2.35*k,y+.06*k,z+.45*k]],
  ], [0x8fb4d6, snow]))
}

// Kríugerið. One flock per stretch of the meadow. Ahead of the viewed car
// each flock hovers on its own stretch; while the car crosses it, the flock
// flies along with it, and it hands over to the next flock, laid out the
// same way, as the car leaves. Lap two doubles the flock into a wall of
// wings. Stars fall ahead of the racers and lie on the centre line.
function ternRun({fixed, moving, edge, half, reach, span, bend}: Kit) {
  const flocks = 9, stretch = (span - 42) / flocks, size = 1.1, low = 8
  for (let f = 0; f < flocks; f++) {
    const s0 = f * stretch
    for (const side of sides) for (let j = 0; j < 13; j++) {
      const wall = j >= low, w = j - low
      // Wing tips stay outside the verge at full spread.
      const x = side * (reach + 2.35*size + .5 + (wall ? w%3*1.7 + .4 : j%3*1.45 + (j%2)*.6))
      const y = wall ? 5.7 + w%2*1.7 + w*.25 : 2.3 + (j%3)*.9
      const ahead = 3 + (wall ? w*7 + 2 : j*4.6)
      const at: Point = [x, y, -s0 - ahead], k = side*f + j, kz = bend(s0 + ahead, stretch)
      // A folded-away tern holds still so its cut skips the vertex work.
      const pose: Animate = (p, v) => {
        if ((v.motion && v.driver > s0 + stretch) || (wall && !v.second)) return void p.size.setScalar(0)
        carry(p, v.motion ? T.MathUtils.clamp(v.driver - s0, 0, stretch) : 0, kz)
        p.offset.y += .45 * sin(v.time * 2.1 + k)
        p.rotation.z = .12 * sin(v.time * 1.3 + k) * side
      }
      tern(moving, at, size, pose, .5, 7, k * 1.7)
      // The flock's shadow skims the road's edge and marks the boost lane;
      // it widens on lap two.
      if (!wall && j % 2 === 0) {
        const shade: Point = [side * (half - 1.1 + (j%3)*.5), .06, -s0 - ahead]
        moving.move(shade, (p, v) => {
          if (v.motion && v.driver > s0 + stretch) return void p.size.setScalar(0)
          if (v.second) p.size.set(1.5, 1, 1.3)
          carry(p, v.motion ? T.MathUtils.clamp(v.driver - s0, 0, stretch) : 0, kz)
        }, () => moving.lay(0x2d3438, ternAt(0, 0, 1.3), shade))
      }
    }
  }
  // Stars drop from the flock ahead of every racer and lie flat on the
  // centre line; the viewed car picks them up.
  const drops = Array.from({length: 24}, (_, i) => 14 + i * (span - 24) / 23), falls = new Float64Array(24)
  moving.move([0, 0, 0], (_p, v) => v.nearAll(falls, drops, 25, 400, 35), () => {})
  for (let i = 0; i < 24; i++) {
    const s = drops[i], at: Point = [0, 8.5, -s]
    moving.move(at, (p, v) => {
      // Each star appears under the flock 60 m ahead of a racer and drops.
      const fall = falls[i]
      if (fall === 0) return void p.size.setScalar(0)
      p.offset.y = -8.42 * fall
      p.rotation.x = -PI/2 * fall
      p.rotation.y = (1 - fall) * v.time * 4
      // The viewed car picks it up.
      const taken = v.motion ? Math.min(1, Math.max(0, (v.driver - s) / 3)) : 0
      p.size.setScalar(1 - taken * taken * (3 - 2 * taken))
      p.light.setScalar(1.6 + 2.5 * fall)
    }, () => star(moving, at, 1.05, gold))
  }
  // The gate: two masts and a beam hung with tern flags, a giant tern
  // gliding over it and a swirl of terns rising above the road.
  const mast = edge + .6
  for (const side of sides) {
    fixed.bar(wood, .42, [side*mast, -3, 0], [side*mast, 12.2, 0], 7)
    fixed.ovalAt(gold, [side*mast, 12.6, 0], .7, .7, .7, 8)
  }
  fixed.bar(sea, .5, [-mast, 11.2, 0], [mast, 11.2, 0], 7)
  fixed.bar(snow, .3, [-mast, 9.6, 0], [mast, 9.6, 0], 6)
  for (let j = -2; j <= 2; j++) {
    const x = j * 4.5, top: Point = [x, 9.4, 0]
    moving.move(top, (p, v) => {
      p.rotation.x = -.9 * v.near(0, 30, 12, 30) * (.8 + .2 * sin(v.time * 3 + j))
      p.light.setScalar(1.2 + 1.5 * v.wave(0, 12))
    }, () => moving.cut(j % 2 ? [coral, gold, sea][(j + 3) % 3] : snow, ternAt(x, 9.3 - 1.05*1.85, 1.85), 0, .1))
  }
  tern(moving, [0, 15.5, 4], 3.4, (p, v) => {
    p.offset.y = .6 * sin(v.time * 1.2)
    p.rotation.z = .1 * sin(v.time * .8)
  }, .35, 2.4, 0)
  // The swirl turns about the centre line above the road, wings held.
  for (let i = 0; i < 8; i++) {
    const r = 7.5, a0 = i * PI/4, y = 13 + i * .55
    tern(moving, [r * cos(a0), y, -10 - r * sin(a0)], 1.2, (p, v) => {
      p.rotation.y = v.time * .7
      p.offset.y = .5 * sin(v.time * 1.5 + i)
    }, 0, 0, 0, [0, y, -10])
  }
}

// Kríuhliðin. Thick arches over Road 624 hung with tern flags that lift
// as the cars pass beneath.
function ternGates({fixed, moving, edge, span}: Kit) {
  const colours = [sea, coral, gold, mint]
  for (let i = 0; i < 8; i++) {
    const s = i * span / 8, hex = colours[i % 4]
    arch(fixed, s, edge, hex, .45, 6.5)
    arch(fixed, s + .9, edge - .05, snow, .2, 6.2)
    for (const side of sides) fixed.ovalAt(gold, [side*edge, 5.2, -s], .7, .7, .7, 8)
    for (let j = -2; j <= 2; j++) {
      const x = j * 2.9, y = 5 + 6.5 * Math.sqrt(1 - (x/edge)**2) - .35, top: Point = [x, y, -s - .45]
      fixed.bar(ink, .03, [x, y + .3, -s - .45], [x, y - .25, -s - .45], 3)
      moving.move(top, (p, v) => {
        p.rotation.x = -(.2 + 1.05 * v.near(s, 30, 10, 26)) * (.85 + .15 * sin(v.time * 4 + j + i))
        p.light.setScalar(1.15 + 1.6 * v.wave(s, 8))
      }, () => moving.cut(j % 2 ? hex : snow, ternAt(x, y - .05 - 1.05*1.4, 1.4), -s - .45, .1))
    }
    tern(moving, [0, 12.6, -s - .2], 1.3, (p, v) => {
      p.offset.y = .9 * v.near(s, 30, 6, 30) + .25 * sin(v.time * 2 + i)
    }, .45, 6, i)
  }
}

function balloons({fixed, moving, span, edge: post}: Kit) {
  const edge = post + 1
  for (let i = 0; i < 30; i++) {
    const s = span*i/29
    for (const side of sides) fixed.bar(brass,.08,[side*edge,-4,-s],[side*edge,4,-s],4)
    moving.move([0,4,-s], (p,v) => {
      const wave = v.wave(s, 0)
      p.light.setHex(rainbow[i%7]).lerp(paintGold, wave).multiplyScalar(1.4 + wave)
      if (v.motion && v.second) p.offset.y = 20 * smooth(v.driver-s, 15, 68) * (1-v.near(s, 40, 20, 40))
    }, () => {
      for (let j = 0; j < 15; j++) {
        const a = PI*j/14
        const x = edge*cos(a), y = 4 + 7.6*sin(a)
        moving.ovalAt(j%2 ? snow : 0xffdbdd, [x,y,-s], 1.36,1.54,1.33,6)
        moving.bar(snow,.06,[x,y-1,-s],[x-.14,y-2,-s],3)
      }
    })
  }
}
const paintGold = new T.Color(gold)

// Seven-segment strokes: top, upper right, lower right, bottom, lower left,
// upper left, middle.
const segments = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg']

// Paint a runway number on the deck, read from the approach: the top of
// each figure points down the road.
function runwayNumber(p: Canvas, heading: T.Vector3, s: number) {
  const bearing = (Math.atan2(heading.x, -heading.z) * 180 / PI + 360) % 360
  const number = String(Math.round(bearing / 10) % 36 || 36).padStart(2, '0')
  const tall = 9, wide = 4.4, stroke = .9, y = .035
  for (let d = 0; d < 2; d++) {
    const cx = (d - .5) * (wide + 2.2)
    for (const segment of segments[+number[d]]) {
      const across = 'adg'.includes(segment)
      const v = segment === 'a' ? tall : segment === 'g' ? tall/2 : segment === 'd' ? 0 : 'bf'.includes(segment) ? tall*.75 : tall*.25
      const u = across ? 0 : 'bc'.includes(segment) ? wide/2 : -wide/2
      p.box(snow, across ? [wide + stroke, .02, stroke] : [stroke, .02, tall/2 + stroke], [cx + u, y, -s - v])
    }
  }
}

// Lendingarljósin. Gantries of approach lights step down towards the
// bridge over Áin and flash in sequence towards it; low rabbit lights run
// beside the road; the deck is painted like a runway threshold with its
// piano keys and number. Only the airport circuit gets fictional paving.
function landing({fixed, moving, edge, half, span, heading}: Kit) {
  const deck = span * .8, gantries = 12, mast = edge + .4
  const flash = (v: View, k: number, rows: number) => {
    const beat = v.time * 1.4 - k / rows
    return Math.max(0, 1 - (beat - Math.floor(beat)) * 5)
  }
  for (let g = 0; g < gantries; g++) {
    const s = g * (deck - 16) / (gantries - 1), h = 12.5 - 6.3 * g / (gantries - 1)
    for (const side of sides) {
      fixed.bar(ink, .32, [side*mast, -4, -s], [side*mast, h + .5, -s], 6)
      fixed.box(coral, [.9, .9, .9], [side*mast, h + .9, -s])
    }
    for (let j = 0; j < 5; j++) {
      const x0 = -mast + j * 2 * mast / 5
      fixed.box(j % 2 ? snow : coral, [2 * mast / 5, .55, .6], [x0 + mast / 5, h, -s])
    }
    moving.move([0, h, -s], (p, v) => {
      p.light.setScalar(1.1 + 7 * flash(v, g, gantries) + 1.5 * v.wave(s, 10))
    }, () => {
      for (let j = -3; j <= 3; j++) {
        const x = j * 2.6
        moving.box(ink, [.8, .4, .8], [x, h - .45, -s])
        moving.ovalAt(g === gantries - 1 ? 0x5dff8a : 0xfff1b0, [x, h - .95, -s], .52, .52, .52, 8)
      }
    })
  }
  // Rabbit lights on short posts beside the road.
  for (let i = 0; i < 34; i++) {
    const s = i * deck / 33
    for (const side of sides) {
      const x = side * (edge + .9)
      fixed.bar(ink, .1, [x, -2, -s], [x, 1, -s], 4)
      moving.move([x, 1.3, -s], (p, v) => {
        p.light.setScalar(1 + 6 * flash(v, i, 33))
      }, () => moving.ovalAt(i % 2 ? 0xfff1b0 : 0xff9d42, [x, 1.3, -s], .34, .34, .34, 6))
    }
  }
  // The painted threshold: piano keys that light under the wheels, then
  // the runway number.
  const keys = 8, pitch = 2 * (half - .8) / keys
  moving.move([0, 0, -deck + 7], (p, v) => {
    p.light.setScalar(1 + 2.2 * (1 - smooth(Math.abs(v.driver - deck + 7), 3, 14)))
  }, () => {
    for (let k = 0; k < keys; k++)
      moving.box(snow, [pitch * .62, .02, 11], [-half + .8 + (k + .5) * pitch, .035, -deck + 7.5])
  })
  runwayNumber(fixed, heading(deck + 9), deck + 4)
}

function smoke({moving, edge, span}: Kit) {
  // Twin wings, braced struts and a turning propeller above the plume.
  for (const side of sides) {
    const x = side*edge, z = -span*(side<0 ? .33 : .84), paint = side<0 ? coral : blue
    const bank: Animate = (p,v) => {
      p.offset.y = .96*sin(v.time*1.5)
      p.rotation.z = side*.4*sin(v.time+side*PI/4)
    }
    moving.move([x,21,z], bank, () => {
      moving.ovalAt(paint,[x,21,z],1.2,1.12,5)
      for (const a of sides) {
        moving.ovalAt(paint,[x,21+a*1.15,z+1],7,.29,1.75)
        moving.bar(ink,.1,[x+a*5,19.85,z+1],[x+a*5,22.15,z+1],5)
      }
      moving.ovalAt(snow,[x,21,z-4],2.74,.25,1)
      moving.ovalAt(paint,[x,22,z-4],.2,1.77,1.24)
    })
    moving.move([x,21,z+5], (p,v) => {
      bank(p,v)
      p.rotation.z += 5*v.time
    }, () => moving.ovalAt(gold,[x,21,z+5],.21,2.4,.25))
  }
  for (let i = 0; i < 7; i++) {
    const s = span*i/6
    // Five rings the first time through. The two extra rings and the
    // heart are prebuilt, with hidden vertices collapsed at the pivot.
    const bonus = i===1 || i===5
    for (const heart of i===6 ? [true,false] : [false]) {
      moving.move([0,4,-s], (p,v) => {
        if ((bonus && !v.second) || (i===6 && heart!==v.second)) p.size.setScalar(0)
        else {
          const f = v.near(s,4,10,16)
          p.size.setScalar(1 + .17*f)
          p.rotation.z = heart ? 0 : .08*sin(v.time+i)
          p.light.lerp(v.paint, f*.84).multiplyScalar(1 + f)
        }
      }, () => {
        for (let j = 0; j < 28; j++) {
          const a = tau*j/28, r = edge+2
          const x = heart ? 1.27*r*sin(a)**3 : r*cos(a)
          const y = heart ? 4 + r*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))/15 : 4+r*sin(a)
          const size = 1.65+.36*sin(j*7)
          moving.ovalAt(j%2 ? snow : 0xd3edff, [x,y,-s], size,size,1.66,6)
        }
      })
    }
  }
}

// Pennants hung on a sagging line from a to b, n of them.
function bunting(p: Canvas, a: Point, b: Point, drop: number, n: number, rope = snow, first = 0, size = .9) {
  const at = (t: number): Point => [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t - drop*sin(PI*t), a[2] + (b[2]-a[2])*t]
  const links = n > 6 ? 4 : 2
  for (let k = 0; k < links; k++) p.bar(rope, .045, at(k/links), at((k+1)/links), 3)
  for (let k = 0; k < n; k++) {
    const l = at((k + .15) / n), r = at((k + .85) / n), m = at((k + .5) / n)
    p.silk(rainbow[(first + k) % 7], [[l, r], [[m[0], m[1] - size, m[2]], [m[0], m[1] - size, m[2]]]])
  }
}

// A glass fishing float in its rope net.
function float(p: Canvas, at: Point, r: number, hex: number) {
  p.ovalAt(hex, at, r, r, r, 6)
  p.add(0x6b5a3e, new T.TorusGeometry(r * 1.02, r * .08, 3, 6).rotateX(PI/2).translate(...at))
}

const bark = [0xbf9058, 0x966436, 0xd8b98a, 0xa47a4c]
const glass = [0x37c2a8, 0x2e8fd8, 0x7fe3b4, 0x1f8a74]

// Rekaviðarfjaran. A gateway of stacked driftwood, a driftwood tripod and
// flag at each of the three kickers, bunting and glass floats between, and
// a sheet of surf on the sea side that races the viewed car. Lap two brings
// the tide in. The strand and the base road stay as they are.
function beach({fixed, moving, edge, span}: Kit) {
  // Log cribs either side of the gateway carry a crooked beam over the road.
  for (const side of sides) {
    const cx = side*(edge + 2)
    for (let k = 0; k < 10; k++) {
      const y = .3 + k*.68, hex = bark[k % 4]
      for (const d of sides) {
        if (k % 2) fixed.bar(hex, .37, [cx - 1.9, y, d*.85], [cx + 1.9, y, d*.85 + .2], 6)
        else fixed.bar(hex, .37, [cx + d*.85, y, 1.9], [cx + d*.85 - .15, y, -1.9], 6)
      }
    }
    fixed.bar(wood, .13, [cx, 6.8, 0], [cx, 12.4, 0], 5)
    moving.move([cx, 12.2, 0], (p, v) => {
      p.rotation.y = side * (.18 * sin(v.time * 2.3 + side))
    }, () => moving.silk(side < 0 ? coral : gold, [
      [[cx, 12.2, 0], [cx, 10.4, 0]],
      [[cx - side*1.9, 11.9, -.2], [cx - side*1.9, 10.6, -.2]],
      [[cx - side*3.6, 11.5, .1], [cx - side*3.6, 11, .1]],
    ]))
  }
  const beam = edge + 3.6
  fixed.bar(0xa47a4c, .55, [-beam, 7.2, 0], [beam, 7.5, 0], 8)
  fixed.bar(0xd8b98a, .38, [-beam + 1, 8.2, .2], [beam - 1.5, 7.95, .1], 7)
  bunting(fixed, [-beam + 2, 7.1, .45], [beam - 2, 7.3, .45], .6, 11)
  for (let j = -2; j <= 2; j++) {
    const x = j * 3.1, top: Point = [x, 7, -.3]
    fixed.bar(0x6b5a3e, .03, top, [x, 6.1, -.3], 3)
    moving.move(top, (p, v) => {
      p.rotation.z = .14 * sin(v.time * 1.7 + j)
      p.light.setScalar(1.1 + 1.4 * v.wave(0, 10))
    }, () => float(moving, [x, 5.55, -.3], .5, glass[(j + 2) % 4]))
  }
  // A driftwood tripod and a tall flag beside each kicker.
  for (let i = 0; i < 3; i++) {
    const s = (i + .5) * span / 3
    for (const side of sides) {
      const cx = side * (edge + 3.4), top: Point = [cx, 7.4, -s]
      for (let j = 0; j < 3; j++) {
        const a = j * tau / 3 + .4
        fixed.bar(bark[(i + j) % 4], .3, [cx + 2.2 * cos(a), -.5, -s + 2.2 * sin(a)], [cx - .3 * cos(a), 8.2, -s - .3 * sin(a)], 6)
      }
      fixed.bar(wood, .1, top, [cx, 12, -s], 5)
      moving.move([cx, 11.8, -s], (p, v) => {
        p.rotation.y = side * (.2 * sin(v.time * 2 + i) + .5 * v.near(s, 30, 10, 30))
        p.light.setScalar(1.1 + 1.8 * v.wave(s, 8))
      }, () => moving.silk(i % 2 ? gold : coral, [
        [[cx, 11.9, -s], [cx, 9.9, -s]],
        [[cx - side*2.2, 11.6, -s + .3], [cx - side*2.2, 10.2, -s + .3]],
        [[cx - side*4, 11.2, -s - .2], [cx - side*4, 10.7, -s - .2]],
      ]))
      fixed.bar(0x6b5a3e, .03, [cx, 7.2, -s], [cx, 5.8, -s], 3)
      float(fixed, [cx, 5.3, -s], .55, glass[(i + side + 2) % 4])
      // A low stack of logs at the kicker's shoulder.
      for (let j = 0; j < 5; j++) fixed.bar(bark[j % 4], .3,
        [side*edge, .1 + (j > 2 ? .55 : 0), -s + 1.6 - (j > 2 ? j - 2.5 : j) * .65], [side*(edge + 3.4), .1 + (j > 2 ? .55 : 0), -s + 1.6 - (j > 2 ? j - 2.5 : j) * .65], 6)
    }
  }
  // Bunting on driftwood posts along both shoulders, a float on each post.
  const posts = 20
  for (const side of sides) for (let i = 0; i <= posts; i++) {
    const s = 6 + i * (span - 12) / posts, x = side * (edge + .7)
    fixed.bar(bark[i % 4], .14, [x, -2, -s], [x, 4.5, -s], 4)
    if (i % 2 === 0) float(fixed, [x, 4.92, -s], .42, glass[i/2 % 4])
    if (i < posts) bunting(fixed, [x, 4.3, -s], [x, 4.3, -s - (span - 12) / posts], .75, 5, snow, i, .7)
  }
  // The wash: a sheet of foam fourteen metres wide with a rolling lip and
  // flags along its edge. Its surge runs just ahead of the viewed car.
  for (let i = 0; i < 48; i++) {
    const s = span*i/48, length = span/48 + .1
    moving.move([edge, 0, -s], (p, v) => {
      const surge = v.wave(s, 9)
      p.offset.x = v.second ? .8 - .8*surge : 2.2 - 1.6*surge
      p.offset.y = .12*sin(i*.9 - v.time*2.2) + .35*surge
      if (v.second) p.size.set(1.3, 1.35, 1)
      p.light.setScalar(1 + .9*surge)
    }, () => {
      const row = (z: number): Point[] => [[edge, .5, z], [edge + .5, .8, z], [edge + 1.3, .5, z],
        [edge + 4, .22, z], [edge + 8, .06, z], [edge + 14, -.3, z]]
      moving.silk(sea, [row(-s), row(-s - length)], [snow, snow, ice, ice, sea, blue])
      moving.ovalAt(snow, [edge + .45, .55, -s - length/2], .8, .8, length/2 + .25, 6)
      if (i % 2 === 0) {
        const z = -s - 2, x = edge + .7
        moving.bar(wood, .05, [x, .3, z], [x, 2, z], 4)
        moving.silk(i % 4 ? gold : coral, [[[x, 2, z], [x, 1.4, z]], [[x, 1.7, z + 1.1], [x, 1.7, z + 1.1]]])
      }
    })
  }
}

// The course cards' costume keys. A test checks every v5 tunnel names one.
export const tunnelCostumes: Readonly<Record<string, (kit: Kit) => void>> = {
  'northern-lights-tunnel': northernLights,
  'cod-tunnel': cod,
  'elf-hill': elfHill,
  'waterfall': waterfall,
  'pinwheel-tunnel': pinwheels,
  'wave-tunnel': wave,
  'troll-tunnel': trolls,
  'wool-tunnel': kit => bales(kit, false),
  'hay-wagon': kit => bales(kit, true),
  'tern-run': ternRun,
  'tern-gates': ternGates,
  'balloon-arches': balloons,
  'landing-lights': landing,
  'smoke-rings': smoke,
}

function tunnel(kit: Kit, costume?: string) {
  const build = costume && Object.hasOwn(tunnelCostumes, costume) ? tunnelCostumes[costume] : undefined
  if (build) return build(kit)
  for (let i = 0; i < 12; i++) {
    const s = kit.span*i/11
    arch(kit.fixed,s,kit.edge,wood)
    kit.moving.move([0,10,-s], (p,v) => { p.light.setScalar(1+4*v.wave(s)) },
      () => star(kit.moving,[0,10,-s],1.6,gold))
  }
}

export function makeDressArt(track: Track, specs: readonly PieceSpec[], ctx: ArtContext): PieceArt {
  const root = new T.Group(), pieces: {view: View, tick: Tick, group: T.Group}[] = []
  root.name = 'Festival tunnels and runs'
  const cloth = new T.MeshStandardMaterial({vertexColors: true, roughness: .74, metalness: .04})
  cloth.name = 'Festival timber and silk'
  for (const spec of specs) {
    if (spec.profile !== 'tunnel' && spec.profile !== 'run') continue
    const group = new T.Group()
    group.name = 'Dress piece · ' + spec.id
    group.userData.piece = spec.id
    const half = track.width/2
    const kit: Kit = {fixed: new Canvas(), moving: new Canvas(), edge: half + 2, half, reach: half + 1.19,
      span: spec.span, night: ctx.light === 'aurora',
      bend: (s, length) => {
        const a = track.at(spec.start + s).forward, b = track.at(spec.start + s + length).forward
        const turn = Math.atan2(b.x, -b.z) - Math.atan2(a.x, -a.z)
        return (turn - tau * Math.round(turn / tau)) / length
      },
      heading: s => track.at(spec.start + s).forward}
    if (spec.profile === 'run') beach(kit)
    else tunnel(kit,spec.costume)
    kit.fixed.hang(group,cloth,track,spec,'Festival frame')
    const tick = kit.moving.hang(group,cloth,track,spec,'Festival lights and silk')!
    const view = new View(track.length,spec.start)
    view.sample()
    tick(view)
    pieces.push({view,tick,group})
    root.add(group)
    // The director owns the group's visibility (src/set-piece-director.ts)
    // and sets it after this kit's update in the same frame. A hidden piece
    // skips its tick; the frame it reappears, it catches up with the view
    // sampled for that frame before anything draws it.
    let shown = true
    Object.defineProperty(group, 'visible', {
      get: () => shown,
      set(value: boolean) {
        const appearing = value && !shown
        shown = value
        if (appearing) tick(view)
      },
    })
  }
  function sample(scene?: SceneState, motion = false, all = false) {
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]
      piece.view.sample(scene,motion)
      if (all || piece.group.visible) piece.tick(piece.view)
    }
  }
  return {root, update(_dt,scene,motion) { sample(scene,motion) }, reset() { sample(undefined,false,true) }}
}

export function makeTunnelArt(track: Track, spec: PieceSpec, ctx: ArtContext): PieceArt {
  if (spec.profile !== 'tunnel') throw new Error(spec.id + ': expected tunnel profile')
  return makeDressArt(track,[spec],ctx)
}

export function makeRunArt(track: Track, spec: PieceSpec, ctx: ArtContext): PieceArt {
  if (spec.profile !== 'run') throw new Error(spec.id + ': expected run profile')
  return makeDressArt(track,[spec],ctx)
}
