import type { Race } from './race'
import { fanfareSeconds, plainBeat, renderRace, riserSeconds, type RaceCue } from './scene-score'
import { makePiecePose } from './set-piece'
import { activePiece, levelPose } from './set-piece-director'
import type { Scene } from './sound-studio'
import { soundtrackBeats } from './soundtrack-beats'
import { amp, stripRate } from './strip'

// The race plays the song. Two filters, a shelf and a level stand between the
// player's song and the music fader, and they move with the drive. A song's
// speed and pitch are never touched, and when nothing happens the filters are
// exactly open: the song leaves as it came.
export type RaceHeard = Pick<Race, 'track'|'countdown'|'lap'|'position'|'racers'|'player'|'drifting'|'driftTier'|'miniTurbo'|'impact'> &
  {readonly items?:{readonly player?:{readonly reaction?:unknown}}}

/** What each moment does to the song. Hz, dB and seconds. */
export const songMoves = {
  grid:{low:320, level:-8, in:.35}, go:.12,
  drift:[0, 70, 120, 180], tier:.12, snap:.04, ease:.15,
  air:{after:.45, low:900, in:.2, land:.012},
  tunnel:{level:-3, ring:.14, in:.12, out:.2},
  hit:{low:500, in:.02, hold:.35, out:.15},
  lastLap:{high:240, level:-7, in:.03, out:.02, shelf:1},
  homeStraight:{metres:300, shelf:1.5, in:1},
  win:{level:-9, in:.05, out:.6, maxWait:.25},
  photo:{low:400, in:.25}, rest:.12,
} as const
// Pieces with a roof. The road sound of S7 finds the same ones.
const roofed = new Set(['elf-hill', 'waterfall', 'troll-tunnel', 'cod-tunnel', 'wave-tunnel'])

// An automated parameter that knows where it is. Web Audio cannot be asked what
// a ramp is worth right now, so this remembers the ramp it wrote.
export class Glide {
  private from:number; private to:number; private start = 0; private end = 0
  private back?:{at:number, end:number}
  /** open is the resting value. A ramp runs to rim, then lands on open itself. */
  constructor(private readonly param:AudioParam, private readonly open:number, private readonly rim = open, private readonly curve:'octaves'|'straight' = 'octaves') {
    this.from = this.to = open
    param.value = open
  }
  private between(a:number, b:number, u:number) {
    return u >= 1 ? b : u <= 0 ? a : this.curve === 'straight' ? a + (b - a) * u : a * (b / a) ** u
  }
  private ramp(value:number, at:number) {
    if (this.curve === 'straight') this.param.linearRampToValueAtTime(value, at)
    else this.param.exponentialRampToValueAtTime(value, at)
  }
  private edge(value:number) { return value === this.open ? this.rim : value }
  at(now:number) {
    const {back} = this
    if (back && now >= back.at) return now >= back.end ? this.open : this.between(this.edge(this.to), this.rim, (now - back.at) / (back.end - back.at))
    return now >= this.end ? this.to : this.between(this.from, this.edge(this.to), (now - this.start) / (this.end - this.start))
  }
  /** Where it is going, or rests. */
  get goal() { return this.back ? this.open : this.to }
  go(value:number, now:number, seconds:number) {
    if (value === this.goal && !this.back) return
    this.write(value, now, seconds)
  }
  private write(value:number, now:number, seconds:number) {
    const here = this.edge(this.at(now)), {param} = this
    this.back = undefined
    param.cancelScheduledValues(now)
    param.setValueAtTime(here, now)
    this.from = here; this.to = value; this.start = now; this.end = now + seconds
    this.ramp(this.edge(value), this.end)
    if (value === this.open && this.rim !== this.open) param.setValueAtTime(value, this.end)
  }
  /** Goes there, stays, and comes back by itself, with nobody calling. */
  hold(value:number, now:number, seconds:number, stay:number, out:number) {
    this.write(value, now, seconds)
    const at = now + stay
    this.param.setValueAtTime(value, at)
    this.ramp(this.rim, at + out)
    if (this.rim !== this.open) this.param.setValueAtTime(this.open, at + out)
    this.back = {at, end:at + out}
  }
}

export interface Playhead { id:string, time:number }
/** Seconds of one beat of the song, and seconds to its next one. */
export function songBeat(head:Playhead|undefined, grid = soundtrackBeats) {
  const known = head && grid[head.id]
  if (!known) return
  const [length, first] = known, into = (head.time - first) / length
  return {length, next:(Math.ceil(into) - into) * length}
}

const first = (r:RaceHeard) => r.player.finished !== null && r.position === 1

export class MusicDirector {
  /** Songs and the score enter here. */
  readonly input:GainNode
  /** What a roof throws back. Connect it to a room with ringTo. */
  readonly ring:GainNode
  private readonly low:Glide
  private readonly high:Glide
  private readonly shelf:Glide
  private readonly level:Glide
  private readonly send:Glide
  private room?:readonly AudioNode[]
  private readonly band:GainNode
  private readonly strips = new Map<string, AudioBuffer>()
  private readonly sounding = new Map<RaceCue, AudioBufferSourceNode>()
  private scene:Scene = 'menu'
  private race?:RaceHeard
  private readonly pose = makePiecePose()
  // What the last frame saw.
  private time = 0; private countdown = 0; private lap = 0; private tier = 0; private turbo = 0; private impact = 0
  private air = 0; private hit = 0; private fill = 0; private kicked = 0; private reacting = false; private won = false; private ready = false

  constructor(private readonly ctx:BaseAudioContext, private readonly out:AudioNode, private readonly playhead?:() => Playhead|undefined) {
    const nyquist = ctx.sampleRate / 2
    const filter = (type:BiquadFilterType) => { const f = ctx.createBiquadFilter(); f.type = type; return f }
    const high = filter('highpass'), low = filter('lowpass'), shelf = filter('highshelf'), level = ctx.createGain()
    // Flat to the corner, with no hump at it.
    high.Q.value = low.Q.value = -3
    shelf.frequency.value = 3000
    this.input = ctx.createGain()
    this.ring = ctx.createGain()
    this.band = ctx.createGain()
    this.input.connect(high).connect(low).connect(shelf).connect(level).connect(out)
    level.connect(this.ring)
    this.band.connect(out)
    this.high = new Glide(high.frequency, 0, 10)
    this.low = new Glide(low.frequency, nyquist, Math.min(20000, nyquist))
    this.shelf = new Glide(shelf.gain, 0, 0, 'straight')
    this.level = new Glide(level.gain, 1)
    this.send = new Glide(this.ring.gain, 0, 0, 'straight')
  }

  /** The tunnel of the world's own sound. Until it is given, the song has a small one here. */
  ringTo(room:AudioNode) {
    this.ring.disconnect()
    if (this.room) for (const node of this.room) node.disconnect()
    this.ring.connect(room)
    // Only the fallback nodes belong to us. The world still uses its room
    // for the other cars and their surroundings after the song leaves it.
    this.room = []
  }
  private smallRoom() {
    if (this.room) return
    const {ctx} = this, wall = ctx.createBiquadFilter(), delays = [.023, .0295].map(seconds => { const d = ctx.createDelay(.1); d.delayTime.value = seconds; return d })
    wall.type = 'lowpass'
    wall.frequency.value = 2600
    wall.Q.value = -3
    this.ring.connect(wall)
    this.room = [wall, ...delays.flatMap((delay, i) => {
      const again = ctx.createGain(), side = ctx.createStereoPanner()
      again.gain.value = .62
      side.pan.value = i ? .7 : -.7
      wall.connect(delay).connect(again).connect(delay)
      delay.connect(side).connect(this.out)
      return [delay, again, side]
    })]
  }

  /** A race is about to open: the song waits behind a wall before its first note. */
  expect(race:RaceHeard) {
    this.meet(race)
    if (race.countdown > 0) this.wall(this.ctx.currentTime)
    void this.prepare()
  }
  /** Makes the band's four moments, one a turn. */
  private async prepare() {
    for (const cue of ['riser', 'kick', 'fill', 'fanfare'] as const) {
      await new Promise<void>(done => setTimeout(done))
      this.strip(cue)
    }
  }
  /** The fill in this song's tempo, in place of the last song's. */
  private learn(beat:number) {
    for (const key of this.strips.keys()) if (key.startsWith('fill') && key !== 'fill' + plainBeat && key !== 'fill' + beat) this.strips.delete(key)
    this.strip('fill', beat)
  }
  private strip(cue:RaceCue, beat = plainBeat) {
    const key = cue + (cue === 'fill' ? beat : '')
    let buffer = this.strips.get(key)
    if (!buffer) {
      const {left, right} = renderRace(cue, beat)
      buffer = this.ctx.createBuffer(2, left.length, stripRate)
      buffer.getChannelData(0).set(left)
      buffer.getChannelData(1).set(right)
      this.strips.set(key, buffer)
    }
    return buffer
  }
  private play(cue:RaceCue, when = this.ctx.currentTime, offset = 0, beat?:number) {
    this.stop(cue)
    const source = this.ctx.createBufferSource()
    source.buffer = this.strip(cue, beat)
    source.connect(this.band)
    source.onended = () => { source.disconnect(); if (this.sounding.get(cue) === source) this.sounding.delete(cue) }
    source.start(when, offset)
    this.sounding.set(cue, source)
  }
  private stop(cue:RaceCue) { this.sounding.get(cue)?.stop(); this.sounding.delete(cue) }
  private hush() { for (const source of this.sounding.values()) source.stop(); this.sounding.clear(); this.fill = 0 }

  mode(scene:Scene) {
    if (scene === this.scene) return
    this.scene = scene
    const now = this.ctx.currentTime
    // A pause holds its breath: the band stops and the filters stay put.
    if (scene === 'pause') return this.hush()
    if (scene === 'photo') { this.hush(); this.low.go(songMoves.photo.low, now, songMoves.photo.in); return }
    // A race moves the song in update(). Anything else drives with it open.
    if (scene === 'race' && this.race) return
    if (scene !== 'finish') this.hush()
    this.race = undefined
    this.open(now, scene === 'finish' && this.won)
    this.won = false
  }
  private open(now:number, won = false) {
    const {rest} = songMoves
    this.low.go(this.openLow, now, rest); this.high.go(0, now, rest); this.shelf.go(0, now, rest); this.send.go(0, now, rest)
    // The fanfare brings the song back by itself.
    if (!won) this.level.go(1, now, rest)
  }
  private get openLow() { return this.ctx.sampleRate / 2 }
  private wall(now:number) {
    const {grid, rest} = songMoves
    this.low.go(grid.low, now, grid.in); this.level.go(amp(grid.level), now, grid.in)
    this.high.go(0, now, rest); this.shelf.go(0, now, rest); this.send.go(0, now, rest)
  }
  private meet(race:RaceHeard) {
    this.hush()
    this.race = race
    this.countdown = race.countdown; this.lap = race.lap; this.impact = race.impact; this.turbo = race.miniTurbo
    this.tier = this.air = this.hit = this.kicked = this.time = 0
    this.reacting = this.won = this.ready = false
  }

  /** Once a frame. other is the second seat of a split screen: its drifts and
   *  hits would pull at a song both are listening to, so they share only the
   *  lights, the last lap and the win. */
  update(dt:number, race:RaceHeard, other?:RaceHeard) {
    if (this.scene !== 'race') return
    if (race.track !== this.race?.track || race.countdown > this.countdown + .01 || !other && race !== this.race) this.meet(race)
    const now = this.ctx.currentTime, m = songMoves
    this.time += dt
    this.countdown = race.countdown
    if (race.countdown > 0) {
      this.wall(now)
      // The cars stand still, so there is time to learn this song's beat.
      const beat = this.ready ? undefined : songBeat(this.playhead?.())
      if (beat) { this.ready = true; setTimeout(() => this.learn(beat.length)) }
      // The riser ends on the light, whenever a pause let go of it.
      if (race.countdown <= riserSeconds + .05 && race.countdown > .1 && !this.sounding.has('riser'))
        this.play('riser', now + Math.max(0, race.countdown - riserSeconds), Math.max(0, riserSeconds - race.countdown))
      return
    }
    const lead = other && other.position < race.position ? other : race, lapped = race.track.laps > 1 && lead.lap === race.track.laps
    let low = this.openLow, lowIn:number = m.go, high = 0, highIn:number = m.ease, level = 0, levelIn:number = m.go, shelf = 0, ring = 0

    if (!other) {
      // A drift lifts the floor away, and the turbo puts it back.
      const tier = race.drifting ? Math.min(3, race.driftTier) : 0, paid = race.miniTurbo > this.turbo + .05
      if (tier) { high = m.drift[tier]; highIn = m.tier }
      else if (paid && this.tier) {
        highIn = m.snap
        if (this.time - this.kicked > .4) { this.kicked = this.time; this.play('kick') }
      }
      if (tier || !race.drifting) this.tier = tier
      this.turbo = race.miniTurbo

      levelPose(race.track, race.player.distance, race.player.lateral, race.player.speed, this.pose)
      if (this.pose.airborne) this.air += dt
      else if (this.air) { if (this.air > m.air.after) lowIn = m.air.land; this.air = 0 }
      if (this.air > m.air.after) { low = m.air.low; lowIn = m.air.in }

      const roof = activePiece(race.track, race.player.distance)?.costume
      if (roof && roofed.has(roof)) { level += m.tunnel.level; ring = m.tunnel.ring; levelIn = m.tunnel.in; this.smallRoom() }
      else if (this.send.goal) levelIn = m.tunnel.out

      const reacting = !!race.items?.player?.reaction
      if (race.impact > this.impact + .25 || reacting && !this.reacting) this.hit = this.time + m.hit.hold
      this.impact = race.impact
      this.reacting = reacting
      if (this.time < this.hit) { low = Math.min(low, m.hit.low); lowIn = m.hit.in }
      else if (this.hit) { lowIn = m.hit.out; this.hit = 0 }
    }

    // The last lap: the band's drummer takes it over the line.
    if (lapped && this.lap < race.track.laps) {
      const beat = songBeat(this.playhead?.())
      // It comes in on the song's next sixteenth, as far into the bar as that
      // is, and lands on a beat. A song that came on later keeps the plain fill:
      // making another now would cost two frames.
      if (beat && this.strips.has('fill' + beat.length)) {
        const d = beat.length / 4, steps = Math.floor(beat.next / d + 1e-6), wait = beat.next - steps * d
        this.play('fill', now + wait, steps && (4 - steps) * d, beat.length)
        this.fill = this.time + beat.next + (steps ? 3 : 4) * beat.length
      } else {
        this.play('fill', now)
        this.fill = this.time + 4 * plainBeat
      }
    }
    this.lap = lead.lap
    if (this.time < this.fill) { high = Math.max(high, m.lastLap.high); highIn = m.lastLap.in; level += m.lastLap.level; levelIn = m.lastLap.in }
    else {
      if (this.fill) { this.fill = 0; highIn = levelIn = m.lastLap.out }
      if (lapped) shelf = m.lastLap.shelf
      const left = race.track.laps * race.track.length - lead.player.distance
      if (left < m.homeStraight.metres && lead.position === 1 && race.racers.length > 1) shelf = m.homeStraight.shelf
    }

    if (!this.won && race.racers.length > 1 && (first(race) || other && first(other))) {
      this.won = true
      this.hush()
      const next = songBeat(this.playhead?.())?.next
      const wait = next !== undefined && next <= m.win.maxWait ? next : 0
      this.play('fanfare', now + wait)
      this.open(now, true)
      this.level.hold(amp(m.win.level), now, m.win.in, wait + fanfareSeconds, m.win.out)
    }
    if (this.won) return
    if (race.player.finished !== null && !other) return this.open(now)
    this.low.go(low, now, lowIn)
    this.high.go(high, now, highIn)
    this.level.go(amp(level), now, levelIn)
    this.shelf.go(shelf, now, m.homeStraight.in)
    this.send.go(ring, now, levelIn)
  }
}
