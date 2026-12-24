import { auroraDrive } from './aurora-run'
import { neonCup } from './neon-cup'
import type { BeatContext, SagaUnit } from './saga-beats'
import { lampOrder, sagaCar } from './saga-car'
import { tenthPage } from './saga-chapters'

/** The tenth page is played from the book, with its own opening and its own
 * ending. On the trail the last drive finishes it. Only where this page lights
 * the last lamp of the family's car does Mummi say so, once the page is over. */
export function rallyFinale({ctx,say}:BeatContext){
  if(!ctx||sagaCar.lamps.includes(tenthPage)||sagaCar.lamps.length+1<lampOrder.length)return
  const end=ctx.end
  ctx.end=(...result)=>{say('s10-mid-1');end(...result)}
}

export const beatsA7:SagaUnit={
  events:{'neon-cup':neonCup,'road-624':auroraDrive},
  relief:[{scene:'s10-pipur',at:8,relief:9.37}],
  beats:[{mission:tenthPage,moment:'intro',run:rallyFinale}],
}
