import './motokross.css'

// What stands on the glass while they race: three pips, one a lap, and the
// figures before the gate falls. The one key is the frame's own sign.

export class Panel {
  readonly root = document.createElement('div')
  private readonly pips: HTMLElement[]
  private readonly count: HTMLElement
  private was = ''

  constructor(hud: HTMLElement, laps: number) {
    const { root } = this, add = (name: string) => { const e = document.createElement('div'); e.className = 'mx-' + name; root.append(e); return e }
    root.className = 'mx'
    root.setAttribute('aria-hidden', 'true')
    const row = add('laps')
    this.pips = Array.from({ length: laps }, () => { const e = document.createElement('span'); row.append(e); return e })
    this.count = add('count')
    hud.append(root)
  }
  quiet(on: boolean) { if (on) this.root.dataset.quiet = ''; else delete this.root.dataset.quiet }
  /** Laps that are done, and how much of this one, 0 to 1. */
  laps(done: number, part: number) {
    const now = done + ' ' + part.toFixed(2)
    if (now === this.was) return
    this.was = now
    this.pips.forEach((e, i) => e.style.setProperty('--f', i < done ? '1' : i === done ? part.toFixed(2) : '0'))
  }
  beat(text: string) {
    this.count.textContent = text
    // It is white from the first moment to the last and then gone: half faded it is an empty outline on the bright clouds.
    const at = 'translate(-50%,-50%) scale('
    this.count.animate([{ transform: at + '1.6)', opacity: 1 }, { transform: at + '1)', opacity: 1, offset: .22 }, { transform: at + '1)', opacity: 1, offset: .92 }, { transform: at + '.55)', opacity: 1, offset: .999 }, { transform: at + '.55)', opacity: 0 }], { duration: 780, easing: 'cubic-bezier(.2,1,.3,1)', fill: 'forwards' })
  }
  dispose() { this.root.remove() }
}
