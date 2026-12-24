// When the key is shown, and when the game does the work by itself: the sign
// stands there as a job begins until he has done it once, comes back after six
// seconds of nothing, and after twenty the job is done without him, slowly.
export const signs={again:6,line:12,alone:20} as const

export class Ask {
  private idle=0
  private touched=false
  begin() {
    this.idle=0
    this.touched=false
  }
  update(dt:number,held:boolean) {
    this.idle=held?0:this.idle+dt
    this.touched||=held
  }
  get sign() { return this.idle>0&&(this.idle>signs.again||!this.touched) }
  /** Time for the line of this step once more. */
  get told() { return this.idle>signs.line }
  get alone() { return this.idle>signs.alone }
}
