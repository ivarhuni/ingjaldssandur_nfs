import { airstrip, airstripFrame } from './airstrip'
import type { CourseCard } from './course-cards'
import { tr } from './i18n'

const runway = airstripFrame(airstrip)

// Today's layout, frozen. Stations are lap metres on the base road.
// Only Flugvöllur uses runway coordinates. The whole sprint runs on the
// surveyed strip, the one circuit with fictional paving.
export const v4: CourseCard = {
  id: 'airport',
  width: 18, grade: .057, difficulty: 2,
  description: tr('Use the full paved runway. Swing right towards Áin and slalom back to the lights.',
    'Nýttu alla malbikuðu flugbrautina. Áin er á hægri hönd. Taktu svigið heim að ljósunum.'),
  plan: [
    [airstrip.start, 0], [220, 0], [430, 0], [605, 0], [720, 0], [822, 0],
    [910, 86], [847, 220], [694, 255], [674, 486], [426, 587],
    [289, 414], [451, 200], [246, 131], [75, 341], [-130, 443],
    [-316, 278], [-207, 109], [-167, 0], [-110, 0],
  ].map(([along, lateral]) => {
    const { x, z } = runway.at(along, lateral)
    return [x, z]
  }),
  pieces: [
    { id: 'airport.loop', kind: 'orbit', profile: 'loop', start: 416, span: 200 },
    { id: 'airport.ford-1', kind: 'ford', profile: 'splash', start: 824, span: 52 },
    { id: 'airport.jump-1', kind: 'air', profile: 'ramp', start: 1370, span: 133 },
    { id: 'airport.jump-2', kind: 'air', profile: 'ramp', start: 2850, span: 138 },
  ],
  rows: { first: 85, clear: 200, lines: ['cogs', 'centre', 'split', 'cogs', 'left', 'centre', 'bank', 'split', 'right', 'centre', 'cogs'] },
  anchors: {
    'formation.feathers': 85,
    'formation.start': 142,
    'formation.end': 293,
    'airshow.mast': 373,
    'airshow.leave': 1450,
  },
  badge: { piece: 'airport.jump-2', motif: 'plane', offsets: [-1.7, 1.2, -1.7] },
  silk: 'airport.jump-1',
  quiet: [],
}

// The long layout (decision 5.11 in .studio/t3/tracks/decision.md): Fable's
// polygon from .studio/t3/tracks/fable/routes.json in runway coordinates,
// ten set-pieces, all list A, four forks. It keeps today's grid and the
// first 825 m of the strip, with today's runway loop and formation. Only
// this circuit has fictional paving. Every crossing of Áin, the gully
// stream and Merkislækur is a temporary festival ford, jump, bridge or
// wall (owner decision D2). The lap passes 20.6 m from the old Álfadalur
// cellar and 24 m from Samkomuhúsið at the road's own clearance, with no
// festival structure between 5,400 m and 6,050 m. Names are working names
// (D9).
export const v5: CourseCard & { readonly pending: readonly string[] } = {
  id: 'airport',
  // Pieces whose kind or profile is not built yet (track step a). The
  // contract test lets a card that is not raced name an unbuilt kind only
  // for these, and test/course-airport.test.ts fails on an entry the kinds
  // now build or that names no piece. The course rules allow pending only
  // while this list is not empty: emptying it makes step b strict.
  pending: [
    'airport.landing-lights', 'airport.smoke-rings',
  ],
  width: 18, grade: .057, difficulty: 2,
  description: v4.description,
  plan: [
    [airstrip.start, 0], [220, 0], [430, 0], [605, 0], [720, 0], [825, 0],
    [1007.5, 102.9], [1260.9, 278.1], [1311.7, 602.4], [1217.4, 842.4], [929.1, 827.8],
    [910.6, 495.4], [793.5, 225.4], [494, 199.6], [361.4, 396.9], [451.3, 606.4],
    [259.9, 741.3], [33.9, 584.6], [-174.5, 599.2], [-298.2, 538.2], [-539.8, 663.9],
    [-757.7, 530], [-880, 330], [-880, 150], [-880, 10], [-930, -130],
    [-930.4, -246.9], [-773.2, -479.6], [-373.7, -367.5], [-402.8, -44.1], [-623.8, 168.5],
    [-551.5, 373.3], [-388.3, 272.7], [-275.2, 0], [-110, 0],
  ].map(([along, lateral]) => {
    const { x, z } = runway.at(along, lateral)
    return [x, z]
  }),
  // Spans are Fable's (decision 5.11). The air, orbit and bank kinds race
  // and draw their pieces: K2 draws the barrel roll as a roll, carried at
  // the ring's floor, and K3 poses the pylon slalom's berms and the river
  // wall. The parachute drifts down 7 m, as Fable draws it. The pop kit
  // builds the tent hangar. The other dress pieces are inert until their
  // kind lands, and the course rules list them as pending; until then the
  // cars cross Áin under the landing lights on the base road's own
  // crossing. The paper-plane jump and the river wall span their crossings
  // of Áin.
  pieces: [
    { id: 'airport.runway-loop', kind: 'orbit', profile: 'loop', family: 'loop', start: 416, span: 200, costume: 'runway-loop' },
    { id: 'airport.barrel-roll', kind: 'orbit', profile: 'roll', family: 'corkscrew', start: 830, span: 140, costume: 'barrel-roll' },
    { id: 'airport.paper-plane-jump', kind: 'air', profile: 'big', family: 'big jump', start: 1340, span: 160, costume: 'paper-plane-jump' },
    { id: 'airport.parachute', kind: 'air', profile: 'glide', family: 'glide', start: 2020, span: 120, params: { height: 7, canopy: 'chute' }, combo: true, costume: 'parachute' },
    { id: 'airport.tent-hangar', kind: 'dress', profile: 'pop', family: 'burst-through', start: 2170, span: 100, costume: 'tent-hangar' },
    { id: 'airport.ain-ford-1', kind: 'ford', profile: 'splash', start: 2298, span: 46 },
    { id: 'airport.ain-ford-2', kind: 'ford', profile: 'splash', start: 2952, span: 46 },
    { id: 'airport.pylon-slalom', kind: 'bank', profile: 'berm', family: 'slalom', start: 3520, span: 380, costume: 'pylon-slalom' },
    { id: 'airport.gully-ford', kind: 'ford', profile: 'splash', start: 4010, span: 46 },
    { id: 'airport.glider', kind: 'air', profile: 'glide', family: 'glide', start: 4230, span: 470, params: { clearFrom: 64, clearTo: 260, masts: 40 }, costume: 'glider' },
    { id: 'airport.landing-lights', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 4780, span: 220, costume: 'landing-lights' },
    { id: 'airport.smoke-rings', kind: 'dress', profile: 'tunnel', family: 'boost tunnel', start: 6200, span: 200, costume: 'smoke-rings' },
    { id: 'airport.river-wall', kind: 'bank', profile: 'wall', family: 'wall-ride', start: 6520, span: 190, costume: 'river-wall' },
  ],
  // Item rows at least 30 m clear of every piece and ford, one in the
  // middle of each fork island on its fast side. The first two keep
  // today's cogs and centre pad either side of the runway formation.
  // RaceItems still finds a row by an even pitch from 85 m
  // (src/race-items.ts); with the second row at 382 m the pitch is 297 m,
  // and 15 rows lie off it until rows are found by station.
  rows: {
    stations: [
      { distance: 90, line: 'cogs' }, { distance: 382, line: 'centre' }, { distance: 720, line: 'split' },
      { distance: 1050, line: 'cogs' }, { distance: 1177, line: 'left' }, { distance: 1282, line: 'bank' },
      { distance: 1600, line: 'cogs' }, { distance: 1760, line: 'centre' }, { distance: 1900, line: 'split' },
      { distance: 2480, line: 'cogs' }, { distance: 2650, line: 'bank' }, { distance: 2842, line: 'right' },
      { distance: 3150, line: 'centre' }, { distance: 3400, line: 'split' }, { distance: 3955, line: 'cogs' },
      { distance: 4110, line: 'centre' }, { distance: 5085, line: 'split' }, { distance: 5222, line: 'left' },
      { distance: 5420, line: 'cogs' }, { distance: 5650, line: 'bank' }, { distance: 5880, line: 'centre' },
      { distance: 6122, line: 'right' }, { distance: 6800, line: 'split' }, { distance: 6960, line: 'cogs' },
      { distance: 7120, line: 'centre' },
    ],
  },
  // Fable's fork stations (fable.md 4.11), the first moved from 1,120 m to
  // 1,105 m: at 1,120 m its island covered the whole window for the
  // paper-plane jump's approach marker, 90-150 m before it (rule 13).
  // 1,105 m is the latest start that leaves the marker its spot at
  // 1,250 m. Fast sides alternate and stay the same on both laps.
  forks: [
    { start: 1105, end: 1249, fastSide: -1 },
    { start: 2770, end: 2914, fastSide: 1 },
    { start: 5150, end: 5294, fastSide: -1 },
    { start: 6050, end: 6194, fastSide: 1 },
  ],
  // The formation and the biplane flypast keep today's stations on the
  // unchanged runway (fable.md 6.3).
  anchors: v4.anchors,
  badge: { piece: 'airport.paper-plane-jump', motif: 'plane', offsets: [-1.7, 1.2, -1.7] },
  // The silk game takes the parachute, the lane chosen at its plate's lip
  // (fable.md 6.3 keeps the feature; rule 18 puts it on an air piece other
  // than the badge's, and the only others are the two glides; the glider is
  // the lap's signature). Integration's src/flight-prizes.ts lets a prize
  // ride only a ramp's or a big jump's arc, so there the long Flugvöllur
  // races without the silk game until E2 lets it ride a glide, with the
  // canopy in the chosen lane's colour.
  silk: 'airport.parachute',
  quiet: [],
  exemptions: [
    {
      rule: 15, piece: 'airport.glider', start: 4294, end: 4490,
      reason: 'The glider is 11-20 m up where the lap passes 55 m from the Villingadalur ruins, the span within 100 m of them. Its catapult plate ends at 4,280 m, its touchdown mat starts at 4,625 m and the car touches down at 4,653 m. The glide leaves 4,294-4,490 m bare (clearFrom, clearTo: no hoop or mast) and stands its lip masts back on the plate at 4,270 m, 101 m from the ruins (decision 5.11 row 7).',
    },
  ],
  notes: [
    'Áin is crossed at 1,416 m (the paper-plane jump), 2,321 and 2,976 m (fords), 4,957 m (the landing lights) and 6,559 and 6,698 m (the river wall); the gully stream at 4,033 m (ford) and Merkislækur at 7,305 m on a plain bridge. All are temporary festival crossings.',
    'The lap passes 20.6 m from the old Álfadalur cellar and 24 m from Samkomuhúsið between 5,400 and 6,050 m, on the road\'s own clearance, with no festival structure there.',
  ],
}
