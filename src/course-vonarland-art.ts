// Costumes and ornament meshes for the set-pieces of this circuit's card
// (src/course-vonarland.ts). Today's layout uses only the shared kind art.
//
// The long layout's pieces name these costumes. Today's kinds draw their
// shared base art and read no costume yet, so each entry is only the key
// its piece names; the meshes, lap-two dress and the linking beats arrive
// in track step b, once the kinds read costumes (decision 7.5 in
// .studio/t3/tracks/decision.md, section 5.5 for the looks).
// Linking beats of the long lap: the lantern garden on the bench road
// (Ljóskeragarðurinn) is today's garden at the card's 'lanterns.*'
// anchors; the dance floor of light tiles on the finish straight
// (Dansgólfið) is not built.
export const costumes = [
  'flower-jump', 'northern-lights-tunnel', 'cream-cake', 'accordion-bridge', 'picture-screens',
  'waltz-loop', 'mirror-ball-jump', 'bouncy-castle', 'carousel',
] as const

export type VonarlandCostume = typeof costumes[number]
