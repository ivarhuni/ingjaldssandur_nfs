import { column } from './lay'
import { Mover, type Motion } from './motion'
import type { Row } from './page'
import { percent } from './pages'

export function make<K extends keyof HTMLElementTagNameMap>(tag:K, cls = '', words?:string):HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (words !== undefined) el.textContent = words
  return el
}
/** Writes only what is new: a screen reader hears a text again when it is written again. */
export function say(el:HTMLElement, words = '') { if (el.textContent !== words) el.textContent = words }
export function mark(el:Element, name:string, value:string|undefined) {
  if (value === undefined) el.removeAttribute(name)
  else if (el.getAttribute(name) !== value) el.setAttribute(name, value)
}

const roles = {amount:'slider', choice:'spinbutton', action:'button', page:'button'} as const
/** The row in hand grows within this time, and at once when the marker runs. */
export const growMs = 120

/** What a row must know of its page to find its place. Units, and u pixels to a unit. */
export type Bed = {u:number, grow:number, two:boolean, keys:boolean}

/** One row as it stands on the land. It is made once and told again. */
export class RowView {
  readonly el = make('div', 'sl-row')
  /** The row itself: it comes in with its page. */
  readonly body:Mover
  private readonly name:Mover
  private readonly value:Mover
  private readonly nameEl = make('span', 'sl-name')
  private readonly valueEl = make('span', 'sl-value')
  private readonly number = make('b')
  private readonly why = make('small')
  private readonly hint = make('p', 'sl-hint')
  private readonly bar = make('span', 'sl-bar')
  private readonly fill = make('i')
  private bed:Bed = {u:1, grow:1, two:false, keys:false}
  private wide?:{name:number, value:number, why:number}
  private lit = false
  private rest = 0
  row!:Row

  constructor(motion:Motion, readonly id:string) {
    const step = (d:1|-1) => {
      const el = make('i', 'sl-step', d < 0 ? '‹' : '›')
      el.dataset.d = String(d)
      el.setAttribute('aria-hidden', 'true')
      return el
    }
    this.el.dataset.row = id
    this.nameEl.append(make('span'))
    this.valueEl.append(this.number, this.why)
    this.bar.append(this.fill)
    this.el.append(this.nameEl, this.valueEl, this.hint, step(-1), step(1), this.bar)
    this.body = new Mover(motion, this.el)
    this.name = new Mover(motion, this.nameEl)
    this.value = new Mover(motion, this.valueEl)
  }

  tell(row:Row) {
    this.row = row
    const {el} = this, {kind, locked} = row, value = kind === 'amount' || kind === 'choice'
    el.dataset.kind = kind
    el.classList.toggle('sl-locked', !!locked)
    el.classList.toggle('sl-idle', !!row.idle)
    el.tabIndex = row.idle ? -1 : 0
    say(this.nameEl.childNodes[0] as HTMLElement, row.name)
    if (kind !== 'amount') say(this.number, [row.value ?? '', kind === 'page' ? '›' : ''].filter(Boolean).join(' '))
    say(this.why, locked)
    say(this.hint, row.say)
    this.valueEl.hidden = row.value === undefined && kind !== 'page'
    this.bar.hidden = kind !== 'amount' || !!locked
    mark(el, 'role', roles[kind])
    mark(el, 'aria-label', row.spoken ?? [row.name, row.say].filter(Boolean).join(', ') + (!value && row.value ? ' · ' + row.value : ''))
    mark(el, 'aria-current', row.current ? 'true' : undefined)
    mark(el, 'aria-disabled', locked || row.idle ? 'true' : undefined)
    mark(el, 'aria-description', [locked, row.also?.name].filter(Boolean).join(' · ') || undefined)
    if (kind === 'amount') this.pour(row.level ?? 0, row.value ?? percent(row.level ?? 0))
    else if (kind === 'choice') {
      mark(el, 'aria-valuemin', '1')
      mark(el, 'aria-valuemax', row.of === undefined ? undefined : String(row.of))
      mark(el, 'aria-valuenow', row.at === undefined ? undefined : String(row.at + 1))
      mark(el, 'aria-valuetext', row.value)
    }
    this.wide = undefined
  }

  pour(share:number, words:string) {
    const {el} = this
    this.fill.style.transform = 'scaleX(' + String(Math.round(share * 1e4) / 1e4) + ')'
    say(this.number, words)
    mark(el, 'aria-valuemin', '0')
    mark(el, 'aria-valuemax', '100')
    mark(el, 'aria-valuenow', String(Math.round(share * 100)))
    mark(el, 'aria-valuetext', words)
  }

  lay({y, h}:{y:number, h:number}, bed:Bed) {
    this.bed = bed
    this.wide = undefined
    this.el.style.setProperty('--y', String(y))
    this.el.style.setProperty('--h', String(h))
  }

  /** How wide the words are. Everybody is asked before anybody is moved. */
  measure() {
    if (this.wide) return
    const {u} = this.bed, {number} = this, now = number.textContent
    // An amount has the place of the longest it can say: so its line and its arrows stand still under the finger.
    if (this.row.kind === 'amount') number.textContent = percent(1)
    const value = number.offsetWidth / u
    if (number.textContent !== now) number.textContent = now
    this.wide = {name:this.nameEl.offsetWidth / u, value, why:this.row.locked ? this.why.offsetWidth / u : 0}
  }

  /**
   * Finds the place of the name and the value. The row in hand is larger where it stands, and nothing slides away from the mouse.
   * edge: how far out its value may go, less while the tide is out. A long value grows less, and a long name less still.
   */
  settle(on:boolean, edge:number, held:boolean, atOnce:boolean) {
    this.measure()
    this.lit = on
    this.el.classList.toggle('sl-lit', on)
    const {bed, wide} = this, {u, two, keys} = bed, {name, value, why} = wide!, grow = on ? bed.grow : 1, left = column.name
    const way = {ms:atOnce ? 0 : held ? 260 : growMs, curve:'out'} as const, turns = this.row.kind === 'amount' || this.row.kind === 'choice'
    let scale = grow, x:number = left, base:number = left, wider = grow
    if (two) {
      scale = Math.max(1, Math.min(grow, (edge - left - 24) / Math.max(1, value)))
      x = left + (on && turns ? 24 : 0)
    } else if (!this.valueEl.hidden) {
      base = keys && this.id !== 'io-tab' ? column.key : column.value
      const air = !turns ? 14 : on && !this.row.locked ? 40 : 22, all = value + why, least = held ? 12 : air
      wider = Math.max(1, Math.min(grow, (edge - left - least - all) / Math.max(1, name)))
      x = Math.max(base, left + name * wider + air)
      if (held) x = Math.max(left + name * wider + least, Math.min(x, edge - all * grow))
      scale = Math.max(1, Math.min(grow, (edge - x) / Math.max(1, all)))
    } else wider = Math.max(1, Math.min(grow, (edge - left) / Math.max(1, name)))
    this.name.to({scale:wider}, way)
    this.rest = (x - base) * u
    this.value.to({x:this.rest, scale}, way)
    this.el.style.setProperty('--x', String(Math.round(x * 100) / 100))
    this.el.style.setProperty('--wide', String(Math.round(value * scale * 100) / 100))
  }

  /** Another value is held: this row steps back and the sea has the place. */
  dim(on:boolean) {
    this.name.to({opacity:on && !this.lit ? .55 : 1}, {ms:160, curve:'even'})
    this.value.to({opacity:on && !this.lit ? 0 : 1}, {ms:160, curve:'even'})
  }

  /** It does not go that way: a short push, and back. */
  refuse(d:number) {
    this.value.to({x:this.rest + (d || 1) * 7 * this.bed.u}, {ms:70, curve:'out', then:() => this.value.to({x:this.rest}, {ms:260})})
  }
}
