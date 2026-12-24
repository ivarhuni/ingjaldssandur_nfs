import { tr } from './i18n'

// Brekka's local frame, ordered downhill along the surveyed stage.
// See production/road-624.md for the bends, crossing and timing lines.
export const descentViews = [
  ['Sandsheiði', [1866, 19, 3793], [1768, 34, 3424], 43],
  [tr('Upper switchbacks', 'Efri beygjuröðin'), [1785, 86, 3310], [1638, 41, 3170], 55],
  [tr('Double hairpin', 'Tvær hárnálarbeygjur'), [641, 204, 2267], [687, 5, 2080], 33],
  [tr('Bridge over Áin', 'Áin við brúna'), [23, 10, 250], [17, 7, 238], 41],
  [tr('Beside the airstrip', 'Við flugbrautina'), [-568, 18, -1760], [-555, 22, -1510], 43],
  [tr('Sæból finish', 'Endamark við Sæból'), [-647, 13, -2141], [-678, 7, -2200], 40],
] as const
