import type { SagaUnit } from './saga-beats'
import { courtesy, searchLeg } from './ghost-clues'

// All destinations a ValleyDrive may pass the rock on. Book pages share
// the same Brekka stop, but the beat is keyed by the current page's id.
const drives=['sheep','mow','rake','bale','wrap','rubbish','feed','bonfire','snowmobile','rally',
  'christmas','roadworks','shepherd','fishing','birds','kubb','bakery','quad','six','sled','heli','plane','haywing','plough'] as const
export const beatsA4:SagaUnit={
  events:{'rung-4':'duel'},
  relief:[{scene:'s06-end',at:1,relief:3.4}],
  beats:[
    // The first answer to the call for tracks. It is Kristján Guðmunds, and he has only been for milk (haywing).
    {mission:'rung-4',moment:'intro',cue:'s06-mid-6'},
    {mission:'haywing',moment:'intro',run:searchLeg},
    {mission:'heli',moment:'intro',run:searchLeg},
    ...drives.map(mission=>({mission,moment:'drive' as const,run:courtesy})),
  ],
}
