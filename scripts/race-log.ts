// Whole races without a picture, written down second by second: who is where, who
// passes whom, who is hit by what, and how alone somebody drives. Seven pairs of
// hands stand in for the people on the sofa. The numbers of the field (par, fold,
// gift in src/rival-minds.ts) are fitted with it, never by eye.
//
//   npx tsx scripts/race-log.ts                                 165 races, the table
//   npx tsx scripts/race-log.ts --hands pedal+afi,child+afi     two on one sofa
//   npx tsx scripts/race-log.ts --hands club --seeds 624 --tracks brekka,hals
//   npx tsx scripts/race-log.ts --slow .02                      the same hands in a car that loses 2 percent
//   npx tsx scripts/race-log.ts --fit club                      par, turned until the wins are in the aim
//   --jobs 4  --out rows.json  --read rows.json  --level '{"par":1.07}'  --rules 2 --help-corner 1.8
import { spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cars, makeTune } from '../src/cars'
import { courseCard } from '../src/course-cards'
import { styleTag } from '../src/item-style'
import { Race } from '../src/race'
import { raceStunts } from '../src/race-stunts'
import { fieldLevels, type FieldLevel } from '../src/rival-minds'
import { roughPlan, type Trail } from '../src/rough-plan'
import { rules } from '../src/rules'
import { SplitRace } from '../src/split-race'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Car, Drive } from '../src/types'

export const dt = 1 / 120
type Pad = { -readonly [K in keyof Drive]: Drive[K] } & { item: boolean, itemBack: boolean, itemNext: boolean }
const blank = (): Pad => ({ throttle: 0, brake: 0, steer: 0, clutch: 0, boost: false, handbrake: false, item: false,
  itemBack: false, itemNext: false, shiftUp: false, shiftDown: false, reset: false })
const dice = (s: number) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
const at = makeTrackFrame()
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

type Hand = (race: Race, pad: Pad) => void
export type HandName = 'pedal' | 'child' | 'wanderer' | 'afi' | 'rookie' | 'club' | 'pro'
export const hands: Record<HandName, { level: 'rookie' | 'club' | 'pro', assist: boolean, make(seed: number): Hand }> = {
  // A four-year-old who holds the pedal down and nothing else.
  pedal: { level: 'rookie', assist: true, make: () => (_, pad) => { pad.throttle = 1 } },
  // The same child who has seen that the stick does something: late, all or nothing, a fifth of it at random.
  child: { level: 'rookie', assist: true, make: seed => {
    const roll = dice(seed * 7 + 3)
    let next = 0, want = 0
    return (race, pad) => {
      pad.throttle = 1
      const items = race.items.player
      if (race.time >= next) {
        const p = race.player, s = p.speed, k = race.track.at(p.distance + s * .05, at).curvature * s * s
        const lean = (k * .46 - 5 * p.lateral) / (22 * p.car.grip)
        want = roll() < .22 ? (roll() < .5 ? -1 : 1) : Math.abs(lean) > .3 ? Math.sign(lean) : 0
        next = race.time + .35 + roll() * .45
      }
      pad.steer = want
      pad.item = !!items.held && !items.rolling && roll() < .006
    }
  } },
  // The child out in the heath: he goes along with every other string of horseshoes and comes home where it ends.
  wanderer: { level: 'rookie', assist: true, make: seed => {
    const child = hands.child.make(seed), roll = dice(seed * 17 + 9)
    let trail: Trail | undefined, asked = -1
    return (race, pad) => {
      child(race, pad)
      const p = race.player, lap = race.track.length, s = ((p.distance % lap) + lap) % lap
      if (!trail) {
        const { trails } = roughPlan(race.track, false), i = trails.findIndex(t => s >= t.start - 25 && s < t.start + 10)
        const key = Math.floor(p.distance / lap) * trails.length + i
        if (i < 0 || key === asked) return
        asked = key
        if (roll() < .5) trail = trails[i]
        if (!trail) return
      }
      const home = s > trail.end - 8
      pad.steer = home ? -trail.side : p.heath > .5 ? 0 : trail.side
      if (home && !p.heath || s > trail.end + 80 || s < trail.start - 80) trail = undefined
    }
  } },
  // Grandfather: calm hands, steers round cars, fires what he has after a moment, no slides, no nitro.
  afi: { level: 'rookie', assist: true, make: seed => {
    const roll = dice(seed * 13 + 1)
    return (race, pad) => {
      const p = race.player, s = p.speed, k = race.track.at(p.distance + s * .14, at).curvature * s * s
      const items = race.items.player
      pad.throttle = 1
      pad.steer = clamp((k * .46 + 9 * (around(race, 0, 34) - p.lateral) - 3.2 * p.sideSpeed) / (22 * p.car.grip), -1, 1)
      pad.item = !!items.held && !items.rolling && roll() < .008
    }
  } },
  // Grown-ups without help: they aim at pads and cogs, use the nitro on straights and slide in long bends.
  // The one on Rookie brakes early, slides nowhere and forgets the nitro.
  rookie: { level: 'rookie', assist: false, make: seed => grown(seed, .3, .3, .86) },
  club: { level: 'club', assist: false, make: seed => grown(seed, .25, .5) },
  pro: { level: 'pro', assist: false, make: seed => grown(seed, .1, .8) },
}

// The side of the car in front with more room, or where he already wanted to be.
function around(race: Race, aim: number, reach: number) {
  const p = race.player
  let near = reach, car: Race['player'] | undefined
  for (const o of race.racers) {
    if (o === p || o.finished !== null) continue
    const g = o.distance - p.distance
    if (g > 1 && g < near && o.speed < p.speed + 1 && Math.abs(o.lateral - aim) < o.halfWidth + p.halfWidth + .5) { near = g; car = o }
  }
  if (!car) return aim
  const room = race.track.width / 2 - 1.4, margin = car.halfWidth + p.halfWidth + .8, a = car.lateral - margin, b = car.lateral + margin
  return a > -room && (b > room || Math.abs(a - p.lateral) < Math.abs(b - p.lateral)) ? a : Math.min(b, room)
}

function grown(seed: number, every: number, skill: number, nerve = 1): Hand {
  const roll = dice(seed * 31 + 5), out = blank()
  let next = 0, slide = 0
  return (race, pad) => {
    if (race.time >= next) {
      next = race.time + every
      const p = race.player, turn = p.car.grip * 22, s = p.speed
      const curve = (ahead: number) => race.track.at(p.distance + ahead, at).curvature
      const bend = curve(s * .18), apex = clamp(bend * 170, -1.7, 1.7)
      let limit = Infinity
      for (let ahead = 0; ahead < 140; ahead += 7)
        limit = Math.min(limit, Math.sqrt(turn / .64 / Math.max(Math.abs(curve(ahead + 3)), 1e-6) + 26 * ahead))
      limit *= nerve
      const braking = s > limit
      const aim = around(race, !braking && limit > s + 2 ? race.items.line(0, p.distance, p.lateral, apex) : apex, 30)
      const steering = .89 * bend * s * s / (30 * p.car.grip) + .2 * (aim - p.lateral) - .115 * p.sideSpeed + (roll() - .5) * (1 - skill) * .5
      out.steer = clamp(steering, -1, 1)
      out.throttle = braking ? 0 : 1
      out.brake = braking ? 1 : 0
      out.boost = nerve === 1 && s > 15 && limit > s + 5
      let arc = 0
      while (arc < 90 && curve(arc + 3) * Math.sign(bend) * s * s >= 5) arc += 7
      if (!slide && nerve === 1 && Math.abs(bend) * s * s > 7 && arc > s * .8 && Math.abs(steering) > .35 && s > 17) slide = Math.sign(bend)
      if (slide && (Math.sign(bend) !== slide || arc < s * .25 || race.driftTier >= 2 && limit > s + 6)) slide = 0
      out.handbrake = !!slide
      if (slide) out.steer = clamp((steering / 1.24 - .23 * slide) / .77, -1, 1)
      const items = race.items.player
      out.item = !!items.held && !items.rolling && (race.items.inRange || roll() < .06)
    }
    Object.assign(pad, out)
  }
}

export interface RaceOptions {
  car?: Car['id']
  // Share of his speed that a slower car loses a second.
  slow?: number
  // Overrides of the field's numbers, for fitting.
  level?: Partial<FieldLevel>
  laps?: number
}

// What an event is worth to somebody who watches: his own count in full, others' that he can see for two fifths.
const openingAt = [5, 10, 15, 20, 30, 45, 60]
const windowOf = ['pass', 'passed', 'ihit', 'hitme', 'block', 'catch', 'draft', 'bump', 'shave', 'warning']

export type RaceRow = ReturnType<typeof drive>
export function drive(trackId: string, script: string, seed: number, options: RaceOptions = {}) {
  const course = racingTracks.find(t => t.id === trackId)
  if (!course) throw new RangeError('No circuit ' + trackId)
  const track = options.laps ? { ...course, laps: options.laps } : course
  const [one, two] = script.split('+') as HandName[]
  const { level, assist, make } = hands[one], car = cars.find(c => c.id === (options.car ?? 'cx30'))!
  const name = assist ? 'family' : level, kept = fieldLevels[name]
  if (options.level) fieldLevels[name] = { ...kept, ...options.level }
  const race = new Race(track, car, makeTune(car), false, level, 0, assist, undefined, undefined, false, 12, 'aron')
  const pair = two ? new SplitRace(race, makeTune(cars.find(c => c.id === 'massey')!), 'joi') : undefined
  fieldLevels[name] = kept
  race.items.setSeed(seed)
  race.seedGrid(seed)
  const minds = race.minds!, me = race.player, mate = pair?.second
  const hand = make(seed), pad = blank(), hand2 = two && hands[two].make(seed + 9), pad2 = blank()
  const finish = track.length * track.laps

  const events: { t: number, k: string }[] = [], did: Record<string, Record<string, number>> = {}
  const note = (k: string) => events.push({ t: race.time, k })
  const sides = new Map<number, number>(), shaved = new Map<number, number>()
  let itemSeen = 0, mindSeen = 0, impact = 0, place = 0, changed = 0, changes = 0, ahead = 0, led = 0, leader = -1, leads = 0
  let ticks = 0, alone = 0, crowd = 0, view = 0, seen = 0, hidden = 0, worst = 0, lateHidden = 0, front = 0
  const away = new Set<number>(), goers = new Set<number>()
  let calm = 0, longest = 0, out = 0, outNear = 0, trips = 0, warned = -9, silent = 0
  // Which side of a fork the rivals take.
  const branches = new Map<number, number>()
  let took = 0, quick = 0
  let tracks = 0, sofaTicks = 0, sofaNear = 0
  // His place after so many seconds: is the opening a feast or a queue?
  const opening: number[] = []
  const apart: number[] = []
  // His place where the honest last stretch begins.
  let eve = 0
  let firstHome: number | undefined

  while ((pair ? !pair.done : me.finished === null) && race.time < 900) {
    if (me.finished === null) hand(race, pad)
    if (mate) {
      if (mate.player.finished === null) hand2!(mate, pad2)
      pair!.step(dt, pad, pad2)
      if (Math.max(race.time, mate.time) > 8 && firstHome === undefined) {
        const gap = Math.abs(me.distance - mate.player.distance)
        sofaTicks++
        if (gap < 60) sofaNear++
        if (sofaTicks % 120 === 0) apart.push(gap)
        if (me.finished !== null || mate.player.finished !== null) firstHome = gap
      }
    } else race.step(dt, pad)
    if (me.finished !== null || race.time <= 0) continue
    if (options.slow) me.speed *= 1 - options.slow * dt
    const d = me.distance
    if (race.time >= openingAt[opening.length]) opening.push(race.position)
    if (!eve && d > finish * .96) eve = race.position
    for (let j = 1; j < race.racers.length; j++) {
      const o = race.racers[j]
      if (o === mate?.player || !o.branch === !branches.get(j)) continue
      branches.set(j, o.branch)
      const at = o.distance % track.length, fork = o.branch && raceStunts(track).forks.find(f => at >= f.start && at <= f.end)
      if (fork) { took++; if (o.branch === fork.fastSide) quick++ }
    }
    let near60 = 0, near15 = 0
    for (let j = 1; j < race.racers.length; j++) {
      const o = race.racers[j], g = o.distance - d, was = sides.get(j)
      sides.set(j, g)
      if (o.finished !== null) continue
      if (o !== mate?.player && (o.heath ?? 0) > .5 !== away.has(j)) {
        if (!away.delete(j)) { away.add(j); trips++; goers.add(j * 100 + Math.floor(o.distance / track.length)) }
      }
      if (Math.abs(g) < 60) near60++
      if (g > 0 && g < 15 && !o.heath) near15++
      if (was === undefined) continue
      if (Math.sign(was) !== Math.sign(g) && Math.abs(g) < 20) note(g < 0 ? 'pass' : 'passed')
      const room = Math.abs(o.lateral - me.lateral) - o.halfWidth - me.halfWidth
      if (Math.abs(g) < 4.5 && room > 0 && room < .8 && Math.abs(o.speed - me.speed) > 5 && (shaved.get(j) ?? -9) < race.time - 3) {
        shaved.set(j, race.time)
        note('shave')
      }
    }
    if (race.time > 8) {
      ticks++
      if (!near60) alone++
      if (near15 > 2) crowd++
      if (minds.scenes.carried[0] > .5) tracks++
      if (me.heath > .5) { out++; if (near60) outNear++ }
      let best = 0
      for (let j = 1; j < race.racers.length; j++) if (race.racers[j].distance > race.racers[best].distance) best = j
      if (best !== leader) { if (leader >= 0) leads++; leader = best }
      const now = race.position
      if (now === 1) led++
      else front = race.time
      if (now !== place) { if (place) { changes++; changed = race.time } place = now }
      for (const mind of minds.minds) {
        const o = race.racers[mind.slot], g = o.distance - d
        if (o === mate?.player || o.finished !== null || g < 0 || g > 130) continue
        seen++
        if (Math.abs(mind.hidden) > .05) hidden++
        worst = Math.max(worst, Math.abs(mind.hidden))
        if (d > finish * .97) lateHidden = Math.max(lateHidden, Math.abs(mind.hidden))
      }
    }
    for (const e of minds.events) if (e.id > mindSeen) {
      mindSeen = e.id
      const o = race.racers[e.racer], g = o.distance - d, who = minds.minds[e.racer - 1]?.sheet.id
      if (who && (e.on === 0 || g > -7 && g < 130)) { (did[who] ??= {})[e.kind] = (did[who]?.[e.kind] ?? 0) + 1; view++ }
    }
    for (const e of race.items.events) if (e.id > itemSeen) {
      itemSeen = e.id
      const mine = e.racer === 0
      if (e.kind === 'hit') {
        if (mine) { note('hitme'); if (warned < race.time - 1.6) silent++ } else if (e.owner === 0) note('ihit')
      } else if (e.kind === 'warning' && mine) { warned = race.time; note('warning') }
      else if (e.kind === 'block' && mine) note('block')
      else if (e.kind === 'style' && mine) {
        const tags = e.tags ?? 0
        if (tags & styleTag.draft) note('draft')
        else if (tags & styleTag.catch) note('catch')
      }
    }
    if (race.items.player.warning && race.items.player.held === null) warned = race.time
    if (race.impact > impact + .05 && race.impactKind === 'car') note('bump')
    impact = race.impact
    calm = events.length && events[events.length - 1].t > race.time - dt * 1.5 && windowOf.includes(events[events.length - 1].k) ? 0 : calm + dt
    if (race.time > 40) longest = Math.max(longest, calm)
  }
  // Ten seconds of race, moved on by five: how many hold nothing that another car did to him?
  let windows = 0, empty = 0
  for (let t = 40; t + 10 <= race.time; t += 5) {
    windows++
    if (!events.some(e => e.t >= t && e.t < t + 10 && windowOf.includes(e.k))) empty++
  }
  const count = (k: string) => events.filter(e => e.k === k).length
  const rest = race.racers.filter(o => o !== me && o !== mate?.player)
  const near = Math.min(...rest.map(o => o.finished === null ? Math.abs(finish - o.distance) : Math.abs(o.finished - me.finished!) * 45))
  const time = me.finished ?? race.time
  return {
    track: trackId, script, seed, time, place: race.position, places: race.racers.map(o => o.finished),
    front: race.position === 1 ? front : time, led: led / ticks, leads, alone: alone / ticks, changes: changes / ticks / dt * 60, last: time - changed,
    near, crowd: crowd / ticks, empty: windows ? empty / windows : 0, longest, silent,
    by: count('ihit'), on: count('hitme'), passes: count('pass'), bumps: count('bump'), warnings: count('warning'),
    hidden: seen ? hidden / seen : 0, worst, lateHidden, earned: minds.earned.map(Math.round), wobble: minds.wobble[0], pace: minds.pace.map(x => +x.toFixed(3)), view, did,
    // Seconds he was out in the heath, how much of that with company within 60 m, and how many rivals went out in a lap.
    heath: { seconds: out * dt, near: out ? outNear / out : 1, trips: trips / track.laps, goers: goers.size / track.laps },
    mate: mate ? { place: mate.position, time: mate.player.finished, apart: apart.sort((a, b) => a - b)[apart.length >> 1], home: firstHome, near: sofaNear / sofaTicks } : undefined,
    // Seconds he was carried along in Eyrún's wheel tracks.
    tracks: tracks * dt, quick: took ? quick / took : undefined, eve, opening, pieces: courseCard(track)?.pieces?.length ?? 0, forks: raceStunts(track).forks.length,
  }
}

const mean = (rows: readonly RaceRow[], f: (r: RaceRow) => number) => rows.reduce((n, r) => n + f(r), 0) / rows.length
const median = (rows: readonly RaceRow[], f: (r: RaceRow) => number) => rows.map(f).sort((a, b) => a - b)[rows.length >> 1]

export function table(rows: readonly RaceRow[]) {
  const pct = (v: number) => (v * 100).toFixed(v < .01 && v ? 2 : 0) + '%'
  const out: string[] = []
  for (const script of new Set(rows.map(r => r.script))) {
    const own = rows.filter(r => r.script === script), places = Array.from({ length: 12 }, (_, i) => own.filter(r => r.place === i + 1).length)
    while (places.at(-1) === 0) places.pop()
    out.push(script.padEnd(10) + [
      own.length + ' races', 'places ' + places.join(' '), 'average ' + mean(own, r => r.place).toFixed(2),
      'time ' + median(own, r => r.time).toFixed(0) + ' s', 'front from ' + median(own, r => r.front).toFixed(0), 'leads ' + pct(mean(own, r => r.led)),
      'alone ' + pct(mean(own, r => r.alone)), 'changes ' + mean(own, r => r.changes).toFixed(1) + '/min', 'last ' + median(own, r => r.last).toFixed(0) + ' s',
      'near ' + median(own, r => r.near).toFixed(0) + ' m', 'hits ' + mean(own, r => r.by).toFixed(1) + ' by, ' + mean(own, r => r.on).toFixed(1) + ' on, ' + mean(own, r => r.silent).toFixed(1) + ' silent',
      'bumps ' + mean(own, r => r.bumps).toFixed(0), 'empty ' + pct(mean(own, r => r.empty)), 'crowd ' + pct(mean(own, r => r.crowd)),
      'hidden ' + pct(mean(own, r => r.hidden)) + ' worst ' + Math.max(...own.map(r => r.worst)).toFixed(3) + ' late ' + Math.max(...own.map(r => r.lateHidden)).toFixed(3),
      'wobble ' + own.map(r => (r.wobble ?? 0).toFixed(3)).sort().filter((_, i, a) => !(i % Math.ceil(a.length / 6))).join(' '), 'at the last stretch ' + mean(own, r => r.eve).toFixed(1), 'opening ' + openingAt.map((_, i) => mean(own, r => r.opening[i] ?? r.place).toFixed(1)).join(' '), 'earned ' + median(own, r => r.earned[0]), 'heath ' + mean(own, r => r.heath.seconds).toFixed(0) + ' s, near ' + pct(mean(own, r => r.heath.near)) + ', rivals ' + mean(own, r => r.heath.goers).toFixed(1) + ' a lap on ' + mean(own, r => r.heath.trips).toFixed(1) + ' strings',
      'plays ' + (['quarrel', 'bump', 'wave', 'sheep'] as const).map(k => k + ' ' + pct(mean(own, r => Number(Object.values(r.did).some(d => d[k]))))).join(', ') + ', quick side of a fork ' + pct(mean(own.filter(r => r.quick !== undefined), r => r.quick!)) + ', in her tracks ' + mean(own, r => r.tracks).toFixed(1) + ' s',
      ...own[0].mate ? ['sofa ' + median(own, r => r.mate!.apart).toFixed(0) + ' m apart, ' + median(own, r => r.mate!.home!).toFixed(0) + ' m at the line, within 60 m ' + pct(mean(own, r => r.mate!.near)) +
        ', second seat ' + mean(own, r => r.mate!.place).toFixed(1)] : [],
    ].join(' | '))
  }
  return out.join('\n')
}

/** What each driver did in sight, in a race in which he started. */
export function habits(rows: readonly RaceRow[]) {
  const sum: Record<string, Record<string, number>> = {}
  for (const row of rows) for (const [who, what] of Object.entries(row.did)) {
    const own = sum[who] ??= { races: 0 }
    own.races++
    for (const [k, n] of Object.entries(what)) own[k] = (own[k] ?? 0) + n
  }
  return Object.entries(sum).map(([who, own]) => who.padEnd(10) + Object.entries(own).filter(([k]) => k !== 'races').sort()
    .map(([k, n]) => k + ' ' + (n / own.races).toFixed(1)).join('  ')).sort().join('\n')
}

type Job = { tracks: string[], hands: string[], seeds: number[], options: RaceOptions, rules?: number, corner?: number }
const settle = (job: Job) => { if (job.rules) rules.version = job.rules as 1 | 2; if (job.corner) rules.corner = job.corner }
/** Many races, on several cores. */
export async function races(job: Job, jobs = 4): Promise<RaceRow[]> {
  const all = job.tracks.flatMap(t => job.hands.flatMap(h => job.seeds.map(s => [t, h, s] as const)))
  if (jobs < 2 || all.length < 3) { settle(job); return all.map(([t, h, s]) => drive(t, h, s, job.options)) }
  const parts = await Promise.all(Array.from({ length: Math.min(jobs, all.length) }, async (_, i) => {
    const stem = join(tmpdir(), 'race-log-' + process.pid + '-' + i + '-' + Math.round(performance.now()))
    writeFileSync(stem + '.in', JSON.stringify({ job, list: all.filter((_, k) => k % Math.min(jobs, all.length) === i) }))
    const code = await new Promise<number>(done => spawn('npx', ['tsx', fileURLToPath(import.meta.url), '--part', stem], { stdio: 'inherit' }).on('exit', c => done(c ?? 1)))
    if (code) throw new Error('A part of the races failed')
    const rows = JSON.parse(readFileSync(stem + '.out', 'utf8')) as RaceRow[]
    for (const end of ['.in', '.out']) rmSync(stem + end)
    return rows
  }))
  const key = (r: RaceRow) => all.findIndex(([t, h, s]) => t === r.track && h === r.script && s === r.seed)
  return parts.flat().sort((a, b) => key(a) - key(b))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2), flag = (name: string) => { const i = args.indexOf('--' + name); return i < 0 ? undefined : args[i + 1] }
  const list = (name: string, all: string) => (flag(name) ?? all).split(',')
  const part = flag('part')
  if (part) {
    const { job, list } = JSON.parse(readFileSync(part + '.in', 'utf8')) as { job: Job, list: [string, string, number][] }
    settle(job)
    writeFileSync(part + '.out', JSON.stringify(list.map(([t, h, s]) => drive(t, h, s, job.options))))
  } else if (flag('read')) {
    const rows = list('read', '').flatMap(f => JSON.parse(readFileSync(f, 'utf8')) as RaceRow[])
    console.log(table(rows) + '\n\n' + habits(rows))
  } else {
    const jobs = Number(flag('jobs') ?? 4), number = (name: string) => flag(name) === undefined ? undefined : Number(flag(name))
    const job: Job = { tracks: list('tracks', racingTracks.map(t => t.id).join()), hands: list('hands', 'pedal,child,afi,club,pro'), seeds: list('seeds', '624,625,626').map(Number),
      options: { slow: number('slow'), laps: number('laps'), car: flag('car') as Car['id'] | undefined, level: flag('level') ? JSON.parse(flag('level')!) : undefined },
      rules: number('rules'), corner: number('help-corner') }
    const fit = flag('fit') as HandName | undefined
    if (fit) {
      // Par is the screw: one percent of a race is 93 metres of road. More par, fewer wins.
      const aim = { pedal: [.55, .8], child: [.55, .8], wanderer: [.45, .8], afi: [.55, .8], rookie: [.45, .6], club: [.35, .45], pro: [.12, .2] }[fit]
      const key = hands[fit].assist ? 'family' : hands[fit].level
      let par = job.options.level?.par ?? fieldLevels[key].par
      for (let round = 0; round < 7; round++) {
        const rows = await races({ ...job, hands: [fit], options: { ...job.options, level: { ...job.options.level, par } } }, jobs), wins = rows.filter(r => r.place === 1).length / rows.length
        console.log('par ' + par + ': ' + (wins * 100).toFixed(0) + '% wins, ' + table(rows))
        if (wins >= aim[0] && wins <= aim[1]) break
        // Far off, the metres earned say how far. Close by, a hundredth of par is a tenth of the wins.
        const earned = median(rows, r => r.earned[0]), way = racingTracks[0].length * racingTracks[0].laps
        par = +(par + (Math.abs(earned) > 2 * fieldLevels[key].fold ? par * earned / way : clamp((wins - (aim[0] + aim[1]) / 2) * .1, -.02, .02))).toFixed(4)
      }
    } else {
      const rows = await races(job, jobs)
      if (flag('out')) writeFileSync(flag('out')!, JSON.stringify(rows))
      console.log(table(rows) + '\n\n' + habits(rows))
    }
  }
}
