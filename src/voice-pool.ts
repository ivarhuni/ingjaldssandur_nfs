// One budget across all seats, including hits, small material accents and
// wildlife. A multi-layer crash is stolen as a unit so it never loses its
// attack while leaving its tail behind. Timers use the audio clock.
export const priority = {warning:0, speech:1, own:2, other:3, debris:4, creature:5} as const
export const voiceCap = {shots:24, loops:6} as const
type Slot = {rank:number, level:number, until:number, stop:(at:number)=>void}

export function fadeVoice(gain: AudioParam, t: number, sources: readonly AudioScheduledSourceNode[]) {
  if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
  else gain.cancelScheduledValues(t)
  gain.linearRampToValueAtTime(0, t + .006)
  for (const source of sources) source.stop(t + .006)
}

export class VoicePool {
  private slots: Slot[] = []
  private hush = -Infinity
  private floor = 0

  get size() { return this.slots.length }

  private remove(i: number) {
    const last = this.slots.pop()!
    if (i < this.slots.length) this.slots[i] = last
  }

  // Use the current clock, not a cue's scheduled start. Booking a whistle
  // 800 ms ahead must never make a voice that is playing now disappear.
  take(now:number, until:number, rank:number, level:number, stop:Slot['stop']) {
    const slots = this.slots
    if (now < this.hush && rank > priority.own && level < this.floor) return false
    for (let i = slots.length; i--;) if (slots[i].until <= now) this.remove(i)
    if (slots.length === voiceCap.shots) {
      let weakest = 0
      for (let i = 1; i < slots.length; i++) {
        const a = slots[i], b = slots[weakest]
        if (a.rank > b.rank || a.rank === b.rank && (a.level < b.level || a.level === b.level && a.until < b.until)) weakest = i
      }
      const v = slots[weakest]
      if (v.rank < rank || v.rank === rank && v.level > level) return false
      v.stop(now)
      this.remove(weakest)
    }
    slots.push({rank, level, until, stop})
    return true
  }

  boom(now:number, level:number) {
    this.hush = now + .25
    this.floor = level * 10 ** (-18 / 20)
    for (let i = this.slots.length; i--;) {
      const v = this.slots[i]
      if (v.rank <= priority.own || v.level >= this.floor) continue
      if (v.until > now) v.stop(now)
      this.remove(i)
    }
  }
}
