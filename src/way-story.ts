import { storyIcon } from './story-hud'
import type { StoryAction, StoryGoal, StoryPlay } from './story-play'
import type { WayGoal } from './way'

// The next stop of a chapter as a goal of the way. The picture is the job's.
const pictures:Partial<Record<StoryAction,Parameters<typeof storyIcon>[0]>>={
  call:'sheep',pen:'sheep',bale:'bale',home:'barn',wrap:'wrap',stack:'bale',load:'feed',feed:'feed',
  collect:'rubbish',sort:'rubbish',wood:'bonfire',deliver:'bonfire',watch:'bonfire',snow:'snowmobile',gate:'rally',finish:'rally',
}
export function storyWay() {
  let goal:StoryGoal|undefined,way:WayGoal|undefined
  return (story:StoryPlay)=>{
    if(story.phase!=='drive'||story.game||!story.goal)return
    // In the hayfield the standing grass and the loose hay are the sign.
    if(story.goal.action==='mow'||story.goal.action==='rake')return
    if(goal!==story.goal) {
      goal=story.goal
      const {x,z,radius,action}=goal
      // The story's own hand on the wheel drives straight at a stop. Only the rally follows 624.
      way={x,z,radius,picture:storyIcon(pictures[action]??'assist'),open:story.chapter.id!=='rally',progress:0}
    }
    way!.progress=story.baleReady?.06:story.progress
    return way
  }
}
