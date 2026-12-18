// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-villingadalur.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.9 for the looks).
// Linking beats of the long lap: the river-mouth ford is the card's
// villingadalur.river-mouth-ford; the rope bridge at 4,320-4,370 m is the
// base road's own crossing of Áin until step b dresses it; the 624 bridge
// keeps its bells and carries no stunt; the ruin lights stand in step b.
export const costumes = [
  'gully-chute', 'turf-house-jump', 'tern-run', 'headland-jump', 'riverbank-wall',
  'skipping-stones', 'trampolines', 'tern-gates', 'homeward-jump',
] as const

export type VillingadalurCostume = typeof costumes[number]
