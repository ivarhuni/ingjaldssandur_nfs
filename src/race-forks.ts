import type { ForkSection as Fork } from './race-stunts'

interface Driver {
  lateral: number
  sideSpeed: number
  halfWidth: number
  halfLength: number
  yaw: number
  steer: number
  branch: number
}

function ease(v: number) {
  const t = Math.min(1, Math.max(0, v))
  return t * t * (3 - 2 * t)
}

// A decision apron before the nose of the island, then a gently widening
// divider. The far end mirrors the nose to give room to rejoin.
export const forkApproach = 30
export function forkMedian(fork: Fork, station: number) {
  const inside = Math.min(station - fork.start, fork.end - station) - forkApproach
  return .85 * ease(inside / 12)
}

export function forkAt(forks: readonly Fork[], at: number) {
  for (const fork of forks) if (at >= fork.start && at <= fork.end) return fork
}

const centreTolerance = .35
function side(fork: Fork, d: Driver, command: number) {
  if (d.branch) return d.branch
  if (Math.abs(d.lateral) > centreTolerance) return Math.sign(d.lateral)
  if (Math.abs(command) > .08) return Math.sign(command)
  return Math.abs(d.sideSpeed) > .75 ? Math.sign(d.sideSpeed) : fork.fastSide
}

// Begin separating the lanes while the car is still on the approach.
// Clear the far end as soon as the rear axle is safely past the island.
function innerLimit(fork: Fork, at: number, d: Driver) {
  const toExit = fork.end - at
  if (toExit < forkApproach - d.halfLength) return 0
  const entry = ease((at - fork.start - 12) / (forkApproach - 12 - d.halfLength))
  const near = at + (at - fork.start < toExit ? d.halfLength : -d.halfLength)
  return (d.halfWidth + .13) * entry + forkMedian(fork, near)
}

// Contact, resets and steering must all respect the same side until the
// tail clears. Resolve only the inward component, without bouncing or
// applying a speed penalty for a centre-line approach.
export function followFork(fork: Fork | undefined, at: number, d: Driver) {
  const inner = fork && innerLimit(fork, at, d)
  if (!fork || !inner) {
    d.branch = 0
    return
  }
  const sign = d.branch = side(fork, d, d.steer)
  // A fast car can drift a few centimetres against the chosen direction
  // before steering takes effect. Bring it across gradually on the apron.
  const limit = inner - centreTolerance * Math.max(0, 1 - inner / (d.halfWidth + .13))
  if (d.lateral * sign < limit) {
    d.lateral = sign * limit
    if (d.sideSpeed * sign < 0) d.sideSpeed = 0
  }
  if (at - fork.start >= forkApproach - d.halfLength) {
    const room = (.13 + Math.abs(d.lateral) - inner) / d.halfLength
    d.yaw = Math.min(room, Math.max(-room, d.yaw))
  }
}

export function forkAllowsReset(fork: Fork | undefined, at: number, d: Driver, lane: number) {
  if (!fork) return true
  const inner = innerLimit(fork, at, d)
  return !inner || lane * side(fork, d, d.steer) >= inner
}

// Corner assist normally corrects toward the middle of the whole road.
// Blend to the selected lane instead and release smoothly after the merge.
export function guideFork(fork: Fork, at: number, d: Driver, command: number, compensation: number, steer: number) {
  const blend = ease(Math.min((at - fork.start) / 12, (fork.end - at) / forkApproach))
  const target = side(fork, d, command) * 4.55
  const aim = compensation + .2 * (target - d.lateral) - .16 * d.sideSpeed + .5 * command
  return steer + (aim - steer) * blend
}
