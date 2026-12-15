import { loadScale } from './graphics'
import type { Profile } from './profile'

// Measure the inexpensive menus before a Stage exists. A median rejects a
// missed callback or the first short frame after a navigation. Start with a
// 50 Hz budget if the driver goes straight into a race.
export class MenuRefresh {
  private intervals = new Float64Array(15)
  private count = 0
  hz = 50
  reset() {
    this.count = 0
    this.hz = 50
  }
  sample(dt:number) {
    if(dt<=0 || dt>.04) return
    this.intervals[this.count++] = dt
    if(this.count===this.intervals.length) {
      this.hz = 1/this.intervals.sort()[7]
      this.count = 0
    }
  }
}
export const menuRefresh = new MenuRefresh()

// Scale is a fraction of this preset's budget. The fraction and any failed
// probe survive Retry, Resume and fullscreen changes. Stage.applyGraphics()
// starts a fresh controller when building a landscape or changing settings.
export class AdaptiveResolution {
  scale = 1
  shutterLimited = false
  private triedShutter = false
  private frames = 0
  private elapsed = 0
  private longest = 0
  private slow = 0
  private steady = 0
  private holdUp = 0
  private backoff = 16
  private plateau?: number
  private probe?: { scale:number, fps:number }

  constructor(private p:Pick<Profile,'quality'>) {}

  restart() {
    this.frames = this.elapsed = this.longest = this.slow = this.steady = 0
  }
  sample(dt:number, hz:number) {
    if(dt<=0 || this.p.quality==='high' || this.p.quality==='performance') return false
    this.frames++
    this.elapsed += dt
    this.longest = Math.max(this.longest,dt)
    if(this.elapsed<1.25 || this.frames<2) return false
    // Discard the longest interval so one shader link or GC can't soften a lap.
    const fps = (this.frames-1)/(this.elapsed-this.longest)
    this.frames = this.elapsed = this.longest = 0
    const target = Math.min(hz,60)
    this.slow = fps < target*.90 ? this.slow+1 : 0
    this.steady = fps >= target*.97 ? this.steady+1 : 0
    if(this.holdUp) this.holdUp--
    if(this.plateau!==undefined) {
      // If fewer pixels didn't help, keep the detail while the same bottleneck
      // persists. A load change or real recovery permits another trial.
      if(this.steady<3 && Math.abs(fps-this.plateau)<this.plateau*.15) return false
      this.plateau = undefined
      this.slow = 0
    }
    const previous = this.scale
    if(this.slow>=2) {
      const next = loadScale(this.p,this.scale,fps,hz)
      if(this.probe && this.probe.scale<this.scale) {
        // A sharper level missed its budget. Return to the working level
        // and avoid bouncing between two sizes on a vsync boundary.
        this.scale = this.probe.scale
        this.holdUp = this.backoff
        this.backoff = Math.min(this.backoff*2,128)
        this.probe = undefined
      } else if(this.probe && Math.abs(fps-this.probe.fps)<this.probe.fps*.04) {
        // Lowering the pixel count bought no time. Allow one extra step
        // under half-rate vsync before undoing the unhelpful reduction.
        if(next<this.scale && fps<target*.65) this.scale = next
        else {
          this.scale = this.probe.scale
          this.plateau = fps
          this.probe = undefined
        }
      } else if(next<this.scale) {
        this.probe = {scale:this.scale, fps}
        this.scale = next
      }
    } else if(this.steady>=3) {
      this.probe = undefined
      if(!this.holdUp && this.scale<1) {
        this.probe = {scale:this.scale, fps}
        this.scale = Math.min(1,this.scale*1.12)
      } else if(this.scale===1 && this.shutterLimited && !this.triedShutter) {
        // Give full resolution three good windows of its own before adding
        // blur. If it slows us down again, leave it off for this event.
        this.shutterLimited = false
        this.triedShutter = true
      }
    }
    if(this.scale===previous) return false
    this.shutterLimited = true
    this.restart()
    return true
  }
}
