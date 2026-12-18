import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// The straw greeter stands at this station; its quiet zone follows it.
const farmer = 446

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'hraun',
  width: 17, difficulty: 2,
  description: tr('Áin winds between the two banks. Brake for the uphill left and link the turns back to Hraun.',
    'Áin liðast milli bakkanna. Hemlaðu fyrir vinstribeygjuna uppi í brekkunni og tengdu beygjurnar heim að Hrauni.'),
  plan: [
    [8, -82], [44, 61], [1, 183], [108, 278], [15, 450],
    [207, 493], [289, 264], [193, 124], [364, -6], [340, -183],
    [184, -232], [153, -489], [209, -664], [101, -802], [-100, -815],
    [-259, -737], [-160, -573], [-213, -449], [-100, -369], [-16, -208],
  ],
  pieces: [
    { id: 'hraun.ford-1', kind: 'ford', profile: 'splash', start: 467, span: 44 },
    { id: 'hraun.jump-1', kind: 'air', profile: 'ramp', start: 735, span: 122 },
    { id: 'hraun.loop', kind: 'orbit', profile: 'loop', start: 1542, span: 186 },
    { id: 'hraun.ford-2', kind: 'ford', profile: 'splash', start: 1850, span: 54 },
    { id: 'hraun.jump-2', kind: 'air', profile: 'ramp', start: 2700, span: 138 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'cogs', 'bank', 'right', 'split', 'centre', 'left', 'cogs', 'bank', 'centre'] },
  anchors: {
    'mitten.farmer': farmer,
    'mitten.catch': 467,
    'mitten.drop': 516,
  },
  badge: { piece: 'hraun.jump-1', motif: 'lava', offsets: [-1.2, 1.7, 0] },
  silk: 'hraun.jump-2',
  quiet: [
    { name: 'Straw greeter', start: farmer, end: farmer, lateral: 24 },
  ],
}

// The straw greeter of the long layout stands just before the first ford
// of Áin; the mitten is caught at that ford, as today.
const farmer5 = 355

// The long layout (decision 5.4 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json moved to Hraun's pin,
// ten set-pieces of which nine are list A, four forks. It keeps today's grid
// and its first 90 m. Every crossing of Áin and Þverá is a temporary
// festival ford, jump, swing or bridge (owner decision D2); no real fire is
// used anywhere on the lap. Names are working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'hraun',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-hraun.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'hraun.troll-tunnel',
  ],
  width: 17, difficulty: 2,
  description: v4.description,
  plan: [
    [8.06, -81.6], [44.06, 61.4], [1.06, 183.4], [114.06, 262.4], [175.06, 337.4],
    [73.06, 486.4], [184.06, 597.4], [195.06, 711.4], [75.06, 776.4], [10.06, 876.4],
    [55.06, 986.4], [130.06, 1056.4], [125.06, 1186.4], [165.06, 1346.4], [270.06, 1486.4],
    [380.06, 1426.4], [370.06, 1266.4], [329.06, 1143.4], [262.06, 968.4], [364.06, 787.4],
    [481.06, 612.4], [394.06, 456.4], [509.06, 305.4], [408.06, 176.4], [307.06, 94.4],
    [235.06, -60.6], [423.06, -147.6], [312.06, -302.6], [421.06, -397.6], [305.06, -536.6],
    [149.06, -624.6], [113.06, -747.6], [214.06, -894.6], [121.06, -974.6], [210.06, -1156.6],
    [47.06, -1283.6], [-151.94, -1130.6], [-68.94, -988.6], [-174.94, -850.6], [-343.94, -730.6],
    [-255.94, -621.6], [-396.94, -480.6], [-224.94, -365.6], [-120.94, -274.6], [-15.94, -207.6],
  ],
  // Spans are Fable's (decision 5.4) except where a note says why. The air,
  // orbit and bank kinds pose and draw their pieces: the swing as a crane,
  // the lava twist as a roll, the wall, chute and slalom as banked road.
  // Until the simulation reads carry from the kinds (E2), the race carries
  // every air piece on the ramp's arc and every orbit piece, the roll too,
  // at the ring's floor. The dress tunnel is inert, and the course rules
  // list it as pending.
  pieces: [
    { id: 'hraun.mitten-ford', kind: 'ford', profile: 'splash', start: 376, span: 46 },
    // 520-655 m rather than Fable's 520-600 m (G3): an 84 m bend at
    // 605-638 m brakes the speed plans under the 28 m/s floor within 120 m
    // of the touchdown of a shorter swing. The crane now carries the car
    // through that bend, so the floor holds there and the plans have
    // recovered by the touchdown at 641.5 m. 130 m is the shortest clean
    // span (128 m leaves one rival 0.3 m/s under); 135 m holds 5 m of margin.
    { id: 'hraun.mitten-swing', kind: 'air', profile: 'swing', family: 'carry', start: 520, span: 135, params: { carrier: 'mitten' }, lap2: { count: 2 }, costume: 'mitten-swing' },
    { id: 'hraun.ain-ford', kind: 'ford', profile: 'splash', start: 895, span: 46 },
    { id: 'hraun.lava-rock-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 1370, span: 130, costume: 'lava-rock' },
    { id: 'hraun.valley-head-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 1700, span: 180, costume: 'valley-head-wall' },
    { id: 'hraun.lava-chute', kind: 'bank', profile: 'pipe', family: 'half-pipe', start: 1960, span: 250, costume: 'lava-chute' },
    { id: 'hraun.ember-ring', kind: 'air', profile: 'big', family: 'big jump', start: 3120, span: 140, costume: 'ember-ring' },
    // From 3,370 m to 3,880 m rather than Fable's 3,890 m (rule 13 on the
    // full list): the Brekka-view jump's approach marker needs clear road
    // 90-150 m before it, and the slalom covered all of it. Any end up to
    // 3,884 m passes; 3,880 m holds 4 m of margin.
    { id: 'hraun.lava-slalom', kind: 'bank', profile: 'berm', family: 'slalom', list: 'B', start: 3370, span: 510, costume: 'lava-slalom' },
    { id: 'hraun.brekka-view-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 3975, span: 140, costume: 'brekka-view' },
    { id: 'hraun.lava-twist', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 5250, span: 140, costume: 'lava-twist' },
    { id: 'hraun.stepping-stones', kind: 'ford', profile: 'splash', start: 5395, span: 45 },
    // 5,845-6,020 m rather than Fable's 5,860-6,050 m (rule 17 on the full
    // list only): ending at 6,050 m the ring was the fifth piece within its
    // visibility distance of the grid at 90-110 m, beside the mitten swing,
    // the ember ring, the list-B lava slalom and the troll tunnel. Starting
    // 15 m early keeps 175 m of ring (radius 18.55 m); a start before
    // 5,842 m sits on a 141 m radius (rule 6). Back to 5,860-6,050 m if the
    // slalom is dropped or rule 17 changes: list A passes at Fable's span.
    { id: 'hraun.troll-ring', kind: 'orbit', profile: 'loop', family: 'loop', start: 5845, span: 175, combo: true, costume: 'troll-ring' },
    { id: 'hraun.troll-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 6070, span: 150, costume: 'troll-tunnel' },
  ],
  // Item rows clear of every piece and ford, one in the middle of each
  // fork island on its fast side. The second row is the mitten's strip,
  // 55 m before the straw greeter, as today's strip is 80 m before it.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 300, line: 'centre' }, { distance: 470, line: 'cogs' },
      { distance: 690, line: 'split' }, { distance: 850, line: 'cogs' }, { distance: 1040, line: 'centre' },
      { distance: 1207, line: 'right' }, { distance: 1580, line: 'cogs' }, { distance: 1920, line: 'centre' },
      { distance: 2290, line: 'split' }, { distance: 2500, line: 'cogs' }, { distance: 2700, line: 'bank' },
      { distance: 2882, line: 'left' }, { distance: 3040, line: 'cogs' }, { distance: 3310, line: 'centre' },
      { distance: 3930, line: 'cogs' }, { distance: 4190, line: 'split' }, { distance: 4332, line: 'right' },
      { distance: 4560, line: 'cogs' }, { distance: 4760, line: 'centre' }, { distance: 4977, line: 'left' },
      { distance: 5160, line: 'cogs' }, { distance: 5520, line: 'split' }, { distance: 5700, line: 'cogs' },
      { distance: 5800, line: 'centre' },
    ],
  },
  // Fable's fork stations (fable.md 4.4), two of them moved. The first
  // opens at 1,135 m rather than 1,180 m (rule 13): from 1,180 m its island
  // covered all of the lava-rock jump's marker window at 1,220-1,280 m.
  // The fourth opens at 4,905 m rather than 4,980 m (rule 9): its island
  // reached a 97 m bend at 5,060-5,080 m, under the 110 m a fork needs.
  // Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 1135, end: 1279, fastSide: 1 },
    { start: 2810, end: 2954, fastSide: -1 },
    { start: 4260, end: 4404, fastSide: 1 },
    { start: 4905, end: 5049, fastSide: -1 },
  ],
  anchors: {
    'mitten.farmer': farmer5,
    'mitten.catch': 376,
    'mitten.drop': 425,
  },
  badge: { piece: 'hraun.lava-rock-jump', motif: 'lava', offsets: [-1.2, 1.7, 0] },
  silk: 'hraun.brekka-view-jump',
  // The straw greeter as today, and the stone faces Fable puts in the troll
  // tunnel's boulders on both sides of the road (decision 5.4). Step b's
  // art keeps the faces inside these spans.
  quiet: [
    { name: 'Straw greeter', start: farmer5, end: farmer5, lateral: 24 },
    { name: 'Troll stone faces', start: 6070, end: 6220, lateral: -12 },
    { name: 'Troll stone faces', start: 6070, end: 6220, lateral: 12 },
  ],
  notes: [
    'Áin is crossed at 399 m (the mitten ford), 918 m (a festival ford), 1,460 m (under the lava-rock jump) and 5,409 m (the stepping stones); Þverá at 556 m under the mitten swing and at 2,637 m on a plain festival bridge.',
    'Fable places the troll tunnel among the Stóruhraun landslide hummocks on the west bank between Brekka and Hraun: an inference from docs/farm-reference.md:34, labelled as festival scenery. The ember ring and the lava seams are paper lanterns; no real fire is used.',
  ],
}
