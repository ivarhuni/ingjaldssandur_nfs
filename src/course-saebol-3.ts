import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'saebol-3',
  width: 16.5, difficulty: 3,
  description: tr('Follow 624 towards the strip. Brake early for the tight left just before the finish.',
    'Fylgdu vegi 624 að flugbrautinni. Hemlaðu tímanlega fyrir kröppu vinstribeygjuna rétt fyrir mark.'),
  plan: [
    [-35, 59], [91, 31], [251, 12], [280, 212], [458, 325],
    [515, 534], [704, 596], [878, 495], [745, 327], [832, 194],
    [716, 65], [505, 18], [618, -145], [464, -291], [264, -130],
    [145, -295], [-108, -267], [-138, -92], [-150, 87],
  ],
  pieces: [
    { id: 'saebol-3.jump-1', kind: 'air', profile: 'ramp', start: 420, span: 115 },
    { id: 'saebol-3.ford-1', kind: 'ford', profile: 'splash', start: 1093, span: 52 },
    { id: 'saebol-3.jump-2', kind: 'air', profile: 'ramp', start: 1568, span: 141 },
    { id: 'saebol-3.ford-2', kind: 'ford', profile: 'splash', start: 2160, span: 60 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'right', 'split', 'bank', 'centre', 'cogs', 'split', 'centre', 'left', 'cogs'] },
  anchors: {
    'parade.meadow': 426,
    'parade.view': 961,
    'parade.wagon': 1092,
  },
  links: { 'parade.ford': 'saebol-3.ford-1' },
  badge: { piece: 'saebol-3.jump-2', motif: 'post', offsets: [1.6, -1.6, 1.6] },
  silk: 'saebol-3.jump-1',
  quiet: [],
}

// The parade's tractor watches from the meadow turn (Skrúðgangan).
const meadow5 = 930

// The long layout (decision 5.8 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json moved to Sæból 3's pin,
// ten set-pieces of which nine are list A, four forks. It keeps today's grid
// and its first 90 m. Every crossing of Áin and its side streams is a
// temporary festival ford or jump (owner decision D2). Every Massey Ferguson
// on the lap is red with steel window frames and a roof. Names are working
// names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'saebol-3',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-saebol-3.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'saebol-3.hay-wagon',
  ],
  width: 16.5, difficulty: 3,
  description: v4.description,
  plan: [
    [-35.3, 58.8], [90.7, 30.8], [250.7, 11.8], [277.7, 181.8], [360.7, 413.8],
    [430.7, 623.8], [530.7, 743.8], [650.7, 663.8], [660.7, 463.8], [563.7, 160.8],
    [710.7, -79.2], [1017.7, 39.8], [849.7, 254.8], [781.7, 484.8], [1023.7, 666.8],
    [990.7, 883.8], [779.7, 1044.8], [1002.7, 1217.8], [1067.7, 1449.8], [1050.7, 1713.8],
    [950.7, 1943.8], [780.7, 2033.8], [610.7, 2033.8], [520.7, 1893.8], [505.7, 1728.8],
    [508.7, 1538.8], [494.7, 1382.8], [471.7, 1151.8], [223.7, 1262.8], [63.7, 1044.8],
    [233.7, 767.8], [-1.3, 625.8], [-69.3, 423.8], [-119.3, 273.8], [-189.3, 148.8],
    [-299.3, 63.8], [-389.3, -76.2], [-409.3, -226.2], [-319.3, -326.2], [-209.3, -316.2],
    [-138.3, -196.2], [-138.3, -92.2], [-150.3, 86.8],
  ],
  // Spans are Fable's (decision 5.8) except where a note says why. The air,
  // orbit and bank kinds pose and draw their pieces: the tractor train as
  // wagon decks that only the ramp lane climbs, the bale conveyor as a belt,
  // the double screw as two rolls, the slalom, chute and last wall as banked
  // road. Until the simulation reads carry from the kinds (E2), the race
  // carries every air piece on the ramp's arc and every orbit piece, the
  // roll too, at the ring's floor. The dress tunnel is inert, and the course
  // rules list it as pending.
  pieces: [
    { id: 'saebol-3.road-post-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 370, span: 120, costume: 'road-post' },
    // Áin runs 6.7 m from the centre line at 1,248 m. The puppet wagon
    // closes its show at this splash, as today's wagon does at its ford.
    { id: 'saebol-3.wagon-ford', kind: 'ford', profile: 'splash', start: 1218, span: 50 },
    { id: 'saebol-3.hay-wagon', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 1290, span: 160, costume: 'hay-wagon' },
    { id: 'saebol-3.tyre-arch', kind: 'air', profile: 'big', family: 'big jump', start: 1760, span: 170, costume: 'tyre-arch' },
    { id: 'saebol-3.bale-chute', kind: 'bank', profile: 'pipe', family: 'half-pipe', start: 2700, span: 300, costume: 'bale-chute' },
    { id: 'saebol-3.gully-ford', kind: 'ford', profile: 'splash', start: 3410, span: 46 },
    // The ramp lane, from 2 m right of the centre line to the left edge,
    // climbs the wagon decks; the ground lane on the right passes. The
    // decks stand on the left because the held-accelerator line runs about
    // 3.9 m left of the centre here, so a held accelerator rides them. The
    // stations are the same on both laps.
    { id: 'saebol-3.tractor-train', kind: 'air', profile: 'deck', family: 'convoy', start: 3910, span: 210, params: { side: -1 }, costume: 'tractor-train' },
    { id: 'saebol-3.ain-ford', kind: 'ford', profile: 'splash', start: 4430, span: 48 },
    { id: 'saebol-3.double-screw', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 4790, span: 280, params: { turns: 2 }, costume: 'double-screw' },
    // At 5,350-5,640 m rather than Fable's 570-860 m (decision 5.8), for rule
    // 17 on the full list only. Anywhere from 570 m to 1,230 m this list-B
    // piece is the fifth piece in view: at 90-220 m beside the road-post
    // jump, the bale conveyor, the bench leap and the last wall; at 390-430 m
    // beside the road-post jump, the hay wagon, the tyre arch and the last
    // wall; at 1,350-1,460 m beside the road-post jump, the hay wagon, the
    // tyre arch and the bale chute. List A passes with Fable's stations.
    // Here the road bends both ways, so the berms lean three times (right at
    // 5,395 m, left at 5,553 m and 5,590 m), and the slalom fills the lap's
    // longest stretch without a set-piece, after the double screw. At
    // 3,070-3,360 m, right after the bale chute, the road bends one way and
    // the piece was a single banked bend. Back to 570-860 m if rule 17 gives
    // a berm a view reach of 300 m or less, or a list-A piece near the start
    // leaves the view.
    { id: 'saebol-3.post-slalom', kind: 'bank', profile: 'berm', family: 'slalom', list: 'B', start: 5350, span: 290, costume: 'post-slalom' },
    { id: 'saebol-3.merkislaekur-ford', kind: 'ford', profile: 'splash', start: 5815, span: 46 },
    { id: 'saebol-3.bale-conveyor', kind: 'air', profile: 'lift', family: 'carry', start: 6370, span: 370, combo: true, costume: 'bale-conveyor' },
    { id: 'saebol-3.bench-leap', kind: 'air', profile: 'big', family: 'big jump', start: 6790, span: 220, costume: 'bench-leap' },
    // The wall's art ends 57 m before the line: no carry and no pads. From
    // 7,805 m rather than Fable's 7,815 m (the bank kind's own rule): over
    // 75 m its ramps leave 13 m at full height, under the 20 m a wall needs.
    // 7,808 m is the latest start that passes; 7,805 m holds 3 m of margin.
    // An end past 7,890 m comes within 100 m of a farm footprint (rule 15).
    { id: 'saebol-3.last-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 7805, span: 85, costume: 'last-wall' },
  ],
  // Item rows at least 25 m clear of every piece and ford, one in the
  // middle of each fork island on its fast side. The first split row is
  // the parade's strip, before the puppet wagon.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 300, line: 'centre' }, { distance: 530, line: 'cogs' },
      { distance: 720, line: 'bank' }, { distance: 900, line: 'centre' }, { distance: 1100, line: 'split' },
      { distance: 1594, line: 'right' }, { distance: 1990, line: 'centre' }, { distance: 2300, line: 'cogs' },
      { distance: 2622, line: 'left' }, { distance: 3035, line: 'cogs' }, { distance: 3560, line: 'split' },
      { distance: 3800, line: 'cogs' }, { distance: 4170, line: 'bank' }, { distance: 4400, line: 'cogs' },
      { distance: 4622, line: 'right' }, { distance: 5130, line: 'centre' }, { distance: 5290, line: 'split' },
      { distance: 5690, line: 'cogs' }, { distance: 5900, line: 'centre' }, { distance: 6130, line: 'bank' },
      { distance: 6340, line: 'cogs' }, { distance: 7060, line: 'centre' }, { distance: 7232, line: 'left' },
      { distance: 7520, line: 'split' }, { distance: 7700, line: 'cogs' },
    ],
  },
  // Fable's fork stations (fable.md 4.8), two of them moved for rule 13.
  // The first opens at 1,522 m rather than 1,600 m: from 1,600 m its island
  // covered all of the tyre arch's marker window at 1,610-1,670 m. It may
  // open from 1,520 m (70 m after the hay wagon, rule 9) to 1,525 m (the
  // last start that frees 1,670 m). The third opens at 4,550 m rather than
  // 4,640 m: from 4,640 m its island covered all of the double screw's
  // marker window at 4,640-4,700 m; it may open from 4,548 m (70 m after the
  // Áin ford) to 4,555 m. Fast sides alternate and stay the same on both
  // laps.
  forks: [
    { start: 1522, end: 1666, fastSide: 1 },
    { start: 2550, end: 2694, fastSide: -1 },
    { start: 4550, end: 4694, fastSide: 1 },
    { start: 7160, end: 7304, fastSide: -1 },
  ],
  // Today's farm parade keeps its shape: the tractor in the meadow turn,
  // the strip, and the puppet wagon at the ford before Heyvagninn, which
  // step b grows out of it (fable.md 6.3).
  anchors: {
    'parade.meadow': meadow5,
    'parade.view': 1120,
    'parade.wagon': 1217,
  },
  links: { 'parade.ford': 'saebol-3.wagon-ford' },
  badge: { piece: 'saebol-3.road-post-jump', motif: 'post', offsets: [1.6, -1.6, 1.6] },
  silk: 'saebol-3.tyre-arch',
  // The drivers in the convoy's tractor cabs, over the ramp lane.
  quiet: [
    { name: 'Tractor drivers', start: 3910, end: 4120, lateral: -3 },
  ],
  notes: [
    'Áin runs beside the road at 1,248 m (the wagon ford) and is crossed at 1,849 m under the tyre arch and at 4,444 m on a festival ford; the gully stream at 3,433 m and Merkislækur at 5,838 m are festival fords.',
    'The lap uses Road 624 on 305-425 m and 4,740-5,345 m; the road-post jump and the double screw on it are festival installations. The tractor train runs on a hay-field lane, not on the public road.',
    'The lap passes 20 m from the footprint of the Sæból 1 house at 7,676 m and 24 m from the edge of the old airstrip, on festival lanes.',
  ],
}
