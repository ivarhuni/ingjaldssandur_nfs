import { coast } from './coast'

// The land of the menu is one picture, src/art/shore/land.webp, drawn from the survey of the valley by scripts/bake-shore.mjs.
// Its measures are units: one unit is one pixel when the game is 1920 x 1080.

/** Where the picture lies on the page, and how far apart the points of its coast are. */
export const land = {top:-300, wide:900, tall:1680, step:40} as const

/** How far out the land goes at this height of the page. */
export function coastAt(y:number) {
  const at = Math.min(coast.length - 1, Math.max(0, (y - land.top) / land.step)), i = Math.min(coast.length - 2, Math.floor(at))
  return coast[i] + (coast[i + 1] - coast[i]) * (at - i)
}
