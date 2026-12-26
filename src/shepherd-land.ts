// Where the round-up goes, in metres of the valley with Brekka's house at 0, 0:
// from the hillside south of the road, over it and over Áin, home to the fold.
// Every place was read off the ground the game draws (east is +x, the sea -z).

export interface Spot { x: number; z: number }
/** Four bands of twenty on the hill at dawn. The leader's comes first and stands in the opening. Whoever flies from one to the next has the fog, the fjord and the first light before him. */
export const bandsAt: readonly (Spot & { count: number })[] = [
  { x: -162, z: 604, count: 20 }, { x: -244, z: 562, count: 20 }, { x: -178, z: 502, count: 20 }, { x: -76, z: 510, count: 20 },
]
/** The leader stands in front of its band, so that in the first picture nobody is between it and the lens. */
export const leaderAt: Spot & { yaw: number } = { x: bandsAt[0].x + 8.5, z: bandsAt[0].z + 8.5, yaw: 1.15 }
/** Above them all: here the drone takes off. */
export const lookout: Spot & { yaw: number } = { x: -184, z: 660, yaw: .5 }
/** Where they come together, and where the quad waits. */
export const gather: Spot = { x: -124, z: 446 }
export const quadAt: Spot & { yaw: number } = { x: -139, z: 474, yaw: .5 }

// The way down is (.296, -.955). Both old walls lie across it.
const across = { x: .955, z: .296 }
const on = (c: Spot, s: number): Spot => ({ x: c.x + across.x * s, z: c.z + across.z * s })
/** The fallen wall they jump. */
export const oldWall = { middle: { x: -104, z: 386 }, high: .55, ends: [on({ x: -104, z: 386 }, -92), on({ x: -104, z: 386 }, 92)] as const }
/** The wall that still stands, with its gap. */
export const gapWall = { middle: { x: -86, z: 322 }, half: 3.1, high: 1.15, ends: [on({ x: -86, z: 322 }, -88), on({ x: -86, z: 322 }, 84)] as const }
export const gapPosts = [on(gapWall.middle, -gapWall.half), on(gapWall.middle, gapWall.half)] as const
/** The place on this side of the road, the line over it and the ground beyond. */
export const roadside: Spot = { x: -66, z: 251 }
export const beyondRoad: Spot = { x: -64, z: 200 }
/** Where Road 624 passes there, and where the bus has to stop. */
export const crossing: Spot = { x: -65, z: 232 }
/** The shallow place in Áin: from the south bank to the north one. */
export const ford = { ax: -83, az: 90, bx: -83, bz: 69, half: 1.7 }
export const beyondFord: Spot = { x: -84, z: 40 }
/** The fold. */
export const fold: Spot = { x: -30, z: -120 }
/** From the ford home, with the ram behind: round the west side of the flock, and three metres clear of the power pole at -66, -49. */
export const homeward: readonly Spot[] = [{ x: -99, z: 50 }, { x: -99, z: 32 }, { x: -88, z: 12 }, { x: -77, z: -12 }, { x: -60.5, z: -38 }, { x: -60, z: -66 }, { x: -37, z: -73 }, { x: -30.5, z: -98 }]
/** Somebody's washing, right across the way home. dx, dz: the way through it. */
export const washing = { x: -61.9, z: -54.5, dx: .147, dz: -.989, half: 4.6 } as const
/** The farmer's fences on the way (ground/field-fences.ts stands them there). */
export const fieldFence: readonly (readonly [Spot, Spot])[] = [[{ x: -28, z: 43 }, { x: -72, z: 50.9 }], [{ x: -57.8, z: -56.1 }, { x: -37, z: -58 }]]
/** Out of the river and still behind them all: here the ram finds the quad. */
export const behind: Spot = { x: -82, z: 60 }
/** Where the leader is filmed, and where the quad drives from the hill to the fold, a point every three metres. No bush grows there (shrubs.ts). */
export const sheepWay: readonly Spot[] = (() => {
  const turns: readonly Spot[] = [quadAt, gather, oldWall.middle, gapWall.middle, roadside, crossing, beyondRoad, { x: ford.ax, z: ford.az + 24 }, { x: ford.ax, z: ford.az }, { x: ford.bx, z: ford.bz }, beyondFord, ...homeward]
  return [leaderAt, ...turns.flatMap((b, i) => {
    const a = turns[Math.max(0, i - 1)], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3))
    return Array.from({ length: n }, (_, k) => ({ x: a.x + (b.x - a.x) * (k + 1) / n, z: a.z + (b.z - a.z) * (k + 1) / n }))
  })]
})()
