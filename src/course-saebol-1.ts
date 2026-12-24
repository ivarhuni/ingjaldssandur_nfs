import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// The gulls and windsocks stand at these stations; their quiet zones
// follow them.
const gulls = 960, socks = 1190

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'saebol-1',
  width: 17, difficulty: 2,
  description: tr('Race past the three farms, turn left on the climb and swing back along the bay.',
    'Þjóttu fram hjá bæjunum þremur, beygðu til vinstri í brekkunni og fylgdu víkinni heim.'),
  plan: [
    [-76, -45], [41, -50], [182, 30], [337, 65], [263, 277],
    [65, 403], [147, 600], [319, 706], [398, 498], [351, 354],
    [518, 261], [479, 137], [600, -18], [519, -168],
    [335, -103], [156, -142], [-126, -245], [-266, -193], [-272, -59],
  ],
  pieces: [
    { id: 'saebol-1.ford-1', kind: 'ford', profile: 'splash', start: 430, span: 64 },
    { id: 'saebol-1.jump-1', kind: 'air', profile: 'ramp', start: 1290, span: 132 },
    { id: 'saebol-1.ford-2', kind: 'ford', profile: 'splash', start: 1650, span: 55 },
    // Moved up the lap from 2,130 m to make room for the whale on the shore (network version 9).
    { id: 'saebol-1.jump-2', kind: 'air', profile: 'ramp', start: 1797, span: 108 },
    { id: 'saebol-1.whale', kind: 'orbit', profile: 'whale', start: 2090, span: 180 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'right', 'centre', 'cogs', 'split', 'centre', 'bank', 'split', 'left', 'cogs'] },
  anchors: {
    'gulls.line': gulls,
    windsocks: socks,
  },
  badge: { piece: 'saebol-1.jump-1', motif: 'churn', offsets: [0, 0, 0] },
  silk: 'saebol-1.jump-2',
  quiet: [
    { name: 'Carved gulls', start: gulls + 26, end: gulls + 160, lateral: -14 },
    { name: 'Cod windsock', start: socks, end: socks, lateral: 34 },
    { name: 'Cod windsock', start: socks + 44, end: socks + 44, lateral: 22 },
    { name: 'Cod windsock', start: socks + 90, end: socks + 90, lateral: 36 },
  ],
}

// The gulls of the long layout perch on the fence of Fable's linking beat
// (Girðingarmáfarnir, 2,100-2,300 m), 31 m after a centre row as on
// today's lap; the cod windsocks stand at the mouth of the cod tunnel they
// grow into at track step b. Their quiet zones follow them.
const gulls5 = 2100, socks5 = 1580

// The long layout (decision 5.6 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json, moved into this track's
// frame and rounded to the metre, nine set-pieces of which eight are list
// A, three forks. It keeps today's grid and first 90 m (its first three and
// last points are today's). The beach run is temporary festival fencing on
// the turf behind the pale strand, 33-48 m from the mapped shoreline, with
// no terrain edit (owner decision D4): the strand stays pale and unpaved.
// Every crossing of Áin and Merkislækur is a temporary festival ford or
// raft (D2). No lighthouse is built at Sæbólsvík (D8): the corkscrew and
// the big jump wear red-and-white hoops and lanterns instead. Names are
// working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'saebol-1',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-saebol-1.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'saebol-1.cod-tunnel', 'saebol-1.driftwood-beach',
  ],
  width: 17, grade: .074, difficulty: 2,
  description: v4.description,
  plan: [
    [-76, -45], [41, -50], [182, 30], [386, 113], [404, 368],
    [113, 586], [168, 926], [303, 956], [378, 786], [444, 307],
    [701, 176], [882, 252], [759, 575], [849, 819], [1062, 965],
    [1266, 636], [967, 442], [1171, 296], [1227, 42], [1080, -136],
    [863, -244], [623, -204], [403, -174], [190, -139], [68, -164],
    [-126, -262], [-247, -324], [-367, -274], [-407, -154], [-337, -74],
    [-272, -59],
  ],
  // Spans are Fable's (decision 5.6). The air, orbit, bank and ripple kinds
  // pose their pieces, and the pop kit the churn stand; the tunnel and the
  // beach run are inert until their kind lands, and the course rules list
  // them as pending.
  pieces: [
    { id: 'saebol-1.churn-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 770, span: 130, costume: 'churn-jump' },
    { id: 'saebol-1.churn-stand', kind: 'dress', profile: 'pop', family: 'burst-through', list: 'B', start: 1330, span: 165, params: { style: 'pins', count: 10 }, costume: 'churn-stand' },
    { id: 'saebol-1.cod-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 1580, span: 320, costume: 'cod-tunnel' },
    { id: 'saebol-1.net-loop', kind: 'orbit', profile: 'loop', family: 'loop', start: 2560, span: 190, costume: 'net-loop' },
    { id: 'saebol-1.merkis-ford', kind: 'ford', profile: 'splash', start: 3018, span: 46 },
    { id: 'saebol-1.raft-hop', kind: 'ripple', profile: 'deck', family: 'bridge', start: 3140, span: 190, costume: 'raft-hop' },
    { id: 'saebol-1.hoop-corkscrew', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 4040, span: 140, costume: 'hoop-corkscrew' },
    { id: 'saebol-1.lantern-leap', kind: 'air', profile: 'big', family: 'big jump', start: 4390, span: 180, costume: 'lantern-leap' },
    { id: 'saebol-1.river-mouth-ford', kind: 'ford', profile: 'splash', start: 4740, span: 50 },
    { id: 'saebol-1.driftwood-beach', kind: 'dress', profile: 'run', family: 'boost run', start: 4850, span: 400, costume: 'driftwood-beach' },
    { id: 'saebol-1.bowl', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 5805, span: 385, costume: 'bowl' },
  ],
  // Item rows clear of every piece and ford, one in each fork island on its
  // fast side, and a centre strip 31 m before the gulls' line as on
  // today's lap. RaceItems still finds a row by an even pitch from 85 m
  // (src/race-items.ts); every row but the one between the river-mouth
  // ford and the beach run sits within reach of the 255 m pitch, whose mark
  // falls on the beach run. Rows will be found by station in E2.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 340, line: 'centre' }, { distance: 607, line: 'right' },
      { distance: 940, line: 'split' }, { distance: 1105, line: 'cogs' }, { distance: 1300, line: 'bank' },
      { distance: 1540, line: 'cogs' }, { distance: 1920, line: 'split' }, { distance: 2069, line: 'centre' },
      { distance: 2380, line: 'cogs' }, { distance: 2535, line: 'bank' }, { distance: 2890, line: 'centre' },
      { distance: 3100, line: 'cogs' }, { distance: 3400, line: 'split' }, { distance: 3570, line: 'left' },
      { distance: 3910, line: 'cogs' }, { distance: 4215, line: 'centre' }, { distance: 4335, line: 'cogs' },
      { distance: 4660, line: 'split' }, { distance: 4820, line: 'cogs' }, { distance: 5270, line: 'centre' },
      { distance: 5440, line: 'bank' }, { distance: 5622, line: 'right' },
    ],
  },
  // Fable's fork stations (fable.md 4.6), the first moved from 620 m to
  // 535 m: at 620 m its island covered the whole 90-150 m window before the
  // churn jump and left no clear road for the jump's approach marker
  // (rule 13). Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 535, end: 679, fastSide: 1 },
    { start: 3480, end: 3624, fastSide: -1 },
    { start: 5550, end: 5694, fastSide: 1 },
  ],
  anchors: {
    'gulls.line': gulls5,
    windsocks: socks5,
  },
  badge: { piece: 'saebol-1.churn-jump', motif: 'churn', offsets: [0, 0, 0] },
  silk: 'saebol-1.lantern-leap',
  quiet: [
    { name: 'Carved gulls', start: gulls5 + 26, end: gulls5 + 160, lateral: -14 },
    { name: 'Cod windsock', start: socks5, end: socks5, lateral: 34 },
    { name: 'Cod windsock', start: socks5 + 44, end: socks5 + 44, lateral: 22 },
    { name: 'Cod windsock', start: socks5 + 90, end: socks5 + 90, lateral: 36 },
  ],
  notes: [
    'Áin is crossed at 3,160, 3,241 and 3,311 m (the raft hop) and at 4,763 m (the river-mouth ford); Merkislækur at 3,041 m (a ford). All are temporary festival crossings.',
    'The lap follows real Road 624 near 350-400 m and the shore spur near 5,375-5,500 and 5,570-5,630 m; the gravel stays gravel. Everything else is festival lane.',
  ],
}
