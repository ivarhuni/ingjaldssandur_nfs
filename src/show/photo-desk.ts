import type { PerspectiveCamera } from 'three'
import { tr } from '../i18n'
import type { SkyLight } from '../sky'
import { layoutOf, drawPaper, type Layout, type Paper, type Words } from './photo-paper'
import { lenses, stops } from './photo-flight'

// What lies over the picture while somebody takes a photograph. Every tool
// is a picture of what it does, with its present value in it: nobody has to
// read to use one.

export const tools = ['light', 'lens', 'blur', 'speed', 'lean', 'paper'] as const
export type Tool = typeof tools[number]
export type Settings = { light: SkyLight, lens: number, stop: number, exposure: number, lean: number, paper: Paper }
/** An empty name leaves its sign out. tool and change: the next tool and its next value, for a pad without arrows. */
export type Keys = { fly: string, look: string, place: string, car: string, tool?: string, change?: string, shoot: string }

const labels: Record<Tool, () => string> = {
  light: () => tr('Light', 'Birta'), lens: () => tr('Lens', 'Linsa'), blur: () => tr('Soft background', 'Mjúkur bakgrunnur'),
  speed: () => tr('Speed', 'Hraði'), lean: () => tr('Tilt', 'Halli'), paper: () => tr('Frame', 'Rammi'),
}
const box = (inside: string) => '<svg viewBox="0 0 48 48" aria-hidden="true">' + inside + '</svg>'
const rays = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); return 'M' + (24 + 14 * c).toFixed(1) + ' ' + (24 + 14 * s).toFixed(1) + 'L' + (24 + 20 * c).toFixed(1) + ' ' + (24 + 20 * s).toFixed(1) }).join('')
const skies: Record<SkyLight, string> = {
  day: '<circle cx="24" cy="24" r="9.500" fill="#ffd23c"/><path class="line" style="stroke:#ffd23c" d="' + rays + '"/>',
  sunset: '<path d="M10 32a14 14 0 0 1 28 0z" fill="#ff7a2e"/><path class="line" style="stroke:#ff7a2e" d="M3 32h42M10 40h28M24 8v5M7 16l4 4M41 16l-4 4"/>',
  aurora: '<path d="M6 34c3-14 8-22 14-24-3 8-2 15 0 22zM20 32c2-13 8-20 13-22-2 8-1 14 1 20zM34 30c1-9 5-14 9-16-1 6-1 11 0 15z" fill="#4df0b4"/><path d="M3 42l9-7 8 4 9-6 16 9z" fill="#fff"/>',
  rain: '<path d="M14 26a8 8 0 0 1 1-16 11 11 0 0 1 20 3 7 7 0 0 1 0 13z" fill="#dfeaf2"/><path class="line" style="stroke:#58b9ff" d="M15 32l-3 8M25 32l-3 8M35 32l-3 8"/>',
}
const outline: Record<Paper, string> = {
  full: '<rect class="line" x="4" y="11" width="40" height="26" rx="2"/>',
  cinema: '<rect x="3" y="9" width="42" height="7"/><rect x="3" y="32" width="42" height="7"/><path class="line" d="M4 9v30M44 9v30"/>',
  print: '<path fill-rule="evenodd" d="M8 3h32v42H8zM12 7v26h24V7z"/>',
  postcard: '<path class="line" d="M4 10h40v28H4z"/><path d="M31 14h9v11h-9zM9 29h16v4H9z"/>',
  tall: '<rect class="line" x="12" y="4" width="24" height="40" rx="2"/>',
}
/** What a tool shows for a value. */
export function toolIcon(tool: Tool, s: Settings) {
  if (tool === 'light') return box(skies[s.light])
  if (tool === 'lens') {
    const open = 20 - 13 * Math.log(s.lens / lenses[0]) / Math.log(lenses[lenses.length - 1] / lenses[0]), wide = open / 24 * 19
    return box('<path d="M24 44L' + (24 - wide).toFixed(1) + ' 12Q24 ' + (12 - open * .28).toFixed(1) + ' ' + (24 + wide).toFixed(1) + ' 12z" fill="#5de8ee"/><circle cx="24" cy="42" r="4.500"/>')
  }
  if (tool === 'blur') {
    // One sharp car, and discs of light behind it that grow.
    const r = 1.6 + s.stop / (stops.length - 1) * 7.4
    return box([[10, 13], [25, 9], [39, 14]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="' + r.toFixed(1) + '" fill="#5de8ee" opacity="' + (1 - s.stop * .12).toFixed(2) + '"/>').join('') + '<path d="M5 36l3-6 7-2 5-6h12l5 6 6 2v6h-3a4.500 4.500 0 0 1-9 0H17a4.500 4.500 0 0 1-9 0z"/>')
  }
  if (tool === 'speed') return box('<path d="M17 34l2-5 6-2 4-5h9l4 5 4 2v5h-2a4 4 0 0 1-8 0h-7a4 4 0 0 1-8 0z"/>' + [16, 24, 32, 39].slice(0, s.exposure).map((y, i) => '<path class="line" style="stroke:#5de8ee" d="M' + (4 + i % 2 * 3) + ' ' + y + 'h' + (12 - i % 2 * 3) + '"/>').join(''))
  if (tool === 'lean') return box('<g transform="rotate(' + s.lean + ' 24 24)"><rect class="line" x="5" y="11" width="38" height="26" rx="2"/><path d="M6 36V28l10-9 8 7 6-4 12 9v5z" fill="#5de8ee"/></g>')
  return box(outline[s.paper])
}

export class PhotoDesk {
  private readonly root: HTMLElement
  private readonly pen: CanvasRenderingContext2D
  private readonly over: HTMLCanvasElement
  private readonly marks: SVGPathElement
  private readonly flash: HTMLElement
  private readonly prints: HTMLElement
  private readonly buttons = new Map<Tool, HTMLElement>()
  private layout?: Layout
  private drawn = ''
  private keys?: Keys
  tool: Tool = 'light'

  constructor(mount: HTMLElement, keys: Keys, private readonly press: (what: string) => void) {
    const root = this.root = document.createElement('div')
    root.className = 'photo-desk'
    const chip = (key: keyof Keys, what: string, picture: string, name = '') => (what ? '<button data-photo="' + what + '" aria-label="' + name + '">' : '<span>') + '<kbd data-key="' + key + '"></kbd>' + box(picture) + (what ? '</button>' : '</span>')
    root.innerHTML = '<canvas class="photo-paper"></canvas><div class="photo-thirds"></div><svg class="photo-marks" aria-hidden="true"><path/></svg>' +
      '<div class="photo-place"><button data-act="prev-view" aria-label="' + tr('Previous view', 'Fyrri sýn') + '">' + box('<path class="line" d="M30 8L14 24l16 16"/>') + '</button><span><b data-view></b><small data-shot></small></span><button data-act="next-view" aria-label="' + tr('Next view', 'Næsta sýn') + '">' + box('<path class="line" d="M18 8l16 16-16 16"/>') + '</button></div>' +
      '<div class="photo-keys">' + chip('fly', '', '<path d="M24 3l7 9h-5v10h10v-5l9 7-9 7v-5H26v10h5l-7 9-7-9h5V26H12v5l-9-7 9-7v5h10V12h-5z"/>') + chip('look', '', '<path fill-rule="evenodd" d="M2 24C10 11 38 11 46 24 38 37 10 37 2 24zM24 15a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM24 20a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>') +
      chip('place', 'place', '<path d="M2 41L16 14l8 12 6-8 16 23z"/><circle cx="35" cy="11" r="4.500"/>', tr('Next place', 'Næsti staður')) + chip('car', 'car', '<path d="M4 34l3-9 8-3 6-8h13l6 8 5 3v9h-4a5 5 0 0 1-10 0H17a5 5 0 0 1-10 0z"/>', tr('Next side of the car', 'Næsta hlið bílsins')) +
      chip('tool', '', '<path opacity=".6" d="M2 18h11v12H2zM35 18h11v12H35z"/><path d="M16 14h16v20H16z"/>') + chip('change', '', '<path d="M24 4l12 15H12zM24 44L12 29h24z"/>') + '</div>' +
      '<div class="photo-tools" role="toolbar">' + tools.map(t => '<button data-photo="' + t + '" aria-label="' + labels[t]() + '"><i></i><em></em></button>').join('') + '</div><p class="photo-label" aria-live="polite"></p>' +
      '<button class="photo-release" data-act="save-photo" aria-label="' + tr('Save photo', 'Vista mynd') + '">' + box('<path fill-rule="evenodd" d="M18 8h12l4 6h6a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V19a5 5 0 0 1 5-5h6zM24 18a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM24 22.500a5.500 5.500 0 1 1 0 11 5.500 5.500 0 0 1 0-11z"/>') + '<kbd data-key="shoot"></kbd></button><div class="photo-prints"></div><div class="photo-iris"></div><div class="photo-flash"></div>'
    this.name(keys)
    root.addEventListener('click', this.click)
    mount.append(root)
    this.over = root.querySelector<HTMLCanvasElement>('.photo-paper')!
    this.pen = this.over.getContext('2d')!
    this.marks = root.querySelector<SVGPathElement>('.photo-marks path')!
    this.flash = root.querySelector<HTMLElement>('.photo-flash')!
    this.prints = root.querySelector<HTMLElement>('.photo-prints')!
    for (const t of tools) this.buttons.set(t, root.querySelector<HTMLElement>('[data-photo="' + t + '"]')!)
  }
  private readonly click = (e: Event) => {
    const { photo, act } = ((e.target as Element).closest('button') as HTMLElement | null)?.dataset ?? {}
    if (!photo && !act) return
    e.stopPropagation()
    this.press(photo ?? act!)
  }

  /** The tools as they stand. */
  show(s: Settings, words: Words) {
    for (const [t, button] of this.buttons) {
      const picture = toolIcon(t, s), i = button.firstElementChild as HTMLElement
      if (i.dataset.now !== picture) { i.dataset.now = picture; i.innerHTML = picture }
      button.classList.toggle('on', t === this.tool)
      button.lastElementChild!.textContent = t === 'lens' ? String(Math.round(s.lens)) : ''
    }
    this.root.querySelector('.photo-label')!.textContent = labels[this.tool]()
    const { innerWidth: w, innerHeight: h } = window, key = [s.paper, s.light, words.place, w, h].join()
    if (key === this.drawn) return
    this.drawn = key
    const layout = this.layout = layoutOf(s.paper, w, h), { over, pen } = this, sharp = Math.min(2, devicePixelRatio), { sheet } = layout
    over.width = Math.round(w * sharp)
    over.height = Math.round(h * sharp)
    pen.scale(sharp, sharp)
    if (s.paper !== 'full') {
      pen.beginPath()
      pen.rect(0, 0, w, h)
      pen.moveTo(sheet.x, sheet.y); pen.lineTo(sheet.x, sheet.y + sheet.h); pen.lineTo(sheet.x + sheet.w, sheet.y + sheet.h); pen.lineTo(sheet.x + sheet.w, sheet.y)
      pen.closePath()
      pen.fillStyle = s.paper === 'cinema' ? '#000' : '#050b14c4'
      pen.fill()
    }
    drawPaper(pen, layout, s.light, words)
    const thirds = this.root.querySelector<HTMLElement>('.photo-thirds')!, { hole } = layout
    Object.assign(thirds.style, { left: hole.x + 'px', top: hole.y + 'px', width: hole.w + 'px', height: hole.h + 'px' })
  }
  get sheet() { return this.layout! }

  /** Four corners round what the lens is on. */
  follow(at: { x: number, y: number, w: number, h: number } | undefined, sharp: boolean, cam: PerspectiveCamera, flying: boolean) {
    void cam
    this.root.classList.toggle('flying', flying)
    const { innerWidth: w, innerHeight: h } = window
    if (!at || at.w > .85 * w / h || at.h > .85) { this.marks.setAttribute('d', ''); return }
    const x = w / 2 + at.x * h, y = h / 2 + at.y * h, a = at.w * h + 12, b = at.h * h + 10, l = Math.min(a, b) * .42
    this.marks.setAttribute('d', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => 'M' + (x + i * a).toFixed(1) + ' ' + (y + j * (b - l)).toFixed(1) + 'V' + (y + j * b).toFixed(1) + 'H' + (x + i * (a - l)).toFixed(1)).join(''))
    this.marks.classList.toggle('sharp', sharp)
  }

  /** What is printed on the keys, for whatever is in hand now. */
  name(keys: Keys) {
    if (keys === this.keys) return
    this.keys = keys
    this.root.querySelectorAll<HTMLElement>('kbd').forEach(k => {
      const name = keys[k.dataset.key as keyof Keys] ?? ''
      k.textContent = name
      // The shutter itself stays, whatever it is called.
      if (k.dataset.key !== 'shoot') k.parentElement!.hidden = !name
    })
  }
  /** Dark while another light is lit. */
  shut(closed: boolean, s?: Settings) {
    const iris = this.root.querySelector<HTMLElement>('.photo-iris')!
    if (closed && s) iris.innerHTML = box(skies[s.light])
    iris.classList.toggle('shut', closed)
  }
  /** White, and gone. */
  blaze() {
    this.flash.classList.remove('go')
    void this.flash.offsetWidth
    this.flash.classList.add('go')
  }
  /** The photograph itself, onto the pile in the corner. The card is what kept() asks for. */
  hand(paper: HTMLCanvasElement) {
    const small = document.createElement('canvas'), tall = Math.round(window.innerHeight * .26 * Math.min(2, devicePixelRatio)), wide = Math.round(tall * paper.width / paper.height)
    small.width = wide
    small.height = tall
    const pen = small.getContext('2d')!
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(paper, 0, 0, wide, tall)
    const card = document.createElement('figure')
    card.style.setProperty('--lean', ((this.prints.childElementCount * 37 % 11) - 6) + 'deg')
    card.append(small)
    this.prints.append(card)
    while (this.prints.childElementCount > 3) this.prints.firstElementChild!.remove()
    return card
  }
  /** Is it on the disk? */
  kept(card: HTMLElement, well: boolean) { card.classList.add(well ? 'kept' : 'lost') }

  dispose() { this.root.remove() }
}
