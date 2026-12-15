// The button can be held while assistance delays delivery. Keep the HUD,
// haptics and detent synchronized without tying them to the audio clock.
export type NitroWaitFrame = {
  boostRequested?: boolean
  countdown: number
  nitro: number
  miniTurbo: number
  player: { boost: boolean, finished?: number | null }
  items?: { player?: { pad: number, turbo: number } }
}

export function boostPending(race:NitroWaitFrame) {
  const effect=race.items?.player
  return race.boostRequested === true && race.countdown<=0 && race.player.finished==null
    && race.nitro>0 && !race.player.boost && !(race.miniTurbo>0 || effect?.pad || effect?.turbo)
}

export class NitroWait {
  private elapsed=0
  private delivered=false
  private acknowledged=false
  pending=false

  reset() {
    this.elapsed=0
    this.delivered=this.acknowledged=this.pending=false
  }

  update(race:NitroWaitFrame,dt:number) {
    if(!race.boostRequested || race.countdown>0 || race.player.finished!=null) {
      this.reset()
      return false
    }
    const state=race.items?.player
    if(race.player.boost && !(race.miniTurbo>0 || state?.pad || state?.turbo))this.delivered=true
    if(this.delivered || !boostPending(race)) {
      this.elapsed=0
      this.pending=false
      return false
    }
    this.elapsed+=Math.max(0,dt)
    this.pending=this.elapsed>=.19
    if(!this.pending || this.acknowledged)return false
    this.acknowledged=true
    return true
  }
}
