import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import {
  spitfireSpec, gearPoint, gearTransform, level, threePoint, deg, type Vec,
} from '../src/spitfire-spec'

const json = JSON.parse(readFileSync(new URL('../design/spitfire-spec.json', import.meta.url), 'utf8'))
const close = (a: ArrayLike<number>, b: ArrayLike<number>, tolerance: number, what: string) => {
  assert.equal(a.length, b.length, what)
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) <= tolerance, what + ': ' + Array.from(a) + ' vs ' + Array.from(b))
}
const mirror = (p: ArrayLike<number>): Vec => [-p[0], p[1], p[2]]
const xyz = (v: T.Vector3) => v.toArray()

// The spec file carries prose beside the numbers. Keep what the code reads:
// numbers, flags, colours, ids and the shown names.
const names = new Set(['display_is', 'display_en', 'root_name', 'root_section', 'tip_section', 'name'])
function data(v: unknown, key = ''): unknown {
  if (typeof v === 'number' || typeof v === 'boolean') return v
  if (typeof v === 'string') return names.has(key) || (!/\s/.test(v) && v.length <= 40) ? v : undefined
  if (Array.isArray(v)) {
    const a = v.map(x => data(x, key)).filter(x => x !== undefined)
    return a.length ? a : undefined
  }
  if (v && typeof v === 'object') {
    const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, data(x, k)]).filter(([, x]) => x !== undefined))
    return Object.keys(o).length ? o : undefined
  }
}

test('the TypeScript spec equals the JSON spec, lead ruling included', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(spitfireSpec)), data(json))
  assert.equal(spitfireSpec.spec_version, 2)
  // About 7 percent over true size; 1.08 is what the crew clearance test needed.
  assert.equal(spitfireSpec.lead_ruling.airframe_scale, 1.08)
  assert.equal(spitfireSpec.crew.seat_group_scale, 1)
})

test('every hook converts between the D-frame, the level frame and the three-point frame', () => {
  for (const [name, hook] of Object.entries(spitfireSpec.hooks)) {
    close(level(hook.d_frame), hook.level_frame, .001, name + ' level')
    close(threePoint(hook.d_frame), hook.three_point_frame, .003, name + ' three-point')
  }
  // The tailwheel touches the runway in the three-point attitude.
  assert.ok(Math.abs(threePoint([0, -.535, 6.12])[1]) < .003)
})

const {gear, gear_retraction: retraction} = spitfireSpec
const axle = gear.axle as Vec
const travels = [0, .25, .5, .75, 1]

test('the starboard leg retracts by one rotation about one axis into the wing', () => {
  close(xyz(gearPoint(1, 0, axle)), axle, 1e-9, 'down')
  close(xyz(gearPoint(1, 1, axle)), retraction.starboard.wheel_centre_retracted, .003, 'wheel centre retracted')
  // The axle starts across the aeroplane and ends close to vertical, so the wheel lies flat.
  const {rotation} = gearTransform(1, 1)
  close(xyz(new T.Vector3(1, 0, 0).applyQuaternion(rotation)), retraction.starboard.axle_direction_retracted, .003, 'axle')
  // The leg keeps its length: a rotation, no stretch.
  const pivot = new T.Vector3(...gear.pivot)
  for (const t of travels) assert.ok(Math.abs(gearPoint(1, t, axle).distanceTo(pivot) - gear.leg_length) < 1e-3)
})

test('the port undercarriage is the mirror of the whole starboard transform', () => {
  const {wheel_diameter: d, wheel_width: w} = gear
  // Points of the starboard wheel and leg: the axle, the tyre's outer and
  // inner faces, its front, back, top and bottom, and the middle of the leg.
  const probes: Vec[] = [axle, [axle[0] + w / 2, axle[1], 0], [axle[0] - w / 2, axle[1], 0],
    [axle[0], axle[1] + d / 2, 0], [axle[0], axle[1] - d / 2, 0], [axle[0], axle[1], d / 2], [axle[0], axle[1], -d / 2],
    [(gear.pivot[0] + axle[0]) / 2, (gear.pivot[1] + axle[1]) / 2, (gear.pivot[2] + axle[2]) / 2]]
  for (const t of travels) for (const p of probes) {
    close(xyz(gearPoint(-1, t, mirror(p))), mirror(xyz(gearPoint(1, t, p))), 1e-9, 'port at ' + t)
  }
  close(xyz(gearPoint(-1, 1, mirror(axle))), retraction.port.wheel_centre_retracted, .003, 'port wheel retracted')
  // Mirroring the axis but not the angle would put the port wheel across the centreline.
  const pivot = new T.Vector3(...retraction.port.pivot)
  const axis = new T.Vector3(...retraction.port.axis).normalize()
  const wrong = new T.Vector3(...mirror(axle)).sub(pivot).applyAxisAngle(axis, deg(retraction.starboard.angle_deg)).add(pivot)
  close(xyz(wrong), retraction.wrong_port_for_the_test.lands_at, .003, 'the wrong transform')
  assert.ok(gearPoint(-1, 1, mirror(axle)).distanceTo(wrong) > 1.5)
})

test('no part of either leg crosses the centreline during the travel', () => {
  for (let i = 0; i <= 40; i++) for (const side of [1, -1] as const) {
    const t = i / 40
    for (const p of [axle, [axle[0] + gear.wheel_width / 2, axle[1], 0], [axle[0] - gear.wheel_width / 2, axle[1], 0],
      [axle[0], axle[1] + gear.wheel_diameter / 2, 0], [axle[0], axle[1] - gear.wheel_diameter / 2, 0]] as Vec[]) {
      const point = gearPoint(side, t, side > 0 ? p : mirror(p))
      assert.ok(point.x * side > .3, 'leg crosses toward the centreline at ' + t)
    }
  }
})

// ---------- geometry (commit 2) ----------
import { activateGraphics } from '../src/graphics'
import { spitfireAirframe, airframePatches, shells, shellPoint } from '../src/spitfire-airframe'
import { FlightCraft } from '../src/flight-craft'
import { aviator } from '../src/flight-craft-detail'
import { headCentres } from '../src/spitfire-craft'
import { aboutAxle, airframeScale, levelLift } from '../src/spitfire-spec'
import { wingSurface, wingSkinY, fuselagePoint, tailplanePoint, finPoint, finEdges, finSpan, tailplaneEdges, type Patch } from '../src/spitfire-loft'

const k = airframeScale
const tiers = ['high', 'medium', 'low'] as const
function built(tier: typeof tiers[number]) {
  const root = new T.Group()
  const parts = spitfireAirframe(root, tier)
  root.updateMatrixWorld(true)
  return {root, parts}
}
function meshes(root: T.Object3D) {
  const list: T.Mesh[] = []
  root.traverse(o => { if (o instanceof T.Mesh) list.push(o) })
  return list
}
const triangles = (m: T.Mesh) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3

test('span, length and the three-point stance', () => {
  const {root} = built('high')
  const box = new T.Box3().setFromObject(root, true)
  assert.ok(Math.abs(box.max.x - box.min.x - spitfireSpec.key_dims.span_m * k) < .03 * k, 'span ' + (box.max.x - box.min.x))
  // Spinner tip to the rudder's trailing edge.
  const length = box.max.z - box.min.z
  assert.ok(Math.abs(length - spitfireSpec.key_dims.length_m * k) < .04 * k, 'length ' + length)
  // At rest the aeroplane sits on three points: the lowest point is within 1 cm of the runway.
  let low = Infinity
  for (const m of meshes(root)) {
    const p = m.geometry.attributes.position, v = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).divideScalar(k)
      low = Math.min(low, aboutAxle([v.x, v.y, v.z])[1] * k)
    }
  }
  assert.ok(Math.abs(low) < .01, 'lowest point ' + low)
})

test('closed seams and no degenerate triangles', () => {
  const {fuselage, wing} = airframePatches('high')
  // The fuselage wraps: its first and last columns are the same points.
  const w = fuselage.cols + 1
  for (let j = 0; j <= fuselage.rows; j++) for (let c = 0; c < 3; c++)
    assert.ok(Math.abs(fuselage.pos[(j * w) * 3 + c] - fuselage.pos[(j * w + fuselage.cols) * 3 + c]) < 1e-6)
  // The inboard and outboard wing meet the aileron section on the same points ahead of the hinge.
  const [a, b, c] = wing.skin
  const edge = (p: Patch, row: number) => Array.from({length: p.cols + 1}, (_, i) => [0, 1, 2].map(n => p.pos[(row * (p.cols + 1) + i) * 3 + n]))
  // Distance from a point to a polyline: the neighbour's edge, as drawn.
  const near = (point: number[], list: number[][]) => {
    const p = new T.Vector3(...point), line = new T.Line3(), q = new T.Vector3()
    let best = Infinity
    for (let i = 1; i < list.length; i++) {
      line.set(new T.Vector3(...list[i - 1]), new T.Vector3(...list[i]))
      best = Math.min(best, line.closestPointToPoint(p, true, q).distanceTo(p))
    }
    return best
  }
  for (const point of edge(b, 0)) assert.ok(near(point, edge(a, a.rows)) < .006, 'inner seam at ' + point)
  for (const point of edge(b, b.rows)) assert.ok(near(point, edge(c, 0)) < .006, 'outer seam at ' + point)
  const {root} = built('high')
  for (const m of meshes(root)) {
    const p = m.geometry.attributes.position, index = m.geometry.index!
    const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3()
    for (let i = 0; i < index.count; i += 3) {
      x.fromBufferAttribute(p, index.getX(i)); y.fromBufferAttribute(p, index.getX(i + 1)); z.fromBufferAttribute(p, index.getX(i + 2))
      const area = y.sub(x).cross(z.sub(x)).length() / 2
      assert.ok(area > 1e-10, m.name + ' has a degenerate triangle at ' + i)
    }
  }
})

test('the wing-root fillet meets the wing and the fuselage within 12 degrees', () => {
  const {fillet} = airframePatches('high')
  const w = fillet.cols + 1
  const wingNormal = (x: number, z: number) => {
    // The upper skin's normal at (x, z) by finite differences of its height.
    const y = (dx: number, dz: number) => wingSkinY(x + dx, z + dz, true)
    const h = .01
    return new T.Vector3(-(y(h, 0) - y(-h, 0)) / (2 * h), 1, -(y(0, h) - y(0, -h)) / (2 * h)).normalize()
  }
  const fuselageNormal = (z: number, yAt: number) => {
    // Find the angle on the section at that height, then take the grid tangents.
    let a = Math.PI / 2
    for (let n = 0; n < 40; n++) { const p = fuselagePoint(z, a); a -= (p[1] - yAt) * .8 }
    const p0 = new T.Vector3(...fuselagePoint(z, a)), du = new T.Vector3(...fuselagePoint(z, a + .01)).sub(p0)
    const dv = new T.Vector3(...fuselagePoint(z + .01, a)).sub(p0)
    return new T.Vector3().crossVectors(du, dv).normalize().multiplyScalar(-1)
  }
  let worst = 0
  for (let j = 2; j < fillet.rows - 6; j++) {
    const at = (i: number) => new T.Vector3(fillet.pos[(j * w + i) * 3], fillet.pos[(j * w + i) * 3 + 1], fillet.pos[(j * w + i) * 3 + 2])
    const n = (i: number) => new T.Vector3(fillet.nrm[(j * w + i) * 3], fillet.nrm[(j * w + i) * 3 + 1], fillet.nrm[(j * w + i) * 3 + 2])
    const a = at(0), b = at(fillet.cols)
    if (a.z > spitfireSpec.wing.stations[0].te_z - .05) continue
    const toWing = n(0).angleTo(wingNormal(a.x, a.z)) * 180 / Math.PI
    let toBody = n(fillet.cols).angleTo(fuselageNormal(b.z, b.y)) * 180 / Math.PI
    toBody = Math.min(toBody, 180 - toBody)
    worst = Math.max(worst, toWing, toBody)
  }
  assert.ok(worst < 12, 'fillet seam ' + worst.toFixed(1) + ' degrees')
})

test('trailing edges are at least 4 mm thick so they cast shadows', () => {
  for (let eta = 0; eta <= .98; eta += .02) {
    const up = wingSurface(1, eta, 1, true), down = wingSurface(1, eta, 1, false)
    assert.ok(Math.hypot(up[1] - down[1], up[2] - down[2]) >= spitfireSpec.control_surfaces.trailing_edge_min_thickness_m, 'wing at ' + eta)
  }
  for (let x = 0; x < spitfireSpec.tailplane.half_span - .03; x += .05) {
    const te = tailplaneEdges(x)[1]
    assert.ok(tailplanePoint(x, te, true)[1] - tailplanePoint(x, te, false)[1] >= .004, 'tailplane at ' + x)
  }
  for (let y = finSpan[0] + .05; y < finSpan[1] - .03; y += .05) {
    const back = finEdges(y)[1]
    assert.ok(finPoint(y, back, 1)[0] - finPoint(y, back, -1)[0] >= .004, 'rudder at ' + y)
  }
})

test('the retracted tyre clears both wing skins by at least 1 cm and each wheel stays on its own side', () => {
  const {root, parts} = built('high')
  const clearance = spitfireSpec.gear_retraction.retracted_clearance_m.required_min
  for (const travel of [0, .25, .5, .75, 1]) {
    for (const {group, side} of parts.gear) {
      group.quaternion.copy(gearTransform(side, travel).rotation)
      root.updateMatrixWorld(true)
      group.traverse(o => {
        if (!(o instanceof T.Mesh)) return
        const p = o.geometry.attributes.position, v = new T.Vector3()
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).divideScalar(k)
          assert.ok(v.x * side > .25, o.name + ' crosses the centreline at ' + travel)
          if (travel === 1 && o.name === 'Main wheel') {
            const up = wingSurface(1, Math.abs(v.x) / spitfireSpec.wing.half_span, .4, true)
            void up
            const top = upperAt(Math.abs(v.x), v.z), bottom = lowerAt(Math.abs(v.x), v.z)
            assert.ok(v.y <= top - clearance, 'tyre through the upper skin by ' + (v.y - top + clearance))
            assert.ok(v.y >= bottom + clearance, 'tyre below the lower skin by ' + (bottom + clearance - v.y))
          }
        }
      })
    }
  }
})
const upperAt = (x: number, z: number) => wingSkinY(x, z, true)
const lowerAt = (x: number, z: number) => wingSkinY(x, z, false)

test('triangle and mesh limits at High, Medium and Low through activateGraphics', () => {
  const limits = {high: spitfireSpec.budgets.high.airframe_triangles_max, medium: spitfireSpec.budgets.medium.airframe_triangles_max,
    low: spitfireSpec.budgets.low.airframe_triangles_max}
  const meshLimit = {high: spitfireSpec.budgets.high.meshes_max_with_crew - 4, medium: spitfireSpec.budgets.high.meshes_max_with_crew - 4,
    low: spitfireSpec.budgets.low.meshes_max_with_crew - 4}
  try {
    for (const tier of tiers) {
      activateGraphics({quality: tier})
      const root = new T.Group()
      const parts = spitfireAirframe(root)
      assert.equal(parts.tier, tier)
      const list = meshes(root), count = list.reduce((s, m) => s + triangles(m), 0)
      assert.ok(count <= limits[tier], tier + ' ' + count + ' triangles')
      assert.ok(list.length <= meshLimit[tier], tier + ' ' + list.length + ' meshes')
    }
  } finally { activateGraphics({quality: 'low'}) }
})

test('build, dispose and build again give the same counts', () => {
  const first = built('high'), counts = meshes(first.root).map(triangles)
  first.parts.dispose()
  assert.equal(meshes(first.root).length, 0)
  const second = built('high')
  assert.deepEqual(meshes(second.root).map(triangles), counts)
})

// ---------- crew fit ----------
type Shell = typeof shells.front
/** Closest distance, in world metres, from any point to a hood shell slid aft by slide. */
function clearance(shell: Shell, slide: number, points: T.Vector3[]) {
  const sections = new Map<number, T.Vector2[]>()
  const section = (z: number) => {
    const key = Math.round(z * 1000)
    if (!sections.has(key)) sections.set(key, Array.from({length: 121}, (_, i) => {
      const p = shellPoint(shell, key / 1000, Math.PI * i / 120)
      return new T.Vector2(p[0], p[1])
    }))
    return sections.get(key)!
  }
  const toCurve = (curve: T.Vector2[], q: T.Vector2) => {
    let best = Infinity
    const a = new T.Vector2(), ab = new T.Vector2()
    for (let i = 1; i < curve.length; i++) {
      ab.subVectors(curve[i], curve[i - 1])
      const t = Math.max(0, Math.min(1, a.subVectors(q, curve[i - 1]).dot(ab) / ab.lengthSq()))
      best = Math.min(best, a.copy(curve[i - 1]).addScaledVector(ab, t).distanceTo(q))
    }
    return best
  }
  // The section is a super-ellipse: F < 0 inside. -F / |grad F| estimates the
  // distance near the shell, so points well inside skip the exact search.
  const C = spitfireSpec.canopy
  const F = (x: number, y: number, z: number) => {
    const base = shell.base?.(z) ?? C.sill_y, width = shell.width?.(z) ?? C.hood_half_width_at_sill
    return (Math.abs(x) / width) ** 2.6 + (Math.max(0, y - levelLift - base) / (shell.peak(z) - base)) ** 2.6 - 1
  }
  const estimate = (x: number, y: number, z: number) => {
    const h = .001, f = F(x, y, z)
    const g = Math.hypot(F(x + h, y, z) - F(x - h, y, z), F(x, y + h, z) - F(x, y - h, z), F(x, y, z + h) - F(x, y, z - h)) / (2 * h)
    return -f / g
  }
  let worst = Infinity
  for (const p of points) {
    const z = p.z - slide, q = new T.Vector2(p.x, p.y)
    if (z < shell.from - .08 || z > shell.to + .08) continue
    if (z > shell.from + .04 && z < shell.to - .04 && estimate(p.x, p.y, z) > .04) continue
    for (let dz = -.08; dz <= .08001; dz += .004) {
      if (z + dz < shell.from || z + dz > shell.to) continue
      worst = Math.min(worst, Math.hypot(dz, toCurve(section(z + dz), q)))
    }
  }
  return worst * k
}
function headPoints(root: T.Object3D, hero: string, turn: number) {
  const neck = root.getObjectByName(hero)!.getObjectByName('Pilot head')!
  neck.rotation.set(0, Math.PI + turn, 0)
  root.updateMatrixWorld(true)
  const inverse = root.getObjectByName('Airframe')!.matrixWorld.clone().invert()
  const points: T.Vector3[] = []
  neck.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const p = o.geometry.attributes.position
    for (let i = 0; i < p.count; i++) points.push(new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inverse))
  })
  return points
}

/** A hero's head box as aviator() draws it on its own, at true size. */
function trueHead(child: boolean) {
  const deck = new T.Group()
  const {neck} = aviator(deck, child, new T.MeshBasicMaterial())
  neck.rotation.set(0, Math.PI, 0)
  deck.updateMatrixWorld(true)
  return new T.Box3().setFromObject(neck, true).getSize(new T.Vector3()).multiplyScalar(spitfireSpec.crew.seat_group_scale).toArray()
}

test('the crew is true size and each head box centre sits on its seat head centre', () => {
  // The figures may be redrawn (Aron Máni was drawn older on 17 Dec): true size is what aviator() draws.
  const sizes = {joi: trueHead(false), aron: trueHead(true)}
  for (const [hero, measured] of [['joi', spitfireSpec.crew.measured_head_box_m_at_scale_1.joi], ['aron', spitfireSpec.crew.measured_head_box_m_at_scale_1.aron]] as const)
    for (let i = 0; i < 3; i++) assert.ok(sizes[hero][i] <= measured[i] + .004, hero + ' head is no larger than the spec measured: ' + sizes[hero])
  for (const pilot of ['aron', 'joi'] as const) {
    const {root} = new FlightCraft('plane', pilot, 'X')
    for (const [hero, measured] of [['Jói', sizes.joi], ['Aron Máni', sizes.aron]] as const) {
      const box = new T.Box3().setFromPoints(headPoints(root, hero, 0))
      // Measured in the airframe, so true size reads as size / airframe scale.
      close(box.getSize(new T.Vector3()).multiplyScalar(k).toArray(), measured, .004, hero + ' head size')
      const front = (pilot === 'aron') === (hero === 'Aron Máni')
      close(xyz(box.getCenter(new T.Vector3())), xyz(front ? headCentres.front : headCentres.rear), .004, hero + ' head centre')
    }
  }
})

test('both heads clear both hoods by 1 cm at five slide fractions, for both seat assignments', () => {
  const C = spitfireSpec.canopy
  for (const pilot of ['aron', 'joi'] as const) {
    const {root} = new FlightCraft('plane', pilot, 'X')
    for (const hero of ['Jói', 'Aron Máni']) for (const turn of [0, 1.2, -1.2]) {
      const points = headPoints(root, hero, turn)
      for (const f of [0, .25, .5, .75, 1]) {
        const front = clearance(shells.front, C.front_slide_m * f, points), rear = clearance(shells.rear, C.rear_slide_m * f, points)
        assert.ok(front >= .010 && rear >= .010, pilot + ' flying, ' + hero + ' turned ' + turn + ' at ' + f + ': ' + front.toFixed(3) + ' / ' + rear.toFixed(3))
      }
      for (const fixed of [shells.windscreen, shells.middle]) assert.ok(clearance(fixed, 0, points) >= .010, hero + ' against the fixed glazing')
    }
  }
})
