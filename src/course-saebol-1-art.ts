// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-saebol-1.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.6 for the looks). The corkscrew
// and the big jump wear red-and-white hoops and lanterns: no lighthouse is
// built (owner decision D8).
// Linking beats of the long lap: the fence gulls are today's gulls at the
// card's 'gulls.line' anchor; the river-mouth ford is the card's
// saebol-1.river-mouth-ford.
export const costumes = [
  'churn-jump', 'churn-stand', 'cod-tunnel', 'net-loop', 'raft-hop',
  'hoop-corkscrew', 'lantern-leap', 'driftwood-beach', 'bowl',
] as const

export type SaebolOneCostume = typeof costumes[number]
