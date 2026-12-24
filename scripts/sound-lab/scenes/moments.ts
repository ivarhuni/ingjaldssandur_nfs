// Big moments inside a whole race: engine, tyres, rivals, valley and the blow on
// top, as a player hears them. They show what an isolated cue cannot: whether a
// blast still stands clear of an engine at full load, what comes back from the
// mountains afterwards, and what the mix does with the room it leaves.
import { makeTune } from '../../../src/cars'
import { ear, leaveWorld, placeEar } from '../../../src/ear'
import { boomMoment, impactEmits, type ItemKind } from '../../../src/item-core'
import { coursePieces } from '../../../src/set-piece-director'
import { allBaked, baking } from '../../../src/sound-kernel'
import { RoughBody } from '../../../src/rough-body'
import { trailAt, type TrailKind } from '../../../src/rough-plan'
import { RoughRun } from '../../../src/rough-run'
import { makeTrackFrame, racingTracks } from '../../../src/tracks'
import { drive, makeRace, type DriveOptions, type Loose, type Scene } from '../scene'

baking.budgetMs = Infinity

const cruise = (race: Loose, t: number, speed: number, from: number) => {
  race.countdown = 0
  race.time = 5 + t
  race.gear = 4
  race.rpm = 5300 + 250 * Math.sin(t)
  race.throttle = 1
  race.player.speed = speed
  race.player.distance = from + speed * t
  race.racers.forEach((r: Loose, i: number) => { if (r !== race.player) { r.distance = race.player.distance + (i - 3) * 14 + 5; r.lateral = i % 2 ? 2.4 : -2.4; r.speed = speed } })
}
interface Play { event(kind: string, more?: Loose): void; boom(kind: ItemKind, distance: number, delay?: number, pan?: number): void; race: Loose; game: Loose; t: number }
type Cue = readonly [at: number, play: (p: Play) => void]

function moment(seconds: number, options: DriveOptions, cues: readonly Cue[], more: (race: Loose, t: number) => void = () => {}, from = 300, speed = 45): Scene {
  return {seconds, play: async kit => {
    leaveWorld()
    let id = 1, next = 0
    const {game} = await drive(kit, {prime: true, ...options}, (race, t, game) => {
      cruise(race, t, speed, from)
      const {items} = race
      if (t < .02) { Object.defineProperty(items, 'legacyDeck', {value: false, configurable: true}); items.events.length = items.shots.length = 0 }
      for (const e of items.events) e.age += 1 / 60
      const play: Play = {race, game, t,
        event(kind, {item = null, racer = 0, ahead = 0, side = 0, ...rest} = {}) {
          items.events.push({id: id++, kind, racer, item, age: 0, distance: race.player.distance + ahead, lateral: race.player.lateral + side, ...rest})
        },
        boom(kind, distance, delay = 0, pan = 0) { const m = impactEmits[boomMoment(kind)]; game.playImpact(m.kind, m.intensity, {distance, pan}, {delay}) },
      }
      while (next < cues.length && t >= cues[next][0]) cues[next++][1](play)
      more(race, t)
    })
    await allBaked()
    void game
  }}
}

const blast: readonly Cue[] = [
  [1.5, p => { p.event('use', {item: 'bazooka'}); const m = impactEmits.launch; p.game.playImpact(m.kind, m.intensity, {distance: 0}, {delay: .06}) }],
  [2.3, p => { p.event('blast', {item: 'bazooka', racer: 1, owner: 0, ahead: 40}); p.event('hit', {item: 'bazooka', racer: 1, owner: 0, ahead: 40}); p.boom('bazooka', 40, 0, .1) }],
]
const crash = (kind: string) => (race: Loose, t: number) => {
  race.impact = t > 1.5 ? .9 * Math.exp(-(t - 1.5) * 4) : 0
  race.impactKind = kind
  race.impactSide = .7
}
// The first jump of a course, driven over from 80 m before the lip.
function jump(course: string, car: DriveOptions['car'], options: DriveOptions = {}): Scene {
  return {seconds: 6, play: async kit => {
    leaveWorld()
    let from = NaN
    await drive(kit, {prime: true, rivals: false, festival: true, course, car, ...options}, (race, t) => {
      if (!Number.isFinite(from)) from = (coursePieces(race.track).find(p => p.kind === 'air')?.start ?? 400) - 80
      cruise(race, t, 40, from)
    })
    await allBaked()
  }}
}

// Off the road and along a string of golden shoes: the real toys, the real
// springs and the real leap home, driven along the way the shoes show.
function heath(course: string, kind: TrailKind, car: DriveOptions['car'], options: DriveOptions = {}): Scene {
  const speed = car === 'massey' ? 20 : 36
  return {seconds: car === 'massey' ? 18 : 13, play: async kit => {
    leaveWorld()
    let run: RoughRun | undefined, body: RoughBody | undefined, start = 0, last = 0
    const frame = makeTrackFrame()
    await drive(kit, {prime: true, festival: true, course, car, ...options}, (race, t) => {
      race.rough = run ??= new RoughRun(race.track, race.racers.length)
      body ??= new RoughBody()
      const trail = run.plan.trails.find(q => q.kind === kind) ?? run.plan.trails[0]
      start ||= trail.start - 40
      cruise(race, t, speed, start)
      const p = race.player, dt = t - last, before = p.lateral
      last = t
      const inside = p.distance > trail.start && p.distance < trail.end + 6
      p.lateral = inside ? trailAt(trail.line, p.distance).x : p.lateral * .97
      p.sideSpeed = dt > 0 ? (p.lateral - before) / dt : 0
      const out = Math.max(0, Math.min(1, (Math.abs(p.lateral) - p.limit) / 2.2))
      p.heath = race.grass = out
      if (dt > 0) {
        body.step(dt, race.track, race.track.at(p.distance, frame), p, out)
        run.move(dt, race.time, 0, p, {throw: up => body!.throw(up), rocket: (s, up) => { p.boost = s > 0; body!.throw(up) }, soap: 0, leap: 0, fill() {}, gift() {}, helped: true})
        run.roll(dt, race.time, race.racers, 1)
      }
    })
    await allBaked()
  }}
}

// The grid: three lamps, everybody's pedal, green, and the first four seconds.
function start(course: string, car: DriveOptions['car'], options: DriveOptions = {}): Scene {
  return {seconds: 8, play: async kit => {
    leaveWorld()
    let gone = false, v = 0
    await drive(kit, {prime: true, festival: true, course, car, ...options}, (race, t, game) => {
      race.countdown = Math.max(0, 3.4 - t)
      race.time = Math.max(0, t - 3.4)
      const green = race.countdown === 0
      if (green && !gone) { gone = true; game.festive?.('spray') }
      race.throttle = green ? 1 : t > 1.2 && t < 1.5 || t > 2.6 ? .8 : 0
      if (green) v += (13 - v * .16) / 60
      race.gear = 1 + Math.min(3, Math.floor(v / 13))
      race.rpm = green ? 3600 + 3400 * (v / 13 % 1) : 900 + 4200 * race.throttle
      race.racers.forEach((r: Loose, i: number) => { r.speed = v * (r === race.player ? 1 : .92 + .02 * (i % 5)); r.distance += r.speed / 60 })
    })
    await allBaked()
  }}
}

// The show after the race: shells over the valley, and paper.
const show: Scene = {seconds: 11, play: async kit => {
  leaveWorld()
  const at = (metres: number, side: number, up: number) => ({x: ear.x + ear.rightZ * metres + ear.rightX * side, y: ear.y + up, z: ear.z - ear.rightX * metres + ear.rightZ * side})
  const shells = [[.6, 'peony', 110, -40, 60], [1.9, 'willow', 170, 60, 80], [3.3, 'crackle', 140, -90, 70], [4.6, 'peony', 260, 30, 95], [5.4, 'star', 120, 20, 60], [6.6, 'willow', 150, -30, 70]] as const
  let next = 0, up = 0, paper = false
  await drive(kit, {prime: true, festival: true, course: 'brekka'}, (race, t, game) => {
    if (!t) game.curtain?.()
    race.countdown = 0; race.time = 90 + t; race.throttle = 0; race.rpm = 900
    for (const r of race.racers) r.speed = 0
    placeEar(0, 24, 0, 1, 0)
    if (up < shells.length && t >= shells[up][0]) { game.festive ? game.festive('mortar', undefined, shells[up][3] / 120) : game.sceneCue('thump', {gain: .5}); up++ }
    if (next < shells.length && t >= shells[next][0] + 1.05) { const [, kind, metres, side, high] = shells[next++]; game.festive ? game.festive(kind, at(metres, side, high)) : game.sceneCue('pops', {gain: .7}) }
    if (!paper && t > 8.6) { paper = true; game.festive ? game.festive('paper') : game.sceneCue('pop', {gain: 1}) }
  })
  await allBaked()
}}

// A shower goes over while one drives, and lightning far away before that.
const storm: Scene = {seconds: 15, play: async kit => {
  leaveWorld()
  await drive(kit, {prime: true, festival: true, course: 'alfadalur', rain: true, rivals: false, car: 'volvo'}, (race, t, game) => {
    cruise(race, t, 16, 300)
    race.throttle = .2; race.rpm = 2300
    game.sky?.(t < 7 ? 1 : Math.max(0, 1 - (t - 7) / 3), {x: .6, z: -.8, w: t > .5 && t < .9 ? 1 : 0})
  })
  await allBaked()
}}

// The whole mix without the songs, on every course and in every weather, driven
// the same way: is one of them louder than the others?
function mix(course: string, car: DriveOptions['car'], options: DriveOptions = {}): Scene {
  return {seconds: 12, play: async kit => {
    leaveWorld()
    await drive(kit, {prime: true, festival: true, course, car, ...options}, (race, t) => {
      race.countdown = 0; race.time = 5 + t
      // Up through two gears, a bend with some slide, a straight.
      const bend = t > 5 && t < 7.5, v = Math.min(46, 20 + 7 * t) * (bend ? .72 : 1), up = Math.min(3, Math.floor(v / 14))
      race.throttle = bend ? .45 : 1; race.gear = 2 + up; race.rpm = 3400 + 3300 * (v / 14 % 1)
      const p = race.player
      p.speed = v; p.distance = 240 + 30 * t; p.sideSpeed = bend ? 4 : 0; race.drifting = bend
      race.racers.forEach((r: Loose, i: number) => { if (r !== p) { r.distance = p.distance + (i - 3) * 13 + 6 * Math.sin(t * .7 + i); r.lateral = i % 2 ? 2.4 : -2.4; r.speed = v } })
    })
    await allBaked()
  }}
}
// Two on one sofa: both drive flat out, then only the left one, then only the right.
const sofa: Scene = {seconds: 12, play: async kit => {
  leaveWorld()
  const game = await kit.game({scene: 'menu'}), a = makeRace({festival: true, course: 'brekka'}), b = a.addLocalDriver(makeTune(a.racers[1].car))
  game.prepareRace(a); game.primeRace?.(a, b); game.mode('race')
  a.countdown = b.countdown = 0
  kit.run(t => {
    for (const [i, r] of [a, b].entries()) {
      const on = t < 4 || (i ? t > 8 : t < 8), p = r.player
      r.time = 5 + t; r.gear = 3; r.throttle = on ? 1 : 0
      r.rpm = on ? 5200 + 500 * Math.sin(t * 1.3 + i) : 900
      p.speed = on ? 38 : 0
      p.distance = 300 + 30 * t - 6 * i; p.lateral = i ? 2.2 : -2.2
    }
    a.racers.forEach((r: Loose, i: number) => { if (i > 1) { r.distance = a.player.distance + 14 * (i - 3); r.speed = 38; r.lateral = i % 2 ? 2.4 : -2.4 } })
    game.update(1 / 60, a, true, undefined, b)
  })
  await allBaked()
}}

const drivers: readonly DriveOptions['car'][] = ['cx30', 'lancer', 'volvo', 'massey', 'motorbike', 'rover', 'legacy01', 'corolla', 'toggi', 'lundi', 'massey-max']
export const scenes: Record<string, Scene> = {
  'moment-start-brekka': start('brekka', 'cx30'), 'moment-start-massey': start('hraun', 'massey'),
  'moment-show': show, 'moment-storm': storm, 'mix-split': sofa,
  // One car on every course, then every car on one course, then the weathers.
  ...Object.fromEntries(racingTracks.map(track => ['mix-on-' + track.id, mix(track.id, 'cx30')])),
  ...Object.fromEntries(drivers.map(car => ['mix-by-' + car, mix('brekka', car)])),
  'mix-in-rain': mix('brekka', 'cx30', {rain: true}), 'mix-in-winter': mix('brekka', 'cx30', {winter: true}), 'mix-in-winter-airport': mix('airport', 'cx30', {winter: true}),
  'moment-blast-brekka': moment(8, {course: 'brekka', festival: true}, blast),
  'moment-blast-hraun': moment(8, {course: 'hraun', festival: true, car: 'lancer'}, blast),
  'moment-blast-airport': moment(8, {course: 'airport', festival: true, car: 'motorbike'}, blast),
  'moment-blast-winter': moment(8, {course: 'hals', festival: true, winter: true, car: 'rover'}, blast),
  'moment-blast-rain': moment(8, {course: 'alfadalur', festival: true, rain: true, car: 'massey'}, blast),
  'moment-crash-fence': moment(5, {rivals: true}, [], crash('fence')),
  'moment-crash-steel': moment(5, {rivals: true}, [], crash('steel')),
  'moment-crash-car': moment(5, {rivals: true}, [], crash('car')),
  'moment-heath-bales': heath('brekka', 'bales', 'cx30'),
  'moment-heath-garden': heath('brekka', 'garden', 'volvo'),
  'moment-heath-match': heath('brekka', 'match', 'lancer'),
  'moment-heath-bog': heath('brekka', 'bog', 'motorbike'),
  'moment-heath-shore': heath('saebol', 'shore', 'rover'),
  'moment-heath-winter': heath('brekka', 'bales', 'cx30', {winter: true}),
  'moment-heath-massey': heath('brekka', 'bales', 'massey'),
  'moment-jump-brekka': jump('brekka', 'cx30'), 'moment-jump-massey': jump('hraun', 'massey'),
}
