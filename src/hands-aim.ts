import type { Drive } from './types'

// Where a tool is aimed, as a wish: left and right, up and down, each from -1 to 1.
// Left and right come from the steering of whoever holds the tool. Up and down come from
// what each device has beside it: the stick's own second axis or the right stick, E and Q
// or the mouse on a keyboard. A child who only holds the pedal never needs them.

export interface Wish { x: number, y: number, /** Water, paint or a blow: 0 to 1. */ press: number, /** Somebody steers with their own hand. */ own: boolean, item: boolean, boost: boolean, jump: boolean, back: boolean }
const dead = (v: number) => Math.abs(v) < .16 ? 0 : Math.sign(v) * (Math.abs(v) - .16) / .84

export class Aim {
  private readonly down = new Set<string>()
  private mx = 0
  private my = 0
  private moved = 0
  private held = false
  private used = false
  readonly wish: Wish = { x: 0, y: 0, press: 0, own: false, item: false, boost: false, jump: false, back: false }
  constructor() {
    if (typeof window === 'undefined') return
    window.addEventListener('keydown', this.key)
    window.addEventListener('keyup', this.key)
    window.addEventListener('blur', this.lost)
    window.addEventListener('pointermove', this.move)
    window.addEventListener('pointerdown', this.press)
    window.addEventListener('pointerup', this.press)
  }
  private readonly key = (e: KeyboardEvent) => { if (e.type === 'keydown') this.down.add(e.code); else this.down.delete(e.code) }
  private readonly lost = () => { this.down.clear(); this.held = false }
  private readonly move = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; this.mx += e.movementX; this.my += e.movementY; this.moved = 1.5 }
  private readonly press = (e: PointerEvent) => { if (e.pointerType === 'mouse' && !(e.target as Element | null)?.closest?.('button')) this.held = e.type === 'pointerdown' }
  /** Once a frame, with the drive of the seat that holds the tool. */
  read(dt: number, input: Drive): Wish {
    const { wish, down } = this
    let y = 0, x = input.steer, press = input.throttle
    if (down.has('KeyE')) y += 1
    if (down.has('KeyQ')) y -= 1
    // The pads the browser knows: the left stick up and down, or all of the right one.
    const pads = typeof navigator === 'undefined' || !navigator.getGamepads ? [] : navigator.getGamepads()
    for (const pad of pads) if (pad?.connected && pad.mapping === 'standard') {
      const up = dead(-(pad.axes[1] ?? 0)), rx = dead(pad.axes[2] ?? 0), ry = dead(-(pad.axes[3] ?? 0))
      if (Math.abs(up) > Math.abs(y)) y = up
      if (Math.abs(ry) > Math.abs(y)) y = ry
      if (Math.abs(rx) > Math.abs(x)) x = rx
    }
    this.moved = Math.max(0, this.moved - dt)
    if (this.moved && dt > 0) {
      const k = 1 / (520 * Math.max(dt, .008))
      x += Math.max(-2.4, Math.min(2.4, this.mx * k)); y -= Math.max(-2.4, Math.min(2.4, this.my * k))
    }
    this.mx = this.my = 0
    if (this.held) press = 1
    // The brake alone draws the tool down, so two pedals and a wheel are enough as well.
    if (!y && input.brake > .3) y = -input.brake
    wish.x = x; wish.y = y; wish.press = press
    wish.own = Math.abs(x) > .05 || Math.abs(y) > .05
    wish.item = !!input.item; wish.boost = input.boost && !this.used; wish.jump = input.handbrake; wish.back = input.brake > .3
    this.used = input.boost
    return wish
  }
  dispose() {
    if (typeof window === 'undefined') return
    window.removeEventListener('keydown', this.key)
    window.removeEventListener('keyup', this.key)
    window.removeEventListener('blur', this.lost)
    window.removeEventListener('pointermove', this.move)
    window.removeEventListener('pointerdown', this.press)
    window.removeEventListener('pointerup', this.press)
  }
}
