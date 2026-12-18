// The air kind's reactions in the real Stage draw and the LAN client's draw
// on the long (v5) cards: the carrier rides each car as the stage places
// it, the ghost's included. The switch races the v5 cards in this test's
// own process, so the game is imported after it.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { Group, Line3, Matrix4, Mesh, PerspectiveCamera, Raycaster, SpotLight, Vector3, type Object3D } from 'three'
process.env.SANDUR_COURSES = '5'
// Vite bundles the LAN client's stylesheets. Node only needs its draw.
registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ?
    {url: new URL(specifier, context.parentURL).href, shortCircuit: true} : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? {format: 'module', source: '', shortCircuit: true} : next(url, context),
})
const { CameraTrauma } = await import('../src/camera-trauma')
const { Color } = await import('three')
const { cars, makeTune } = await import('../src/cars')
const { Chase } = await import('../src/chase')
const { courseCard } = await import('../src/course-cards')
const { DescentCamera } = await import('../src/descent-camera')
const { ContactOnset, LandingOnset } = await import('../src/impact-events')
const { Race } = await import('../src/race')
const { makeJumpPose } = await import('../src/race-jumps')
const { Motion } = await import('../src/replay')
const { PieceThumps } = await import('../src/set-piece-cues')
const { makeLens, makeRide } = await import('../src/set-piece-director')
const { NetworkCircuit } = await import('../src/network-circuit')
const { CircuitPlayback } = await import('../src/network-circuit-sim')
const { riderCapacity, riderMatrix } = await import('../src/piece-air-reactions')
const { airKind, airMarks } = await import('../src/piece-air')
const { Stage } = await import('../src/stage')
const { makeGhostCar } = await import('../src/ghost-car')
const { stuntCourse } = await import('../src/stunt-course')
const { silkJump } = await import('../src/flight-prizes')
const { laneDyes } = await import('../src/piece-air-art')
const { silkDecks } = await import('./silk-decks')
const { makeTrackFrame, racingTracks } = await import('../src/tracks')
type PieceSpec = import('../src/set-piece').PieceSpec
type Track = import('../src/types').Track

Object.assign(globalThis, {innerWidth: 1280, innerHeight: 720})
;(globalThis as { window?: unknown }).window ??= globalThis
const carried = racingTracks.flatMap(track => (courseCard(track)?.pieces ?? [])
  .filter(spec => spec.kind === 'air' && (spec.profile === 'glide' || spec.profile === 'swing')).map(spec => ({track, spec})))

// The stage's own draw without a WebGL context (as test/set-piece-feel.test.ts).
function rig(track: Track, extra: object = {}) {
  const car = cars[0]
  const race = new Race(track, car, makeTune(car), false, 'club', 0)
  race.countdown = 0
  const vehicles = race.racers.map(() => ({root: new Group(), update() {}, lamps: {frame: new Group(), front: [0, .8, -1], emission: new Vector3()}}))
  const idle = {update() {}}
  const stage = Object.assign(Object.create(Stage.prototype), {
    p: {camera: 0, motion: true, quality: 'performance'}, vehicles, view: new PerspectiveCamera(68, 16 / 9, .11, 6500), chase: new Chase(),
    beams: [new SpotLight(), new SpotLight()], descentCamera: new DescentCamera(),
    driving: makeTrackFrame(), rival: makeTrackFrame(), cameraLane: makeTrackFrame(),
    ahead: makeTrackFrame(), here: new Vector3(), aim: new Vector3(), jump: makeJumpPose(),
    road: new Group(), world: new Group(), stunts: idle, vapour: idle, spray: {update() {}, burst() {}}, sky: idle,
    shadows: {follow() {}}, obstructing: [], renderView() {}, liveRace: race, ...extra,
  }) as InstanceType<typeof Stage>
  return {race, stage, vehicles, view: new Motion(race)}
}

function carriersOf(root: Object3D, spec: PieceSpec) {
  let found: Mesh | undefined
  root.getObjectByName('Air piece · ' + spec.id)!.traverse(n => { if (n instanceof Mesh && /wings|parachutes|slings|mittens$/.test(n.name)) found = n })
  assert.ok(found, spec.id)
  return found!
}
// The middle of a car's carrier block in that car's own space.
function carried_(mesh: Mesh, b: number, blocks: number, car: Object3D, ropes: boolean) {
  const array = mesh.geometry.attributes.position.array as Float32Array, per = array.length / 3 / blocks
  const body = per - (ropes ? 48 : 0), sum = new Vector3(), v = new Vector3()
  car.updateWorldMatrix(true, false)
  const inverse = new Matrix4().copy(car.matrixWorld).invert()
  let top = -Infinity
  for (let i = b * per; i < b * per + body; i++) {
    v.set(array[3 * i], array[3 * i + 1], array[3 * i + 2]).applyMatrix4(inverse)
    sum.add(v)
    top = Math.max(top, v.y)
  }
  return {mid: sum.divideScalar(body), top}
}
function expectOn(spec: PieceSpec, who: string, at: {mid: Vector3, top: number}) {
  const {mid, top} = at
  // A parachute sways up to 0.1 rad about the roof with Motion on.
  const sway = spec.params?.canopy === 'chute' ? .75 : .35
  assert.ok(Math.abs(mid.x) < sway && Math.abs(mid.z) < 1.3, spec.id + ' ' + who + ' centred: ' + mid.toArray())
  if (spec.profile === 'swing') assert.ok(mid.y < .6 && top < 1.5, spec.id + ' ' + who + ' carried under: ' + mid.y)
  else assert.ok(mid.y > 1.8, spec.id + ' ' + who + ' over the roof: ' + mid.y)
}

test('through the stage draw each raced glide and swing carries the player, a rival and the ghost where the stage draws them', () => {
  assert.ok(carried.length >= 4, carried.map(c => c.spec.id).join())
  const car = cars[0]
  for (const {track, spec} of carried) {
    const course = stuntCourse(track, 'day', false, 'none')
    const ghost = makeGhostCar(car, makeTune(car), track)
    const u = (x: number) => spec.start + x * spec.span
    const reference = {matches: () => true, sample: () => ({car, distance: u(.55), lateral: -2.5, speed: 30, steer: 0, yaw: 0, brake: false, boost: false, finished: null})}
    const {race, stage, vehicles, view} = rig(track, {stunts: course, ghost, reference})
    try {
      for (const r of race.racers) r.distance = u(0) - 700
      race.player.distance = u(.4)
      race.player.lateral = 1.5
      race.player.speed = 30
      race.racers[1].distance = u(.45)
      race.racers[1].lateral = -1
      race.time += 1 / 60
      stage.drawRace(view.view(1), 1 / 60)
      assert.ok(ghost.root.visible, spec.id + ' ghost drawn')
      const mesh = carriersOf(course.root, spec), ropes = spec.profile === 'swing', blocks = riderCapacity + (ropes ? 2 : 0)
      expectOn(spec, 'player', carried_(mesh, 0, blocks, vehicles[0].root, ropes))
      expectOn(spec, 'rival', carried_(mesh, 1, blocks, vehicles[1].root, ropes))
      expectOn(spec, 'ghost', carried_(mesh, race.racers.length, blocks, ghost.root, ropes))
    } finally { (stage as unknown as { hearing?: () => void }).hearing?.() }
  }
})

test('on the LAN lens each raced glide and swing carries every car where the client draws it', () => {
  for (const {track, spec} of carried) {
    const course = stuntCourse(track, 'day', false, 'forks')
    const view = new CircuitPlayback(track, [cars[0], cars[1]], 0)
    view.countdown = 0
    const idle = {update() {}}
    const models = view.racers.map(() => ({root: new Group(), update() {}}))
    const circuit = Object.assign(Object.create(NetworkCircuit.prototype), {
      ctx: {hud: {classList: {toggle() {}}}, motion: true, draw() {}}, link: {slot: 0}, view, following: 0,
      models, pools: [], wakes: [], markers: [],
      chase: new Chase(), trauma: new CameraTrauma(1), contact: new ContactOnset(), landing: new LandingOnset(),
      thumps: new PieceThumps(), shift: new Vector3(), camera: new PerspectiveCamera(59, 1, .11, 6500),
      stunts: course, powers: idle, hud: idle, timing() {}, jump: makeJumpPose(), ride: makeRide(), lens: makeLens(),
      local: makeTrackFrame(), rival: makeTrackFrame(), ahead: makeTrackFrame(), up: new Vector3(), facing: new Vector3(),
      eye: new Vector3(), target: new Vector3(), basis: new Matrix4(),
    }) as { hearing?: () => void, render(dt: number, ready: boolean): void }
    try {
      view.racers[0].distance = spec.start + .4 * spec.span
      view.racers[0].lateral = 1.5
      view.racers[1].distance = spec.start + .5 * spec.span
      view.racers[1].lateral = -2
      for (const r of view.racers) r.speed = 30
      view.time += 1 / 60
      circuit.render(1 / 60, true)
      const mesh = carriersOf(course.root, spec), ropes = spec.profile === 'swing', blocks = riderCapacity + (ropes ? 2 : 0)
      expectOn(spec, 'local', carried_(mesh, 0, blocks, models[0].root, ropes))
      expectOn(spec, 'peer', carried_(mesh, 1, blocks, models[1].root, ropes))
    } finally { circuit.hearing?.() }
  }
})

// Once the silk game rides a glide (E2's resolver), the race's own course
// paints that glide's plate in the lanes' dyes; a glide it does not ride
// keeps its plain bands.
test('the glide the silk game rides, and only that one, wears the lanes\' dyes on its plate', () => {
  for (const {track, spec} of carried.filter(c => c.spec.profile === 'glide')) {
    const course = stuntCourse(track, 'day', false, 'all'), silk = silkJump(track)
    const plate = course.root.getObjectByName('Air piece · ' + spec.id)!.getObjectByName('glide · timber and canvas') as Mesh
    const colour = plate.geometry.attributes.color, red = new Color(laneDyes[0])
    let dyed = 0
    // The red lane's dye, shaded by the light term of the vertex colours.
    for (let i = 0; i < colour.count; i++) {
      const r = colour.getX(i), g = colour.getY(i), b = colour.getZ(i)
      if (Math.abs(g / r - red.g / red.r) < .01 && Math.abs(b / r - red.b / red.r) < .01) dyed++
    }
    const rides = !!silk && Math.abs(silk.start - spec.start) < 1e-6
    assert.equal(dyed > 100, rides, spec.id + (rides ? ' rides the silk game' : ' does not') + ': ' + dyed + ' red vertices')
  }
})

// Codex integration review ask 3: every ramp deck without the badge wore
// the silk apron, so Villingadalur's headland jump was painted for the
// homeward jump's award.
test('on every v5 card only the deck that awards the silk colours wears the silk apron', () => {
  let decks = 0
  for (const track of racingTracks) for (const deck of silkDecks(track)) {
    decks++
    assert.equal(deck.apron > 0, deck.silk, track.id + ' deck at ' + deck.start + ' m: ' + deck.apron + ' apron vertices')
    assert.equal(deck.awards, deck.silk, track.id + ' deck at ' + deck.start + ' m awards a colour')
  }
  assert.ok(decks > 22, decks + ' decks')
})

// The pads and balloons a car bounces on, raced and sampled.
const bounced = [
  ...racingTracks.flatMap(track => (courseCard(track)?.pieces ?? []).map(spec => ({track, spec}))),
  ...airKind.samples!.map(s => ({track: racingTracks.find(t => t.id === s.track)!, spec: s.spec})),
].filter(({spec}) => spec.kind === 'air' && (spec.profile === 'float' || spec.profile === 'hops'))
const down = new Raycaster()
// The height of the drawn structure under a world point, from above.
function surface(structure: Mesh, at: Vector3) {
  down.set(new Vector3(at.x, at.y + 30, at.z), new Vector3(0, -1, 0))
  return down.intersectObject(structure, false)[0]?.point.y ?? -Infinity
}
const wheels = [[-.8, -1.3], [.8, -1.3], [-.8, 1.3], [.8, 1.3]] as const

// Review asks 1 and 4: a car posed on a balloon top or a pad stands on it,
// whatever the cars ahead of it set moving.
test('a car on a balloon top or a pad stands on it at every lateral, with cars 1-16 m ahead, Motion on or off', () => {
  assert.ok(bounced.some(b => b.spec.profile === 'float') && bounced.some(b => b.spec.profile === 'hops'))
  const car = cars[0]
  for (const {track, spec} of bounced) {
    const art = airKind.build(track, [spec], {light: 'day', winter: false, prizes: 'none'})
    let structure: Mesh | undefined
    art.root.traverse(n => { if (n instanceof Mesh && n.name === spec.profile + ' · timber and canvas') structure = n })
    const gap = spec.profile === 'float' ? .1 : .05, m = new Matrix4(), wheel = new Vector3()
    for (const mark of airMarks(spec, 0).slice(1, -1)) {
      const at = spec.start + mark.u * spec.span
      for (const ahead of [0, 1, 5.6, 16]) for (const motion of [true, false]) for (let lateral = -6; lateral <= 6; lateral += 1) {
        const racers = [at, at + ahead, at + ahead + 4].map((distance, i) =>
          ({distance, lateral: i ? -lateral / 2 : lateral, speed: 30, yaw: 0, finished: null, car}))
        art.update(1 / 60, {racers, player: racers[0], time: 0, countdown: 0} as never, motion)
        assert.ok(riderMatrix(track, spec, airKind.pose!, {distance: at, lateral, speed: 30, yaw: 0, tall: false, player: true, drawn: true, key: undefined}, m))
        const now = wheels.map(([x, z]) => surface(structure!, wheel.set(x, 0, z).applyMatrix4(m)))
        art.reset()
        wheels.forEach(([x, z], k) => {
          wheel.set(x, 0, z).applyMatrix4(m)
          const built = surface(structure!, wheel), where = spec.id + ' at ' + (mark.u * spec.span).toFixed(1) + ' m, lateral ' + lateral +
            ', ahead ' + ahead + ', motion ' + motion + ': '
          // The pad or crown stays as built under the wheels, and as built
          // it carries them: a pad's rings stand a few centimetres proud.
          assert.ok(Math.abs(now[k] - built) <= gap, where + 'surface moved ' + (now[k] - built).toFixed(3) + ' m')
          assert.ok(wheel.y - built <= gap && wheel.y - built >= -.1, where + 'wheel ' + (wheel.y - built).toFixed(3) + ' m over the surface')
        })
      }
    }
  }
})

// Review ask 2: the swing's ropes and arms stay out of the chase lens. The
// stage's chase camera dips to within a metre of the arc behind the player
// on the way down, so a rival right under it is itself in the lens; a
// carrier comes within 2 m of the lens only with its own car near it.
test('on the swing no rope or arm passes within 2 m of the chase lens unless its own car is near the lens too', t => {
  const swings = carried.filter(c => c.spec.profile === 'swing')
  assert.ok(swings.length)
  const near = new Vector3(), lens = new Vector3(), body = new Vector3()
  let samples = 0, close = 0
  for (const {track, spec} of swings) {
    const course = stuntCourse(track, 'day', false, 'none')
    const mesh = carriersOf(course.root, spec), blocks = riderCapacity + 2
    const array = mesh.geometry.attributes.position.array as Float32Array, per = array.length / 3 / blocks
    const corner = (v: number) => new Vector3(array[3 * v], array[3 * v + 1], array[3 * v + 2])
    const towers = track.width / 2 + 1.53 + 2.2
    for (const lap of [0, 1]) for (const lateral of [0, 6]) for (let pu = .06; pu < 1; pu += .04) {
      const {race, stage, vehicles, view} = rig(track, {stunts: course})
      try {
        const u = (x: number) => lap * track.length + spec.start + x * spec.span
        for (const r of race.racers) r.distance = u(0) - 900
        Object.assign(race.player, {distance: u(pu), lateral, speed: 30})
        for (let f = 0; f < 20; f++) { race.time += 1 / 60; stage.drawRace(view.view(1), 1 / 60) }
        for (const shift of [0, 1, 2]) {
          race.racers.slice(1).forEach((r, k) => Object.assign(r, {distance: race.player.distance - 5 - 2.5 * k, lateral: [-4, -2, 0, 2, 4][(k + shift) % 5], speed: 30}))
          race.time += 1 / 60
          stage.drawRace(view.view(1), 1 / 60)
          lens.copy(stage.view.position)
          // The verge rails stand well outside the lens's reach.
          const road = track.at(race.player.distance)
          assert.ok(Math.abs((lens.x - road.position.x) * road.right.x + (lens.z - road.position.z) * road.right.z) < towers - 1, 'lens inside the towers')
          for (let b = 0; b < race.racers.length; b++) for (let k = 0; k < 3; k++) {
            const first = b * per + per - 16 * (3 - k)
            const a = corner(first).add(corner(first + 1)).multiplyScalar(.5), z = corner(first + 2).add(corner(first + 3)).multiplyScalar(.5)
            if (a.distanceTo(z) < 1e-6) continue
            samples++
            new Line3(a, z).closestPointToPoint(lens, true, near)
            if (near.distanceTo(lens) >= 2) continue
            close++
            const car = body.copy(vehicles[b].root.position).setY(vehicles[b].root.position.y + .8)
            assert.ok(b > 0 && car.distanceTo(lens) < 5, spec.id + ' lap ' + (lap + 1) + ' at ' + pu.toFixed(2) + ': racer ' + b + ' prism ' + k +
              ' ' + near.distanceTo(lens).toFixed(2) + ' m from the lens, its car ' + car.distanceTo(lens).toFixed(2) + ' m')
          }
        }
      } finally { (stage as unknown as { hearing?: () => void }).hearing?.() }
    }
  }
  t.diagnostic(close + ' of ' + samples + ' drawn prisms within 2 m of the lens, each with its car within 5 m')
  assert.ok(samples > 1000 && close < samples * .02, close + ' of ' + samples + ' prisms near the lens')
})

// Review ask 5: a car the view hides carries nothing drawn.
test('the player in bumper view and a LAN peer hidden behind the lens carry nothing drawn', () => {
  const car = cars[0]
  for (const {track, spec} of carried) {
    const course = stuntCourse(track, 'day', false, 'none')
    const {race, stage, view} = rig(track, {stunts: course, p: {camera: 2, motion: true, quality: 'performance'}})
    const mesh = carriersOf(course.root, spec), ropes = spec.profile === 'swing', blocks = riderCapacity + (ropes ? 2 : 0)
    const array = mesh.geometry.attributes.position.array as Float32Array, per = array.length / 3 / blocks
    const parked = (b: number) => { for (let v = b * per; v < (b + 1) * per; v++) for (let c = 0; c < 3; c++) if (array[3 * v + c] !== array[3 * b * per + c]) return false; return true }
    try {
      for (const r of race.racers) r.distance = spec.start - 700
      Object.assign(race.player, {distance: spec.start + .45 * spec.span, lateral: 0, speed: 30})
      Object.assign(race.racers[1], {distance: spec.start + .4 * spec.span, lateral: 3, speed: 30})
      race.time += 1 / 60
      stage.drawRace(view.view(1), 1 / 60)
      assert.ok(parked(0), spec.id + ': the player\'s carrier in bumper view')
      assert.ok(!parked(1), spec.id + ': the rival still carried')
    } finally { (stage as unknown as { hearing?: () => void }).hearing?.() }
  }
  for (const {track, spec} of carried) {
    const course = stuntCourse(track, 'day', false, 'forks')
    const lan = new CircuitPlayback(track, [car, cars[1], cars[2]], 0)
    lan.countdown = 0
    const models = lan.racers.map(() => ({root: new Group(), update() {}}))
    const idle = {update() {}}
    const circuit = Object.assign(Object.create(NetworkCircuit.prototype), {
      ctx: {hud: {classList: {toggle() {}}}, motion: true, draw() {}}, link: {slot: 0}, view: lan, following: 0,
      models, pools: [], wakes: [], markers: [],
      chase: new Chase(), trauma: new CameraTrauma(1), contact: new ContactOnset(), landing: new LandingOnset(),
      thumps: new PieceThumps(), shift: new Vector3(), camera: new PerspectiveCamera(59, 1, .11, 6500),
      stunts: course, powers: idle, hud: idle, timing() {}, jump: makeJumpPose(), ride: makeRide(), lens: makeLens(),
      local: makeTrackFrame(), rival: makeTrackFrame(), ahead: makeTrackFrame(), up: new Vector3(), facing: new Vector3(),
      eye: new Vector3(), target: new Vector3(), basis: new Matrix4(),
    }) as { hearing?: () => void, render(dt: number, ready: boolean): void }
    const mesh = carriersOf(course.root, spec), ropes = spec.profile === 'swing', blocks = riderCapacity + (ropes ? 2 : 0)
    const array = mesh.geometry.attributes.position.array as Float32Array, per = array.length / 3 / blocks
    const parked = (b: number) => { for (let v = b * per; v < (b + 1) * per; v++) for (let c = 0; c < 3; c++) if (array[3 * v + c] !== array[3 * b * per + c]) return false; return true }
    try {
      // A peer 5 m behind the followed car in its lane fills the lens, so
      // the client hides it; one 20 m back stays drawn.
      Object.assign(lan.racers[0], {distance: spec.start + .5 * spec.span, lateral: 1, speed: 30})
      Object.assign(lan.racers[1], {distance: spec.start + .5 * spec.span - 5, lateral: 1.5, speed: 30})
      Object.assign(lan.racers[2], {distance: spec.start + .5 * spec.span - 20, lateral: -2, speed: 30})
      lan.time += 1 / 60
      circuit.render(1 / 60, true)
      assert.ok(!models[1].root.visible && parked(1), spec.id + ': the hidden peer carries nothing drawn')
      assert.ok(models[2].root.visible && !parked(2), spec.id + ': the drawn peer is carried')
    } finally { circuit.hearing?.() }
  }
})
