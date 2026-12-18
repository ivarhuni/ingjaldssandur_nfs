import type { CourseCard } from './course-cards'
import { tr } from './i18n'

// Today's layout, frozen. Stations are lap metres on the base road.
export const v4: CourseCard = {
  id: 'hals',
  width: 16.5, difficulty: 3,
  description: tr('Climb above Þverá. Brake for the right at the top and swing down through the valley.',
    'Klifraðu upp fyrir Þverá. Hemlaðu fyrir hægribeygjuna efst og þjóttu niður dalinn.'),
  plan: [
    [44, -81], [43, 51], [99, 204], [-15, 327], [42, 560],
    [-117, 543], [-210, 412], [-103, 248], [-244, 93], [-150, -74],
    [-253, -240], [-210, -415], [-465, -452], [-454, -649], [-183, -664],
    [65, -656], [10, -518], [85, -475], [179, -380], [35, -234],
  ],
  pieces: [
    { id: 'hals.jump-1', kind: 'air', profile: 'ramp', start: 435, span: 141 },
    { id: 'hals.ford-1', kind: 'ford', profile: 'splash', start: 1120, span: 44 },
    { id: 'hals.jump-2', kind: 'air', profile: 'ramp', start: 1330, span: 116 },
    { id: 'hals.ford-2', kind: 'ford', profile: 'splash', start: 2536, span: 64 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'cogs', 'right', 'bank', 'centre', 'split', 'cogs', 'left', 'bank', 'centre'] },
  anchors: {
    balloons: 477,
    'kite.start': 1940,
    'kite.end': 2100,
  },
  badge: { piece: 'hals.jump-1', motif: 'kite', offsets: [1.9, 0, -1.3] },
  silk: 'hals.jump-2',
  quiet: [],
}

// The long layout (decision 5.10 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json moved to the Háls pin,
// nine set-pieces, all list A, four forks. It keeps today's grid and its
// first 90 m, and the home field stays open: nothing stands before the
// balloon ascent at 440 m. Áin is crossed by the balloon hop and the
// Brekka ford, both temporary festival installations (owner decision D2);
// the 624 bridge is not crossed. The lap passes 18.9 m from the footprint
// of the Hraun house and 54 m from the Brekka house on festival lanes, with
// no set-piece within 100 m of either (D8). Names are working names (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'hals',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-hals.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'hals.balloon-arches',
  ],
  width: 16.5, difficulty: 3,
  description: v4.description,
  plan: [
    [43.8, -81.4], [42.8, 50.6], [98.8, 203.6], [-8.2, 327.6], [74.8, 526.6],
    [-58.2, 767.6], [-175.2, 518.6], [-128.2, 332.6], [-281.2, 142.6], [-95.2, -35.4],
    [-286.2, -273.4], [-197.2, -471.4], [-193.2, -685.4], [-136.2, -880.4], [-335.2, -1098.4],
    [-283.2, -1304.4], [-267.2, -1446.4], [-324.2, -1594.4], [-338.2, -1741.4], [-60.2, -1671.4],
    [3.8, -1494.4], [-103.2, -1250.4], [77.8, -1169.4], [203.8, -1316.4], [126.8, -1539.4],
    [35.8, -1780.4], [-130.2, -2028.4], [-32.2, -2105.4], [53.8, -2043.4], [130.8, -1738.4],
    [209.8, -1437.4], [252.8, -1140.4], [348.8, -1007.4], [250.8, -955.4], [236.8, -621.4],
    [152.8, -450.4], [34.8, -234.4],
  ],
  // Spans are Fable's (decision 5.10) except where a note says why. The
  // air, orbit and bank kinds pose and draw their pieces: the balloon hop
  // as a float over balloon tops, the mountain spring as a roll, the glide
  // as a level-horizon glide, the walls and the chute as banked road. Until
  // the simulation reads carry from the kinds (E2), the race carries every
  // air piece on the ramp's arc and every orbit piece, the roll too, at the
  // ring's floor. The ripple kind poses and draws the tussock hop's humps.
  // The dress tunnel is inert, and the course rules list it as pending.
  pieces: [
    { id: 'hals.kite-jump', kind: 'air', profile: 'ramp', family: 'jump', start: 460, span: 140, costume: 'kite-jump' },
    { id: 'hals.hairpin-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 760, span: 125, combo: true, costume: 'hairpin-wall' },
    { id: 'hals.balloon-hop', kind: 'air', profile: 'float', family: 'carry', start: 890, span: 290, lap2: { count: 4, last: 15 }, costume: 'balloon-hop' },
    // Recast from a helix round a pole to a roll through hoops (decision
    // 5.10); the name is kept, to be proofread.
    { id: 'hals.mountain-spring', kind: 'orbit', profile: 'roll', family: 'helix', start: 1990, span: 140, costume: 'mountain-spring' },
    // 2,615-2,785 m rather than Fable's 2,840-3,010 m (rule 16): there it
    // stood 44.6 m from the 624 bridge, which the lap passes near 2,980 m;
    // everything from 2,837 m to 3,122 m lies within 150 m of it. It cannot
    // go later: the Brekka farm buildings lie within 100 m of the lap until
    // 3,540 m (rule 15), and a start after 3,430 m leaves more than 1,300 m
    // without a piece after the mountain spring (rule 12). 2,615 m is 9 m
    // clear of the 100 m round the Hraun house, which ends at 2,606 m.
    { id: 'hals.tussock-hop', kind: 'ripple', profile: 'humps', family: 'bounce', start: 2615, span: 170, costume: 'tussock-hop' },
    // Brekkuvað, Fable's linking-beat ford, from 3,126 m rather than
    // 3,120 m (rule 16: 147 m from the 624 bridge at 3,120 m, 153 m at
    // 3,126 m). It still covers the wet road at 3,134-3,159 m.
    { id: 'hals.brekka-ford', kind: 'ford', profile: 'splash', start: 3126, span: 44 },
    { id: 'hals.horseshoe', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 3940, span: 320, costume: 'horseshoe' },
    { id: 'hals.slope-chute', kind: 'bank', profile: 'pipe', family: 'half-pipe', start: 4400, span: 300, costume: 'slope-chute' },
    { id: 'hals.balloon-arches', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 5300, span: 500, costume: 'balloon-arches' },
    // 6,470-6,930 m rather than Fable's 6,440-6,900 m (rule 17): from
    // 6,440 m the glide was the fifth piece within its visibility distance
    // at 4,100-4,140 m, beside the horseshoe, the chute, the balloon arches
    // and the tussock hop. Every start from 6,462 m passes; 6,470 m holds
    // 8 m of margin and keeps Fable's 460 m.
    { id: 'hals.kite-glide', kind: 'air', profile: 'glide', family: 'glide', start: 6470, span: 460, lap2: { thermal: 4 }, costume: 'kite-glide' },
  ],
  // Item rows at least 40 m clear of every piece and ford, one in the
  // middle of each fork island on its fast side. The rows at 680 m, before
  // the hairpin at 820 m, and at 5,100 m, in the 54 m bend, are cogs.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 255, line: 'centre' }, { distance: 415, line: 'split' },
      { distance: 680, line: 'cogs' }, { distance: 1327, line: 'right' }, { distance: 1500, line: 'cogs' },
      { distance: 1700, line: 'centre' }, { distance: 1900, line: 'split' }, { distance: 2230, line: 'cogs' },
      { distance: 2400, line: 'split' }, { distance: 2560, line: 'centre' }, { distance: 3300, line: 'cogs' },
      { distance: 3520, line: 'bank' }, { distance: 3632, line: 'left' }, { distance: 3740, line: 'centre' },
      { distance: 4330, line: 'cogs' }, { distance: 4775, line: 'bank' }, { distance: 4922, line: 'right' },
      { distance: 5100, line: 'cogs' }, { distance: 5240, line: 'centre' }, { distance: 5880, line: 'split' },
      { distance: 6030, line: 'cogs' }, { distance: 6132, line: 'left' }, { distance: 6360, line: 'centre' },
      { distance: 7010, line: 'cogs' },
    ],
  },
  // Fable's fork stations (fable.md 4.10), three of them moved. The first
  // opens at 1,255 m rather than 1,330 m (rule 9): from 1,330 m its island
  // reached a 105 m bend at 1,404-1,417 m. The second opens at 3,560 m
  // rather than 2,690 m: the tussock hop now covers 2,615-2,785 m and a
  // fork opens at least 70 m after a piece (rule 9). The rules also pass
  // starts at 2,856-2,982 m, but there the island stands within 150 m of
  // the 624 bridge (decision 2.1), its tail 45 m from it. From 3,560 m it
  // stands 277-331 m from the bridge, on the Brekka lane. The fourth
  // opens at 6,060 m rather than 6,180 m. From 6,180 m its island reached
  // the 44 m summit bend (rule 9). A boost pad needs 120 m without a bend
  // under 48 m after its row (minimumBoostRadius, src/race-items.ts), and
  // from 6,105 m that scan met the bend at 6,276 m, so the fast side got no
  // pad. From 6,060 m its row at 6,132 m scans to 6,252 m, 24 m short of it,
  // and the island ends at 6,204 m where the bend is about 3 km.
  // Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 1255, end: 1399, fastSide: 1 },
    { start: 3560, end: 3704, fastSide: -1 },
    { start: 4850, end: 4994, fastSide: 1 },
    { start: 6060, end: 6204, fastSide: -1 },
  ],
  // The balloon ascent at Loftbelgirnir (fable.md 6.3), over the kite jump
  // as today's stands over the first ramp, and the drift kite along the
  // kite glide that grows from it.
  anchors: {
    balloons: 440,
    'kite.start': 6470,
    'kite.end': 6930,
  },
  badge: { piece: 'hals.kite-jump', motif: 'kite', offsets: [1.9, 0, -1.3] },
  silk: 'hals.balloon-hop',
  // No person- or animal-shaped prop stands within 30 m of the road: the
  // balloons, kites and hoops are all shapes of cloth and timber.
  quiet: [],
  notes: [
    'Áin is crossed at 898 m under the balloon hop and at 3,147 m on the Brekka ford; Selá at 1,139 m under the balloon hop; Þverá at 7,098 m on the base road, where step b builds the plain timber Þverá bridge. The 624 bridge is not crossed: the lap passes 45 m from it at 2,986 m, on plain road, and no piece, ford, fork island or item row stands within 150 m of it.',
    'The lap follows the Brekka lane for 315 m and the Hraun lane for 80 m (D5), and passes 18.9 m from the Hraun house and 54 m from the Brekka house on festival lanes; no set-piece stands within 100 m of a farm building (D8). No avalanche or snow-slide imagery is used.',
  ],
}
