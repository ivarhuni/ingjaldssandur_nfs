// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-saebol-3.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.8 for the looks).
// Linking beats of the long lap: the farm parade (Skrúðgangan) is today's
// tractor at the card's 'parade.meadow' anchor; the hay-tedder gate at
// 5,440-5,540 m is not built.
export const costumes = [
  'road-post', 'post-slalom', 'hay-wagon', 'tyre-arch', 'bale-chute',
  'tractor-train', 'double-screw', 'bale-conveyor', 'bench-leap', 'last-wall',
] as const

export type Saebol3Costume = typeof costumes[number]
