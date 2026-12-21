// Tyres on the ten surfaces, as src/ground-worklet.js makes them. The wind is in,
// as it is on the road.
import { groundSpec, surfaceIndex, surfaceNames } from '../../../src/ground-specs'
import { Ground } from '../../../src/ground-worklet.js'
import type { SurfaceSubject } from '../subjects'

export const subjects: readonly SurfaceSubject[] = surfaceNames.map(name => ({
  kind: 'surface', id: 'ground-' + name, take: 'next', squeals: name === 'asphalt' ? true : name === 'ice' ? [1800, 2700] : false,
  create: rate => {
    const unit = new Ground(rate, groundSpec), on = surfaceIndex[name]
    return {render: (left, right, {speed, slip}) => unit.render(left, right, {speed, front: slip * .55, rear: slip, load: .5, left: on, right: on,
      wet: 0, shelter: 0, gust: 0, lean: 0, contact: 1, steer: slip ? .5 : 0, scrape: 0, side: 0, rub: 0})}
  },
}))
