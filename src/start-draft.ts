import { aheadSteps } from './ahead'
import { skinSteps } from './cockpit/skins'
import { activeGraphics } from './graphics'
import { grimeSteps } from './grime-tile'
import { itemSteps } from './item-ahead'
import { laySteps } from './meadow-lay'
import { standingGrass } from './meadow-size'
import type { NextRace } from './next-race'
import { podiumSteps } from './show/podium-trailer'
import { advance, type Steps } from './steps'
import { isRacingTrack } from './tracks'
import { lowLandSteps } from './valley-fog'

type Next=Pick<NextRace,'track'|'competitive'>

// What a start makes that is the same whoever races: skins of the cabin, dirt,
// the lie of the grass, the podium, the weapons. Each part keeps what it has
// made, so nothing here is made twice and a start takes what is ready. What
// fails here is made by the start itself, and the others are ready all the same.
function* work({track,competitive}:Next, winter:boolean):Steps<void> {
  yield* aheadSteps('skins',skinSteps(),'skins of the cabin')
  yield* aheadSteps('dirt',grimeSteps())
  if(!winter && standingGrass()) yield* aheadSteps('grass',laySteps(),'the lie of the grass')
  if(activeGraphics().shader==='high') yield* aheadSteps('mist',lowLandSteps(track),'low land for the mist')
  if(!isRacingTrack(track)) return
  yield* aheadSteps('podium',podiumSteps())
  if(competitive) yield* itemSteps(track.id)
}

/** Idle work on a start. Call with the graphics of the race in force. */
export class StartDraft {
  private key=''
  private steps?:Steps<void>

  /** True once all of it waits. */
  prepare(next:Next, winter:boolean, budgetMs:number) {
    const key=JSON.stringify([next.track.id,next.competitive,winter,activeGraphics()])
    if(key!==this.key) {
      this.key=key
      // What it has in hand goes back.
      this.steps?.return()
      this.steps=work(next,winter)
    }
    if(this.steps && advance(this.steps,budgetMs).done) this.steps=undefined
    return !this.steps
  }
}
