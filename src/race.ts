import { cars, isTractor, makeTune } from './cars'
import { airstrip, runwayFraction } from './airstrip'
import { gatherDust } from './grime-log'
import { scrape, type Scar } from './scars'
import { collectVergeFilm } from './verge-film'
import { extraRoom } from './open-verges'
import { roundTheStunt, stuntDivide } from './open-track'
import { RoughBody, pull as roughPull } from './rough-body'
import { HeathDrive, heathLove, heathPace, Outing } from './rough-drive'
import { RoughRun, type RoughHand } from './rough-run'
import { bridge, descentWidth, isDescent, roadWidth } from './descent'
import { kits, performance } from './performance'
import { RaceItems, type PracticeRow } from './race-items'
import { CircuitDrift, driftOnHold, turboSeconds, turboThrust, type DriftExit } from './circuit-drift'
import { PadHop } from './pad-hop'
import { raceStunts } from './race-stunts'
import { followFork, forkAt, forkApproach, guideFork, forkAllowsReset } from './race-forks'
import { courseCard, featureReady } from './course-cards'
import { pieceKinds, type PieceKind, type PieceSpec } from './set-piece'
import { isFullRace, isRacingTrack, makeTrackFrame, raceLaps } from './tracks'
import { RunwayFormation } from './runway-formation'
import { HallLanterns } from './hall-lanterns'
import { FordMitten } from './ford-mitten'
import { FarmParade } from './farm-parade'
import { WhaleBreach } from './whale-breach'
import { StarLift } from './star-lift'
import { DriftKite } from './drift-kite'
import { PinwheelGarden } from './pinwheel-garden'
import { boostPending } from './nitro-wait'
import { nitroGap, perfectMoment, perfectWindow } from './nitro-burn'
import { driverPace, driverSpec, type DriveSpec } from './driver-stats'
import { handicapSpec, type Handicap } from './handicap'
import type { DriverId } from './driver-roster'
import { controlLocked, type ReactionMark } from './reaction-pose'
import { rideFloor, rideShoulder } from './item-ride'
import { stopRunning } from './item-seam'
import { isFlight } from './item-flight'
import { fieldLevels, RivalMinds } from './rival-minds'
import { ropes, SofaRope } from './sofa-rope'
import { castGrid, crewOf, onSofa } from './race-cast'
import { localGridSize } from './grid-size'
import { hops } from './rescue-call'
import { rules } from './rules'
import { RivalTricks, TrickRun, type TrickMark } from './race-tricks'
import { graze, makeWay, parting, settle, type Touch } from './contact'
import { bump, whirlMark } from './bump'
import { SlipAngle, footings, type Footing } from './slip-angle'
import type { Car, Drive, Racer, SlideState, Track, TrackFrame, Tune } from './types'

export { kits } from './performance'

type Difficulty = 'rookie' | 'club' | 'pro'

// All three classes drive the same road and physics. Only the time to beat changes.
const stageTimes = { rookie: 240, club: 200, pro: 175 }
export function descentTarget(difficulty: Difficulty) {
  return stageTimes[difficulty]
}

export const gears = [.24, .395, .55, .705, .855, 1] as const
export const redline = 7200
export const idle = 900
const recoveryCut = .35
export const perfectPush = { seconds: 1.1, more: 1.4 } as const
/** Seconds after the moment of the start in which the car may still be too slow for its bottle. */
const startRoll = .6
// Softer ground where nearly every bend may be cut and no fence stands in one,
// or whoever never steers would win there every time. Firmer ground where he
// runs wide all the way round, or he would always be the last.
const softGround: Readonly<Record<string, number>> = { alfadalur: 2, 'saebol-1': 1.5, brekka: .7, saebol: .5 }
const guideHorizon = .46
// A perfect trick throws until two rivals are behind, at most so many seconds,
// and only while the next one is so many metres away or less.
const longestThrow = 6.6
const throwReach = 170
const gridOffset = 2.7
const openingLines = [-1.3, 1.5, -.25] as const
export { localGridSize }

// The scenic roads keep the grid of four they were balanced against: two road
// cars and a tractor out of the first garage.
const originalFleet = cars.slice(0, 14)
function scenicGrid(car: Car, track: Track): Car[] {
  const opponents = (originalFleet.some(c => c.id === car.id) ? originalFleet : cars).filter(c => c.id !== car.id)
  const roadCars = opponents.filter(c => !isTractor(c)), tractors = opponents.filter(isTractor)
  const seed = Math.abs(Math.trunc(track.seed)), first = roadCars.splice(seed % roadCars.length, 1)[0]
  const field = [first, roadCars[(seed * 3 + 1) % roadCars.length]]
  field.splice(seed % 3, 0, tractors[(seed * 7 + 3) % tractors.length])
  return field
}

// A clear bonnet's length across rows, even for the long wagons. Stagger
// left to right so each driver has a view of the next opening on launch.
const gridStation = (i: number) => -4 - 8.5 * Math.floor(i / 3) - 1.4 * (i % 3)
const gridLane = (i: number) => (i % 3 - 1) * 3.8 + (Math.floor(i / 3) % 2 ? -.35 : .35)

// Lateral and braking limits in m/s². Drivers plan for a little tire reserve.
const levels = {
  rookie: { pace: .92, power: .92, corner: 21.5, brake: 10.2 },
  club: { pace: .94, power: .94, corner: 24, brake: 10.8 },
  pro: { pace: 1.03, power: 1.07, corner: 31, brake: 12.6 },
}
// The plan of the family race. What anybody drives of it is up to his person
// on the sofa (rival-minds.ts), so it has to leave room for a quick child.
const familyPlan = { pace: 1.04, power: 1.1, corner: 29.8, brake: 12.5 } as const

// The second Pro Cup driver commits to a longer slide. On easier
// circuits, brake earlier and save the bottle for a clearer exit.
const cupPlan = {
  1: { brakingRoom: 3.6, boostRoom: 16 },
  2: { brakingRoom: 2.8, boostRoom: 14 },
  3: { brakingRoom: 1, boostRoom: 9 },
}

// The optional rematch changes the lead pilot's decisions only. Keep
// the same car, collision rules, grip, acceleration and nitro budget.
const championPlan = {
  interval: .19, loadedGrip: 1.18, braking: 12, brakingRoom: .35,
  slideTime: .4, steer: .45, boostRoom: 5,
} as const

/** Over the roof of the other one, or through him with the elf stone: nobody touches anybody. */
type High = Pick<Chassis, 'air' | 'toss' | 'ghost'>
export const passes = (a: High, b: High) => a.ghost || b.ghost || Math.abs(a.air + a.toss - b.air - b.toss) > 1.2

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const smoothly = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u) }
const yawPadding = (angle: number) => Math.min(.45, Math.abs(angle) * 1.25)
const smooth = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt))

class Chassis implements Racer {
  speed = 0
  yaw = 0
  steer = 0
  brake = false
  boost = false
  finished: number | null = null
  sideSpeed = 0
  branch = 0
  carry = 0
  reaction: ReactionMark | null = null
  react = 0
  // Metres a hit has it in the air: others pass underneath.
  toss = 0
  // With the elf stone nobody touches it: it slips under the others, so small is it.
  ghost = false
  /** Seconds in which it still only makes room for whoever stands where it came down. */
  parting = 0
  small = 1
  trick: TrickMark | null = null
  // Rules 2: yaw a touch has knocked into the car (contact.ts).
  spin = 0
  spinRate = 0
  sore = 0
  pushed = 0
  dizzy = 0
  shoved = 0
  rpm?: number
  slide?: SlideState
  readonly halfWidth: number
  readonly halfLength: number

  constructor(readonly car: Car, public distance: number, public lateral: number,
    private readonly track: Track, readonly boostTop: number, readonly wind = 1) {
    this.halfWidth = car.id === 'motorbike' ? .42 : isTractor(car) ? 1.27 : .99
    this.halfLength = car.id === 'motorbike' ? 1.10 : car.id === 'volvo' || car.id.startsWith('legacy') ? 2.42 : 2.23
  }

  // Only local human drivers can leave the normal bank. Keep limit tied to
  // the road itself for recovery, grass, and the assisted corner speed plan.
  open = false
  // Cosmetic state for local open races only. Never read by handling, items or AI.
  declare filmLeft?: number
  declare filmRight?: number
  // Metres spent in the dust of others (grime-log.ts), just as cosmetic.
  declare wake?: number
  // Soot and scrapes (scars.ts), only ever drawn.
  declare scars?: Scar[]
  // Yaw the picture adds (src/attitude.ts). Drawing writes and reads it, nothing here does.
  declare attitude?: number

  // Beside the road: metres in the air, what the ground does to the springs, how
  // it leans to the right, m/s upwards in flight, and 0 to 1 how far off the road.
  stand?: number = undefined
  air = 0
  heave = 0
  tilt = 0
  climb = 0
  heath = 0

  /** Once a tick, before the cars touch each other. */
  land(dt: number) {
    const aloft = this.ghost || this.toss > .05 || !!this.reaction && isFlight(this.reaction.pose)
    this.parting = aloft ? parting : Math.max(0, this.parting - dt)
  }

  openEdge(lateral: number) {
    if (!this.open) return
    const room = extraRoom(this.track, this.distance, lateral < 0 ? -1 : 1)
    if (room > 0) return this.limit + room
  }

  contain(lateral: number) {
    const limit = this.limit, edge = this.openEdge(lateral) ?? limit
    // Beside a ramp or a loop there are two ways, and nothing in between.
    const wide = this.open ? stuntDivide(this.track, this.distance) : 0
    if (wide) {
      const off = Math.abs(this.lateral) - limit
      if (off <= wide * .5) return clamp(lateral, -limit, limit)
      const side = this.lateral < 0 ? -1 : 1
      return side * clamp(side * lateral, Math.min(edge, limit + Math.min(wide, off)), Math.max(edge, limit + .01))
    }
    return clamp(lateral, -edge, edge)
  }

  get limit() {
    if (isDescent(this.track)) {
      // Cover both ends of the chassis on the closing and opening tapers.
      const near = this.distance + clamp(bridge - this.distance, -this.halfLength, this.halfLength)
      return descentWidth(near) * .5 - this.halfWidth - .16
    }
    // Verge includes the ordinary road shoulder. Keep the full vehicle
    // inside the airstrip's two rows of edge lights.
    const verge = this.track.width * .5 + 1.19
    return verge + (airstrip.width * .5 - verge) * runwayFraction(this.track, this.distance) - this.halfWidth
  }
}

// Sample once. Closed circuits interpolate across the seam, the descent has
// an explicit final station and finer samples through the tight switchbacks.
class Road {
  readonly descent: boolean
  readonly bend: Float32Array
  readonly grade: Float32Array
  readonly spacing: number
  readonly frame: TrackFrame

  constructor(track: Track) {
    this.descent = isDescent(track)
    const segments = Math.ceil(track.length / (this.descent ? 1 : 4))
    this.spacing = track.length / segments
    const count = segments + Number(this.descent)
    this.bend = new Float32Array(count)
    this.grade = new Float32Array(count)
    let point: TrackFrame | undefined
    for (let i = 0; i < count; i++) {
      point = track.at(i * this.spacing, point)
      this.bend[i] = point.curvature
      this.grade[i] = point.forward.y
    }
    this.frame = point!
  }

  sample(data: Float32Array, distance: number) {
    const s = distance / this.spacing
    if (this.descent) {
      const x = clamp(s, 0, data.length - 1)
      const i = Math.min(data.length - 2, Math.floor(x))
      return data[i] + (data[i + 1] - data[i]) * (x - i)
    }
    const i = Math.floor(s)
    // Rivals sample several points per tick. Wrap only off the first lap,
    // including negative grid positions and lookahead across the finish.
    let a = i
    if (a < 0 || a >= data.length) {
      a %= data.length
      if (a < 0) a += data.length
    }
    const b = a + 1 === data.length ? 0 : a + 1
    return data[a] + (data[b] - data[a]) * (s - i)
  }

  // Work backwards from each apex by the available braking distance.
  // On a circuit, carry the first corner's constraint across the lap seam.
  // The open stage ends at its last sample with no wrap to the first bend.
  speedPlan(top: number, corner: number, brake: number) {
    const plan = new Float32Array(this.bend.length)
    let nextSquared = top * top
    for (let i = (this.descent ? 1 : 2) * plan.length - 1; i >= 0; i--) {
      const index = i % plan.length
      const radius = 1 / Math.max(.00001, Math.abs(this.bend[index]))
      nextSquared = Math.min(top * top, corner * radius, nextSquared + 2 * brake * this.spacing)
      plan[index] = Math.sqrt(nextSquared)
    }
    return plan
  }
}

interface Rival {
  slot: number
  driver: Chassis
  speeds: Float32Array
  power: number
  top: number
  line: number
  reaction: number
  boostReady: number
  boostEnd: number
  /** Out in the heath along a string of horseshoes. */
  outing?: Outing
}

interface DriftPilot {
  seat: Race
  input: Drive
  next: number
  cooldown: number
  side: number
}

interface PracticeGrid {
  partners: readonly Car[]
  rows: readonly PracticeRow[]
}

// A piece whose kind holds a speed floor: the carry hook of the set-piece
// contract, read through the registry so every profile carries by its own
// curve. The base road and its stations stay the truth.
interface Carrier {
  readonly start: number
  readonly end: number
  readonly spec: PieceSpec
  readonly carry: NonNullable<PieceKind['carry']>
}
const carrierLayouts = new WeakMap<Track['at'], readonly Carrier[]>()
function carriersOf(track: Track): readonly Carrier[] {
  const known = carrierLayouts.get(track.at)
  if (known) return known
  const carriers: Carrier[] = []
  for (const spec of courseCard(track)?.pieces ?? []) {
    const carry = pieceKinds[spec.kind]?.carry
    if (carry) carriers.push({start: spec.start, end: spec.start + spec.span, spec, carry})
  }
  carrierLayouts.set(track.at, carriers)
  return carriers
}

// Membership is decided on the wrapped station with 1e-9 m of slack at
// each join, as the loop's was, since a station a whole lap on can move a
// few ulps; the kind then reads its floor at the clamped span fraction.
function carryAt(track: Track, carriers: readonly Carrier[], distance: number) {
  let d = distance % track.length
  if (d < 0) d += track.length
  for (const {start, end, spec, carry} of carriers) {
    if (d >= start - 1e-9 && d <= end + 1e-9) return carry(spec, Math.min(1, Math.max(0, (d - start) / (end - start))))
  }
  return 0
}

// The speed floor the race holds a car to at a race distance, 0 outside
// every carry piece.
export function pieceCarry(track: Track, distance: number) {
  return carryAt(track, carriersOf(track), distance)
}

/** What the heath does to the car of a person. */
class HeathHand implements RoughHand {
  soap = 0
  leap = 0
  // Out of sight of whoever compares two races.
  readonly #race: Race
  constructor(race: Race) { this.#race = race }
  get helped() { return this.#race.assisted }
  throw(up: number) { this.#race.body.throw(up) }
  rocket(seconds: number, up: number) {
    this.#race.rocket = Math.max(this.#race.rocket, seconds)
    this.#race.body.throw(up)
  }
  fill(share: number) { this.#race.nitro = Math.min(1, this.#race.nitro + share) }
  gift() { this.#race.items.gift(this.#race.networkSlot < 0 ? undefined : this.#race.networkSlot) }
}

export class Race {
  readonly player: Chassis
  readonly racers: Chassis[]
  items: RaceItems
  networkSlot = -1
  private splitPartner?: Race
  private secondView = false
  // Local scenery checks use the steered line before contact and the
  // final distance after all cars have moved. Keep both seats independent.
  private beforeDistance = 0
  private beforeLateral = 0
  private steered = 0
  private reactionLock = false
  countdown = 3
  time = 0
  nitro = 1
  gear = 1
  rpm = idle
  throttle = 0
  boostRequested?: boolean
  impact = 0
  impactSide = 0
  impactKind: 'fence' | 'car' | 'steel' = 'fence'
  drifting = false
  autoDrift = false
  driftCharge = 0
  driftTier = 0
  driftExit?: DriftExit
  miniTurbo = 0
  miniTurboTier = 0
  hop = 0
  grass = 0
  private readonly drift = new CircuitDrift()
  padHop?: PadHop
  formation?: RunwayFormation
  lanterns?: HallLanterns
  whales?: WhaleBreach
  mitten?: FordMitten
  parade?: FarmParade
  pinwheelGust?: boolean
  garden?: PinwheelGarden
  starLift?: StarLift
  driftKite?: DriftKite
  assistBraking = 0
  private readonly familyRace: boolean
  private readonly safeSpeed?: Float32Array
  private readonly turnSpeed?: Float32Array
  private steeringConfidence = 0
  private steeringMean = 0
  minds?: RivalMinds
  /** What the last round of a Cup left behind (Cup.before). The field reads it when it is seeded. */
  before?: { readonly hare?: number, readonly grudge?: number }
  /** Who sits in which car, seat by seat, the people at the wheel here first. */
  crew: readonly DriverId[] = []
  // 0 to 1: the wind at the back of whoever trails on the sofa.
  familyWind = 0
  rope?: SofaRope
  private hitSeen = 0
  private readonly parPlan?: Float32Array
  /** Beside the road: the choice of leaving it, and the car's own up and down. */
  readonly heath = new HeathDrive()
  private onRoad = true
  readonly body = new RoughBody()
  private readonly here = makeTrackFrame()
  /** What everybody has done to the heath in this race. Both seats of a split race share it. */
  rough?: RoughRun
  /** Seconds of push left from the leap home. */
  rocket = 0
  /** Seconds a bottle that was opened at the right moment still pushes harder. */
  perfect = 0
  /** How many of them this driver has had. */
  perfects = 0
  private shut = Infinity
  /** The bottle was asked for with the green light. */
  private green = false
  private greenSpent = false
  readonly hand: RoughHand = new HeathHand(this)
  readonly lapTimes: number[] = []

  /** The special trick at the great places (race-tricks.ts): this driver's, and the rivals'. */
  tricks?: TrickRun
  private showmen?: RivalTricks
  private throwPlan?: Float32Array
  /** How many may still be ahead when a perfect throw lets go. */
  private throwPast = 0

  private readonly stunts: ReturnType<typeof raceStunts>
  private readonly carriers: readonly Carrier[]
  private readonly road: Road
  private readonly opponents: Rival[]
  private drifter?: DriftPilot
  private cupDrifter?: DriftPilot
  private readonly cupGrid: boolean
  private readonly classPower?: number
  readonly spec: DriveSpec
  // Seigla: the share of a fence hit's speed loss. AI drift pilots keep 1.
  private grit = 1
  // A boosted seat's factor. It lightens bends, sharpens the brakes and
  // softens knocks; 1 leaves every stock figure as it was, bit for bit.
  private readonly wind: number = 1
  private readonly turbocharged: boolean
  readonly finish: number
  private lastLap = 0
  private shiftCut = 0
  /** How often the car was put back on the road. Only the picture asks. */
  rescued = 0
  private slide = 0
  private turbo = 0
  private empty = false

  constructor(
    readonly track: Track, car: Car, tune: Tune,
    private manualMode: boolean, readonly difficulty: Difficulty,
    readonly turn: 0|1|2 = 0, readonly assisted = false, grid?: readonly Car[] | PracticeGrid,
    seat?: { grid: Race, rival?: Rival },
    readonly champion = false,
    gridSize: 4 | typeof localGridSize = isRacingTrack(track) ? localGridSize : 4,
    readonly driverId?: DriverId,
    readonly handicap: Handicap = 0,
  ) {
    this.stunts = raceStunts(track)
    this.carriers = carriersOf(track)
    // Cup rounds supply the same roster from race to race. A standalone
    // full race still uses its ordinary locally selected field.
    const rivals = grid && !('partners' in grid) ? grid : undefined
    this.cupGrid = !!rivals && track.laps === raceLaps && difficulty === 'pro'
    // An AI drift pilot shares every world object. It only runs
    // control(), never step(). Timing, movement, pickup resolution and
    // collisions stay on the parent grid and happen once per tick.
    if (seat?.rival) {
      const { grid, rival } = seat
      this.player = rival.driver
      this.racers = grid.racers
      this.items = grid.items
      this.networkSlot = rival.slot
      this.familyRace = this.turbocharged = false
      this.road = grid.road
      this.finish = grid.finish
      this.opponents = []
      // Use the class match without the AI speed-plan multipliers.
      const grip = .8 * grid.player.car.grip + .2 * car.grip
      this.classPower = rival.power / levels.pro.power / car.acceleration
      this.spec = {
        ...performance(tune),
        top: rival.top / levels.pro.pace * 3.6 / car.topSpeed,
        grip: grip / car.grip * (1 - .035 * (rival.slot - 1)),
      }
      return
    }
    const descent = isDescent(track)
    if((turn || descent) && track.laps!==1) this.track=track={...track,laps:1}
    this.familyRace = !turn && !descent && assisted && difficulty === 'rookie'
    // The seat driver's sheet scales this race's copy of the build. Aron and
    // a race without a driver keep the stock object, bit for bit.
    const stock = performance(tune)
    this.spec = handicapSpec(driverSpec(stock, driverId), handicap)
    const wind = this.wind = this.spec.wind ?? 1
    this.grit = driverPace(driverId).grit / wind
    this.turbocharged = tune.kit === 'turbo'
    this.finish = track.length * track.laps
    this.road = seat?.grid.road ?? new Road(track)
    if (assisted) {
      // Assist plans stay driver-neutral: every driver gets the same help.
      const grip = car.grip * stock.grip
      const top = car.topSpeed / 3.6 * stock.top * 1.18
      // Use a conservative circuit pace until the driver steers. Keep
      // the extra lateral grip of a rally kit in reserve for corrections.
      const lateral = descent ? 9.4 * grip : Math.min(8.4 * grip, 8.8)
      const corner = (descent ? 19 : 27.8) * grip, braking = descent ? 10 : 11.8
      // How much harder the quiet help takes a bend when nobody steers.
      const guide = rules.version === 2 && !descent ? rules.corner : 1
      const slow = 7.8 + 2.4 * (guide - 1)
      this.safeSpeed = this.road.speedPlan(top, lateral * guide, slow)
      this.turnSpeed = this.road.speedPlan(top, corner, braking)
      if (handicap) {
        // The help knows the faster car: higher corner speeds and an earlier
        // brake. The family rivals keep the stock plan and never adapt.
        const square = wind * wind
        this.safeSpeed = this.road.speedPlan(top * wind, lateral * guide * square, slow * wind)
        this.turnSpeed = this.road.speedPlan(top * wind, corner * square, braking * wind)
      }
    }
    const boostTop = car.topSpeed / 3.6 * this.spec.top * this.spec.boost.top
    this.player = new Chassis(car, descent ? 0 : -17, descent ? 0 : gridOffset, track, boostTop, wind)
    this.player.open = !!track.openSides && !(grid && 'partners' in grid)
    if (this.player.open) this.player.filmLeft = this.player.filmRight = 0
    this.racers = [this.player]
    if (seat) {
      const host = seat.grid
      // Both drivers start in the last row. Keep seat numbers stable for
      // the Cup, moving the displaced AI to the original front slot.
      const front = host.opponents[0], back = host.opponents.at(-1)!
      this.player.distance = back.driver.distance
      this.player.lateral = back.driver.lateral
      back.driver.distance = front.driver.distance
      back.driver.lateral = front.driver.lateral
      back.line = front.line
      front.driver = host.racers[1] = this.player
      this.racers.push(host.player, ...host.racers.slice(2))
      this.opponents = [{ ...front, driver: host.player }, ...host.opponents.slice(1)]
      this.items = host.items.secondView(this.racers)
      this.countdown = host.countdown
      this.splitPartner = host
      this.rough = host.rough
      this.secondView = true
      this.prepareCircuit(true, false)
      return
    }
    if (grid && 'partners' in grid) {
      this.opponents = []
      this.countdown = this.player.distance = this.player.lateral = 0
      for (const partner of grid.partners) this.racers.push(new Chassis(partner, 0, 0, track, boostTop))
      this.items = new RaceItems(track, this.racers, difficulty, true, assisted, this.road.frame, grid.rows)
      this.padHop = new PadHop(this.items.gates)
      return
    }
    if(turn || descent) {
      this.opponents = []
      this.items = new RaceItems(track, this.racers, difficulty, false, assisted, this.road.frame)
      if (!descent) this.padHop = new PadHop(this.items.gates)
      return
    }
    // A Pro+ champion facing a Turbo road vehicle matches a quarter of
    // its straight-line upgrade at the grid. Tractors need the full gain
    // to compete. Nothing here depends on the player's pace or position.
    const turboMatch = this.champion && this.cupGrid && this.turbocharged && !isTractor(car) ? .25 : 0
    // A saved Cup owns its entire roster, including four-car legacy saves.
    const roster = rivals && rivals.length >= localGridSize - 1 ? rivals.slice(0, localGridSize - 1)
      : rivals ? scenicGrid(car, track).map((c, i) => rivals[i] ?? c)
      : gridSize === localGridSize ? castGrid({ humans: onSofa(driverId), rides: [car], tracks: [track.id], specialists: this.specialists })
      : scenicGrid(car, track)
    this.crew = crewOf([car, ...roster], onSofa(driverId))
    const full = roster.length === localGridSize - 1
    if (full) this.player.distance = gridStation(roster.length)
    this.opponents = roster.map((opponent, i) => {
      const distance = full ? gridStation(i) : [-4, -8, -13][i]
      const match = i === 0 ? turboMatch : 0
      const level = this.familyRace ? familyPlan : levels[difficulty]
      // The drift specialists of Pro keep a pace of their own. All the others
      // share one plan: what each makes of it is his character (rival-minds.ts).
      const pace = difficulty === 'pro' && i < (this.cupGrid ? 2 : 1) ? i : 1
      const launch = i < 3 ? i : 1 + (i * 5 % 13) * .28
      // Class-match each rival's power and speed limits at the start.
      const relativeTop = clamp(opponent.topSpeed / car.topSpeed, .9, 1.08)
      const top = car.topSpeed * (.82 + relativeTop * .18) / 3.6 * level.pace * (1 - .022 * pace) * (1 + match * (kits.turbo.top - 1))
      const cap = difficulty === 'pro'
        ? top / level.pace * performance(makeTune(opponent)).boost.top
        : top * 1.1
      const driver = new Chassis(opponent, distance, 0, track, cap)
      this.racers.push(driver)
      const power = (car.acceleration * .8 + opponent.acceleration * .2) * level.power * (1 - .025 * launch) * (1 + match * (kits.turbo.power - 1))
      const corner = level.corner * (.8 * car.grip + .2 * opponent.grip) * (1 - .035 * pace)
      return {
        slot: i + 1, driver, top, power,
        speeds: this.road.speedPlan(top, corner, level.brake),
        line: 0, reaction: [.23, .15, .32][i] ?? .16 + .024 * (i * 3 % 11),
        boostReady: [4.5, 2.9, 3.7][i] ?? 3 + .22 * (i * 9 % 23), boostEnd: 0,
      }
    })
    const level = this.familyRace ? familyPlan : levels[difficulty]
    this.parPlan = this.road.speedPlan(car.topSpeed / 3.6 * level.pace * .978, level.corner * car.grip * .965, level.brake)
    this.makeMinds([0])
    this.seedGrid(0)
    this.items = new RaceItems(track, this.racers, difficulty, true, assisted, this.road.frame)
    this.items.minds = this.minds
    this.prepareCircuit(full, !grid)
  }

  private prepareCircuit(full: boolean, quick: boolean) {
    const { track, difficulty } = this
    this.padHop = new PadHop(this.items.gates)
    if (isRacingTrack(track)) {
      const tricks = new TrickRun(track, difficulty, this.assisted)
      if (tricks.offered) this.tricks = tricks
      if (this.tricks && !this.secondView && this.opponents.length) this.showmen = new RivalTricks(track, difficulty, this.familyRace)
    }
    // A feature whose stations the raced card lacks stays unbuilt.
    if (track.id === 'airport' && isRacingTrack(track) && featureReady('airport.formation')) this.formation = new RunwayFormation(track.length)
    if (full && track.id === 'vonarland' && isRacingTrack(track) && featureReady('vonarland.lanterns')) this.lanterns = new HallLanterns(track.length)
    if (full && track.id === 'saebol' && isRacingTrack(track) && featureReady('saebol.whales')) this.whales = new WhaleBreach(track.length, this.stunts.forks[0])
    if (full && track.id === 'hraun' && isFullRace(track) && featureReady('hraun.mitten'))
      this.mitten = new FordMitten(track.length, this.items.gates.find(g => g.kind === 'pad'))
    if (full && track.id === 'saebol-3' && isFullRace(track) && featureReady('saebol-3.parade'))
      this.parade = new FarmParade(track, this.items.gates)
    if (full && track.id === 'astun' && isFullRace(track) && featureReady('astun.garden')) {
      this.pinwheelGust = true
      this.garden = new PinwheelGarden(track.length)
    }
    if (full && track.id === 'alfadalur' && isFullRace(track) && featureReady('alfadalur.lift')) this.starLift = new StarLift(track.length)
    if (full && track.id === 'hals' && isFullRace(track) && featureReady('hals.kite')) this.driftKite = new DriftKite(track.length)
  }

  addLocalDriver(tune: Tune, driverId?: DriverId, handicap: Handicap = 0) {
    if (this.racers.length !== localGridSize || this.splitPartner || this.time || this.networkSlot >= 0)
      throw new Error('Split racing needs a fresh twelve-driver grid')
    this.splitPartner = new Race(this.track, this.racers[1].car, tune, this.manual,
      this.difficulty, 0, this.assisted, undefined, { grid: this }, false, undefined, driverId, handicap)
    const people = onSofa(this.driverId, driverId ?? null)
    this.crew = crewOf(this.racers.map(d => d.car), people)
    this.splitPartner.crew = [people[1], people[0], ...this.crew.slice(2)]
    if (this.minds) {
      this.makeMinds([0, 1])
      if (ropes.drawn) this.rope = this.splitPartner.rope = new SofaRope()
    }
    return this.splitPartner
  }

  private makeMinds(humans: readonly number[]) {
    this.minds = new RivalMinds(this, humans, fieldLevels[this.familyRace ? 'family' : this.difficulty], this.crew.slice(1))
    if (this.items) this.items.minds = this.minds
  }

  // What the minds of the field may know of the race (Field in rival-minds.ts).
  /** The rematch against the champion of a Pro Cup: everybody drives his own plan and waits for nobody. */
  get unfolded() { return this.champion && this.cupGrid }
  /** Slots of the drift specialists. They never read where anybody is. */
  get specialists() { return this.difficulty !== 'pro' ? 0 : this.cupGrid ? 2 : 1 }
  plan(distance: number) { return this.road.sample(this.parPlan!, distance + 2) }
  bendAt(distance: number) { return this.road.sample(this.road.bend, distance) }
  goal(slot: number, distance: number) { return this.road.sample(this.opponents[slot - 1].speeds, distance + 2) }
  busy(index: number) {
    const s = this.items.states[index]
    return !!s && (s.hit > 0 || s.react > 0 || s.slow > 0)
  }

  // Stable identity for shared cues when the mix follows the other driver.
  /** The race of the other seat, whichever this one is. */
  get splitOther() { return this.splitPartner }
  get splitHost(): Race | undefined {
    if (this.networkSlot < 0 && this.splitPartner) return this.secondView ? this.splitPartner : this
  }

  get manual() {
    return this.manualMode
  }

  // Read-only telemetry. A manual shift can take anything from 55 to 260 ms.
  get powerCut() { return this.shiftCut > 0 }

  get driftReleased() { return !!this.driftExit }

  get canDownshift() {
    const top = this.player.car.topSpeed / 3.6 * this.spec.top
    return this.gear > 1 && this.player.speed <= top * gears[this.gear - 2] * 1.02
  }

  get proDrifterSlot() {
    // Mirroring the grid changes lanes, never the difficulty of a retry.
    return this.difficulty === 'pro' && this.networkSlot < 0 && this.opponents.length ? (this.splitPartner ? 2 : 1) : 0
  }

  get proDrift(): Readonly<Pick<Race, 'driftTier' | 'miniTurboTier' | 'miniTurbo' | 'hop'>> | undefined {
    return this.drifter?.seat ?? this.splitPartner?.drifter?.seat
  }

  get cupDrift(): Race['proDrift'] {
    return this.cupDrifter?.seat
  }

  // Mirror the grid and the rivals' preferred lines together. Only local
  // races with opponents have a side to draw. Retries can reuse a seed.
  seedGrid(seed: number) {
    if (!this.opponents.length || this.networkSlot >= 0 || this.time !== 0 || this.countdown <= 0) return
    const side = seed & 1 ? -1 : 1
    this.minds?.seed(seed)
    if (this.racers.length === localGridSize) {
      this.player.lateral = side * gridLane(this.opponents.length)
      for (const rival of this.opponents) {
        rival.driver.lateral = side * gridLane(rival.slot - 1)
        rival.line = rival.driver.lateral * .77
      }
      return
    }
    this.player.lateral = side * gridOffset
    for (const rival of this.opponents) {
      rival.driver.lateral = (rival.slot % 2 ? -1 : 1) * this.player.lateral
      rival.line = side * openingLines[rival.slot - 1]
    }
  }

  // In a hosted race each seat has its own chassis. The host advances the
  // shared pickups and hazards once, after all seats have moved.
  bindNetworkItems(items: RaceItems, slot: number) {
    this.items = items
    this.padHop = undefined
    this.formation = undefined
    this.lanterns = undefined
    this.whales = undefined
    this.mitten = undefined
    this.parade = undefined
    this.pinwheelGust = undefined
    this.garden = undefined
    this.starLift = undefined
    this.driftKite = undefined
    this.networkSlot = slot
    this.drifter = undefined
    this.cupDrifter = undefined
  }

  setManual(manual: boolean) {
    // Switching in the pause menu preserves the driveline. The next physics
    // tick applies the new shift policy, including any necessary downshift.
    this.manualMode = manual
  }

  get position() {
    let place = 1
    const player = this.player
    for (const { driver } of this.opponents) {
      if (player.finished === null) {
        if (driver.distance > player.distance) place++
      } else if (driver.finished !== null && driver.finished < player.finished) place++
    }
    // Cup order uses the original seat for a dead heat.
    const other = this.splitPartner?.player
    if (this.secondView && other && player.finished === other.finished &&
        (player.finished !== null || player.distance === other.distance)) place++
    return place
  }

  get lap() {
    return Math.min(this.track.laps, this.lapTimes.length + 1)
  }

  // An exhausted bottle refills under a held button before it can fire
  // again. Both HUDs wait for the same release or recharge as the engine.
  get cometCue() {
    return !this.empty && !!this.starLift?.canLight(this.nitro,this.spec.boost.drain)
  }

  private prepareDrive(dt: number, drive: Drive) {
    if (this.player.finished !== null) return false
    // A spin or flip ignores the driver's input for its lock. Never when
    // assisted: the class's lock is zero for a soft reaction.
    const reacting = this.networkSlot < 0 ? this.items.player : this.items.states[this.networkSlot]
    this.reactionLock = !this.road.descent && !!reacting && controlLocked(reacting, isTractor(this.player.car))
    if (this.reactionLock) drive = {...drive, throttle: 0, brake: 0, steer: 0, boost: false, handbrake: false}
    // Keep the button distinct from pulses applied by help, items and drift.
    this.boostRequested = drive.boost
    this.throttle = clamp(drive.throttle, 0, 1)
    this.impact *= Math.exp(-6 * dt)
    this.lit += dt
    this.down = this.player.air > .15 ? 0 : this.down + dt
    this.shove.age += dt
    if (this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - dt)
      if (this.countdown < 1e-9) this.countdown = 0
      this.rpm = smooth(this.rpm, idle + this.throttle * 5450, 9, dt)
      return false
    }

    if (drive.reset) this.recover()
    this.beforeDistance = this.player.distance
    this.beforeLateral = this.player.lateral
    if (this.tricks) drive = roundTheStunt(this.track, this.player) ? this.tricks.pass(dt, this.player, drive) : this.tricks.step(dt, this.player, drive)
    this.control(dt, drive)
    this.throwAhead(dt, drive.brake > .3)
    this.steered = this.player.lateral - this.beforeLateral
    return true
  }

  step(dt: number, drive: Drive, otherDrive?: Drive) {
    if (dt <= 0) return
    const partner = this.splitPartner
    const active = this.prepareDrive(dt, drive)
    const otherActive = partner && otherDrive && partner.prepareDrive(dt, otherDrive)
    if (!active && !otherActive) return

    // Keep the field clock running even if the first driver has finished.
    // Each driver's own finish and lap times stay frozen at the beam.
    const previous = this.time
    if (!active && partner) this.time = partner.time
    if (partner && active && otherActive) this.rope?.step(dt, [this.player, partner.player],
      [!this.reactionLock && !this.player.carry, !partner.reactionLock && !partner.player.carry],
      (i, seconds) => { const s = this.items.states[i]; s.turbo = Math.max(s.turbo, seconds) })
    this.moveField(dt, partner)
    this.time = previous
    if (active) this.afterMove(dt, drive)
    if (otherActive && otherDrive) partner.afterMove(dt, otherDrive)
    this.playInTheHeath(dt, partner)
    if (this.networkSlot < 0 && !this.road.descent) {
      this.items.step(dt, drive, otherDrive)
      // Whoever is hit beside an island turns and slides on his own side of it.
      for (const d of this.racers) if (d.reaction) this.keepLane(d)
    }
    if (active) this.afterItems(dt)
    if (otherActive) partner.afterItems(dt)
  }

  // Thrown out of a great place: faster than any bottle, but never faster
  // than the next bend allows, whoever holds the wheel. It keeps its speed until
  // late, or the two in front get away at Ástún, where a bend comes 240 metres on.
  private throwAhead(dt: number, braking: boolean) {
    const run = this.tricks, p = this.player
    if (!run) return
    // Whoever steps on the brake has his own speed back.
    if (braking && run.push) run.letGo()
    // A perfect one carries the car past two rivals, however long that takes within reason.
    if (run.power === 3 && run.thrown < longestThrow) {
      let ahead = 0, next = Infinity
      for (const o of this.racers) if (o !== p && o.finished === null && o.distance > p.distance) {
        ahead++
        next = Math.min(next, o.distance - p.distance)
      }
      if (run.thrown === 0) this.throwPast = Math.max(0, ahead - 2)
      if (ahead > this.throwPast && next < throwReach) run.push = Math.max(run.push, .12)
    }
    if (!run.push) return
    // Nothing hits a car in the middle of its throw.
    if (run.power === 3) { const s = this.networkSlot < 0 ? this.items.player : this.items.states[this.networkSlot]; s.immune = Math.max(s.immune, .1) }
    const plan = this.throwPlan ??= this.road.speedPlan(p.boostTop * 1.5, (this.assisted ? 33 : 37) * p.car.grip, 22)
    const most = Math.max(p.speed, this.road.sample(plan, p.distance + p.speed * .15))
    p.speed = Math.max(p.speed, run.hold(dt, p.speed, p.boostTop, most))
    // It burns behind the car as long as it throws.
    p.boost = true
    p.brake = false
  }

  private afterMove(dt: number, drive: Drive) {
    const before = this.beforeDistance
    if (this.player.open) this.ride(dt)
    this.garden?.step(before, this.player.distance, drive.steer, this.steered, dt)
    this.formation?.step(this.player.distance, this.player.lateral)
    this.whales?.step(this.player.distance, this.player.branch, dt)
    this.starLift?.step(before, this.player.distance, dt, drive.boost, this.player.boost, boostPending(this))
  }

  /** One car of a LAN race: the host keeps the heath for all of them. */
  playHosted(rough: RoughRun, dt: number, time: number) {
    if (this.player.open) rough.move(dt, time, this.networkSlot, this.player, this.hand)
  }

  private playInTheHeath(dt: number, partner?: Race) {
    if (this.networkSlot >= 0 || !this.player.open) return
    const rough = this.rough ??= new RoughRun(this.track, this.racers.length)
    if (partner && !partner.rough) partner.rough = rough
    // The clock of whoever is still driving: the other one's stands at his finish.
    const now = partner && this.player.finished !== null ? partner.time : this.time
    for (let i = 0; i < this.racers.length; i++) {
      const d = this.racers[i]
      rough.move(dt, now, i, d, i === 0 ? this.hand : d === partner?.player ? partner.hand : undefined)
    }
    rough.roll(dt, now, this.racers, partner ? 2 : 1)
  }

  // The ground under a car beside the road, and the flight back onto it.
  private ride(dt: number) {
    const p = this.player
    if (this.carriers.length && Math.abs(p.lateral) <= p.limit + .5 && carryAt(this.track, this.carriers, p.distance)) {
      if (p.air || this.body.aloft) this.body.reset(p)
      return
    }
    this.body.step(dt, this.track, this.track.at(p.distance, this.here), p, p.heath)
  }

  private afterItems(dt: number) {
    const before = this.beforeDistance, lateral = this.beforeLateral
    this.mitten?.step(before, lateral, this.player, this.items, dt)
    this.parade?.step(before, lateral, this.player, this.items, dt)
    this.time = this.player.finished ?? this.time + dt
    if (this.splitPartner && this.player.finished !== null) {
      // The other camera may still be racing for several laps. Park at
      // the timed pose without spinning wheels, a stuck boost or shake.
      this.player.speed = this.player.sideSpeed = this.impact = this.throttle = 0
      this.player.boost = this.player.brake = this.drifting = this.boostRequested = false
      this.rpm = idle
      this.drift.clear(this)
    }
  }

  protected moveField(dt: number, partner?: Race) {
    if (this.minds) {
      for (const e of this.items.events) if (e.id > this.hitSeen) {
        this.hitSeen = e.id
        if (e.kind === 'hit' && e.owner !== undefined) this.minds.struck(e.racer, e.owner)
        else if (e.kind === 'use' && e.racer) this.minds.fired(e.racer)
      }
      this.minds.step(dt)
      // The wind of the family, or the good line: Eyrún's wheel tracks give two percent.
      const { wind, scenes: { carried } } = this.minds
      this.familyWind = Math.max(wind[0], .125 * carried[0])
      if (partner) partner.familyWind = Math.max(wind[1] ?? 0, .125 * (carried[1] ?? 0))
    }
    for (const rival of this.opponents) {
      const d = rival.driver
      if (d === partner?.player) continue
      if (d.finished === null) {
        this.pilot(dt, rival)
        const round = this.showmen && d.open && roundTheStunt(this.track, d)
        if (round) this.showmen!.pass(rival.slot, d)
        const thrown = round ? 0 : this.showmen?.step(dt, rival.slot, d, rival.top)
        if (thrown) { d.speed = Math.max(d.speed, thrown); d.boost = true }
      } else {
        // Carry finishers through the timing gate and out of the player's way.
        d.speed = Math.max(0, d.speed - 5 * dt)
        d.distance += d.speed * dt
        d.steer = smooth(d.steer, 0, 4, dt)
        d.yaw = smooth(d.yaw, 0, 4, dt)
        d.boost = false
        d.brake = d.speed > 0
      }
    }
    if (this.networkSlot < 0) for (const driver of this.racers) driver.land(dt)
    for (let i = 0; i < this.racers.length; i++) {
      const driver = this.racers[i]
      if (driver.finished !== null) continue
      for (let j = i + 1; j < this.racers.length; j++) {
        const other = this.racers[j]
        if (other.finished === null) this.contact(driver, other, dt)
      }
      if (partner && driver === partner.player) partner.advance(driver, dt)
      else this.advance(driver, dt)
      // Rakettureið: the rocket holds the ride's speed and keeps the car on
      // the road while steering still moves it across; the line ends a ride.
      const seat = this.networkSlot < 0 ? this.items.states[i] : driver === this.player ? this.items.states[this.networkSlot] : undefined
      const floor = rideFloor(seat, driver.boostTop, driver.wind)
      if (seat && floor >= 0) {
        if (driver.finished !== null) {
          stopRunning(seat, 'ride')
        } else {
          driver.speed = Math.max(driver.speed, floor)
          const keep = driver.limit - rideShoulder
          // In the countryside the rocket steers home in control(). Starting
          // the ride must never warp a car across the entire field.
          const over = Math.abs(driver.lateral) - keep
          if (over > 0 && (!driver.open || over < .12)) {
            driver.lateral = Math.sign(driver.lateral) * keep
            if (driver.sideSpeed * driver.lateral > 0) driver.sideSpeed = 0
          }
        }
      }
    }
  }

  // Carry more speed when the driver is picking a line. Allow time
  // between steering taps, but back off if they keep pushing at a verge.
  private planCorner(dt: number, input: Drive, limit: number, out: number) {
    if (input.handbrake || !this.safeSpeed || !this.turnSpeed) {
      this.assistBraking = this.steeringConfidence = this.steeringMean = 0
      return
    }
    const p = this.player
    const offset = out ? 0 : (p.lateral + p.sideSpeed * .28) / limit
    const outward = input.steer * offset > 0
    const room = outward ? clamp((.57 - Math.abs(offset)) * 5, 0, 1) : 1
    // A steady bias on a wheel or held stick is not a fresh correction.
    this.steeringMean = smooth(this.steeringMean, input.steer, .85, dt)
    const motion = Math.min(Math.abs(input.steer), Math.abs(input.steer - this.steeringMean))
    // The calibrated stick has already passed its dead zone. A change of
    // one eighth of the available steering travel is a full correction.
    let correction = clamp((motion - .025) * 10, 0, 1) * room
    if (this.familyRace && correction > 0) {
      // Reward a tap toward the upcoming bend or back toward the middle.
      // A wrong-way tap still gets help, but no big increase in corner speed.
      const entry = this.road.sample(this.road.bend, p.distance + p.speed * .2)
      const aim = .64 * entry * p.speed * p.speed / this.wind - p.lateral * 4.1 - p.sideSpeed * 2.2
      if (aim * input.steer <= 0) correction *= .08
    }
    const rate = correction > this.steeringConfidence ? 9 : room < .3 ? 3 : .29
    this.steeringConfidence = smooth(this.steeringConfidence, correction, rate, dt)
    const ahead = p.distance + p.speed * .13
    const corner = this.road.sample(this.turnSpeed, ahead) * (1 + .1 * this.familyWind)
    const still = this.road.sample(this.safeSpeed, ahead), coast = still + (corner - still) * .97 * this.familyWind
    const support = Math.max(.55 * out, clamp(this.steeringConfidence * 1.5, 0, 1))
    // There is room to run wide in the heath: the help lets him keep his speed there.
    const wild = .74 * out * p.car.topSpeed / 3.6 * this.spec.top
    const excess = p.speed - Math.max(wild, coast + (corner - coast) * support)
    const pressure = clamp(.23 + .24 * excess, 0, .92)
    this.assistBraking = smooth(this.assistBraking, pressure, pressure > this.assistBraking ? 13 : 8, dt)
    if (this.assistBraking < .002) this.assistBraking = 0
    this.throttle *= clamp((-excess - .64) * .38, 0, 1)
  }

  // Predict lateral drift a fraction of a second ahead. Keep most of the
  // driver's steering near the centre and help more on the outside.
  private guide(steer: number, limit: number) {
    const p = this.player
    const descent = this.road.descent
    const command = steer
    const horizon = descent ? .36 : guideHorizon
    const arc = this.road.sample(this.road.bend, p.distance + p.speed * .1)
    const pull = arc * p.speed ** 2 * (descent ? .56 : .64) / this.wind
    const offset = p.lateral + horizon * p.sideSpeed - pull * .041
    const side = Math.sign(offset)
    const strength = (descent ? 20 : 22) * p.car.grip * this.spec.grip
    const compensation = clamp(pull / strength, -.85, .85)
    // Out in the heath the help leads along the horseshoes, not back to the road.
    if (this.heath.away) {
      if (this.heath.leaving) return command
      const aim = this.heath.line(this.track, p, command) - p.lateral
      return clamp(compensation * 1.1 + clamp(.13 * aim, -.75, .75) - .105 * p.sideSpeed + .3 * command, -1, 1)
    }
    // On the way home it does not dawdle: straight at the edge, for the leap.
    const off = Math.abs(p.lateral) - limit
    if (p.open && off > .3) {
      const back = -Math.sign(p.lateral) * clamp(5 + off * .9, 5, 13)
      return clamp(compensation * 1.1 + .22 * (back - p.sideSpeed) + .15 * command, -1, 1)
    }
    const weight = clamp((Math.abs(offset) / limit - .28) / .51, 0, 1)
    const edge = weight * weight * (3 - 2 * weight)
    // On release the bank can be dozens of metres away. Use more lock
    // until the car approaches the familiar shoulder, then ease it off.
    const home = p.open ? clamp((Math.abs(offset) - limit + 1) * .09, 0, .5) : 0
    const recover = clamp(compensation - side * (.15 + edge * .28 + home) - p.sideSpeed * .09, -1, 1)
    steer = steer * (1 - edge * (side * steer > 0 ? .89 : .18)) +
      compensation * .24 * (1 - edge) + recover * edge
    if (descent) {
      // Aim for the narrowing deck while there is still room to turn.
      // Blend back out as the far end opens up under the rear wheels.
      const station = p.distance < bridge ? Math.min(bridge, p.distance + p.speed * 1.95 + p.halfLength)
        : Math.max(bridge, p.distance - p.halfLength)
      const narrow = (roadWidth - descentWidth(station)) / (roadWidth - descentWidth(bridge))
      const centre = compensation - .35 * p.lateral - .14 * p.sideSpeed + command * .024
      steer += (centre - steer) * narrow
    }
    if (this.stunts.forks.length) {
      const at = p.distance % this.track.length
      const fork = forkAt(this.stunts.forks, at)
      if (fork) steer = guideFork(fork, at, p, command, compensation, steer)
    }
    return clamp(steer, -1, 1)
  }

  // Anticipate the closing bank and spend lateral speed to return, even
  // under steering lock. The near sample keeps the tyres inside as the
  // taper ends. A stationary car cannot move sideways on its own.
  private followBank(dt: number, bend: number, limit: number, room: number, riding: boolean, beside: boolean) {
    const p = this.player, side = p.lateral < 0 ? -1 : 1
    const offset = Math.abs(p.lateral)
    let across = side * p.sideSpeed
    if (riding) across = Math.min(across, (limit - rideShoulder - offset) / .38)
    // Beside a ramp or a loop the road ends softly.
    if (beside) across = Math.min(across, Math.max(0, limit - offset) / .12)
    // Either there is ground under the next metres, or there will be when he gets there.
    const rate = p.speed / Math.max(.7, 1 - Math.abs(bend) * limit)
    const ahead = (t: number) => extraRoom(this.track, p.distance + rate * t, side)
    if (room > 0 || this.heath.away === side) {
      const spare = limit - offset
      across = Math.min(across, (spare + Math.min(room || 9, ahead(.48)) - .65) / .48,
        (spare + ahead(.14) - .45) / .14, (spare + ahead(dt)) / dt)
    }
    p.sideSpeed = side * Math.max(-(offset > limit + 1 ? .6 : .42) * p.speed, across)
  }

  // How much of its full drag the loose ground has for a car beside the road. With help it is what it always was. Without,
  // a car that runs wide ploughs the harder the bend throws it out, and on the straight it rolls on: nobody crawls along a
  // fence. The heath takes the same from a car that only slid there. Whoever chose it drives as on the road.
  private plough(bend: number, field: number, inside: boolean) {
    if (inside || this.assisted) return 1 - field
    const p = this.player, cut = bend * Math.sign(p.lateral) / .004
    const thrown = clamp(Math.abs(bend) * p.speed ** 2 / 20, 0, 1)
    // Nobody gets round the inside of a bend for nothing.
    const verge = Math.max(.15, cut > 0 ? Math.min(1, cut) : thrown)
    const heath = this.heath.away || this.heath.homing ? 0 : thrown
    return Math.min(1.5, (verge + (heath - verge) * field) * (this.difficulty === 'rookie' ? .5 : 1) * (softGround[this.track.id] ?? 1))
  }

  private control(dt: number, input: Drive) {
    const p = this.player
    const spec = this.spec
    const top = p.car.topSpeed / 3.6 * spec.top * (1 + .16 * this.familyWind)
    const clutch = this.manual ? clamp(input.clutch, 0, 1) : 0
    const pedal = this.throttle
    let brake = clamp(input.brake, 0, 1)
    const limit = p.limit
    const descent = this.road.descent
    const shoulder = descent ? Math.min(.96, .42 * limit) : 1.05
    const edgeRoom = limit - Math.abs(p.lateral)
    // The heath beside the road. Around a ramp or a loop it is a way of its own.
    const wide = p.open ? stuntDivide(this.track, p.distance) : 0
    const beyond = Math.abs(p.lateral) - limit, inside = wide > 0 && beyond <= wide * .5
    const room = p.open && !inside ? extraRoom(this.track, p.distance, p.lateral < 0 ? -1 : 1) : 0
    // Beside a ramp the road has no wall either: its shoulder is no brake there.
    const field = inside ? .8 : clamp(room * .5, 0, 1)
    const out = p.heath = room > 0 ? smoothly(beyond / 2.2) : 0
    const flying = p.air > .04
    const runway = runwayFraction(this.track, p.distance)
    const ordinaryRoad = room > 0 ? 1 : 1 - runway
    // The runway has no loose shoulder inside its lights. Its grass starts
    // when the outer tyres actually cross the strip's edge.
    const surfaceRoom = room > 0 ? edgeRoom + 1.19 * runway : edgeRoom
    const gravel = clamp(1 - surfaceRoom / shoulder, 0, 1) * ordinaryRoad
    // The outside tyres leave the packed gravel before the centre of the
    // chassis reaches the verge. The broad runway apron stays fully usable.
    const verge = descent ? 0 : clamp((1.19 - surfaceRoom) / 1.14, 0, 1)
    this.grass = verge * verge * (3 - 2 * verge) * ordinaryRoad
    const bend = this.road.sample(this.road.bend, p.distance)
    const grade = this.road.sample(this.road.grade, p.distance)
    if (this.assisted) {
      this.planCorner(dt, input, limit, out)
      brake = Math.max(brake, this.assistBraking)
    }
    let banked = false
    if (!descent) {
      const state = this.networkSlot < 0 ? this.items.player : this.items.states[this.networkSlot]
      const loose = rules.version === 2 && !!this.slip.side && (this.slip.by === 'lift' || this.slip.by === 'flick')
      this.drift.update(this, dt, loose ? {...input, handbrake: true} : input, bend, state.hit > 0, this.steeringConfidence, state)
      this.lanterns?.step(p.distance, this.driftTier, this.drift.paidThisTick)
      banked = driftOnHold(this,state)
      this.padHop?.update(this,input)
    }
    const throttle = this.throttle
    this.shiftCut = Math.max(0, this.shiftCut - dt)

    const ratio = p.speed / (top * gears[this.gear - 1])
    const up = this.manual ? input.shiftUp : ratio > .94 && !this.shiftCut
    const down = this.manual ? input.shiftDown : ratio < .54
    // An automatic launch clutch prevents stalls. Manual shifts
    // under clutch take less time than flat-shifting with the throttle open.
    // Neither direction can shorten an impact or recovery cut.
    if (up && this.gear < gears.length) {
      this.gear++
      this.shiftCut = Math.max(this.shiftCut, this.manual ? .26 - .205 * clutch : .13)
    } else if (down && this.canDownshift) {
      this.gear--
      // A sudden impact can drop us through several downshift thresholds.
      // Use the usual shift points, but interrupt power only once.
      if (!this.manual) {
        while (this.gear > 1 && p.speed < top * gears[this.gear - 1] * .54) this.gear--
      }
      this.shiftCut = Math.max(this.shiftCut, this.manual ? .26 - .205 * clutch : .1)
    }

    const maxSpeed = top * gears[this.gear - 1]
    const revs = p.speed / maxSpeed
    const coupled = Math.max(idle + throttle * 1400, revs * redline)
    this.rpm = smooth(this.rpm, Math.min(redline, coupled * (1 - clutch) +
      (idle + pedal * (redline - idle)) * clutch), 15, dt)
    const engaged = this.shiftCut > 0 ? 0 : 1 - clutch
    const powerBand = .58 + .42 * clamp(revs * 1.8 + (this.gear === 1 ? .85 : 0), 0, 1)
    this.turbo = smooth(this.turbo, throttle * clamp(revs * 1.5, 0, 1), 2.5, dt)
    const spool = this.turbocharged ? .77 + .23 * this.turbo : 1
    const engine = p.car.acceleration * (this.classPower ?? spec.power) * spool * powerBand
    if (this.nitro >= .18 || !input.boost) this.empty = false
    const burst = this.miniTurbo > 0 && !banked && !input.handbrake && brake < .1 && throttle > .2 && clutch < .45
    const bottle = !this.shiftCut && !burst && !banked && input.boost && !this.empty && this.nitro > 0 && p.speed > 4 &&
      throttle > .2 && clutch < .45 && !input.handbrake && brake < .1
    // The leap home: everything he did out there pushes now.
    const rocket = this.rocket > 0 && throttle > .2 && brake < .1
    this.rocket = Math.max(0, this.rocket - dt)
    p.boost = bottle || burst || rocket
    // Opened with the green light or straight out of a slide, it pushes a good deal harder for a moment.
    this.perfect = Math.max(0, this.perfect - dt)
    if (bottle) {
      // One green light, one perfect start, however often he pumps the key.
      const start = !this.greenSpent && this.time < perfectWindow.start + (this.green ? startRoll : 0)
      if (this.shut > nitroGap && !descent && (start || perfectMoment(-1, this.drift.released, turboSeconds[this.drift.releasedTier]))) {
        this.perfect = perfectPush.seconds
        this.perfects++
        if (start) this.greenSpent = true
      }
      if (this.shut > nitroGap) this.lit = 0
      this.shut = 0
    } else this.shut += dt
    // The press counts, not the wheels: no bottle opens below walking pace.
    if (input.boost && this.time < perfectWindow.start) this.green = true
    this.driftKite?.step(p.distance, dt, this, this.drift.paidThisTick, burst, this.drift.parkedTier)
    p.brake = brake > .08 || input.handbrake

    // What a machine keeps of its road speed out there: a tractor all of it.
    // What he has played for already pushes him on the way.
    const pace = heathPace(p.car.id)
    const keep = 1 - (1 - pace - (1.015 - pace) * this.hand.leap) * out
    const target = p.boost && this.gear === gears.length ? p.boostTop * keep : Math.min(maxSpeed, top * keep)
    const ratioTop = p.speed / top
    const thrust = Math.max(burst ? turboThrust[this.miniTurboTier] : bottle ? spec.boost.thrust * (this.perfect > 0 ? perfectPush.more : 1) : 0, rocket ? 12 : 0)
    const acceleration = (engine * (1 - .68 * ratioTop ** 2) + thrust) * throttle * engaged
    // The loose bank beyond the compacted mountain line slows even rally tyres.
    const bankDrag = descent ? gravel * (.8 + .2 * spec.gravel) * (.43 * p.speed + 2)
      : (gravel * spec.gravel * (.21 * p.speed + 1.5) + this.grass * (.23 * p.speed + 1.3)) * this.plough(bend, field, inside)
    const drag = .35 + 1.25 * ratioTop ** 2 + (descent ? 9.81 : 7) * grade * Math.min(1, p.speed) + bankDrag
    // Power through a committed slide. Lifting still tightens the turn and
    // braking with no direction selected retains ordinary handbrake drag.
    const handbrakeDrag = this.drift.direction ? 1.8 - 1.4 * throttle : 7.7
    const decel = (input.handbrake ? handbrakeDrag : 0) + 15.5 * this.wind * brake
    const limiter = Math.max(0, p.speed - target) * (out ? 1 : 1.65) * (1 - clutch)
    // Nothing slows a car in the air, and the leap home pushes there too.
    if (flying) p.speed = Math.max(0, p.speed + (p.speed < target ? rocket ? 7 : Math.min(5, .8 * acceleration) : -.3) * dt)
    else p.speed = Math.max(0, p.speed + ((p.speed < target ? acceleration : 0) - drag - decel - limiter) * dt)

    // In a manual line the driver supplies most of the cornering force. A
    // keyboard tap should move the car promptly but stop feeding lock after
    // release. Keep the gentler response on the mountain and with help on.
    const direct = !descent && !this.assisted
    if (p.open) {
      // A child who leans into a bend drifts round it. The bend may be a moment ahead.
      const soon = this.assisted ? this.road.sample(this.road.bend, p.distance + p.speed * .5) : 0
      // At the very edge there is nothing left to drift round: he wants out.
      const leaning = this.assisted && Math.sign(input.steer) * p.lateral < limit * .7 &&
        Math.max(bend * input.steer, soon * input.steer) * p.speed ** 2 > 4 * Math.abs(input.steer)
      const lock = (direct ? .89 : .64) * bend * p.speed ** 2 / this.wind / ((direct ? 30 : 22) * p.car.grip * spec.grip)
      // At a fork a full lock picks a lane first.
      const choosing = this.stunts.forks.length && Math.abs(p.lateral) < limit * .6 && forkAt(this.stunts.forks, p.distance % this.track.length)
      // With help nobody is led away from the line itself.
      this.heath.intend(dt, this.track, p, clamp(input.steer, -1, 1), lock, !!this.drift.direction || input.handbrake || !!choosing || leaning || this.assisted && this.finish - p.distance < 300, this.assisted)
    }
    let steer = clamp(input.steer, -1, 1)
    if (this.drift.direction) steer = .23 * this.drift.direction + .77 * steer
    else if (this.assisted && !input.handbrake && p.speed > 1) steer = this.guide(steer, limit)
    const response = steer ? (direct ? 16 : 10) : (direct ? 22 : 14)
    p.steer = smooth(p.steer, steer, response, dt)
    const sliding = descent ? input.handbrake && p.speed > 10 && Math.abs(p.steer) > .23 : !!this.drift.direction
    this.slide = smooth(this.slide, sliding ? 1 : 0, sliding ? 11 : 4, dt)
    const slip = rules.version === 2 && !descent ? this.slip.step(dt, {speed: p.speed, steer: clamp(input.steer, -1, 1), throttle, brake,
      handbrake: input.handbrake, across: bend * p.speed ** 2 / this.wind, asked: input.handbrake ? this.drift.direction : 0, assisted: this.assisted}, this.footing) : undefined
    if (slip) {
      this.driftPay = slip.over > .5 ? 0 : .7 + .75 * slip.sweet
      p.speed = Math.max(0, p.speed - slip.drag * dt)
    }
    this.drifting = (this.slide > .2 || this.autoDrift && this.driftCharge > .08) && p.speed > 9
    // The items read the slide from the car. A tenth of the charge means the
    // tyres are loaded in a real bend, by hand or by a child's own steering.
    const slide = p.slide ??= { on: false, tier: 0, released: Infinity, releasedTier: 0 }
    slide.on = this.drifting && this.driftCharge >= .1
    slide.tier = this.driftTier as SlideState['tier']
    slide.released = this.drift.released
    slide.releasedTier = this.drift.releasedTier
    const grip = p.car.grip * spec.grip * (1 - (.26 - .06 * field) * spec.gravel * gravel)
    // Tighter mountain bends need steering lock earlier, but offer less
    // peak bite than the circuits. Heading changes by horizontal metre.
    const soap = 1 - .5 * this.hand.soap
    const turn = soap * (descent ? 20 * grip * clamp(p.speed / 16, 0, 1) : (direct ? 30 : 22) * grip * clamp(p.speed / 22, 0, 1)) *
      (slip ? slip.grip : 1 + .24 * this.slide)
    // Far outside a bend the way round is longer and gentler.
    const wider = 1 / (1 + out * Math.max(0, -bend * p.lateral))
    const demand = (descent ? .56 * (1 - grade * grade) : direct ? .89 : .64) * bend * wider * p.speed ** 2 / this.wind
    const sideForce = p.steer * turn * (flying ? .4 : 1) - demand
    const damping = (descent ? 3.1 : direct ? 3.08 : 2.55) - .95 * this.slide
    const across = this.heath.surge ? .95 : out || this.heath.leaving ? .75 : .42
    p.sideSpeed = clamp(smooth(p.sideSpeed, sideForce / damping, damping, dt), -across * p.speed, across * p.speed)
    if (p.open && !this.reactionLock) {
      // Over the edge: once he means it, the road lets go at any speed.
      const side = this.heath.away
      if (this.heath.surge && side * p.sideSpeed < 22) p.sideSpeed = smooth(p.sideSpeed, side * Math.min(22, .95 * p.speed), 10, dt)
      const home = this.heath.homeward(dt, p, clamp(input.steer, -1, 1), flying), from = p.lateral < 0 ? -1 : 1
      if (home && -from * p.sideSpeed < home) p.sideSpeed = smooth(p.sideSpeed, -from * home, 8, dt)
      // A slope pulls. The bank at the outer edge is a bowl that swings a car back.
      if (out && !flying) p.sideSpeed -= roughPull * .85 * p.tilt * out * dt
    }
    if (this.reactionLock) p.sideSpeed *= Math.exp(-6 * dt)
    if (p.open) {
      const riding = rideFloor(this.networkSlot < 0 ? this.items.player : this.items.states[this.networkSlot], p.boostTop, p.wind) >= 0
      // Whoever drives with help and has not chosen the heath is not shoved into it either.
      if (this.heath.away || -edgeRoom > .9) this.onRoad = false
      else if (edgeRoom > .2) this.onRoad = true
      this.followBank(dt, bend, limit, room, riding, inside || this.assisted && this.onRoad)
    }
    p.lateral += p.sideSpeed * dt
    // Beside a stunt the inner side of the heath is closed too, softly.
    if (wide && !inside && Math.abs(p.lateral) < limit + wide) {
      const side = p.lateral < 0 ? -1 : 1
      p.lateral = side * Math.min(limit + wide, Math.max(Math.abs(p.lateral), limit + wide * .5) + 9 * dt)
      if (side * p.sideSpeed < 0) p.sideSpeed *= Math.exp(-14 * dt)
    }
    const edge = limit + room
    if (Math.abs(p.lateral) > edge) {
      const hit = Math.abs(p.sideSpeed)
      p.lateral = Math.sign(p.lateral) * edge
      if (rules.version === 2 && !descent) graze(p, Math.sign(p.lateral), p.steer * p.lateral > 0, dt, this.grit * (this.assisted ? .5 : 1))
      else p.sideSpeed *= -.34
      if (descent) {
        // Light brushes are recoverable. Hitting a bank sideways sheds the
        // speed a late braker might otherwise carry through a switchback.
        const hard = clamp((hit - 2) / 5, 0, 1)
        p.speed *= 1 - Math.min(.93, hit * .034 + .7 * hard) / this.wind
        p.sideSpeed = clamp(p.sideSpeed, -.42 * p.speed, .42 * p.speed)
        this.shiftCut = Math.max(this.shiftCut, .83 * hard)
      } else if (rules.version === 1) p.speed *= 1 - Math.min(.36, hit * .034) * this.grit * (inside ? .3 : 1)
      const side = Math.sign(p.lateral)
      // The outside of a sharp bend carries a steel guardrail. The open
      // stage uses a rail at the narrowing on either side of the bridge.
      const station = p.distance % this.track.length
      const rail = descent ? descentWidth(p.distance) < roadWidth :
        Math.min(station, this.track.length - station) > 35 && -side * bend > (this.track.id === 'airport' ? .0031 : .0065)
      this.impactAt(hit / 7, side, rail ? 'steel' : 'fence')
    }
    const yaw = Math.atan2(p.sideSpeed, Math.max(4, p.speed)) +
      (p.steer * (direct ? .088 : .035) + (slip ? slip.angle : (this.drift.direction || p.steer) * .32 * this.slide)) * Math.min(1, p.speed / 4) +
      this.drift.autoSide * .14 * Math.min(1, this.driftCharge * 3)
    // Straighten on the rail so the nose doesn't swing through roadside props.
    const clearance = .06 + (edge - Math.abs(p.lateral)) * .43
    if (rules.contact === 2) {
      const own = smooth(p.yaw - p.spin, yaw, 12, dt)
      settle(p, dt, this.assisted)
      p.yaw = clamp(own + p.spin, -clearance, clearance)
    } else p.yaw = clamp(smooth(p.yaw, yaw, 12, dt), -clearance, clearance)

    // The pump is off during a power cut. A shift can neither spend nor
    // earn charge, even when the driver holds the request through it.
    if (bottle) {
      this.nitro = Math.max(0, this.nitro - spec.boost.drain * dt)
      if (this.nitro === 0) this.empty = true
    } else if (!this.shiftCut && !burst && (gravel === 0 || out > .5) && p.speed > 8) {
      this.nitro = Math.min(1, this.nitro + dt * (spec.boost.refill * (1 + .15 * out) + spec.boost.slide * this.slide))
    }
  }

  private createDrifter(rival: Rival): DriftPilot {
    const car = rival.driver.car
    return {
      seat: new Race(this.track, car, makeTune(car), false, 'pro', 0, false, undefined, { grid: this, rival }),
      input: {
        throttle: 1, brake: 0, steer: 0, clutch: 0, handbrake: false,
        boost: false, shiftUp: false, shiftDown: false, reset: false,
      },
      next: 0, cooldown: 0, side: 0,
    }
  }

  // Pick the other branch early when someone parks on the island stretch.
  // A full grid may take several seconds to move across without cutting in.
  private blockedFork(d: Chassis) {
    if (!this.stunts.forks.length || this.time < 1) return 0
    const at = d.distance % this.track.length
    for (const fork of this.stunts.forks) {
      if (at < fork.start - 145 || at >= fork.end - forkApproach) continue
      for (const other of this.racers) {
        if (other === d || other.finished !== null || other.speed >= 3) continue
        const ahead = other.distance % this.track.length
        if (ahead > at && ahead >= fork.start + forkApproach && ahead <= fork.end - forkApproach)
          return Math.sign(other.lateral)
      }
    }
    return 0
  }

  // The same front specialist runs on every Pro grid. Ease off during
  // a slide and take the first clean exit. The pilot never reads player
  // time or placing, or writes a speed or position.
  private planDrift(rival: Rival, pilot: DriftPilot) {
    const { driver: d, slot } = rival
    const { seat, input } = pilot
    const cup = slot === 2 ? cupPlan[this.track.difficulty] : undefined
    const attack = this.champion && this.cupGrid && slot === 1 ? championPlan : undefined
    pilot.next = this.time + (attack?.interval ?? (cup ? .19 : .235))
    const turn = d.car.grip * seat.spec.grip * 30
    const bend = this.road.sample(this.road.bend, d.distance + d.speed * .18)
    const direction = Math.sign(bend)
    const base = .89 * bend * d.speed * d.speed / turn
    let limit = Infinity, arcLength = 0
    // Estimate the length of the present bend, then the speed needed
    // to reach the next apex. Only budget extra grip on a committed turn.
    for (let ahead = 0; ahead < 140; ahead += 7) {
      const arc = this.road.sample(this.road.bend, d.distance + ahead + 3)
      const loaded = (pilot.side || Math.abs(base) > .24) && Math.sign(arc) === direction && ahead < d.speed * .88
      const bite = loaded ? (attack?.loadedGrip ?? (cup ? 1.08 : 1.01)) : 1
      limit = Math.min(limit, Math.sqrt(turn * bite / .89 / Math.abs(arc) + 2 * (attack?.braking ?? 10) * ahead))
      if (arcLength === ahead && arc * direction * d.speed * d.speed > 5) arcLength += 7
    }
    let line = clamp(bend * 170, -1.7, 1.7) + (attack ? rival.line : rival.line * .12)
    if (limit > d.speed + 2) line = this.items.line(slot, d.distance, d.lateral, line)
    const blocked = this.blockedFork(d)
    const width = d.limit - 1.25
    // After launch, use the same passing checks as the other pilots.
    // Leave extra time for a lane change around a slow obstruction.
    let parkedLine: number | undefined
    for (const other of this.racers) {
      if (other === d || other.finished !== null || passes(other, d)) continue
      if (attack && this.time < 1) continue
      const gap = this.gap(other, d)
      const stopped = this.racers.length === localGridSize && this.time > 1 && other.speed < 3
      const look = stopped ? 2.5 : attack && other.speed < 15 ? 1.35 : .8
      if (gap < -3 || gap > 11 + Math.max(0, d.speed - other.speed) * look) continue
      const clearance = d.halfWidth + other.halfWidth
      if (Math.abs(line - other.lateral) < clearance + .45 ||
          (stopped && Math.abs(d.lateral - other.lateral) < clearance + .45)) {
        const side = Math.abs(d.lateral - other.lateral) > .4
          ? Math.sign(d.lateral - other.lateral) : other.lateral > 0 ? -1 : 1
        line = other.lateral + side * (clearance + .87)
        if (Math.abs(line) > width) line = other.lateral - side * (clearance + .87)
        if (stopped && gap > 0) parkedLine = line
      }
      if (!attack && gap > 0 && gap < 8 && Math.abs(other.lateral - d.lateral) < clearance + .12) {
        limit = Math.min(limit, Math.max(0, other.speed - 1))
      }
    }
    // A moving car in the next row mustn't steer the drift pilot back
    // into the path of a stopped vehicle.
    if (parkedLine !== undefined) line = parkedLine
    if (d.branch) line = d.branch * Math.max(3.25, line * d.branch)
    else if (blocked) line = -blocked * 4.5
    const offset = clamp(line, -width, width) - d.lateral
    // Each margin is fixed before the lights go out. The front driver
    // leaves about half a brake input of reserve at their decision rate.
    const brake = d.speed > Math.max(0, limit - (attack?.brakingRoom ?? cup?.brakingRoom ?? 1.6))
    let steer = base + .2 * offset - .115 * d.sideSpeed
    const charged = attack ? seat.driftTier === 3 : !cup || seat.driftTier > 1
    const exit = arcLength < d.speed * .25 || (charged && limit > d.speed + 8)
    if (pilot.side && (!seat.drifting || direction !== pilot.side || pilot.side * base < .16 ||
        (seat.driftTier && !brake && exit))) {
      pilot.side = 0
      pilot.cooldown = this.time + .35
    }
    if (!pilot.side && this.time >= pilot.cooldown && !seat.miniTurbo && d.speed > 17 &&
        Math.abs(base) > .24 && arcLength > d.speed * (attack?.slideTime ?? (cup ? .55 : .8)) &&
        Math.sign(steer) === direction && Math.abs(steer) > (attack?.steer ?? (cup ? .6 : .77)) &&
        !this.items.states[slot].hit && seat.grass < .05) {
      pilot.side = direction
    }
    if (pilot.side && seat.drifting) {
      steer = (base / 1.24 + .16 * offset - .1 * d.sideSpeed - .23 * pilot.side) / .77
    }
    input.steer = clamp(steer, -1, 1)
    input.throttle = brake ? 0 : pilot.side && !attack ? .9 : 1
    input.brake = brake ? 1 : 0
    input.handbrake = !!pilot.side
    // On the last lap of an endurance course, spend the remaining bottle
    // whenever the immediate 140 m is clear. No extra fuel or power.
    const finalPush = cup && this.track.length > 10000 && d.distance >= this.finish - this.track.length
    const exitSpeed = attack || finalPush ? limit
      : this.road.sample(rival.speeds, d.distance + d.speed * (cup ? 1.55 : 2.4))
    input.boost = d.speed > 15 && Math.min(exitSpeed, limit) > d.speed + (attack?.boostRoom ?? cup?.boostRoom ?? 17)
  }

  private pilot(dt: number, rival: Rival) {
    const d = rival.driver
    if (this.time < rival.reaction) return
    if (this.proDrifterSlot && (rival.slot === this.proDrifterSlot || (this.cupGrid && rival.slot === 2))) {
      const pilot = rival.slot === this.proDrifterSlot
        ? this.drifter ??= this.createDrifter(rival)
        : this.cupDrifter ??= this.createDrifter(rival)
      if (this.time >= pilot.next) this.planDrift(rival, pilot)
      // Keep the 6 m bumper check, adding braking room at high closing
      // speed. The horizon is local and independent of race order.
      if (this.champion && this.cupGrid && rival.slot === 1 && !pilot.input.brake) {
        for (const other of this.racers) {
          if (other === d || other.finished !== null || d.speed <= Math.max(5, other.speed + .25)) continue
          const gap = this.gap(other, d)
          const closing = d.speed - other.speed
          const horizon = Math.min(52, 6 + Math.max(0, closing - 4) * 1.45)
          if (gap <= 0 || gap > horizon) continue
          const clearance = d.halfWidth + other.halfWidth + Math.min(.5, closing * .04)
          const lateral = d.lateral - other.lateral
          const look = Math.min(.35, Math.max(0, gap - 4) / closing)
          if (Math.abs(lateral) >= clearance && Math.abs(lateral + look * (d.sideSpeed - other.sideSpeed)) >= clearance) continue
          pilot.input.throttle = 0
          pilot.input.boost = false
          pilot.input.brake = 1
          break
        }
      }
      // The drift pilot obeys a spin or flip lock like a human driver (§2.5).
      const locked = controlLocked(this.items.states[rival.slot] ?? {reaction: null, react: 0}, isTractor(d.car))
      pilot.seat.reactionLock = locked
      const input = locked ? {...pilot.input, throttle: 0, brake: 0, steer: 0, boost: false, handbrake: false} : pilot.input
      pilot.seat.throttle = input.throttle
      pilot.seat.control(dt, input)
      return
    }
    if (this.player.open && this.networkSlot < 0 && this.pilotOut(dt, rival)) return
    const bend = this.road.sample(this.road.bend, d.distance + d.speed * .28)
    const upcoming = this.road.sample(this.road.bend, d.distance + d.speed * 1.35)
    const mind = this.minds?.of(rival.slot)
    let target = this.road.sample(rival.speeds, d.distance + 2) * (mind?.pace ?? 1)
    // Whoever waits for somebody still takes a jump or a loop at speed.
    if (mind) for (const ahead of [0, 25, 50]) target = Math.max(target, 1.04 * carryAt(this.track, this.carriers, d.distance + ahead))
    // Spread out on the runway and start merging before it narrows.
    const runway = Math.min(runwayFraction(this.track, d.distance),
      runwayFraction(this.track, d.distance + d.speed * .7))
    const blocked = this.blockedFork(d)
    const squeeze = d.branch !== 0 && blocked === d.branch
    const width = squeeze ? d.limit : (this.track.width + (airstrip.width - this.track.width) * runway) * .5 - 1.35
    let line = rival.line * (1 + 1.4 * runway) + clamp(bend * 205 - upcoming * 92, -2.5, 2.5)
    if (mind && mind.covering > 0) line = d.lateral + mind.wide
    else line = this.items.line(rival.slot, d.distance, d.lateral, line) + (mind?.wide ?? 0)
    // Two ways lie ahead: everybody has his own opinion of them.
    if (mind && !blocked && !d.branch) {
      const at = d.distance % this.track.length, fork = this.stunts.forks.findIndex(f => at > f.start - 120 && at < f.start + forkApproach)
      if (fork >= 0) line = 3.6 * this.stunts.forks[fork].fastSide * this.minds!.nerve(rival.slot, fork, Math.floor(d.distance / this.track.length))
    }
    // Whoever has help keeps the lane he is in, on either seat of the sofa.
    if (this.assisted && !(mind && mind.covering > 0)) {
      line = this.giveWay(d, this.player, line, width)
      if (this.splitPartner) line = this.giveWay(d, this.splitPartner.player, line, width)
    }

    // Close the space beside a driver who's already abreast. Otherwise a
    // later decision about the next row could send a pilot back through
    // an occupied lane. Track the nearest obstruction before picking a side.
    const pack = this.racers.length === localGridSize
    let left = -width, right = width, obstacle: Chassis | undefined, nearest = Infinity
    // Search for a passing lane on the side already chosen. Otherwise a
    // pilot can wait forever for an opening on the other side of the turf.
    if (d.branch) {
      if (d.branch > 0) left = d.halfWidth + 1.1
      else right = -d.halfWidth - 1.1
      line = d.branch * Math.max(3.25, line * d.branch)
    } else if (blocked) line = -blocked * 4.5
    for (const car of this.racers) {
      // Whoever hangs in the air is driven under, whoever is flat is driven over.
      if (car === d || car.finished !== null || passes(car, d)) continue
      const ahead = this.gap(car, d)
      if (pack) {
        if (ahead < -6) continue
        const closing = Math.max(0, d.speed - car.speed)
        if (ahead > 9 + Math.max(closing * 1.15, closing ** 2 / 22 + closing * .3)) continue
        const clearance = car.halfWidth + d.halfWidth + .39
        const offset = d.lateral - car.lateral
        const stopped = this.time > 1 && car.speed < 3
        // A stopped car ahead can pin a pilot against the divider. Keep
        // searching both halves of this lane until the bumpers are clear.
        if ((ahead < 5.6 && Math.abs(offset) > clearance * .71 && !(squeeze && stopped && ahead > 0)) ||
            (stopped && Math.abs(offset) >= clearance)) {
          const lane = car.lateral + car.sideSpeed * .16
          if (offset > 0) left = Math.max(left, lane + clearance)
          else right = Math.min(right, lane - clearance)
        } else if (ahead > 0 && Math.abs(offset) < clearance + .27) {
          // Brake in time for a stopped driver even through a faster row
          // that's just about to pull out to pass them.
          const room = ahead - d.halfLength - car.halfLength - 1.1
          if (room < 1 + closing ** 2 / 22 + closing * .3) target = Math.min(target, car.speed)
          if (ahead < nearest) {
            obstacle = car
            nearest = ahead
          }
        }
        continue
      }
      if (ahead < -3 || ahead > 11 + Math.max(0, d.speed - car.speed) * .8) continue
      const clearance = car.halfWidth + d.halfWidth
      if (Math.abs(line - car.lateral) < clearance + .47) {
        const side = Math.abs(d.lateral - car.lateral) > .4
          ? Math.sign(d.lateral - car.lateral) : car.lateral > 0 ? -1 : 1
        line = car.lateral + side * (clearance + .87)
        if (Math.abs(line) > width) line = car.lateral - side * (clearance + .87)
      }
      if (ahead > 0 && ahead < 8 && Math.abs(car.lateral - d.lateral) < clearance + .12) {
        target = Math.min(target, Math.max(0, car.speed - 1))
      }
    }
    let passingStop = false
    if (obstacle) {
      // Do not mistake the grid for a queue. After launch, aim beyond
      // the braking margin and creep only once a passing lane is clear.
      // At zero speed the steering limit is zero too.
      const stopped = this.time > 1 && obstacle.speed < 3
      const margin = d.halfWidth + obstacle.halfWidth + (stopped ? (squeeze ? .28 : .86) : .65)
      const lo = obstacle.lateral - margin, hi = obstacle.lateral + margin
      if (lo >= left || hi <= right) {
        const goLeft = lo >= left && (hi > right || d.lateral < obstacle.lateral ||
          (d.lateral === obstacle.lateral && line < obstacle.lateral))
        passingStop = stopped
        if (passingStop) target = Math.max(target, 1.35)
        if (goLeft) right = Math.min(right, lo)
        else left = Math.max(left, hi)
      }
    }
    line = left <= right ? clamp(line, left, right) : d.lateral
    // A locked bot holds its line and lifts, like a driver whose input is ignored.
    const locked = controlLocked(this.items.states[rival.slot] ?? {reaction: null, react: 0}, isTractor(d.car))
    if (locked) {
      line = d.lateral
      target = Math.min(target, d.speed)
    }
    // Save short nitro bursts for exits and straights with room before braking.
    if (this.time >= rival.boostReady && d.speed > 18 && target > d.speed + 6 &&
        this.road.sample(rival.speeds, d.distance + d.speed * 1.4) > d.speed + 6) {
      rival.boostEnd = this.time + 1.25
      rival.boostReady = this.time + 17
    }
    d.boost = !locked && this.time < rival.boostEnd && target > d.speed + 1
    if (mind?.pushing && !locked && target > d.speed) d.boost = true
    const power = rival.power * (mind?.force ?? 1) * (1 - .81 * (d.speed / (rival.top * Math.max(1, mind?.pace ?? 1))) ** 2) + (d.boost ? 3.5 : 0)
    d.brake = target < d.speed - .4 || !!mind?.flick
    d.speed += clamp((target - d.speed) * 6, -14, power) * dt
    const sideLimit = Math.min(6, d.speed * (passingStop ? .85 : .20))
    d.sideSpeed = smooth(d.sideSpeed, clamp((line - d.lateral) * 1.9, -sideLimit, sideLimit), 5, dt)
    const limit = d.limit
    d.lateral = clamp(d.lateral + d.sideSpeed * dt, -limit, limit)
    d.steer = clamp(bend * d.speed ** 2 / 32 + d.sideSpeed * .08, -1, 1)
    if (rules.contact === 2) settle(d, dt)
    d.yaw = Math.atan2(d.sideSpeed, Math.max(8, d.speed)) + d.spin + (mind?.yaw ?? 0)
  }

  private giveWay(d: Chassis, person: Chassis, line: number, width: number) {
    if (person.finished !== null || passes(person, d) || d.distance <= person.distance - 6 || d.distance >= person.distance + 22) return line
    const center = person.lateral + person.sideSpeed * .15, margin = person.halfWidth + d.halfWidth + .9
    if (Math.abs(line - center) >= margin) return line
    const side = d.lateral < center ? -1 : 1, clear = center + side * margin
    return Math.abs(clear) > width ? center - side * margin : clear
  }

  // A rival who has taken a string of horseshoes: over the ramps, through the
  // bales and home again with a leap, like anybody else.
  private pilotOut(dt: number, rival: Rival) {
    const d = rival.driver, o = rival.outing ??= new Outing(), { track } = this, mind = this.minds?.of(rival.slot)
    if (!o.trail) {
      if (o.body.aloft || d.stand !== undefined) o.body.step(dt, track, track.at(d.distance, this.here), d, 0)
      if (d.branch || d.boost && d.speed < 12 || this.finish - d.distance < 500 || mind && (mind.covering > 0 || mind.staged)) return false
      // A rocket under the car keeps to the road.
      const seat = this.items.states[rival.slot]
      if (seat && rideFloor(seat, d.boostTop, d.wind) >= 0) return false
      const people = this.splitPartner ? [this.player, this.splitPartner.player] : [this.player]
      const seen = people.some(p => { const g = this.gap(d, p); return g > -12 && g < 130 })
      // Who loves it goes, the machine has its say too: two or three of the eleven in every lap.
      const love = mind ? .25 * (mind.sheet.love + heathLove(d.car.id)) : heathLove(d.car.id)
      o.choose(track, d, rival.slot, love, seen, this.opponents.reduce((n, r) => n + Number(!!r.outing?.trail), 0))
      if (!o.trail) return false
      // Nobody is pushed off the road by a rival who wants to go out.
      const { side } = o.trail
      if (this.racers.some(q => q !== d && q.finished === null && side * (q.lateral - d.lateral) > -1 && Math.abs(this.gap(q, d)) < 9 + Math.abs(q.speed - d.speed))) { o.trail = undefined; return false }
      d.open = true
    }
    const aim = o.aim(track, d, rival.slot), limit = d.limit, beyond = Math.abs(d.lateral) - limit
    const out = d.heath = smoothly(beyond / 2.2), flying = d.air > .04
    let target = Math.min(this.road.sample(rival.speeds, d.distance + 2) * (mind?.pace ?? 1), rival.top * (1 - (1 - heathPace(d.car.id)) * out))
    for (const car of this.racers) {
      if (car === d || car.finished !== null || passes(car, d)) continue
      const ahead = this.gap(car, d), room = car.halfWidth + d.halfWidth + .4
      if (ahead > 0 && ahead < 7 + Math.max(0, d.speed - car.speed) * .8 && Math.abs(car.lateral - d.lateral) < room) target = Math.min(target, car.speed)
    }
    const locked = controlLocked(this.items.states[rival.slot] ?? {reaction: null, react: 0}, isTractor(d.car))
    if (locked) target = Math.min(target, d.speed)
    d.boost = !locked && this.time < rival.boostEnd && target > d.speed + 1
    d.brake = !flying && target < d.speed - .4
    if (!flying) d.speed += clamp((target - d.speed) * 6, -14, rival.power * (1 - .81 * (d.speed / rival.top) ** 2) + (d.boost ? 3.5 : 0)) * dt
    const most = .5 * d.speed
    d.sideSpeed = smooth(d.sideSpeed, locked ? 0 : clamp((aim.x - d.lateral) * 2.2 + aim.slope * d.speed, -most, most), flying ? 1.5 : 6, dt)
    d.lateral = d.contain(d.lateral + d.sideSpeed * dt)
    const bend = this.road.sample(this.road.bend, d.distance + d.speed * .28)
    d.steer = clamp(bend * d.speed ** 2 / 32 + d.sideSpeed * .08, -1, 1)
    if (rules.contact === 2) settle(d, dt)
    d.yaw = Math.atan2(d.sideSpeed, Math.max(8, d.speed)) + d.spin
    o.body.step(dt, track, track.at(d.distance, this.here), d, out)
    if (aim.home && Math.abs(d.lateral) < limit - .4) {
      o.back(d)
      d.open = false
      d.heath = 0
      o.body.throw(3.6)
      rival.boostEnd = this.time + 1
    }
    return true
  }

  private gap(a: Chassis, b: Chassis) {
    const delta = a.distance - b.distance
    const lap = this.track.length
    // Most pairs share a stretch of road. Keep exact half-lap ties on
    // the wrapped path so the direction of approach stays unchanged.
    if (Math.abs(delta) < lap * .5) return delta || 0
    return delta - Math.round(delta / lap) * lap
  }

  /** Rules 2: the tail as a thing with weight, and what a held slide earns. */
  readonly slip = new SlipAngle()
  driftPay = 1
  get footing(): Footing {
    return this.track.id === 'airport' ? footings.asphalt : this.grass > .35 ? footings.grass : footings.gravel
  }
  /** The last good shove of this driver (bump.ts). */
  readonly shove = { count: 0, age: Infinity, perfect: false }
  /** Seconds since the bottle opened, and since the wheels came down. */
  private lit = Infinity
  private down = Infinity
  get charged() { return this.lit < .9 || this.down < .5 || this.miniTurbo > 0 || this.drift.released < .6 }
  knocked(hit: number, side: number) { this.impactAt(hit, side, 'car') }
  private atWheel(car: Chassis): Race | undefined { return car === this.player ? this : car === this.splitPartner?.player ? this.splitPartner : undefined }
  // A hard hit spins a car once round. Whoever flies or is being spun already stays as he is.
  whirl(car: Chassis) {
    const state = this.items.states[this.networkSlot < 0 ? this.racers.indexOf(car) : this.networkSlot]
    if (!this.items.enabled || car.air > .1 || car.reaction || state?.reaction || state && state.shield > 0) return
    car.reaction = whirlMark()
    car.react = 0
    if (state) { state.reaction = car.reaction; state.react = 0 }
  }
  /** Probe for the traces. */
  touches?: (a: Chassis, b: Chassis, t: Touch) => void
  private rubbed(a: Chassis, b: Chassis, { kind, side, hit }: Touch) {
    if (kind !== 'door' && kind !== 'swing') return
    const hard = Math.min(1, .3 + hit / 6)
    scrape(a, side, hard)
    scrape(b, -side, hard)
  }
  /** The host of a network game: this driver and another one overlap. */
  bumped(other: Race, gap: number, sideways: number, overlap: number, dt: number) {
    this.rubbed(this.player, other.player, bump(this.player, other.player, gap, sideways, overlap, dt, car => car === this.player ? this : other, car => (car === this.player ? this : other).whirl(car)))
  }
  private contact(a: Chassis, b: Chassis, dt: number) {
    const gap = this.gap(a, b)
    const offset = a.lateral - b.lateral
    const overlap = a.halfLength + b.halfLength - Math.abs(gap)
    if (overlap <= 0) return
    // A child waiting for their first start must not be launched by a car
    // coming around on its next lap. Normal on-track contact still applies.
    if (this.splitPartner && Math.abs(a.distance - b.distance) > this.track.length / 2) {
      const waiting = a.distance < b.distance ? a : b
      if ((waiting === this.player || waiting === this.splitPartner.player) && waiting.distance < 0 && !waiting.speed) return
    }
    const sideways = a.halfWidth + b.halfWidth + yawPadding(a.yaw - b.yaw) - Math.abs(offset)
    if (sideways <= 0) return
    if (passes(a, b)) return
    if (rules.contact === 2 && (a.parting || b.parting)) {
      makeWay(a, b, gap, sideways, dt)
      this.keepLane(a)
      this.keepLane(b)
      return
    }
    let hit = 0
    if (rules.contact === 2) {
      const t = bump(a, b, gap, sideways, overlap, dt, car => this.atWheel(car), car => this.whirl(car))
      // A shove ends at the island between two lanes, as it does for hosted seats (network-circuit-sim.ts).
      this.keepLane(a)
      this.keepLane(b)
      this.rubbed(a, b, t)
      this.touches?.(a, b, t)
      return
    } else if (overlap < sideways) {
      const front = gap > 0 ? a : b
      const rear = gap > 0 ? b : a
      hit = Math.max(0, rear.speed - front.speed)
      rear.speed -= hit * .68 / rear.wind
      front.speed += hit * .32 / front.wind
      rear.distance -= overlap
    } else {
      const sign = Math.sign(offset) || 1
      hit = Math.max(0, (b.sideSpeed - a.sideSpeed) * sign)
      a.sideSpeed += sign * hit * .62 / a.wind
      b.sideSpeed -= sign * hit * .62 / b.wind
      // Rubbing doors costs the trailing car more momentum, breaking a
      // sustained side lock instead of letting one carry the other around.
      a.speed = Math.max(0, a.speed - hit * (gap > 0 ? .14 : .46) / a.wind)
      b.speed = Math.max(0, b.speed - hit * (gap > 0 ? .46 : .14) / b.wind)
      const push = sideways * .5 * sign
      a.lateral = a.contain(a.lateral + push)
      b.lateral = b.contain(b.lateral - push)
    }
    if (a === this.player) this.impactAt(hit / 8, -Math.sign(offset), 'car')
    if (this.splitPartner && (a === this.splitPartner.player || b === this.splitPartner.player))
      this.splitPartner.impactAt(hit / 8, (a === this.splitPartner.player ? -1 : 1) * Math.sign(offset), 'car')
  }

  private impactAt(hit: number, side: number, kind: Race['impactKind']) {
    if (kind !== 'car' || rules.contact !== 2) scrape(this.player, side, hit)
    if (hit > this.impact) {
      this.impact = Math.min(1, hit)
      this.impactSide = side
      this.impactKind = kind
    }
  }

  // Hosted seats resolve car contact after each individual Race.step.
  // Reapply the same divider there before pickups and snapshots.
  keepLane(d = this.player) {
    if (!this.stunts.forks.length) return
    const at = d.distance % this.track.length
    followFork(forkAt(this.stunts.forks, at), at, d)
  }

  recoveryFits(lane: number) {
    const at = this.player.distance % this.track.length
    return forkAllowsReset(forkAt(this.stunts.forks, at), at, this.player, lane)
  }

  // Match the solo turn display's five samples and straight-road threshold.
  // Reuse the circuit table so a brief alert doesn't allocate camera frames.
  get dodgeBend() {
    const ahead = this.player.distance + this.player.speed * .5
    let sum = 0
    for (let j = -2; j <= 2; ++j) {
      sum += this.road.sample(this.road.bend, ahead + j * this.road.spacing)
    }
    return Math.abs(sum) < .022 ? 0 : Math.sign(sum)
  }

  protected advance(d: Chassis, dt: number, timed = true) {
    // Carry a driver who lifts or brakes through the ring or the flight.
    // Build speed progressively from a crawl and release on landing.
    if (this.carriers.length && !(d.open && Math.abs(d.lateral) > d.limit + .5)) {
      const minimum = carryAt(this.track, this.carriers, d.distance)
      d.carry = Math.min(minimum, Math.max(d.speed, d.carry + dt * 12))
      d.speed = Math.max(d.carry, d.speed)
    }
    const bend = this.road.sample(this.road.bend, d.distance)
    let forward = Math.sqrt(Math.max(0, d.speed ** 2 - d.sideSpeed ** 2))
    if (this.road.descent) {
      const grade = this.road.sample(this.road.grade, d.distance)
      forward *= Math.sqrt(Math.max(0, 1 - grade * grade))
    }
    // A field inside a bend must not multiply progress more than the
    // tightest legal road line. Outside lines still cost distance.
    const arc = d.open ? Math.min(bend * d.lateral, Math.abs(bend) * d.limit) : bend * d.lateral
    const movement = dt * forward / clamp(1 - arc, .7, 1.3)
    const start = d.distance
    d.distance += movement
    gatherDust(this.track, this.racers, d, movement)
    if (d.open) {
      // A contact may have moved the car to a different station after steering.
      d.lateral = d.contain(d.lateral)
      collectVergeFilm(this.track, d, dt * d.speed)
    } else if (this.track.id === 'airport' || this.road.descent) {
      // Follow a closing verge without registering a false impact.
      const limit = d.limit
      d.lateral = clamp(d.lateral, -limit, limit)
      if (this.road.descent) {
        const room = (.1 + limit - Math.abs(d.lateral)) / d.halfLength
        d.yaw = clamp(d.yaw, -room, room)
      }
    }
    this.keepLane(d)
    if (!timed) return
    const crossing = d === this.player ? (this.lapTimes.length + 1) * this.track.length : this.finish
    if (d.distance >= crossing && movement > 0) {
      const when = this.time + dt * clamp((crossing - start) / movement, 0, 1)
      if (d === this.player) {
        this.lapTimes.push(when - this.lastLap)
        this.lastLap = when
      }
      if (crossing === this.finish) {
        d.finished = when
        d.distance = this.finish
      }
    }
  }

  private recover() {
    const p = this.player
    const speed = Math.min(10, p.speed * .55)
    // A closing car can cross the chosen lane before power returns. Check the
    // whole interval and keep driving normally if all recovery lanes are busy.
    const clear = (offset: number, rate: number, clearance: number) => {
      const end = offset + rate * recoveryCut
      return Math.min(offset, end) > clearance || Math.max(offset, end) < -clearance
    }
    const lane = [0, -2.6, 2.6, -5.2, 5.2, -7.8, 7.8].find(x =>
      this.recoveryFits(x) && Math.abs(x) <= p.limit - (this.road.descent ? 0 : 1.19) &&
      this.opponents.every(({ driver: d }) => d.finished !== null ||
        clear(this.gap(d, p), d.speed - speed, 5) ||
        clear(d.lateral - x, d.sideSpeed, p.halfWidth + d.halfWidth + yawPadding(d.yaw) + .1)))
    if (lane === undefined) return
    this.formation?.breakPath()
    this.mitten?.breakPath()
    this.parade?.breakPath()
    this.starLift?.cancel()
    this.driftKite?.reset()
    this.garden?.breakPath()
    p.lateral = lane
    p.sideSpeed = p.steer = p.yaw = this.slide = this.rocket = 0
    this.heath.reset()
    this.onRoad = true
    this.body.reset(p)
    this.drift.clear(this)
    this.assistBraking = this.steeringConfidence = this.steeringMean = 0
    p.speed = speed
    this.gear = 1
    this.shiftCut = recoveryCut
    this.rescued++
    hops.count++
  }
}
