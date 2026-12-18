// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-alfadalur.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.7 for the looks).
// Linking beats of the long lap: the starlight mobile is today's mobile at
// the card's 'stars.mobile' anchor; the lanterns of the descent at
// 1,134-1,200 m are not built; the Brekka sweep at 3,300-3,650 m is plain
// road. The banked hairpin behind the falls is part of the waterfall
// costume, inside alfadalur.waterfall-tunnel.
export const costumes = [
  'elf-stones', 'elf-wall', 'lantern', 'star-arch', 'elf-hill',
  'toadstools', 'star-ring', 'light-bridge', 'hidden-chute', 'waterfall',
] as const

export type AlfadalurCostume = typeof costumes[number]
