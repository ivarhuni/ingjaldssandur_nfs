import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'alfadalur',
  width: 17, difficulty: 3,
  description: tr('Open up past the old cellar. Set up for a double turn on the climb back.',
    'Gefðu í fram hjá gamla kjallaranum. Búðu þig undir tvöfalda beygju á leiðinni aftur upp.'),
  plan: [
    [-41, -16], [88, -34], [247, -20], [375, 50], [291, 223],
    [429, 402], [634, 331], [571, 166], [665, 7], [478, -88],
    [376, -295], [285, -432], [109, -518], [-130, -460], [-84, -296],
    [108, -339], [217, -197], [68, -134], [-155, -154], [-171, 2],
  ],
  pieces: [
    { id: 'alfadalur.ford-1', kind: 'ford', profile: 'splash', start: 795, span: 54 },
    { id: 'alfadalur.jump-1', kind: 'air', profile: 'ramp', start: 1048, span: 111 },
    { id: 'alfadalur.loop', kind: 'orbit', profile: 'loop', start: 1264, span: 190 },
    { id: 'alfadalur.ford-2', kind: 'ford', profile: 'splash', start: 2180, span: 45 },
    { id: 'alfadalur.jump-2', kind: 'air', profile: 'ramp', start: 2720, span: 134 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'left', 'bank', 'split', 'cogs', 'right', 'centre', 'split', 'centre', 'cogs'] },
  anchors: {
    'stars.mobile': 245,
    'star.pickup': 2180,
    'star.deliver': 2350,
  },
  badge: { piece: 'alfadalur.jump-1', motif: 'lantern', offsets: [-1.5, 0, 1.5] },
  silk: 'alfadalur.jump-2',
  quiet: [],
}

// The long layout (decision 5.7 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json, moved to Álfadalur's
// pin, ten set-pieces of which eight are list A, three forks. It keeps
// today's grid and its first 90 m past the old cellar, whose footprint the
// road centre passes at 16.7 m (the shape rule asks for 16.5 m). Áin is
// crossed on festival pieces only: the star jump and the bridge of light.
// Names are working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'alfadalur',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-alfadalur.test.ts fails on an entry the
  // kinds now build or that names no piece. The course rules allow pending
  // only while this list is not empty: emptying it makes step b strict.
  pending: [
    'alfadalur.elf-hill-tunnel', 'alfadalur.waterfall-tunnel',
  ],
  width: 17, difficulty: 3,
  description: v4.description,
  plan: [
    [-41, -15.7], [88, -33.7], [247, -19.7], [269, -176.7], [105, -403.7],
    [-266, -505.7], [-68, -738.7], [241, -836.7], [321, -636.7], [338, -369.7],
    [659, -563.7], [837, -306.7], [766, -34.7], [494, 125.3], [689, 369.3],
    [931, 429.3], [845, 692.3], [1005, 920.3], [981, 1168.3], [881, 1368.3],
    [721, 1468.3], [561, 1268.3], [531, 1068.3], [544, 723.3], [570, 524.3],
    [425, 357.3], [281, 273.3], [141, 288.3], [21, 283.3], [-99, 278.3],
    [-177, 263.3], [-185, 206.3], [-169, 98.3], [-171, 2.3],
  ],
  // Spans are Fable's (decision 5.7). The air kind races and draws the
  // ramp and the big jump, the orbit kind the twist as a roll and the star
  // loop, the bank kind the elf wall and the hidden chute, and the ripple
  // kind the toadstool hop and the bridge of light. The two dress pieces are
  // inert, and the course rules list them as pending.
  pieces: [
    { id: 'alfadalur.elf-stone-twist', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 400, span: 140, costume: 'elf-stones' },
    { id: 'alfadalur.elf-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', list: 'B', start: 930, span: 120, costume: 'elf-wall' },
    { id: 'alfadalur.lantern-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 1570, span: 130, costume: 'lantern' },
    // Over Áin at 2,147 m. Today's star lift waits at its apex.
    { id: 'alfadalur.star-jump', kind: 'air', profile: 'big', family: 'big jump', start: 2030, span: 160, costume: 'star-arch' },
    { id: 'alfadalur.elf-hill-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 2640, span: 240, costume: 'elf-hill' },
    { id: 'alfadalur.toadstool-hop', kind: 'ripple', profile: 'humps', family: 'bounce', list: 'B', start: 2990, span: 130, costume: 'toadstools' },
    { id: 'alfadalur.star-loop', kind: 'orbit', profile: 'loop', family: 'loop', start: 3990, span: 190, costume: 'star-ring' },
    // Over Áin at 4,386 m: a glowing outline from 90 m that fills in under
    // the car, never an invisible bank.
    { id: 'alfadalur.bridge-of-light', kind: 'ripple', profile: 'deck', family: 'bridge', start: 4340, span: 70, costume: 'light-bridge' },
    { id: 'alfadalur.hidden-chute', kind: 'bank', profile: 'pipe', family: 'half-pipe', start: 4800, span: 280, costume: 'hidden-chute' },
    // Over the side-valley stream at 6,260 m. Pads only on its first 200 m
    // (5,890-6,090 m), clear of the 150 m before the 39 m hairpin behind
    // the falls, which is banked art (a berm) inside this span.
    { id: 'alfadalur.waterfall-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 5890, span: 440, costume: 'waterfall' },
  ],
  // Item rows at least 25 m clear of every piece, one in the middle of each
  // fork island on its fast side.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 300, line: 'centre' }, { distance: 600, line: 'split' },
      { distance: 852, line: 'left' }, { distance: 1110, line: 'cogs' }, { distance: 1330, line: 'centre' },
      { distance: 1500, line: 'bank' }, { distance: 1780, line: 'cogs' }, { distance: 1960, line: 'split' },
      { distance: 2270, line: 'centre' }, { distance: 2450, line: 'cogs' }, { distance: 2590, line: 'bank' },
      { distance: 2935, line: 'split' }, { distance: 3200, line: 'cogs' }, { distance: 3420, line: 'centre' },
      { distance: 3620, line: 'split' }, { distance: 3817, line: 'right' }, { distance: 4260, line: 'cogs' },
      { distance: 4500, line: 'centre' }, { distance: 4720, line: 'bank' }, { distance: 5150, line: 'split' },
      { distance: 5302, line: 'left' }, { distance: 5470, line: 'cogs' }, { distance: 5650, line: 'centre' },
      { distance: 5830, line: 'split' }, { distance: 6390, line: 'cogs' },
    ],
  },
  // Fable's fork stations (fable.md 4.7), the second moved from 3,800 m to
  // 3,745 m (rule 13): from 3,800 m its island covered all of the star
  // loop's approach-marker window at 3,840-3,900 m. The marker search
  // starts at 3,900 m, which is clear from any start up to 3,755 m (3,756 m
  // fails); 3,745 m holds 10 m of margin. Fast sides alternate and stay the
  // same on both laps.
  forks: [
    { start: 780, end: 924, fastSide: -1 },
    { start: 3745, end: 3889, fastSide: 1 },
    { start: 5230, end: 5374, fastSide: -1 },
  ],
  // The starlight mobile hangs where it does today, in Stjörnuóróinn
  // (240-300 m). The star lift keeps today's shape on the star jump: the
  // ride starts at the take-off and ends 170 m on, 10 m past the span.
  anchors: {
    'stars.mobile': 245,
    'star.pickup': 2030,
    'star.deliver': 2200,
  },
  badge: { piece: 'alfadalur.lantern-jump', motif: 'lantern', offsets: [-1.5, 0, 1.5] },
  silk: 'alfadalur.star-jump',
  // No person- or animal-shaped prop stands within 30 m of the road.
  quiet: [],
  notes: [
    'Áin is crossed at 2,147 m under the star jump and at 4,386 m on the bridge of light, both festival pieces; the side-valley stream at 6,260 m behind the waterfall.',
    'The lap uses Road 624 at 310-410, 5,285-5,445 and 5,545-5,670 m; everything else is festival lane. It passes the old cellar at 16.7 m, the Ástún house at 39 m and the Villingadalur ruins at 58 m with no structure near any of them.',
    "Álfadalsfoss is placed at the steepest reach of the side-valley stream, an inference from docs/farm-reference.md:38; the ledge behind the falls is a creative interpretation. The elf hill, the standing stones and the toadstools are festival scenery.",
  ],
}
