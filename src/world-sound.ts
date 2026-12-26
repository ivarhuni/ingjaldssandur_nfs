import { Ambience, callOf, type Listening } from './ambience'
import { survey } from './ambience-places'
import { CliffScan, returnsOf } from './cliffs'
import { isDescent } from './descent'
import { ear, leaveWorld, type Ear } from './ear'
import { hidden, type Cover } from './hearing'
import { openGround } from './open-contact'
import type { Race } from './race'
import { roofOf, type RainSound } from './rain-audio'
import type { Road } from './road-sound'
import type { SkyLight } from './sky'
import type { Scene, Studio } from './sound-studio'
import { Fell, Space, type RoomId } from './space'
import { spotAt, zonesOf, type Spot, type Zone } from './space-zones'
import { landAt } from './terrain-height'
import type { Racer, Track, TrackFrame } from './types'

// Everything that is not the car: the room around it, the fell that answers,
// the valley's own sounds, the hill that hides a rival and the roof that stops
// the rain. Soundtrack owns one and tells it where the listener is.

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const closed = (room?: RoomId) => room === 'tunnel' || room === 'barn'

// How long the way to the fell stays open for a boom, and how much of it goes.
const answerOpen = .6, boomAnswer = .5

export class WorldSound {
  // Horns come in here: straight on, and to the room and the fell besides.
  readonly calls: GainNode
  readonly space: Space
  readonly fell: Fell
  readonly ambience: Ambience
  // All that comes back: the rooms, through ring, and the mountain.
  private readonly back: GainNode
  private readonly ring: GainNode
  private readonly toRoom: GainNode
  private readonly toFell: GainNode
  private readonly boomsToFell: GainNode
  private white?: {source: AudioBufferSourceNode; level: GainNode; band: BiquadFilterNode}
  private road?: Road
  private track?: Track
  private raining = false
  private town = false
  private frame?: TrackFrame
  private readonly spot: Spot = {room: 'valley', shelter: 0, curtain: 0}
  private readonly ownEar: Ear = {x: 0, y: 0, z: 0, rightX: 1, rightZ: 0, frame: 0}
  private heardFrame = -1
  private next = 0
  private readonly cliffs = new CliffScan()
  private nextCover = 0
  private last = NaN
  private arches?: Zone
  private lastRace = -1
  private pace = 0
  private paced = -Infinity
  /** How fast the player drives or flies, m/s. */
  rides(speed: number) { this.pace = Math.abs(speed); this.paced = this.s.ctx.currentTime }
  private covered = false
  private forced?: RoomId
  private readonly covers = new Map<Racer, Cover>()
  private cars: {x: number; z: number}[] = []

  constructor(private readonly s: Studio) {
    const {ctx} = s
    this.back = s.bus(s.roadLevel)
    this.ring = s.bus(this.back)
    this.space = new Space(ctx, this.ring)
    this.fell = new Fell(ctx, this.back)
    this.ambience = new Ambience(ctx, s.ambience, this.space.input, s.voices)
    this.calls = s.bus(s.sfx)
    this.toRoom = s.bus(this.space.input)
    this.toFell = s.bus(this.fell.input)
    this.calls.connect(this.toRoom)
    this.calls.connect(this.toFell)
    this.boomsToFell = s.bus(this.fell.input, 0)
    s.impacts.room = this.space.input
    s.answer = (level, at) => this.boomed(level, at)
    s.booms.connect(this.boomsToFell)
  }

  // A scene that plays inside a building says so: room('barn'), and room() to
  // step out again.
  room(id?: RoomId) { this.forced = id }
  /** How far a mission stands under a roof of its own, 0 to 1. */
  roofed = 0
  // The last page of an adventure waits in silence. A new drive, or the menu, brings the valley back.
  still(on: boolean) { this.ambience.silence(on, this.s.ctx.currentTime) }
  // 0 to 1, for whatever else the wind or the rain moves.
  get shelter() { return this.spot.shelter }
  get seed() { return this.track?.seed ?? 0 }

  setting(light: SkyLight, raining: boolean, winter: boolean, town: boolean) {
    this.raining = raining
    this.town = town
    this.ambience.setting(light, raining, winter, town)
  }

  // Everything a drive here can need, baked while the loading screen is up.
  prepare(track: Track, covered: boolean) {
    const zones = zonesOf(track), need = new Set<RoomId>(['valley'])
    for (const z of zones) if (z.room) need.add(z.room)
    if (this.raining && covered) need.add('cab')
    const land = landAt(track), start = track.at(0).position
    if (this.town || [0, .2, .4, .6, .8].some(u => { const p = track.at(track.length * u).position; return survey(land, p.x, p.z, 2, false).walls >= 2 })) need.add('harbour')
    void this.space.prepare(need)
    this.ambience.prepare(track, start.x, start.z)
    callOf('kolla')
  }

  mode(scene: Scene, audible: boolean) {
    const t = this.s.ctx.currentTime
    // A pause stops the echoes too. Without this the mountain answered a frozen picture.
    const outside = !audible || scene === 'menu' || scene === 'silent'
    this.back.gain.setTargetAtTime(outside || scene === 'pause' ? 0 : 1, t, .05)
    if (outside) {
      this.ambience.stop(t)
      this.stopWater(t)
      this.space.enter(undefined, t)
      this.covers.clear()
      this.forced = this.track = this.road = undefined
      this.pace = 0
      this.heardFrame = -1
      this.lastRace = -1
      this.next = this.nextCover = 0
      this.cliffs.reset()
      this.covered = false
      if (scene === 'menu') leaveWorld()
    } else if (scene === 'pause') this.ambience.bus.gain.setTargetAtTime(0, t, .05)
    else this.ambience.listen(this.listening(scene), t, scene === 'race' ? .25 : .5)
    if (scene !== 'race') this.white?.level.gain.setTargetAtTime(0, t, .05)
  }
  private field = false
  private listening(scene: Scene): Listening {
    return scene === 'finish' ? 'finish' : scene === 'photo' || scene === 'tour' ? 'scene' : this.field ? 'field' : 'race'
  }

  // A course: the room comes from the station, and the ear from the camera.
  drive(race: Race, road: Road | undefined, rain: RainSound | undefined) {
    this.follow(road)
    const {player, track} = race, t = this.s.ctx.currentTime
    this.lastRace = t
    const zones = zonesOf(track)
    spotAt(zones, track.length, player.distance, this.spot)
    this.hoops(this.spot.zone, player.distance, track.length, Math.abs(player.speed), t)
    this.gale(road, rain)
    this.ambience.open(road?.quiet ?? 0, t)
    if (t < this.next) return
    this.next = t + .05
    this.place(track, player.distance, player.lateral)
    if (t >= this.nextCover) {
      this.nextCover = t + .1
      this.listenForCars(race, zones)
    }
    this.sound(track, false, roofOf(player.car.id) !== 'hood', Math.abs(player.speed), t)
  }

  // The pack gives the five closest rivals voices. Test the view to those
  // five and the next one in line, ten times a second.
  private listenForCars({track, player, racers}: Race, zones: readonly Zone[]) {
    const {cars, ownEar: listener} = this, lap = isDescent(track) ? 0 : track.length
    const land = landAt(track), mine = this.spot.zone?.room && this.spot.zone
    this.covers.clear()
    cars.length = 0
    const close: {racer: Racer; away: number; x: number; y: number; z: number}[] = []
    for (const racer of racers) {
      if (racer.finished != null && racer !== player) continue
      let gap = racer.distance - player.distance
      if (lap) gap -= Math.round(gap / lap) * lap
      const away = Math.hypot(gap, racer.lateral - player.lateral)
      if (away >= 140) continue
      this.frame = track.at(racer.distance, this.frame)
      const {position: p, right} = this.frame
      const x = p.x + right.x * racer.lateral, z = p.z + right.z * racer.lateral
      // The centre of the road can sit several metres below the second
      // driver's flank. Trace the line of hearing to the engine on the hill.
      const base = track.openSides ? openGround(track, racer.distance, racer.lateral, x, z, p.y) : p.y
      const car = {racer, away, x, y: base + 1, z}
      cars.push(car)
      if (racer !== player) close.push(car)
    }
    close.sort((a, b) => a.away - b.away)
    for (let i = 0; i < Math.min(6, close.length); i++) {
      const {racer, x, y, z} = close[i]
      const other = spotAt(zones, track.length, racer.distance, spare).zone
      const theirs = other?.room ? other : undefined
      this.covers.set(racer, mine !== theirs && (mine || theirs) ? 'room'
        : hidden(land.height, listener.x, listener.y, listener.z, x, y, z) ? 'hill' : 'open')
    }
  }

  // Free Roam, the Saga, drift, Karmageddon and the air. Whoever calls it, and
  // however often, the world is looked at twenty times a second.
  around(track: Track, {speed, covered = this.covered, road, rain, at}: {speed?: number; covered?: boolean; road?: Road; rain?: RainSound; at?: import('./field-session').FieldPlace} = {}) {
    const t = this.s.ctx.currentTime
    if (road) this.follow(road)
    // An engine tells its speed every frame. When nobody has told it, he stands.
    if (speed !== undefined) this.rides(speed)
    else if (t - this.paced > .3) this.pace = 0
    this.covered = covered
    // A network race is drawn as a field, and is already heard as a race.
    if (t - this.lastRace < .25) return
    this.spot.zone = undefined
    this.spot.room = 'valley'
    this.spot.curtain = 0
    this.spot.shelter = this.roofed
    this.gale(road ?? this.road, rain)
    if (t < this.next) return
    this.next = t + .05
    this.place(track, 0, 0)
    this.cars.length = 0
    if (at) this.cars.push(at)
    if (at?.pack) for (const car of at.pack) if (!car.gone) this.cars.push(car)
    this.covers.clear()
    this.sound(track, true, covered, this.pace, t)
  }

  tour(track: Track, x: number, z: number, rightZ: number, {rightX, y}: {rightX?: number; y?: number} = {}) {
    const t = this.s.ctx.currentTime
    if (t < this.next && this.track?.id === track.id) return
    this.next = t + .05
    const e = this.ownEar
    e.x = x
    // The tour also runs without a renderer in the lab. In play the camera
    // supplies both the altitude and the sign lost when squaring rightZ.
    const lens = ear.frame && ear.x === x && ear.z === z ? ear : undefined
    e.y = y ?? lens?.y ?? landAt(track).height(x, z) + 2
    e.z = z
    e.rightX = rightX ?? lens?.rightX ?? Math.sqrt(Math.max(0, 1 - rightZ * rightZ))
    e.rightZ = lens?.rightZ ?? rightZ
    e.frame++
    if (this.track?.id !== track.id) { this.track = track; this.ambience.prepare(track, x, z) }
    this.ambience.update(track, e, t)
  }

  // A big one in the open reaches the mountain. The door to the fell shuts again
  // behind it, or every bump after it would come back too.
  boomed(level: number, t = this.s.ctx.currentTime) {
    if (!(level >= .7) || closed(this.spot.zone?.room) || closed(this.forced)) return
    const {gain} = this.boomsToFell
    this.fell.sent(t, answerOpen + .5)
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(gain.value, t)
    gain.linearRampToValueAtTime(boomAnswer, t + .004)
    gain.setValueAtTime(boomAnswer, t + answerOpen)
    gain.linearRampToValueAtTime(0, t + answerOpen + .5)
  }

  // Something large sounds for so many seconds, and the fell will have it.
  answers(seconds: number) { this.fell.sent(this.s.ctx.currentTime, seconds) }

  // The weather that goes over: rain that thins out, and lightning far away.
  private lit = false
  sky(shower: number, flash?: {readonly x: number, readonly z: number, readonly w: number}) {
    this.ambience.shower(shower, !!flash)
    const lit = (flash?.w ?? 0) > .1
    if (lit && !this.lit) this.ambience.struck(this.s.ctx.currentTime, (flash!.x * this.ownEar.rightX + flash!.z * this.ownEar.rightZ) * .8)
    this.lit = lit
  }

  // Somebody works in a house. Said again every frame, for as long as it lasts.
  indoors() { this.ambience.indoors(this.s.ctx.currentTime + 2) }

  // Somebody honked. The valley holds its breath until the mountain has answered.
  honked() {
    this.fell.sent(this.s.ctx.currentTime, .7)
    if (!closed(this.spot.zone?.room) && !closed(this.forced)) this.ambience.holdBreath(this.s.ctx.currentTime)
  }

  // Kolla answers with her own voice. False while it is still being made.
  bleat(at: number) {
    const takes = callOf('kolla')
    if (!takes.length) return false
    const source = new AudioBufferSourceNode(this.s.ctx, {buffer: takes[Math.floor(Math.random() * takes.length)]})
    source.connect(this.s.bus(this.calls, 1.02))
    source.start(at)
    return true
  }

  // -------------------------------------------------------------------------

  private follow(road?: Road) {
    if (!road || road === this.road) return
    this.road = road
    this.last = NaN
    road.motors.connect(this.space.input)
    road.prizes.connect(this.space.input)
    const {gain} = this.ring
    gain.cancelScheduledValues(0)
    gain.setTargetAtTime(1, this.s.ctx.currentTime, .05)
    road.room = gain
    road.cover = racer => this.covers.get(racer) ?? 'open'
  }

  private gale(road: Road | undefined, rain: RainSound | undefined) {
    const {shelter} = this.spot
    // 6 dB less wind from twelve metres before the mouth.
    if (road) road.ground.shelter = shelter * .5
    if (rain) rain.shelter = shelter
  }

  // The camera says where the ear is. Without a picture, as in the lab, it is
  // over the car.
  private place(track: Track, distance: number, lateral: number) {
    const e = this.ownEar
    if (ear.frame && ear.frame !== this.heardFrame) {
      this.heardFrame = ear.frame
      Object.assign(e, ear)
    } else if (!ear.frame) {
      this.frame = track.at(distance, this.frame)
      const {position: p, right} = this.frame
      e.x = p.x + right.x * lateral
      e.z = p.z + right.z * lateral
      e.y = (track.openSides ? openGround(track, distance, lateral, e.x, e.z, p.y) : p.y) + 2.2
      e.rightX = right.x
      e.rightZ = right.z
      e.frame++
    }
  }

  private sound(track: Track, field: boolean, covered: boolean, speed: number, t: number) {
    if (this.field !== field || this.track?.id !== track.id) {
      this.field = field
      this.track = track
      this.ambience.listen(field ? 'field' : 'race', t)
      if (this.town) { this.ambience.window.x = this.ownEar.x + 14; this.ambience.window.z = this.ownEar.z - 22 }
    }
    const {zone, shelter} = this.spot
    this.ambience.update(track, this.ownEar, t, {shelter, sea: zone?.water === 'wave', speed, cars: this.cars})
    const room = this.forced ?? zone?.room ?? (this.raining && covered ? 'cab' : this.ambience.around.walls >= 2 ? 'harbour' : 'valley')
    this.space.enter(room, t)
    const shut = closed(room) ? 1 : 0
    this.s.impacts.shut = shut > 0
    this.toFell.gain.setTargetAtTime(1 - shut, t, .05)
    this.water(zone, t)
    this.mountain(track, t)
  }

  // Look round for walls, two ways at a time, and turn them with the head.
  private mountain(track: Track, t: number) {
    const {x, y, z, rightX, rightZ} = this.ownEar
    this.cliffs.look(landAt(track).height, x, y, z)
    this.fell.walls(returnsOf(this.cliffs.faces, rightX, rightZ), t)
  }

  // Four metres of white water at each mouth of the falls, and the hiss of the
  // whole fall from inside. One noise source, and only where there is water.
  private water(zone: Zone | undefined, t: number) {
    // Inside the wave the whole sea leans on the roof: it swells every 3.4 s.
    const wet = this.spot.curtain, sea = zone?.water === 'wave', swell = sea ? .5 - .5 * Math.cos(2 * Math.PI * t / 3.4) : 0
    if (wet < .02 && !sea && !this.white) return
    if (!this.white) {
      const {ctx} = this.s, level = this.s.bus(this.s.roadLevel, 0), band = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: 900, Q: .4})
      const source = new AudioBufferSourceNode(ctx, {buffer: this.s.noise, loop: true, playbackRate: .71})
      source.connect(band).connect(level)
      level.connect(this.space.input)
      source.start(t, Math.random())
      this.white = {source, level, band}
    }
    const inside = sea ? .12 + .2 * swell : zone?.water === 'curtain' ? .13 : 0, lag = sea ? .16 : .035
    this.white.level.gain.setTargetAtTime(Math.max(inside, .3 * wet ** 1.5), t, lag)
    this.white.band.frequency.setTargetAtTime(sea ? 500 + 1300 * swell : 1500 + 8400 * wet, t, lag)
    if (wet < .02 && !inside) this.stopWater(t)
  }
  private stopWater(t: number) {
    if (!this.white) return
    this.white.level.gain.setTargetAtTime(0, t, .05)
    this.white.source.stop(t + .4)
    this.white = undefined
  }

  // An arch goes by: a push of air that is shorter and higher the faster it is.
  private hoops(here: Zone | undefined, distance: number, length: number, speed: number, t: number) {
    const before = this.last, now = ((distance % length) + length) % length
    // The last arch stands at the very end, and is passed on the way out.
    const zone = here ?? this.arches
    this.last = now
    this.arches = here
    if (!zone?.hoops.length || speed < 6 || !(now > before) || now - before > 12) return
    for (const at of zone.hoops) {
      if (at <= before || at > now) continue
      // It has to stand over an engine at full load, so most of it lies above
      // 700 Hz, where the engine is weak.
      const pace = clamp(speed / 70), gain = .12 + .34 * pace
      this.s.burst(this.space.input, t, 720 + 900 * pace, .8, .2, gain, 0, .02)
      this.s.burst(this.s.roadLevel, t, 420 + 480 * pace, .75, .24 - .12 * pace, gain, -.3, .035 - .02 * pace)
      this.s.burst(this.s.roadLevel, t + .012, 1300 + 1700 * pace, .7, .17 - .07 * pace, gain * 1.1, .3, .022)
      return
    }
  }
}
const spare: Spot = {room: 'valley', shelter: 0, curtain: 0}
