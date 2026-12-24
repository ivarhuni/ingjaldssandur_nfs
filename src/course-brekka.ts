import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// The sheep kites hang from this station; their quiet zones follow it.
const kites = 295

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'brekka',
  width: 18, grade: .075, difficulty: 1,
  description: tr('Pass the green roof on your right. Sweep down the valley and sprint over Áin on 624.',
    'Græna þakið er á hægri hönd. Áin er fram undan. Gefðu í yfir brúna á vegi 624.'),
  plan: [
    [98, 19], [12, 20], [-74, 2], [-109, -135], [-47, -268],
    [-161, -433], [-358, -458], [-440, -322], [-300, -180], [-186, 5],
    [-119, 218], [18, 242], [172, 259], [257, 405], [98, 505],
    [178, 652], [349, 590], [392, 431], [332, 286], [361, 85],
    [304, 10], [213, 23],
  ],
  pieces: [
    { id: 'brekka.jump-1', kind: 'air', profile: 'ramp', start: 417, span: 114 },
    { id: 'brekka.loop', kind: 'orbit', profile: 'loop', start: 996, span: 186 },
    // From the old bridge through the great cod, over the ford (network version 9).
    { id: 'brekka.cod', kind: 'air', profile: 'cod', start: 1290, span: 190 },
    { id: 'brekka.ford-1', kind: 'ford', profile: 'splash', start: 1372, span: 46 },
    { id: 'brekka.jump-2', kind: 'air', profile: 'ramp', start: 2420, span: 120 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'right', 'split', 'cogs', 'bank', 'centre', 'split', 'cogs', 'left', 'centre'] },
  anchors: {
    'bell.call': 290,
    'sheep.kites': kites,
    'bell.gate': 630,
  },
  links: { 'bell.ramp': 'brekka.jump-1' },
  badge: { piece: 'brekka.jump-1', motif: 'roof', offsets: [1.4, 0, 1.4] },
  silk: 'brekka.jump-2',
  quiet: [
    { name: 'Sheep kite', start: kites, end: kites, lateral: -23 },
    { name: 'Sheep kite', start: kites + 24, end: kites + 24, lateral: 26 },
    { name: 'Sheep kite', start: kites + 80, end: kites + 80, lateral: -18 },
  ],
}

// The sheep kites of the long layout fly over the first ford of Áin.
const kites5 = 680

// The long layout (decision 5.1 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json, ten set-pieces of which
// nine are list A, four forks. It keeps today's grid, its first 90 m and the
// green roof at station 119, and crosses the 624 bridge near 1,943 m.
// Every crossing of Áin other than that bridge is a temporary festival
// ford, jump or bridge (owner decision D2). The lap passes 18 m from the
// footprint of Hraun's barn on a festival lane; no set-piece stands within
// 100 m of a farm building (D8). Names are working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'brekka',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-brekka.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'brekka.wool-tunnel',
  ],
  width: 18, grade: .075, difficulty: 1,
  description: v4.description,
  plan: [
    [98, 19], [12, 20], [-74, 2], [-127, -135], [-37, -315],
    [-105, -531], [-286, -610], [-446, -502], [-405, -355], [-294, -170],
    [-176, 22], [-119, 218], [18, 242], [172, 259], [353, 336],
    [293, 596], [-157, 460], [-106, 823], [266, 951], [193, 1230],
    [77, 1366], [171, 1512], [120, 1670], [129, 1873], [143, 2131],
    [446, 2160], [459, 1908], [295, 1654], [453, 1564], [446, 1354],
    [666, 1216], [440, 922], [309, 798], [439, 595], [545, 391],
    [385, 193], [329, -1], [213, 23],
  ],
  // Fable's list-B bale hop is not on the card: with the pop kit built, its
  // two draws put the full list over rule 17's 36 draws a lap, and on the
  // east slope it would ride a 7.5% descent in a cutting rather than a flat
  // meadow deck. The Brekka step b lane may bring it back as a one-draw
  // piece within the budget.
  // Spans are Fable's (decision 5.1) except where a note says why. The air
  // and orbit kinds pose every air and orbit piece, the double loop as two
  // rings and the corkscrew as a roll, but until the display wiring (E1b)
  // the race still draws today's ramp and loop over them: the corkscrew as
  // a single ring and the double loop as one ring over both spans. The
  // bank and ripple kinds pose and draw their pieces, and the pop kit the
  // hay barn; the wool tunnel is inert, and the course rules list it as
  // pending.
  pieces: [
    // Provisional: at today's ramp station rather than Fable's 335 m, for
    // the items pitch only (no course rule fails at 335 m). RaceItems finds
    // a row by an even pitch, which puts the second row near 367 m, under
    // a ramp from 335 m. Back to 335 m when E2 finds rows by station.
    { id: 'brekka.green-roof-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 417, span: 115, costume: 'green-roof' },
    { id: 'brekka.kite-ford', kind: 'ford', profile: 'splash', start: 755, span: 46 },
    { id: 'brekka.side-stream-ford', kind: 'ford', profile: 'splash', start: 1257, span: 46 },
    { id: 'brekka.double-loop', kind: 'orbit', profile: 'loop', family: 'double loop', start: 1340, span: 380, params: { count: 2 }, costume: 'double-loop' },
    // Provisional: from 2,245 m rather than Fable's 2,230 m, for the items
    // pitch only, to leave the row before it on its pitch mark. Back to
    // 2,230 m (span 250 m) when E2 finds rows by station.
    { id: 'brekka.hillside-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 2245, span: 235, combo: true, costume: 'hillside-wall' },
    // Provisional: 160 m rather than Fable's 190 m. A 74 m bend at 2,810 m
    // brakes the speed plans under the 28 m/s floor within 120 m of the
    // touchdown of a jump of 175 m or more (G3); 165-170 m are also clean,
    // so 160 m holds 5-10 m of margin. Re-derive with the built big jump
    // at step b. Apex 11 m as Fable draws it.
    { id: 'brekka.river-jump', kind: 'air', profile: 'big', family: 'big jump', start: 2500, span: 160, params: { apex: 11 }, costume: 'river-jump' },
    { id: 'brekka.long-ford', kind: 'ford', profile: 'splash', start: 3295, span: 65 },
    { id: 'brekka.thvera-ford', kind: 'ford', profile: 'splash', start: 3542, span: 46 },
    { id: 'brekka.ain-ford', kind: 'ford', profile: 'splash', start: 3741, span: 46 },
    { id: 'brekka.hay-barn', kind: 'dress', profile: 'pop', family: 'burst-through', start: 3840, span: 80, params: { bales: 6 }, costume: 'hay-barn' },
    { id: 'brekka.corkscrew', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 4190, span: 140, lap2: { turns: 2 }, costume: 'corkscrew' },
    { id: 'brekka.sela-ford', kind: 'ford', profile: 'splash', start: 4391, span: 46 },
    { id: 'brekka.tumbledown-bridge', kind: 'ripple', profile: 'deck', family: 'bridge', start: 5520, span: 80, params: { style: 'tumble' }, lap2: { gap: 12 }, costume: 'tumbledown-bridge' },
    { id: 'brekka.ski-jump', kind: 'air', profile: 'big', family: 'big jump', start: 5890, span: 190, costume: 'ski-jump' },
    { id: 'brekka.wool-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 6350, span: 250, costume: 'wool-tunnel' },
  ],
  // Item rows near an even 282.5 m pitch from 85 m, clear of every piece and
  // ford, one in the middle of each fork island. RaceItems still finds a
  // row by that pitch (src/race-items.ts), so each row stays within its
  // reach of 85 m plus a whole number of pitches; the row after the double
  // loop cannot, as no station near its pitch mark is clear of the loop.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 367.5, line: 'centre' }, { distance: 650, line: 'split' },
      { distance: 952, line: 'right' }, { distance: 1215, line: 'cogs' }, { distance: 1730, line: 'centre' },
      { distance: 1881, line: 'split' }, { distance: 2063, line: 'bank' }, { distance: 2230, line: 'cogs' },
      { distance: 2700, line: 'centre' }, { distance: 2910, line: 'split' }, { distance: 3193, line: 'cogs' },
      { distance: 3475, line: 'centre' }, { distance: 3726, line: 'split' }, { distance: 4040, line: 'bank' },
      { distance: 4340, line: 'cogs' }, { distance: 4662, line: 'left' }, { distance: 4885, line: 'centre' },
      { distance: 5170, line: 'split' }, { distance: 5412, line: 'right' }, { distance: 5735, line: 'cogs' },
      { distance: 6090, line: 'centre' }, { distance: 6300, line: 'split' }, { distance: 6610, line: 'cogs' },
      { distance: 6822, line: 'left' },
    ],
  },
  // Fable's fork stations (fable.md 4.1), the first moved from 950 m to
  // 880 m: at 950 m its island sat on a 99 m radius, under the 110 m of
  // rule 9. Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 880, end: 1024, fastSide: 1 },
    { start: 4590, end: 4734, fastSide: -1 },
    { start: 5340, end: 5484, fastSide: 1 },
    { start: 6750, end: 6894, fastSide: -1 },
  ],
  // The bell relay keeps today's shape: the call before the green-roof
  // ramp, the result 46 m into the first fork, 26 m before its strip.
  anchors: {
    'bell.call': 290,
    'sheep.kites': kites5,
    'bell.gate': 926,
  },
  links: { 'bell.ramp': 'brekka.green-roof-jump' },
  badge: { piece: 'brekka.green-roof-jump', motif: 'roof', offsets: [1.4, 0, 1.4] },
  silk: 'brekka.ski-jump',
  quiet: [
    { name: 'Sheep kite', start: kites5, end: kites5, lateral: -23 },
    { name: 'Sheep kite', start: kites5 + 24, end: kites5 + 24, lateral: 26 },
    { name: 'Sheep kite', start: kites5 + 80, end: kites5 + 80, lateral: -18 },
  ],
  notes: [
    'Áin is crossed at 778, 2,573 (the river jump), 3,318, 3,765 and 4,414 m on temporary festival fords and a festival jump; the 624 bridge near 1,943 m is the only surveyed crossing.',
    "The lap passes 18 m from the footprint of Hraun's barn on a festival lane through private hay fields; no set-piece stands within 100 m of a farm building.",
  ],
}
