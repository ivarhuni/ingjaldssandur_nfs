import type { StoryInput } from './story-controls'
import type { StoryPlay } from './story-play'
import type { RoamDrive } from './roam-drive'

// What the pad can feel of a chapter. Counts only rise within one run, so a
// fresh run, a reopened page or a pause never replays an old event.
export interface StoryFeedbackFrame {
  readonly run:object
  readonly reached:number
  // The goal being worked on parks the crew for a handoff.
  readonly handoff:boolean
  readonly impact:number
  readonly kvitta:boolean
  // Hits on the open page, or -1 while no page is open.
  readonly page:number
}
export interface StoryFeedbackSource {
  readonly story:Pick<StoryPlay,'streak'|'interact'> & {readonly game?:{readonly play:{readonly score:number}}}
  readonly run:Pick<RoamDrive,'impact'>
  // The chapter's events on the impact bus (src/story-impacts.ts).
  readonly impacts?:{readonly impact:number}
}

// Until the controls carry Kvitta, the recover edge is the same button.
export function storyFeedbackFrame({story,run,impacts}:StoryFeedbackSource,input:StoryInput & {kvitta?:boolean}):StoryFeedbackFrame {
  return {run:story,reached:story.streak,handoff:story.interact,impact:Math.max(run.impact,impacts?.impact ?? 0),
    kvitta:'kvitta' in input ? !!input.kvitta : input.reset,page:story.game?.play.score ?? -1}
}

const tap=(duration:number,weakMagnitude:number,strongMagnitude:number)=>
  ({duration,weakMagnitude,strongMagnitude})
// Ordered from the least to the most important. On one pad a pulse may cut a
// less important one short; a less important one inside a pulse is dropped.
export const storyPulses={
  page:tap(30,.26,.04),
  kvitta:tap(40,.34,.05),
  goal:tap(52,.4,.08),
  impact:tap(94,.28,.44),
  handoff:tap(118,.3,.32),
}
export type StoryPulse=keyof typeof storyPulses
const rank:readonly StoryPulse[]=['page','kvitta','goal','impact','handoff']
// What happens to the vehicle belongs to the driver's seat. A press belongs
// to the pad that made it.
export const vehiclePulse=(kind:StoryPulse)=>kind==='goal' || kind==='impact' || kind==='handoff'
// RoamDrive reports the speed lost against an obstacle; below this it is a
// graze or the car leaning on something it has already hit.
const bump=.12

export class StoryFeedback {
  private last?:StoryFeedbackFrame
  private readonly busy=new Map<GamepadHapticActuator,{next:number,playing:StoryPulse}>()
  private readonly unavailable=new WeakSet<GamepadHapticActuator>()

  stop() {
    this.last=undefined
    for(const motor of this.busy.keys()) {
      try { void motor.reset().catch(()=>{}) } catch { /* Already disconnected. */ }
    }
    this.busy.clear()
  }

  // `target` names the pad for each event, or none. Only a new run starts
  // quiet: an event on the frame the pad changes is still felt.
  update(f:StoryFeedbackFrame,target:(kind:StoryPulse)=>Gamepad|undefined,now=performance.now()) {
    const last=this.last
    this.last=f
    if(last?.run!==f.run)return
    const reached=f.reached>last.reached
    const events:(StoryPulse|false)[]=[
      reached && last.handoff && 'handoff',
      f.impact>=bump && last.impact<bump && 'impact',
      reached && !last.handoff && 'goal',
      f.kvitta && !last.kvitta && 'kvitta',
      f.page>=0 && last.page>=0 && f.page>last.page && 'page',
    ]
    const served=new Set<GamepadHapticActuator>()
    for(const kind of events) {
      if(!kind)continue
      let motor:GamepadHapticActuator|undefined|null
      try {
        motor=target(kind)?.vibrationActuator
        if(!motor?.playEffect || !motor.reset || this.unavailable.has(motor) || served.has(motor))continue
        served.add(motor)
        const state=this.busy.get(motor)
        if(state && now<state.next && rank.indexOf(kind)<=rank.indexOf(state.playing))continue
        const pulse=kind==='impact' ? tap(storyPulses.impact.duration,storyPulses.impact.weakMagnitude,
          Math.min(storyPulses.impact.strongMagnitude,.16+.4*f.impact)) : storyPulses[kind]
        this.busy.set(motor,{next:now+pulse.duration+35,playing:kind})
        const output=motor
        void output.playEffect('dual-rumble',pulse).catch(()=>this.unavailable.add(output))
      } catch {
        // A platform can expose a gamepad without implementing dual-rumble.
        if(motor)this.unavailable.add(motor)
      }
    }
  }
}
