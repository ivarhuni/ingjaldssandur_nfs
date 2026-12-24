import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'astun',
  width: 18, grade: .062, difficulty: 1,
  description: tr('Swing wide around Samkomuhúsið, follow 624 and dive back across the meadows.',
    'Taktu víðan sveig kringum Samkomuhúsið, fylgdu vegi 624 og þjóttu heim yfir túnin.'),
  plan: [
    [55, 53], [-104, 25], [-162, 193], [-70, 331], [-151, 530],
    [-16, 654], [214, 610], [247, 456], [231, 262], [390, 228],
    [449, 421], [600, 563], [721, 420], [594, 282], [521, 153],
    [552, 2], [385, -42], [205, 44],
  ],
  pieces: [
    { id: 'astun.jump-1', kind: 'air', profile: 'ramp', start: 449, span: 132 },
    { id: 'astun.ford-1', kind: 'ford', profile: 'splash', start: 1104, span: 46 },
    { id: 'astun.jump-2', kind: 'air', profile: 'ramp', start: 1600, span: 112 },
    { id: 'astun.ford-2', kind: 'ford', profile: 'splash', start: 2266, span: 62 },
    // The double helix of silage pipe on the run home (network version 9).
    { id: 'astun.helix', kind: 'orbit', profile: 'helix', start: 2428, span: 198 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'split', 'left', 'cogs', 'centre', 'bank', 'right', 'split', 'centre'] },
  anchors: {
    'garden.open': 185,
    'garden.choose': 270,
    'garden.peak': 286,
    'garden.close': 449,
  },
  badge: { piece: 'astun.jump-2', motif: 'bunting', offsets: [-1.6, 1.6, -1.6] },
  silk: 'astun.jump-1',
  quiet: [],
}

// The pinwheel garden of the long layout lines the first bend (fable.md
// 6.3): its four masts stand 165-287 m, between the grid and the bunting
// jump, where the garden closes.
const peak5 = 110

// The long layout (decision 5.2 in .studio/t3/tracks/decision.md): Fable's
// polygon (fable.md appendix A, .studio/t3/tracks/fable/routes.json) in
// this circuit's local frame, nine set-pieces of which seven are list A,
// four forks. It keeps today's grid and first 90 m. Every crossing of Áin
// and its side streams is a temporary festival ford, jump or bridge (owner
// decision D2). The lap runs the east bank of Áin north of Villingadalur on
// a festival lane where no road is mapped, and joins Road 624 for the run
// home. Names are working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'astun',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-astun.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'astun.pinwheel-tunnel',
  ],
  width: 18, grade: .062, difficulty: 1,
  description: v4.description,
  plan: [
    [55.4, 53.2], [-103.6, 25.2], [-161.6, 193.2], [-69.6, 320.2], [-138.6, 551.2],
    [-18.6, 677.2], [-50.6, 999.2], [49.4, 1226.2], [293.4, 1151.2], [394.4, 1358.2],
    [559.4, 1361.2], [777.4, 1274.2], [840.4, 1083.2], [729.4, 898.2], [510.4, 821.2],
    [501.4, 649.2], [686.4, 598.2], [908.4, 499.2], [849.4, 290.2], [746.4, 86.2],
    [772.4, -117.8], [767.4, -317.8], [727.4, -517.8], [657.4, -697.8], [547.4, -857.8],
    [407.4, -907.8], [287.4, -817.8], [242.4, -647.8], [257.4, -457.8], [277.4, -257.8],
    [287.4, -87.8], [357.4, 92.2], [439.4, 237.2], [510.4, 477.2], [316.4, 575.2],
    [205.4, 428.2], [258.4, 249.2], [205.4, 44.2],
  ],
  // Spans are Fable's (decision 5.2). The orbit kind draws the wind twist
  // as a roll and carries it at the ring's floor; the bank kind draws and
  // poses the chute and the wind wall. The hay blower flies the big jump's
  // arc with its default apex. The ripple kind poses and draws the seesaw
  // bridge over Merkislækur; the dress pieces are inert until their kind
  // lands, and the course rules list them as pending.
  pieces: [
    { id: 'astun.bunting-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 300, span: 120, costume: 'bunting-jump' },
    { id: 'astun.side-stream-ford', kind: 'ford', profile: 'splash', start: 1045, span: 46 },
    { id: 'astun.pinwheel-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 1100, span: 170, costume: 'pinwheel-tunnel' },
    { id: 'astun.brekka-ford', kind: 'ford', profile: 'splash', start: 1845, span: 55 },
    { id: 'astun.chute', kind: 'bank', profile: 'pipe', family: 'half-pipe', start: 2330, span: 260, costume: 'chute' },
    { id: 'astun.gully-jump', kind: 'air', profile: 'ramp', family: 'jump', list: 'B', start: 3520, span: 140, costume: 'gully-jump' },
    { id: 'astun.wind-loop', kind: 'orbit', profile: 'loop', family: 'loop', start: 3800, span: 190, costume: 'wind-loop' },
    { id: 'astun.hay-blower', kind: 'air', profile: 'big', family: 'cannon', start: 4500, span: 190, costume: 'hay-blower' },
    { id: 'astun.wind-twist', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 5100, span: 140, costume: 'wind-twist' },
    { id: 'astun.seesaw-bridge', kind: 'ripple', profile: 'deck', family: 'bridge', list: 'B', start: 5630, span: 70, params: { style: 'seesaw' }, costume: 'seesaw-bridge' },
    { id: 'astun.wind-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 6175, span: 320, costume: 'wind-wall' },
  ],
  // Twenty-four item rows (fable.md 6.2), about one every 290 m, at least
  // 25 m clear of every piece and ford, one in the middle of each fork
  // island on its fast side. RaceItems still finds a row by an even pitch
  // set by the second row (src/race-items.ts), which the bunting jump
  // covers at this spacing; these rows wait for a lookup by station.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 445, line: 'centre' }, { distance: 665, line: 'split' },
      { distance: 950, line: 'bank' }, { distance: 1295, line: 'cogs' }, { distance: 1492, line: 'left' },
      { distance: 1800, line: 'centre' }, { distance: 2060, line: 'split' }, { distance: 2300, line: 'cogs' },
      { distance: 2640, line: 'bank' }, { distance: 2992, line: 'right' }, { distance: 3260, line: 'centre' },
      { distance: 3480, line: 'split' }, { distance: 3700, line: 'cogs' }, { distance: 4100, line: 'centre' },
      { distance: 4337, line: 'left' }, { distance: 4720, line: 'split' }, { distance: 4980, line: 'cogs' },
      { distance: 5270, line: 'bank' }, { distance: 5560, line: 'centre' }, { distance: 5830, line: 'split' },
      { distance: 6102, line: 'right' }, { distance: 6525, line: 'cogs' }, { distance: 6720, line: 'centre' },
    ],
  },
  // Fable's fork stations (fable.md 4.2), the third moved from 4,350 m to
  // 4,265 m: from 4,350 m its island covered all of the hay blower's
  // approach-marker window, 90-150 m before it (rule 13). Fast sides
  // alternate and stay the same on both laps.
  forks: [
    { start: 1420, end: 1564, fastSide: -1 },
    { start: 2920, end: 3064, fastSide: 1 },
    { start: 4265, end: 4409, fastSide: -1 },
    { start: 6030, end: 6174, fastSide: 1 },
  ],
  // The garden keeps today's shape: a side is chosen over 85 m that end
  // 16 m before the first wheel peaks, and it closes at the bunting jump.
  anchors: {
    'garden.open': peak5 - 101,
    'garden.choose': peak5 - 16,
    'garden.peak': peak5,
    'garden.close': 300,
  },
  badge: { piece: 'astun.bunting-jump', motif: 'bunting', offsets: [-1.6, 1.6, -1.6] },
  silk: 'astun.hay-blower',
  // No person- or animal-shaped prop stands within 30 m of the road.
  quiet: [],
  notes: [
    'Áin is crossed at 1,872 m (Brekkuvað) and 4,594 m (the hay blower), the side-valley stream at 1,068 m, the gully stream at 3,583 m (the gully jump) and Merkislækur at 5,663 m (the seesaw bridge), all on temporary festival fords, jumps and bridges.',
    'The lap runs on festival lanes except 2,015-2,110 m on the Brekka lane and 6,490-6,690 m on Road 624. It passes 18.6 m from the footprint of the old Álfadalur cellar at 939 m, on the bench at 420-1,045 m, which carries no festival structure.',
  ],
}
