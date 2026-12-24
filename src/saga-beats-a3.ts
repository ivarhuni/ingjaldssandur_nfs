import { cupRace, harbourShow } from './cup-day'
import type { BeatContext, SagaUnit } from './saga-beats'
import type { Story } from './story'

function finishLine({field,say}:BeatContext){
  if(field&&'say' in field)field.say=say
}

function bettyAnswers({field,say,ctx}:BeatContext){
  if(ctx?.sagaOpening!=='s04-open'||!field||!('story' in field))return
  const {story}=field as Story
  if(story.step||story.target)return
  let time=0
  const update=field.update.bind(field)
  field.update=(dt,input)=>{
    update(dt,input)
    if(story.phase!=='drive'||time>=2)return
    time+=dt
    if(time>=2)say('utkall-answer-betty')
  }
}

export const beatsA3:SagaUnit={
  events:{'rung-6':'duel','rung-5':'duel','cup-1':cupRace(0),'cup-2':cupRace(1),show:harbourShow,'cup-3':cupRace(2)},
  beats:[
    {mission:'rubbish',moment:'intro',run:bettyAnswers},
    {mission:'cup-1',moment:'intro',run:finishLine},
    {mission:'cup-2',moment:'intro',run:finishLine},
    {mission:'show',moment:'intro',cue:'s05-mid-3'},
  ],
  relief:[{scene:'s04-end',at:10.4,relief:14.3},{scene:'s05-end',at:14.3,relief:15.6}],
}
