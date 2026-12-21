import type { Car } from './types'

// Contact centres match the axle placement in vehicle.ts and tractor.ts.
// Metres from centre to rear axle, half track, width of the contact patch,
// and rolling radius for the staggered tractor lugs.
export const rearFootprints: Record<Car['id'], readonly [number, number, number, number?]> = {
  motorbike: [.735, 0, .206],
  lundi: [1.10, .8325, .261], toggi: [1.26, .832, .294],
  rover: [1.1176, .7835, .254],
  cx30: [1.36, .820, .233], cx3: [1.34, .785, .224],
  volvo: [1.24, .785, .223], lancer: [1.23, .765, .226],
  legacy01: [1.29, .785, .227], legacy03: [1.32, .795, .229], corolla: [1.20, .750, .22],
  massey: [1.18, .99, .55, .92], 'massey-rally': [1.18, .99, .55, .92],
  'massey-rod': [1.18, .92, .69, .76], 'massey-super': [1.10, .92, .69, 1.01], 'massey-max': [1.18, .92, .69, .86],
}
