import { featureAnchor } from './course-cards'

// Sparks count from the wake; the row lights from its first lantern and
// the last one fades out at the end.
const wake=featureAnchor('vonarland.lanterns','lanterns.wake')
const row=featureAnchor('vonarland.lanterns','lanterns.row')
const end=featureAnchor('vonarland.lanterns','lanterns.end')

// The miniature Samkomuhúsið hangs beyond the first right bend. Save
// early sparks until the row comes into view, then walk towards the hall.
export class HallLanterns {
  private lap=0
  private at=0
  private readonly starts=[0,0,0,0,0]
  peak=0
  release=0

  constructor(private readonly length:number) {}

  step(distance:number,tier:number,fired:boolean) {
    const lap=Math.floor(distance/this.length)
    if(lap<this.lap) return
    if(lap>this.lap) {
      this.lap=lap
      this.peak=this.release=0
      this.starts.fill(0)
    }
    const at=this.at=distance-lap*this.length
    if(at<wake || at>row+93 || this.release) return
    if(at<=row+80 && tier>this.peak) {
      this.light(this.peak+1,tier)
      this.peak=tier
    }
    // Even a single spark can finish the row. Only a real drift payout
    // counts, including a burst waiting behind the corner assist.
    if(fired && this.peak) {
      this.release=at
      this.light(this.peak+1,4)
    }
  }

  private light(first:number,last:number) {
    for(let i=first;i<=last;i++)
      this.starts[i]=Math.max(row,this.at,this.starts[i-1]+6)
  }

  // Use metres, not render time, so the response holds still on pause.
  // The leftmost example stays ambient. Fade behind the driver.
  glow(i:number) {
    const start=this.starts[i]
    if(!start || this.at<=start || this.at>=end) return 0
    const t=Math.min(1,(this.at-start)/7,(end-this.at)/51)
    return t*t*(3-2*t)
  }
}
