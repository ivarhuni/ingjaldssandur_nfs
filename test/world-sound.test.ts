import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { cars, makeTune } from '../src/cars'
import { leaveWorld, placeEar } from '../src/ear'
import { withOpenSides } from '../src/open-track'
import { vergeEdge } from '../src/open-verges'
import { Race } from '../src/race'
import { RainSound, rainBuffers, roofOf, hasWipers, wiperSeconds } from '../src/rain-audio'
import { RaceFoley } from '../src/racing-foley'
import { engineSpec } from '../src/audio'
import type { ItemEvent } from '../src/race-items'
import type { PieceSpec } from '../src/set-piece'
import { allBaked, baking } from '../src/sound-kernel'
import type { Studio } from '../src/sound-studio'
import { zoneOf, zonesOf, type Zone } from '../src/space-zones'
import { terrainFor } from '../src/terrain-height'
import { racingTracks, tracks } from '../src/tracks'
import type { Road } from '../src/road-sound'
import { WorldSound } from '../src/world-sound'
import { asNode, FakeBuffer, fakeAudio, FakeNode } from './fake-audio'

baking.budgetMs = Infinity
const brekka = tracks.find(t => t.id === 'brekka')!

function mixer(t: TestContext) {
  const {ctx, audio, node} = fakeAudio(t)
  const bursts: number[] = []
  const bus = (out: FakeNode, gain = 1) => { const n = new FakeNode(ctx, {gain}); n.connect(out); return n }
  const master = node(), sfx = bus(master), roadLevel = bus(sfx), booms = bus(roadLevel)
  const studio = {ctx: audio, impacts: {}, ambience: roadLevel, bus, sfx, roadLevel, booms, noise: new FakeBuffer({length: 8000, sampleRate: 8000}),
    burst: (_out: unknown, at: number) => { bursts.push(at) }} as unknown as Studio
  const road = {bus: node(), motors: node(), prizes: node(), ground: {shelter: 0}, cover: undefined} as unknown as Road
  const world = new WorldSound(studio)
  return {ctx, world, road, bursts, audio, node, sfx, roadLevel}
}
function race(alone = false, id = 'cx30') {
  const car = cars.find(c => c.id === id)!, one = new Race(brekka, car, makeTune(car), false, 'club', alone ? 1 : 0)
  one.countdown = 0
  one.player.speed = 40
  return one
}
// The shipped cards have no tunnel yet, so one is laid over a piece of road.
function dig(t: TestContext, costume: string, start = 900, span = 200) {
  const zones = zonesOf(brekka) as Zone[], saved = [...zones]
  zones.splice(0, zones.length, zoneOf({id: 'test.' + costume, kind: 'dress', profile: 'tunnel', start, span, costume} as PieceSpec)!)
  t.after(() => { zones.splice(0, zones.length, ...saved) })
}

test('into the tunnel and out again: the wind drops, the room changes and the others go dull', async t => {
  leaveWorld()
  dig(t, 'troll-tunnel')
  const {ctx, world, road} = mixer(t), one = race(), rival = one.racers.find(r => r !== one.player)!
  world.setting('day', false, false, false)
  world.prepare(brekka, true)
  await allBaked()
  world.mode('race', true)
  const at = (mine: number, theirs: number) => {
    one.player.distance = mine
    rival.distance = theirs
    for (let i = 0; i < 4; i++) { ctx.currentTime += .06; world.drive(one, road, undefined) }
    return {room: world.space.room, gale: 10 ** (-12 * road.ground.shelter / 20), cover: road.cover!(rival), shelter: world.shelter}
  }
  const open = at(700, 712)
  assert.deepEqual([open.room, open.shelter, open.cover], ['valley', 0, 'open'])
  const inside = at(1000, 1012)
  assert.deepEqual([inside.room, inside.shelter, inside.cover], ['tunnel', 1, 'open'])
  assert.equal(at(1000, 1140).cover, 'open', 'too far away to be asked about')
  assert.equal(at(1000, 1110).cover, 'room', 'a rival inside the pack radius is heard through the tunnel mouth')
  assert.equal(at(1060, 1120).cover, 'room')
  assert.equal(at(880, 915).cover, 'room')
  // The gust moves by itself, so compare at the dip it was given.
  const before = at(700, 712).gale, after = at(1000, 1012).gale
  assert.ok(after < before * .75, `${before} to ${after}`)
  assert.equal(at(1200, 1212).room, 'valley')
  assert.ok(world.space.live <= 2)
})

test('a hoop is one push of air each time, also when it is passed again a lap later', async t => {
  leaveWorld()
  dig(t, 'pinwheel-tunnel', 900, 170)
  const {ctx, world, road, bursts} = mixer(t), one = race(true)
  world.prepare(brekka, true)
  await allBaked()
  world.mode('race', true)
  const hoops = zonesOf(brekka)[0].hoops.length
  assert.equal(hoops, 6)
  const pass = (from: number) => { const n = bursts.length; for (let d = from; d < from + 400; d += .7) { one.player.distance = d; ctx.currentTime += .7 / 40; world.drive(one, road, undefined) } return (bursts.length - n) / 3 }
  assert.equal(pass(800), hoops)
  assert.equal(pass(800 + brekka.length), hoops)
  one.player.speed = 2
  assert.equal(pass(800), 0, 'nobody is pushed by air at walking pace')
})

test('the tour hears the wind from aloft and pans the town as the camera turns', async t => {
  leaveWorld()
  t.after(leaveWorld)
  const {ctx, world} = mixer(t), y = terrainFor(brekka).height(24, 30)
  const look = (up: number, rightX: number) => {
    ctx.currentTime += .3
    placeEar(24, y + up, 30, rightX, 0)
    world.tour(brekka, 24, 30, 0)
  }
  world.mode('tour', true)
  look(2, 1)
  await allBaked()
  const farm = world.ambience.around.weight.farm
  look(200, 1)
  assert.ok(farm > .5 && world.ambience.around.weight.farm < farm * .5)
  assert.ok(world.ambience.around.weight.heath > .8)
  // One side of the tube over the shop door points at a place east of the camera.
  world.setting('aurora', false, false, true)
  world.ambience.window = {x: 40, z: 30}
  look(2, 1)
  await allBaked()
  look(2, 1)
  const tube = ctx.nodes.find(n => n.pan.value > .87)
  assert.ok(tube)
  look(2, -1)
  assert.ok(tube.pan.value < -.87)
  world.mode('menu', true)
})

test('a honk reaches the fell in the open, and stays inside a tunnel', async t => {
  leaveWorld()
  const {ctx, world} = mixer(t), land = terrainFor(brekka)
  world.setting('day', false, false, false)
  world.prepare(brekka, true)
  await allBaked()
  world.mode('race', true)
  const toFell = [...(world.calls as unknown as FakeNode).to].find(n => n.to.has(world.fell.input as unknown as FakeNode))!
  const stand = () => { for (let i = 0; i < 4; i++) { ctx.currentTime += .06; placeEar(24, land.height(24, 30) + 2, 30, 1, 0); world.around(brekka) } }
  stand()
  assert.equal(toFell.gain.value, 1)
  assert.equal(world.ambience.listening, 'field')
  world.room('tunnel')
  stand()
  assert.equal(toFell.gain.value, 0)
  assert.equal(world.space.room, 'tunnel')
  world.room()
  stand()
  assert.equal(toFell.gain.value, 1)
  leaveWorld()
})

test('a pause stops the rooms and the mountain, and going on opens them again', t => {
  const {world, roadLevel} = mixer(t)
  const [back] = (world.fell.out as unknown as FakeNode).to
  const [ring] = (world.space.out as unknown as FakeNode).to
  assert.ok(ring.to.has(back) && back.to.has(roadLevel))
  world.mode('race', true)
  assert.equal(back.gain.value, 1)
  world.mode('pause', true)
  assert.equal(back.gain.value, 0)
  world.mode('race', true)
  assert.equal(back.gain.value, 1)
  // A photograph and a finish keep theirs.
  world.mode('finish', true)
  assert.equal(back.gain.value, 1)
})

test('switching to a field vehicle never sounds the race start or ducks the music', () => {
  const heard: string[] = []
  const studio = {hits: {play() {}}, duck() {}, duckMusic() { heard.push('duck') }, burst() {}, note() {},
    valley: {play(_out: AudioNode, _t: number, cue: string) { heard.push(cue) }}} as unknown as ConstructorParameters<typeof RaceFoley>[0]
  const bed = {cancelScheduledValues() {}, setTargetAtTime() {}} as unknown as AudioParam
  for (const onCourse of [false, true]) {
    const one = race(true)
    const foley = new RaceFoley(studio, {} as AudioNode, one, false, false, false, bed, engineSpec('cx30'), undefined, false, onCourse)
    foley.update(0, 1 / 60)
    foley.update(1 / 60, 1 / 60)
    assert.deepEqual(heard, onCourse ? ['go', 'duck'] : [])
  }
})

test('a room ducks before the first echo of an alert and stays steady for a gear', () => {
  const curve = () => {
    const to: number[] = [], lag: number[] = []
    return {to, lag, param: {cancelScheduledValues() {}, setTargetAtTime(v: number, _t: number, tau: number) { to.push(v); lag.push(tau) }} as unknown as AudioParam}
  }
  const bed = curve(), ring = curve(), one = race(true)
  const studio = {hits: {play() {}}, duck() {}, duckMusic() {}, burst() {}, note() {}} as unknown as ConstructorParameters<typeof RaceFoley>[0]
  const foley = new RaceFoley(studio, {} as AudioNode, one, false, false, false, bed.param, engineSpec('cx30'))
  foley.room = ring.param
  // The starting horn is an alert of its own: let it pass.
  foley.update(0, 1 / 60)
  bed.to.length = ring.to.length = bed.lag.length = ring.lag.length = 0
  foley.transmission(2)
  assert.ok(bed.to.length === 2 && !ring.to.length, 'a gear change must not pump the tunnel')
  one.items.events.push({id: 1, racer: one.items.playerIndex, item: 'bale', kind: 'hit', distance: one.player.distance, lateral: one.player.lateral, age: 0} as ItemEvent)
  foley.update(4, 1 / 60)
  assert.equal(ring.to.length, 2)
  // The 23 ms flutter must not mask the attack, even on a motorbike.
  assert.ok(ring.to[0] <= bed.to[2] * .13)
  assert.ok(ring.lag[0] <= .002 && ring.lag[0] < bed.lag[2])
  assert.equal(ring.to[1], 1, 'and it comes back')
})

test('two copies of one track share the land, and the town stays where it is', async t => {
  leaveWorld()
  const {ctx, world, road} = mixer(t), land = terrainFor(brekka), copy = {...brekka}
  world.setting('day', false, false, true)
  world.prepare(brekka, true)
  await allBaked()
  world.mode('race', true)
  // As in drift and Karmageddon: the field asks with its own track and the
  // motor with the one its race holds, in the same frame.
  const frame = (x: number) => {
    ctx.currentTime += .06
    placeEar(x, land.height(x, 30) + 2, 30, 1, 0)
    world.around(copy, {speed: 10, road})
    ctx.currentTime += .06
    world.around(brekka)
  }
  frame(24)
  const {x} = world.ambience.window
  for (let i = 0; i < 20; i++) frame(24 + 5 * i)
  assert.equal(world.ambience.window.x, x, 'the radio follows the car')
  assert.equal(terrainFor(brekka), land, 'the land was built again')
  world.mode('menu', true)
})

test('only a large boom in the open is answered', async t => {
  leaveWorld()
  const {ctx, world} = mixer(t)
  const door = ctx.nodes.find(n => n.to.has(world.fell.input as unknown as FakeNode) && n.gain.value === 0)!
  world.boomed(.4)
  assert.equal(door.gain.events, 0)
  world.boomed(NaN)
  assert.equal(door.gain.events, 0)
  world.boomed(1)
  assert.ok(door.gain.events > 0)
  assert.equal(door.gain.value, 0, 'the way to the fell closes behind it')
  const before = door.gain.events
  world.room('barn')
  world.boomed(1)
  assert.equal(door.gain.events, before)
})

test('back in the menu nothing of the valley is left running', async t => {
  leaveWorld()
  const {ctx, world, road} = mixer(t), one = race()
  world.setting('rain', true, false, false)
  world.prepare(brekka, true)
  await allBaked()
  world.mode('race', true)
  for (let i = 0; i < 200; i++) { ctx.currentTime += .05; one.player.distance += 2; world.drive(one, road, undefined) }
  assert.equal(world.space.room, 'cab', 'rain on a car roof is heard from inside')
  assert.ok(ctx.nodes.some(n => n.running && n.loop))
  world.mode('menu', true)
  // The game calls mode just once on exit. No race frames remain to retire a room.
  assert.equal(world.space.live, 0)
  const [back] = (world.fell.out as unknown as FakeNode).to
  assert.equal(back.gain.value, 0, 'a pending mountain answer can be heard in the menu')
  ctx.currentTime += 5
  assert.equal(ctx.nodes.filter(n => n.running).length, 0)
  assert.equal(world.space.live, 0)
})

test('each vehicle has its own roof, and only cars have wipers', () => {
  const roofs = Object.fromEntries(cars.map(c => [c.id, roofOf(c.id)]))
  assert.equal(roofs.rover, 'tin')
  assert.equal(roofs.motorbike, 'hood')
  assert.equal(roofs.cx30, 'car')
  for (const {id} of cars) {
    // The rally tractor and the Max have a cab, the other three have none.
    if (id.startsWith('massey')) assert.equal(roofs[id], ['massey-rally', 'massey-max'].includes(id) ? 'car' : 'hood', id)
    assert.equal(hasWipers(id), id !== 'motorbike' && !id.startsWith('massey'), id)
  }
  assert.equal(1 / wiperSeconds, .8)
})

test('rain stops at the mouth of a tunnel, and follows the roof over your head', t => {
  const {ctx, audio, node} = fakeAudio(t), out = node(), drops = rainBuffers(audio)
  const first = ctx.nodes.length
  const rain = new RainSound(audio, asNode(out), new FakeBuffer({length: 8000, sampleRate: 8000}) as unknown as AudioBuffer, drops)
  const level = (buffer: AudioBuffer) => [...ctx.nodes.slice(first).find(n => n.buffer === buffer as unknown as FakeBuffer)!.to][0].gain.value
  const go = (id: string, shelter: number) => {
    const one = race(true, id)
    rain.shelter = shelter
    ctx.currentTime += .2
    rain.update(one)
    return {car: level(drops.roof), tin: level(drops.tin), hood: level(drops.hood), glass: level(drops.glass), pools: level(drops.puddles), blades: level(drops.wipers)}
  }
  const car = go('cx30', 0), rover = go('rover', 0), tractor = go('massey', 0)
  assert.ok(car.car > 0 && !car.tin && !car.hood && car.blades > 0 && car.pools > 0)
  assert.ok(rover.tin > 0 && !rover.car && !rover.hood && rover.blades > 0)
  assert.ok(tractor.hood > 0 && !tractor.car && !tractor.tin && !tractor.blades)
  const dry = go('cx30', 1)
  assert.deepEqual([dry.car, dry.tin, dry.hood, dry.glass, dry.pools], [0, 0, 0, 0, 0])
})

test('a car alongside on the high side of Ástún stays audible over the field', async t => {
  leaveWorld()
  t.after(leaveWorld)
  const {world, road, ctx} = mixer(t)
  const track = withOpenSides(racingTracks.find(c => c.id === 'astun')!, true)
  const car = cars.find(c => c.id === 'cx30')!
  const lap = new Race(track, car, makeTune(car), false, 'club')
  const other = lap.racers.find(r => r !== lap.player)!
  lap.countdown = 0
  // Two cars nine metres apart. This strip of turf is over two metres
  // above the centreline. An engine at road height sounds buried.
  for (const [driver, distance] of [[lap.player, 1300], [other, 1309]] as const) {
    assert.ok(vergeEdge(track, distance, -1) >= 37)
    Object.assign(driver, {distance, lateral: -37, speed: 26})
  }
  world.setting('day', false, false, false)
  world.prepare(track, true)
  await allBaked()
  world.mode('race', true)
  const {position, right} = track.at(1300)
  position.addScaledVector(right, -37)
  const {x, z} = position
  for (const camera of [false, true]) {
    if (camera) placeEar(x, terrainFor(track).height(x, z) + 2.2, z, right.x, right.z)
    ctx.currentTime += .15
    world.drive(lap, road, undefined)
    assert.equal(road.cover!(other), 'open')
  }
})

test('the last page of an adventure waits in silence, and the next drive has its valley back', async t => {
  leaveWorld()
  const {world} = mixer(t), {gain} = world.ambience.bus
  world.setting('day', false, false, false)
  world.prepare(brekka, false)
  await allBaked()
  world.mode('race', true)
  assert.ok(gain.value > 0)
  world.still(true)
  assert.equal(gain.value, 0)
  world.mode('finish', true)
  assert.equal(gain.value, 0)
  world.still(false)
  assert.ok(gain.value > 0)
  world.still(true)
  world.mode('menu', true)
  world.mode('race', true)
  assert.ok(gain.value > 0)
})
