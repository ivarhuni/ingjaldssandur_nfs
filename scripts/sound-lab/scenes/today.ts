// The mixer as it ships in 1.4.0, scene by scene. These are the "before" of the
// other sound lanes and the proof that a move changed nothing.
import { engineSpec } from '../../../src/audio'
import { bridge as bridgeAt } from '../../../src/descent'
import { boomMoment, impactEmits, itemKinds } from '../../../src/item-core'
import { RaceFoley } from '../../../src/racing-foley'
import { terrainFor } from '../../../src/terrain-height'
import { tracks } from '../../../src/tracks'
import { road624 } from '../../../src/road-624'
import { surfaceCycle, surfaceSeconds } from '../cycles'
import { drive, makeRace, type DriveOptions, type Kit, type Loose, type Scene } from '../scene'

// Ten seconds that reach every part of the car: the lights, launch, four
// upshifts, a drift through its three bells and its release, the bottle, a
// touch of the fence, grass, braking with two downshifts, a lift.
const gearTops = [.25, .39, .55, .72, .87, 1]
export function trip(race: Loose, t: number) {
  const p = race.player
  race.countdown = Math.max(0, 1 - t)
  race.time = Math.max(0, t - 1)
  const v = t < 1 ? 0 : t < 8 ? 55 * (1 - Math.exp(-(t - 1) / 2.4)) : Math.max(8, 52 - 24 * (t - 8))
  p.distance += v / 60
  p.speed = v
  let gear = 1
  while (gear < 6 && v / 55 > gearTops[gear - 1] * .95) gear++
  race.gear = gear
  race.rpm = t < 1 ? 900 + 2600 * t : Math.min(7200, 900 + 6300 * v / 55 / gearTops[gear - 1])
  race.throttle = t < 1 ? .4 : t < 8 ? 1 : 0
  p.brake = t > 8.6
  race.drifting = t > 3.2 && t < 5
  race.driftCharge = race.drifting ? (t - 3.2) / 1.8 : 0
  race.driftTier = race.drifting ? Math.min(3, Math.floor((t - 3.2) / .5)) : 0
  p.steer = race.drifting ? .7 : .1 * Math.sin(t)
  p.sideSpeed = race.drifting ? -4 : 0
  p.lateral = 1.5 * Math.sin(t * .8)
  race.miniTurbo = t > 5 && t < 5.8 ? 5.8 - t : 0
  race.miniTurboTier = 3
  race.boostRequested = t > 6 && t < 7
  p.boost = race.miniTurbo > 0 || t > 6.05 && t < 7
  race.impact = t > 7.2 && t < 7.4 ? .7 : 0
  race.impactKind = 'fence'
  race.impactSide = .6
  race.grass = t > 7.5 && t < 8 ? .6 : 0
  race.hop = t > 2.4 && t < 2.6 ? .4 : 0
  race.racers.forEach((other: Loose, i: number) => {
    if (other === p) return
    other.distance = p.distance + (i - 3) * 9 + 6 * Math.sin(t * .7 + i)
    other.lateral = i % 2 ? 2.4 : -2.4
    other.speed = v + 6 * .7 * Math.cos(t * .7 + i)
  })
}
const road = (options: DriveOptions): Scene => ({seconds: 10, play: async kit => { await drive(kit, options, trip) }})

// An item cue alone: the foley and the boom it triggers, no engine.
async function cue(kit: Kit, play: (foley: Loose, race: Loose, game: Loose, t: number) => void, spacing = Infinity) {
  const game = await kit.game(), s = game.studio, race = makeRace({rivals: true})
  race.player.speed = 30
  race.throttle = 1
  const out = s.bus(s.roadLevel), bed = s.bus(out)
  const foley: Loose = new RaceFoley(s, out, race, true, false, false, bed.gain, engineSpec('cx30'),
    (t, kind, intensity, pan) => s.impact(s.booms, t, kind, intensity, {pan}))
  let next = .2
  kit.run(t => { if (t >= next) { next += spacing; play(foley, race, game, t) } })
}
const event = (race: Loose, kind: string, item?: string, owner?: number) =>
  ({id: 1, racer: 0, owner, kind, item, age: 0, distance: race.player.distance, lateral: 0})
const boom = (game: Loose, name: keyof typeof impactEmits, distance: number) => {
  const m = impactEmits[name]
  if (m.audio) game.playImpact(m.kind, m.intensity, {distance})
}

const ground = (options: DriveOptions, squeals: boolean): Scene => ({seconds: surfaceSeconds, surface: {squeals}, play: async kit => {
  await drive(kit, {...options, stem: 'ground', rivals: false, onCourse: false}, (race, t) => {
    const {speed, slip} = surfaceCycle(t), p = race.player
    p.distance += speed / 60
    p.speed = speed
    p.sideSpeed = slip
    race.drifting = slip > 0
    race.throttle = slip > 0 ? 1 : .4
    race.rpm = 4000
    race.gear = 4
  })
}})

function place(where: 'shore' | 'river' | 'heath'): Scene {
  return {seconds: 12, play: async kit => {
    const game = await kit.game({scene: 'tour'})
    const track = where === 'heath' ? road624 : tracks.find(t => t.id === (where === 'shore' ? 'saebol' : 'brekka'))!
    const land = terrainFor(track), from = track.at(track.length * .3).position
    let x = from.x, z = from.z
    if (where === 'shore') z = land.shoreline(x) + 60
    if (where === 'river') {
      // The wettest station of the lap.
      let best = Infinity
      for (let d = 0; d < track.length; d += 8) {
        const p = track.at(d).position, gap = land.riverDistance(p.x, p.z)
        if (gap < best) { best = gap; x = p.x; z = p.z }
      }
    }
    if (where === 'heath') {
      let top = -Infinity
      for (let d = 0; d < track.length; d += 25) { const p = track.at(d).position; if (p.y > top) { top = p.y; x = p.x; z = p.z } }
    }
    kit.run(() => game.tour(track, x, z, .6))
  }}
}

const scenes: Record<string, Scene> = {
  'road-cx30-brekka': road({}),
  // The same ten seconds from the driver's seat.
  'road-cx30-seat': {seconds: 10, play: async kit => { await drive(kit, {}, (race, t, game) => { game.inside = true; trip(race, t) }) }},
  'road-lancer-airport': road({car: 'lancer', course: 'airport'}),
  'road-legacy01-saebol-rain': road({car: 'legacy01', course: 'saebol', rain: true}),
  'road-massey-max-hraun': road({car: 'massey-max', course: 'hraun'}),
  'road-massey-airport-rain': road({car: 'massey', course: 'airport', rain: true}),
  'road-motorbike-hals-winter': road({car: 'motorbike', course: 'hals', winter: true}),
  'road-toggi-624': road({car: 'toggi', course: '624', rivals: false}),
  'road-corolla-backup': road({car: 'corolla', course: 'astun', worklet: false}),
  'road-rover-field': road({car: 'rover', course: '624', rivals: false, onCourse: false}),
  // Over Áin: both deck joints and the river that changes sides.
  'road-cx30-bridge': {seconds: 6, play: async kit => {
    let placed = false
    await drive(kit, {course: '624', rivals: false}, (race, t) => {
      trip(race, 3)
      race.drifting = false; race.driftTier = 0; race.driftCharge = 0
      const p = race.player
      if (!placed) { placed = true; p.distance = bridgeAt - 60 }
      p.speed = 24; p.lateral = 0
      race.time = t + 2
    })
  }},
  // Pause, photo mode, back to the race and out of it.
  'road-cx30-pauses': {seconds: 7, play: async kit => {
    await drive(kit, {}, (race, t, game) => {
      game.mode(t < 2 ? 'race' : t < 3 ? 'pause' : t < 4 ? 'race' : t < 5 ? 'photo' : t < 6 ? 'race' : 'finish')
      trip(race, Math.min(t + 2, 4.5))
    })
  }},
  'cpu-grid': {seconds: 20, play: async kit => { await drive(kit, {festival:true, prime:true}, (race, t) => trip(race, t % 10 < 8 ? 1.5 + t % 10 % 7 : 9)) }},
  'cpu-race': {seconds: 60, play: async kit => { await drive(kit, {}, (race, t) => trip(race, t % 10 < 8 ? 1.5 + t % 10 % 7 : 9)) }},

  'cues-cx30': {seconds: 10, play: async kit => { await drive(kit, {stem: 'cues'}, trip) }},
  'cues-massey': {seconds: 10, play: async kit => { await drive(kit, {stem: 'cues', car: 'massey'}, trip) }},
  'ground-gravel': ground({course: 'brekka'}, false),
  'ground-wet-gravel': ground({course: 'brekka', rain: true}, false),
  'ground-snow': ground({course: 'brekka', winter: true}, false),
  'ground-runway': ground({course: 'airport'}, false),
  // One rival passes 2.5 m to the side at 30 m/s more than the player.
  'pass-30': {seconds: 5, play: async kit => {
    await drive(kit, {stem: 'rivals'}, (race, t) => {
      const p = race.player
      p.speed = 20; p.distance += 20 / 60; race.rpm = 3000; race.gear = 3
      race.racers.forEach((other: Loose, i: number) => {
        if (other === p) return
        other.speed = i === 1 ? 50 : 20
        other.distance = p.distance + (i === 1 ? 30 * (t - 2.5) : 400 + i * 20)
        other.lateral = 2.5
      })
    })
  }},

  'item-pickup': {seconds: 2.4, play: kit => cue(kit, (foley, race, _, t) => foley.item(t, event(race, 'pickup')))},
  'item-reveal': {seconds: 1.6, play: kit => cue(kit, (foley, race, _, t) => foley.item(t, event(race, 'reveal', 'bazooka')))},
  'item-warning': {seconds: 1.4, play: kit => cue(kit, (foley, race, _, t) => foley.item(t, event(race, 'warning', 'homing')))},
  'impact-crash': {seconds: 2.5, takes: 20, strip: true, play: kit => cue(kit, (foley, _, __, t) => foley.contact(t, 'car', 1, 0), 2.5)},
  'impact-boom': {seconds: 4, takes: 6, strip: true, play: kit => cue(kit, (_, __, game) => game.playImpact('boom', 1), 4)},
  'impact-landing': {seconds: 2, takes: 6, strip: true, play: kit => cue(kit, (_, __, game) => game.playImpact('landing', 1), 2)},

  'ambience-shore': place('shore'), 'ambience-river': place('river'), 'ambience-heath': place('heath'),
  'ambience-rain': {seconds: 8, play: async kit => {
    await drive(kit, {rain: true, rivals: false}, (race, t, game) => { trip(race, 1.5); race.player.speed = 0; if (t > .1) game.road.bus.gain.setValueAtTime(0, t) })
  }},
  'score-menu': {seconds: 10, play: async kit => { await kit.game({scene: 'menu', music: .4}) }},
  'score-race': {seconds: 10, play: async kit => {
    const game = await kit.game({scene: 'race', music: .4})
    kit.run(t => { if (t > 8) game.mode('silent') })
  }},
  // Everything the mixer itself plays: horns, chimes, tricks, town, menu.
  'voices-story': {seconds: 14, play: async kit => {
    await drive(kit, {rivals: false}, (race, t, game) => {
      const i = Math.round(t * 60)
      race.player.speed = 0; race.rpm = 900; race.throttle = 0
      const horns = ['car', 'tractor', 'rover', 'bike', 'aircraft', 'radio', 'bleat']
      if (i % 48 === 12 && horns[(i - 12) / 48]) game.horn(horns[(i - 12) / 48])
      if (i === 360) game.chime(740)
      if (i === 400) game.chime(660, 'flute')
      ;[0, 1, 2, 'out'].forEach((kind, k) => { if (i === 430 + k * 50) game.trick(kind, .8, k % 2 ? .4 : -.4) })
      ;['break', 'topple', 'tyre', 'solid'].forEach((kind, k) => { if (i === 640 + k * 35) game.town(kind, .9, .2) })
      if (i === 300) game.studio.dialogue(true)
      if (i === 330) game.studio.dialogue(false)
      if (i === 790) game.studio.setPiece(game.road.booms, t, 'jump', .8, 1)
    })
  }},
  'voices-menu': {seconds: 8, play: async kit => {
    const game = await kit.game({scene: 'menu'})
    const cues = ['engine', 'brake', 'slam', 'deal', 'plate', 'forward', 'backward', 'land']
    kit.run((_, i) => {
      ;['move', 'back', 'confirm', 'success'].forEach((name, k) => { if (i === 6 + k * 25) game.ui(name) })
      cues.forEach((name, k) => { if (i === 140 + k * 40) game.cue(name) })
    })
  }},
}
for (const kind of itemKinds) {
  scenes['item-' + kind + '-fire'] = {seconds: 2.5, play: kit => cue(kit, (foley, race, game, t) => {
    foley.item(t, event(race, 'use', kind))
    if (kind !== 'shield' && kind !== 'turbo') boom(game, 'launch', 0)
  })}
  // A hit 12 m ahead, thrown by the player.
  if (!['shield', 'turbo', 'ride', 'jet'].includes(kind)) scenes['item-' + kind + '-hit'] = {seconds: 4, play: kit => cue(kit, (foley, race, game, t) => {
    foley.item(t, {...event(race, 'hit', kind, 0), racer: 1, distance: race.player.distance + 12})
    boom(game, boomMoment(kind), 12)
  })}
}
export { scenes }
