// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-airport.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.11 for the looks).
// Linking beats of the long lap: the runway formation is today's, at the
// card's formation anchors; the plain bridge over Merkislækur at
// 7,280-7,330 m is the base road's own crossing and is not dressed yet.
export const costumes = [
  'runway-loop', 'barrel-roll', 'paper-plane-jump', 'parachute', 'tent-hangar',
  'pylon-slalom', 'glider', 'landing-lights', 'smoke-rings', 'river-wall',
] as const

export type AirportCostume = typeof costumes[number]
