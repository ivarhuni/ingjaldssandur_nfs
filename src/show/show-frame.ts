import { tr } from '../i18n'
import type { SkyLight } from '../sky'
import { makeTrackFrame } from '../tracks'
import type { Track } from '../types'
import type { ChapterKind } from './programme'
import './show.css'

// What lies over the picture during a show. Built once and reused.

/** What a moment looks like to somebody who cannot read. In a box of 48. */
const signs: Record<ChapterKind, string> = {
  start: '<circle cx="8" cy="24" r="7" fill="#ff3b24"/><circle cx="24" cy="24" r="7" fill="#ffc61a"/><circle cx="40" cy="24" r="7" fill="#2fe06a"/>',
  ring: '<path class="line" d="M2 41h20a16 16 0 1 1 6 0h18"/>',
  jump: '<path class="line" d="M3 41h12l8-9M31 16c8 1 12 9 13 21M37 31l7 7 3-9"/><circle cx="25" cy="15" r="5"/>',
  splash: '<path d="M24 4c7 10 11 15 11 21a11 11 0 0 1-22 0c0-6 4-11 11-21zM7 24c3 5 5 7 5 10a5 5 0 0 1-10 0c0-3 2-5 5-10zM41 24c3 5 5 7 5 10a5 5 0 0 1-10 0c0-3 2-5 5-10z"/>',
  // Tufts of grass, and somebody high over them.
  wild: '<path class="line" d="M5 26C12 9 33 6 42 19M42 9v11H31"/><path d="M2 46c2-6 1-11-1-15 5 3 7 7 8 11 1-6 3-10 6-13-1 6 0 11 2 17zM19 46c1-7 0-12-3-17 6 3 8 8 9 13 1-6 3-10 7-13-2 6-1 11 1 17zM35 46c1-6 0-10-2-14 5 3 6 6 7 10 1-4 3-8 6-10-1 5-1 9 1 14z"/>',
  hit: '<path d="M24 1l5 13 12-7-4 13 11 3-11 6 6 12-13-4-5 11-6-11-12 5 5-12L1 24l12-4L7 8l13 6z"/>',
  pass: '<path d="M4 26L24 7l20 19v11L24 18 4 37zM12 41l12-11 12 11v6L24 36 12 47z"/>',
  slide: '<path class="line" d="M4 40c18 2 14-14 22-20s14-2 18-12M12 44c18 2 16-14 23-20"/>',
  finish: '<path d="M8 3h4v42H8zM14 5h10v8h10V5h10v8H34v8h10v8H34v-8H24v8H14v-8h10v-8H14z"/>',
}
const sign = (kind: ChapterKind) => '<svg viewBox="0 0 48 48" aria-hidden="true">' + signs[kind] + '</svg>'

const cameraSign = '<svg viewBox="0 0 30 24" aria-hidden="true"><path fill-rule="evenodd" d="M10 1h10l2.500 4H27a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h4.500zM15 7a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13z"/></svg>'
const medal = (place: number, i: number, colour = 'transparent') => '<div class="show-medal" data-place="' + Math.min(4, place) + '" style="--seat:' + colour + ';--late:' + i * .16 + 's"><i></i><b>' + place + '</b></div>'

const lineColour: Record<SkyLight, string> = { day: '#ff8a1c', sunset: '#54dcff', aurora: '#45f0cf', rain: '#ffab4a' }

/** The lap as one closed line in a box of 100 by 80. */
export function lapOutline(track: Track, count = 120) {
  const frame = makeTrackFrame(), points: [number, number][] = []
  for (let i = 0; i < count; i++) {
    const { position } = track.at(i / count * track.length, frame)
    points.push([position.x, position.z])
  }
  const xs = points.map(p => p[0]), zs = points.map(p => p[1])
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const size = Math.min(100 / (x1 - x0), 80 / (z1 - z0))
  return points.map(([x, z]) => [50 + (x - (x0 + x1) / 2) * size, 40 + (z - (z0 + z1) / 2) * size] as const)
}

export class ShowFrame {
  readonly root = document.createElement('div')
  private readonly veil
  private readonly flash
  private readonly place
  private readonly skip
  private readonly medals
  private readonly swipe
  private readonly strip
  private readonly keys
  private readonly post
  private lit?: SVGPathElement
  private spot?: SVGCircleElement
  private outline: readonly (readonly [number, number])[] = []
  private long = 0

  constructor(host: HTMLElement) {
    const { root } = this
    root.id = 'show'
    root.hidden = true
    root.innerHTML = '<div class="show-place"></div><div class="show-post"></div><div class="show-medals"></div><div class="show-veil"></div><div class="show-flash"></div><div class="show-skip"></div><div class="show-strip"></div><div class="show-keys"></div><div class="show-wipe"><i></i><i></i><b></b><i></i></div>'
    this.place = root.querySelector<HTMLElement>('.show-place')!
    this.veil = root.querySelector<HTMLElement>('.show-veil')!
    this.flash = root.querySelector<HTMLElement>('.show-flash')!
    this.skip = root.querySelector<HTMLElement>('.show-skip')!
    this.medals = root.querySelector<HTMLElement>('.show-medals')!
    this.swipe = root.querySelector<HTMLElement>('.show-wipe')!
    this.strip = root.querySelector<HTMLElement>('.show-strip')!
    this.keys = root.querySelector<HTMLElement>('.show-keys')!
    this.post = root.querySelector<HTMLElement>('.show-post')!
    host.append(root)
  }

  open(kind: string, key: string) {
    this.root.hidden = false
    document.body.dataset.show = kind
    this.place.className = 'show-place'
    this.medals.replaceChildren()
    this.skip.className = 'show-skip'
    this.skip.innerHTML = '<b></b><svg viewBox="0 0 34 24" aria-hidden="true"><path d="M2 2l14 10L2 22zM17 2l14 10-14 10z"/></svg>'
    this.skip.querySelector('b')!.textContent = key
    this.skip.setAttribute('aria-label', tr('Skip', 'Sleppa'))
    this.fade(0)
    this.flash.style.opacity = '0'
    void this.root.offsetWidth
    this.root.classList.add('open')
  }

  /** The replay: a row of moments, and the two buttons that matter. */
  replay(kinds: readonly ChapterKind[], next: string, back: string, camera?: string) {
    this.open('replay', '')
    this.root.classList.remove('open')
    this.strip.innerHTML = '<em><svg viewBox="0 0 48 48" aria-hidden="true"><path class="line" d="M40 24a16 16 0 1 1-6-12.500M35 3v10H25"/></svg></em>' + kinds.map(kind => '<i>' + sign(kind) + '</i>').join('')
    this.keys.innerHTML = '<span><b></b><svg viewBox="0 0 34 24" aria-hidden="true"><path d="M2 2l14 10L2 22zM17 2l14 10-14 10z"/></svg></span><span><b></b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/></svg></span>'
    if (camera) this.keys.insertAdjacentHTML('afterbegin', '<button data-show-act="photo" tabindex="-1" aria-label="' + tr('Photo mode', 'Myndataka') + '"><b></b>' + cameraSign + '</button>')
    this.keys.querySelectorAll('b').forEach((b, i, all) => { b.textContent = [camera, next, back][i + 3 - all.length] ?? '' })
    this.at(0)
  }
  at(chapter: number) { this.strip.querySelectorAll('i').forEach((i, k) => { i.className = k === chapter ? 'now' : k < chapter ? 'gone' : '' }) }

  /** The room a photographer's tools stand in, over the picture that stands still. */
  studio(back: () => void) {
    this.note()
    this.clear()
    this.offer()
    this.before = document.body.dataset.show
    document.body.dataset.show = 'photo'
    const room = this.room = document.createElement('main')
    room.className = 'show-studio'
    room.innerHTML = '<button class="show-back" aria-label="' + tr('Back', 'Til baka') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="line" d="M20 12H5M12 5l-7 7 7 7"/></svg></button>'
    room.firstElementChild!.addEventListener('click', back)
    this.root.append(room)
    return room
  }
  /** The replay's own buttons again. */
  clear() {
    this.room?.remove()
    this.room = undefined
    if (document.body.dataset.show !== 'photo') return
    if (this.before) document.body.dataset.show = this.before
    else delete document.body.dataset.show
  }
  private before?: string
  /** What was lit on the page below before the camera took over. */
  private below?: HTMLElement
  private note() {
    const at = document.activeElement as HTMLElement | null
    if (at && at !== document.body && at !== this.chip) this.below = at
  }
  /** The page below is back: the same button is lit as before, so Enter does what is seen. */
  regain() {
    if (this.below?.isConnected) this.below.focus({ preventScroll: true })
    this.below = undefined
  }
  /** A camera beside the results: a picture of the podium. Without a key it goes away. */
  offer(key?: string, press?: () => void) {
    this.chip?.remove()
    this.chip = undefined
    if (key === undefined || !press) return
    const chip = this.chip = document.createElement('button')
    chip.className = 'show-chip'
    chip.tabIndex = -1
    chip.setAttribute('aria-label', tr('Photo mode', 'Myndataka'))
    chip.innerHTML = '<b></b>' + cameraSign
    chip.firstElementChild!.textContent = key
    // The press itself takes the focus from the results: look before it does.
    chip.addEventListener('pointerdown', () => this.note())
    chip.addEventListener('click', press)
    this.root.hidden = false
    this.root.append(chip)
  }
  private chip?: HTMLElement
  private room?: HTMLElement

  /** Four bands run across. shut covers the picture, open leaves it. sign: what comes next. */
  wipe(way: 'shut' | 'open', next?: ChapterKind) {
    const { swipe } = this
    this.root.hidden = false
    swipe.querySelector('b')!.innerHTML = way === 'shut' && next ? sign(next) : swipe.querySelector('b')!.innerHTML
    swipe.className = 'show-wipe'
    void swipe.offsetWidth
    swipe.classList.add(way)
  }

  /** Blackness, 0 to 1. */
  fade(share: number) { this.veil.style.opacity = String(share) }
  /** A white blink, 0 to 1. */
  blink(share: number) { this.flash.style.opacity = share < .01 ? '0' : share.toFixed(3) }
  hint(on: boolean) { this.skip.classList.toggle('on', on) }

  title(track: Track, light: SkyLight) {
    const { place } = this, outline = this.outline = lapOutline(track)
    const d = 'M' + outline.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L') + 'Z'
    place.style.setProperty('--line', lineColour[light])
    place.innerHTML = '<svg viewBox="0 0 100 80"><path class="road" d="' + d + '"/><path class="lit" d="' + d + '"/><circle r="4.2"/></svg><h2></h2><div class="show-laps"></div>'
    place.querySelector('h2')!.textContent = track.name
    place.querySelector('.show-laps')!.innerHTML = '<i></i>'.repeat(Math.min(6, track.laps))
    this.lit = place.querySelector<SVGPathElement>('.lit')!
    this.spot = place.querySelector('circle')!
    this.long = this.lit.getTotalLength?.() ?? 0
    this.draw(0)
  }
  /** How much of the lap the comet has drawn, 0 to 1. */
  draw(share: number) {
    const { lit, spot, outline, long } = this
    if (!lit || !spot || !outline.length) return
    lit.style.strokeDasharray = long + ' ' + long
    lit.style.strokeDashoffset = String(long * (1 - Math.min(1, share)))
    const [x, y] = outline[Math.floor(Math.min(1, share) * outline.length) % outline.length]
    spot.setAttribute('cx', x.toFixed(1))
    spot.setAttribute('cy', y.toFixed(1))
  }
  name(on: boolean) {
    const { classList } = this.place
    if (on) classList.add('on')
    else if (classList.contains('on')) classList.add('off')
  }

  /** The places people drove to, as medals a child can read. Two on a shared screen, each on its own side. */
  won(places: readonly number[], colours: readonly string[] = []) {
    this.medals.innerHTML = places.map((place, i) => medal(place, i, colours[i])).join('')
  }

  /** A photograph of the line: the line itself, and a medal over each of the two. Shares of the picture. */
  judge(marks: readonly { x: number, y: number, place: number }[]) {
    const { post } = this
    if (!marks.length) {
      if (post.firstChild) post.replaceChildren()
      return
    }
    if (post.childElementCount !== marks.length + 1) post.innerHTML = '<u></u>' + marks.map(({ place }, i) => medal(place, i)).join('')
    marks.forEach(({ x, y }, i) => {
      const { style } = post.children[i + 1] as HTMLElement
      style.left = (x * 100).toFixed(2) + '%'
      style.top = (y * 100).toFixed(2) + '%'
    })
  }
  close() {
    this.judge([])
    this.offer()
    this.clear()
    this.medals.replaceChildren()
    this.root.classList.remove('open')
    this.name(false)
    this.hint(false)
    this.fade(0)
    this.blink(0)
    delete document.body.dataset.show
  }
}
