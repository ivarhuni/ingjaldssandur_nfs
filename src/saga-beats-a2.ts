import { opening } from './cutscenes/set-a2-brekka'
import type { BeatContext, SagaBeat, SagaUnit } from './saga-beats'
import type { Story } from './story'

// What happens inside the missions of chapters 2 and 3: somebody answers the
// call. Every job keeps its own checkpoints, steering, page and horn.
const phaseOf=(field:NonNullable<BeatContext['field']>)=>'story' in field?(field as Story).story.phase:field.phase

/** "Heyrt og kvittað!", two seconds after a job gets under way from its start. */
const answered=(cue:string)=>({field,say}:BeatContext)=>{
  if(!field)return
  const update=field.update.bind(field)
  let driven=0
  field.update=(dt,input)=>{
    update(dt,input)
    if(driven<0||phaseOf(field)!=='drive')return
    // A job taken up again halfway was answered the first time.
    if(!driven&&'story' in field&&((field as Story).story.step||(field as Story).story.target)){driven=-1;return}
    driven+=dt
    if(driven>=2){driven=-1;say(cue)}
  }
}

/**
 * Its film has just said the first two lines of the mowing, so the Massey
 * rolls out of the yard with the job under way. What was skipped comes over
 * the radio, and a replay from the map keeps the whole conversation.
 */
export function mowingAlready({field,ctx}:BeatContext) {
  if(ctx?.sagaOpening!=='s03-open'||!field||!('story' in field))return
  const {story,run}=field as Story
  if(story.phase!=='intro')return
  run.speed=7
  story.enter(run,([['mow-intro-1',.6],['mow-intro-2',5]] as const).filter(([,at])=>opening.watched<=at).map(([cue])=>cue))
}

/** One bell is still out there: it is heard on the ridge at the end of the chapter. Only the
 * story says so: from the map Kolla has hers. The welcome home stands on the screen for eight seconds first. */
function oneMissing({ctx,say}:BeatContext) {if(ctx?.onTrail)say('s02-mid-2',undefined,8)}

/** It waits for the photograph: in the blanket it would lie over the count of the neighbours. */
function atThePhotograph(cue:string) {return ({ctx,say}:BeatContext)=>{if(ctx?.kit)ctx.kit.host.parting.push(cue);else say(cue)}}

const beats:readonly SagaBeat[]=[
  {mission:'mow',moment:'intro',run:mowingAlready},
  {mission:'mow',moment:'intro',run:answered('utkall-answer-gudni')},
  {mission:'quad',moment:'outro',run:oneMissing},
  // Somebody has been at the turnips long before one rolls out from behind the bales.
  {mission:'wrap',moment:'outro',run:atThePhotograph('s03-mid-3')},
]

export const beatsA2:SagaUnit={
  events:{'rung-8':'duel','rung-7':'duel'},
  beats,
  relief:[{scene:'s02-open',at:11.9,relief:12.6},{scene:'s02-end',at:5,relief:8.9},{scene:'s03-end',at:5.6,relief:8.8}],
}