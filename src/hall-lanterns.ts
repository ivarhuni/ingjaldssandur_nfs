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
    if(at<165 || at>318 || this.release) return
    if(at<=305 && tier>this.peak) {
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
      this.starts[i]=Math.max(225,this.at,this.starts[i-1]+6)
  }

  // Use metres, not render time, so the response holds still on pause.
  // The leftmost example stays ambient. Fade behind the driver.
  glow(i:number) {
    const start=this.starts[i]
    if(!start || this.at<=start || this.at>=491) return 0
    const t=Math.min(1,(this.at-start)/7,(491-this.at)/51)
    return t*t*(3-2*t)
  }
}
