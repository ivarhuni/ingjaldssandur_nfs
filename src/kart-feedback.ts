import { driftOnHold } from './circuit-drift'
import type { Race } from './race'
import type { ItemEvent, ItemState } from './race-items'
import { NitroWait, type NitroWaitFrame } from './nitro-wait'

// Only consume public race observations. The local seat is also remapped in
// LAN frames, and the same item event can survive many consecutive frames.
export interface FeedbackFrame extends NitroWaitFrame, Pick<Race,'throttle'|'driftTier'|'driftExit'|'miniTurboTier'|'impact'|'assistBraking'> {
  player:Pick<Race['player'],'finished'|'boost'|'speed'>
  items:{playerIndex:number; player:Pick<ItemState,'pad'|'turbo'>; events:readonly Pick<ItemEvent,'id'|'kind'|'racer'>[]}
}

const tap=(duration:number,weakMagnitude:number,strongMagnitude:number)=>
  ({duration,weakMagnitude,strongMagnitude})
const charge=[undefined,tap(28,.24,.04),tap(34,.35,.07),tap(42,.46,.12)]
const release=[undefined,tap(65,.18,.23),tap(78,.23,.32),tap(92,.28,.42)]
const launch=tap(56,.17,.25), crash=tap(94,.28,.44)
const withheld=tap(26,.15,0)
const pedal=tap(30,.17,.025)
const itemTaps:Partial<Record<ItemEvent['kind'],ReturnType<typeof tap>>>={
  pickup:tap(46,.38,.06), use:tap(62,.29,.21), block:tap(54,.23,.15), hit:tap(112,.34,.53),
  // The stamp at the end of the reel: one light weak-motor tick.
  reveal:tap(40,.3,0),
}

export class KartFeedback {
  private index=-1
  private id=''
  private event=0
  private tier=0
  private turbo=0
  private countdown=0
  private impact=0
  private next=0
  private lastCharge=false
  private catching=false
  private readonly nitro=new NitroWait()
  private lastFrame=0
  private ignoreHeld=false
  private active?:GamepadHapticActuator
  private unavailable=new WeakSet<GamepadHapticActuator>()

  stop() {
    if(this.index!==-1) this.nitro.reset()
    this.index=-1
    this.next=0
    const active=this.active
    if (!active) return
    this.active=undefined
    try { void active.reset().catch(()=>{}) } catch { /* Already disconnected. */ }
  }

  update(r:FeedbackFrame, pad:Gamepad, now=performance.now()) {
    const fresh=pad.index!==this.index || pad.id!==this.id
    if (fresh) {
      this.stop()
      this.index=pad.index
      this.id=pad.id
      this.event=0
      this.lastFrame=now
      this.ignoreHeld=!!r.boostRequested
    }
    if(!r.boostRequested) this.ignoreHeld=false
    const dt=Math.min(.125,(now-this.lastFrame)/1000)
    this.lastFrame=now
    const waiting=!this.ignoreHeld && this.nitro.update(r,dt)
    const charged=r.driftTier>this.tier
    const catchGas=r.driftExit?.stage==='catch'
    const waitingToFire=driftOnHold(r)
    const fired=!waitingToFire && r.miniTurboTier>this.turbo
    let cue=r.impact>=.42 && this.impact<.42 ? crash
      : fired ? release[r.miniTurboTier]
      : charged ? charge[r.driftTier]
      : catchGas && !this.catching ? pedal
      : this.countdown>0 && !r.countdown && r.throttle>.1 ? launch : undefined
    this.catching=catchGas
    const events=r.items.events
    for(let i=events.length-1;i>=0 && events[i].id>this.event;i--) {
      const event=events[i]
      if(event.racer!==r.items.playerIndex) continue
      const pulse=itemTaps[event.kind]
      if(pulse && (!cue || pulse.duration>cue.duration)) cue=pulse
    }
    if(events.length) this.event=Math.max(this.event,events[events.length-1].id)
    // A light detent for the same delayed press as the HUD and sound.
    // Reserve it for corner assistance actively cutting the bottle.
    if(!cue && waiting && r.assistBraking>=.1 && r.player.speed>4) cue=withheld
    this.impact=r.impact
    this.countdown=r.countdown
    this.tier=r.driftTier
    if(!waitingToFire)this.turbo=r.miniTurboTier
    // Establish a quiet baseline after pause/reconnect. A drift release can
    // replace the little charge tick it immediately follows.
    if(fresh || !cue || (now<this.next && !(fired && this.lastCharge))) return
    // A pickup, collision or drift cue can immediately replace the detent.
    if(cue!==withheld) this.next=now+Math.max(100,cue.duration+35)
    this.lastCharge=cue===charge[r.driftTier] || cue===pedal
    let motor:GamepadHapticActuator|undefined
    try {
      motor=pad.vibrationActuator
      if(!motor?.playEffect || !motor.reset || this.unavailable.has(motor)) return
      const output=this.active=motor
      void output.playEffect('dual-rumble',cue).catch(()=>this.unavailable.add(output))
    } catch {
      // A platform can expose a gamepad without implementing dual-rumble.
      if(motor) this.unavailable.add(motor)
    }
  }
}
