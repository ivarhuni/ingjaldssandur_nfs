import { leans, type Inputs, type MenuHand, type Nav } from '../input'
import * as S from './seats'

// The seat table and the real things in people's hands. The game asks it once a frame who has come and gone, the menu asks it
// whose press this is, and whoever drives (src/story-controls.ts, src/seats-many.ts) reads the stations and picks nobody itself.

type Device = Inputs['devices'][number]
type Ref = Pick<Device, 'key'|'slot'>
/** A station as the drivers name it. One that nobody holds is a controller that is not there. */
export type Held = 'wasd'|'arrows'|'keyboard'|Ref
const nobody:Ref = {key:'', slot:''}
const idOf = ({key, slot}:Ref) => slot + ' ' + key
const directions:readonly Nav[] = ['up','down','left','right']
const down = .55, up = .35
/** The button in the middle of a controller, when nobody has given it away. */
const middle = 9

export type Moment = Omit<S.Place, 'capacity'> & {
  /** How many this is for: one where nobody plays along, whoever else has sat down. */
  capacity:1|2|4
  /** A pause is open: here a hand may change. On the road nobody's keys are taken from them. */
  paused:boolean
}

export class Seating {
  readonly table = S.create()
  private readonly refs = new Map<string, Ref>()
  /** These have just taken a seat. The rest of that press means nothing, until everything on them has been let go. */
  private readonly spent = new Set<string>()
  private at:Moment = {capacity:2, racing:false, shown:false, paused:false}

  /** gate: the page of the menu shows seats, so a controller that nobody has must sit down before it counts. */
  constructor(private readonly input:Pick<Inputs,'devices'|'device'|'assignments'|'canSplitJoyCons'>, private readonly gate:boolean, private readonly tell:(turn:S.Turn) => void = () => {}) {}

  /** Two or more people in what is shown or played now. */
  get many() { return S.count(this.table, this.at.capacity) > 1 }
  get count() { return S.count(this.table, this.at.capacity) }
  get shared() { return S.shared(this.table) }
  /** The seats that wait for a controller. */
  get waiting() { return S.lostSeats(this.table).map(s => s.i).filter(i => i < this.at.capacity) }
  /** What the pure table is told: there it is two or four. */
  private get place():S.Place { return {...this.at, capacity:this.at.capacity === 4 ? 4 : 2} }
  get canKeys() { return S.canKeys(this.table) }
  device(i:number) {
    const it = S.device(this.table, i)
    return it.kind === 'pad' ? {...it, label:this.pads().find(d => idOf(d) === it.pad)?.label ?? ''} : it
  }
  /** The controller in this seat. */
  pad(i:number) {
    const id = S.padOf(this.table.seats[i].st)
    return id === undefined ? undefined : this.pads().find(d => idOf(d) === id)
  }

  /** Once a frame, after the input was read and before anybody's press is. */
  frame(at:Moment) {
    this.at = at
    const {table, spent} = this, pads = this.pads(), here = new Set(pads.map(idOf)), waited = this.waiting.length
    // Both Joy-Cons are still here and only another half of them is used: that is no loss. The seat goes with them.
    const joy = this.input.canSplitJoyCons && pads.find(d => d.joy)
    if (joy) for (const [id, ref] of [...this.refs]) if (ref.slot === joy.slot && !here.has(id)) {
      S.rename(table, id, idOf(joy))
      this.refs.delete(id)
      this.refs.set(idOf(joy), {key:joy.key, slot:joy.slot})
      if (spent.delete(id)) spent.add(idOf(joy))
    }
    for (const id of [...table.pads.keys()] as string[]) if (!here.has(id)) {
      spent.delete(id)
      this.happens(S.disconnect(table, id, at.racing && (S.seatOfPad(table, id)?.i ?? 0) < at.capacity))
      this.refs.delete(id)
    }
    for (const pad of pads) {
      const id = idOf(pad)
      if (!table.pads.has(id)) { S.connect(table, id);this.refs.set(id, {key:pad.key, slot:pad.slot}) }
      const still = pad.buttons.every(b => b < up)
      // Whoever holds something on the road, or when a controller is lost, did not mean the seat that waits now.
      if (!still && !S.seatOfPad(table, id) && (at.racing && !at.paused || this.waiting.length > waited)) S.disarm(table, id)
      // A stick that leans would steer off the road at once: such a pad has not come to rest.
      if (still) { spent.delete(id);if (!leans(pad)) S.rest(table, id);else if (at.racing && !S.seatOfPad(table, id)) S.disarm(table, id) }
      // Any button takes a seat, also one that means nothing in a menu.
      else if (this.gate || at.racing) this.sits(pad, id)
    }
    // Alone every hand drives. The seat follows the one that does, so that it is known what has been lost.
    if (at.racing && !at.paused && S.count(table) === 1 && !this.waiting.length) this.follow()
  }
  private pads() { return this.input.devices.filter(d => d.standard) }

  private sits(pad:Device, id:string) {
    const {table, at, spent} = this
    if (spent.has(id) || S.seatOfPad(table, id) || at.racing && !at.paused || !this.many && at.racing && !this.waiting.length) return
    const key = this.input.assignments('controller', pad).pause?.index ?? middle
    const pressed = pad.buttons.findIndex(b => b >= down)
    if (pressed < 0) return
    const cmd = pressed === key ? 'menu' : 'ok'
    // This one steers for player one: its press goes the ordinary way.
    if (cmd === 'ok' && !at.racing && S.steersAlone(table, id)) return
    this.take(S.press(table, {dev:'pad', pad:id, cmd}, this.place), id)
  }
  private take(turn:S.Turn|undefined, id?:string) {
    if (turn && turn.type !== 'cmd' && id) this.spent.add(id)
    this.happens(turn)
  }
  private happens(turn:S.Turn|undefined) { if (turn && turn.type !== 'cmd') this.tell(turn) }
  private follow() {
    const {input, table} = this, [one] = table.seats
    if (input.device === 'Keyboard') one.st = 'kb'
    else {
      const pad = this.pads().find(d => d.label === input.device)
      if (pad) one.st = {pad:idOf(pad)}
    }
  }

  /**
   * Whose press this is. Undefined: whoever is alone. False: it is used up, or nobody's, and does nothing on the page.
   * goes: whether the race goes on when the row in hand is chosen, and whether it does with Back.
   */
  press(hand:MenuHand, nav:Nav, goes:{row?:boolean, back?:boolean} = {}):number|undefined|false {
    const {table, at} = this, waits = this.waiting.length > 0
    const on = !!goes.row && nav === 'confirm', off = !!goes.back && (nav === 'back' || nav === 'pause')
    if (!hand.pad) {
      // Player one's half has the space bar and Esc, the other one Enter and Backspace.
      const side:S.Side = hand.id === 'wasd' || hand.id === 'keys' && nav === 'pause' ? 'wasd' : 'arrows'
      if (waits && at.racing && off) return this.nudge()
      return this.answer(S.press(table, {dev:'kb', side, cmd:waits && nav === 'confirm' && !on ? 'other' : command(nav)}, this.place))
    }
    const id = idOf(hand.pad)
    // A wheel and its pedals sit nowhere: they are player one's, alone.
    if (!table.pads.has(id)) return this.many ? 0 : undefined
    if (this.spent.has(id)) return false
    if (!S.seatOfPad(table, id)) {
      if (!this.many && !waits && (!this.gate || at.racing)) {
        table.seats[0].st = {pad:id}
        return undefined
      }
      // A stick that leans sits nowhere, and a button has been heard already (sits).
      if (!S.steersAlone(table, id) || waits) return false
    } else if (waits && at.racing && (on || off)) return this.nudge()
    // Whoever is alone and has the seats before them gives the second one away with the button in the middle.
    const cmd = nav === 'pause' && at.racing ? 'other' : command(nav)
    return this.answer(S.press(table, {dev:'pad', pad:id, cmd}, this.place), id)
  }
  /** Nobody drives on for whoever has nothing to drive with. */
  private nudge():false {
    this.tell({type:'nudge', seat:this.waiting[0]})
    return false
  }
  private answer(turn:S.Turn|undefined, id?:string) {
    if (!turn) return false
    if (turn.type === 'cmd') {
      const {capacity, racing} = this.at
      // Seats that are not drawn here press nothing, but for a race for one: there every hand is player one's.
      return turn.seat >= capacity && !racing ? false : this.many ? turn.seat : undefined
    }
    this.take(turn, id)
    return false
  }

  /** The keys 2 and 1, and the mouse on an empty seat. */
  key(which:'two'|'one') { this.happens(S.press(this.table, {dev:'kb', side:'wasd', cmd:which}, this.place)) }
  click(i:number) { if (this.at.shown) this.happens(S.click(this.table, i)) }
  /** Back on this seat's hand, where it means getting up. */
  up(i:number) { this.happens(S.leave(this.table, i)) }

  /** Somebody has read what is said there and chose it: whoever waits gets the keyboard, or a half of it. True when nobody waits any more. Nothing else gives a car to the keyboard. */
  takeKeys() { return !this.waiting.length || S.toKeys(this.table) }
  /** The road is behind them. evening: whoever sat down stays there until they get up. */
  home(evening:boolean) {
    S.settle(this.table)
    S.clearGuests(this.table)
    if (!evening) S.leave(this.table, 1)
  }
  /** Another window: what is held when it comes back takes no seat. */
  away() { S.disarm(this.table) }

  /** What the seats are driven with, the first most of them. Undefined when nobody has sat down beside player one. */
  stations(most:number):readonly (Held|undefined)[]|undefined {
    if (S.count(this.table, most) < 2) return
    return this.table.seats.slice(0, most).map((s, i) => {
      if (!s.joined) return
      const it = S.device(this.table, i)
      return it.kind === 'kb' ? 'keyboard' : it.kind === 'pad' ? this.refs.get(String(it.pad)) ?? nobody : it.kind === 'lost' ? nobody : it.kind
    })
  }
  /** They were chosen elsewhere: from here on they are kept. */
  hold(stations:readonly (Held|undefined)[]) {
    const {table} = this
    if (!stations[0]) return
    for (const seat of table.seats) {
      const it = stations[seat.i], pad = typeof it === 'object' ? idOf(it) : undefined
      if (pad && !table.pads.has(pad)) { S.connect(table, pad);this.refs.set(pad, it as Ref) }
      Object.assign(seat, {joined:!!it, st:!it ? undefined : pad ? {pad} : 'kb', lost:false, side:it === 'wasd' || it === 'arrows' ? it : undefined})
    }
    table.spare = undefined
  }
}

const command = (nav:Nav):S.Command => nav === 'confirm' ? 'ok' : nav === 'back' ? 'back' : nav === 'pause' ? 'menu'
  : directions.includes(nav) ? nav as 'up' : 'other'

/** What the drivers ask of it. */
export type Places = Pick<Seating, 'stations'|'hold'>
