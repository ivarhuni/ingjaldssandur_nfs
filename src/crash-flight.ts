// How a car leaves a wall: pushed back in a low arc, and down on its wheels where
// there is room for it. Planned whole at the moment of the hit, so it always ends well.
// Pure: no three.js and no DOM.

/** Arcade gravity for a flying car: quick up, quick down. */
export const fall = 21
export interface Flight {
  /** Seconds since it left, and how long it takes. */
  t: number, time: number
  x: number, y: number, z: number
  /** Metres a second over the ground, and upwards at the start. */
  vx: number, vz: number, vy: number
  yaw: number, turn: number
  /** Whole turns: nose over tail (positive throws the nose up), and round its length. */
  flips: number, rolls: number
  /** Metres a second it drives on with. */
  after: number
  /** Where it comes down. */
  ex: number, ey: number, ez: number
}
export interface Pose { x: number, y: number, z: number, yaw: number, pitch: number, roll: number }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export interface Wish {
  x: number, y: number, z: number, yaw: number
  /** Out of the wall. */ nx: number, nz: number
  speed: number
  /** Where the player wants to go in the end, when somebody knows. */ goal?: { x: number, z: number }
  /** Metres it should fly, and how high. */ far: number, high: number
  flips: number, rolls: number
  /** Over the thing instead of back: the way it goes. */ over?: { x: number, z: number }
  ground(x: number, z: number): number
  /** Is there room for a car here? */ free(x: number, z: number, r: number): boolean
}

/** The best way to go on from a place: along the wall on the side the car was going, or towards the goal when that way is open. */
export function wayOn({ yaw, nx, nz, goal, free }: Pick<Wish, 'yaw' | 'nx' | 'nz' | 'goal' | 'free'>, x: number, z: number) {
  const fx = Math.sin(yaw), fz = -Math.cos(yaw)
  let best = -Infinity, at = yaw
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, dx = Math.sin(a), dz = -Math.cos(a)
    let open = 0
    for (const d of [5, 10, 16, 24, 34]) { if (!free(x + dx * d, z + dz * d, 2.4)) break; open++ }
    // Room comes first, then the player's own way, then the goal.
    let good = open * .55 + (dx * fx + dz * fz) * 1.3 + (dx * nx + dz * nz) * .25
    if (goal) { const gx = goal.x - x, gz = goal.z - z, l = Math.hypot(gx, gz) || 1; good += (dx * gx + dz * gz) / l * 1.5 }
    if (good > best) { best = good; at = a }
  }
  return at
}

export function planFlight(w: Wish): Flight {
  const { x, z, nx, nz, ground, free } = w
  let ex = x, ez = z, found = false
  const way = w.over ?? { x: nx, z: nz }
  // Straight back, then a little to either side, then farther or shorter.
  search: for (const k of [1, .85, .7]) for (const a of [0, .3, -.3, .65, -.65, 1.05, -1.05]) {
    const c = Math.cos(a), s = Math.sin(a), dx = way.x * c - way.z * s, dz = way.x * s + way.z * c
    const px = x + dx * w.far * k, pz = z + dz * w.far * k
    if (!free(px, pz, 2.9)) continue
    ex = px; ez = pz; found = true
    break search
  }
  if (!found) { ex = x + nx * 3; ez = z + nz * 3 }
  const ey = ground(ex, ez), top = Math.max(w.y, ey) + w.high
  const up = Math.sqrt(2 * fall * Math.max(.4, top - w.y)), down = Math.sqrt(2 * Math.max(.4, top - ey) / fall), time = up / fall + down
  const to = wayOn(w, ex, ez)
  // It keeps some of its own swing: never more than half a turn.
  return { t: 0, time, x, y: w.y, z, vx: (ex - x) / time, vz: (ez - z) / time, vy: up, yaw: w.yaw, turn: wrap(to - w.yaw), flips: w.flips, rolls: w.rolls,
    after: Math.min(17, Math.max(5, w.speed * .5)), ex, ey, ez }
}

const ease = (k: number) => k * k * (3 - 2 * k)
/** Where the car is on its way. True once it has landed. */
export function fly(f: Flight, dt: number, out: Pose) {
  f.t = Math.min(f.time, f.t + dt)
  const { t } = f, k = t / f.time
  out.x = f.x + f.vx * t; out.z = f.z + f.vz * t
  out.y = f.y + f.vy * t - .5 * fall * t * t
  out.yaw = f.yaw + f.turn * ease(k)
  // Quick at first and calm before it lands, so one sees that the wheels come down first.
  const spin = 1 - (1 - k) ** 1.55
  out.pitch = f.flips * 2 * Math.PI * spin
  out.roll = f.rolls * 2 * Math.PI * spin
  return t >= f.time
}
