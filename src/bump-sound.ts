import { BumpWatch, type Watched } from './bump-watch'
import { isDescent } from './descent'
import type { Racer, Track } from './types'

// What a race sounds like when cars lean on each other: the dry scrape of door on
// door, and a thump with two notes for a good shove.

interface Studio {
  hits:{play:(out:AudioNode, t:number, kind:'panel' | 'rail' | 'cog' | 'lever', gain:number, pan?:number, rate?:number) => unknown}
  glass:PeriodicWave, reed:PeriodicWave
  note:(out:AudioNode, t:number, voice:OscillatorType | PeriodicWave, pitch:number, length:number, gain:number, pan?:number, attack?:number, endPitch?:number, glide?:number) => void
  burst:(out:AudioNode, t:number, pitch:number, q:number, length:number, gain:number, pan?:number, attack?:number) => void
}
type Seen = Racer & {halfWidth?:number, sideSpeed?:number}
interface Raced { racers:readonly Seen[], player:Seen, track:Track, shove?:{count:number, perfect:boolean} }

export class BumpSound {
  private readonly watch = new BumpWatch()
  private nextScreech = 0
  private shoves = -1

  constructor(private readonly s:Studio, private readonly out:AudioNode, private readonly random:() => number = Math.random) {}

  update(t:number, dt:number, race:Raced) {
    const {racers, player, track} = race
    if (!racers || player.finished !== null) return
    const {s, out, watch} = this, me = racers.indexOf(player)
    if (me < 0 || racers[me].halfWidth === undefined) return
    watch.step(dt, racers as unknown as readonly Watched[], isDescent(track) ? Infinity : track.length)
    if (t >= this.nextScreech) for (let i = 0; i < watch.rubs; i++) {
      const {a, b, nose, side, hard} = watch.rub[i]
      if (nose || a !== me && b !== me) continue
      const pan = .6 * (a === me ? side : -side), wide = this.random()
      // Paint on paint is noise without a pitch. A narrow band up here is a shriek.
      this.nextScreech = t + .08 + .06 * wide
      s.burst(out, t, 900 + 500 * wide, 1, .17, .24 * hard, pan, .03)
      s.burst(out, t, 420 + 160 * wide, 1, .15, .24 * hard, pan, .02)
      break
    }
    const {shove} = race
    if (shove) {
      if (this.shoves >= 0 && shove.count > this.shoves) this.paid(t, shove.perfect)
      this.shoves = shove.count
    }
  }

  /** A good shove. A perfect one lands heavier, with the same two notes. */
  private paid(t:number, perfect:boolean) {
    const {s, out} = this
    s.note(out, t, 'sine', perfect ? 150 : 120, .2, perfect ? .5 : .32, 0, .003, 46)
    ;[587.33, 784].forEach((hz, i) => s.note(out, t + .03 + i * .08, s.glass, hz, i ? .4 : .22, perfect ? .2 : .15, (i ? -1 : 1) * .15, .004))
    if (perfect) s.hits.play(out, t + .02, 'panel', .35, 0, .8)
  }
}
