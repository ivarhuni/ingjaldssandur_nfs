import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'vonarland',
  width: 17, difficulty: 2,
  description: tr('Leave the lights of the Vorblóm hall. Round Ástún and swing past the end of the airstrip.',
    'Frá ljósunum við hús Vorblóms liggur leiðin kringum Ástún og fram hjá suðurenda flugbrautarinnar.'),
  plan: [
    [80, -27], [-71, -6], [-169, -132], [-26, -286], [-125, -523],
    [58, -664], [162, -437], [348, -480], [403, -681], [594, -769],
    [725, -615], [581, -424], [758, -295], [664, -166], [510, -180],
    [298, -195], [291, 3], [155, -12],
  ],
  pieces: [
    { id: 'vonarland.jump-1', kind: 'air', profile: 'ramp', start: 422, span: 126 },
    { id: 'vonarland.ford-1', kind: 'ford', profile: 'splash', start: 996, span: 45 },
    { id: 'vonarland.jump-2', kind: 'air', profile: 'ramp', start: 1288, span: 115 },
    { id: 'vonarland.ford-2', kind: 'ford', profile: 'splash', start: 1620, span: 58 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'left', 'split', 'centre', 'cogs', 'bank', 'split', 'right', 'centre'] },
  anchors: {
    'lanterns.wake': 165,
    'lanterns.row': 225,
    'lanterns.garden': 411,
    'lanterns.end': 491,
  },
  badge: { piece: 'vonarland.jump-2', motif: 'flower', offsets: [1.3, -1.7, 1.3] },
  silk: 'vonarland.jump-1',
  quiet: [],
}

// The long layout (decision 5.5 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json, moved into this track's
// frame and rounded to the metre, nine set-pieces of which eight are list
// A, four forks. It keeps today's grid and first 90 m (its first three and
// last points are today's). The field round the hall stays open: no
// set-piece stands within 100 m of it, and the dance floor of the finish
// straight is a linking beat with no kind. Every crossing of Áin,
// Merkislækur and the gully stream is a temporary festival ford, jump or
// bridge (owner decision D2). Names are working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'vonarland',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-vonarland.test.ts fails on an entry the
  // kinds now build or that names no piece. The course rules allow pending
  // only while this list is not empty: emptying it makes step b strict.
  pending: [
    'vonarland.northern-lights-tunnel',
  ],
  width: 17, difficulty: 2,
  description: v4.description,
  plan: [
    [80, -27], [-71, -6], [-169, -132], [9, -264], [-147, -402],
    [-167, -599], [26, -781], [-155, -984], [-185, -1204], [-342, -1439],
    [-186, -1568], [60, -1280], [201, -1366], [413, -1681], [563, -1851],
    [733, -1871], [783, -1711], [753, -1561], [634, -1385], [412, -1127],
    [316, -870], [581, -719], [799, -538], [823, -331], [833, -131],
    [773, 49], [653, 69], [513, 19], [438, -131], [428, -311],
    [403, -481], [328, -541], [248, -481], [258, -361], [277, -207],
    [273, -12], [155, -12],
  ],
  // Spans are Fable's (decision 5.5); ford spans cover the water within
  // 12 m of each channel. Until their kinds land, today's ramp and loop and
  // K1's big jump race and draw the air and orbit pieces, K3's wall the
  // carousel, and K4's ripple kind the accordion bridge and the bouncy
  // castle, and the pop kit the two paper burst-throughs. The tunnel is
  // inert, and the course rules list it as pending. The dance floor of the finish
  // straight is a linking beat with no kind (decision 5.5, piece 10).
  pieces: [
    { id: 'vonarland.flower-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 700, span: 140, costume: 'flower-jump' },
    { id: 'vonarland.northern-lights-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 1100, span: 320, costume: 'northern-lights-tunnel' },
    { id: 'vonarland.cream-cake', kind: 'dress', profile: 'pop', family: 'burst-through', start: 2300, span: 90, params: { style: 'tier' }, costume: 'cream-cake' },
    { id: 'vonarland.accordion-bridge', kind: 'ripple', profile: 'deck', family: 'bridge', start: 2660, span: 110, costume: 'accordion-bridge' },
    { id: 'vonarland.picture-screens', kind: 'dress', profile: 'pop', family: 'burst-through', list: 'B', start: 3330, span: 120, params: { style: 'screens', count: 3 }, costume: 'picture-screens' },
    { id: 'vonarland.ain-ford-1', kind: 'ford', profile: 'splash', start: 3540, span: 60 },
    { id: 'vonarland.waltz-loop', kind: 'orbit', profile: 'loop', family: 'loop', start: 3700, span: 190, costume: 'waltz-loop' },
    { id: 'vonarland.merkis-ford', kind: 'ford', profile: 'splash', start: 4192, span: 46 },
    { id: 'vonarland.mirror-ball-jump', kind: 'air', profile: 'big', family: 'big jump', start: 4400, span: 180, costume: 'mirror-ball-jump' },
    { id: 'vonarland.gully-ford', kind: 'ford', profile: 'splash', start: 4787, span: 46 },
    { id: 'vonarland.bouncy-castle', kind: 'ripple', profile: 'humps', family: 'bounce', start: 4840, span: 150, costume: 'bouncy-castle' },
    { id: 'vonarland.ain-ford-2', kind: 'ford', profile: 'splash', start: 5425, span: 50 },
    { id: 'vonarland.carousel', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 5990, span: 205, costume: 'carousel' },
  ],
  // Item rows clear of every piece and ford, one in each fork island on its
  // fast side. RaceItems still finds a row by an even pitch from 85 m
  // (src/race-items.ts), so the rows from 1,480 m on are off that pitch
  // until it finds rows by station.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 370, line: 'centre' }, { distance: 590, line: 'split' },
      { distance: 900, line: 'cogs' }, { distance: 1480, line: 'centre' }, { distance: 1602, line: 'left' },
      { distance: 1850, line: 'split' }, { distance: 2080, line: 'cogs' }, { distance: 2250, line: 'bank' },
      { distance: 2470, line: 'centre' }, { distance: 2850, line: 'split' }, { distance: 3050, line: 'cogs' },
      { distance: 3202, line: 'right' }, { distance: 3500, line: 'centre' }, { distance: 3960, line: 'split' },
      { distance: 4112, line: 'left' }, { distance: 4320, line: 'cogs' }, { distance: 4650, line: 'centre' },
      { distance: 5060, line: 'split' }, { distance: 5300, line: 'bank' }, { distance: 5560, line: 'cogs' },
      { distance: 5720, line: 'centre' }, { distance: 5912, line: 'right' }, { distance: 6280, line: 'split' },
      { distance: 6500, line: 'cogs' },
    ],
  },
  // Fable's fork stations (fable.md 4.5), the first moved from 1,570 m to
  // 1,530 m: at 1,570 m its island sat on an 88 m radius, under the 110 m
  // of rule 9. Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 1530, end: 1674, fastSide: -1 },
    { start: 3130, end: 3274, fastSide: 1 },
    { start: 4040, end: 4184, fastSide: -1 },
    { start: 5840, end: 5984, fastSide: 1 },
  ],
  // The lantern garden keeps today's stations, which lie on the bench road
  // inside Fable's Ljóskeragarðurinn (fable.md 6.3): the lap is today's up
  // to 165 m, the row lights 168 m from the hall and the garden hangs past
  // the first right bend.
  anchors: {
    'lanterns.wake': 165,
    'lanterns.row': 225,
    'lanterns.garden': 411,
    'lanterns.end': 491,
  },
  badge: { piece: 'vonarland.flower-jump', motif: 'flower', offsets: [1.3, -1.7, 1.3] },
  silk: 'vonarland.mirror-ball-jump',
  quiet: [],
  notes: [
    'Áin is crossed at 2,714 m (the accordion bridge), 3,561 m (ford), 4,486 m (the mirror-ball jump) and 5,456 m (ford); Merkislækur at 770 m (the flower jump) and 4,215 m (ford); the gully stream at 4,810 m (ford). All are temporary festival crossings.',
    'The lap follows real Road 624 near 6,275-6,530 m and the hall lane near 6,655-6,705 m; everything else is festival lane. The field round the hall stays open.',
  ],
}
