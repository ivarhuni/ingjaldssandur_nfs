import { chase } from './ghost-chase'
import type { SagaUnit } from './saga-beats'
import { behindTheQuad, trapA, trapB } from './trap-play'

// Chapter 7: the chase after "Vaktin", the two traps, and the ride to the cellar.
export const beatsA5:SagaUnit={
  events:{chase,'trap-a':trapA,'trap-b':trapB},
  follow:behindTheQuad,
  relief:[{scene:'s07-open',at:35,relief:38},{scene:'s07-plan-a',at:3.2,relief:5.2},{scene:'s07-hver-ertu',at:13.2,relief:16.2},{scene:'s07-hver-er-tha',at:6,relief:9.3}],
}
