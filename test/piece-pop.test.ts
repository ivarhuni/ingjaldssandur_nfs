import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { outlineSeconds } from '../src/arena-breakables'
import { flyingTapeSeconds } from '../src/arena-signal'
import { dressKind } from '../src/piece-dress'
import { bodyHalf, declaredWidth, edgeReach, noseAhead, panelMost, pin, popBudget, popCues, popKit, popLayout, popProps, PopField,
  popSites, restSeconds, tierHeight, validatePop, type PopRacer } from '../src/piece-pop'
import { makePopArt, shardCoordinates } from '../src/piece-pop-art'
import { rawWood } from '../src/arena-signal'
import { impacts, type Impact } from '../src/impact-events'
import { validatePiece, type ArtContext, type PieceArt, type PieceSpec } from '../src/set-piece'
import { cuesOf } from '../src/set-piece-cues'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

const circuit = (id: string) => racingTracks.find(t => t.id === id)!
const samples = popKit.samples.map(({track, spec}) => ({track: circuit(track), spec}))
const sample = (style: string) => samples.find(s => s.spec.id.endsWith('sample-pop-' + style))!
const day: ArtContext = {light: 'day', winter: false, prizes: 'all'}
const spec = (change: Partial<PieceSpec> = {}): PieceSpec =>
  ({...sample('doors').spec, ...change, params: {...sample('doors').spec.params, ...change.params}})

// A scene at a race time with racers at race distances and laterals.
const scene = (time: number, racers: PopRacer[]) =>
  ({time, racers, player: racers[0]}) as unknown as Parameters<PieceArt['update']>[1]

function listen() {
  const heard: Impact[] = []
  const stop = impacts.subscribe(e => heard.push({...e}))
  return {heard, stop}
}

// Drives racers at constant speed for a while, 60 frames a second.
function drive(art: PieceArt, racers: {distance: number, lateral: number, speed: number}[], seconds: number, clock: {t: number},
               motion = true) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    clock.t += 1 / 60
    for (const r of racers) r.distance += r.speed / 60
    art.update(1 / 60, scene(clock.t, racers), motion)
  }
}

test('every style stands its taped units across the assist line, and the doors reach past both road edges', () => {
  for (const {track, spec} of samples) {
    const layout = popLayout(spec, track.width), half = track.width / 2
    assert.ok(layout.units.length, spec.id)
    // A car holding the centreline meets at least one unit.
    assert.ok(layout.units.some(u => Math.abs(u.lateral) <= u.reach + bodyHalf), spec.id)
    for (const u of layout.units) {
      assert.ok(u.at >= 0 && u.at <= spec.span, spec.id + ' ' + u.name)
      assert.ok(Math.max(u.width, u.height) >= 1, spec.id + ' ' + u.name + ' shows a metre of tape')
    }
    // Every row across the road meets a car on any line it can drive, from
    // a metre past one edge to a metre past the other, and its panels are
    // about a lane wide, so a car takes its own panel and not the row.
    layout.across.forEach((across, row) => {
      const units = layout.units.filter(u => u.row === row)
      assert.ok(units.length, spec.id + ' row ' + row)
      if (!across) return
      for (let lateral = -(half + edgeReach - bodyHalf); lateral <= half + edgeReach - bodyHalf; lateral += .1)
        assert.ok(units.some(u => Math.abs(lateral - u.lateral) <= u.reach + bodyHalf + 1e-6), spec.id + ' row ' + row + ' at ' + lateral.toFixed(1))
      for (const u of units) if (u.kind === 'leaf' || u.kind === 'tier') assert.ok(u.width <= panelMost + .06, spec.id + ' ' + u.name + ' ' + u.width)
    })
    if (layout.style === 'doors' || layout.style === 'screens') {
      // Each row of panels closes the road from edge to edge and past the
      // reach of a car's outer edge, so nobody drives round a door.
      const rows = new Map<number, number[]>()
      for (const u of layout.units.filter(u => u.kind === 'leaf')) rows.set(u.at, [...rows.get(u.at) ?? [], u.lateral - u.width / 2, u.lateral + u.width / 2])
      for (const [at, edges] of rows) {
        assert.ok(Math.min(...edges) <= -(half + edgeReach) + 1e-9 && Math.max(...edges) >= half + edgeReach - 1e-9, spec.id + ' ' + at)
      }
    }
  }
  // Ten pins stand as one row across the whole road, the head pin on the
  // centreline.
  const pins = popLayout(sample('pins').spec, 17)
  assert.equal(pins.units.length, 10)
  assert.deepEqual(pins.across, [true])
  assert.ok(pins.units.some(u => u.lateral === 0))
  assert.equal(popLayout(sample('screens').spec, 18).screens.length, 3)
  const doors = popLayout(sample('doors').spec, 18)
  assert.equal(doors.units.filter(u => u.kind === 'bale').length, 6)
  // Entry and exit rows across the road, and each bale a row along a wall.
  assert.deepEqual(doors.across, [true, true, false, false, false, false, false, false])
  // The cake's ring meets the road at its front and back, a row each.
  const tier = popLayout(sample('tier').spec, 17)
  assert.ok(tier.units.some(u => u.at < tier.centre - tier.radius * .9 && Math.abs(u.lateral) < 2 && u.row === 0))
  assert.ok(tier.units.some(u => u.at > tier.centre + tier.radius * .9 && Math.abs(u.lateral) < 2 && u.row === 1))
})

test('the tape lint holds: every pop taped with the crack mark on a metre-wide face, every solid bare', () => {
  for (const {spec} of samples) {
    const props = popProps(spec)
    const pops = props.filter(p => p.role === 'pop'), solids = props.filter(p => p.role === 'solid')
    assert.ok(pops.length && solids.length, spec.id)
    for (const p of pops) {
      assert.ok(p.taped && p.cracked && p.face >= 1 && !p.postShaped, spec.id + ' ' + p.name)
    }
    for (const p of solids) assert.ok(!p.taped && !p.cracked, spec.id + ' ' + p.name)
    // Rule 14: a taped pop on the assist line.
    assert.ok(pops.some(p => p.lateral[0] <= 0 && p.lateral[1] >= 0), spec.id)
  }
  // Declared at the narrowest raced road, which every leaf still reaches across.
  assert.ok(racingTracks.every(t => t.width >= declaredWidth))
})

test('the validator passes the samples and rejects styles, counts and roads the kit does not build', () => {
  for (const {track, spec} of samples) assert.deepEqual(validatePiece(track, spec), [], spec.id)
  const brekka = circuit('brekka')
  const rejects = (change: Partial<PieceSpec>, pattern: RegExp) => assert.match(validatePop(brekka, spec(change)).join(), pattern)
  rejects({params: {style: 'balloon'}}, /unknown pop style balloon/)
  rejects({params: {bales: 9}}, /bales must be a whole number 0-8/)
  rejects({params: {bales: 2.5}}, /bales must be a whole number/)
  rejects({params: {length: 90}}, /length must be 16-76 m/)
  rejects({span: 20}, /spans 30-200 m/)
  rejects({lap2: {bales: 2}}, /no lap-two settings/)
  rejects({params: {style: 'screens', count: 3}, span: 60}, /screens stand at least 25 m apart/)
  rejects({params: {style: 'pins', lateral: 3}}, /lateral is not a setting/)
  rejects({params: {style: 'pins', count: 12}}, /count must be a whole number 4-10/)
  // A rack too sparse for the road leaves a line no pin stands on.
  rejects({params: {style: 'pins', count: 6}}, /6 pins leave a gap across a 18 m road: it needs 7 or more/)
  assert.deepEqual(validatePop(brekka, spec({params: {style: 'pins', count: 7}})), [])
  rejects({params: {style: 'tier'}, span: 30}, /a cake 22.8 m across needs a 31 m span/)
  // A cake stands only where the road is nearly straight.
  let bend = 400
  while (Math.abs(brekka.at(bend).curvature) < 1 / 140) bend++
  rejects({params: {style: 'tier'}, start: bend - 30, span: 60}, /a cake needs a radius of 150 m or more/)
})

test('the dress kind builds the pop profile and still waits for K5 on tunnels and runs', () => {
  const brekka = circuit('brekka')
  assert.equal(dressKind.stub, undefined)
  assert.deepEqual(dressKind.profiles, ['pop'])
  for (const profile of ['tunnel', 'run'])
    assert.match(validatePiece(brekka, {...spec(), profile})[0], new RegExp('the ' + profile + ' profile is not built yet'))
  assert.deepEqual(dressKind.budget, popBudget)
  // Cues: one burst at each row of doors, and none for a tunnel.
  const doors = spec(), layout = popLayout(doors, brekka.width)
  assert.deepEqual(cuesOf(doors, 0).map(c => [c.name, c.at]),
    [['burst', doors.start + layout.entry + 1], ['burst', doors.start + layout.exit - 1]])
  assert.deepEqual(popCues(sample('pins').spec).map(c => c.name), ['skittles'])
  assert.deepEqual(dressKind.cuesFor!({...doors, profile: 'tunnel'}, 0), [])
})

test('the field bursts what a car\'s nose meets, once, and nothing on a seek, a reverse or a pause', () => {
  const track = circuit('brekka'), doors = spec(), layout = popLayout(doors, track.width)
  const field = new PopField(track.length, popSites(doors, layout))
  // The panels a car on the centreline meets, in each row.
  const met = layout.units.filter(u => u.kind === 'leaf' && u.row === 0 && Math.abs(u.lateral) <= u.reach + bodyHalf).length
  assert.ok(met >= 1)
  // A car far to the side of every unit bursts nothing.
  const wide = [{distance: doors.start - 5, lateral: 40, speed: 30}]
  field.step(wide, .1)
  wide[0].distance = doors.start + doors.span + 5
  assert.equal(field.step(wide, .1).count, 0)
  // On the centreline: its own two panels of each row, once, and the rest
  // of each row stands for the cars behind.
  const car = [{distance: doors.start - 5, lateral: 0, speed: 30}]
  field.step(car, .1)
  let bursts = 0, at = -1
  for (let d = doors.start - 5; d <= doors.start + doors.span + 5; d += .5) {
    car[0].distance = d
    const count = field.step(car, 1 / 60).count
    if (count && at < 0) at = d
    bursts += count
  }
  assert.equal(bursts, 2 * met)
  // The nose bursts the entry row before the car's middle reaches it.
  assert.ok(at + noseAhead >= doors.start + layout.entry + 1 && at < doors.start + layout.entry + 1, String(at))
  // Bales along the walls burst only for a car that clips them.
  assert.equal(Array.from(field.standing).filter(s => !s).length, 2 * met)
  field.reset()
  // Reverse, a seek past the piece and a step with no time burst nothing.
  car[0].distance = doors.start + 50
  field.step(car, .1)
  car[0].distance = doors.start - 5
  assert.equal(field.step(car, .1).count, 0)
  car[0].distance = doors.start + doors.span + 5
  assert.equal(field.step(car, .1).count, 0)
  car[0].distance = doors.start - 5
  field.step(car, .1)
  car[0].distance = doors.start + doors.span + 5
  assert.equal(field.step(car, 0).count, 0)
  // A lap later the same stations burst again, across the line too.
  field.reset()
  const later = [{distance: track.length + doors.start + layout.entry - 1 - noseAhead, lateral: 0, speed: 30}]
  field.step(later, .1)
  later[0].distance += 4
  assert.equal(field.step(later, .1).count, met)
})

test('a rival drives through a row with a wobble when a human-driven car could not see it restocked, and bursts it otherwise', () => {
  const track = circuit('brekka'), doors = spec(), layout = popLayout(doors, track.width)
  const entry = doors.start + layout.entry + 1 - noseAhead
  const met = layout.units.filter(u => u.row === 0 && Math.abs(u.lateral) <= u.reach + bodyHalf).length
  const cross = (field: PopField, racers: PopRacer[], humans?: number[]) => {
    racers[1] = {...racers[1], distance: entry - 1}
    field.step(racers, .1, humans)
    racers[1] = {...racers[1], distance: entry + 1}
    return field.step(racers, .1, humans)
  }
  // The player 1.5 s behind the rival: no restock could finish in time.
  let field = new PopField(track.length, popSites(doors, layout))
  let events = cross(field, [{distance: entry - 60, lateral: 0, speed: 40}, {distance: 0, lateral: 0, speed: 40}])
  assert.equal(events.count, 0)
  assert.equal(events.wobbles, met)
  assert.ok(events.wobbleRacer.subarray(0, events.wobbles).every(r => r === 1))
  assert.ok(field.standing.every(s => s === 1))
  // Ten seconds behind, the rival bursts it and the row restocks first.
  field = new PopField(track.length, popSites(doors, layout))
  events = cross(field, [{distance: entry - 400, lateral: 0, speed: 40}, {distance: 0, lateral: 0, speed: 40}])
  assert.equal(events.count, met)
  assert.equal(events.wobbles, 0)
  // A slow car between them still on the row holds the restock, so the
  // rival leaves it standing even with the player far behind.
  field = new PopField(track.length, popSites(doors, layout))
  events = cross(field, [{distance: entry - 400, lateral: 0, speed: 40}, {distance: 0, lateral: 0, speed: 40},
    {distance: entry + 5, lateral: 6, speed: .3}])
  assert.equal(events.count, 0)
  // A human-driven car never yields: the second seat of a split screen
  // bursts its row right ahead of the first.
  field = new PopField(track.length, popSites(doors, layout))
  events = cross(field, [{distance: entry - 60, lateral: 0, speed: 40}, {distance: 0, lateral: 0, speed: 40}], [1, 1])
  assert.equal(events.count, met)
})

test('in the art a rival just ahead of the player wobbles through, silent, and the player bursts every row', () => {
  const track = circuit('brekka'), doors = spec(), art = makePopArt(track, [doors], day)
  const {heard, stop} = listen()
  try {
    const player = {distance: doors.start - 60, lateral: 0, speed: 40}, rival = {distance: doors.start - 20, lateral: 0, speed: 40}
    drive(art, [player, rival], (doors.span + 80) / 40, {t: 3})
    // One pop for each of the player's two rows, none for the rival.
    assert.equal(heard.length, 2)
    assert.equal(art.emitted(), 2)
  } finally {
    stop()
  }
})

test('a row restocks on its own: it waits for the shards, shows its outline, and never lands under a car or in its stopping lane', () => {
  const track = circuit('brekka'), doors = spec(), layout = popLayout(doors, track.width)
  const sites = popSites(doors, layout)
  const field = new PopField(track.length, sites)
  const end = doors.start + doors.span
  const met = layout.units.filter(u => u.row === 0 && Math.abs(u.lateral) <= u.reach + bodyHalf).length
  const car = [{distance: doors.start - 2, lateral: 0, speed: 30}]
  field.step(car, .1)
  car[0].distance = doors.start + layout.entry + 2
  assert.equal(field.step(car, .1).count, met)
  // The car stays on the row: no outline however long it waits.
  for (let t = 0; t < 5; t += .1) field.step(car, .1)
  assert.equal(field.outline[0], -1)
  // A coming car in its stopping lane holds the restock too.
  const coming = [{distance: sites[0].start - 40, lateral: 0, speed: 40}]
  for (let t = 0; t < 5; t += .1) field.step(coming, .1)
  assert.equal(field.outline[0], -1)
  // The car parked at the exit doors is clear of the entry row: the entry
  // row's outline shows for outlineSeconds, then its panels stand, while
  // the exit row stands untouched.
  const parked = [{distance: doors.start + layout.exit - 1 - noseAhead - 1, lateral: 0, speed: 0}]
  let restocked = -1, outlined = -1
  for (let t = 0; t < restSeconds + outlineSeconds + 1 && restocked < 0; t += .05) {
    const events = field.step(parked, .05)
    if (outlined < 0 && field.outline[0] >= 0) outlined = t
    if (events.restocked) restocked = t
  }
  assert.ok(outlined >= 0 && restocked - outlined >= outlineSeconds - .1, outlined + ' ' + restocked)
  assert.ok(field.standing.every(s => s === 1))
  assert.ok(sites[0].end < sites[1].start)
  // An outline already up waits with a car on the row, and the car can
  // still burst nothing there: it lands only once the row is clear again.
  const field2 = new PopField(track.length, sites)
  const racer = [{distance: doors.start + layout.entry - 1 - noseAhead, lateral: 0, speed: 30}]
  field2.step(racer, .1)
  racer[0].distance += 3
  field2.step(racer, .1)
  racer[0].distance = end + 50
  for (let t = 0; t < restSeconds + .5; t += .05) field2.step(racer, .05)
  assert.ok(field2.outline[0] > 0)
  const shown = field2.outline[0]
  racer[0].distance = sites[0].start + 1
  for (let t = 0; t < 3; t += .05) assert.equal(field2.step(racer, .05).restocked, 0)
  assert.equal(field2.outline[0], shown)
})

test('each piece is one draw, tagged for culling, inside the kit\'s budget at its largest', () => {
  const brekka = circuit('brekka'), wide = {...brekka, width: 20} as Track
  const largest: [Track, PieceSpec][] = [
    [wide, spec({span: 200, params: {bales: 8, length: 48}})],
    [{...circuit('vonarland'), width: 20} as Track, {...sample('tier').spec}],
    [wide, {...sample('screens').spec, span: 200, params: {style: 'screens', count: 3}}],
    [wide, {...sample('pins').spec, params: {style: 'pins', count: 10}}],
  ]
  for (const [track, piece] of largest) {
    const art = makePopArt(track, [piece], day)
    assert.equal(art.meshes.length, 1)
    const meshes: T.Mesh[] = []
    art.root.traverse(node => { if ((node as T.Mesh).isMesh) meshes.push(node as T.Mesh) })
    assert.ok(meshes.length <= popBudget.draws, piece.id)
    for (const mesh of meshes) {
      assert.equal(mesh.userData.piece, piece.id)
      const triangles = mesh.geometry.index!.count / 3
      assert.ok(triangles <= popBudget.triangles, piece.id + ' ' + triangles)
    }
  }
  // Every piece shares one material, the tape's patched program.
  const art = makePopArt(brekka, [spec(), {...spec(), id: 'brekka.sample-two', start: 1500}], day)
  const materials = new Set(art.meshes.map(m => m.material as T.Material))
  assert.equal(materials.size, 1)
  const material = [...materials][0] as T.MeshStandardMaterial
  assert.equal(material.customProgramCacheKey(), 'town-signal')
  assert.ok(material.vertexColors)
  assert.equal(popBudget.programs, 1)
  // No pieces: an empty group, and nothing drawn.
  assert.equal(makePopArt(brekka, [], day).root.children.length, 0)
})

test('one impacts.emit per pop: both panels under one car are one event, a crash at most 0.6', () => {
  const track = circuit('brekka'), doors = spec(), art = makePopArt(track, [doors], day)
  const {heard, stop} = listen()
  try {
    const clock = {t: 10}
    drive(art, [{distance: doors.start - 10, lateral: 0, speed: 30}], (doors.span + 20) / 30, clock)
    assert.equal(heard.length, 2)
    for (const e of heard) {
      assert.equal(e.kind, 'crash')
      assert.ok(e.intensity >= .3 && e.intensity <= .6, String(e.intensity))
      // Timber dust, never the steel sparks the spray throws for a break.
      assert.equal(e.cause, 'fence')
      assert.equal(e.seat, -1)
      assert.ok(e.audio)
    }
    // A clipped bale on its own is quieter and throws straw, not sparks.
    art.reset()
    heard.length = 0
    const bale = popLayout(doors, track.width).units.find(u => u.kind === 'bale')!
    drive(art, [{distance: doors.start + bale.at - 3, lateral: bale.lateral, speed: 20}], .4, clock)
    assert.deepEqual(heard.map(e => [e.cause, e.intensity]), [['bale', .4]])
  } finally {
    stop()
  }
})

test('a split screen\'s second view, a replay and a repaint send nothing to the impact bus', () => {
  const track = circuit('brekka'), doors = spec(), art = makePopArt(track, [doors], day)
  const {heard, stop} = listen()
  try {
    const racers = [{distance: doors.start - 10, lateral: 0, speed: 30}]
    let t = 50
    for (let i = 0; i < 300; i++) {
      t += 1 / 60
      racers[0].distance += .5
      art.update(1 / 60, scene(t, racers), true)
      // The second view draws the same instant with no time passing.
      art.update(0, scene(t, racers), true)
    }
    assert.equal(heard.length, 2)
    // A replay runs the last seconds again at earlier race times.
    racers[0].distance = doors.start - 10
    art.reset()
    art.update(1 / 60, scene(t, racers), true)
    const before = art.emitted()
    let replay = t - 4
    for (let i = 0; i < 240; i++) {
      replay += 1 / 60
      racers[0].distance += .5
      art.update(1 / 60, scene(Math.min(replay, t), racers), true)
    }
    assert.equal(art.emitted(), before)
  } finally {
    stop()
  }
})

test('shards fly bright for less than the tape\'s two seconds and leave nothing taped on the road', () => {
  const track = circuit('brekka'), doors = spec()
  for (const motion of [true, false]) {
    const art = makePopArt(track, [doors], day), clock = {t: 1}
    const racers = [{distance: doors.start + popLayout(doors, track.width).entry - noseAhead - 2, lateral: 0, speed: 35}]
    drive(art, racers, .2, clock, motion)
    assert.ok(art.flying() > 0)
    const position = art.meshes[0].geometry.getAttribute('position') as T.BufferAttribute
    const snapshot = Float32Array.from(position.array as Float32Array)
    drive(art, racers, .2, clock, motion)
    assert.notDeepEqual(Float32Array.from(position.array as Float32Array), snapshot, 'the shards move')
    racers[0].speed = 0
    drive(art, racers, flyingTapeSeconds, clock, motion)
    assert.equal(art.flying(), 0, 'motion ' + motion)
  }
})

// Whether any restock outline stands: its strips glow (signal x) and are
// not collapsed to a point.
function outlineShown(mesh: T.Mesh) {
  const glow = mesh.geometry.getAttribute('signal'), position = mesh.geometry.getAttribute('position')
  for (let i = 0; i < glow.count; i += 24) {
    if (glow.getX(i) !== 1) continue
    for (let k = 1; k < 24; k++) if (position.getX(i + k) !== position.getX(i) || position.getY(i + k) !== position.getY(i)) return true
  }
  return false
}

test('a restock outline stands only while its row restocks, and reset stands everything again', () => {
  const track = circuit('brekka'), doors = spec(), art = makePopArt(track, [doors], day)
  const mesh = art.meshes[0]
  assert.equal(outlineShown(mesh), false)
  const racers = [{distance: doors.start - 5, lateral: 0, speed: 40}], clock = {t: 0}
  drive(art, racers, (doors.span + 10) / 40, clock)
  assert.ok(art.field.standing.some(s => !s))
  // Drive on, clear of the piece: the outline shows, then the doors stand.
  let outlined = false
  for (let i = 0; i < 60 * 6; i++) {
    drive(art, racers, 1 / 60, clock)
    if (outlineShown(mesh)) outlined = true
    if (art.field.standing.every(s => s)) break
  }
  assert.ok(outlined)
  assert.ok(art.field.standing.every(s => s))
  drive(art, racers, .5, clock)
  assert.equal(outlineShown(mesh), false)
  // Reset after a burst stands every unit at once and drops the shards.
  racers[0].distance = doors.start - 5 + track.length
  drive(art, racers, (doors.span + 10) / 40, clock)
  art.reset()
  assert.ok(art.field.standing.every(s => s))
  assert.equal(art.flying(), 0)
  assert.equal(art.emitted(), 0)
})

// three.js uploads a dynamic attribute only when it draws the mesh, using
// the attribute's update ranges, and clears them then
// (node_modules/three/src/renderers/webgl/WebGLAttributes.js).
function renderer(attribute: T.BufferAttribute) {
  const gpu = Float32Array.from(attribute.array as Float32Array)
  let version = attribute.version
  return {
    gpu,
    draw() {
      if (version === attribute.version) return
      if (!attribute.updateRanges.length) gpu.set(attribute.array as Float32Array)
      else for (const r of attribute.updateRanges)
        gpu.set((attribute.array as Float32Array).subarray(r.start, r.start + r.count), r.start)
      attribute.clearUpdateRanges()
      version = attribute.version
    },
  }
}

test('vertices that move while a piece is not drawn still reach the renderer when it is drawn again', () => {
  const track = circuit('brekka')
  const pieces = [
    {id: 'brekka.sample-hangar', kind: 'dress', profile: 'pop', start: 2700, span: 100},
    {id: 'brekka.sample-screens', kind: 'dress', profile: 'pop', start: 2700, span: 120, params: {style: 'screens', count: 3}},
  ] as PieceSpec[]
  for (const piece of pieces) for (const speed of [40, 56]) {
    const art = makePopArt(track, [piece], day), geometry = art.meshes[0].geometry
    const attributes = (['position', 'normal'] as const).map(name => geometry.getAttribute(name) as T.BufferAttribute)
    const views = attributes.map(renderer)
    // Drawn only near the piece: the shards fly on and the row restocks
    // while the piece is behind the car and out of sight.
    const racers = [{distance: piece.start - 300, lateral: 0, speed}], clock = {t: 0}
    while (racers[0].distance < piece.start + piece.span + 900) {
      drive(art, racers, 1 / 60, clock)
      if (Math.abs(racers[0].distance - piece.start) < 60) for (const view of views) view.draw()
    }
    assert.ok(art.field.standing.every(s => s), piece.id + ' restocked')
    // The car comes round again and the piece is drawn.
    for (const view of views) view.draw()
    attributes.forEach((attribute, k) => {
      const wrong = (attribute.array as Float32Array).findIndex((value, i) => Math.abs(value - views[k].gpu[i]) > 1e-4)
      assert.equal(wrong, -1, piece.id + ' ' + speed + ' m/s ' + attribute.name)
    })
  }
})

test('the frame draws its declared colours, the cake stacks, and shards show only their own part of the tape', () => {
  // Cream, canvas and flame are brighter than the raw wood every timber
  // tints: the tint is not clamped, so they draw as themselves.
  const vonarland = circuit('vonarland'), tier = sample('tier').spec
  const art = makePopArt(vonarland, [tier], day), geometry = art.meshes[0].geometry
  const colour = geometry.getAttribute('color'), position = geometry.getAttribute('position')
  const wood = new T.Color(rawWood), cream = new T.Color(0xfff3e0)
  let lowest = Infinity
  for (let i = 0; i < colour.count; i++) {
    const r = colour.getX(i) * wood.r, g = colour.getY(i) * wood.g, b = colour.getZ(i) * wood.b
    if (Math.abs(r / g - cream.r / cream.g) < 1e-3 && Math.abs(b / g - cream.b / cream.g) < 1e-3 && Math.abs(r - cream.r) < .1) lowest = Math.min(lowest, position.getY(i))
  }
  assert.ok(lowest < Infinity, 'cream drawn as cream')
  // The middle tier stands on the taped bottom tier's rim.
  const layout = popLayout(tier, vonarland.width), road = vonarland.at(tier.start + layout.centre).position.y
  for (const u of layout.units) assert.equal(u.base + u.height, tierHeight)
  assert.ok(Math.abs(lowest - road - tierHeight) < .05, String(lowest - road))
  // A shard's broad faces show the part of the unit's face it was cut from:
  // a shard from the bottom edge shows the wood below the tape band; its
  // edges show plain wood.
  const uv = shardCoordinates(0, -2.85, .6, .3, 3, 6)
  const broad: number[] = [], edges: number[] = []
  const normal = new T.BoxGeometry(1, 1, 1).getAttribute('normal')
  for (let v = 0; v < normal.count; v++) (normal.getZ(v) ? broad : edges).push(uv[v * 2], uv[v * 2 + 1])
  for (let k = 0; k < broad.length; k += 2) {
    assert.ok(broad[k] >= .39 && broad[k] <= .61, 'u ' + broad[k])
    assert.ok(broad[k + 1] >= 0 && broad[k + 1] <= .05 + 1e-6, 'v ' + broad[k + 1])
  }
  assert.ok(edges.every((value, k) => value === Math.fround(k % 2 ? .06 : .5)))
})

test('the Motion setting stills the shards\' tumble and nothing else: they fly the same path', () => {
  const track = circuit('brekka'), doors = spec()
  const centres = [true, false].map(motion => {
    const art = makePopArt(track, [doors], day), clock = {t: 1}
    drive(art, [{distance: doors.start + popLayout(doors, track.width).entry - noseAhead - 2, lateral: 0, speed: 45}], .4, clock, motion)
    const position = art.meshes[0].geometry.getAttribute('position'), glow = art.meshes[0].geometry.getAttribute('signal')
    // The centre of every box that left its unit.
    const sum = [0, 0, 0]
    for (let i = 0; i < position.count; i++) if (!glow.getX(i)) {
      sum[0] += position.getX(i); sum[1] += position.getY(i); sum[2] += position.getZ(i)
    }
    return sum
  })
  for (let c = 0; c < 3; c++) assert.ok(Math.abs(centres[0][c] - centres[1][c]) < 1e-2 * Math.abs(centres[0][c]), String(c))
})
