import { ghosts } from './ghost-voice'
import type { BedName, BedStep, SceneBed, SceneCue, SceneCueName, SceneRoom } from './scene-cues'
import { recipes, renderScene, type CueShape } from './scene-foley'
import { renderSong, type Recipe, type Sounding } from './scene-score'
import { amp, stripRate } from './strip'

export interface Ear {
  eye:{x:number,y:number,z:number}
  /** The lens's own right, level. */
  rightX:number
  rightZ:number
}

// ---------------------------------------------------------------- the shelf

// Finished sounds, kept for the next time they are asked for. Oldest out first.
interface Made { buffer:AudioBuffer, loop?:number }
const shelfSeconds = 150
class Shelf {
  private readonly made = new Map<string, Made>()
  private seconds = 0
  constructor(private readonly ctx:BaseAudioContext) {}
  private keep(key:string, make:() => Sounding) {
    let made = this.made.get(key)
    if (made) { // Asked for again: it goes to the back of the line.
      this.made.delete(key)
      this.made.set(key, made)
      return made
    }
    const {left, right, loop} = make(), buffer = this.ctx.createBuffer(2, left.length, stripRate)
    buffer.getChannelData(0).set(left)
    buffer.getChannelData(1).set(right)
    made = {buffer, loop}
    this.made.set(key, made)
    this.seconds += buffer.duration
    for (const [old, {buffer}] of this.made) {
      if (this.seconds <= shelfSeconds || old === key) break
      this.made.delete(old)
      this.seconds -= buffer.duration
    }
    return made
  }
  cue(name:SceneCueName, shape:CueShape) {
    const {room = 'yard', pitch = 1, seconds, take = 1, notes, car} = shape
    return this.keep([name, recipes[name as keyof typeof recipes]?.room ?? room, pitch, seconds?.toFixed(3), take, notes, car].join(), () => renderScene(name, {room, pitch, seconds, take, notes, car}))
  }
  bed(name:BedName, seconds:number) {
    return this.keep(name + (name === 'plan' ? '' : seconds.toFixed(2)), () => renderSong(name, seconds))
  }
}
const shelves = new WeakMap<BaseAudioContext, Shelf>()
function shelfOf(ctx:BaseAudioContext) {
  let shelf = shelves.get(ctx)
  if (!shelf) shelves.set(ctx, shelf = new Shelf(ctx))
  return shelf
}

/** The cues of a scene with the length, take and place each is made for. */
function shaped(cues:readonly SceneCue[], room:SceneRoom) {
  const turns = new Map<SceneCueName, number>()
  return cues.filter(c => c.cue !== 'hush').map(cue => {
    const recipe:Recipe = recipes[cue.cue as keyof typeof recipes], turn = (turns.get(cue.cue) ?? 0) + 1
    turns.set(cue.cue, turn)
    const shape:CueShape = {room:cue.room ?? room, pitch:cue.pitch, notes:cue.notes, car:cue.car,
      // A foley sound that comes back is never the same one twice running.
      take:cue.take ?? (recipe.varied ? (turn - 1) % 6 + 1 : 1),
      seconds:cue.until === undefined || recipe.loop ? undefined : cue.until - cue.at}
    return {cue, recipe, shape}
  }).sort((a, b) => a.cue.at - b.cue.at)
}
/** Makes every sound of a scene ahead of time, one a turn, so a loading card can keep moving. */
export async function warmScene(ctx:BaseAudioContext, cues:readonly SceneCue[], bed:SceneBed|undefined, seconds:number, room:SceneRoom = 'yard') {
  const shelf = shelfOf(ctx), rest = () => new Promise<void>(done => setTimeout(done))
  for (const {cue, shape} of shaped(cues, room)) { shelf.cue(cue.cue, shape); await rest() }
  if (bed) shelf.bed(bed.name, seconds)
}

const nearness = (d:number, reach = 5) => Math.min(1, reach / (reach - 2 + d))
const quiet = amp(-18), openWall = 20000

// ---------------------------------------------------------------- the player

type Timed = ReturnType<typeof shaped>[number] & {made:Made}
type Ringing = {timed:Timed, source:AudioBufferSourceNode, env:GainNode, gain:GainNode, pan?:StereoPannerNode, own:number, level:number, side:number, let?:true}

// Plays a scene's cues and its music on the scene's clock. What sounds at t
// depends on t alone, so a seek, a resumed pause and a replay all take the same
// road. frame() is the only clock: nobody calls it, and the sound holds its breath.
export class SceneSound {
  private readonly out:GainNode
  private readonly wall:BiquadFilterNode
  private readonly level:GainNode
  private readonly cues:readonly Timed[]
  private readonly hushes:readonly SceneCue[]
  private readonly steps:readonly BedStep[]
  private readonly song?:Made
  private playing?:{source:AudioBufferSourceNode, env:GainNode, anchor:number}
  private readonly ringing = new Set<Ringing>()
  private next = 0
  private last = 0
  private step = -1
  private calm = 1
  private heard = 0
  private held = true
  private over = false
  private watch?:ReturnType<typeof setTimeout>

  constructor(private readonly ctx:AudioContext, foley:AudioNode, music:AudioNode, cues:readonly SceneCue[], bed:SceneBed|undefined, seconds:number, room:SceneRoom = 'yard') {
    const shelf = shelfOf(ctx)
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.out.connect(foley)
    this.level = ctx.createGain()
    this.level.gain.value = 0
    this.wall = ctx.createBiquadFilter()
    this.wall.type = 'lowpass'
    this.wall.frequency.value = 900
    this.wall.Q.value = -2
    this.wall.connect(this.level).connect(music)
    // Made behind the loading card, never during a shot.
    this.cues = shaped(cues, room).map(c => ({...c, made:shelf.cue(c.cue.cue, c.shape)}))
    this.hushes = cues.filter(c => c.cue === 'hush')
    this.steps = bed?.steps ?? []
    if (bed) this.song = shelf.bed(bed.name, seconds)
  }

  /** Scene time t. A jump starts whatever sounds there, part way in. */
  frame(t:number, ear:Ear) {
    if (this.over) return
    const now = this.ctx.currentTime, {cues} = this
    const jumped = this.held || t < this.last - .001 || t > this.last + .6
    // A frame ahead, so a cue starts on its own time and not on a frame's.
    const ahead = jumped ? 0 : Math.max(0, Math.min(.05, t - this.last))
    if (jumped) {
      this.release(now, .03)
      this.held = false
      this.out.gain.cancelScheduledValues(now)
      this.out.gain.setTargetAtTime(1, now, .012)
      for (this.next = 0; this.next < cues.length && cues[this.next].cue.at <= t; this.next++) this.play(cues[this.next], ear, now, t - cues[this.next].cue.at)
    }
    for (; this.next < cues.length && cues[this.next].cue.at <= t + ahead; this.next++)
      this.play(cues[this.next], ear, now + Math.max(0, cues[this.next].cue.at - t), 0)
    this.score(t, now, jumped)
    for (const ring of this.ringing) {
      const {until} = ring.timed.cue
      if (until !== undefined && !ring.let && !ring.timed.recipe.ends && t + ahead >= until) this.let(ring, now + Math.max(0, until - t), ring.timed.recipe.loop ? .35 : .14)
      this.place(ring, ear, now)
    }
    this.last = t
    this.heard = now
    // Nobody called for a fifth of a second: the film is paused.
    clearTimeout(this.watch)
    this.watch = setTimeout(() => this.pause(), 220)
  }

  private score(t:number, now:number, jumped:boolean) {
    const {steps, song} = this
    const calm = this.hushes.some(h => t >= h.at && t < (h.until ?? h.at + .4)) ? quiet : 1
    let step = -1
    while (step + 1 < steps.length && steps[step + 1].t <= t) step++
    if (jumped && step < 0) this.level.gain.setTargetAtTime(0, now, .01)
    if (step >= 0 && (jumped || step !== this.step || calm !== this.calm)) {
      const {level, wall, lag} = steps[step], slow = jumped ? .01 : step !== this.step ? lag : calm < 1 ? .05 : .25
      this.level.gain.setTargetAtTime(level * calm, now, slow)
      this.wall.frequency.setTargetAtTime(Math.min(wall, openWall, this.ctx.sampleRate * .45), now, slow)
    }
    this.step = step
    this.calm = calm
    if (!song || !jumped && this.playing && Math.abs(now - t - this.playing.anchor) < .12) return
    this.stopSong(now, .04)
    if (t >= song.buffer.duration && !song.loop) return
    const source = this.ctx.createBufferSource(), env = this.ctx.createGain()
    source.buffer = song.buffer
    source.loop = !!song.loop
    source.connect(env).connect(this.wall)
    if (t > .05) { env.gain.setValueAtTime(0, now); env.gain.linearRampToValueAtTime(1, now + .04) }
    source.start(now, song.loop ? Math.max(0, t) % song.loop : Math.max(0, t))
    this.playing = {source, env, anchor:now - t}
  }

  private play(timed:Timed, ear:Ear, when:number, age:number) {
    const {ctx} = this, {cue, recipe, made} = timed, {until} = cue, {loop} = made
    // A cue that began less than a frame or two ago is only late.
    const offset = age < .05 ? 0 : age
    if (until !== undefined && cue.at + age >= until) return
    if (loop ? until === undefined && age >= loop : offset >= made.buffer.duration - .02) return
    const source = ctx.createBufferSource(), env = ctx.createGain(), gain = ctx.createGain()
    // A ghost is made at the most it may ever be.
    const own = Math.max(0, cue.cue in ghosts ? Math.min(1, cue.gain ?? 1) : cue.gain ?? 1)
    const ring:Ringing = {timed, source, env, gain, own, level:own, side:0}
    source.buffer = made.buffer
    source.loop = !!loop
    const rise = offset ? .03 : recipe.rise ?? 0
    if (rise) { env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(1, when + rise) }
    if (cue.pos && ctx.createStereoPanner) {
      ring.pan = ctx.createStereoPanner()
      source.connect(env).connect(gain).connect(ring.pan).connect(this.out)
    } else source.connect(env).connect(gain).connect(this.out)
    this.place(ring, ear, when, true)
    source.onended = () => {
      this.ringing.delete(ring)
      gain.disconnect()
      ring.pan?.disconnect()
    }
    source.start(when, loop ? offset % loop : offset)
    // Without an end of its own a held sound lasts one turn.
    if (loop && until === undefined) this.let(ring, when + Math.max(.1, loop - age), .35)
    this.ringing.add(ring)
  }
  private let(ring:Ringing, at:number, fade:number) {
    ring.let = true
    ring.env.gain.setTargetAtTime(0, at, fade / 4)
    ring.source.stop(at + fade)
  }
  private place(ring:Ringing, {eye, rightX, rightZ}:Ear, now:number, first = false) {
    const {cue, recipe} = ring.timed, {pan, gain} = ring
    // A hush quiets what is held. What speaks in it is meant to be heard.
    let level = ring.own * (recipe.loop ? this.calm : 1), side = 0
    if (cue.pos) {
      const dx = cue.pos[0] - eye.x, dy = cue.pos[1] - eye.y, dz = cue.pos[2] - eye.z, d = Math.hypot(dx, dy, dz) || 1
      side = Math.max(-.85, Math.min(.85, (dx * rightX + dz * rightZ) / d * .8))
      level *= nearness(d, recipe.reach)
    }
    // Compare to the last target actually sent. At 120 Hz an entire camera
    // move can consist of steps too small to warrant an event individually.
    if (first || Math.abs(level - ring.level) > .002) {
      if (first) gain.gain.value = level
      else gain.gain.setTargetAtTime(level, now, this.calm < 1 ? .05 : .08)
      ring.level = level
    }
    if (pan && (first || Math.abs(side - ring.side) > .002)) {
      if (first) pan.pan.value = side
      else pan.pan.setTargetAtTime(side, now, .06)
      ring.side = side
    }
  }

  private stopSong(now:number, fade:number) {
    const {playing} = this
    if (!playing) return
    playing.env.gain.setTargetAtTime(0, now, fade / 4)
    playing.source.stop(now + fade)
    this.playing = undefined
  }
  private release(now:number, fade:number) {
    for (const ring of this.ringing) this.let(ring, now, fade)
    this.ringing.clear()
    this.stopSong(now, fade)
  }
  private pause() {
    if (this.over || this.held) return
    this.held = true
    const now = this.ctx.currentTime
    this.out.gain.setTargetAtTime(0, now, .03)
    this.release(now, .15)
  }
  /** 80 ms fade, and leaves nothing ringing. */
  skip() {
    if (this.over) return
    this.over = true
    clearTimeout(this.watch)
    const now = this.ctx.currentTime
    for (const param of [this.out.gain, this.level.gain]) {
      param.cancelScheduledValues(now)
      param.setValueAtTime(param.value, now)
      param.linearRampToValueAtTime(0, now + .08)
    }
    for (const {source} of this.ringing) source.stop(now + .09)
    this.playing?.source.stop(now + .09)
    this.ringing.clear()
    this.playing = undefined
    setTimeout(() => { this.out.disconnect(); this.level.disconnect(); this.wall.disconnect() }, 160)
  }
  get lastHeard() { return this.heard }
}

// ---------------------------------------------------------------- one at a time, while driving

export interface CueAt extends CueShape {
  /** -1 left to 1 right. */
  pan?:number
  /** Metres. Without one it is as near as it was made. */
  distance?:number
  gain?:number
  /** Says that the caller keeps the handle and stops it. Without it a sound that goes round and round is over after two seconds. */
  hold?:true
}
/** Seconds a looping cue lasts when nobody holds it, and the fade it ends with. */
export const strayCue = {seconds:2, fade:.15} as const
export interface HeldCue { move(at:CueAt):void, stop(fade?:number):void, readonly done:Promise<void> }
/** Makes a cue ahead of its moment. The longer ones take a frame or more. */
export const warmCue = (ctx:BaseAudioContext, name:SceneCueName, shape:CueShape = {}) => { shelfOf(ctx).cue(name, shape) }
/** One cue outside a scene: the ghost in the wind, a pipe, a sting, a chase that holds until it is stopped. */
export function playCue(ctx:AudioContext, out:AudioNode, name:SceneCueName, {pan = 0, distance, gain = 1, hold, ...shape}:CueAt = {}):HeldCue {
  const recipe:Recipe|undefined = recipes[name as keyof typeof recipes], made = shelfOf(ctx).cue(name, shape)
  const source = ctx.createBufferSource(), env = ctx.createGain(), side = ctx.createStereoPanner(), now = ctx.currentTime
  const top = name in ghosts ? 1 : 4
  const level = (d?:number, g = gain) => Math.max(0, Math.min(top, g)) * (d === undefined ? 1 : nearness(d, recipe?.reach))
  source.buffer = made.buffer
  source.loop = !!made.loop
  env.gain.value = level(distance)
  if (recipe?.rise) { env.gain.setValueAtTime(0, now); env.gain.linearRampToValueAtTime(level(distance), now + recipe.rise) }
  side.pan.value = Math.max(-.85, Math.min(.85, pan))
  source.connect(env).connect(side).connect(out)
  const done = new Promise<void>(end => { source.onended = () => { side.disconnect(); end() } })
  source.start(now)
  // A crowd whose handle was dropped went on for ever, through the results, the
  // menu and the next race. On the audio clock, so nothing has to remember it.
  if (made.loop && !hold) {
    env.gain.setValueAtTime(level(distance), now + strayCue.seconds - strayCue.fade)
    env.gain.linearRampToValueAtTime(0, now + strayCue.seconds)
    source.stop(now + strayCue.seconds)
  }
  return {
    done,
    move({pan:to = pan, distance:d = distance, gain:g = gain}) {
      pan = to; distance = d; gain = g
      side.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, to)), ctx.currentTime, .06)
      env.gain.setTargetAtTime(level(d, g), ctx.currentTime, .08)
    },
    stop(fade = .25) {
      env.gain.cancelScheduledValues(ctx.currentTime)
      env.gain.setTargetAtTime(0, ctx.currentTime, fade / 4)
      source.stop(ctx.currentTime + fade)
    },
  }
}
