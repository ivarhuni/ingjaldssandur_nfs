import type { CourseCard } from './course-cards'

// Masts, tethers and flagpoles of the festival that stand in the heath. The
// ground round them is open: a car is led softly round each of them, as it is
// round the stone of the elves, and never touches one.

export interface Post { readonly s: number, readonly x: number, readonly r: number }

/** Lap stations and metres right of the centreline, from the same anchors as the art. */
export function roughPosts({ id, anchors: a }: Pick<CourseCard, 'id' | 'anchors'>): Post[] {
  const at = (anchor: string, list: readonly (readonly [d: number, x: number, r?: number])[]) =>
    anchor in a ? list.map(([d, x, r = .5]) => ({ s: a[anchor] + d, x, r })) : []
  switch (id) {
    case 'astun': return at('garden.peak', [[55, 29], [99, -30], [150, 31], [177, -26]])
    case 'vonarland': return at('lanterns.garden', [[0, -32], [0, 32]])
    case 'alfadalur': return at('stars.mobile', [[0, -35], [0, 35]])
    case 'villingadalur': return at('terns.mobiles', [[0, -27], [34, 25], [86, -27]])
    case 'brekka': return at('sheep.kites', [[0, -23], [24, 26], [80, -18]])
    case 'hals': return at('balloons', [[0, 30], [35, -33], [113, 43]])
  }
  return []
}
/** The windsock of the airfield, with its three stays. */
export const windsockPost = { r: 3.3 } as const
