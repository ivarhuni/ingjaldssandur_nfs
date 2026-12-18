import { makeFords } from './race-fords'
import type { PieceKind } from './set-piece'

// Shallow splash runs across the base road. No pose and no carry: the
// water is drawn over the road and the spray reads the depth.
export const fordKind: PieceKind = {
  id: 'ford',
  profiles: ['splash'],
  validate: () => [],
  cues: [{name: 'splash', at: 0}],
  flags: {offSurface: true},
  build(track, _specs, ctx) {
    const water = makeFords(track, ctx.light, ctx.winter, ctx.sky)
    return {root: water.root, update: (dt, scene, motion) => water.update(dt, scene, motion), reset: () => water.reset()}
  },
  // Measured on today's fords: two draws each plus one shared, two programs.
  budget: {draws: 3, triangles: 15500, programs: 2},
}
