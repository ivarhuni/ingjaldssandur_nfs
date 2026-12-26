import type { StoryLine } from './story-book'
import type { MissionKit } from './mission-kit'

// The end of a page or a visit. What the child did last is seen for a moment, and
// then the blanket has them: whoever speaks is heard out over the leap, and an
// answer to him waits for the photograph.

/** Seconds from the last thing done to the celebration. */
export const closing=1.8

export interface Closing {readonly id:string,readonly line:StoryLine}

/** now: said over the last picture and on over the leap. later: at the photograph. */
export function farewell(kit:MissionKit|undefined,now?:Closing,later:readonly Closing[]=[]) {
  if(!kit)return
  for(const {id,line:{speaker:who,text}} of now?[now,...later]:later)kit.words({[id]:{who,is:text,en:text}})
  if(now)kit.say(now.id)
  kit.host.parting.push(...later.map(({id})=>id))
}
