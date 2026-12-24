import type { Car } from './types'

// Two cars that touch, and a car that touches a rail. Rubbing is part of racing:
// a touch from behind hands speed over like one billiard ball to the next, a
// shoulder throws both cars aside, a tap on the tail sets it swinging, a hard hit
// spins the lighter one once round, and a rail takes only what was aimed at it.
// Nothing here makes speed out of nothing: what one car wins the other has paid.
// Metres, seconds, radians; right and forwards positive.

const clamp = (v:number, lo:number, hi:number) => Math.max(lo, Math.min(hi, v))
const step = (x:number, a:number, b:number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u) }

/** What a car weighs against another. A CX-30 is 1. */
export function massOf({id}:Pick<Car, 'id'>) {
  return id.startsWith('massey') ? 1.7 : id === 'rover' || id === 'toggi' ? 1.4 : id === 'volvo' || id.startsWith('legacy') ? 1.1
    : id === 'motorbike' ? .6 : id === 'lundi' ? .85 : id === 'cx30' ? 1 : .95
}

export interface Shell {
  readonly car:Car
  readonly halfWidth:number, readonly halfLength:number
  /** How much faster than life this seat's clock runs (the handicap). */
  readonly wind:number
  distance:number, lateral:number
  speed:number, sideSpeed:number, steer:number
  /** Yaw a hit has knocked into the car on top of its own, and how fast it grows. */
  spin:number, spinRate:number
  /** Speed that touches have taken from it and given to it within the last second, m/s. */
  sore:number, pushed:number
  /** Seconds until a hit may spin it round again, and until a shove may pay again. */
  dizzy:number, shoved:number
  contain(lateral:number):number
}
export interface Touch {
  kind:'none' | 'tail' | 'door' | 'swing'
  /** Closing speed of the touch, m/s. */
  hit:number
  /** Side of the first car it came from, right positive. */
  side:number
  /** Sustained rubbing, 0 to 1, for sparks and sound. */
  scrape:number
  /** Who is spun once round by it: nobody, the first or the second. */
  whirl:0 | 1 | 2
  /** Whose shove it was, if it was a good one. */
  shove:0 | 1 | 2
}
export const makeTouch = ():Touch => ({kind:'none', hit:0, side:1, scrape:0, whirl:0, shove:0})
export const tune = {
  bounce:.45,        // restitution nose to tail
  rubber:.6,         // and door to door
  most:5.2,          // m/s that touches may take from one car within a second: nobody loses a race to one hit
  give:9.5,          // and the most that pushes from behind may add
  shove:.17, shoveBase:1.1,   // sideways way made, per m/s of closing speed and at least
  scrape:.9,         // m/s² while doors rub
  swing:.62,         // rad/s of tail swing per m/s against a rear quarter
  helped:.45,        // share of any loss an assisted seat pays
  whirl:9,           // m/s, weighed, from which the lighter car goes once round
  dizzy:6,           // seconds before it may again
  worth:3.2, worthSide:2.4,   // m/s that make a shove from behind and from beside a good one
  rest:1.6,          // seconds between two shoves that pay
} as const

/** Takes what a touch costs, as far as this second still allows. */
function pay(c:Shell, loss:number) {
  const taken = Math.min(loss, Math.max(0, tune.most - c.sore))
  c.sore += taken
  c.speed = Math.max(0, c.speed - taken / c.wind)
}

/** The lighter of the two goes round, or the one that was hit when they weigh the same. */
function spun(a:Shell, b:Shell, ma:number, mb:number, struck:Shell, force:number, pace:number):0 | 1 | 2 {
  const light = Math.abs(ma - mb) < .12 ? struck : ma < mb ? a : b
  if (light.dizzy > 0 || pace < 12 || force * Math.sqrt(Math.max(ma, mb) / Math.min(ma, mb)) < tune.whirl) return 0
  light.dizzy = tune.dizzy
  return light === a ? 1 : 2
}

/** The pair in contact this tick. gap is first minus second along the road. helped names the seats a child drives. */
export function touch(a:Shell, b:Shell, gap:number, sideways:number, overlap:number, dt:number, helped:(car:Shell) => boolean, out:Touch):Touch {
  const offset = a.lateral - b.lateral, ma = massOf(a.car), mb = massOf(b.car), reduced = ma * mb / (ma + mb)
  out.kind = 'none'; out.hit = out.scrape = out.whirl = out.shove = 0
  out.side = -Math.sign(offset) || 1
  const pace = Math.min(a.speed, b.speed)
  const front = gap > 0 ? a : b, rear = gap > 0 ? b : a, mf = gap > 0 ? ma : mb, mr = gap > 0 ? mb : ma
  if (overlap < sideways) {
    const closing = Math.max(0, rear.speed - front.speed)
    // A corner that is only just caught glances off. A square hit pushes. The
    // one behind can hand over no more than it may lose, nor the one in front win more.
    const square = .25 + .75 * step(sideways, .15, 1.2), whole = (1 + tune.bounce) * closing * reduced * square
    const impulse = Math.min(whole, Math.max(0, tune.most - rear.sore) * mr, Math.max(0, tune.give - front.pushed) * mf), fresh = whole > 0 ? impulse / whole : 0
    const lever = clamp(Math.abs(offset) / (a.halfWidth + b.halfWidth), 0, 1)
    // The first knock is felt whole, however little of it the rules let through.
    out.kind = 'tail'; out.hit = closing * (rear.sore < .3 * tune.most ? 1 : fresh)
    pay(rear, impulse / mr * (helped(rear) ? tune.helped : 1))
    front.pushed += impulse / mf
    front.speed += impulse / mf / front.wind
    // Make way: both slide off the line of the push, the light one further. A
    // driver who already leans to one side goes there. It lives on half of what
    // the crash has swallowed. A tractor that pushes a small car keeps it on its bumper.
    const lean = Math.abs(rear.steer) > .2 ? Math.sign(rear.steer) : 0
    const away = Math.abs(rear.lateral - front.lateral) > .25 ? Math.sign(rear.lateral - front.lateral) : lean || Math.sign(rear.lateral - front.lateral) || 1
    const swallowed = Math.max(0, impulse * closing - impulse * impulse / (2 * reduced)), carried = mr / mf >= 1.5 && closing < 5
    const way = closing > .6 && !carried ? Math.min(tune.shoveBase + tune.shove * closing, .5 * Math.sqrt(swallowed / reduced)) : 0
    if (rear.sideSpeed * away < way * 2 * mf / (mr + mf) && way) rear.sideSpeed = away * way * 2 * mf / (mr + mf)
    if (front.sideSpeed * -away < way * 2 * mr / (mr + mf) && way) front.sideSpeed = -away * way * 2 * mr / (mr + mf)
    // Struck off centre, the tail steps out.
    front.spinRate += -away * Math.min(3.2, .11 * closing * lever) * fresh * (helped(front) ? .4 : 1)
    if (fresh > .3) out.whirl = spun(a, b, ma, mb, front, closing * (.6 + .5 * lever), pace)
    if (out.hit > tune.worth && !rear.shoved) { out.shove = rear === a ? 1 : 2; rear.shoved = tune.rest }
    // Give the overlap back over a few ticks, so that nobody jumps.
    rear.distance -= Math.min(overlap, Math.max(.02, overlap * .5))
  } else {
    const sign = Math.sign(offset) || 1, closing = Math.max(0, (b.sideSpeed - a.sideSpeed) * sign)
    const impulse = (1 + tune.rubber) * closing * reduced, pusher = Math.abs(a.sideSpeed) > Math.abs(b.sideSpeed) ? a : b, struck = pusher === a ? b : a
    out.kind = 'door'; out.hit = closing; out.scrape = 1
    a.sideSpeed += sign * impulse / ma / a.wind
    b.sideSpeed -= sign * impulse / mb / b.wind
    for (const c of [a, b]) pay(c, (.05 * closing + tune.scrape * dt) * (helped(c) ? tune.helped : 1))
    // The nose of one beside the rear wheel of the other: its tail goes.
    const reach = (a.halfLength + b.halfLength) * .5, behind = Math.abs(gap) / reach
    if (behind > .45 && behind < 1.7 && closing > 1.4) {
      out.kind = 'swing'
      const away = front === a ? sign : -sign      // the way the front car is pushed
      front.spinRate += -away * Math.min(6, tune.swing * closing * Math.sqrt(mr / mf)) * (helped(front) ? .3 : 1)
    }
    if (closing > 1.4) out.whirl = spun(a, b, ma, mb, struck, closing * (out.kind === 'swing' ? 1.7 : 1.25), pace)
    if (closing > tune.worthSide && !pusher.shoved) { out.shove = pusher === a ? 1 : 2; pusher.shoved = tune.rest }
    // The heavy one stays, and a car against a rail hands its share on.
    // As behind: given back over a few ticks, so that nobody jumps to the side.
    const push = Math.min(sideways, Math.max(.02, sideways * .5)) * sign, wantA = a.lateral + push * mb / (ma + mb), gotA = a.contain(wantA)
    const wantB = b.lateral - push * ma / (ma + mb) + (gotA - wantA), gotB = b.contain(wantB)
    a.lateral = a.contain(gotA + (gotB - wantB))
    b.lateral = gotB
  }
  return out
}

/** Seconds after a flight, a waffle or the elf stone in which a car only makes room, and is made room for. */
export const parting = .5
/** Metres a second at which two that find themselves inside each other slide apart. */
const partingPace = 7
/** One came down or grew back where another one is: both step aside, and it is nobody's blow. */
export function makeWay(a:Shell, b:Shell, gap:number, sideways:number, dt:number) {
  const ma = massOf(a.car), mb = massOf(b.car), offset = a.lateral - b.lateral
  // Dead in line: whoever is in front goes to the right.
  const sign = Math.sign(offset) || (gap >= 0 ? 1 : -1), push = Math.min(sideways, partingPace * dt) * sign
  const wantA = a.lateral + push * mb / (ma + mb), gotA = a.contain(wantA)
  const wantB = b.lateral - push * ma / (ma + mb) + (gotA - wantA), gotB = b.contain(wantB)
  a.lateral = a.contain(gotA + (gotB - wantB))
  b.lateral = gotB
}

/** A rail or a fence at the edge of the road. Returns the speed into it. */
export function graze(p:Shell, side:number, pressing:boolean, dt:number, grit:number) {
  const into = Math.abs(p.sideSpeed), v = Math.max(p.speed, .01)
  // Only what was aimed at the rail is lost, and a little for the paint.
  const lost = v * (1 - Math.sqrt(Math.max(.4, 1 - (into / v) ** 2))) + (into > 1 ? .2 * into : 0)
  p.speed = Math.max(0, p.speed - Math.min(.16 * v, lost) * grit - (pressing ? 1.8 * dt : 0))
  p.sideSpeed *= into > 1 ? -.3 : -.1
  if (into > 2.4) p.spinRate += -side * Math.min(1.6, .16 * into)   // the nose comes round along the rail
  return into
}

/** Once a tick for every car: the tyres catch a tail that was knocked out, one swing over and straight, and old touches are forgotten. */
export function settle(p:Pick<Shell, 'spin' | 'spinRate' | 'sore' | 'pushed' | 'dizzy' | 'shoved'>, dt:number, calm = false) {
  p.sore = Math.max(0, p.sore - tune.most * dt)
  p.pushed = Math.max(0, p.pushed - tune.give * dt)
  p.dizzy = Math.max(0, p.dizzy - dt)
  p.shoved = Math.max(0, p.shoved - dt)
  if (!p.spin && !p.spinRate) return
  const w = calm ? 9 : 7, z = calm ? .8 : .42, most = calm ? .24 : .8
  p.spinRate += (-w * w * p.spin - 2 * z * w * p.spinRate) * dt
  p.spin = clamp(p.spin + p.spinRate * dt, -most, most)
  if (Math.abs(p.spin) < 1e-5 && Math.abs(p.spinRate) < 1e-4) p.spin = p.spinRate = 0
}
