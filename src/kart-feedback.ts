import { styleTag } from './item-style'
import { driftOnHold } from './circuit-drift'
import type { Race } from './race'
import type { ItemEvent, ItemState } from './race-items'
import { NitroWait, type NitroWaitFrame } from './nitro-wait'

// Only consume public race observations. The local seat is also remapped in
// LAN frames, and the same item event can survive many consecutive frames.
export interface FeedbackFrame extends NitroWaitFrame, Pick<Race,'throttle'|'driftTier'|'driftExit'|'miniTurboTier'|'impact'|'assistBraking'> {
  player:Pick<Race['player'],'finished'|'boost'|'speed'>
  tricks?:{bars:number, count:number, grade?:number, thrown:number, power:number, extra:number}
  items:{playerIndex:number; player:Pick<ItemState,'pad'|'turbo'> & {sog?:number}; events:readonly Pick<ItemEvent,'id'|'kind'|'racer'|'auto'|'heat'|'tags'|'level'>[]}
}

const tap=(duration:number,weakMagnitude:number,strongMagnitude:number)=>
  ({duration,weakMagnitude,strongMagnitude})
const charge=[undefined,tap(28,.24,.04),tap(34,.35,.07),tap(42,.46,.12)]
const release=[undefined,tap(65,.18,.23),tap(78,.23,.32),tap(92,.28,.42)]
const launch=tap(56,.17,.25), crash=tap(94,.28,.44)
// The grid in the hands: a knock for every lamp, and three quick ones, each
// harder than the last, while the lamps say now (nowWindow in show/start-line).
const lamp=tap(70,.10,.30), ready=[tap(55,.24,.08),tap(60,.36,.18),tap(65,.5,.32)]
function gridTap(before:number,now:number) {
  if(before<=0 || now<=0) return
  if(Math.ceil(now)<Math.ceil(before)) return lamp
  const share=(left:number)=>left>.45 ? 0 : left>.3 ? 1 : left>.15 ? 2 : 3
  return share(now)>share(before) ? ready[share(now)-1] : undefined
}
const withheld=tap(26,.15,0)
const pedal=tap(30,.17,.025)
const itemTaps:Partial<Record<ItemEvent['kind'],ReturnType<typeof tap>>>={
  pickup:tap(46,.38,.06), use:tap(62,.29,.21), block:tap(54,.23,.15), hit:tap(112,.34,.53),
  // The stamp at the end of the reel: one light weak-motor tick.
  reveal:tap(40,.3,0),
  // The driver's own switch clicks in the hand. The game's pick does not.
  switch:tap(18,.18,0),
}

// A hot shot kicks harder than a plain one: one flame, two, three.
const hotTaps=[undefined,tap(70,.34,.30),tap(84,.4,.4),tap(110,.46,.55)]

const air=tap(70,.30,.26), draft=tap(90,.25,.30), purr=tap(100,.12,0)
const deploy=tap(30,.20,.05), block=tap(80,.30,.40)
const catchTap=tap(50,.45,.35), clink=tap(40,.35,.10), triple=tap(120,.50,.50)
function itemPulse(event:FeedbackFrame['items']['events'][number]) {
  if(event.auto)return
  if(event.tags===styleTag.block)return block
  if(event.kind==='style' && !event.heat){
    if(event.tags===styleTag.catch)return catchTap
    if(event.tags===styleTag.fumble)return withheld
    if(event.tags===styleTag.draft)return draft
    if(event.tags===styleTag.fuse)return clink
    return deploy
  }
  if((event.kind==='use'||event.kind==='style') && event.heat)
    return (event.tags ?? 0)&styleTag.air ? air : hotTaps[event.heat]
  return itemTaps[event.kind]
}

// The great places count in the hands as well: one, two, three, each harder,
// a jolt for what the press was worth, and the kick of the catapult.
const bars=[undefined,tap(70,.16,.14),tap(80,.26,.24),tap(95,.40,.36)]
const judged=[undefined,tap(90,.34,.30),tap(130,.46,.44),tap(200,.62,.66)]
const turned=tap(60,.30,.22)
const thrown=[undefined,tap(120,.24,.34),tap(170,.34,.50),tap(260,.50,.72)]

export class KartFeedback {
  private trickBars=0
  private trickCount=0
  private trickExtra=0
  private trickThrown=Infinity
  private index=-1
  private id=''
  private event=0
  private tier=0
  private turbo=0
  private countdown=0
  private impact=0
  private next=0
  private purrAt=0
  private ringAt=0
  private rings=0
  private third=false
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
    this.next=this.purrAt=this.rings=0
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
      : this.countdown>0 && !r.countdown && r.throttle>.1 ? launch : gridTap(this.countdown,r.countdown)
    this.catching=catchGas
    const {tricks}=r
    if(tricks) {
      if(tricks.count!==this.trickCount) cue=judged[tricks.grade ?? 0] ?? cue
      else if(tricks.extra>this.trickExtra) cue=turned
      else if(tricks.bars>this.trickBars) cue=bars[tricks.bars] ?? cue
      else if(tricks.thrown<this.trickThrown && tricks.thrown<.2) cue=thrown[tricks.power] ?? cue
      this.trickCount=tricks.count
      this.trickExtra=tricks.extra
      this.trickBars=tricks.bars
      this.trickThrown=tricks.thrown
    }
    const events=r.items.events
    for(let i=events.length-1;i>=0 && events[i].id>this.event;i--) {
      const event=events[i]
      if(event.racer!==r.items.playerIndex) continue
      const pulse=itemPulse(event)
      if(pulse===clink && !fresh){
        this.third=event.level===3
        this.rings=(event.level ?? 2)-1
        this.ringAt=now+90
      }
      if(pulse && (!cue || pulse.duration>cue.duration)) cue=pulse
    }
    if(this.rings && now>=this.ringAt){
      if(now-this.ringAt<90 && !cue)cue=this.rings===2?clink:this.rings===1 && this.third?triple:clink
      this.rings--
      this.ringAt+=90
    }
    if(!cue && r.items.player.sog && now>=this.purrAt){cue=purr;this.purrAt=now+110}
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
    if(cue!==withheld && cue!==purr) this.next=now+(cue===clink?75:Math.max(100,cue.duration+35))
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
