// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-astun.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.2 for the looks).
// Linking beats of the long lap: the pinwheel garden on the first bend is
// today's garden at the card's 'garden.*' anchors; the Brekka ford is the
// card's astun.brekka-ford.
export const costumes = [
  'bunting-jump', 'pinwheel-tunnel', 'chute', 'gully-jump', 'wind-loop',
  'hay-blower', 'wind-twist', 'seesaw-bridge', 'wind-wall',
] as const

export type AstunCostume = typeof costumes[number]
