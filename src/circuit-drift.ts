import type { Drive } from './types'
import type { Race } from './race'

const hopTime = .26
// Releasing two controls together is easy on a small pad. Allow a short
// roll back onto the gas, but only for a spark earned on this manual slide.
export const driftWindow = { catch: .4, assistedCatch: .65, banked: 1.6 } as const
// Both exit prompts count down to expiry. Once handed to miniTurbo the
// meter shows actual burst fuel, which doesn't drain behind a pad or item.
export type DriftExit = {stage:'catch'|'banked', tier:number, fill:number}
const catchTime = (race: Race) => race.assisted ? driftWindow.assistedCatch : driftWindow.catch
// A clean second-tier exit can win a short sprint to the next bend.
// Stay committed for the larger third-tier payout on long straights.
export const turboSeconds = [0, .55, 1.15, 2.10] as const
export const turboThrust = [0, 8.5, 13, 18] as const

type Booster = {pad:number,turbo:number}
type BoostFrame = {miniTurbo:number,assistBraking:number,items?:{player?:Booster}}

// A boost already doing the pushing gets to finish first. The host has one
// inventory for the room, so physics passes the current seat's effects here.
// On screen the seat is already mapped to player, including LAN guests.
export function driftOnHold(race:BoostFrame, effect=race.items?.player) {
  return race.miniTurbo>0 && (race.assistBraking>=.1 || (effect?.pad??0)>0 || (effect?.turbo??0)>0)
}

function chargeRate(lock: number, corner: number, speed: number) {
  // Steering alone can alternate at full lock down a straight. A real
  // bend must load the tyres before steering earns any charge.
  const load = Math.max(0, corner * speed * speed)
  return Math.min(1, speed / 17) * Math.min(1, load / 3) * (
    .5 * Math.max(0, Math.min(1, lock)) + .35 * Math.min(1, load / 16)
  )
}

// A press starts a short hop. Commit to the first turn while held, even
// after landing, then countersteer to broaden the arc without changing sides.
// The held direction and input edge stay local to the physics simulation.
// The public gauges on Race are also sent to clients for sound and drawing.
export class CircuitDrift {
  direction = 0
  autoSide = 0
  private switchTime = 0
  private held = false
  private armed = false
  private launch = 0
  private unwind = 0
  private exitWindow = 0
  private savedTier = 0
  private savedSeconds = 0
  // Keep an unspent slide award distinct from the remainder of a burst
  // that was already running when the next handbrake press paused it.
  private savedEarned = false
  paidThisTick = false
  // Seconds since a slide ended with a spark earned, and which spark.
  released = Infinity
  releasedTier: 0 | 1 | 2 | 3 = 0

  get parkedTier() {
    return this.savedSeconds > 0 ? this.savedTier : 0
  }

  private forget(race: Race) {
    race.driftExit = undefined
    this.savedEarned = false
    this.exitWindow = this.savedTier = this.savedSeconds = 0
  }

  clear(race: Race) {
    this.released = Infinity
    this.releasedTier = 0
    this.armed = false
    this.launch = this.direction = this.autoSide = this.unwind = this.switchTime = 0
    this.forget(race)
    race.autoDrift = false
    race.hop = race.driftCharge = race.driftTier = 0
    race.miniTurbo = race.miniTurboTier = 0
  }

  private fire(race: Race) {
    this.paidThisTick = this.savedEarned
    race.miniTurboTier = this.savedTier
    race.miniTurbo = this.savedSeconds
    this.forget(race)
  }

  private launchOrWait(race: Race) {
    if (race.assisted && (race.assistBraking >= .1 || race.throttle <= .2)) {
      this.exitWindow = driftWindow.banked
      race.driftExit = {stage:'banked', tier:this.savedTier, fill:1}
    } else this.fire(race)
  }

  private release(race: Race, accelerate: boolean) {
    // Link bends without losing an earned burst. Keep the more useful
    // remaining impulse, so tapping never stacks or refills a reward.
    const tier = race.driftTier
    if (tier > 0) {
      this.released = 0
      this.releasedTier = Math.min(3, tier) as 1 | 2 | 3
    }
    const catchable = !accelerate && !!this.direction && tier > 0
    if (!accelerate) this.forget(race)
    const stronger = turboSeconds[tier] * turboThrust[tier] > this.savedSeconds * turboThrust[this.savedTier]
    if (catchable || (accelerate && stronger)) {
      this.savedEarned = true
      this.savedTier = tier
      this.savedSeconds = turboSeconds[tier]
    }
    if (catchable) {
      this.exitWindow = catchTime(race)
      race.driftExit = {stage:'catch', tier, fill:1}
    } else if (this.savedSeconds > 0) this.launchOrWait(race)
    this.direction = this.autoSide = this.unwind = this.switchTime = 0
    race.autoDrift = false
    race.driftCharge = race.driftTier = 0
  }

  update(race: Race, dt: number, input: Drive, bend: number, hit: boolean, confidence: number, effect?: Booster) {
    this.paidThisTick = false
    this.released += dt
    const press = input.handbrake && !this.held
    this.held = input.handbrake
    const speed = race.player.speed
    const braking = input.brake >= .1
    const holding = input.handbrake || !!this.autoSide
    const grass = race.grass > .35
    if (speed < 8 || hit || (braking && !holding) || (race.manual && input.clutch >= .45) ||
        (grass && (!holding || !race.driftCharge))) {
      this.clear(race)
      return
    }

    const exit = race.driftExit
    if (exit) {
      this.exitWindow -= dt
      // Squeezing gas and handbrake together links the earned impulse
      // into the next slide. A hop alone never resets the catch timer.
      if (this.exitWindow <= 1e-9 || (input.throttle <= .2 && (press || exit.stage === 'banked'))) {
        this.forget(race)
      } else if (press) {
        this.exitWindow = 0
        race.driftExit = undefined
      } else {
        if (exit.stage === 'catch') {
          if (input.throttle > .2) this.launchOrWait(race)
          else exit.fill = this.exitWindow / catchTime(race)
        } else if (race.assistBraking < .1 && race.throttle > .2) this.fire(race)
        else exit.fill = this.exitWindow / driftWindow.banked
        return
      }
    }

    if (press && this.autoSide) this.release(race, false)
    if (!input.handbrake) this.armed = false
    if (press && speed > 9) {
      this.armed = true
      this.launch = hopTime
      if (race.miniTurbo > 0) {
        this.savedEarned = false
        this.savedTier = race.miniTurboTier
        this.savedSeconds = race.miniTurbo
        race.miniTurbo = race.miniTurboTier = 0
      }
    }
    if (this.armed && Math.abs(input.steer) >= .18) {
      this.direction = Math.sign(input.steer)
      this.armed = false
    }
    if (this.launch > 0) {
      this.launch = Math.max(0, this.launch - dt)
      const t = this.launch / hopTime
      race.hop = 4 * t * (1 - t)
    }

    if (race.miniTurbo > 0) {
      if (driftOnHold(race,effect)) {
        if (input.throttle <= .2) race.miniTurbo = 0
      } else race.miniTurbo = Math.max(0, race.miniTurbo - dt)
      if (!race.miniTurbo) race.miniTurboTier = 0
    }
    // A brief brush costs some charge. Clipping an edge shouldn't throw
    // away an entire slide, but staying in the grass empties a full meter.
    if (grass) {
      this.switchTime=0
      race.driftCharge = Math.max(0, race.driftCharge - dt / .4)
      race.driftTier = Math.floor(3 * race.driftCharge)
      if (!race.driftCharge) this.clear(race)
      return
    }
    // Hold the current charge under trail braking. The player can tighten
    // a line before getting back on the gas without starting a new drift.
    if (braking) {this.switchTime=0;return}
    if (!input.handbrake && (this.direction || this.savedSeconds)) {
      this.release(race, input.throttle > .2)
      return
    }

    // A child can earn a burst without holding a second button. Reserve
    // the fastest charge for a manual slide on the same line.
    if (race.assisted && !input.handbrake && !this.direction && !race.miniTurbo) {
      const side = Math.sign(bend)
      if (this.autoSide && this.autoSide !== side) {
        this.release(race, input.throttle > .2)
        return
      }
      if (input.steer * side > .09 && input.throttle > .2 && confidence > .14 &&
          Math.abs(bend) * speed * speed > 4) {
        race.autoDrift = true
        this.autoSide = side
        this.unwind = .19
        const rate = chargeRate(input.steer * side, bend * side, speed)
        race.driftCharge = Math.min(1, race.driftCharge + dt * .8 * rate)
        race.driftTier = Math.floor(3 * race.driftCharge)
      } else if (this.autoSide && (this.unwind -= dt) <= 0) this.release(race, input.throttle > .2)
      return
    }
    if (!this.direction) return

    // An S-bend can be one continuous slide. A tap to correct a line or
    // countersteering on the same curve must never flip the rear end.
    const intoNext = input.steer*this.direction < -.25 && bend*this.direction*speed*speed < -3
    this.switchTime = intoNext && input.throttle>.2 ? this.switchTime+dt : 0
    if (this.switchTime >= .12) {
      this.direction = -this.direction
      this.switchTime = 0
    }
    // A real bend and a deliberate turn both help. Lifting or steering out
    // preserves the charge so the driver can aim at a gap before releasing.
    if (input.throttle > .2) {
      const rate = chargeRate(input.steer * this.direction, bend * this.direction, speed)
      race.driftCharge = Math.min(1, race.driftCharge + dt * rate * race.driftPay)
      race.driftTier = Math.floor(3 * race.driftCharge)
    }
  }
}
