import type { MenuHand, Nav } from '../input'
import { Glide, Hands, type Press } from './hands'
import { rowOf, rowsOf, turns, upId, type KeyWord, type Live, type Page, type Room, type Row, type Sea } from './page'
import { firstOf, walk } from './walk'
import { percent } from './pages'

/** What the shoreline asks of the game. */
export interface Host {
  hands():readonly MenuHand[]
  /** Does what the row says. The game tells the page again when something on it has changed. */
  act(id:string, d:1|-1):void
  back():void
  /** An amount on its way under a held key or a finger. settled: it has come to rest and is saved. */
  pour(id:string, share:number, settled:boolean):void
  /** It has come to rest on a page that stays, which now says something else. */
  told(id:string):void
  /** Whose hand this is, counted from 0, when several people sit at the screen. False: this press has taken a seat, or is nobody's, and does nothing here. */
  seat(hand:MenuHand, nav:Nav):number|undefined|false
  cue(what:'move'|'refuse'|'in'|'back'):void
  /** The keys of whoever chose last, for the line at the foot. */
  keys(row:Row|undefined):readonly KeyWord[]
}

/** What is drawn. here: the same page with other words. in: one deeper. back: one up again. */
export type Course = 'here'|'in'|'back'
export interface Sight {
  page(page:Page, course:Course):void
  /** Where the focus is, and whose it is. */
  at(id:string|undefined, actor:number):void
  pour(id:string, share:number, words:string):void
  /** A value is held: the tide goes out and the sea is wider. */
  ebb(on:boolean):void
  /** It does not go that way. */
  refuse(id:string, d:number):void
  sea(sea:Sea|undefined):void
  live(live:Live|undefined):void
  keys(words:readonly KeyWord[]):void
  /** Reads on in a page of text. False when the page has nowhere to go. */
  read(d:1|-1):boolean
  /** The marked row was scrolled out of sight. It is brought back, and there was something to bring. */
  reveal():boolean
  /** This row has come in and could be read in the last picture. */
  legible(id:string):boolean
  /** The finger has nothing in hand any more. */
  drop():void
  frame(now:number):void
  close():void
}

/** The sea follows a focus that has rested this long, and the tide comes in again this long after a value was let go. */
export const seaRest = 150, ebbRest = 300
/** No picture is that long in coming. After more than this nobody knows how long a key was held. */
const lapse = 500

type Pour = {glide:Glide, id:string, nav:'left'|'right', shown:number}

/** The menu that is the land: one page at a time, everybody's hands on it, and what they do sent to the game. */
export class Shore {
  open = false
  page?:Page
  focus?:string
  /** Who pressed last. The marker has this one's colour. */
  actor = 0
  private room?:Room
  private now = 0
  private readonly hands = new Hands()
  private seats:readonly MenuHand[] = []
  private readonly pours = new Map<string, Pour>()
  private rested = 0
  private seaTold = true
  private turned = -Infinity
  private out = false
  /** The amount that a finger or the mouse has hold of, and where it was last. */
  private dragged?:{id:string, share:number}
  /** Where the marker was in the last picture: only that has been seen, and only that can have been meant. */
  private seen?:string
  /** How many things have been done. */
  private done = 0
  /** How often a row was brought back into the picture. That too is all that is done in one. */
  private brought = 0
  /** The page goes on after what is settled now. */
  private stays = true
  private lastKeys = ''

  constructor(private readonly host:Host, private readonly sight:Sight) {}

  /** Opens a page, or tells the open one again. A room is asked for its page here and once a frame. */
  show(what:Page|Room, active?:string, back = false) {
    const room = 'page' in what ? what : undefined
    if (this.room !== room) this.room?.dispose()
    this.room = room
    this.tell(room ? room.page() : what as Page, room?.focus ?? active, back)
    if (room) room.focus = undefined
  }

  /** The room has something new to say. */
  again(back = false) {
    const {room} = this
    if (!room || !this.open) return
    this.tell(room.page(), room.focus, back)
    room.focus = undefined
  }

  private tell(page:Page, active:string|undefined, back:boolean) {
    const same = this.open && this.page?.id === page.id
    if (!same) {
      this.settle(false)
      this.hands.still(this.open ? 'held' : 'all')
      if (!this.open) this.actor = 0
      this.turned = -Infinity
    }
    const old = this.focus
    this.page = page
    this.open = true
    this.focus = firstOf(page, active || (same ? old : undefined))
    this.sight.page(page, same ? 'here' : back ? 'back' : 'in')
    this.sight.at(this.focus, this.actor)
    if (same && this.focus === old) { if (this.seaTold) this.sight.sea(this.row?.sea) }
    else {
      this.rested = this.now
      this.seaTold = false
    }
    this.lastKeys = ''
  }

  /** The game shows something else. */
  leave() {
    if (!this.open) return
    this.settle(false)
    this.open = false
    this.room?.dispose()
    this.room = undefined
    this.page = this.focus = this.seen = undefined
    this.out = false
    this.sight.ebb(false)
    this.sight.close()
  }

  get row() { return this.page && rowOf(this.page, this.focus) }

  /** The window is put away. What runs comes to rest where it was seen last, and nothing that is held now is a wish. */
  rest() {
    if (!this.open) return
    this.settle()
    this.hands.still()
  }

  /**
   * Something has happened that comes before whatever is in hand here: a controller is lost. As when the menu shuts, what runs
   * is settled and saved once, where it was seen last, and every hand means nothing until it has let go. The page is told next.
   */
  halt() {
    if (!this.open) return
    this.settle(false)
    this.hands.still()
    this.turned = -Infinity
    if (this.out) this.sight.ebb(this.out = false)
  }

  frame(now:number) {
    if (now - this.now > lapse) this.settle()
    this.now = now
    if (this.open) {
      if (this.room?.frame?.()) this.again()
      this.seats = this.host.hands()
      const {page, seen, done, brought} = this
      for (const press of this.hands.read(now, this.seats)) {
        // One thing is done for each picture, and only to what stood under the marker in it: another hand may have moved it since.
        if (this.brought !== brought && (press.nav === 'confirm' || press.nav === 'left' || press.nav === 'right')) continue
        if (press.nav === 'confirm' && (this.focus !== seen || this.done !== done)) continue
        if ((press.nav === 'left' || press.nav === 'right') && this.done !== done && this.row?.kind !== 'amount') continue
        this.press(press)
        // What else was pressed in this moment was meant for the page that is gone.
        if (!this.open || this.page?.id !== page?.id) break
      }
      if (this.open) this.flow(now)
    }
    if (this.open) {
      if (!this.seaTold && now - this.rested >= seaRest) {
        this.seaTold = true
        this.sight.sea(this.row?.sea)
      }
      const held = !!this.dragged || this.pours.size > 0 || now - this.turned < ebbRest
      if (held !== this.out) this.sight.ebb(this.out = held)
      this.sight.live(this.room?.live?.())
      const words = this.host.keys(this.row), told = JSON.stringify(words)
      if (told !== this.lastKeys) { this.lastKeys = told;this.sight.keys(words) }
    }
    this.seen = this.focus
    this.sight.frame(now)
  }

  private press({nav, hand, again}:Press) {
    const by = this.seats.find(h => h.id === hand), seat = by && this.host.seat(by, nav)
    if (seat === false) return
    if (seat !== undefined && seat !== this.actor) {
      this.actor = seat
      this.sight.at(this.focus, seat)
    }
    // Nobody changes or chooses a row that is not in the picture: the first press only shows it.
    if ((nav === 'left' || nav === 'right' || nav === 'confirm') && this.sight.reveal()) {
      this.brought++
      this.hands.still('held')
      this.host.cue('move')
      return
    }
    switch (nav) {
      case 'up': case 'down': case 'left': case 'right': this.steer(nav, hand, again);return
      case 'confirm': if (this.focus === upId) this.back(); else if (this.focus) this.choose(this.focus, 1);return
      case 'back': case 'pause': this.back()
    }
  }

  back() {
    this.settle()
    if (this.room?.back()) {
      this.host.cue('back')
      this.again(true)
    } else this.host.back()
  }

  private steer(way:'up'|'down'|'left'|'right', hand:string, again:boolean) {
    const {page, row} = this, d = way === 'down' || way === 'right' ? 1 : -1
    if (!page) return
    if (row && (way === 'left' || way === 'right')) {
      if (turns(row)) this.turn(row, d, hand, way, again)
      else if (row.kind === 'page' && d > 0 && !again) this.choose(row.id, 1)
      return
    }
    const to = walk(page, this.focus, d)
    if (to === undefined) { if (this.sight.read(d)) this.host.cue('move') }
    else if (to !== this.focus) this.move(to)
  }

  private move(to:string) {
    for (const pour of this.pours.values()) pour.glide.release(this.now)
    this.focus = to
    this.rested = this.now
    this.seaTold = false
    this.sight.at(to, this.actor)
    this.host.cue('move')
  }

  /** The mouse is over this row. */
  point(id:string) {
    if (id === upId) { if (this.page?.up && this.focus !== upId) this.move(id);return }
    const row = this.page && rowOf(this.page, id)
    if (row && !row.idle && id !== this.focus) this.move(id)
  }

  /** Enter, a click, or a press on one side of a value. */
  choose(id:string, d:1|-1) {
    const row = this.page && rowOf(this.page, id)
    if (!row || row.idle) return
    if (id !== this.focus) this.move(id)
    if (row.locked) return this.refuse(id, 0)
    // An answer may throw something away. Before it could be read nobody can have meant it, neither with a key nor with the second of two clicks.
    if (this.page?.asks && !this.sight.legible(id)) return
    this.settle()
    if (row.also) this.do(row.also.id, d)
    else this.change(row, d)
  }

  /** The other thing a row can do, or its value one step on: for the mouse, which can point at either. */
  nudge(id:string, d:1|-1) {
    const row = this.page && rowOf(this.page, id)
    if (!row || row.idle) return
    if (id !== this.focus) this.move(id)
    if (row.locked) return this.refuse(id, d)
    this.settle()
    this.change(row, d)
  }

  private turn(row:Row, d:1|-1, hand:string, nav:'left'|'right', again:boolean) {
    if (row.locked) { if (!again) this.refuse(row.id, d);return }
    const own = this.pours.get(hand)
    if (row.kind === 'amount' && again) {
      if (own?.nav === nav && own.id === row.id) return
      this.settle()
      const from = row.level ?? 0
      this.pours.set(hand, {glide:new Glide(from, d, this.now), id:row.id, nav, shown:from})
      return
    }
    this.settle()
    if (again) this.turned = this.now
    this.change(row, d)
  }

  private change(row:Row, d:1|-1) {
    const now = row.kind === 'amount' && this.page && rowOf(this.page, row.id)
    // Full is full: the hand feels the end instead of hearing the same again.
    if (now && (d > 0 ? now.level! >= 1 : now.level! <= 0)) return this.refuse(row.id, d)
    this.do(row.id, d)
  }

  private do(id:string, d:1|-1) {
    this.done++
    if (this.room && (id.startsWith('io-') || id.startsWith('music-'))) {
      this.host.cue('in')
      this.room.act(id, d)
      this.again()
    } else this.host.act(id, d)
  }

  private refuse(id:string, d:number) {
    this.sight.refuse(id, d)
    this.host.cue('refuse')
  }

  // The amounts that are running, by the time and not by the picture.
  private flow(now:number) {
    for (const [hand, pour] of this.pours) {
      if (!this.hands.holds(hand, pour.nav)) pour.glide.release(now)
      if (pour.glide.over(now)) this.finish(hand, pour)
      else {
        const share = pour.glide.at(now)
        if (share !== pour.shown) this.pour(pour.id, pour.shown = share, false)
      }
    }
  }
  private finish(hand:string, pour:Pour) {
    this.pours.delete(hand)
    this.turned = this.now
    this.pour(pour.id, pour.glide.rest, true)
  }
  /** Whatever is running or in a finger's hold comes to rest at once. stays: on the page that it stands on. */
  private settle(stays = true) {
    this.stays = stays
    for (const [hand, pour] of [...this.pours]) {
      pour.glide.release(this.now)
      this.finish(hand, pour)
    }
    const {dragged} = this
    if (dragged) {
      this.dragged = undefined
      this.sight.drop()
      this.turned = this.now
      this.pour(dragged.id, Math.round(dragged.share * 20) / 20, true)
    }
    this.stays = true
  }
  private pour(id:string, share:number, settled:boolean) {
    this.sight.pour(id, share, percent(share))
    this.host.pour(id, share, settled)
    if (settled && this.stays) this.host.told(id)
  }

  /** A finger or the mouse on the bar of an amount. */
  drag(id:string, share:number, done:boolean) {
    const row = this.page && rowOf(this.page, id)
    if (row?.kind !== 'amount' || row.locked) return
    if (id !== this.focus) this.move(id)
    if (this.dragged?.id !== id) this.settle()
    this.dragged = {id, share:Math.min(1, Math.max(0, share))}
    if (done) this.settle()
    else this.pour(id, this.dragged.share, false)
  }

  /** Nothing is asked of the page that it does not have. For the checks. */
  get ids() { return this.page ? rowsOf(this.page).map(r => r.id) : [] }
}
