// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-brekka.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.1 for the looks).
// Linking beats of the long lap: the sheep kites over the first ford of Áin
// are today's kites at the card's 'sheep.kites' anchor; the long ford is the
// card's brekka.long-ford; the bridge bells at 1,900-1,990 m are not built.
export const costumes = [
  'green-roof', 'double-loop', 'hillside-wall', 'river-jump', 'bale-hop',
  'hay-barn', 'corkscrew', 'tumbledown-bridge', 'ski-jump', 'wool-tunnel',
] as const

export type BrekkaCostume = typeof costumes[number]
