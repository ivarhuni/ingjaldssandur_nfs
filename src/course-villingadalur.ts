import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// The tern mobiles and the paper tern's race hang from these stations;
// their quiet zones follow them.
const mobiles = 250, ternStart = 1180, ternFinish = 1650

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'villingadalur',
  width: 16.5, grade: .064, difficulty: 3,
  description: tr('Charge past the ruins, cross Áin and link the bends on the way back up the east bank.',
    'Þjóttu fram hjá tóftunum. Áin er fram undan. Tengdu beygjurnar á leiðinni aftur upp austurbakkann.'),
  plan: [
    [-28, 87], [-33, -102], [-117, -272], [35, -364], [-63, -512],
    [-226, -456], [-323, -261], [-535, -355], [-607, -212], [-589, 53],
    [-710, 261], [-544, 536], [-319, 458], [-462, 297],
    [-428, 161], [-271, 99], [-191, 272], [-80, 352], [-15, 244],
  ],
  pieces: [
    { id: 'villingadalur.ford-1', kind: 'ford', profile: 'splash', start: 455, span: 46 },
    { id: 'villingadalur.jump-1', kind: 'air', profile: 'ramp', start: 750, span: 133 },
    { id: 'villingadalur.jump-2', kind: 'air', profile: 'ramp', start: 1854, span: 123 },
    { id: 'villingadalur.ford-2', kind: 'ford', profile: 'splash', start: 2514, span: 62 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'bank', 'cogs', 'split', 'left', 'centre', 'cogs', 'right', 'split', 'centre'] },
  anchors: {
    'terns.mobiles': mobiles,
    'tern.start': ternStart,
    'tern.launch': 1270,
    'tern.finish': ternFinish,
  },
  badge: { piece: 'villingadalur.jump-1', motif: 'turf', offsets: [0, -1.6, 0] },
  silk: 'villingadalur.jump-2',
  quiet: [
    { name: 'Tern mobile', start: mobiles, end: mobiles, lateral: -27 },
    { name: 'Tern mobile', start: mobiles + 34, end: mobiles + 34, lateral: 25 },
    { name: 'Tern mobile', start: mobiles + 86, end: mobiles + 86, lateral: -27 },
    { name: 'Paper tern', start: ternStart - 30, end: ternFinish + 70, lateral: -16 },
  ],
}

// The tern mobiles of the long layout hang over the rims of the gully
// chute, and the paper tern races down the long meadow straight inside the
// tern run (fable.md 6.3); their quiet zones follow them.
const mobiles5 = 375, ternStart5 = 880, ternFinish5 = 1330

// The long layout (decision 5.9 in .studio/t3/tracks/decision.md): Fable's
// polygon (fable.md appendix A, .studio/t3/tracks/fable/routes.json) in
// this circuit's local frame, with two edits, nine set-pieces, all list A,
// and four forks. It keeps today's grid and first 90 m, 80 m short of the
// ruins. Every crossing of Áin and its side streams other than the 624
// bridge is a temporary festival ford, jump or bridge (owner decision D2);
// no house is rebuilt at the ruins. Names are working names (D9).
//
// The two edits, for G3 (decision 7.2), each on one vertex:
// - After the skipping stones Fable's vertex at [-132.5, -764.9] turns the
//   road through a 77 m bend 20-60 m after the last skip, where every speed
//   plan brakes up to 3.7 m/s under the 28 m/s carry floor. The vertex
//   moves 15 m west and 45 m north and the next one, [-97.5, -654.9], goes:
//   the bend opens to 112 m, the four waters stay under the stones, and the
//   lap is 63 m shorter from there on.
// - The held-accelerator two-lap race took 394.2 s on Fable's polygon
//   (decision 3 caps it at 390 s and asks this lap to shorten). The finish
//   hook loses its vertex at [-79.5, 352.1], 92 m shorter, and the race
//   takes 386.2 s.
// Every station after the stones is Fable's moved 63 m earlier, on the same
// ground.
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'villingadalur',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-villingadalur.test.ts fails on an entry the
  // kinds now build or that names no piece. The course rules allow pending
  // only while this list is not empty: emptying it makes step b strict.
  pending: [
    'villingadalur.tern-run', 'villingadalur.tern-gates',
  ],
  width: 16.5, grade: .064, difficulty: 3,
  description: v4.description,
  plan: [
    [-27.5, 87.1], [-32.5, -101.9], [-116.5, -271.9], [75.5, -394.9], [1.5, -594.9],
    [-63.5, -767.9], [-128.5, -940.9], [-193.5, -1113.9], [-258.5, -1286.9], [-96.5, -1415.9],
    [-272.5, -1631.9], [-120.5, -1780.9], [-383.5, -1943.9], [-559.5, -1729.9], [-485.5, -1624.9],
    [-517.5, -1500.9], [-677.5, -1466.9], [-575.5, -1287.9], [-438.5, -1124.9], [-627.5, -916.9],
    [-572.5, -794.9], [-422.5, -774.9], [-262.5, -774.9], [-147.5, -719.9], [-132.5, -554.9],
    [-202.5, -454.9], [-372.5, -374.9], [-541.5, -344.9], [-661.5, -285.9], [-593.5, -31.9],
    [-603.5, 188.1], [-770.5, 450.1], [-438.5, 636.1], [-377.5, 800.1], [-291.5, 1043.1],
    [-154.5, 1067.1], [-0.5, 1084.1], [117.5, 975.1], [102.5, 852.1], [-49.5, 688.1],
    [-237.5, 633.1], [-425.5, 406.1], [-272.5, 185.1], [-190.5, 272.1], [-14.5, 244.1],
  ],
  // Spans are Fable's (decision 5.9). The air kind poses the two ramps, the
  // homeward big jump and both hop chains (five skips, seven on lap two;
  // three trampoline bounces of 4, 7 and 10 m, a fourth of 12 m on lap
  // two) and carries the car through them; the bank kind draws and poses
  // the gully chute and the riverbank wall. The two tern tunnels are dress
  // pieces, inert until their kind lands, and the course rules list them
  // as pending. The rope bridge over Áin at about 4,283 m is the base
  // road's own crossing until step b dresses it.
  pieces: [
    { id: 'villingadalur.gully-chute', kind: 'bank', profile: 'pipe', family: 'half-pipe', start: 300, span: 240, costume: 'gully-chute' },
    { id: 'villingadalur.turf-house-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 660, span: 130, costume: 'turf-house-jump' },
    { id: 'villingadalur.tern-run', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 880, span: 450, costume: 'tern-run' },
    { id: 'villingadalur.headland-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 2045, span: 120, costume: 'headland-jump' },
    { id: 'villingadalur.river-mouth-ford', kind: 'ford', profile: 'splash', start: 2310, span: 55 },
    { id: 'villingadalur.riverbank-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 2740, span: 90, costume: 'riverbank-wall' },
    { id: 'villingadalur.skipping-stones', kind: 'air', profile: 'hops', family: 'skip', start: 3590, span: 300, lap2: { count: 7 }, costume: 'skipping-stones' },
    { id: 'villingadalur.trampolines', kind: 'air', profile: 'hops', family: 'carry', start: 4717, span: 400, params: { count: 3, first: 4, last: 10 }, lap2: { count: 4, last: 12 }, costume: 'trampolines' },
    { id: 'villingadalur.side-stream-ford', kind: 'ford', profile: 'splash', start: 5536, span: 46 },
    { id: 'villingadalur.tern-gates', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 5787, span: 240, costume: 'tern-gates' },
    { id: 'villingadalur.homeward-jump', kind: 'air', profile: 'big', family: 'big jump', start: 7177, span: 160, costume: 'homeward-jump' },
    { id: 'villingadalur.last-ford', kind: 'ford', profile: 'splash', start: 7340, span: 60 },
  ],
  // Twenty-seven item rows (fable.md 6.2 asks 23 to 28), at least 45 m
  // clear of every piece and ford, one in the middle of each fork island on
  // its fast side, and none in the tight finish. RaceItems still finds a
  // row by an even pitch set by the second row (src/race-items.ts), which
  // the gully chute pushes to 600 m; most of these rows wait for a lookup
  // by station (E2).
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 600, line: 'centre' }, { distance: 835, line: 'split' },
      { distance: 1400, line: 'cogs' }, { distance: 1512, line: 'left' }, { distance: 1750, line: 'centre' },
      { distance: 1960, line: 'bank' }, { distance: 2240, line: 'cogs' }, { distance: 2470, line: 'split' },
      { distance: 2940, line: 'cogs' }, { distance: 3092, line: 'right' }, { distance: 3280, line: 'centre' },
      { distance: 3480, line: 'split' }, { distance: 3965, line: 'cogs' }, { distance: 4170, line: 'centre' },
      { distance: 4400, line: 'bank' }, { distance: 4620, line: 'split' }, { distance: 5200, line: 'cogs' },
      { distance: 5339, line: 'left' }, { distance: 5470, line: 'centre' }, { distance: 5690, line: 'split' },
      { distance: 6140, line: 'cogs' }, { distance: 6360, line: 'centre' }, { distance: 6580, line: 'bank' },
      { distance: 6800, line: 'split' }, { distance: 7009, line: 'right' }, { distance: 7500, line: 'cogs' },
    ],
  },
  // Fable's fork stations (fable.md 4.9), two moved. The first from
  // 1,480 m to 1,440 m: from 1,444 m on, its island reaches the 91 m bend
  // at 1,600 m, under the 110 m of rule 9. The fourth 60 m earlier than
  // Fable's: 5 m later, its island covers all of the homeward jump's
  // approach-marker window, 90-150 m before it (rule 13), so 5 m of that
  // road stay clear. Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 1440, end: 1584, fastSide: -1 },
    { start: 3020, end: 3164, fastSide: 1 },
    { start: 5267, end: 5411, fastSide: -1 },
    { start: 6937, end: 7081, fastSide: 1 },
  ],
  // The tern race keeps today's shape: the bird launches 90 m after the
  // player's start, and both finish at the end of the tern run.
  anchors: {
    'terns.mobiles': mobiles5,
    'tern.start': ternStart5,
    'tern.launch': ternStart5 + 90,
    'tern.finish': ternFinish5,
  },
  badge: { piece: 'villingadalur.turf-house-jump', motif: 'turf', offsets: [0, -1.6, 0] },
  silk: 'villingadalur.homeward-jump',
  quiet: [
    { name: 'Tern mobile', start: mobiles5, end: mobiles5, lateral: -27 },
    { name: 'Tern mobile', start: mobiles5 + 34, end: mobiles5 + 34, lateral: 25 },
    { name: 'Tern mobile', start: mobiles5 + 86, end: mobiles5 + 86, lateral: -27 },
    { name: 'Paper tern', start: ternStart5 - 30, end: ternFinish5 + 70, lateral: -16 },
  ],
  notes: [
    'Áin is crossed at 2,338 m (the river-mouth ford), 3,739, 3,830 and 3,869 m (the skipping stones), 4,283 m (the rope bridge), 7,260 m (the homeward jump) and 7,367 m (the last ford), on temporary festival fords, jumps and bridges, and near 6,228 m on the real 624 bridge. The gully stream is crossed at 418 m (the gully chute), Merkislækur at 3,623 m (the skipping stones) and the side-valley stream at 5,559 m (a festival ford).',
    'The lap runs on festival lanes except five stretches of Road 624 between about 4,660 and 6,380 m. It starts 80 m short of the ruin footings, which carry no structure.',
  ],
}
