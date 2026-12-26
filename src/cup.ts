import { cars, isTractor } from './cars'
import { drivers, type DriverId } from './driver-roster'
import { courseVersion, type CourseVersion, type Profile } from './profile'
import { localGridSize } from './grid-size'
import { castGrid, onSofa } from './race-cast'
import { raceLaps, racingTracks, tracks } from './tracks'
import type { Car, Racer, Track } from './types'

export const cupName = 'Vorblóms Bikarinn'
export const cupLaps = raceLaps
// Keep every earned point, including a 24th-place finish in an old Cup.
const oldPoints = [10, 6, 4, 2] as const
const extendedPoints = [30, 26, 24, 22, ...Array.from({ length:20 }, (_,i) => 20-i)] as const
export const cupPoints = extendedPoints.slice(0, localGridSize)
export const cupKey = 'need-for-sandur.cup.v1'
export const splitCupKey = 'need-for-sandur.split-cup.v1'
export const storyCupKey = 'need-for-sandur.story-cup.v1'
// Session-only: unsaved round choices carried across a language reload.
export const roundsKey = 'need-for-sandur.cup-rounds'

// Measured from the v3 racingTracks before the circuits were lengthened.
// Saved Club margins are in metres. Keep their original qualifying distance
// without shipping a second copy of the old road geometry.
const familyLapMetres: Record<string,number> = {
  brekka:2313.2742425910537, astun:2042.4343829210864, saebol:2359.153580049469,
  hraun:2240.8432853508248, vonarland:2050.9303049092646, 'saebol-1':2349.872346484981,
  alfadalur:2284.9626179794645, 'saebol-3':2258.9195309888482, villingadalur:2372.696588206501,
  hals:2362.3998126052106, airport:2443.7168239404773,
}
// Measured from the v4 racingTracks, the last layout without the great places.
const stuntLapMetres: Record<string,number> = {
  brekka:3140.343831947, astun:2851.382228979914, saebol:3140.8335225707524,
  hraun:3093.8660434852923, vonarland:2854.942543724875, 'saebol-1':3097.0950444119617,
  alfadalur:3147.9291818355473, 'saebol-3':3087.640513063043, villingadalur:3149.814900899848,
  hals:3122.3378058377357, airport:3252.259802644105,
}
// Every layout up to version 4 raced three-lap Cup rounds.
const archivedCupLaps = 3

// A save with a round scored on a layout newer than this build races.
export function laterCupSave(raw: string | null, current: CourseVersion = courseVersion) {
  try {
    const versions: unknown = JSON.parse(raw ?? 'null')?.courseVersions
    return Array.isArray(versions) && versions.some(v => Number.isInteger(v) && v > current)
  } catch {
    return false
  }
}

// One lap of a Cup round on the layout it was played on. `current` is the
// layout this build races; only tests pass a later one.
export function roundLapMetres(course: Pick<Track,'id'|'length'>, layout: number, current: CourseVersion = courseVersion) {
  if (layout === current) return course.length
  if (layout === 2) return tracks.find(t => t.id === course.id)?.length
  if (layout === 3) return familyLapMetres[course.id]
  if (layout === 4) return stuntLapMetres[course.id]
}

function circuit(id: string): Track {
  const track = racingTracks.find(t => t.id === id)
  if (!track) throw new RangeError('Cup rounds must use a circuit')
  return track
}

export function defaultCup(): Track[] {
  return ['brekka', 'saebol', 'airport'].map(circuit)
}

function threeCircuits(route: readonly Track[]) {
  if (route.length !== 3 || new Set(route.map(t => t.id)).size !== 3) {
    throw new RangeError('Choose three different circuits')
  }
  return route.map(t => circuit(t.id))
}

// Round choices are stored as circuit IDs. Anything else gives undefined.
export function restoreRounds(raw: string | null): Track[] | undefined {
  if (!raw) return
  try {
    const ids: unknown = JSON.parse(raw)
    return Array.isArray(ids) ? threeCircuits(ids.map(id => circuit(id as string))) : undefined
  } catch {
    return
  }
}

// Each selector skips the two occupied slots, including across the wrap.
export function cycleCup(route: readonly Track[], slot: number, delta: number): Track[] {
  const next = threeCircuits(route)
  if (!Number.isInteger(slot) || !next[slot] || !Number.isSafeInteger(delta)) {
    throw new RangeError('Invalid cup selection')
  }
  const available = racingTracks.filter(t => t === next[slot] || !next.includes(t))
  const n = available.length
  next[slot] = available[(available.indexOf(next[slot]) + delta % n + n) % n]
  return next
}

/** Everybody but the first driver, seat by seat. They keep their machines and their seats for the whole Cup. */
function lineup(car: Car, route: readonly Track[], level: Profile['level'], humans: readonly DriverId[], secondCar?: Car) {
  if (secondCar && (secondCar.id === car.id || !cars.some(c => c.id === secondCar.id))) {
    throw new RangeError('Choose a different vehicle for the second driver')
  }
  const rides = secondCar ? [car, secondCar] : [car]
  return [...rides.slice(1), ...castGrid({ humans, rides, tracks: route.map(t => t.id), specialists: level === 'pro' ? 2 : 0 })]
}

export function splitRivals(car: Car, secondCar: Car, track: Track, level: Profile['level'] = 'rookie', first?: DriverId, second?: DriverId): Car[] {
  return lineup(car, [track], level, onSofa(first, second ?? null), secondCar)
}

export interface CupStanding {
  seat: number
  car: Car
  player: boolean
  place: number
  points: number
  earned: number
  finishes: number[]
}

type Entry = Pick<Racer, 'car' | 'distance' | 'finished'>
type RoundTime = { time:number, margin:number, unit:'s'|'m' }
interface Result {
  track: Pick<Track, 'id' | 'laps' | 'at' | 'length'>
  player: Pick<Entry, 'car' | 'finished'>
  racers: readonly Entry[]
  // Who is still cross with somebody on the sofa (rival-minds.ts).
  minds?: { readonly cross: number }
}

// In both Quick race and Cup, the array index identifies a driver even when
// two drivers share the same model. Keep the original order on an exact tie.
export function raceOrder<T extends Entry>(racers: readonly T[]) {
  return racers.map((racer, seat) => ({ racer, seat })).sort(({racer:a}, {racer:b}) => {
    if (a.finished === null) return b.finished === null ? b.distance - a.distance : 1
    return b.finished === null ? -1 : a.finished - b.finished
  })
}

function countback(a: CupStanding, b: CupStanding) {
  if (a.points !== b.points) return b.points - a.points
  for (let place = 1; place < extendedPoints.length; place++) {
    const count = (row: CupStanding) => row.finishes.filter(p => p === place).length
    const diff = count(b) - count(a)
    if (diff) return diff
  }
  // Identical records go to the better finish in the most recent round.
  return (a.finishes.at(-1) ?? 0) - (b.finishes.at(-1) ?? 0)
}

export function rank(field: Car[], results: number[][], earlierPlaces: number[][] = [], players = 1): CupStanding[] {
  const awards = field.length === oldPoints.length ? oldPoints : extendedPoints
  const rows = field.map((car, seat) => {
    const finishes = results.map((order, i) => {
      const index = order.indexOf(seat)
      return earlierPlaces[i]?.[index] ?? index + 1
    })
    const points = finishes.reduce((sum, place) => sum + awards[place - 1], 0)
    const last = finishes.at(-1)
    return { seat, car, player:seat < players, place:0, points, earned:last ? awards[last - 1] : 0, finishes }
  })
  rows.sort(countback).forEach((row, i) => { row.place = i + 1 })
  return rows
}

export class Cup {
  readonly route: readonly Track[]
  private coDriver?: DriverId
  private readonly split: boolean
  private field: Car[]
  private readonly results: number[][] = []
  // Sorted original ranks of the retained seats, only for completed rounds
  // on the previous layouts. A driver who came last keeps their actual score.
  private readonly earlierPlaces: number[][] = []
  // The checkpoint version identifies the field format. A resumed Cup can
  // include rounds played on different generations of the same three routes.
  private readonly courseVersions: number[] = []
  // The layout new rounds are scored on.
  private layout: CourseVersion = courseVersion
  private readonly times: (RoundTime|null)[] = []
  // The seat that was still cross after each round, or 0.
  private readonly grudges: number[] = []
  private index = 0
  private retryCount = 0
  private stored = false

  constructor(car: Car, route: readonly Track[] = defaultCup(), readonly level:Profile['level']='rookie',
      readonly champion=false, secondCar?:Car, secondDriver?:string, private driver?:DriverId) {
    if (champion && (level!=='pro' || secondCar)) throw new RangeError('The champion rematch requires solo Pro')
    this.split = !!secondCar
    if (secondDriver !== undefined) {
      const driver = drivers.find(d => d.id === secondDriver)
      if (!driver || !secondCar) throw new RangeError('Invalid second driver')
      this.coDriver = driver.id
    }
    this.route = threeCircuits(route)
    this.field = [car, ...lineup(car, this.route, level, onSofa(driver, secondCar ? this.coDriver ?? null : undefined), secondCar)]
  }

  /** The story invites named neighbours in a fixed order. A replay of the
   * second leg can keep the first leg, even after the third has been run. */
  static story(route:readonly Track[], grid:readonly Car[], leg:number, raw:string|null) {
    const saved=Cup.restore(raw,'rookie',false)
    if(saved && leg>0 && saved.results.length>=leg &&
      saved.route.every((track,i)=>track.id===route[i].id) &&
      saved.size===grid.length && saved.field.every((car,i)=>car.id===grid[i].id)) {
      saved.index=leg
      saved.results.length=saved.times.length=saved.courseVersions.length=saved.grudges.length=leg
      // Plate lettering lives on the story cars, not in a Cup checkpoint.
      saved.field=grid.slice()
      return saved
    }
    if(leg!==0)return
    const cup=new Cup(grid[0],route)
    cup.field=grid.slice()
    return cup
  }

  // Checkpoints are between rounds. Closing on the scoreboard or later on
  // the next starting grid resumes the same race, without scoring it twice.
  serialize(): string | undefined {
    if (!this.results.length || this.complete) return
    const legacy = this.size === oldPoints.length
    const field = this.field.map(c => c.id)
    return JSON.stringify({
      version: this.split ? 4 : legacy ? 1 : 3, route: this.route.map(t => t.id), field,
      secondCar:this.secondCar?.id, secondDriver:this.secondDriver,
      // Who sits in the first seat. Up to 1.7.0 nobody was written, and those builds pass over it.
      driver:this.driver,
      champion:this.champion || undefined,
      results: legacy ? this.results.map(order => order.map(seat => field[seat])) : this.results,
      earlierPlaces: legacy || this.earlierPlaces.length ? this.earlierPlaces : undefined,
      retries: this.retries, level:this.level, times:this.times, courseVersions:this.courseVersions,
      grudges:this.grudges.some(Boolean) ? this.grudges : undefined,
    })
  }

  // The storage change for the current state: data to write, null to clear
  // this cup's own checkpoint, or undefined to leave storage alone. A new cup
  // keeps an earlier saved cup resumable until its first result replaces it.
  checkpoint(): string | null | undefined {
    const data = this.serialize()
    if (data) {
      this.stored = true
      return data
    }
    if (!this.stored) return
    this.stored = false
    return null
  }

  // `current` is the layout this build races; only tests pass a later one.
  static restore(raw: string | null, fallback:Profile['level']='rookie', expectSplit?:boolean,
      current: CourseVersion = courseVersion): Cup | undefined {
    if (!raw) return
    try {
      const { version, route, field, results, retries, level=fallback, times, champion=false,
        earlierPlaces, courseVersions, secondCar, secondDriver, driver, grudges } = JSON.parse(raw) ?? {}
      const legacy = version === 1
      const expanded = version === 2
      const split = version === 4
      if (expectSplit !== undefined && split !== expectSplit) return
      const size = legacy ? oldPoints.length : expanded ? extendedPoints.length : localGridSize
      if ((!legacy && !expanded && version !== 3 && !split) || !Number.isSafeInteger(retries) || retries < 0 ||
          typeof champion!=='boolean' ||
          !['rookie','club','pro'].includes(level) ||
          !Array.isArray(route) || route.length !== 3 ||
          !Array.isArray(field) || field.length !== size ||
          !Array.isArray(results) || results.length < 1 || results.length >= route.length) return
      // A split checkpoint has never used a reduced grid or migrated places.
      // Require its second seat to match the saved car before using the order.
      if (split) {
        if (secondCar !== field[1] || new Set(field).size !== size || earlierPlaces !== undefined ||
            !Array.isArray(courseVersions) || courseVersions.some(v => v !== 4 && v !== current)) return
      } else if (secondCar !== undefined || secondDriver !== undefined) return
      const grid: Car[] = []
      for (const id of field) {
        const car = cars.find(c => c.id === id)
        if (!car) return
        grid.push(car)
      }
      if (legacy) {
        if (new Set(field).size !== grid.length || grid.slice(1).filter(isTractor).length !== 1) return
      } else if (!split) {
        // The player's car is unique. Each rival model occurs at most twice.
        if (field.slice(1).includes(field[0]) || field.some(id => field.filter(c => c === id).length > 2)) return
      }
      const cup = new Cup(grid[0], route.map(circuit), level, champion, split ? grid[1] : undefined, secondDriver)
      // Validate the whole save before reducing the field. A missing seat
      // or duplicate in the eliminated half still invalidates that round.
      const orders:number[][] = []
      for (const [i,result] of results.entries()) {
        if (!Array.isArray(result) || result.length !== grid.length) return
        const order = legacy ? result.map(id => field.indexOf(id)) : result
        if (!grid.every((_, seat) => order.includes(seat))) return
        orders.push(order)
        // Older saves have places but no timing. Do not invent a finish time
        // or discard earned points if this optional display data is absent.
        const split = Array.isArray(times) ? times[i] : null
        if (split && Number.isFinite(split.time) && split.time > 0 &&
            Number.isFinite(split.margin) && split.margin >= 0 &&
            (split.unit==='s' || (split.unit==='m' && order[0]===0))) {
          cup.times.push({ time:split.time, margin:split.margin, unit:split.unit })
        } else cup.times.push(null)
      }
      if (expanded) {
        // Keep the player and the eleven highest-ranked opponents. Sort
        // by old seat to preserve their grid order, even with duplicate cars.
        const seats = rank(grid,orders).filter(row=>!row.player).slice(0,localGridSize-1)
          .map(row=>row.seat).sort((a,b)=>a-b)
        seats.unshift(0)
        cup.field = seats.map(seat=>grid[seat])
        for (const order of orders) {
          const kept = order.filter(seat=>seats.includes(seat))
          cup.results.push(kept.map(seat=>seats.indexOf(seat)))
          cup.earlierPlaces.push(kept.map(seat=>order.indexOf(seat)+1))
        }
      } else {
        cup.field = grid
        cup.results.push(...orders)
        // Version 1 saves predate the layout marker. Four-car rematches
        // write an empty array to identify the current courses.
        const previous = earlierPlaces === undefined ? (legacy ? orders.map(()=>[1,2,3,4]) : []) : earlierPlaces
        if (!Array.isArray(previous) || previous.length > orders.length) return
        for (const places of previous) {
          if (!Array.isArray(places) || places.length !== size ||
              places.some((place,i)=>!Number.isInteger(place) || place <= (places[i-1] ?? 0) ||
                place > (legacy ? size : extendedPoints.length))) return
          // A retained driver might be first among these twelve yet have
          // finished behind an eliminated driver in that particular round.
          const i = cup.earlierPlaces.length
          if (places[0] !== 1 && cup.times[i]?.unit === 'm') cup.times[i] = null
          cup.earlierPlaces.push(places)
        }
      }
      // Before the per-round marker, earlierPlaces identified all rounds
      // scored on the valley routes. Other completed rounds used v3.
      const layouts = courseVersions === undefined
        ? orders.map((_,i) => cup.earlierPlaces[i] ? 2 : 3)
        : courseVersions
      if (!Array.isArray(layouts) || layouts.length !== orders.length) return
      for (const [i,layout] of layouts.entries()) {
        if (cup.earlierPlaces[i] ? layout !== 2 : layout !== 3 && layout !== 4 && layout !== current) return
        if (i && layout < layouts[i-1]) return
        cup.courseVersions.push(layout)
      }
      // An older save remembers no quarrel.
      if (Array.isArray(grudges) && cup.field.length === grid.length)
        cup.grudges.push(...orders.map((_, i) => Number.isInteger(grudges[i]) && grudges[i] > 0 && grudges[i] < grid.length ? grudges[i] : 0))
      // A name this build does not know costs nobody the Cup.
      cup.driver = drivers.find(d => d.id === driver)?.id
      cup.layout = current
      cup.index = results.length
      cup.retryCount = retries
      cup.stored = true
      return cup
    } catch {
      // Invalid JSON or a removed/duplicate circuit does not block a new cup.
      return
    }
  }

  get round() { return this.index + 1 }
  get track() { return this.route[this.index] }
  // Map and terrain selection share the canonical circuit. Only the race
  // gets the cup's distance, leaving the quick-race lap count untouched.
  get raceTrack(): Track { return { ...this.track, laps:cupLaps } }
  get player() { return this.field[0] }
  get secondDriver() { return this.coDriver }
  /** Who drove last in the first seat, where the save knows it. */
  get firstDriver() { return this.driver }
  /** Whoever goes on with the Cup is written into the following checkpoint. */
  setFirstDriver(id: DriverId) { this.driver = id }
  // P1 may have chosen the previous P2 portrait before resuming. Keep the
  // replacement identity used on the HUD for the following checkpoint too.
  setSecondDriver(id: DriverId) {
    if (!this.split || !drivers.some(d => d.id === id)) throw new RangeError('Invalid second driver')
    this.coDriver = id
  }
  get secondCar() { return this.split ? this.field[1] : undefined }
  get size() { return this.field.length }
  get retries() { return this.retryCount }
  get lastTime(): Readonly<RoundTime> | undefined { return this.times.at(-1) ?? undefined }
  get rivals() { return this.field.slice(1) }
  get complete() { return this.results.length === this.route.length }
  /** The round after the last one finished, while its results are on the screen. */
  get coming(): Track | undefined { return this.route[this.results.length] }
  get winner() { return this.complete ? this.standings[0].car : undefined }

  // Every Rookie champion can try Club. Two finishers have a time gap,
  // which cannot be compared with the distance threshold for Pro.
  get challenge(): Profile['level'] | undefined {
    if(this.split || this.level==='pro' || this.winner!==this.player) return
    if(this.level==='rookie') return 'club'
    // A long course can give even a close Club race a kilometre gap.
    // Base the Pro invitation on a repeatable advantage across the Cup.
    const clearWins=this.times.filter((split,i)=>{
      if(split?.unit!=='m') return false
      const layout=this.courseVersions[i]
      const length=roundLapMetres(this.route[i],layout,this.layout)
      const laps=layout===this.layout ? cupLaps : archivedCupLaps
      return !!length && split.margin>=length*laps/10
    })
    return clearWins.length>=2?'pro':undefined
  }

  // Resuming an older Cup can put the driver below their usual difficulty.
  // New cup already returns to that level, so offer only a step above it.
  challengeFor(preferred:Profile['level']) {
    if(this.split) return
    // A rematch changes only this Cup. A driver who lost the tougher
    // rematch may take another run without requalifying on ordinary Pro.
    if(this.complete && this.level==='pro' && (this.champion || this.winner===this.player))return 'champion'
    if(preferred==='pro') return
    const level=this.challenge
    return level===preferred?undefined:level
  }

  rematch(preferred:Profile['level']) {
    const next=this.challengeFor(preferred)
    if(!next)return
    const cup=new Cup(this.player,this.route,next==='champion'?'pro':next,next==='champion',undefined,undefined,this.driver)
    // A restored Cup may have been seeded on a previous grid version.
    cup.field=this.field.slice()
    return cup
  }

  /** What the last round leaves behind: the one to catch leads the Cup, and whoever is cross has not forgotten. */
  get before(): { hare?: number, grudge?: number } | undefined {
    if (!this.index) return
    const people = this.split ? 2 : 1
    return { hare: rank(this.field, this.results.slice(0, this.index), this.earlierPlaces.slice(0, this.index), people).find(row => row.seat >= people)?.seat, grudge: this.grudges[this.index - 1] || undefined }
  }

  get standings(): CupStanding[] {
    return rank(this.field,this.results,this.earlierPlaces,this.split ? 2 : 1)
  }

  record({ track, player, racers, minds }: Result): CupStanding[] {
    // A late finish event or a second callback cannot overwrite a round.
    if (this.results.length !== this.index || track.id !== this.track.id || track.at !== this.track.at ||
        track.laps !== cupLaps || track.length !== this.track.length ||
        player.car.id !== this.player.id || racers.length !== this.field.length) return this.standings
    const finish = this.track.length * cupLaps
    // One of two may still be out there when the race is over (SplitRace.waiting).
    const people = racers.slice(0, this.split ? 2 : 1), home = people.filter(r => r.finished !== null)
    if (racers[0].finished !== player.finished || !home.length ||
        people.some(r => (r.finished === null) !== (r.distance < finish)) ||
        new Set(racers).size !== this.size ||
        racers.some((r,seat) => r.car.id !== this.field[seat].id || !Number.isFinite(r.distance) ||
          (r.finished !== null && (!Number.isFinite(r.finished) || r.finished <= 0)))) return this.standings

    // Race stops as the last human crosses. Already-finished cars may have
    // coasted past one another. Rank the rest by progress at that instant.
    const order = raceOrder(racers)
    this.results.push(order.map(r => r.seat))
    this.courseVersions.push(this.layout)
    this.grudges[this.index] = minds?.cross ?? 0
    // Keep P1's time relative to the leader, or to the runner-up after a win.
    const other=order[order[0].seat===0 ? 1 : 0].racer
    this.times.push(player.finished===null ? null : other.finished===null
      ? { time:player.finished, margin:Math.max(0,finish-other.distance), unit:'m' }
      : { time:player.finished, margin:Math.abs(player.finished-other.finished), unit:'s' })
    return this.standings
  }

  retry() {
    this.results.length = this.index
    this.courseVersions.length = this.index
    this.times.length = this.index
    this.grudges.length = Math.min(this.grudges.length, this.index)
    this.retryCount = Math.min(this.retryCount + 1, Number.MAX_SAFE_INTEGER)
  }

  next() {
    if (this.complete || this.results.length !== this.round) return false
    this.index++
    return true
  }
}
