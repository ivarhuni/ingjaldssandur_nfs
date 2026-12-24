// The world lane: the rooms, the fell, the valley by place and hour, the roof
// and Kolla's bell, all through the shipping mixer.
import { airstrip } from '../../../src/airstrip'
import type { Hour } from '../../../src/ambience-places'
import { leaveWorld, placeEar, ring } from '../../../src/ear'
import { road624 } from '../../../src/road-624'
import { allBaked, baking } from '../../../src/sound-kernel'
import type { RoomId } from '../../../src/space'
import { terrainFor } from '../../../src/terrain-height'
import { tracks } from '../../../src/tracks'
import type { Track } from '../../../src/types'
import { drive, makeRace, type Kit, type Loose, type Scene } from '../scene'

// The lab's clock stands still while the game works, so a bake takes no time.
baking.budgetMs = Infinity
const trackOf = (id: string) => id === '624' ? road624 : tracks.find(t => t.id === id)!
const sky = (hour: Hour) => ({light: hour === 'winter' ? 'day' : hour, rain: hour === 'rain', winter: hour === 'winter'} as const)

type Where = 'shore' | 'river' | 'farm' | 'heath' | 'strip' | 'town'
// A spot on the ground for each place, and the way the listener looks.
function stand(where: Where): {track: Track; x: number; z: number} {
  const track = trackOf(where === 'heath' ? '624' : where === 'shore' ? 'saebol' : where === 'strip' ? 'airport' : 'brekka'), land = terrainFor(track)
  if (where === 'strip') return {track, ...land.runway.at(airstrip.start + 45, 12)}
  if (where === 'farm' || where === 'town') return {track, x: 24, z: 30}
  if (where === 'shore') { const {x} = track.at(track.length * .3).position; return {track, x, z: land.shoreline(x) + 40} }
  let best = Infinity, spot = {x: 0, z: 0}
  for (let d = 0; d < track.length; d += 8) {
    const {x, y, z} = track.at(d).position, cost = where === 'river' ? land.riverDistance(x, z) : -y
    if (cost < best) { best = cost; spot = {x, z} }
  }
  return {track, ...spot}
}

// Standing still in a field mode, engine off: the ambience alone as Free Roam
// has it. look turns the head, in radians from north.
function listen(where: Where, hour: Hour, seconds: number, more: Partial<Scene> = {}, each?: (t: number, spot: {track: Track; x: number; z: number}) => void): Scene {
  return {seconds, ...more, play: async kit => {
    leaveWorld()
    const {light, rain, winter} = sky(hour), spot = stand(where), land = terrainFor(spot.track)
    const game = await kit.game({scene: 'race'})
    game.weather(rain, winter, light, where === 'town')
    placeEar(spot.x, land.height(spot.x, spot.z) + 2, spot.z, 1, 0)
    game.prepareWorld(spot.track)
    await allBaked()
    kit.run(t => {
      if (!each) placeEar(spot.x, land.height(spot.x, spot.z) + 2, spot.z, 1, 0)
      each?.(t, spot)
      game.outdoors()
    })
  }}
}

// Through a tunnel at a steady speed. The shipped cards have none yet, so the
// zone is laid over a straight piece of road.
function tunnel(costume: string, {speed = 45, rain = false, wet = false} = {}): Scene {
  return {seconds: 12, play: async kit => {
    leaveWorld()
    const game = await kit.game({scene: 'race'}), race = makeRace({course: 'brekka', rivals: false})
    const {zoneOf, zonesOf} = await import('../../../src/space-zones')
    const start = 900, span = costume === 'waterfall' ? 240 : 220
    const zones = zonesOf(race.track) as Loose[]
    zones.length = 0
    zones.push(zoneOf({id: 'lab.' + costume, kind: 'dress', profile: 'tunnel', start, span, costume} as Loose))
    game.weather(rain, false, rain ? 'rain' : 'day')
    game.prepareRace(race)
    await allBaked()
    if (wet) kit.solo(game, game.world.space.out)
    race.player.distance = start - 3.5 * speed
    kit.run(t => {
      race.time = 5 + t; race.throttle = .8; race.rpm = 5200 + 500 * Math.sin(t); race.gear = 4
      race.player.speed = speed
      race.player.distance += speed / 60
      game.update(1 / 60, race)
    })
  }}
}

// One honk, and the valley's answer.
function honk(room?: RoomId, stem?: 'space' | 'fell'): Scene {
  return {seconds: 5, play: async kit => {
    leaveWorld()
    const game = await kit.game({scene: 'race'}), {track, x, z} = stand('farm')
    game.weather(false, false, 'aurora')
    placeEar(x, terrainFor(track).height(x, z) + 2, z, 1, 0)
    game.prepareWorld(track)
    game.world.room(room)
    await allBaked()
    if (stem) kit.solo(game, game.world[stem].out)
    let done = false
    kit.run(t => {
      placeEar(x, terrainFor(track).height(x, z) + 2, z, 1, 0)
      game.outdoors()
      if (!done && t > .8) { done = true; game.horn('tractor') }
    })
  }}
}

// One blast 30 m off, and what the slopes make of it. From two places, so the
// answers come from other walls.
function echo(where: Where, stem?: 'fell'): Scene {
  return {seconds: 8, play: async kit => {
    leaveWorld()
    const game = await kit.game({scene: 'race'}), {track, x, z} = stand(where), y = terrainFor(track).height(x, z) + 2
    game.weather(false, false, 'aurora')
    placeEar(x, y, z, 1, 0)
    game.prepareWorld(track)
    await allBaked()
    if (stem) kit.solo(game, game.world[stem].out)
    let done = false
    kit.run(t => {
      placeEar(x, y, z, 1, 0)
      game.outdoors()
      if (!done && t > 1) { done = true; game.playImpact('boom', 1, {distance: 30}) }
    })
  }}
}

async function parked(kit: Kit, car: string) {
  leaveWorld()
  await drive(kit, {car: car as Loose, course: 'brekka', rain: true, rivals: false, onCourse: false}, (race, t, game) => {
    race.player.speed = 0; race.rpm = 900; race.throttle = 0
    if (t > .02) game.road.bus.gain.setValueAtTime(0, t)
  })
}

// A dry race with rivals at full load, for `cpu` and for the count of nodes.
const racing = (rain: boolean): Scene => ({seconds: 10, play: async kit => {
  leaveWorld()
  await drive(kit, {car: 'cx30', course: 'brekka', rain}, (race, t) => {
    race.time = 5 + t; race.throttle = 1; race.rpm = 5600; race.gear = 4
    race.player.speed = 45
    race.player.distance = 300 + 45 * t
    race.racers.forEach((r: Loose, i: number) => { if (r !== race.player) { r.distance = race.player.distance + 9 * i - 14; r.speed = 44 } })
  })
}})

const scenes: Record<string, Scene> = {
  'cpu-world-race': racing(false), 'cpu-world-rain': racing(true),
  // Four corners a lap reaches, by hour. -33 LUFS is the plan for Free Roam.
  'valley-shore-day': listen('shore', 'day', 24), 'valley-shore-sunset': listen('shore', 'sunset', 24),
  'valley-shore-winter': listen('shore', 'winter', 24),
  'valley-river-day': listen('river', 'day', 20), 'valley-river-sunset': listen('river', 'sunset', 20), 'valley-river-winter': listen('river', 'winter', 20),
  'valley-farm-day': listen('farm', 'day', 30), 'valley-farm-sunset': listen('farm', 'sunset', 24), 'valley-farm-aurora': listen('farm', 'aurora', 24),
  'valley-farm-rain': listen('farm', 'rain', 24), 'valley-farm-winter': listen('farm', 'winter', 24),
  'valley-heath-day': listen('heath', 'day', 24), 'valley-heath-sunset': listen('heath', 'sunset', 24), 'valley-heath-aurora': listen('heath', 'aurora', 24), 'valley-heath-winter': listen('heath', 'winter', 24),
  'valley-strip-day': listen('strip', 'day', 24), 'valley-strip-aurora': listen('strip', 'aurora', 24), 'valley-strip-winter': listen('strip', 'winter', 24),
  'valley-town-day': listen('town', 'day', 24), 'valley-town-sunset': listen('town', 'sunset', 20), 'valley-town-aurora': listen('town', 'aurora', 20), 'valley-town-rain': listen('town', 'rain', 20),
  // From the ground up to 250 m over the farm and down again.
  'valley-flight': listen('farm', 'day', 24, {}, (t, {track, x, z}) =>
    placeEar(x, terrainFor(track).height(x, z) + 2 + 250 * Math.sin(Math.PI * t / 24) ** 2, z, 1, 0)),
  // Her bell 60 m away: behind at first, then to the side, then ahead, then closer.
  'kolla-by-ear': listen('farm', 'aurora', 20, {}, (t, {track, x, z}) => {
    const land = terrainFor(track), turn = Math.PI * (1 - Math.min(1, Math.max(0, (t - 4) / 8))), near = 60 - 48 * Math.min(1, Math.max(0, (t - 13) / 6))
    placeEar(x, land.height(x, z) + 2, z, Math.cos(turn), Math.sin(turn))
    ring('kolla', x, land.height(x, z - near), z - near, t > 13 ? 1.2 : .5)
  }),
  'echo-farm': echo('farm'), 'echo-farm-fell': echo('farm', 'fell'), 'echo-heath': echo('heath'), 'echo-heath-fell': echo('heath', 'fell'),
  'honk-valley': honk(), 'honk-valley-fell': honk(undefined, 'fell'), 'honk-tunnel': honk('tunnel'), 'honk-barn': honk('barn'), 'honk-harbour': honk('harbour'),
  'pass-tunnel': tunnel('troll-tunnel'), 'pass-waterfall': tunnel('waterfall'), 'pass-wave': tunnel('wave-tunnel'), 'pass-barn': tunnel('hay-wagon'),
  'pass-hoops': tunnel('balloon-arches'), 'pass-tunnel-rain': tunnel('troll-tunnel', {speed: 30, rain: true}), 'pass-tunnel-room': tunnel('troll-tunnel', {wet: true}),
  'roof-car': {seconds: 8, play: kit => parked(kit, 'cx30')}, 'roof-rover': {seconds: 8, play: kit => parked(kit, 'rover')},
  'roof-tractor': {seconds: 8, play: kit => parked(kit, 'massey')},
}
export { scenes }
