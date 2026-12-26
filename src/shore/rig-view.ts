import { tr } from '../i18n'
import { keyName } from '../input'
import { make, say } from './row-view'
import type { Live, Rig } from './page'

// The keyboard, the pad and the wheel beside the list of keys: what belongs to the row in hand is lit, and what is
// pressed at this moment too. The wheel turns and the pedals fill as the player tries them.

const cap = 34, gap = 4
const board:readonly (readonly (string|[string, number]|number)[])[] = [
  ['Escape', 6, ...'1234567890'].map(k => typeof k === 'string' && /\d/.test(k) ? 'Digit' + k : k),
  [40, ...[...'QWERTYUIOP'].map(k => 'Key' + k)], [50, ...[...'ASDFGHJKL'].map(k => 'Key' + k), ['Enter', 1.7]], [['ShiftLeft', 2], ...[...'ZXCVBNM'].map(k => 'Key' + k)],
]
const text = (words:string) => words.replace(/[&<>]/g, c => '&#' + c.charCodeAt(0) + ';')
function keyboard() {
  const key = (code:string, x:number, y:number, w = cap) => '<g data-key="' + code + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + cap + '" rx="5"/><text x="' + (x + w / 2) + '" y="' + (y + cap / 2 + 5.5) + '">'
    + text(({Escape:'Esc', ShiftLeft:'Shift', Enter:'Enter'} as Record<string, string>)[code] ?? keyName(code)) + '</text></g>'
  const rows = board.map((row, i) => {
    let x = 0
    return row.map(k => {
      if (typeof k === 'number') { x += k;return '' }
      const [code, wide] = typeof k === 'string' ? [k, 1] : k, at = x
      x += cap * wide + gap
      return key(code, at, i * (cap + gap), cap * wide)
    }).join('')
  }), low = 4 * (cap + gap)
  return '<svg class="sl-board" viewBox="-2 -2 490 196">' + rows.join('') + key('Space', 126, low, 190) + key('ArrowUp', 410, low - cap - gap) + key('ArrowLeft', 372, low) + key('ArrowDown', 410, low) + key('ArrowRight', 448, low) + '</svg>'
}
function pad(words:Rig['words']) {
  const round = (id:string, x:number, y:number, r:number, label = '') => '<g data-key="' + id + '"><circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>' + (label ? '<text x="' + x + '" y="' + (y + 7) + '">' + text(label) + '</text>' : '') + '</g>'
  const bar = (id:string, x:number, y:number) => '<g data-key="' + id + '"><rect x="' + x + '" y="' + y + '" width="54" height="19" rx="6"/><text x="' + (x + 27) + '" y="' + (y + 16) + '">' + text(words[id] ?? '') + '</text></g>'
  return '<svg class="sl-board" viewBox="0 -6 320 174"><path class="sl-hull" d="M82 40H238C292 40 312 112 306 146C299 172 270 166 250 140L232 118H88L70 140C50 166 21 172 14 146C8 112 28 40 82 40Z"/>'
    + bar('LT', 56, -2) + bar('RT', 210, -2) + bar('LB', 62, 20) + bar('RB', 204, 20) + round('left', 90, 74, 19) + round('right', 196, 106, 19) + round('dpad', 124, 106, 17, '✚')
    + round('north', 234, 52, 11, words.north) + round('west', 212, 74, 11, words.west) + round('east', 256, 74, 11, words.east) + round('south', 234, 96, 11, words.south) + round('view', 140, 66, 7) + round('menu', 180, 66, 7) + '</svg>'
}
const wheel = '<svg class="sl-wheel" viewBox="-60 -60 120 120"><g><circle r="50"/><circle r="11"/><path d="M-48 8Q-30 2 -11 3M48 8Q30 2 11 3M0 11V48"/><path class="sl-top" d="M0 -56V-44"/></g></svg>'

export class RigView {
  readonly el = make('div', 'sl-rig')
  private rig?:Rig
  private drawn = ''
  private readonly board = make('div')
  private readonly turn = make('div', 'sl-turn')
  private readonly source = make('p', 'sl-source')
  private readonly pedals = new Map<'clutch'|'brake'|'throttle', HTMLElement>()
  private keys = new Map<string, Element>()
  private lit = new Set<string>()
  private down = new Set<string>()

  constructor() {
    const feet = make('div', 'sl-pedals')
    this.el.setAttribute('aria-hidden', 'true')
    this.turn.innerHTML = wheel
    for (const pedal of ['clutch','brake','throttle'] as const) {
      const at = make('i'), fill = make('b')
      at.append(fill)
      feet.append(at)
      this.pedals.set(pedal, fill)
    }
    this.el.append(this.board, this.turn, feet, this.source)
  }

  tell(rig:Rig|undefined) {
    this.el.hidden = !rig
    this.rig = rig
    if (!rig) return
    const what = [rig.board, tr('Space','Bilslá'), ...Object.values(rig.words)].join('|')
    this.el.dataset.board = rig.board
    if (what === this.drawn) return
    this.drawn = what
    this.board.innerHTML = rig.board === 'keyboard' ? keyboard() : rig.board === 'controller' ? pad(rig.words) : ''
    this.keys = new Map([...this.board.querySelectorAll('[data-key]')].map(el => [el.getAttribute('data-key')!, el]))
    this.lit = new Set()
    this.down = new Set()
  }

  private mark(now:Iterable<string>, was:Set<string>, name:string) {
    const next = new Set(now)
    for (const key of was) if (!next.has(key)) this.keys.get(key)?.classList.remove(name)
    for (const key of next) if (!was.has(key)) this.keys.get(key)?.classList.add(name)
    return next
  }
  /** The row in hand. */
  at(id:string|undefined) { this.lit = this.mark(this.rig?.keys[id ?? ''] ?? [], this.lit, 'sl-its') }

  live({source, steer, throttle, brake, clutch, down}:Live) {
    say(this.source, source)
    this.down = this.mark(down, this.down, 'sl-down')
    const put = (el:HTMLElement, transform:string) => { if (el.style.transform !== transform) el.style.transform = transform }
    put(this.turn, 'rotate(' + Math.round(steer * 1000) / 10 + 'deg)')
    for (const [pedal, share] of [['clutch', clutch], ['brake', brake], ['throttle', throttle]] as const)
      put(this.pedals.get(pedal)!, 'scaleY(' + Math.round((.08 + .92 * share) * 1000) / 1000 + ')')
  }
}
