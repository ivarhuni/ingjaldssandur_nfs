// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-saebol.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.3 for the looks).
// Linking beat of the long lap: the whale balloons over the shore sprint
// (Hvalablöðrurnar, 560-690 m) are today's whale balloons at the card's
// 'whale.balloons' anchor, which still follows the first fork until the
// whale breach reads a station of its own.
export const costumes = [
  'shell-jump', 'river-mouth-jump', 'storm-ridge', 'driftwood-bridges', 'wave-tunnel',
  'rollers', 'brink-jump', 'whelk', 'shell-loop', 'bluff-chute',
] as const

export type SaebolCostume = typeof costumes[number]
