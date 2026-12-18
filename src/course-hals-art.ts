// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-hals.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.10 for the looks).
// Linking beats of the long lap: the balloon ascent is today's ascent at
// the card's 'balloons' anchor; the Brekka ford is the card's
// hals.brekka-ford; the timber Þverá bridge before the line is not built.
export const costumes = [
  'kite-jump', 'hairpin-wall', 'balloon-hop', 'mountain-spring', 'tussock-hop',
  'horseshoe', 'slope-chute', 'balloon-arches', 'kite-glide',
] as const

export type HalsCostume = typeof costumes[number]
