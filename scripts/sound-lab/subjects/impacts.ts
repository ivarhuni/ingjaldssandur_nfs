// Whole hits, mixed from the layers of src/impact-layers.ts the way the kit plays
// them, before the impact bus: twenty in a row for each kind.
import { Deal, mixImpact, recipeNames, rng } from '../../../src/impact-layers'
import type { ShotSubject } from '../subjects'

export const subjects: readonly ShotSubject[] = recipeNames.map(name => {
  let deal = new Deal(rng(11))
  return {kind: 'shot', id: 'hit-' + name, take: 'next', takes: 20, expect: {takesBelow: .8}, render: (rate, take) => {
    if (!take) deal = new Deal(rng(11))
    return mixImpact(name, .9, deal, rate)
  }}
})
