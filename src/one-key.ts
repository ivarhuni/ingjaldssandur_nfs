import type { FieldContext } from './field'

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
  private readonly signs: HTMLElement[] = []
  constructor(private readonly ctx: Pick<FieldContext, 'hud' | 'hint' | 'pedals'>) {}
  /** Two people, each with a pedal. */
  get pair() { return !!this.ctx.pedals?.() }
  /** A step begins. */
  begin() { this.time = this.idle = this.mateIdle = 0 }

  /** wanted, helps: there is something to do now for the first and for the second seat. */
  update(dt: number, held: boolean, wanted = true, helps = false) {
    const both = this.ctx.pedals?.(), first = both ? both[0] : held, second = !!both?.[1]
    if (wanted || helps) this.time += dt
    if (first && wanted) { this.idle = 0; this.self = false } else if (wanted) this.idle += dt
    if (this.idle > alone) this.self = true
    this.mateIdle = helps && !second ? this.mateIdle + dt : 0
    this.pace = ease(this.pace, !wanted ? 0 : first ? 1 : this.self ? .6 : 0, dt)
    this.mate = ease(this.mate, !helps ? 0 : second || !both || this.mateIdle > mateAlone ? 1 : 0, dt)
    const early = this.time < shown
    this.sign(0, wanted && (early || this.idle > again), both ? 41 : 50)
    this.sign(1, !!both && helps && (early || this.mateIdle > again), 59)
  }
  private sign(seat: 0 | 1, on: boolean, left: number) {
    let node = this.signs[seat]
    if (!on) { if (node) node.hidden = true; return }
    if (typeof document === 'undefined') return
    const label = this.ctx.hint?.('throttle', seat ? 'helper' : this.pair ? 'driver' : undefined) || (seat ? '↑' : 'W')
    if (!node) {
      node = this.signs[seat] = document.createElement('div')
      node.className = 'kit-sign'
      node.dataset.press = 'hold'
      node.hidden = true
      node.append(document.createElement('kbd'))
    }
    if (!node.isConnected) this.ctx.hud.append(node)
    if (!node.hidden) return
    const key = node.firstElementChild as HTMLElement
    key.textContent = label
    key.toggleAttribute('data-wide', label.length > 2)
    // It goes down once and stays.
    key.style.animationIterationCount = '1'
    node.style.left = left + '%'
    node.hidden = false
  }
  /** The signs are away while something else has the picture. */
  hide() { for (const node of this.signs) if (node) node.hidden = true }
  dispose() { for (const node of this.signs) node?.remove() }
}
