import { popKit } from './piece-pop'
import type { PieceKind } from './set-piece'

// The dress kind: boost tunnels and runs (slice K5) and the pop pieces,
// which the pop kit builds (src/piece-pop.ts). Until K5 replaces this file
// only the pop profile is built, so the validator rejects every tunnel and
// run as not built yet. K5 keeps the pop branch of each hook.
export const dressKind: PieceKind = {
  id: 'dress',
  profiles: ['pop'],
  samples: popKit.samples,
  validate: (track, spec) => spec.profile === 'pop' ? popKit.validate(track, spec) : [],
  props: spec => spec.profile === 'pop' ? popKit.props(spec) : [],
  cues: [],
  cuesFor: spec => spec.profile === 'pop' ? popKit.cues(spec) : [],
  build: (track, specs, ctx) => popKit.build(track, specs.filter(spec => spec.profile === 'pop'), ctx),
  budget: popKit.budget,
}
