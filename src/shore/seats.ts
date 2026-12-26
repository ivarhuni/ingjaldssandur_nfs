// The seat table: who sits where, and which one station drives which seat. Pure: no page, no clock, no gamepad.
// It is made by the menu and kept for the whole evening. The race, the adventure and Karmageddon read it
// (src/shore/seating.ts), so that nobody changes place between the menu and the road.

/** What names a controller here: whoever plugs it in decides, and it only has to stay the same. */
export type Pad = string|number
/** One station for one seat: the keyboard (or a half of it), a controller, or nothing while a lost one is waited for. */
export type Station = 'kb'|{pad:Pad}|undefined
/** side: the half of the keyboard that this one took for themselves (Karmageddon). Without it the lower seat has W A S D. */
export type Seat = {readonly i:number, joined:boolean, st:Station, lost:boolean, side?:Side}
export type Table = {
  readonly seats:readonly [Seat, Seat, Seat, Seat]
  /** armed: every button has been let go since it came. A held one takes no seat. */
  readonly pads:Map<Pad, {armed:boolean}>
  /** The other thing that player one, alone, has steered with. It stays theirs until a second one sits. */
  spare:Station
}
export type Side = 'wasd'|'arrows'
/** two, one: the keys 2 and 1. menu: the button in the middle of a controller. */
export type Command = 'up'|'down'|'left'|'right'|'ok'|'back'|'menu'|'two'|'one'|'other'
export type Hand = {dev:'kb', side:Side, cmd:Command}|{dev:'pad', pad:Pad, cmd:Command}
export type Place = {
  /** Four where Karmageddon is in focus or played, two everywhere else. */
  capacity:2|4
  /** Somebody drives, or stands in a pause. */
  racing:boolean
  /** The page shows the seats. Where nobody sees them nobody sits down. */
  shown:boolean
}
/** cmd: go on and do it, for this seat. took: a seat that had nobody's hand has one again. nudge: this seat is taken already. */
export type Turn = {type:'cmd', seat:number, cmd:Command}|{type:'join'|'leave'|'took'|'nudge'|'lost', seat:number}

const seat = (i:number):Seat => ({i, joined:!i, st:i ? undefined : 'kb', lost:false})
export const create = ():Table => ({seats:[seat(0), seat(1), seat(2), seat(3)], pads:new Map(), spare:undefined})

export const padOf = (st:Station) => typeof st === 'object' ? st.pad : undefined
const sat = (t:Table, most = 4) => t.seats.slice(0, most).filter(s => s.joined)
export const count = (t:Table, most = 4) => sat(t, most).length
const alone = (t:Table) => count(t) === 1
export const onKeys = (t:Table) => sat(t).filter(s => s.st === 'kb')
/** Two people at one keyboard. */
export const shared = (t:Table) => onKeys(t).length > 1
export const seatOfPad = (t:Table, pad:Pad) => sat(t).find(s => padOf(s.st) === pad)
export const freePads = (t:Table) => [...t.pads.keys()].filter(pad => !seatOfPad(t, pad))
export const lostSeats = (t:Table) => sat(t).filter(s => s.lost)
/** One keyboard for two: whoever took a half keeps it. Nobody did: W A S D is the lower seat's, the arrows are the other one's. */
function halves(t:Table):Readonly<Record<Side, Seat|undefined>> {
  const [one, two] = onKeys(t), turned = one?.side !== two?.side && (one?.side === 'arrows' || two?.side === 'wasd')
  return turned ? {wasd:two, arrows:one} : {wasd:one, arrows:two}
}
export const seatOfKeys = (t:Table, side:Side) => (shared(t) ? halves(t)[side] : onKeys(t)[0])?.i ?? 0
/** Two sit down at the keyboard anew: nobody has chosen a half. */
const mix = (t:Table) => { for (const at of t.seats) at.side = undefined }

/** A keyboard has two halves. When players one or two need one and there is none, the last guest who has one gets up. */
function room(t:Table) {
  const keys = onKeys(t)
  if (keys.length > 1) leave(t, keys.at(-1)!.i)
}

export function join(t:Table, i:number, st:Station):Turn|undefined {
  const at = t.seats[i]
  if (at.joined) return
  if (st === 'kb') { room(t);mix(t) }
  Object.assign(at, {joined:true, st, lost:false, side:undefined})
  t.spare = undefined
  return {type:'join', seat:i}
}
/** Player one never leaves. */
export function leave(t:Table, i:number):Turn|undefined {
  const at = t.seats[i]
  if (!i || !at.joined) return
  Object.assign(at, {joined:false, st:undefined, lost:false, side:undefined})
  return {type:'leave', seat:i}
}
/** Seats three and four live on the row of Karmageddon. Whoever leaves its page empties them. */
export function clearGuests(t:Table) {
  const gone = [leave(t, 2), leave(t, 3)]
  return gone.some(Boolean)
}
function give(at:Seat, st:Station):Turn {
  Object.assign(at, {st, lost:false, side:undefined})
  return {type:'took', seat:at.i}
}

export function connect(t:Table, pad:Pad) { if (!t.pads.has(pad)) t.pads.set(pad, {armed:false}) }
/** The same controller under another name: whoever has it keeps it. */
export function rename(t:Table, from:Pad, to:Pad) {
  const pad = t.pads.get(from)
  if (!pad || t.pads.has(to)) return
  t.pads.delete(from)
  t.pads.set(to, pad)
  for (const at of t.seats) if (padOf(at.st) === from) at.st = {pad:to}
  if (padOf(t.spare) === from) t.spare = {pad:to}
}
/** Every button of it is up. */
export function rest(t:Table, pad:Pad) {
  const p = t.pads.get(pad)
  if (p) p.armed = true
}
/** Whatever is held on it, or on any of them, was meant for something else: it takes no seat before it was let go. */
export function disarm(t:Table, pad?:Pad) { for (const [id, p] of t.pads) if (pad === undefined || id === pad) p.armed = false }
/** On the road every seat waits for its controller, player one's too. At the menu player one goes on with the keys, and any other seat is empty. */
export function disconnect(t:Table, pad:Pad, racing:boolean):Turn|undefined {
  t.pads.delete(pad)
  if (padOf(t.spare) === pad) t.spare = undefined
  const own = seatOfPad(t, pad)
  if (!own) return
  if (racing) {
    own.st = undefined
    own.lost = true
    return {type:'lost', seat:own.i}
  }
  if (own.i) return leave(t, own.i)
  room(t)
  own.st = 'kb'
  return {type:'lost', seat:0}
}

/** Goes on with the keyboard: a seat that waits gets the keys, two at the most. True when nobody waits any more. */
export function toKeys(t:Table) {
  for (const at of lostSeats(t)) if (onKeys(t).length < 2) give(at, 'kb')
  return !lostSeats(t).length
}
export const canKeys = (t:Table) => lostSeats(t).length <= 2 - onKeys(t).length
/** The race is over: nobody waits at the menu with nothing in their hands. Who got up is told. */
export function settle(t:Table) {
  const gone:number[] = []
  for (const at of lostSeats(t)) {
    if (at.i) { leave(t, at.i);gone.push(at.i) }
    else { room(t);give(at, 'kb') }
  }
  mix(t)
  return gone
}

const freeSeat = (t:Table, most:number) => t.seats.slice(1, most).find(s => !s.joined)

/** Somebody presses something. Undefined: it is nobody's and means nothing. */
export function press(t:Table, hand:Hand, at:Place):Turn|undefined {
  return hand.dev === 'kb' ? key(t, hand.side, hand.cmd, at) : button(t, hand.pad, hand.cmd, at)
}

function key(t:Table, side:Side, cmd:Command, {capacity, racing, shown}:Place):Turn|undefined {
  const [one, two] = t.seats
  if (cmd === 'two' || cmd === 'one') {
    if (racing || !shown) return
    if (cmd === 'one') return [1, 2, 3].reduce<Turn|undefined>((last, i) => leave(t, i) ?? last, undefined)
    if (two.joined) return {type:'nudge', seat:1}
    // Player one steers with a controller: the keys are the friend's.
    if (one.st !== 'kb') return join(t, 1, 'kb')
    // A controller that lies there, or one keyboard for two.
    const pad = padOf(t.spare) ?? freePads(t)[0]
    return join(t, 1, pad === undefined ? 'kb' : {pad})
  }
  if (racing) {
    const [lost] = lostSeats(t)
    if (cmd === 'ok' && lost && onKeys(t).length < 2) {
      toKeys(t)
      return {type:'took', seat:lost.i}
    }
  } else if (!onKeys(t).length) {
    // Alone, the keys are player one's too.
    if (alone(t)) {
      t.spare = one.st
      one.st = 'kb'
      return {type:'cmd', seat:0, cmd}
    }
    // Nobody holds the keys, so this press only takes a seat.
    if (!shown) return
    const free = freeSeat(t, capacity)
    return free ? join(t, free.i, 'kb') : give(one, 'kb')
  }
  return {type:'cmd', seat:seatOfKeys(t, side), cmd}
}

/** The only controller there is steers the menu for player one, who has the keys and nobody beside them. */
export const steersAlone = (t:Table, pad:Pad) =>
  alone(t) && (padOf(t.spare) === pad || t.pads.size === 1 && t.seats[0].st === 'kb')

function button(t:Table, pad:Pad, cmd:Command, {capacity, racing, shown}:Place):Turn|undefined {
  if (!t.pads.get(pad)?.armed) return
  const [one] = t.seats, own = seatOfPad(t, pad)
  if (own) {
    if (cmd !== 'menu' || racing) return {type:'cmd', seat:own.i, cmd}
    // One controller and the keyboard: the button in the middle gives the controller the second seat.
    if (!own.i && alone(t) && shown) {
      own.st = 'kb'
      return join(t, 1, {pad})
    }
    return {type:'nudge', seat:own.i}
  }
  // From here on it is nobody's, and its press only takes a seat. One that was lost comes first.
  const [lost] = lostSeats(t)
  if (lost) return give(lost, {pad})
  if (racing) return one.st === 'kb' ? give(one, {pad}) : undefined
  if (cmd !== 'menu' && steersAlone(t, pad)) {
    t.spare = one.st
    one.st = {pad}
    return {type:'cmd', seat:0, cmd}
  }
  if (!shown) return
  const free = freeSeat(t, capacity)
  if (free) return join(t, free.i, {pad})
  // No seat is free: it takes over from the keyboard, player one's first, then player two's.
  const [keys] = onKeys(t)
  if (keys && !alone(t)) return give(keys, {pad})
}

/** The mouse on an empty seat. */
export function click(t:Table, i:number):Turn|undefined {
  if (t.seats[i].joined) return
  const [pad] = freePads(t)
  if (pad !== undefined) return join(t, i, {pad})
  if (i < 2) return join(t, i, 'kb')
}

/** What an empty seat asks for. A controller is spoken of only when there is one, but for seats three and four, which have nothing else. */
export type Invite = 'key'|'keyOrMenu'|'padNew'|'padOther'|'connect'
export function invite(t:Table, i:number):Invite {
  const free = freePads(t).length
  if (i > 1) return free ? 'padNew' : 'connect'
  if (!t.pads.size) return 'key'
  if (t.seats[0].st !== 'kb') return free ? 'padOther' : 'keyOrMenu'
  return t.pads.size > 1 ? 'padNew' : 'keyOrMenu'
}
/** What a seat is driven with. n: which controller, counted from one, for whoever has two of a kind. */
export type Device = {kind:'lost'|'kb'|Side}|{kind:'pad', pad:Pad, n:number}
export function device(t:Table, i:number):Device {
  const at = t.seats[i], pad = padOf(at.st)
  if (at.lost) return {kind:'lost'}
  if (pad !== undefined) return {kind:'pad', pad, n:[...t.pads.keys()].indexOf(pad) + 1}
  return {kind:shared(t) ? halves(t).wasd === at ? 'wasd' : 'arrows' : 'kb'}
}

/** Player two's Back means nothing for this long after the main menu has come: the press before it was for the page that went. */
export const upAfter = 600
/**
 * What Back does for this seat. since: how long the page has been there. opener: who opened it. owner: whose plate it is.
 * zone: where on the driver page this one stands. leave: gets up. close: the page. names: back to the names.
 * unready, revert: takes back what this one has confirmed or chosen.
 */
export type BackAt = {page:'home', since:number}|{page:'driver', zone:'name'|'things', ready:boolean}|{page:'plate', owner:number}|{page:'sub', opener:number}
export type Step = 'leave'|'close'|'names'|'unready'|'revert'|undefined
export function backOf(i:number, at:BackAt):Step {
  if (i > 1) return 'leave'
  if (at.page === 'home') return i === 1 && at.since >= upAfter ? 'leave' : undefined
  // For two it is the same as for one: from the car and the plate to the names, and from there out.
  if (at.page === 'driver' && at.zone !== 'name') return 'names'
  if (!i) return 'close'
  if (at.page === 'driver') return at.ready ? 'unready' : 'revert'
  return (at.page === 'plate' ? at.owner : at.opener) === i ? 'close' : undefined
}

/** While a plate is written the whole keyboard belongs to whoever opened it, and the other seat's keys count for nothing. */
export type Stroke = {dev:'kb', key:string, empty?:boolean}|{dev:'pad', pad:Pad, cmd:'up'|'down'|'left'|'right'|'ok'|'back'|'del'}
export type Edit = {do:'use'|'press'|'cancel'|'del'}|{do:'move', way:'up'|'down'|'left'|'right'}|{do:'type', ch:string}
const arrows:Readonly<Record<string, 'up'|'down'|'left'|'right'>> = {ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right'}
export function editor(t:Table, owner:number, stroke:Stroke):Edit|undefined {
  const own = t.seats[owner]
  if (stroke.dev === 'pad') {
    if (padOf(own.st) !== stroke.pad) return
    const {cmd} = stroke
    return cmd === 'ok' ? {do:'press'} : cmd === 'back' ? {do:'cancel'} : cmd === 'del' ? {do:'del'} : {do:'move', way:cmd}
  }
  if (own.st !== 'kb' && onKeys(t).length) return
  const {key, empty} = stroke
  if (key === 'Enter') return {do:'use'}
  if (key === 'Escape') return {do:'cancel'}
  if (key === 'Backspace') return {do:empty ? 'cancel' : 'del'}
  if (arrows[key]) return {do:'move', way:arrows[key]}
  if ([...key].length === 1) return {do:'type', ch:key}
}

/** The marker is kept by the name of its row and never by its number. A row that is gone gives it to the nearest. */
export function keep(ids:readonly string[], id:string|undefined, at = 0) {
  const i = id === undefined ? -1 : ids.indexOf(id)
  return i < 0 ? Math.max(0, Math.min(at, ids.length - 1)) : i
}

/** Who sits, with what. */
export type Pick = {driver:string, car:string, plate:string, style?:string, wind?:number}
/**
 * Who will sit behind player one: nobody shares a driver, a car or a plate. Player one is never changed, and nobody else
 * who has nothing in common with those before them. roster and cars in the order in which they are offered.
 */
export function cast(picks:readonly Pick[], roster:readonly {id:string, name:string, car:string}[], cars:readonly string[]):Pick[] {
  const out:Pick[] = []
  picks.forEach((pick, i) => {
    const mine = {...pick}, taken = (what:'driver'|'car'|'plate', v:string) => out.some(o => o[what] === v)
    if (taken('driver', mine.driver)) {
      const next = roster.find(r => !taken('driver', r.id) && !picks.slice(i + 1).some(p => p.driver === r.id)) ?? roster.find(r => !taken('driver', r.id))
      if (next) Object.assign(mine, {driver:next.id, car:next.car, plate:next.name, style:'classic', wind:0})
    }
    if (taken('car', mine.car)) mine.car = cars.find(c => !taken('car', c)) ?? mine.car
    if (taken('plate', mine.plate)) mine.plate = roster.find(r => r.id === mine.driver)?.name ?? mine.plate
    out.push(mine)
  })
  return out
}
