import './motokross.css'

// What stands on the glass while they race: three pips, one a lap, the figures
// before the gate falls, and the one key as it is to be pressed.

export class Panel {
  readonly root = document.createElement('div')
  private readonly pips: HTMLElement[]
  private readonly count: HTMLElement
  private readonly key: HTMLElement
  private readonly cap: HTMLElement
  private on = ''
  private was = ''

  constructor(hud: HTMLElement, laps: number) {
    const { root } = this, add = (name: string, html = '') => { const e = document.createElement('div'); e.className = 'mx-' + name; e.innerHTML = html; root.append(e); return e }
    root.className = 'mx'
    root.setAttribute('aria-hidden', 'true')
    const row = add('laps')
    this.pips = Array.from({ length: laps }, () => { const e = document.createElement('span'); row.append(e); return e })
    this.count = add('count')
    this.key = add('key', '<kbd></kbd>')
    this.cap = this.key.querySelector('kbd')!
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
    this.count.animate([{ transform: 'translate(-50%,-50%) scale(1.7)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .22 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,-50%) scale(.7)', opacity: 0 }], { duration: 760, easing: 'cubic-bezier(.2,1,.3,1)', fill: 'forwards' })
  }
  /** hold: keep it down. tap: once. */
  press(how: 'hold' | 'tap' | '', label = '') {
    if (how !== this.on) { this.on = how; if (how) this.key.dataset.on = how; else delete this.key.dataset.on }
    if (how && this.cap.textContent !== label) this.cap.textContent = label
  }
  dispose() { this.root.remove() }
}
