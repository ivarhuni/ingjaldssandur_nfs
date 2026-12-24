import type { FieldContext } from './field'
import { speedo, type Speedo, type SpeedoKind, type SpeedoState } from './speedo'
import { wayFinder, type WayFinder, type WayGoal, type WayOptions, type WayRider } from './way'

// Both at once, for whoever rides somewhere: the way in the world and the dial
// in the corner. One line where the mission is built, one in its frame.

/** What every drive here has already: nitro is what is left in the bottle, boosting that it burns. */
export interface RideState extends WayRider, Omit<SpeedoState,'nitro'> {
  speed:number
  nitro?:number
  boosting?:boolean
}
export interface RideGuide {
  /** Always 0. goal: where to, or undefined when there is nowhere to go. on: false for a film or a page. */
  update(dt:number,ride:RideState,goal?:WayGoal,on?:boolean):number
  show(on:boolean):void
  turn(kind:SpeedoKind):void
  dispose():void
  readonly way?:WayFinder
  readonly dial?:Speedo
}
/** way:false for the dial alone. */
export function rideGuide(ctx:FieldContext,kind:SpeedoKind,options:WayOptions|false={}):RideGuide {
  // A drive that is only calculated, in a test, has no picture to put them in.
  if(typeof HTMLCanvasElement==='undefined'||typeof Image==='undefined')
    return {update:()=>0,show(){},turn(){},dispose(){}}
  const way=options?wayFinder(ctx,options):undefined,dial=speedo(ctx,kind)
  const show=(on:boolean)=>{way?.show(on);dial.show(on)}
  return {
    way,dial,show,
    update(dt,ride,goal,on=true) {
      show(on)
      dial.update(dt,{speed:ride.speed,steer:ride.steer,nitro:ride.boosting,boost:ride.nitro??ride.boost,
        impact:ride.impact,height:ride.height,pitch:ride.pitch,roll:ride.roll,revs:ride.revs,recovered:ride.recovered})
      way?.to(goal)
      return way?.update(dt,ride)??0
    },
    turn:kind=>dial.turn(kind),
    dispose(){way?.dispose();dial.dispose()},
  }
}
