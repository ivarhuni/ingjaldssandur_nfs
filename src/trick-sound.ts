import type { TrickRun } from './race-tricks'
import type { Studio } from './sound-studio'

// The beat of the great places in the ear: three dull knocks on the same
// wood, one soft note at the flash, then one soft chord for what the press was
// worth. Nothing climbs or alternates: heard lap after lap, that is a siren.
const worth = [[],[523],[523,659],[523,659,784]]

export class TrickSound {
  private bars = 0
  private flash = false
  private count = 0

  step(run:TrickRun|undefined, s:Studio|undefined, open:boolean) {
    if(!run) return
    const play = open && !!s, t = s ? s.ctx.currentTime : 0
    if(run.bars!==this.bars) {
      if(run.bars>this.bars && play && run.grade===undefined) {
        s!.note(s!.cues,t,'triangle',196,.12,.3,0,.003,118)
        s!.note(s!.cues,t,'sine',98,.13,.3,0,.002,62)
      }
      this.bars = run.bars
      this.flash = false
    }
    if(run.bars===3 && !this.flash && run.until<.05 && run.grade===undefined) {
      this.flash = true
      if(play) s!.note(s!.cues,t,'sine',587,.3,.2,0,.004)
    }
    if(run.count===this.count) return
    this.count = run.count
    const grade = run.grade ?? 0
    if(!play || !grade) return
    for(const [i,f] of worth[grade].entries()) s!.note(s!.cues,t,'triangle',f,.34,.17-.03*i,0,.008)
  }
}
