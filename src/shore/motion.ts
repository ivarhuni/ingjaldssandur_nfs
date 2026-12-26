// Everything that moves in the shoreline menu moves by this. Three things hold for all of it:
// a movement begins where the thing is at that moment, also in the middle of another one; only transform and
// opacity are written; and where a thing is depends on the time alone, so 30, 60 and 120 pictures a second
// show the same movement, and a picture that is lost loses nothing.

export type Channel = 'x'|'y'|'scale'|'opacity'
export type Pose = Partial<Record<Channel, number>>
/** out: fast at once, then slower and slower. glide: carries its speed on when it is sent elsewhere. even: for fades. */
export type Curve = 'out'|'glide'|'even'
export type Way = {ms:number, curve?:Curve, wait?:number, then?:() => void}

const channels = ['x','y','scale','opacity'] as const
const rest:Record<Channel, number> = {x:0, y:0, scale:1, opacity:1}
/** Closer than this nobody sees a difference. */
const near:Record<Channel, number> = {x:.02, y:.02, scale:.0002, opacity:.001}
/** After ms a glide from rest has 0.2 % of its way left. */
const stiffness = 8.4

type Run = {from:number, to:number, speed:number, start:number, ms:number, curve:Curve}
type Track = {run:Run, next?:Omit<Run,'from'|'speed'>}

function place(r:Run, now:number) {
  const t = Math.max(0, now - r.start)
  if (r.curve === 'glide') {
    const w = stiffness / r.ms, d = r.from - r.to
    return r.to + (d + (r.speed + w * d) * t) * Math.exp(-w * t)
  }
  if (t >= r.ms) return r.to
  const s = t / r.ms
  return r.from + (r.to - r.from) * (r.curve === 'out' ? 1 - (1 - s) ** 5 : s)
}
function speedOf(r:Run, now:number) {
  const t = now - r.start
  if (t < 0) return 0
  if (r.curve === 'glide') {
    const w = stiffness / r.ms, d = r.from - r.to, c = r.speed + w * d
    return (c - w * (d + c * t)) * Math.exp(-w * t)
  }
  if (t >= r.ms) return 0
  return (r.to - r.from) / r.ms * (r.curve === 'out' ? 5 * (1 - t / r.ms) ** 4 : 1)
}
const over = (r:Run, now:number, close:number) => now >= r.start + (r.curve === 'glide' ? 0 : r.ms) &&
  (r.curve !== 'glide' || Math.abs(place(r, now) - r.to) < close && Math.abs(speedOf(r, now)) * r.ms / stiffness < close)

/** The one clock. The game's own frame turns it. */
export class Motion {
  now = 0
  /** Everything is at its place at once (?motion=0, for checks about something else). */
  still = false
  private readonly live = new Set<Mover>()

  tick(now:number) {
    if (now > this.now) this.now = now
    for (const mover of [...this.live]) mover.step()
  }
  get busy() { return this.live.size > 0 }
  /** For movers only. */
  hold(mover:Mover, on:boolean) { if (on) this.live.add(mover); else this.live.delete(mover) }
}

type Styled = {readonly style:{transform:string, opacity:string}}

/** One thing that moves. */
export class Mover {
  private readonly tracks = new Map<Channel, Track>()
  private readonly pose = {...rest}
  private written = {transform:'', opacity:''}
  private then?:() => void

  constructor(private readonly motion:Motion, private readonly el:Styled, start?:Pose) {
    if (start) this.put(start)
  }

  /** Where it is now. */
  at(channel:Channel) { return this.pose[channel] }
  /** Where it is going. */
  goal(channel:Channel) {
    const track = this.tracks.get(channel)
    return track ? (track.next ?? track.run).to : this.pose[channel]
  }
  get moving() { return this.tracks.size > 0 }

  /** There at once. */
  put(pose:Pose) {
    for (const c of channels) if (pose[c] !== undefined) {
      this.tracks.delete(c)
      this.pose[c] = pose[c]
    }
    if (!this.tracks.size) this.end()
    this.write()
  }

  /** On its way from where it is. What is not named goes on as it was. */
  to(pose:Pose, {ms, curve = 'glide', wait = 0, then}:Way) {
    this.then = undefined
    if (this.motion.still || ms <= 0) {
      this.put(pose)
      then?.()
      return
    }
    const {now} = this.motion
    for (const c of channels) {
      const to = pose[c]
      if (to === undefined) continue
      const track = this.tracks.get(c)
      const heading = track?.next ? track.next.to : track ? track.run.to : this.pose[c]
      if (heading === to && (track || Math.abs(this.pose[c] - to) < near[c])) continue
      const next = {to, start:now + wait, ms, curve}
      // Until its turn has come it goes on with what it was doing.
      if (track && wait > 0) track.next = next
      else this.tracks.set(c, {run:{...next, from:this.pose[c], speed:track ? speedOf(track.run, now) : 0}})
    }
    if (!this.tracks.size) { then?.(); return }
    this.then = then
    this.motion.hold(this, true)
  }

  step() {
    const {now} = this.motion
    for (const [c, track] of this.tracks) {
      const {next} = track
      if (next && now >= next.start) {
        // From where it was at the moment of the turn, not at the picture that happened to come after it.
        track.run = {...next, from:place(track.run, next.start), speed:speedOf(track.run, next.start)}
        track.next = undefined
      }
      this.pose[c] = place(track.run, now)
      if (!track.next && over(track.run, now, near[c])) {
        this.pose[c] = track.run.to
        this.tracks.delete(c)
      }
    }
    this.write()
    if (!this.tracks.size) this.end()
  }

  private end() {
    this.motion.hold(this, false)
    const {then} = this
    this.then = undefined
    then?.()
  }

  private write() {
    const {x, y, scale, opacity} = this.pose
    const round = (n:number) => String(Math.round(n * 1000) / 1000)
    const transform = !x && !y && scale === 1 ? 'none'
      : 'translate3d(' + round(x) + 'px,' + round(y) + 'px,0)' + (scale === 1 ? '' : ' scale(' + String(Math.round(scale * 1e5) / 1e5) + ')')
    const fade = round(Math.min(1, Math.max(0, opacity)))
    if (transform !== this.written.transform) this.el.style.transform = this.written.transform = transform
    if (fade !== this.written.opacity) this.el.style.opacity = this.written.opacity = fade
  }
}
