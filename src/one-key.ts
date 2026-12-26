import type { FieldContext } from './field'
import { GlassKey } from './glass'

// One held key does the whole work. While it is held the machine's time runs;
// let go, and the machine comes to rest softly. The sign of the key stands there
// for three seconds when a step begins and again after six seconds of nothing;
// after twenty the work goes on by itself, slowly, until somebody takes over.
// The second of two people has a key too, and half of the work.

const shown = 3, again = 6, alone = 20, mateAlone = 2.5
const ease = (now: number, to: number, dt: number) => now + Math.max(-dt / .22, Math.min(dt / .22, to - now))

export class OneKey {
  /** 0 to 1: how much of the machine's time runs now, for the first seat and for the second. */
  pace = 0; mate = 0
  private time = 0
  private idle = 0
  private mateIdle = 0
  /** Nobody took the key: it works by itself. */
  private self = false
  private readonly signs: GlassKey[] = []
  constructor(private readonly ctx: Pick<FieldContext, 'hud' | 'hint' | 'pedals' | 'kit'>) {}
  /** Two people, each with a pedal. */
  get pair() { return !!this.ctx.pedals?.() }
  /** A step begins. */
  begin() { this.time = this.idle = this.mateIdle = 0 }

  /** wanted, helps: there is something to do now for the first and for the second seat. */
  update(dt: number, held: boolean, wanted = true, helps = false) {
    const both = this.ctx.pedals?.(), nobody = !!this.ctx.kit?.alone, first = both ? both[0] : held && !nobody, second = !!both?.[1]
    if (wanted || helps) this.time += dt
    if (first && wanted) { this.idle = 0; this.self = false } else if (wanted) this.idle += dt
    // The pedal the kit holds down for nobody is no hand: the machine works by itself, and the sign stays.
    if (this.idle > alone || nobody && !first) this.self = true
    this.mateIdle = helps && !second ? this.mateIdle + dt : 0
    this.pace = ease(this.pace, !wanted ? 0 : first ? 1 : this.self ? .6 : 0, dt)
    this.mate = ease(this.mate, !helps ? 0 : second || !both || this.mateIdle > mateAlone ? 1 : 0, dt)
    const early = this.time < shown, late = this.idle > again || nobody
    this.sign(0, wanted && (early || late), both ? 'driver' : undefined, late)
    this.sign(1, !!both && helps && (early || this.mateIdle > again), 'helper', this.mateIdle > again)
  }
  private sign(seat: 0 | 1, on: boolean, whose: 'driver' | 'helper' | undefined, hand: boolean) {
    if (!on) { this.signs[seat]?.show(undefined); return }
    if (typeof document === 'undefined') return
    const key = this.ctx.hint?.('throttle', whose) || (seat ? '↑' : 'W')
    ;(this.signs[seat] ??= new GlassKey(this.ctx.hud)).show(key, { press: 'hold', hand }, whose)
  }
  /** The signs are away while something else has the picture. */
  hide() { for (const sign of this.signs) sign?.show(undefined) }
  dispose() { for (const sign of this.signs) sign?.dispose() }
}
