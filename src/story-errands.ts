import type { Object3D } from 'three'
import type { StoryPlay } from './story-play'

// Transfer each slot at the same instant on the trailer and at the stop.
// During unloading the logical cargo still holds the full collection.
export function storedCargo(story:StoryPlay,i:number) {
  return story.phase==='outro'||story.phase==='done'||story.step>1||
    story.step===1 && story.progress>(i+.5)/story.route[0].length
}

// The first 0.48 s of the existing pickup cheer. One soft rebound.
function landingHeight(spark:number) {
  const t=1-spark
  if(t<.23)return .43*(1-(t/.23)**2)
  const bounce=(t-.23)/.17
  return .055*4*bounce*(1-bounce)
}

// Timber and sacks both unload one slot at a time. Only the sacks drop
// over the rail when a passenger grabs them on the move.
export function trailerCargo(loads:readonly Object3D[],tool:'haul'|'wood') {
  let landing=-1
  return (story:StoryPlay,picked:number,animate:boolean)=>{
    const chase=tool==='haul' && story.phase==='drive' && !story.step && !story.game
    if(!animate || !chase || story.spark<=.6)landing=-1
    else if(picked>=0)landing=picked
    const count=story.cargo
    for(let i=0;i<loads.length;i++) {
      loads[i].visible=i<count && !storedCargo(story,i)
      if(tool==='haul')loads[i].position.y=i===landing?landingHeight(story.spark):0
    }
  }
}
