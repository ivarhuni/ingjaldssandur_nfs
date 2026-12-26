// The feel of the long cards' surface pieces in the real Stage draw: a
// ripple or bank piece's lift is no airtime, so it never fires a landing;
// a ripple thumps softly on its cues, and Motion off keeps the lens still.
// The ghost car rides the same drawn surface as the racers.
// The switch races the v5 cards in this test's own process, so the game is
// imported after it.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { Group, Matrix4, Mesh, PerspectiveCamera, Raycaster, SpotLight, Vector3, Vector4 } from 'three'
process.env.SANDUR_COURSES = '5'
// Vite bundles the LAN client's stylesheets. Node only needs its draw.
registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ?
    {url: new URL(specifier, context.parentURL).href, shortCircuit: true} : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? {format: 'module', source: '', shortCircuit: true} : next(url, context),
})
const { CameraTrauma } = await import('../src/camera-trauma')
const { cars, makeTune } = await import('../src/cars')
const { Chase } = await import('../src/chase')
const { courseCard } = await import('../src/course-cards')
const { DescentCamera } = await import('../src/descent-camera')
const { HitLens } = await import('../src/item-hit-lens')
const { ContactOnset, impacts, LandingOnset } = await import('../src/impact-events')
const { Race } = await import('../src/race')
const { makeJumpPose } = await import('../src/race-jumps')
const { Motion } = await import('../src/replay')
const { cuesOf, PieceThumps } = await import('../src/set-piece-cues')
const { landingLift, levelPose, makeLens, makeRide } = await import('../src/set-piece-director')
const { NetworkCircuit } = await import('../src/network-circuit')
const { lampNumber } = await import('../src/lamp-light')
const { headlightsOff } = await import('../src/vehicle-light')
const { CircuitPlayback } = await import('../src/network-circuit-sim')
const { makePiecePose } = await import('../src/set-piece')
const { Stage } = await import('../src/stage')
const { makeGhostCar } = await import('../src/ghost-car')
const { stuntCourse } = await import('../src/stunt-course')
const { makeTrackFrame, racingTracks } = await import('../src/tracks')
type Impact = import('../src/impact-events').Impact
type PieceSpec = import('../src/set-piece').PieceSpec
type Track = import('../src/types').Track

Object.assign(globalThis, {innerWidth: 1280, innerHeight: 720})
// The LAN client reads the window's size.
;(globalThis as { window?: unknown }).window ??= globalThis
const raced = racingTracks.flatMap(track => (courseCard(track)?.pieces ?? []).map(spec => ({track, spec})))
const of = (kind: PieceSpec['kind'], profile?: string) => raced.filter(({spec}) => spec.kind === kind && (!profile || spec.profile === profile))

// The stage's own draw without a WebGL context (as test/stage-feel.test.ts).
function rig(track: Track, motion = true, extra: object = {}) {
  const car = cars[0]
  const race = new Race(track, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  const vehicles = race.racers.map(() => ({root: new Group(), update() {}, lamps: {frame: new Group(), front: [0, .8, -1], rear: [0, .8, 1], halfWidth: .9, emission: new Vector3()}}))
  const idle = {update() {}}
  const stage = Object.assign(Object.create(Stage.prototype), {
    p: {camera: 0, motion, quality: 'performance'}, vehicles, view: new PerspectiveCamera(68, 16 / 9, .11, 6500), chase: new Chase(),
    beams: [new SpotLight(), new SpotLight()], descentCamera: new DescentCamera(),
    driving: makeTrackFrame(), rival: makeTrackFrame(), cameraLane: makeTrackFrame(),
    ahead: makeTrackFrame(), here: new Vector3(), aim: new Vector3(), jump: makeJumpPose(),
    road: new Group(), world: new Group(), stunts: idle, vapour: idle, spray: {update() {}, burst() {}}, sky: idle,
    shadows: {follow() {}}, obstructing: [], renderView() {}, liveRace: race, ...extra,
  }) as InstanceType<typeof Stage>
  return {race, stage, view: new Motion(race)}
}

// The LAN client's own draw without a DOM or a link, which its constructor
// needs: the guest's lens over the same v5 card.
function lanRig(track: Track, motion = true, view = new CircuitPlayback(track, [cars[0], cars[1]], 0), slot = 0) {
  view.countdown = 0
  const idle = {update() {}}
  const circuit = Object.assign(Object.create(NetworkCircuit.prototype), {
    ctx: {hud: {classList: {toggle() {}}}, motion, draw() {}}, link: {slot}, view, following: slot,
    models: view.racers.map(() => ({root: new Group(), update() {}})), pools: [], wakes: [], markers: [],
    chase: new Chase(), trauma: new CameraTrauma(1), contact: new ContactOnset(), landing: new LandingOnset(),
    thumps: new PieceThumps(), hitLens: new HitLens(), shift: new Vector3(), camera: new PerspectiveCamera(59, 1, .11, 6500),
    stunts: idle, powers: idle, hud: idle, timing() {}, jump: makeJumpPose(), ride: makeRide(), lens: makeLens(),
    local: makeTrackFrame(), rival: makeTrackFrame(), ahead: makeTrackFrame(), up: new Vector3(), facing: new Vector3(),
    eye: new Vector3(), target: new Vector3(), basis: new Matrix4(),
  }) as { camera: InstanceType<typeof PerspectiveCamera>, hearing?: () => void, render(dt: number, ready: boolean): void }
  return {race: view, circuit, lens: circuit.camera, draw: (dt: number) => circuit.render(dt, true), stop: () => circuit.hearing?.()}
}

// The lobby drives by day, and there are no lamps then. The code under it is one for all skies.
test('both sides of a race over the network light the road before the car on their own screen, with the skirt of a race', () => {
  const track = racingTracks[0]
  for (const slot of [0, 1]) {
    const view = new CircuitPlayback(track, [cars[0], cars[1]], slot), { draw, circuit } = lanRig(track, true, view, slot)
    const models = view.racers.map(() => ({root: new Group(), update() {}, lamps: {frame: new Group(), front: [.6, .8, -1], rear: [.6, .8, 1], halfWidth: .9, emission: new Vector4()}}))
    Object.assign(circuit, {models, lamps: 1})
    view.countdown = 0
    view.racers.forEach((r, i) => { r.distance = 40 + 30 * i })
    draw(1 / 60)
    const {position} = models[view.order.indexOf(view.watching)].root
    assert.ok(Math.hypot(lampNumber(0, 0) - position.x, lampNumber(0, 2) - position.z) < 1.5, 'slot ' + slot)
    assert.equal(lampNumber(2, 3), 2)
    headlightsOff()
  }
})

function stageRig(track: Track, motion = true) {
  const {race, stage, view} = rig(track, motion)
  return {race, lens: (stage as unknown as { view: InstanceType<typeof PerspectiveCamera> }).view,
    draw: (dt: number) => stage.drawRace(view.view(1), dt), stop: () => (stage as unknown as { hearing?: () => void }).hearing?.()}
}

type Lens = 'stage' | 'lan'
const rigs = {stage: stageRig, lan: lanRig}

// Drive the player through a piece at 38.5 m/s and 60 Hz, as K4's review
// replayed the stage's feed, and hear the seat's own landings. Each frame
// records where the lens stands and how it turns. `mute` drops every
// impact, for a run the lens hears nothing in.
function drive(track: Track, spec: PieceSpec, motion = true, lens: Lens = 'stage', mute = false) {
  const {race, lens: camera, draw, stop: unhear} = rigs[lens](track, motion)
  const heard: Impact[] = [], frames: number[][] = []
  const stop = impacts.subscribe(e => { if (e.seat === 0 && e.kind === 'landing') heard.push({...e}) })
  const emit = impacts.emit
  if (mute) impacts.emit = () => {}
  try {
    race.player.speed = 38.5
    for (let d = spec.start - 40; d < spec.start + spec.span + 40; d += 38.5 / 60) {
      race.player.distance = d
      race.time += 1 / 60
      draw(1 / 60)
      frames.push([...camera.position.toArray(), ...camera.quaternion.toArray()])
    }
  } finally {
    impacts.emit = emit
    stop()
    unhear()
  }
  return {heard, frames}
}

test('the long cards race ripple humps and decks, bank pieces and big jumps', () => {
  for (const [kind, profile] of [['ripple', 'humps'], ['ripple', 'deck'], ['bank', undefined], ['air', 'big']] as const)
    assert.ok(of(kind, profile).length > 0, kind + ' ' + profile)
})

test('a surface piece\'s lift is no airtime; a carried piece\'s is', () => {
  const pose = makePiecePose()
  for (const {track, spec} of [...of('ripple'), ...of('bank'), ...of('air')]) {
    const onset = new LandingOnset()
    let fired = 0, lifted = 0
    for (let d = spec.start - 20; d < spec.start + spec.span + 20; d += 38.5 / 60) {
      levelPose(track, d, 0, 38.5, pose)
      lifted = Math.max(lifted, pose.lift)
      if (onset.step(landingLift(spec, pose.lift), 1 / 60)) fired++
    }
    if (spec.kind === 'air') assert.ok(fired >= 1, spec.id)
    else assert.equal(fired, 0, spec.id + ' lifts ' + lifted.toFixed(2) + ' m')
  }
  assert.equal(landingLift(undefined, 3), 3)
})

test('a ripple thumps once on each of its cues, softer than any landing, and a seek thumps on none', () => {
  for (const {track, spec} of of('ripple')) {
    const thumps = new PieceThumps(), weights: number[] = []
    let t = 0
    for (let d = spec.start - 20; d < spec.start + spec.span + 20; d += 38.5 / 60) {
      t += 1 / 60
      const weight = thumps.step(track, d, 38.5, 1 / 60, t)
      if (weight) weights.push(weight)
    }
    const expected = cuesOf(spec, 0).filter(c => ['hump', 'kick', 'tip', 'dip'].includes(c.name)).length
    assert.equal(weights.length, expected, spec.id)
    assert.ok(weights.every(w => w > 0 && w <= .35), spec.id)
    // A seek across the whole piece crosses nothing.
    thumps.step(track, spec.start - 30, 38.5, 1 / 60, t += 1 / 60)
    assert.equal(thumps.step(track, spec.start + spec.span + 5, 38.5, 1 / 60, t += 1 / 60), 0)
  }
})

test('a ripple thumps softer below 12 m/s and not at all at a crawl', () => {
  const [humps] = of('ripple', 'humps')
  const crest = cuesOf(humps.spec, 0).filter(c => c.name === 'hump')[0].at
  const over = (speed: number) => {
    const thumps = new PieceThumps()
    thumps.step(humps.track, crest - speed / 120, speed, 1 / 60, 1)
    return thumps.step(humps.track, crest + speed / 120, speed, 1 / 60, 1 + 1 / 60)
  }
  assert.equal(over(38.5), .25)
  assert.equal(over(12), .25)
  assert.ok(over(7) > 0 && over(7) < .2, 'at 7 m/s: ' + over(7))
  assert.equal(over(1.5), 0)
})

for (const lens of ['stage', 'lan'] as const) {
  test('in the ' + lens + ' lens a ripple thumps softly on its crests, a bank never lands, a big jump lands as before', () => {
    const [humps] = of('ripple', 'humps'), [deck] = of('ripple', 'deck'), [big] = of('air', 'big')
    const crests = cuesOf(humps.spec, 0).filter(c => c.name === 'hump').length
    const onHumps = drive(humps.track, humps.spec, true, lens)
    assert.equal(onHumps.heard.length, crests, humps.spec.id)
    assert.ok(onHumps.heard.every(e => e.intensity === .25 && !e.audio && e.cause === 'landing'))
    const thumped = cuesOf(deck.spec, 0).filter(c => ['kick', 'tip', 'dip'].includes(c.name)).length
    assert.equal(drive(deck.track, deck.spec, true, lens).heard.length, thumped, deck.spec.id)
    // Every raced bank piece, the pipe chutes and walls the LAN lens once
    // landed on included.
    for (const bank of of('bank')) assert.equal(drive(bank.track, bank.spec, true, lens).heard.length, 0, bank.spec.id)
    const jump = drive(big.track, big.spec, true, lens).heard
    assert.equal(jump.length, 1, big.spec.id)
    assert.ok(jump[0].intensity > .5, big.spec.id + ' lands at ' + jump[0].intensity)
  })

  test('Motion off: a ripple never moves the ' + lens + ' lens', () => {
    const [humps] = of('ripple', 'humps')
    const thumped = drive(humps.track, humps.spec, false, lens)
    assert.ok(thumped.heard.length > 0)
    // The player sees the same lens as on a run that hears no impact at all.
    assert.deepEqual(thumped.frames, drive(humps.track, humps.spec, false, lens, true).frames)
    // With Motion on, the same thumps do move it.
    assert.notDeepEqual(drive(humps.track, humps.spec, true, lens).frames, drive(humps.track, humps.spec, true, lens, true).frames)
  })
}

test('a prime draw starts the thumps from rest: a crest crossed on the first frame after it is no thump', () => {
  const [humps] = of('ripple', 'humps')
  const crest = cuesOf(humps.spec, 0).filter(c => c.name === 'hump')[1].at
  const {race, stage, view} = rig(humps.track)
  const heard: Impact[] = []
  const stop = impacts.subscribe(e => { if (e.seat === 0 && e.kind === 'landing') heard.push({...e}) })
  try {
    race.player.speed = 38.5
    // Halfway down the train, then a line-up's prime draw just short of a crest.
    for (let d = humps.spec.start - 20; d < crest - .3; d += 38.5 / 60) {
      race.player.distance = d
      race.time += 1 / 60
      stage.drawRace(view.view(1), 1 / 60)
    }
    assert.ok(heard.length > 0, 'the first crest thumps')
    race.player.distance = crest - .3
    stage.drawRace(view.view(1), 0, undefined, true)
    heard.length = 0
    race.player.distance = crest + .3
    race.time += 1 / 60
    stage.drawRace(view.view(1), 1 / 60)
    assert.equal(heard.length, 0)
  } finally {
    stop()
    ;(stage as unknown as { hearing?: () => void }).hearing?.()
  }
})

test('the ghost car rides a ripple deck on its drawn surface: posed by the piece, the parts shaped for it', () => {
  // The seesaw's far arm stands in the air between cars (K4 review, finding 5).
  const [{track, spec}] = of('ripple', 'deck').filter(({spec}) => spec.params?.style === 'seesaw')
  const car = cars[0], ghost = makeGhostCar(car, makeTune(car), track), course = stuntCourse(track, 'day', false, 'none')
  const pose = makePiecePose(), down = new Vector3(0, -1, 0), ray = new Raycaster()
  // The rest of the field waits on the grid, far from the deck.
  const race = new Race(track, car, makeTune(car), false, 'club', 1), view = new Motion(race)
  let checked = 0
  for (let u = .02; u < 1; u += .03) {
    const at = spec.start + u * spec.span, player = at - 120
    const replay = {matches: () => true, sample: () => ({car, distance: at, lateral: 0, speed: 30, steer: 0, yaw: 0, brake: false, boost: false, finished: null})}
    ghost.update(replay as unknown as Parameters<typeof ghost.update>[0], 10, 1 / 60, player, 0)
    assert.ok(ghost.root.visible)
    assert.equal(ghost.distance, at)
    // Posed by the piece: the ghost stands at the pose's height.
    levelPose(track, at, 0, 30, pose)
    if (pose.lift < .1) continue
    const road = track.at(at).position.y
    assert.ok(Math.abs(ghost.root.position.y - road - pose.lift) < .05, 'posed at ' + u.toFixed(2))
    // The stage hands the drawn ghost to the course art.
    race.player.distance = player
    course.update(1 / 60, view.view(1), true, false, ghost.distance)
    course.root.updateMatrixWorld(true)
    const meshes: InstanceType<typeof Mesh>[] = []
    course.root.traverseVisible(node => { if (node instanceof Mesh) meshes.push(node) })
    ray.set(ghost.root.position.clone().setY(ghost.root.position.y + 3), down)
    const top = ray.intersectObjects(meshes, false)[0]?.point.y
    assert.ok(top !== undefined && Math.abs(top - (road + pose.lift)) < .15, 'deck under the ghost at ' + u.toFixed(2) + ': ' + top)
    checked++
  }
  assert.ok(checked > 5)
  ghost.update(undefined, 10, 1 / 60, 0, 0)
  assert.ok(Number.isNaN(ghost.distance))
})

test('through the stage draw the ghost car rides every raced ripple piece on its drawn surface', () => {
  // The player 150 m back and the field 400 m back, so only the ghost
  // shapes the piece where it drives (K4 review, finding 5).
  const car = cars[0], pose = makePiecePose(), down = new Vector3(0, -1, 0), ray = new Raycaster()
  const courses = new Map<Track, ReturnType<typeof stuntCourse>>()
  const ripples = of('ripple')
  assert.ok(ripples.length > 0)
  for (const {track, spec} of ripples) {
    const course = courses.get(track) ?? courses.set(track, stuntCourse(track, 'day', false, 'none')).get(track)!
    const ghost = makeGhostCar(car, makeTune(car), track)
    let at = 0
    const reference = {matches: () => true, sample: () => ({car, distance: at, lateral: 0, speed: 30, steer: 0, yaw: 0, brake: false, boost: false, finished: null})}
    const {race, stage, view} = rig(track, true, {stunts: course, ghost, reference})
    let checked = 0
    try {
      for (let u = .02; u < 1; u += .04) {
        at = spec.start + u * spec.span
        for (const r of race.racers) r.distance = at - 400
        race.player.distance = at - 150
        race.player.speed = 30
        race.time += 1 / 60
        stage.drawRace(view.view(1), 1 / 60)
        assert.ok(ghost.root.visible, spec.id)
        levelPose(track, at, 0, 30, pose)
        if (pose.lift < .1) continue
        const road = track.at(at).position.y
        course.root.updateMatrixWorld(true)
        const meshes: InstanceType<typeof Mesh>[] = []
        course.root.traverseVisible(node => { if (node instanceof Mesh) meshes.push(node) })
        ray.set(ghost.root.position.clone().setY(ghost.root.position.y + 3), down)
        const top = ray.intersectObjects(meshes, false)[0]?.point.y
        assert.ok(top !== undefined && Math.abs(top - (road + pose.lift)) < .1,
          spec.id + ': the deck under the ghost at ' + u.toFixed(2) + ' stands at ' + top + ', the ghost at ' + (road + pose.lift))
        checked++
      }
    } finally { (stage as unknown as { hearing?: () => void }).hearing?.() }
    assert.ok(checked > 3, spec.id + ' checked at ' + checked + ' stations')
  }
})
