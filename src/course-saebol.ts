import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// The scallop kite skips out from this station; its quiet zone follows it.
const shell = 2600

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'saebol',
  width: 18, difficulty: 1,
  description: tr('Start by the church. Turn inland, then follow the pale sand of Sæbólsvík home.',
    'Leggðu af stað við kirkjuna. Beygðu inn dalinn og fylgdu svo ljósum sandinum í Sæbólsvík heim.'),
  plan: [
    [-37, -91], [117, -47], [238, 120], [436, 53], [558, 202],
    [731, 105], [814, 277], [656, 474], [485, 492], [436, 299],
    [211, 225], [52, 375], [-137, 335], [-148, 109],
    [-385, 89], [-446, -90], [-406, -225], [-291, -225], [-190, -149],
  ],
  pieces: [
    { id: 'saebol.ford-1', kind: 'ford', profile: 'splash', start: 516, span: 58 },
    { id: 'saebol.jump-1', kind: 'air', profile: 'ramp', start: 1032, span: 140 },
    { id: 'saebol.jump-2', kind: 'air', profile: 'ramp', start: 1854, span: 106 },
    { id: 'saebol.ford-2', kind: 'ford', profile: 'splash', start: 2551, span: 66 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'bank', 'split', 'cogs', 'left', 'centre', 'split', 'right', 'cogs', 'centre'] },
  anchors: {
    'whale.surface': 1760,
    'whale.balloons': 1860,
    'shell.kite': shell,
  },
  badge: { piece: 'saebol.jump-2', motif: 'shell', offsets: [1.8, 0, -1.8] },
  silk: 'saebol.jump-1',
  quiet: [
    { name: 'Scallop kite', start: shell, end: shell + 39, lateral: 18 },
  ],
}

// The scallop kite of the long layout skips over the open shelf between
// the whelk and the last fork; its quiet zone follows it.
const shell5 = 5590

// The long layout (decision 5.3 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json, moved into this track's
// frame and rounded to the metre, ten set-pieces of which eight are list A,
// four forks. It keeps today's grid and first 90 m (its first three and
// last points are today's). The shore lane is temporary festival fencing on
// the turf behind the pale strand, 76-95 m from the mapped shoreline, so
// the sand stays untouched. Every crossing of Áin and Merkislækur is a
// temporary festival ford, jump or bridge (owner decision D2); the lap
// does not reach the 624 bridge. Sæbólskirkja has no festival structure
// within 250 m. Names are working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'saebol',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-saebol.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'saebol.wave-tunnel',
  ],
  width: 18, difficulty: 1,
  description: v4.description,
  plan: [
    [-37, -91], [117, -47], [238, 120], [446, -10], [516, -160],
    [656, -195], [796, -245], [916, -265], [986, -200], [996, -60],
    [946, 120], [927, 266], [659, 515], [990, 689], [911, 931],
    [628, 1014], [472, 1158], [463, 1525], [576, 1840], [317, 1905],
    [49, 1893], [-13, 1616], [223, 1490], [354, 1303], [389, 1048],
    [205, 826], [135, 584], [-139, 466], [-103, 198], [-292, 131],
    [-575, 29], [-459, -188], [-301, -220], [-190, -149],
  ],
  // Spans are Fable's (decision 5.3). The air, orbit and bank kinds race
  // and draw their pieces: the whelk is drawn as a roll and carried at the
  // ring's floor, and the storm ridge and bluff chute pose as a wall and a
  // pipe. The ripple kind poses and draws the driftwood bridges and the
  // rollers; the dress pieces are inert until their kind lands, and the
  // course rules list them as pending.
  pieces: [
    { id: 'saebol.shell-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 400, span: 120, costume: 'shell-jump' },
    { id: 'saebol.river-mouth-jump', kind: 'air', profile: 'big', family: 'big jump', start: 690, span: 190, costume: 'river-mouth-jump' },
    { id: 'saebol.storm-ridge', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 1075, span: 130, costume: 'storm-ridge' },
    { id: 'saebol.ain-ford-1', kind: 'ford', profile: 'splash', start: 1770, span: 50 },
    { id: 'saebol.ain-ford-2', kind: 'ford', profile: 'splash', start: 1989, span: 46 },
    { id: 'saebol.driftwood-bridges', kind: 'ripple', profile: 'deck', family: 'bridge', start: 2340, span: 210, costume: 'driftwood-bridges' },
    { id: 'saebol.merkis-ford-1', kind: 'ford', profile: 'splash', start: 2705, span: 54 },
    { id: 'saebol.merkis-ford-2', kind: 'ford', profile: 'splash', start: 2910, span: 50 },
    { id: 'saebol.wave-tunnel', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 3000, span: 400, costume: 'wave-tunnel' },
    { id: 'saebol.rollers', kind: 'ripple', profile: 'humps', family: 'bounce', list: 'B', start: 4040, span: 170, costume: 'rollers' },
    { id: 'saebol.brink-jump', kind: 'air', profile: 'big', family: 'big jump', start: 4360, span: 180, costume: 'brink-jump' },
    { id: 'saebol.merkis-ford-3', kind: 'ford', profile: 'splash', start: 4776, span: 46 },
    { id: 'saebol.whelk', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 5060, span: 140, costume: 'whelk' },
    { id: 'saebol.shell-loop', kind: 'orbit', profile: 'loop', family: 'loop', start: 6070, span: 190, costume: 'shell-loop' },
    { id: 'saebol.bluff-chute', kind: 'bank', profile: 'pipe', family: 'half-pipe', list: 'B', start: 6480, span: 280, costume: 'bluff-chute' },
  ],
  // Item rows clear of every piece and ford, one in each fork island on its
  // fast side. RaceItems still finds a row by an even pitch from 85 m
  // (src/race-items.ts); every row but the one before the wave tunnel sits
  // within reach of a 278 m pitch, whose mark falls inside the tunnel.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 363, line: 'centre' }, { distance: 641, line: 'split' },
      { distance: 920, line: 'bank' }, { distance: 1221, line: 'cogs' }, { distance: 1475, line: 'left' },
      { distance: 1753, line: 'centre' }, { distance: 2051, line: 'split' }, { distance: 2300, line: 'right' },
      { distance: 2587, line: 'cogs' }, { distance: 2865, line: 'centre' }, { distance: 2980, line: 'split' },
      { distance: 3421, line: 'bank' }, { distance: 3699, line: 'cogs' }, { distance: 3977, line: 'left' },
      { distance: 4255, line: 'centre' }, { distance: 4580, line: 'split' }, { distance: 4838, line: 'cogs' },
      { distance: 5030, line: 'centre' }, { distance: 5367, line: 'bank' }, { distance: 5645, line: 'cogs' },
      { distance: 5923, line: 'right' }, { distance: 6300, line: 'centre' }, { distance: 6464, line: 'split' },
      { distance: 6776, line: 'cogs' },
    ],
  },
  // Fable's fork stations (fable.md 4.3), the last moved from 5,920 m to
  // 5,830 m: at 5,920 m its island ended 6 m before the shell loop and left
  // no clear road for the loop's approach marker 90-150 m before it
  // (rule 13). Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 1350, end: 1494, fastSide: -1 },
    { start: 2190, end: 2334, fastSide: 1 },
    { start: 3890, end: 4034, fastSide: -1 },
    { start: 5830, end: 5974, fastSide: 1 },
  ],
  // The whale breach keeps today's shape: the whales answer the branch the
  // driver took through the first fork, surface 175 m past its island and
  // float 100 m further on, as on today's lap.
  anchors: {
    'whale.surface': 1669,
    'whale.balloons': 1769,
    'shell.kite': shell5,
  },
  badge: { piece: 'saebol.shell-jump', motif: 'shell', offsets: [1.8, 0, -1.8] },
  silk: 'saebol.brink-jump',
  quiet: [
    { name: 'Scallop kite', start: shell5, end: shell5 + 39, lateral: 18 },
  ],
  notes: [
    'Áin is crossed at 775 m (the river-mouth jump), 1,793 and 2,012 m (fords) and 2,356, 2,454 and 2,530 m (the driftwood bridges); Merkislækur at 2,735, 2,935 and 4,799 m (fords). All are temporary festival crossings.',
    'The lap follows real Road 624 for about 315 m near 3,130-3,445 m under the wave tunnel; the gravel stays gravel. Everything else off the shore spur is festival lane.',
  ],
}
