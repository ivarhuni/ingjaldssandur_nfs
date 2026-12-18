import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Breakables } from '../src/arena-breakables'
import { breakableKinds, kindBase } from '../src/arena-props'
import { baseTone, lintProps, tapeInk, tapeYellow } from '../src/arena-signal'
import { impacts, type Impact } from '../src/impact-events'
import {
  acrossRoad, allowedKind, corridorLint, corridorRadius, footprintDistance, kindMaterial, lintStoryPlan, storyKindExclusions,
  storyKindMaterial, storySiteExtent, toWorld, zoneClearance, type StoryBreakPlan, type StorySite, type ToyMaterial,
} from '../src/story-break-plan'
import { StoryBreakProps } from '../src/story-break-props'
import {
  StoryBreakables, bumpKeep, guidedFloor, oneHitSpeed, storyRate, type BreakMover,
} from '../src/story-breakables'

const toys: readonly ToyMaterial[] = ['snow', 'hay', 'cardboard', 'paper', 'sand', 'wood', 'ice']
const blank = () => ({ wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() })
const site = (id: string, x: number, z: number, more: Partial<StorySite> = {}): StorySite =>
  ({ id, kind: 'crate', x, z, yaw: 0, across: 3, deep: 3, levels: 1, invitedBy: 'gauja', ...more })
const one = (more: Partial<StorySite> = {}): StoryBreakPlan => ({ mission: 'test', zones: [], sites: [site('drift', 10, -5, more)] })
const vehicle = (x: number, z: number, vx: number, vz: number, guided = false): BreakMover =>
  ({ x, z, vx, vz, radius: 1.1, guided })

/** Drives straight at the site's centre from angle a, 5 m out, until a bump or a burst. */
function approach(w: StoryBreakables, a: number, speed: number) {
  const s = w.plan.sites[0]
  const v = vehicle(s.x - Math.sin(a) * 6, s.z + Math.cos(a) * 6, Math.sin(a) * speed, -Math.cos(a) * speed)
  for (let t = 0; t < 30 * storyRate; t++) {
    v.x += v.vx / storyRate; v.z += v.vz / storyRate
    const hits = w.touch(v).filter(h => h.kind !== 'wobble')
    if (hits.length) return hits
  }
  return []
}

test('every arena kind is on the Saga allow-list or excluded with its reason, and every allowed kind is a toy', () => {
  for (const kind of breakableKinds) {
    const reason = storyKindExclusions[kind]
    assert.notEqual(allowedKind(kind), reason !== undefined, kind + ' is either allowed or excluded, never both or neither')
    if (reason !== undefined) assert.ok(reason.length > 20, kind + ' names why it is excluded')
  }
  assert.deepEqual(Object.keys(storyKindExclusions), ['hoop'])
  assert.deepEqual(Object.keys(storyKindMaterial).filter(k => !breakableKinds.includes(k as never)), [], 'only arena kinds are allowed')
  for (const [kind, material] of Object.entries(storyKindMaterial)) assert.ok(toys.includes(material), kind + ' is ' + material)
  for (const kind of ['snow', 'hay', 'paper']) assert.equal(kindMaterial(kind), kind)
  assert.ok(!allowedKind('snowman') && !allowedKind('fence') && !allowedKind('sheep'))
  // An excluded kind is a lint line and the adapter refuses it.
  assert.match(lintStoryPlan(one({ kind: 'hoop' })).join(), /drift: kind hoop is not on the allow-list/)
  assert.throws(() => new StoryBreakables(one({ kind: 'hoop' })), /allow-list/)
  // Snow, hay and paper have arena units: the zone and spacing lint runs on them for real.
  assert.deepEqual(lintStoryPlan(one({ kind: 'snow' })), [])
  const near = lintStoryPlan({ mission: 'test', zones: [{ id: 'kolla', x: 50, z: 14, r: 2 }], sites: [site('a', 50, 0), site('b', 50, 4, { kind: 'hay' })] }).join()
  assert.match(near, /b: 7\.0 m from zone kolla/)
  assert.match(near, /a: 1\.4 m from b/)
  assert.match(lintStoryPlan({ mission: 'test', zones: [], sites: [site('a', 0, 0, { kind: 'paper' }), site('b', 0, 2, { kind: 'snow' })] }).join(), /a: .* m from b/)
  const plan = one({ kind: 'tyreWall' as never })
  assert.match(lintStoryPlan(plan).join(), /not on the allow-list/)
  assert.throws(() => new StoryBreakables(plan), /allow-list/)
})

test('no site stands within 12 m of a person or animal, and every site is invited and spaced', () => {
  const zone = (gap: number) => ({ id: 'kolla', x: 10 + 1.54 + 2 + gap, z: -5, r: 2 })
  assert.deepEqual(lintStoryPlan({ ...one(), zones: [zone(zoneClearance + .01)] }), [])
  assert.match(lintStoryPlan({ ...one(), zones: [zone(zoneClearance - .5)] }).join(), /from zone kolla/)
  assert.match(lintStoryPlan(one({ invitedBy: ' ' })).join(), /nobody invited it/)
  const close: StoryBreakPlan = { mission: 'test', zones: [], sites: [site('a', 0, 0), site('b', 5, 0)] }
  assert.match(lintStoryPlan(close).join(), /a: 1\.9 m from b/)
  assert.match(lintStoryPlan({ ...close, sites: [site('a', 0, 0), site('a', 50, 0)] }).join(), /duplicate id/)
})

test('inside a break corridor no solid comes near tape yellow; the breakables themselves pass', () => {
  const plan = one()
  const props = new StoryBreakProps(new StoryBreakables(plan), { textures: blank() })
  assert.deepEqual(lintProps(props.declarations()), [])
  const far = { id: 'plane', x: 10 + corridorRadius + 6, z: -5, colours: ['yellow'] }
  const blade = { id: 'blade', x: 14, z: -5, colours: [0x9aa7b4, 0x3d4650] }
  assert.deepEqual(corridorLint(plan, [far, blade], props.declarations()), [])
  const radio = { id: 'radio', x: 20, z: -5, colours: [0xffbf13] }
  const pole = { id: 'pole', x: 10, z: 20, colours: [tapeYellow] }
  assert.deepEqual(corridorLint(plan, [radio, pole]).map(p => p.split(':')[0]), ['radio', 'pole'])
  props.dispose()
})

test('three bumps clear a three-deep site above 1 m/s from any angle, at any yaw and width', () => {
  for (const yaw of [0, .7, acrossRoad(2.1)]) for (const across of [1, 3, 5]) for (const speed of [1.05, 1.6, 3, 6, 9.5]) {
    for (let deg = 0; deg < 360; deg += 15) {
      const w = new StoryBreakables(one({ yaw, across }))
      let bumps = 0
      while (!w.cleared(0) && bumps < 4) {
        const hits = approach(w, deg * Math.PI / 180, speed)
        assert.ok(hits.length, 'every approach above 1 m/s breaks something')
        assert.ok(hits.every(h => h.kind === 'bump' && h.units.length >= 1))
        bumps++
      }
      assert.ok(w.cleared(0) && bumps <= 3, [yaw, across, speed, deg, bumps].join(' '))
    }
  }
})

test('a square hit at 9.6 m/s or more bursts the site in one; slower or slanted takes a slice', () => {
  for (const yaw of [0, 1.1]) for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    // 0.2 rad off the face normal: the closing speed along the normal is what counts.
    const w = new StoryBreakables(one({ yaw, levels: 2 }))
    const speed = oneHitSpeed / Math.cos(.2) + 1e-6
    const [hit] = approach(w, a - yaw + .2, speed)
    assert.equal(hit.kind, 'burst')
    assert.equal(hit.units.length, 18)
    assert.ok(w.cleared(0))
    assert.ok(Math.abs(hit.kept - speed * .8) < 1e-9)
    const short = new StoryBreakables(one({ yaw, levels: 2 }))
    assert.equal(approach(short, a - yaw + .2, oneHitSpeed)[0].kind, 'bump', 'under 9.6 m/s along the normal')
  }
  const slow = new StoryBreakables(one())
  assert.equal(approach(slow, 0, oneHitSpeed - .1)[0].kind, 'bump')
  assert.ok(!slow.cleared(0))
  const slanted = new StoryBreakables(one())
  assert.equal(approach(slanted, Math.PI / 4, 12)[0].kind, 'bump')
  assert.ok(!slanted.cleared(0))
})

test('a graze along a face takes a slice; an end-on square hit bursts', () => {
  // Parallel to the long face of a 5 x 3 site at 10 m/s, clipping it by 0.1 m.
  const graze = new StoryBreakables(one({ across: 5 }))
  const s = graze.plan.sites[0], e = storySiteExtent(s)
  const v = vehicle(s.x - 10, s.z + e.hz + 1.0, 10, 0)
  let first
  for (let t = 0; t < 3 * storyRate && !first; t++) { v.x += v.vx / storyRate; first = graze.touch(v)[0] }
  assert.equal(first?.kind, 'bump')
  assert.ok(!graze.cleared(0) && graze.standing(0) >= 10, String(graze.standing(0)))
  // Square on the narrow end, along the site's across axis.
  for (const sign of [1, -1]) {
    const end = new StoryBreakables(one({ across: 5 }))
    const u = vehicle(s.x - sign * 8, s.z, sign * 10, 0)
    let hit
    for (let t = 0; t < 3 * storyRate && !hit; t++) { u.x += u.vx / storyRate; hit = end.touch(u).find(h => h.kind !== 'wobble') }
    assert.equal(hit?.kind, 'burst')
    assert.ok(end.cleared(0))
  }
})

test('a guided vehicle pressing on a standing site always gets through, even from rest against its face', () => {
  for (const hz of [30, 60, 120]) {
    const w = new StoryBreakables(one())
    const s = w.plan.sites[0], e = storySiteExtent(s)
    const v = vehicle(s.x, s.z + e.hz + 1.1 + .02, 0, 0, true)
    let frames = 0
    // Hold go from rest at 3 m/s², up to 8.2 m/s.
    const move = (h: number) => {
      const next = Math.min(8.2, Math.hypot(v.vx, v.vz) + 3 * h)
      v.vx = 0; v.vz = -next
      v.z += v.vz * h
    }
    while (!w.cleared(0) && frames < 4 * hz) { w.advance(1 / hz, v, move); frames++ }
    const bumps = w.hits(1).filter(h => h.kind === 'bump')
    assert.ok(w.cleared(0), hz + ' Hz: ' + w.standingCount + ' standing after ' + frames / hz + ' s')
    assert.equal(bumps.length, 3, hz + ' Hz')
    assert.ok(bumps.every(h => h.kept >= guidedFloor - 1e-9))
  }
})

test('a slow touch pushes out of the standing units only, never further than it moved plus the overlap', () => {
  const h = 1 / storyRate
  for (const gone of [0, 1, 2]) for (const x of [0, .9]) for (const speed of [.9, .5]) {
    const w = new StoryBreakables(one())
    const s = w.plan.sites[0], e = storySiteExtent(s), town = w.town
    // Clear the rows nearest the vehicle (largest local z) by hand.
    const rows = [...new Set(town.members[0].map(u => w.localUnit(u).z))].sort((a, b) => b - a).slice(0, gone)
    for (const u of town.members[0]) if (rows.includes(w.localUnit(u).z)) town.blast(0, town.units[u].x, town.units[u].z, .01, 0)
    const v = vehicle(s.x + x, s.z + e.hz + 1.2, 0, -speed)
    const before = w.standingCount
    for (let t = 0; t < 8 * storyRate; t++) {
      v.vx = 0; v.vz = -speed
      v.z += v.vz * h
      const moved = { x: v.x, z: v.z }
      let overlap = 0
      for (const u of town.members[0]) {
        if (!town.standing(u)) continue
        const l = w.localUnit(u), p = toWorld(s, l.x, l.z)
        const cx = Math.max(p.x - l.w / 2, Math.min(v.x, p.x + l.w / 2)), cz = Math.max(p.z - l.d / 2, Math.min(v.z, p.z + l.d / 2))
        overlap = Math.max(overlap, v.radius - Math.hypot(v.x - cx, v.z - cz))
      }
      w.touch(v)
      const jump = Math.hypot(v.x - moved.x, v.z - moved.z)
      assert.ok(jump <= speed * h + Math.max(0, overlap) + 1e-9, [gone, x, speed, t, jump.toFixed(3)].join(' '))
    }
    assert.equal(w.standingCount, before, 'too slow to break anything')
    assert.ok(v.z > s.z - e.hz, 'it never passes through')
  }
  // Coasting in by hand at 2 m/s: the bump leaves 0.9 m/s and the second row holds it without a jump.
  const w = new StoryBreakables(one())
  const v = vehicle(10, 1, 0, -2)
  for (let t = 0; t < 10 * storyRate; t++) {
    v.z += v.vz * h
    const z = v.z, vx = v.x
    w.touch(v)
    assert.ok(Math.hypot(v.x - vx, v.z - z) <= .05, 'tick ' + t + ': jumped ' + (v.z - z).toFixed(3))
  }
})

test('a guided vehicle never drops below 2.2 m/s inside a site; by hand a bump costs real momentum', () => {
  for (const speed of [1.2, 4, 8.2]) {
    const w = new StoryBreakables(one())
    const v = vehicle(10, 2, 0, -speed, true)
    let lowest = Infinity, bumps = 0
    for (let t = 0; t < 10 * storyRate && v.z > -12; t++) {
      // Hold go: speed climbs to 8.2 m/s at 3 m/s².
      const s = Math.hypot(v.vx, v.vz), next = Math.min(8.2, s + 3 / storyRate)
      v.vz = -next
      v.z += v.vz / storyRate
      bumps += w.touch(v).filter(h => h.kind === 'bump').length
      if (footprintDistance(w.plan.sites[0], v.x, v.z) < v.radius) lowest = Math.min(lowest, Math.hypot(v.vx, v.vz))
    }
    assert.ok(w.cleared(0))
    assert.equal(bumps, 3)
    assert.ok(lowest >= guidedFloor - 1e-9, String(lowest))
  }
  const hand = new StoryBreakables(one())
  const [hit] = approach(hand, 0, 2)
  assert.ok(Math.abs(hit.kept - 2 * bumpKeep) < 1e-9, 'below the floor by hand')
})

test('a slow touch wobbles and the vehicle leans on the site without passing through', () => {
  const w = new StoryBreakables(one())
  const v = vehicle(10, 0, 0, -.8)
  let wobbles = 0
  for (let t = 0; t < 8 * storyRate; t++) {
    v.z += v.vz / storyRate
    wobbles += w.touch(v).filter(h => h.kind === 'wobble').length
    v.vz = -.8
  }
  assert.equal(w.standingCount, 9)
  assert.ok(wobbles >= 1)
  assert.ok(footprintDistance(w.plan.sites[0], v.x, v.z) >= v.radius - 1e-9)
})

// Ported from Opus's sim-props: a plough on a fixed clock through a road of
// drifts and a box tower, sampled after exactly 2400 ticks at every rate.
function course(): StoryBreakPlan {
  const yaw = acrossRoad(0), sites: StorySite[] = []
  for (let i = 0; i < 5; i++) sites.push(site('small-' + i, ((i * 37) % 7 - 3) * .2, -12 - i * 18, { yaw, deep: 1, invitedBy: 'betty' }))
  for (let i = 0; i < 4; i++) sites.push(site('big-' + i, 0, -21 - i * 18, { yaw, invitedBy: 'betty' }))
  sites.push(site('boxes', .4, -96, { kind: 'parcel', across: 2, deep: 1, levels: 2, yaw: .3 }))
  return { mission: 'course', sites, zones: [{ id: 'family', x: 20, z: -50, r: 2 }] }
}
function drive(rate: string, guided: boolean, accel = 3) {
  const w = new StoryBreakables(course())
  const v = vehicle(0, 0, 0, -2, guided)
  let at: unknown, lowest = Infinity, frame = 0, finite = true
  const cap = guided ? 8.2 : 11.5
  const move = (h: number) => {
    if (w.tick === 2400 && !at) at = { x: v.x.toFixed(6), z: v.z.toFixed(6), v: Math.hypot(v.vx, v.vz).toFixed(6), log: w.log }
    // A grown-up by hand pushes hard between drifts.
    const s = Math.hypot(v.vx, v.vz), next = s + Math.max(-3 * h, Math.min(accel * h, cap - s))
    const steer = -v.x * .4
    v.vx = steer; v.vz = -Math.sqrt(Math.max(0, next * next - steer * steer))
    v.x += v.vx * h; v.z += v.vz * h
    finite &&= Number.isFinite(v.x + v.z + v.vx + v.vz)
    if (w.plan.sites.some(s => footprintDistance(s, v.x, v.z) < v.radius)) lowest = Math.min(lowest, Math.hypot(v.vx, v.vz))
  }
  while (!at && frame < 10000) {
    const dt = rate === 'stutter' ? [1 / 30, 1 / 144, 1 / 60, 1 / 90, .09][frame % 5] : 1 / Number(rate)
    w.advance(dt, v, move)
    frame++
  }
  assert.ok(finite)
  return { at, lowest, w }
}

test('the same break log and state at 30, 60, 120 and 144 Hz and under stutter', () => {
  const step = Breakables.prototype.step
  Breakables.prototype.step = () => { throw new Error('the Saga never restocks') }
  try {
    for (const [guided, accel] of [[true, 3], [false, 3], [false, 8]] as const) {
      const runs = ['30', '60', '120', '144', 'stutter'].map(r => drive(r, guided, accel))
      for (const r of runs) assert.deepEqual(r.at, runs[0].at)
      const { w, lowest } = runs[0]
      assert.ok(w.log.split(' ').length >= 10, w.log)
      assert.deepEqual(w.plan.sites.filter((_, i) => !w.cleared(i)).map(s => s.id), [], 'the plough clears every site')
      if (guided) assert.ok(lowest >= guidedFloor - 1e-9, String(lowest))
      if (accel > 3) assert.match(w.log, /big-\d:burst/, 'a fast square hit bursts a big drift')
    }
  } finally { Breakables.prototype.step = step }
})

test('a replay builds fresh breakables and a stall is cut, never replayed', () => {
  const a = drive('60', true).w, b = drive('60', true).w
  assert.equal(a.log, b.log)
  assert.notEqual(a.town, b.town)
  const w = new StoryBreakables(course())
  assert.equal(w.advance(5, vehicle(0, 0, 0, 0), () => {}), Math.round(.25 * storyRate))
  assert.equal(w.advance(0, vehicle(0, 0, 0, 0), () => {}), 0)
})

test('the props hide what broke, throw debris, send one impact per hit and release everything', () => {
  const world = new StoryBreakables(course())
  const props = new StoryBreakProps(world, { textures: blank(), ground: (x, z) => 3 + x * .01 + z * .001 })
  const heard: Impact[] = []
  const off = impacts.subscribe(e => heard.push({ ...e }))
  try {
    const v = vehicle(0, 0, 0, -8.2, true)
    world.advance(.25, v, h => { v.z += v.vz * h })
    props.update(.25, false)
    assert.equal(heard.length, 0)
    const silent = world.head
    for (let f = 0; f < 120; f++) {
      world.advance(1 / 60, v, h => { v.z += v.vz * h; v.vz = -8.2 })
      props.update(1 / 60)
    }
    const hits = world.hits(silent).filter(h => h.kind !== 'wobble')
    assert.ok(hits.length >= 2)
    assert.equal(heard.length, hits.length)
    assert.ok(heard.every(e => e.cause === 'break' && (e.kind === 'crash' || e.kind === 'boom') && e.intensity >= .5))
    assert.ok(props.debris.some(d => d.active + d.settled > 0))
    const mesh = props.kinds.get('crate')!.mesh, m = new T.Matrix4(), p = new T.Vector3()
    const broken = world.hits(1).flatMap(h => h.units)
    const slot = (unit: number) => world.town.units.slice(0, unit).filter(u => world.town.sites[u.site].kind === 'crate').length
    for (const unit of broken) {
      mesh.getMatrixAt(slot(unit), m)
      assert.equal(m.determinant(), 0, 'a broken unit is hidden')
    }
    const standing = world.town.members[world.site('big-3')][4]
    mesh.getMatrixAt(slot(standing), m)
    p.setFromMatrixPosition(m)
    // A standing unit sits on the graded ground under its own base, not at the site centre's height.
    const s = world.plan.sites[world.site('big-3')], u = world.localUnit(standing), w = toWorld(s, u.x, u.z)
    assert.ok(Math.abs(p.x - w.x) < 1e-3 && Math.abs(p.z - w.z) < 1e-3, [p.x - w.x, p.z - w.z].join(' '))
    assert.ok(Math.abs(p.y - (3 + w.x * .01 + w.z * .001)) < 1e-3, String(p.y - (3 + w.x * .01 + w.z * .001)))
  } finally { off() }
  const parent = new T.Group()
  parent.add(props.root)
  let released = 0
  const disposables = new Set<{ addEventListener: (k: 'dispose', f: () => void) => void }>()
  props.root.traverse(o => {
    if (o instanceof T.Mesh) { disposables.add(o.geometry); disposables.add(o.material as T.Material) }
  })
  for (const d of disposables) d.addEventListener('dispose', () => released++)
  props.dispose()
  assert.equal(released, disposables.size)
  assert.equal(props.root.parent, null)
  assert.deepEqual(props.update(.1), [])
})

test('on a 10 % grade every unit of a site sits on the ground under it', () => {
  const plan: StoryBreakPlan = { mission: 'grade', zones: [], sites: [site('drift', 4, -6, { yaw: .7, across: 5 })] }
  const world = new StoryBreakables(plan)
  const ground = (x: number, z: number) => 2 + x * .1 - z * .06
  const props = new StoryBreakProps(world, { textures: blank(), ground })
  const mesh = props.kinds.get('crate')!.mesh, m = new T.Matrix4(), p = new T.Vector3()
  let worst = 0
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    p.setFromMatrixPosition(m)
    worst = Math.max(worst, Math.abs(p.y - ground(p.x, p.z)))
  }
  assert.ok(worst < .01, 'a unit floats or sinks ' + worst.toFixed(3) + ' m')
  props.dispose()
})

test('snow, hay and paper sites wear their own face and throw their own debris', () => {
  const textures = { ...blank(), snow: new T.Texture(), hay: new T.Texture(), paper: new T.Texture() }
  const plan: StoryBreakPlan = { mission: 'y15', zones: [], sites: [
    site('drift', 0, 0, { kind: 'snow' }), site('bale', 0, -20, { kind: 'hay' }), site('banner', 0, -40, { kind: 'paper' }), site('box', 0, -60),
  ] }
  assert.deepEqual(lintStoryPlan(plan), [])
  const world = new StoryBreakables(plan)
  const props = new StoryBreakProps(world, { textures })
  for (const [kind, face] of [['snow', textures.snow], ['hay', textures.hay], ['paper', textures.paper], ['crate', textures.wood]] as const) {
    assert.equal((props.kinds.get(kind)!.mesh.material as T.MeshStandardMaterial).map, face, kind + ' wears its own face')
    const tone = baseTone[kindBase[kind]]
    assert.deepEqual(props.declarations().find(d => d.id === 'Saga · ' + kind)!.colours, [tapeYellow, tapeInk, tone.face, tone.line])
  }
  assert.deepEqual(lintProps(props.declarations()), [])
  plan.sites.forEach((s, i) => assert.deepEqual(props.debris[i].bases, [kindBase[s.kind]], s.id + ' debris'))
  // A square hit at 12 m/s bursts the drift: its pieces fly as snow.
  const v = vehicle(0, 6, 0, -12)
  world.advance(.25, v, h => { v.z += v.vz * h })
  world.advance(.25, v, h => { v.z += v.vz * h })
  assert.match(world.log, /drift:burst/)
  props.update(1 / 60, false)
  const flying = props.debris[0].root.children.find(o => o.name.endsWith('flying snow pieces')) as T.InstancedMesh
  assert.ok(props.debris[0].active > 0 && flying.count === props.debris[0].active, String(flying?.count))
  props.dispose()
})

test('debris never reaches a zone, even from a burst at 12 m', () => {
  const plan: StoryBreakPlan = { mission: 'zone', sites: [site('drift', 0, 0)], zones: [{ id: 'kolla', x: 0, z: -1.54 - zoneClearance - 2, r: 2 }] }
  assert.deepEqual(lintStoryPlan(plan), [])
  const world = new StoryBreakables(plan)
  const props = new StoryBreakProps(world, { textures: blank() })
  const v = vehicle(0, 6, 0, -12)
  world.advance(.25, v, h => { v.z += v.vz * h })
  world.advance(.25, v, h => { v.z += v.vz * h })
  assert.match(world.log, /burst/)
  const m = new T.Matrix4(), p = new T.Vector3(), zone = plan.zones[0]
  let nearest = Infinity
  for (let f = 0; f < 240; f++) {
    props.update(1 / 60, false)
    props.root.updateMatrixWorld(true)
    props.root.traverse(o => {
      if (!(o instanceof T.InstancedMesh) || o.userData.kind !== 'debris') return
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m)
        p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld)
        nearest = Math.min(nearest, Math.hypot(p.x - zone.x, p.z - zone.z) - zone.r)
      }
    })
  }
  assert.ok(nearest > 2, String(nearest))
  props.dispose()
})
