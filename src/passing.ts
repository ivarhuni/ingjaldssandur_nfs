import { roadside, type Stand, type StandKind } from './stands'
import { clamp, type Studio } from './sound-studio'
import type { ValleyClip } from './valley-strips'
import type { Racer, Track } from './types'

// The air between the car and what it goes past. A thing beside the road throws
// the car's own rush back for as long as it is alongside: nothing at a walk, a
// flick from a post at full speed, a long breath from a rail or a house, and a
// deep one from another car a hand's breadth away.
const clips:Record<StandKind, {clip:ValleyClip, gain:number, near:number}> = {
  post:{clip:'post', gain:.62, near:1.5}, rail:{clip:'rail', gain:.8, near:2.4}, arch:{clip:'arch', gain:1.05, near:3.4},
  house:{clip:'house', gain:1, near:9}, heap:{clip:'arch', gain:.7, near:2},
}
// Every strip is loudest this long after it begins, so it is sent off early.
export const crest:Record<'post'|'rail'|'arch'|'house'|'by', number> = {post:.07, rail:.09, arch:.13, house:.24, by:.16}

/** How loud a stand is, 0 to about 1: by the speed of the air and the gap to it. */
export const passLevel = (kind:StandKind, speed:number, gap:number) =>
  clips[kind].gain * clamp((Math.abs(speed) - 8) / 46) ** 1.5 / (1 + (Math.max(0, gap) / clips[kind].near) ** 1.7)

type Car = Pick<Racer, 'distance'|'lateral'|'speed'|'finished'>
interface Other { gap:number, seen:number, until:number }

export class Passing {
  private readonly stands:readonly Stand[]
  private next = -1
  private lap = 0
  private at = NaN
  private rest = -Infinity
  private readonly others = new WeakMap<object, Other>()

  constructor(private readonly s:Pick<Studio, 'valley'>, private readonly out:AudioNode, private readonly track:Track, winter = false) {
    this.stands = roadside(track, winter)
  }

  // The first stand that has not gone by yet.
  private seek(distance:number) {
    const lap = this.track.length, station = ((distance % lap) + lap) % lap
    this.lap = distance - station
    this.next = this.stands.findIndex(q => q.s >= station)
    if (this.next < 0) { this.next = 0; this.lap += lap }
  }

  update(p:Car, others:readonly Car[], dt:number, t:number, halfWidth = .85) {
    const {stands, track} = this, moved = p.distance - this.at, speed = Math.abs(p.speed)
    // A restart, a rewind or a jump of the camera begins again from here.
    if (!(moved >= 0 && moved < Math.max(4, speed * .5))) this.seek(p.distance)
    this.at = p.distance
    if (stands.length && speed > 8) for (let guard = 0; guard < 24; guard++) {
      const q = stands[this.next], to = this.lap + q.s - p.distance, {clip} = clips[q.kind], early = crest[clip as keyof typeof crest]
      if (to > speed * (early + Math.min(.05, dt))) break
      if (++this.next === stands.length) { this.next = 0; this.lap += track.length }
      const gap = Math.abs(q.x - p.lateral) - halfWidth, level = passLevel(q.kind, speed, gap), late = Math.max(0, to / speed - early)
      // Two posts at once are one breath, and a row of them never becomes a machine gun.
      if (level < .05 || to < -4 || q.kind === 'post' && t + late < this.rest) continue
      this.rest = t + late + .07
      const side = Math.sign(q.x - p.lateral || 1)
      this.s.valley.play(this.out, t + late, clip, level, .86 * side, (.74 + .32 * clamp(speed / 55)) * (q.kind === 'rail' ? Math.max(.6, Math.min(1.3, 14 / Math.max(8, q.long))) : 1))
      // The farms are clad in corrugated iron, and it buzzes a moment after the car.
      if (q.kind === 'house' && speed > 18 && gap < 12) this.s.valley.play(this.out, t + late + early + .05, 'iron', level * clamp((speed - 12) / 34), .7 * side, .86 + .3 * ((q.s * .37) % 1))
    }
    for (const other of others) {
      if ((other as object) === p || other.finished !== null) continue
      let o = this.others.get(other)
      const d = other.distance - p.distance, gap = track.length > 0 ? d - track.length * Math.round(d / track.length) : d
      if (!o) { this.others.set(other, {gap, seen:t, until:0}); continue }
      const before = o.gap, fresh = t - o.seen < .3
      o.gap = gap
      o.seen = t
      // It is alongside now, or was between this frame and the last.
      if (!fresh || t < o.until || Math.abs(gap) > 4 || Math.sign(before) === Math.sign(gap)) continue
      const closing = Math.abs(other.speed - p.speed), aside = Math.abs(other.lateral - p.lateral) - 1.7
      if (closing < 2 || aside > 3.4) continue
      o.until = t + 1.2
      const level = clamp(.3 + closing / 16) * clamp((speed + 6) / 45) / (1 + (Math.max(0, aside) / 1.5) ** 1.4)
      this.s.valley.play(this.out, t, 'by', level, .8 * Math.sign(other.lateral - p.lateral || 1), .82 + .3 * clamp(closing / 22))
    }
  }
}
