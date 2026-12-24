import type { Inputs } from '../input'

// "Any button": whatever somebody presses first, on any pad, key or mouse. A
// button that was down already when the show began does not count until it has
// been let go.

export class AnyPress {
  private struck = false
  private readonly held = new Map<string, Set<number>>()
  private readonly note = (e: Event) => {
    if (e instanceof KeyboardEvent && (e.repeat || e.metaKey || e.ctrlKey || e.altKey)) return
    this.struck = true
  }

  constructor(private readonly input: Pick<Inputs, 'devices'>, private readonly host: Window = window) {
    host.addEventListener('keydown', this.note, { capture: true })
    host.addEventListener('pointerdown', this.note, { capture: true })
    this.poll()
    this.struck = false
  }

  /** True once for every fresh press. Call it every frame, after the pads were read. */
  poll() {
    for (const pad of this.input.devices) {
      const before = this.held.get(pad.key), now = new Set<number>()
      pad.buttons.forEach((value, i) => {
        if (value < (before?.has(i) ? .35 : .55)) return
        now.add(i)
        if (before && !before.has(i)) this.struck = true
      })
      this.held.set(pad.key, now)
    }
    const { struck } = this
    this.struck = false
    return struck
  }

  dispose() {
    this.host.removeEventListener('keydown', this.note, { capture: true })
    this.host.removeEventListener('pointerdown', this.note, { capture: true })
  }
}
