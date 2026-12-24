import '../motokross/motokross.css'
import './fjallaskutl.css'
import { clamp, length, type Trail } from './trail'

// On the glass: the mountain with a small cake on its way over it, and the one
// key as it must be pressed.

const set = (e: HTMLElement, name: string, on: boolean) => { if (on) { if (!(name in e.dataset)) e.dataset[name] = '' } else if (name in e.dataset) delete e.dataset[name] }

export class Panel {
  readonly root = document.createElement('div')
  private readonly key: HTMLElement
  private readonly cap: HTMLElement
  private readonly mark: SVGGElement
  private readonly done: SVGPathElement
  private readonly profile: [number, number][] = []
  private how = ''
  private at = -1

  constructor(hud: HTMLElement, trail: Trail) {
    const { root } = this, add = (name: string, html = '') => { const e = document.createElement('div'); e.className = name; e.innerHTML = html; root.append(e); return e }
    root.className = 'mx fs'
    root.setAttribute('aria-hidden', 'true')
    let low = Infinity, high = -Infinity
    for (let s = 0; s <= length; s += 24) { const y = trail.floor(s) + trail.rise(s); low = Math.min(low, y); high = Math.max(high, y); this.profile.push([s, y]) }
    for (const p of this.profile) { p[0] = 10 + p[0] / length * 400; p[1] = 132 - (p[1] - low) / (high - low) * 96 }
    const line = this.profile.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('')
    root.insertAdjacentHTML('beforeend', '<svg class="fs-way" viewBox="0 0 430 150"><path d="' + line + 'L410 140L10 140Z" fill="#061120" opacity=".62"/><path d="' + line + '" fill="none" stroke="#f7fafc" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" opacity=".5"/><path class="fs-done" d="" fill="none" stroke="#ffc61a" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/><g class="fs-mark"><path d="M-17 0h34v-13h-6v-11h-7v-9h-8v9h-7v11h-6z" fill="#ff7fb0" stroke="#061120" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/><path d="M0 -36c5 -7 4 -10 0 -16c-4 6 -5 9 0 16z" fill="#ffc61a" stroke="#061120" stroke-width="4" paint-order="stroke"/></g></svg>')
    this.mark = root.querySelector('.fs-mark')!
    this.done = root.querySelector('.fs-done')!
    this.key = add('mx-key', '<kbd></kbd>')
    this.cap = this.key.querySelector('kbd')!
    hud.append(root)
  }
  quiet(on: boolean) { set(this.root, 'quiet', on) }
  along(s: number) {
    const n = Math.floor(clamp(s / length) * 200)
    if (n === this.at) return
    this.at = n
    const v = clamp(s / length) * (this.profile.length - 1), i = Math.min(this.profile.length - 2, Math.floor(v)), a = this.profile[i], b = this.profile[i + 1], x = a[0] + (b[0] - a[0]) * (v - i), y = a[1] + (b[1] - a[1]) * (v - i)
    this.mark.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + (y - 3).toFixed(1) + ')')
    this.done.setAttribute('d', this.profile.slice(0, i + 1).map((p, j) => (j ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('') + 'L' + x.toFixed(1) + ' ' + y.toFixed(1))
  }
  press(how: 'hold' | '', label = '') {
    if (how !== this.how) { this.how = how; if (how) this.key.dataset.on = how; else delete this.key.dataset.on }
    if (how && this.cap.textContent !== label) this.cap.textContent = label
  }
  dispose() { this.root.remove() }
}
