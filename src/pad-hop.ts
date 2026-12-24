import { turboSeconds } from './circuit-drift'
import type { Race } from './race'
import { forkAt } from './race-forks'
import type { ItemGate } from './race-items'
import { raceStunts } from './race-stunts'
import type { Drive } from './types'

export type HopCue = 'flags' | 'hop' | 'landed'

// Every third safe strip, starting with the first. Use the actual strip
// contacts so steering, hills, assists and the normal pad stay in sync.
export class PadHop {
  private readonly strips:ItemGate[]
  private lap=0
  private index=0
  private down=false
  private lastTap=-Infinity
  private armedUntil=-Infinity
  private burstUntil=-Infinity
  private scored=-Infinity
  private prompt?:HopCue
  private driver?:Race['player']
  private track?:Race['track']
  flash=0

  constructor(gates:readonly ItemGate[]) {
    let number=0
    this.strips=gates.filter(g=>g.kind==='pad' && number++%3===0)
  }

  get target():ItemGate|undefined { return this.strips[this.index] }
  /** Which of the lap's strips that is, from 0. */
  get next() { return this.index }

  // Race applies the lock after update. Both the roadside flags and the
  // HUD need the live branch, and only for a strip inside that same fork.
  get offered() {
    const gate=this.target, p=this.driver, track=this.track
    if(!gate)return false
    if(!p || !track || p.branch*gate.lateral>=0)return true
    const fork=forkAt(raceStunts(track).forks,p.distance%track.length)
    return !fork || gate.distance<fork.start || gate.distance>fork.end
  }

  get cue():HopCue|undefined {
    if((this.prompt==='flags' || this.prompt==='hop') && !this.offered)return
    return this.prompt
  }
  set cue(value:HopCue|undefined) { this.prompt=value }

  update(r:Race,input:Drive) {
    const {player:p,items,time:t}=r
    this.driver=p
    this.track=r.track
    const press=input.handbrake && !this.down
    this.down=input.handbrake
    const state=items.player
    const clear=items.enabled && !input.reset && !state.hit && p.speed>9 &&
      input.throttle>.2 && input.brake<.1 && (!r.manual || input.clutch<.45) &&
      r.grass<=.35 && r.impact<.52
    this.flash=Math.max(0,1-(t-this.scored)/.74)
    this.cue=this.flash?'landed':undefined
    if(!clear) this.armedUntil=this.burstUntil=-Infinity

    // Let the strip finish pushing first. Never stack, steal time from a
    // stronger drift or override the driver's own nitro, brakes or clutch.
    if(this.burstUntil>=t) {
      if(press || r.driftTier || r.miniTurbo) this.burstUntil=-Infinity
      else if(!items.riddenPad && !state.pad && !state.turbo && !input.handbrake &&
              !input.boost && r.throttle>.2 && r.assistBraking<.1) {
        r.miniTurboTier=1
        r.miniTurbo=turboSeconds[1]
        this.burstUntil=-Infinity
      }
    }

    // Advance once, even if a driver steers out and comes back or recovers.
    if(p.distance<0 || !this.strips.length) return
    const length=r.track.length, lap=Math.floor(p.distance/length)
    const at=p.distance-lap*length
    if(lap>this.lap) {
      this.lap=lap
      this.index=0
      this.armedUntil=-Infinity
    }
    while(this.target && at>this.target.distance+this.target.length*.5+.6) {
      this.index++
      this.armedUntil=-Infinity
    }
    const gate=this.target
    const fresh=t-this.lastTap>=.6
    if(press) this.lastTap=t
    if(!gate || !clear || r.driftTier || r.miniTurbo || !this.offered) {
      this.armedUntil=-Infinity
      return
    }
    const gap=gate.distance-gate.length*.5-at
    const simple=r.assisted && r.difficulty==='rookie'
    const grace=simple?.7:.5
    const aligned=Math.abs(p.lateral-gate.lateral)<gate.width*.5+(r.assisted?.7:.22)
    const ready=gap<=p.speed*grace && gap>=-Math.min(gate.length*(simple?1:.5),p.speed*(simple?.46:.3))
    if(press) {
      // Corner assist can slow the car after the cue. Give an aligned
      // Rookie tap time to reach this strip without inviting earlier taps.
      const contact=simple && aligned && gap>0 ? .85 : grace
      this.armedUntil=fresh && ready && r.hop>0 ? t+contact : -Infinity
    }
    if(this.armedUntil>=t && aligned && items.riddenPad===gate && state.pad>0) {
      this.index++
      this.armedUntil=-Infinity
      this.scored=t
      this.flash=1
      this.cue='landed'
      r.nitro=Math.min(1,r.nitro+.2)
      // Corner help can stay on the brake for nearly three seconds after
      // the first Villingadalur strip. Leave room to clear that bend, but
      // continue to cancel the kick immediately if the driver lifts.
      this.burstUntil=t+(r.assisted?4.3:2.6)
    } else if(!this.flash && !this.down && this.armedUntil<t && fresh) {
      if(ready && aligned) this.cue='hop'
      else if(gap>0 && gap<p.speed*1.8) this.cue='flags'
    }
  }
}
