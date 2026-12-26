import { tr } from '../i18n'
import { coastAt, land } from './land'
import { growth, kindOf, lay, type Lay } from './lay'
import type { Motion } from './motion'
import { go } from './open-sea'
import { Mover } from './motion'
import { rowOf, seatColours, upId, type Group, type KeyWord, type Live, type Page, type Sea } from './page'
import { RigView } from './rig-view'
import { make, mark, RowView, say } from './row-view'
import type { Course, Sight } from './shore'
import { isLast } from './walk'

/**
 * Milliseconds. The marked row of a new page is there at once and the rest of it within 160; what stood there before is gone
 * in 40, before the new words can be read, so that two words are never read in one place. The tide may come after.
 */
const times = {gone:40, away:200, there:160, way:220, title:200, mark:130, tide:520, scroll:200, fast:220}
/** Units: how far the tide goes out, how far a page comes from, and where the land waits while the game is played. */
const ebbWay = 200, side = 30, outside = 240

type GroupView = {el:HTMLElement, note:HTMLElement, mover:Mover}

/** One page on the land. It lives until it has faded away. */
class PageView {
  readonly el = make('article', 'sl-page')
  readonly rows = new Map<string, RowView>()
  readonly mover:Mover
  readonly title = make('h1')
  readonly titleMover:Mover
  readonly scroller:Mover
  /** Everything that is no row: it comes in and steps back with them. */
  readonly parts:Mover[]
  readonly rig = new RigView()
  private readonly groups = new Map<string, GroupView>()
  private readonly over = make('p', 'sl-over')
  private readonly back = make('button')
  private readonly place = make('span')
  readonly about = make('div', 'sl-say')
  private readonly list = make('div', 'sl-list')
  private readonly scroll = make('div', 'sl-scroll')
  private readonly text = make('div', 'sl-text')
  private readonly notes = make('div', 'sl-notes')
  private readonly guide = make('div', 'sl-guide')
  lit?:string
  /** How far a list that is too long has been moved up, in units. */
  up = 0
  /** Somebody has moved it with the wheel or a finger: it stays there until another row is in hand. */
  loose = false
  /** The word that leads back, and the middle of its line in units. */
  door = 0
  page!:Page
  lay!:Lay

  constructor(private readonly motion:Motion, readonly id:string) {
    this.el.dataset.page = id
    this.back.type = 'button'
    this.back.dataset.back = ''
    this.over.append(this.back, this.place)
    this.scroll.append(this.text, this.notes)
    this.list.append(this.scroll)
    this.el.append(this.over, this.title, this.about, this.list, this.guide, this.rig.el)
    this.mover = new Mover(motion, this.el)
    this.titleMover = new Mover(motion, this.title)
    this.scroller = new Mover(motion, this.scroll)
    this.parts = [this.over, this.about, this.text, this.notes, this.guide, this.rig.el].map(el => new Mover(motion, el))
  }
  /** The parts and the lines under the groups. */
  get around() { return [...this.parts, ...[...this.groups.values()].map(g => g.mover)] }

  /** The new rows, for whoever brings them in. */
  tell(page:Page):RowView[] {
    this.page = page
    const fresh:RowView[] = [], {scroll} = this
    this.el.dataset.kind = kindOf(page)
    this.back.hidden = !page.up
    say(this.back, '‹ ' + (page.up ?? ''))
    say(this.place, page.over?.join(' · '))
    say(this.title, page.title)
    lines(this.about, page.say)
    if (page.waits?.enter) (this.about.childNodes[this.about.childNodes.length - 1] as HTMLElement).append(make('span', 'sl-enter', ' ' + page.waits.enter))
    // Whose controller is gone stands where the marker's plate stands, in this one's colour.
    if (page.waits?.tag) this.about.dataset.tag = page.waits.tag; else delete this.about.dataset.tag
    this.about.style.setProperty('--seat', page.waits?.colour ?? '')
    mark(this.el, 'role', page.asks ? 'alertdialog' : 'group')
    mark(this.el, 'aria-label', [page.title, ...page.asks ? page.say ?? [] : []].join('. '))
    const kept = new Set(page.groups.map(g => g.id)), ids = new Set(page.groups.flatMap(g => g.rows.map(r => r.id)))
    for (const [id, group] of this.groups) if (!kept.has(id)) { group.el.remove();this.groups.delete(id) }
    for (const [id, row] of this.rows) if (!ids.has(id)) { row.el.remove();this.rows.delete(id) }
    for (const group of page.groups) this.group(group, fresh)
    order(scroll, [...page.groups.map(g => this.groups.get(g.id)!.el), this.text, this.notes])
    const passages = (page.text ?? []).flatMap(({head, lines}) => [...head ? [['h2', head] as const] : [], ...lines.map(line => ['p', line] as const)])
    this.text.hidden = !passages.length
    if (this.text.childNodes.length !== passages.length) this.text.replaceChildren(...passages.map(([tag]) => make(tag)))
    passages.forEach(([, words], i) => say(this.text.childNodes[i] as HTMLElement, words))
    lines(this.notes, page.notes)
    // Whose keys these are is said in this one's colour. Alone nobody has to be told apart.
    const told = page.seats?.filter(s => s.keys).map((s, i) => ['P' + (i + 1) + ' · ' + s.name, s.keys]) ?? (page.guide?.length ? [['', page.guide.map(k => k.word + ' ' + k.key).join(' · ')]] : [])
    this.guide.hidden = !told.length
    if (this.guide.childNodes.length !== told.length) this.guide.replaceChildren(...told.map(() => {
      const line = make('p')
      line.append(make('b'), make('span'))
      return line
    }))
    told.forEach(([who, keys], i) => {
      const line = this.guide.childNodes[i] as HTMLElement
      say(line.childNodes[0] as HTMLElement, who)
      say(line.childNodes[1] as HTMLElement, keys)
      line.style.setProperty('--seat', page.seats?.[i]?.colour ?? seatColours[i] ?? '#fff')
    })
    this.rig.tell(page.rig)
    return fresh
  }

  private group(group:Group, fresh:RowView[]) {
    let view = this.groups.get(group.id)
    if (!view) {
      const el = make('section'), note = make('p', 'sl-note')
      this.groups.set(group.id, view = {el, note, mover:new Mover(this.motion, note)})
      el.dataset.group = group.id
      el.setAttribute('role', 'group')
      note.append(make('span'), make('b'))
      el.append(note)
    }
    mark(view.el, 'aria-label', group.name)
    view.note.hidden = !group.note
    say(view.note.childNodes[0] as HTMLElement, group.note && group.note + (group.noted ? ' ' : ''))
    say(view.note.childNodes[1] as HTMLElement, group.noted)
    order(view.el, [...group.rows.map(row => {
      let at = this.rows.get(row.id)
      if (!at) { this.rows.set(row.id, at = new RowView(this.motion, row.id));fresh.push(at) }
      at.tell(row)
      return at.el
    }), view.note])
  }

  /** Gives everything its place. */
  arrange(u:number, upright:boolean, short:number) {
    const {page, el} = this, kind = kindOf(page), tall = (part:HTMLElement) => part.hidden ? 0 : part.offsetHeight / u
    // A title that is longer than the land is wide is set smaller, once.
    let size = kind === 'pause' ? 150 : page.title.length > 13 ? 60 : 86
    el.style.setProperty('--title', String(size))
    const wide = this.title.offsetWidth / u, room = upright ? 520 : kind === 'pause' ? 560 : 610
    if (wide > room) el.style.setProperty('--title', String(size = Math.floor(size * room / wide)))
    el.style.setProperty('--title-y', String(kind === 'pause' ? Math.round(80 + (150 - size) * .4) : Math.round(66 + (86 - size) * .46)))
    this.lay = lay(page, {say:tall(this.about), notes:tall(this.notes), guide:tall(this.guide), text:tall(this.text)}, short)
    const at = (part:HTMLElement, y:number) => part.style.setProperty('--y', String(Math.round(y * 10) / 10))
    at(this.about, this.lay.say)
    at(this.notes, this.lay.notes)
    at(this.guide, this.lay.guide)
    at(this.text, this.lay.top)
    for (const [id, y] of this.lay.groupNotes) at(this.groups.get(id)!.note, y)
    const bed = {u, grow:growth[kind], two:kind === 'graphics', keys:kind === 'controls'}
    for (const [id, place] of this.lay.rows) this.rows.get(id)!.lay(place, bed)
    this.door = ((this.over.offsetTop || 40 * u) + (this.over.offsetHeight || 25 * u) / 2) / u
    this.list.style.setProperty('--top', String(this.lay.top - 14))
    if (this.up > this.lay.over) this.up = this.lay.over
    this.edge()
  }
  /** The way back is in hand. */
  mark(on:boolean) {
    this.back.classList.toggle('sl-lit', on)
    if (on && document.activeElement !== this.back) this.back.focus({preventScroll:true})
  }
  /** A list that is longer than its place is cut off above the keys. */
  edge() {
    this.list.classList.toggle('sl-long', this.lay.over > 0)
    this.list.classList.toggle('sl-more', this.up < this.lay.over)
  }
}

const lines = (el:HTMLElement, words:readonly string[] = []) => {
  el.hidden = !words.length
  if (el.childNodes.length !== words.length) el.replaceChildren(...words.map(() => make('p')))
  words.forEach((line, i) => say(el.childNodes[i] as HTMLElement, line))
}
/** Puts them in this order and leaves alone what stands right: a row that is moved in the page loses the focus. */
function order(host:HTMLElement, wanted:readonly HTMLElement[]) {
  if (host.childNodes.length === wanted.length && wanted.every((el, i) => host.childNodes[i] === el)) return
  host.append(...wanted)
}

type Touch = {point(id:string):void, choose(id:string, d:1|-1):void, nudge(id:string, d:1|-1):void, drag(id:string, share:number, done:boolean):void, back():void}

/** The land and its pages. It stands outside #ui, so nothing that is drawn there can take it away. */
export class View implements Sight {
  readonly el = make('section', 'shore')
  /** What the game shows on the sea for the row in hand. */
  onSea?:(sea:Sea|undefined) => void
  private readonly pages = make('div', 'sl-pages')
  private readonly foot = make('footer', 'sl-keys')
  private readonly news = make('p', 'sl-news')
  private readonly status = make('p', 'sl-status')
  private readonly markEl = make('i', 'sl-mark')
  private readonly plate = make('b', 'sl-plate')
  private readonly picture = make('img')
  private readonly marker:Mover
  private readonly footMover:Mover
  private readonly plateMover:Mover
  private readonly land:Mover
  private readonly views = new Map<string, PageView>()
  private now?:PageView
  private open = false
  /** A race or a mission stands behind the land and will go on: the land leaves with the sea, before that starts. */
  raced = false
  /** Pixels to a unit. */
  u = 1
  /** Held upright: the sea lies above and the land below. */
  tall = false
  /** A picture that is higher than the drawn land has it a little larger. */
  private stretch = 1
  /** Units: how much lower the window is than a page. The letters stay as large as they are and the list moves under the marker. */
  private short = 0
  private ebbing = false
  private moved = -Infinity
  /** A page on its way in, until the row in hand is known. */
  private entering?:{side:number, from?:number}
  /** One finger, or the mouse, has hold of an amount or of a list. The others do nothing meanwhile. */
  private grabbed?:{id:string, pointer:number, left:number, width:number, share:number}
  private pulled?:{pointer:number, y:number, up:number, far:boolean, at:number, speed:number}
  /** The list was pulled: the click that comes of it is none. */
  private dragged = false
  /** Whoever plays, on every page of a pause and not only on its first. */
  private people?:Page['seats']

  constructor(private readonly motion:Motion, after:Element) {
    const ground = make('div', 'sl-land'), stage = make('div', 'sl-stage')
    // It is on the screen in the same picture as the words, and not one later.
    this.picture.decoding = 'sync'
    this.picture.alt = ''
    ground.append(this.picture)
    for (const el of [ground, this.markEl, this.plate]) el.setAttribute('aria-hidden', 'true')
    this.el.id = 'shore'
    this.el.hidden = true
    this.status.setAttribute('role', 'status')
    stage.append(this.pages, this.markEl, this.plate, this.foot, this.news, this.status)
    this.el.append(ground, stage)
    // After #ui: the glass of a mission is drawn by rules that ask for #telemetry right before it.
    after.after(this.el)
    this.marker = new Mover(motion, this.markEl)
    this.plateMover = new Mover(motion, this.plate)
    this.land = new Mover(motion, ground)
    this.footMover = new Mover(motion, this.foot)
    this.fit()
    window.addEventListener('resize', () => this.fit())
    // The first page is laid out while its letters are still on their way, and they are not as wide as the ones that stood in.
    document.fonts?.addEventListener('loadingdone', () => this.again())
  }

  /** Fetches the land's picture and the letters, once. */
  warm() {
    if (this.picture.src) return
    this.picture.src = new URL('../art/shore/land.webp', import.meta.url).href
    void this.picture.decode?.().catch(() => {})
    for (const font of ['italic 600 32px "Shore Condensed"','italic 700 32px "Shore Condensed"','italic 800 32px "Shore Condensed"','600 21px "Shore Condensed"','500 29px Barlow','700 21px Barlow'])
      void document.fonts?.load(font, 'aðþ').catch(() => {})
  }

  private fit() {
    const w = innerWidth, h = innerHeight, {el} = this
    this.tall = w / h < .8
    this.u = Math.max(.5, this.tall ? Math.min(w / 640, h / 1385) : Math.min(w / 1920, h / 1080))
    this.stretch = this.tall ? 1 : Math.max(1, h / this.u / land.tall)
    this.short = Math.max(0, 1080 + (this.tall ? 316 : 0) - h / this.u)
    if (this.short < 13) this.short = 0
    el.style.setProperty('--u', this.u + 'px')
    el.style.setProperty('--oy', (this.tall ? 316 * this.u : this.short ? 0 : Math.round((h - 1080 * this.u) / 2)) + 'px')
    el.style.setProperty('--short', String(this.short))
    el.classList.toggle('sl-short', this.short > 0)
    el.style.setProperty('--stretch', String(this.stretch))
    el.classList.toggle('sl-tall', this.tall)
    el.classList.toggle('sl-small', this.u < .96)
    if (!this.open) this.land.put(this.away)
    if (this.again()) this.shore(0)
  }
  private again() {
    if (!this.now) return false
    this.now.arrange(this.u, this.tall, this.short)
    this.settle(this.now, true)
    this.point(this.now, true)
    return true
  }
  get isOpen() { return this.open }
  /** How far in from its edge the picture is covered by land at this moment, all the way along. */
  get clear() {
    const {u, land, tall} = this
    if (tall) return Math.max(0, innerHeight - 329 * u - land.at('y'))
    const half = innerHeight / u / 2, k = this.stretch
    let least = Infinity
    for (let y = -half; y <= half; y += 40) least = Math.min(least, k * coastAt(540 - this.short / 2 + y / k))
    return Math.max(0, (least - 2) * u + land.at('x'))
  }
  /** Each player's own colour. */
  get colours() { return seatColours.map((colour, i) => this.people?.[i]?.colour ?? colour) }
  /** The seats that wait for a controller: their pictures on the sea are dim. */
  get waits() { return this.now?.page.waits?.seats ?? [] }
  private get away() { return this.tall ? {x:0, y:1100 * this.u} : {x:-land.wide * this.stretch * this.u, y:0} }

  /** Where the coast stands: further out while a value is held. */
  private shore(ms:number) {
    const out = this.ebbing ? 1 : 0
    this.land.to(this.tall ? {x:0, y:out * 60 * this.u} : {x:-out * ebbWay * this.u, y:0}, {ms})
  }
  /** How far out a value may stand on this line of the page. */
  private edgeAt(y:number, held:boolean) {
    if (this.tall) return 600
    const k = this.stretch
    return k * coastAt(540 + (y - 540) / k) - (held ? ebbWay + 16 : 50)
  }

  page(page:Page, course:Course) {
    const {motion, u} = this, was = this.now
    if (page.seats || !this.open) this.people = page.seats
    let view = this.views.get(page.id)
    const made = !view
    if (!view) {
      this.views.set(page.id, view = new PageView(motion, page.id))
      this.pages.append(view.el)
    }
    const door = was?.lit === undefined ? undefined : was.lay.rows.get(was.lit), from = course === 'in' && door ? door.y + door.h / 2 - was!.up : undefined
    const fresh = view.tell(page)
    this.now = view
    say(this.status, page.status)
    say(this.news, page.news)
    this.news.hidden = !page.news
    this.foot.hidden = !!page.news
    if (!this.open) {
      this.warm()
      this.open = true
      this.el.hidden = false
      document.body.dataset.shore = 'open'
      // From just beside its place: the first picture already has the land under the words.
      this.land.put(this.tall ? {x:0, y:outside * u} : {x:-outside * u, y:0})
    }
    view.arrange(u, this.tall, this.short)
    if (view !== was) {
      const way = course === 'back' ? -1 : 1
      if (was) this.dismiss(was, -way)
      view.el.inert = false
      // Whoever turns back at once finds the page where it was on its way out. Once it cannot be read it comes in as a new one.
      const seen = !made && view.mover.at('opacity') > .3
      if (seen) {
        view.mover.to({x:0}, {ms:times.there, curve:'out'})
        view.mover.to({opacity:1}, {ms:times.there, curve:'even', wait:times.gone})
        for (const row of view.rows.values()) row.body.to({x:0, opacity:1}, {ms:times.there, curve:'even'})
      } else view.mover.put({x:0, opacity:1})
      this.entering = seen ? undefined : {side:way, from}
      this.moved = -Infinity
      this.shore(times.tide)
    } else for (const row of fresh) {
      row.body.put({opacity:0})
      row.body.to({opacity:1}, {ms:times.there, curve:'even'})
    }
  }

  private dismiss(view:PageView, way:number) {
    view.el.inert = true
    view.mover.to({opacity:0}, {ms:times.gone, curve:'even'})
    view.mover.to({x:way * side * this.u}, {ms:times.away, curve:'out', then:() => {
      if (this.now === view) return
      view.el.remove()
      this.views.delete(view.id)
    }})
  }

  at(id:string|undefined, actor:number) {
    const view = this.now
    if (!view) return
    const row = id === undefined ? undefined : view.rows.get(id), {entering, motion, people} = this, moved = view.lit !== id
    view.lit = id
    // Enter is only spoken of where it does what is said. The line keeps its room, so no row moves.
    view.about.classList.toggle('sl-elsewhere', !!view.page.waits && view.page.waits.go !== id)
    if (moved) view.loose = false
    this.el.style.setProperty('--hand', (people && (people[actor]?.colour ?? seatColours[actor])) ?? '')
    this.el.classList.toggle('sl-seated', !!people)
    say(this.plate, people ? 'P' + (actor + 1) : '')
    this.entering = undefined
    // While the marker runs nothing grows on its way past.
    const fast = !!entering || motion.now - this.moved < times.fast
    if (moved && !entering) this.moved = motion.now
    this.settle(view, fast)
    // Another row is in hand while the tide is still out: this one is read now, and that one steps back.
    if (moved && this.ebbing) for (const row of view.rows.values()) row.dim(true)
    this.point(view, fast)
    view.rig.at(id)
    view.mark(id === upId)
    if (entering) this.enter(view, entering)
    if (row && document.activeElement !== row.el) row.el.focus({preventScroll:true})
    if (!row && id !== upId && document.activeElement instanceof HTMLElement && !this.pages.contains(document.activeElement)) document.activeElement.blur()
  }

  /** The page comes in from the side it lies on. The row in hand stands there at once. */
  private enter(view:PageView, {side:way, from}:{side:number, from?:number}) {
    const {u} = this, x = way * side * u
    for (const [id, {body}] of view.rows) if (id === view.lit) body.put({x:0, opacity:1}); else bring(body)
    for (const part of view.around) bring(part)
    function bring(mover:Mover) {
      mover.put({x, opacity:0})
      mover.to({x:0}, {ms:times.way, curve:'out'})
      mover.to({opacity:1}, {ms:times.there, curve:'even', wait:times.gone})
    }
    // One page deeper the title rises a little, from the side of the door; it never comes near the first row.
    const title = view.titleMover, late = {ms:times.there, curve:'even', wait:times.gone} as const
    title.put(from === undefined ? {x, y:0, scale:1, opacity:0} : {x:0, y:Math.sign(from - 124) * 22 * u, scale:.94, opacity:0})
    title.to({x:0, y:0, scale:1}, {ms:times.title, curve:'out'})
    title.to({opacity:1}, late)
    // What stood where the marked row stands now is gone at once.
    const on = view.lit === undefined ? undefined : view.lay.rows.get(view.lit)
    if (on) for (const [id, old] of this.views) if (old !== view) for (const [row, {y, h}] of old.lay.rows)
      if (y - old.up < on.y - view.up + on.h - 4 && y - old.up + h > on.y - view.up + 4) this.views.get(id)!.rows.get(row)!.body.put({opacity:0})
  }

  /** Every name and value in its place: the one in hand grown, the others as they are. */
  private settle(view:PageView, atOnce:boolean) {
    for (const row of view.rows.values()) row.measure()
    for (const [id, row] of view.rows) this.rest(view, id, row, atOnce)
  }
  private rest(view:PageView, id:string, row:RowView, atOnce:boolean) {
    // Only the row in hand is read while the tide is out. The values of the others are not seen, and wait in their column.
    const {y, h} = view.lay.rows.get(id)!, on = id === view.lit, held = on && this.ebbing
    row.settle(on, this.edgeAt(y + h / 2 - view.up, held), held, atOnce)
  }

  /** The mark beside the row in hand, and a list that is too long moved so that the row is seen. */
  private point(view:PageView, atOnce:boolean) {
    const {over, top, floor} = view.lay, door = view.lit === upId, place = door ? {y:view.door - 13, h:26} : view.lit === undefined ? undefined : view.lay.rows.get(view.lit)
    this.markEl.hidden = !place
    this.plate.hidden = !place || !this.people
    if (!place) return
    const {y, h} = place, two = !door && kindOf(view.page) === 'graphics', was = view.up, air = 52
    // Under the last row stands what belongs to the whole list: whoever goes there reads it to its end.
    const least = isLast(view.page, view.lit) ? over : y + h + air - floor
    if (!door && !view.loose) view.up = Math.max(0, Math.min(over, y - air - top, Math.max(least, was)))
    if (view.up !== was || atOnce) this.roll(view, atOnce && view.up === was)
    const middle = {y:((two ? y + 40 : y + h / 2) - (door ? 0 : view.up)) * this.u}
    // A row that was pulled out of sight has no mark in the air.
    if (!door && view.loose && (middle.y < (top - 14) * this.u || middle.y > (floor + 4) * this.u)) this.markEl.hidden = this.plate.hidden = true
    this.markEl.style.setProperty('--tall', String(two ? 74 : Math.min(34, h - 6)))
    const way = {ms:atOnce ? 0 : view.up === was ? times.mark : times.scroll, curve:'out'} as const
    this.marker.to(middle, way)
    this.plateMover.to(middle, way)
  }
  /** The wheel or a finger moves a long list: the marker stays beside its row and no value changes. */
  private pull(to:number, ms:number) {
    const view = this.now
    if (!view?.lay.over) return
    view.loose = true
    view.up = Math.max(0, Math.min(view.lay.over, to))
    view.edge()
    view.scroller.to({y:-view.up * this.u}, {ms, curve:'out'})
    this.point(view, false)
    const row = view.lit === undefined || view.lit === upId ? undefined : view.lay.rows.get(view.lit)
    if (row) for (const mover of [this.marker, this.plateMover]) mover.to({y:mover.goal('y')}, {ms, curve:'out'})
  }
  private roll(view:PageView, atOnce = false) {
    view.edge()
    view.scroller.to({y:-view.up * this.u}, {ms:atOnce ? 0 : times.scroll, curve:'out'})
  }

  pour(id:string, share:number, words:string) {
    const view = this.now, row = view?.rows.get(id)
    if (!view || !row) return
    row.pour(share, words)
    this.rest(view, id, row, false)
  }

  ebb(on:boolean) {
    this.ebbing = on
    this.el.classList.toggle('sl-ebb', on)
    const view = this.now
    if (!this.open || !view) return
    this.shore(times.tide)
    for (const [id, row] of view.rows) {
      row.dim(on)
      if (id === view.lit) this.rest(view, id, row, false)
    }
    const [over, ...rest] = [...view.around, this.footMover], way = {ms:160, curve:'even'} as const
    for (const mover of [over, view.titleMover]) mover.to({opacity:on ? .55 : 1}, way)
    for (const mover of rest) mover.to({opacity:on ? 0 : 1}, way)
  }

  refuse(id:string, d:number) {
    const row = this.now && rowOf(this.now.page, id)
    this.now?.rows.get(id)?.refuse(d)
    if (row?.locked) say(this.status, row.name + ' · ' + row.locked)
  }

  sea(sea:Sea|undefined) {
    this.el.dataset.sea = sea?.show ?? ''
    this.onSea?.(sea)
  }

  live(live:Live|undefined) { if (live) this.now?.rig.live(live) }

  keys(words:readonly KeyWord[]) {
    this.foot.replaceChildren(...words.map(({key, word, idle}) => {
      const line = make('span', idle ? 'sl-off' : ''), name = make('kbd', '', key)
      if (['×','○','□','△'].includes(key)) name.dataset.glyph = 'true'
      line.append(name, word)
      return line
    }))
  }

  read(d:1|-1) {
    const view = this.now
    if (!view) return false
    const to = Math.max(0, Math.min(view.lay.over, view.up + d * 220))
    if (to === view.up) return false
    view.up = to
    this.roll(view)
    return true
  }

  reveal() {
    const view = this.now
    if (!view?.loose || !this.markEl.hidden) return false
    view.loose = false
    this.point(view, false)
    return true
  }

  legible(id:string) { return (this.now?.rows.get(id)?.body.at('opacity') ?? 1) > .9 }

  drop() { this.grabbed = undefined }

  frame(now:number) { this.motion.tick(now) }

  close() {
    this.ebbing = false
    this.open = false
    this.grabbed = this.pulled = this.people = undefined
    delete document.body.dataset.shore
    const {activeElement} = document
    if (activeElement instanceof HTMLElement && this.el.contains(activeElement)) activeElement.blur()
    if (this.now) { const view = this.now;this.now = undefined;this.dismiss(view, -1) }
    this.markEl.hidden = this.plate.hidden = this.news.hidden = true
    this.footMover.put({opacity:1})
    this.foot.replaceChildren()
    say(this.status)
    this.land.to(this.away, {ms:this.raced ? go : 420, curve:this.raced ? 'glide' : 'out', then:() => { if (!this.open) this.el.hidden = true }})
  }

  /** The mouse and the finger. */
  listen(touch:Touch) {
    const {pages} = this
    const rowAt = (e:Event) => (e.target as Element).closest('[data-back]') ? upId : (e.target as Element).closest<HTMLElement>('[data-row]')?.dataset.row
    pages.addEventListener('pointermove', e => {
      if (this.grabbed) { this.slide(touch, e, false);return }
      if (this.pulled) { this.follow(e);return }
      // A row that comes under a mouse that lies still is not chosen by it.
      const id = e.pointerType === 'mouse' && (e.movementX || e.movementY) ? rowAt(e) : undefined
      if (id) touch.point(id)
    })
    pages.addEventListener('focusin', e => { const id = rowAt(e);if (id) touch.point(id) })
    pages.addEventListener('wheel', e => { if (this.now) this.pull(this.now.up + e.deltaY * (e.deltaMode ? 40 : 1 / this.u), 90) }, {passive:true})
    pages.addEventListener('pointerdown', e => {
      if (this.grabbed || this.pulled) return
      this.dragged = false
      const bar = (e.target as Element).closest<HTMLElement>('.sl-bar'), id = rowAt(e)
      // The browser's own drag and its text marking would take the finger away.
      if (!(e.target as Element).closest('button')) e.preventDefault()
      if (e.button) return
      if (!bar || !id) {
        if (e.pointerType !== 'mouse' && this.now?.lay.over) this.pulled = {pointer:e.pointerId, y:e.clientY, up:this.now.up, far:false, at:e.timeStamp, speed:0}
        return
      }
      const {left, width} = bar.getBoundingClientRect()
      this.grabbed = {id, pointer:e.pointerId, left, width, share:0}
      pages.setPointerCapture(e.pointerId)
      this.slide(touch, e, false)
    })
    pages.addEventListener('pointerup', e => {
      if (this.grabbed) this.slide(touch, e, true)
      else if (this.pulled?.pointer === e.pointerId) {
        const {far, speed} = this.pulled
        this.pulled = undefined
        // It runs on a little, as far as it was pushed.
        if (far && this.now && Math.abs(speed) > .2) this.pull(this.now.up + speed * 220, 420)
      }
    })
    // Whatever takes the finger away takes nothing back: the amount stays where it was seen last.
    const lost = (e:PointerEvent) => {
      if (this.pulled?.pointer === e.pointerId) this.pulled = undefined
      if (this.grabbed?.pointer !== e.pointerId) return
      const {id, share} = this.grabbed
      this.grabbed = undefined
      touch.drag(id, share, true)
    }
    pages.addEventListener('pointercancel', lost)
    pages.addEventListener('lostpointercapture', lost)
    pages.addEventListener('click', e => {
      if (this.dragged) { this.dragged = false;return }
      const at = e.target as Element, id = rowAt(e), step = at.closest<HTMLElement>('.sl-step')?.dataset.d
      if (at.closest('[data-back]')) touch.back()
      else if (!id || at.closest('.sl-bar')) return
      else if (step) touch.nudge(id, step === '-1' ? -1 : 1)
      // On the name of a volume there is nothing to press: it has its line and its arrows.
      else if (this.now && rowOf(this.now.page, id)?.kind === 'amount') touch.point(id)
      else touch.choose(id, 1)
    })
  }
  private slide(touch:Touch, e:PointerEvent, done:boolean) {
    const {grabbed} = this
    if (grabbed?.pointer !== e.pointerId) return
    grabbed.share = (e.clientX - grabbed.left) / grabbed.width
    if (done) this.grabbed = undefined
    touch.drag(grabbed.id, grabbed.share, done)
  }
  /** A finger on a long list, once it has clearly gone somewhere. */
  private follow(e:PointerEvent) {
    const {pulled} = this, {pointer, y, up} = pulled!, way = (y - e.clientY) / this.u
    if (pointer !== e.pointerId || !this.now) return
    if (!pulled!.far) {
      if (Math.abs(y - e.clientY) < 8) return
      pulled!.far = this.dragged = true
      this.pages.setPointerCapture(pointer)
    }
    const was = this.now.up, ms = e.timeStamp - pulled!.at
    this.pull(up + way, 0)
    if (ms > 0) Object.assign(pulled!, {at:e.timeStamp, speed:(this.now.up - was) / ms})
  }
}
