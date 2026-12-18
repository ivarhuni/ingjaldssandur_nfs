// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-hraun.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.4 for the looks).
// Linking beats of the long lap: the straw greeter is today's greeter at
// the card's 'mitten.farmer' anchor; the stepping stones are the card's
// hraun.stepping-stones ford; the Þverá festival bridge at 2,610-2,665 m is
// not built. The mossy stone face Fable puts beside the troll ring is not
// built either; step b declares its quiet zone on the card with its art.
export const costumes = [
  'mitten-swing', 'lava-rock', 'valley-head-wall', 'lava-chute', 'ember-ring',
  'lava-slalom', 'brekka-view', 'lava-twist', 'troll-ring', 'troll-tunnel',
] as const

export type HraunCostume = typeof costumes[number]
