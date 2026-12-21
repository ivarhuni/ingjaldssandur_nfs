import { driftOnHold } from './circuit-drift'
import type { Race } from './race'
import { Induction } from './induction'
import { NitroWait } from './nitro-wait'
import type { Impacts } from './material-audio'
import type { engineSpec } from './audio'
import { styleTag } from './item-style'
import { amp } from './item-core'
import { itemTime, legacyTier, type ItemEvent } from './race-items'
import { reelTicks, revealTime } from './item-reveal'
import type { ImpactKind } from './impact-kit'
import type { ItemBank } from './item-sound-bank'
import { ItemSounds } from './item-sounds'

type ImpactCall = (time:number,kind:ImpactKind,intensity:number,pan:number)=>void

// Short sounds are scheduled on the same bus as the engine. They inherit
// pause, photo mode, mute and the player's effects slider.
type FoleyStudio = {
  // The item game's strips. A test rig has neither and hears the older cues.
  ctx?: BaseAudioContext
  mix?: import('./mix-director').MixDirector
  items?: ItemBank
  hits: Pick<Impacts,'play'>
  glass: PeriodicWave
  reed: PeriodicWave
  duck:(time:number)=>void
  duckMusic:(time:number,depthDb:number,hold:number,release:number)=>void
  note:(out:AudioNode,t:number,voice:OscillatorType|PeriodicWave,pitch:number,length:number,
    gain:number,pan?:number,attack?:number,endPitch?:number,glide?:number)=>void
  burst:(out:AudioNode,t:number,pitch:number,q:number,length:number,gain:number,
    pan?:number,attack?:number)=>void
}

const clamp=(x:number)=>Math.max(-1,Math.min(1,x))
const detune=()=>.96 + Math.random()*.08
// The strip's crossings, shared with the HUD: the last one is the stamp.
const ticks=reelTicks().slice(0,-1)

// The network sends the last few events on every snapshot. A warning or hit
// is heard exactly once, including if the snapshot repeats or arrives late.
export class EventCursor {
  private last = -1
  take(event:ItemEvent, items?:Pick<Race['items'],'states'|'shots'>) {
    if (event.id <= this.last) return false
    this.last = event.id
    if (event.age < .32) return true
    // A delayed impact is stale. An incoming threat can still be real on
    // the first snapshot after a hitch. Only alert for a live matching shot.
    if (event.kind!=='warning' || event.age>=itemTime.warning || !items) return false
    return items.states[event.racer]?.warning>0 && items.shots.some(shot=>
      shot.target===event.racer && shot.kind===event.item && shot.life>0)
  }
}

// Both views carry the same event IDs. Retain the last shared ring across
// the new audio bus built when the first driver finishes.
const splitBells=new WeakMap<Race,{id:number,until:number[]}>()

export class RaceFoley {
  private events = new EventCursor()
  items?: AudioNode
  partner?: RaceFoley
  private gear: number
  private count = 4
  private collisionAt = -1
  private impact = 0
  private wasDrifting = false
  private tier = 0
  private catching = false
  private launched = false
  private hop: 'ground' | 'drift' | 'masked' = 'ground'
  private padChime = false
  private nextChain=0
  private nextWake=0
  private nextStone = 0
  private nextGrass = 0
  private inGrass = false
  private readonly hold = new NitroWait()
  private nitro = false
  private spent = false
  private releaseAt = -1
  flowing = false
  private lap = 0
  private bells: number
  private boostCut = 0
  private readonly diesel:boolean
  private readonly boxer:boolean
  private readonly sport:boolean
  private foregroundUntil = -1
  // The local reel's ticks play through their own gate, so a slam or the
  // stamp can cut the ones that have not sounded yet.
  private reel?: {gate:GainNode, start:number, event:number}
  private tyreDipUntil = -1
  // The room's return, when the race has one (src/world-sound.ts).
  room?: AudioParam
  get softenTyresUntil() { return this.tyreDipUntil }
  private underlay = 1
  cut = 0
  // The twelve weapons, the warning and the pockets.
  private readonly weapons:ItemSounds
  get bottleOpen() { return this.nitro }

  constructor(private s:FoleyStudio, private out:AudioNode, private race:Race,
              private loose:boolean, private wet:boolean, private winter:boolean, private bed: AudioParam,
              private motor:ReturnType<typeof engineSpec>, private layered?:ImpactCall, private second = false) {
    this.gear=race.gear
    this.bells=race.bell?.mask ?? 0
    // Only the tractors have a separate pressure controller. Toggi's slow
    // six still needs the ordinary shift, cut and bottle release.
    this.diesel=Induction.fits(race.player.car)
    this.boxer=race.player.car.id.startsWith('legacy')
    this.sport=!this.diesel && motor.rasp>1.35
    this.weapons=new ItemSounds(s,race,{
      dip:(t,level,length)=>this.itemDip(t,level,length),
      hush:(t,hold)=>{
        this.itemDip(t,.316,hold,.002)
        if (s.mix) s.mix.hush(t,hold)
        else s.duckMusic(t,10,hold,.09)
      },
      boom:(t,intensity,pan)=>this.layered?.(t,'boom',intensity,pan),
    })
  }

  // The bus fades by itself. Whatever still flies or hums stops with it.
  stop(t:number) {this.weapons.stop(t)}

  // The shared ear must still hear a bell over the other local engine.
  private itemDip(t:number,level:number,length:number,attack?:number) {
    this.foreground(t,level,length,attack)
    this.partner?.foreground(t,level,length,attack)
    // Stones and rain spray mask the short attack at speed. Reuse the
    // existing tyre dip, never stretching it across a whole prize roll.
    const until=t+Math.min(.22,length)
    this.tyreDipUntil=Math.max(this.tyreDipUntil,until)
    if(this.partner)this.partner.tyreDipUntil=Math.max(this.partner.tyreDipUntil,until)
  }

  private foreground(t:number,level:number,length:number,attack=.012,duckRoom=true) {
    const {bed,room}=this
    const clustered=t<this.foregroundUntil+.2
    // A simultaneous tier, pickup or collision must not lift an incoming
    // warning. Smooth at audio rate to avoid clicks even at low game FPS.
    let release=t+length
    if (t<this.foregroundUntil) {
      // Hold the stronger dip until the later event has finished. For
      // example, the pickup lock can sound after an overlapping alarm.
      level=Math.min(level,this.underlay)
      release=Math.max(release,this.foregroundUntil)
      if(release===this.foregroundUntil && level===this.underlay)return
    }
    this.foregroundUntil=release
    this.underlay=level
    // Reflections of the previous engine note continue after the bed ducks.
    // Attenuate those 18 dB further with a 2 ms attack, well before the
    // tunnel's first 23 ms flutter. A gear change leaves the room alone.
    for (const gain of duckRoom && level<.6 && room ? [bed,room] : [bed]) {
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
      else gain.cancelScheduledValues(t)
      gain.setTargetAtTime(gain===bed ? level : level*.125,t,gain===bed ? attack : Math.min(attack,.002))
      // Avoid an abrupt rush back to full level between tightly grouped cues.
      gain.setTargetAtTime(1,release,clustered?.151:.093)
    }
  }

  // Spray masks the first drift bell and the release, especially on a bike.
  // Give those attacks an extra 2 dB of space in rain without lifting the cue.
  private driftCue(t:number,level:number,length:number) {
    this.foreground(t,this.wet ? level*.8 : level,length,this.wet ? .006 : .012)
  }

  // A brief opening for the selector while the driveline is unloaded.
  // This leaves the music untouched and respects stronger, ongoing dips.
  transmission(t:number, vent=false) {
    // The returning sleeve competes with the engine's rev-match blip.
    // Let the bed fall about 4.5 dB during the clack, 5.3 dB in spray.
    this.foreground(t,vent?.65:this.wet?.545:.595,vent?.161:.083,.012,false)
    this.tyreDipUntil=Math.max(this.tyreDipUntil,t+(vent?.163:.075))
  }


  // A waiting finger gets one close mechanical detent only. The hiss,
  // intake swell and ducking still require delivery of actual power.
  private waiting(t:number) {
    const {s,out}=this
    // The CX-30 intake masks the detent around 2 kHz. Lift only the
    // little dry click so it stays well below a delivered bottle attack.
    const trim=this.race.player.car.id==='cx30' ? 1.45 : 1
    s.hits.play(out,t,'lever',.29*trim,.12,.83)
    s.note(out,t+.012,'triangle',462,.152,.135*trim,.12,.006,309,.069)
  }

  private nitrous(t:number) {
    const {s,out}=this
    // A metal latch, the pressure wave in the intake, then a thinner
    // trail to the right. The rising pitch is distinct from a drift bell.
    s.hits.play(out,t,'lever',.48,-.16,1.35)
    s.burst(out,t,1290,.79,.33,.66,-.22,.026)
    s.burst(out,t+.066,3200,.93,.44,this.diesel?.815:.65,.21,.031)
    s.note(out,t,'sine',165,.47,.29,0,.012,41)
    s.note(out,t+.011,s.glass,244,.31,.238,0,.024,704,.163)
    s.note(out,t+.058,'triangle',737,.38,this.diesel?.291:.209,.16,.032,1710,.23)
  }

  private contact(t:number,kind:'fence'|'car'|'steel'|'bale'|'tyre'|'oil',level:number,pan:number,crash=true,out=this.out) {
    const {s}=this
    if (kind==='oil') {
      s.burst(out,t,3860,.6,.49,.54*level,pan,.04)
      // The rear contact patch skates outwards after the first splash.
      s.burst(out,t+.165,2340,.8,.43,.43*level,-pan*.58,.042)
      s.note(out,t+.149,'sine',137,.215,.219*level,-pan*.6,.012,66)
      s.note(out,t,s.glass,810,.48,.065*level,pan,.02,310)
      return
    }
    const soft=kind==='bale'||kind==='tyre'
    const material={bale:'hay',tyre:'tyre',steel:'rail',fence:'timber',car:'panel'} as const
    // Above a glancing touch, a layered crash carries the weight: sub, crunch,
    // loose parts and a valley tail. The material voices below keep its character.
    // Item hits keep their own cue: the item kit owns their weight (playImpact).
    // Level is already the square root of the collision energy. A second
    // square root made routine rubbing sound like a full-speed impact. Keep
    // the dry taps below and reserve folded metal for a genuinely heavy hit.
    if(crash && level>.3) this.layered?.(t,'crash',((level-.3)/.7)**2.5*(soft?.6:1),pan)
    s.hits.play(out,t,material[kind],.57*level,pan)
    s.note(out,t,'sine',soft?103:174,.29,(kind==='fence'?.435:.39)*level,pan*.44,.003,soft?48:61)
    s.burst(out,t,soft?312:488,.57,.24,.86*level,pan)
    if(kind==='bale'){
      for (let i=0;i<5;i++) s.burst(out,t+i*.04,1100+i*430,1.2,.26,.19*level,
        clamp(pan+Math.sin(i*2)*.47),.014)
    } else if(kind==='tyre'){
      for(let i=0;i<3;i++) s.note(out,t+.055+i*.112,'sine',316,.21,level*(.16-.042*i),pan,.003,82)
      s.hits.play(out,t+.14,'tyre',.29*level,-pan*.7,1.19)
      s.burst(out,t+.012,1220,5,.39,.47*level,pan,.023)
    } else if(kind==='fence'){
      // Four irregular knocks follow the length of the car. A plank
      // springs back on the far side after the car clears it.
      for(let i=0;i<4;i++) {
        const at=t+[0,.029,.079,.151][i]
        s.note(out,at,'triangle',(270+i*109)*detune(),.128,(.26-i*.024)*level,pan*(1-.4*i),.0015,124)
        s.burst(out,at,1680+i*320,1.5,.136,.48*level,pan)
      }
    } else {
      // Thin rails keep ringing. A crushed panel damps the high modes quickly.
      const rail=kind==='steel'
      // On hard car hits the door skin springs back after the initial thud.
      // Keep the crackle off the first peak, so the sub can speak underneath.
      const fold = rail ? 0 : Math.max(0, (level - .7) / .3)
      if(rail) {
        s.note(out,t+.023,'sine',1667*detune(),.76,.122*level,pan,.008)
        s.note(out,t+.067,'sine',728*detune(),.52,.14*level,pan,.007)
      } else s.hits.play(out,t+.086+.06*fold,'panel',.38*level+.98*fold,-pan*.45,.72)
      for(let i=0;i<4;i++) s.note(out,t+i*.005,'sine',detune()*(rail?[425,938,1590,3008]:[219,373,816,1277])[i],
        rail?.61:.21,level*(rail?.138-i*.026:.12-i*.019),pan,.002)
      s.burst(out,t+.016,2980,.8,rail?.4:.29,.43*level,pan)
      s.burst(out,t+.09+.05*fold,1430,1.4,.17+.07*fold,.27*level+.68*fold,-pan*.3)
    }
  }

  private item(t:number,event:ItemEvent) {
    const {s,race}=this
    const {kind,item}=event
    // The target hears the hit, the thrower hears a far-off confirmation.
    // Both the strips and the older pad, mud and guard cues use this route.
    const target=event.racer===race.items.playerIndex ? this : event.racer===1 ? this.partner : undefined
    const owner=event.owner===race.items.playerIndex ? this : event.owner===1 ? this.partner : undefined
    const ear=target ?? owner ?? this
    const out=ear.out
    if(target && (kind==='pickup' || kind==='reveal')) s.mix?.pickup(t)
    if(target && kind==='hit') target.collisionAt=t
    if(this.weapons.event(t,event,out))return
    const host=kind==='warning' ? race.splitHost : undefined
    const mine=!!target || (!!host && event.racer===1)
    const second = host && (host === race ? event.racer === 1 : event.racer === 0)
    if(host && mine){
      const state=race.items.states[event.racer]
      if(!state.warning || state.shield || state.immune || race.racers[event.racer].finished!==null)return
      const seat=second ? 1 : 0
      const bell=splitBells.get(host) ?? {id:-1,until:[-1,-1]}
      if(event.id<=bell.id)return
      bell.id=event.id
      if(t<bell.until[seat])return
      bell.until[seat]=t+.4
      splitBells.set(host,bell)
    }
    const listener=ear.race.player
    let pan=host ? this.partner ? 0 : second ? .35 : -.35 : clamp((event.lateral-listener.lateral)/6)
    const distance=Math.abs(event.distance-listener.distance)
    const contact=kind==='hit' || kind==='block'
    const returned=contact && !mine && !!owner
    if(!mine && !contact) return
    if(kind==='style'){
      if(event.heat){this.hotLaunch(t,event.heat,pan,1);return}
      if(event.tags===styleTag.catch){
        s.note(out,t,'sine',120,.09,.5,pan,.002,66)
        s.burst(out,t,2000,1.2,.09,.46,pan)
        s.note(out,t,'triangle',720,.19,.24,pan,.005,480)
        s.hits.play(out,t+.15,'lever',.39,pan,1.14)
      }else if(event.tags===styleTag.fumble){
        s.note(out,t,'sine',1130,.2,.25,pan,.012,365)
      }else if(event.tags===styleTag.fuse){
        for(let i=0;i<(event.level ?? 2);i++){
          const at=t+i*.07
          s.hits.play(out,at,'rail',.23,pan,.93+i*.14)
          s.note(out,at,s.glass,[784,1175,1568][i],.31,.245,pan,.003)
        }
        if(event.level===3)s.note(out,t+.19,s.glass,2349,.47,.16,pan,.015)
      }else if(event.tags===styleTag.draft){
        s.note(out,t,'sine',240,.087,.37,pan,.002,725)
        s.burst(out,t+.026,1070,.65,.37,.48,pan,.033)
      }else{
        for(let i=0;i<5;i++)s.hits.play(out,t+i*.04,'lever',.29-i*.024,pan,.93+i*.091)
        this.nextChain=t+.24
      }
      return
    }
    if(mine && event.tags===styleTag.block){
      s.hits.play(out,t,'rail',.37,pan,1.52)
      s.burst(out,t+.016,3900,2,.098,.38,pan)
    }
    if(kind==='use' && ((event.tags ?? 0)&styleTag.air)){
      this.foreground(t,.32,.3)
      s.note(out,t,'sine',2400,.25,.22,pan,.022,900)
    }
    // Every pocket taken: two dull knocks on a full box, in time with the
    // shaking rack. A turned rack is one soft click, softer still when the
    // game turned it. Neither pushes the engine or the music back.
    if(kind==='full'){
      for(const at of [0,.1]){
        s.hits.play(out,t+at,'timber',.4-at,at?.12:-.12,.62)
        s.note(out,t+at,'triangle',168,.12,.26-at,0,.002,92)
      }
      return
    }
    if(kind==='switch'){
      const soft=event.auto?.5:1
      s.hits.play(out,t,'lever',.26*soft,.1,1.22)
      s.note(out,t+.03,'triangle',659,.09,.11*soft,-.08,.003,784)
      return
    }
    // The local driver's throw earns feedback even if the contact takes
    // place far ahead. Unrelated rival collisions stay in the distance.
    if(returned) {
      const block=kind==='block'
      const loudBike=ear.motor.rate>1.4 && listener.speed>25
      const sliding=this.wet && ear.race.drifting
      this.itemDip(t,sliding?.37:loudBike?.42:.49,.28)
      const side=pan*.57
      // The physical hit fades with distance. Let the confirmation ring
      // fill in gradually as that sound vanishes over the next bend.
      const distanceGain=1+.29*Math.min(1,Math.max(0,(distance-7)/18))
      const ping=(block && loudBike?.264:sliding?.25:.22)*distanceGain*(block?1:1.15)
      s.hits.play(out,t,block?'rail':'cog',block?.25:.28,side,block?1.31:1.05)
      s.note(out,t+.027,s.glass,block?1030:784,.269,ping,side,.005)
      s.note(out,t+.095,s.glass,block?622:1318.5,.291,ping,side,.005)
    }
    const level=mine?1:Math.max(0,1-distance/25)*(returned?.75:.43)
    if(!level)return
    // Wet spray and a sustained slide both mask the 1 kHz confirmation.
    // Leave the much quieter idle and dry-road mix at its nominal level.
    const spray = this.wet && listener.speed>20
    const accent = 1.2 + (spray?.19:0) + (ear.race.drifting?.21:0)
    // A hot shot leaves two semitones up for each flame and a fifth louder.
    const flames=kind==='use' ? event.heat ?? 0 : 0, lift=2**(flames/6), loud=amp(flames)
    if(mine) {
      if(event.deflected)this.itemDip(t,.24,.28)
      else if (kind==='warning') this.itemDip(t,.26,.4)
      else if (kind==='pickup') this.itemDip(t,.48,revealTime)
      else if (kind==='use' && item==='bale') this.itemDip(t,spray?.34:.4,.49)
      else this.itemDip(t,spray && ear.race.drifting?.35:.43,.33)
    }
    if(flames)this.hotLaunch(t,flames,pan,level)
    if(kind==='warning'){
      // In split play the HUD gives each driver their own direction.
      if(!host){
        const shot=race.items.shots.find(v=>v.target===event.racer && v.kind===item)
        if(shot) pan=.8*clamp((shot.lateral-race.player.lateral)/2.3)
      }
      s.duck(t)
      // Two firm strokes of a warning bell. A worn ratchet bites between
      // the strokes. The slight detuning adds a metallic beat, not a siren.
      for(const [at,base] of [[0,987.77],[.184,739.99]]){
        const hz = second ? base * 2 ** (-5 / 12) : base
        s.hits.play(out,t+at,'rail',.193,pan,hz/1040)
        s.note(out,t+at,s.glass,hz,.365,.231,pan,.005)
        s.note(out,t+at,'sine',hz*.498,.25,.158,pan,.006)
        s.note(out,t+at+.002,'sine',hz*2.046,.17,.112,pan,.003)
      }
      s.hits.play(out,t+.113,'lever',.29,pan,1.16)
    } else if(kind==='pickup' && this.reel && t-this.reel.start<.05){
      // The second prize of a double cog arrives on the same strike. Its reel
      // runs a moment behind the first: one more bright tooth, no second roll.
      s.hits.play(out,t+.09,'cog',.22*accent,.2,1.4)
      s.note(out,t+.1,s.glass,2637,.3,.12*accent,.2,.004)
    } else if(kind==='pickup'){
      // The smash: a cog strike with a glass shimmer. Then one ratchet tick
      // per icon crossing the window and a soft riser under the spin. The
      // music and the engine bed pull back for the roll.
      s.hits.play(out,t,'lever',.34,.25)
      s.hits.play(out,t+.012,'cog',.27*accent,-.12,1.12)
      s.note(out,t+.012,'triangle',987.77,.22,.26*accent,-.12)
      s.note(out,t+.07,'triangle',1318.5,.28,.32*accent,.12)
      s.note(out,t+.014,s.glass,1318.5,.3,.16*accent,-.12,.004)
      s.note(out,t+.07,s.glass,1975.5,.26,.1*accent,.14,.004)
      s.duckMusic(t,3,revealTime-.2,.35)
      this.cutReel(t)
      // A studio without a context (a test rig) plays the ticks directly.
      const gate=(out as Partial<AudioNode>).context?.createGain()
      gate?.connect(out)
      if(gate)this.reel={gate,start:t,event:event.id}
      s.note(gate ?? out,t+.05,'sine',196,1.1,.05,0,.25,587,.9)
      ticks.forEach((at,i)=>{
        const late=i>=ticks.length-3
        s.burst(gate ?? out,t+at,(late?1700:2060)+i*90,1.55,.04,late?.17:.14,.17*(i%2?1:-1))
        s.note(gate ?? out,t+at,'sine',370+38*i,.075,.06)
      })
    } else if(kind==='reveal'){
      // The stamp: a sting by tier, then a ka-chunk. A buffered use can
      // fire on the same frame, so keep it short and clear of the launch.
      // Another pocket's reel may still be turning: let it tick on.
      if(!(this.reelPocket()?.rolling))this.cutReel(t)
      const tier=item ? legacyTier(item) : 'common'
      const lift=tier==='common' ? 1 : 1.25
      s.hits.play(out,t,'cog',.31*accent*lift,-.18,.75)
      s.note(out,t,'sine',150,.45,0.8*lift,0,.004,42,.3)
      s.burst(out,t,2500,.7,.12,0.55*lift,0)
      ;[523.25,659.25,783.99,1046.5].forEach((hz,i)=>{
        s.note(out,t+.02,'triangle',hz,.9,0.3*accent*lift,(i-1.5)*.12)
        s.note(out,t+.02,'sine',hz*2,.5,0.11*accent*lift,(1.5-i)*.12)
      })
      if(tier!=='common'){
        s.note(out,t+.1,s.glass,1568,.6,0.3*accent,.1,.004)
        s.note(out,t+.16,s.glass,2093,.5,0.2*accent,-.1,.004)
        s.burst(out,t+.02,7000,.7,.7,.1,0,.01)
      }
      s.hits.play(out,t+.15,'lever',.33,0,.72)
      s.hits.play(out,t+.205,'cog',.24,0,.55)
    } else if(kind==='pad') {
      // Each painted rib clicks higher and further across the car.
      for(let i=0;i<4;i++){
        const side=-.64+.43*i
        s.hits.play(out,t+.058*i,'lever',.44-.029*i,side,.75+i*.11)
        s.note(out,t+.058*i,s.reed,[247,330,440,659][i],.21,.302*Math.sqrt(accent),side,.006)
      }
      s.burst(out,t+.146,1810,.96,.41,.38,.38,.061)
    } else if(kind==='mud'){
      s.hits.play(out,t,'hay',.49,-.21,.69)
      s.burst(out,t+.06,3120,.72,.375,.56,.3,.03)
      for(let i=0;i<5;i++){
        const side=(i%2?.52:-.52)
        s.burst(out,t+.044*i,310+i*71,.7,.31,.68,side,.022)
        s.note(out,t+.011+.044*i,s.reed,160+i*28,.127,.162,side,.009,74)
      }
    } else if(kind==='hit'){
      this.contact(t,item==='oil'?'oil':item==='tyre'?'tyre':'bale',level,pan,false,out)
    } else if(event.deflected){
      // The short rising pair distinguishes an assist from the falling guard chime.
      const cue=level*(listener.car.id==='motorbike'?1.13:1)
      s.note(out,t+.088,'sine',2094,.231,.14*cue,pan,.005)
      s.burst(out,t,2080,1.1,.26,.31*cue,pan)
      s.note(out,t+.012,s.glass,932,.28,.286*cue,pan-.08,.005)
      s.note(out,t+.092,s.glass,1396,.295,.277*cue,pan+.08,.005)
    } else if(kind==='block'||item==='shield'){
      const block=kind==='block'
      s.burst(out,t,3140,1.3,.38,.363*level,pan)
      for(let i=0;i<3;i++)s.note(out,t+i*.039,s.glass,(block?[1250,844,616]:[392,587,784])[i],
        .49,.229*level,clamp(pan+i*.32-.32))
    } else if(item==='magnet'){
      // Four accelerating contacts bend up into the magnetic lock.
      // Keep the two steady, descending bell pitches exclusive to alerts.
      for (const [at,hz,side] of [[0,324,-.78],[.116,514,.61],[.201,814,-.35],[.253,1292,.17]]) {
        s.hits.play(out,t+at,'cog',.298,side,.47+hz/1470)
        s.note(out,t+at,s.reed,hz,.29,.234,side,.005,hz*1.28,.087)
      }
      s.hits.play(out,t+.314,'lever',.26,0,.81)
      s.burst(out,t,2100,.6,.43,.25,0,.16)
    } else if(item==='turbo') {
      // The item's turbine has a sustained rising tail, unlike the bottle.
      s.hits.play(out,t,'exhaust',.45,-.22,.78)
      s.note(out,t,'sine',122,.39,.32,-.22,.006,50)
      s.note(out,t+.028,s.glass,260,1.09,.203,-.1,.148,1510,.58)
      s.note(out,t+.063,'sine',486,.95,.122,.26,.185,2040,.55)
      s.burst(out,t+.064,2160,.81,.85,.53,.23,.142)
    } else if(item==='oil'){
      // Large, slow glugs interleaved with much smaller drops.
      for(const [at,hz,amt] of [[0,640,.21],[.076,378,.22],[.125,835,.11],[.204,295,.24],[.33,241,.27],[.412,567,.098]]){
        s.note(out,t+at,s.glass,hz,.18,amt*1.69,pan,.006,hz*.39,.071)
        s.burst(out,t+at,1110,.73,.082,.25,pan,.015)
      }
    } else if(item==='tyre'){
      for(const [at,hz,amt] of [[0,820,.22],[.173,672,.176],[.286,551,.145]]){
        s.hits.play(out,t+at,'tyre',amt*2.36,pan,.82+at)
        s.note(out,t+at,s.reed,hz,.178,amt,pan,.012,hz*.48,.088)
        s.burst(out,t+at+.04,hz*1.4,3,.141,amt*1.72,pan)
      }
    } else {
      s.hits.play(out,t,'lever',.36*loud,-.2,.82*lift)
      s.hits.play(out,t+.028,'hay',(spray?.481:.35)*loud,.22,1.62*lift)
      s.burst(out,t,630*lift,.64,.51,.53*loud,pan,.031)
      s.note(out,t,s.reed,98*lift,.34,(spray?.397:.315)*loud,pan,.006,262*lift)
      s.burst(out,t+.046,2130*lift,.78,.38,(spray?.675:.489)*loud,-.18,.018)
      s.note(out,t+.032,'triangle',1740*lift,.22,.115*loud,.26,.01,940*lift,.094)
    }
  }

  // The tyres let go into the shot: a chirp, then a whoosh that climbs from
  // 900 to 3200 Hz over 180 ms, in four overlapping bands.
  private hotLaunch(t:number,flames:number,pan:number,level:number) {
    const {s,out}=this, gain=(.46+.1*flames)*level
    if(flames===2){
      s.note(out,t,s.glass,1318.5,.22,.194,pan,.004)
      s.note(out,t+.08,s.glass,1976,.22,.161,pan,.004)
    }else if(flames===3){
      for(let i=0;i<4;i++)s.note(out,t+.04*i,s.glass,[659,831,988,1318.5][i],.25,.176,pan,.004)
      s.note(out,t,'sine',55,.16,.38,pan,.002)
    }
    s.note(out,t,s.reed,1180,.09,.2*gain,pan,.002,1760,.07)
    s.note(out,t+.012,'triangle',2360,.07,.16*gain,pan,.002,3100,.05)
    ;[900,1380,2100,3200].forEach((hz,i)=>
      s.burst(out,t+.02+.045*i,hz,1.5,.11+.03*i,(.5+.13*i)*gain,pan*(1-i/4),.02))
  }

  // The pocket whose reel is ticking, including after a switch on the host.
  private reelPocket() {
    const rack=this.race.items?.player.rack
    if(!rack || !this.reel)return
    return rack.find(pocket=>pocket.event===this.reel!.event) ?? (rack[0]?.event===-1 ? rack[0] : undefined)
  }

  // Silence the ticks still to come, at an audio-rate ramp.
  private cutReel(t:number) {
    const reel=this.reel
    if(!reel)return
    this.reel=undefined
    reel.gate.gain.setTargetAtTime(0,Math.max(t,reel.gate.context.currentTime),.006)
    setTimeout(()=>reel.gate.disconnect(),2000)
  }

  // A slam moves the shared reel clock ahead of the audio clock. Cut the
  // remaining ticks at once; the reveal event then sounds the stamp.
  private followReel(t:number) {
    const reel=this.reel
    if(!reel)return
    const pocket=this.reelPocket()
    const heard=t-reel.start
    if(heard>=revealTime+.2) {this.cutReel(t); return}
    if(pocket && pocket.rolling>0 && revealTime-pocket.rolling-heard>.05)this.cutReel(t)
  }

  update(t:number,dt:number,jump=false) {
    this.followReel(t)
    const {s,out,race:r}=this
    const p=r.player, k=Math.min(1, Math.abs(p.speed)/52)
    const slide=!!r.drifting
    const count=Math.ceil(r.countdown)
    if(!this.second && count<this.count && (count>0 || r.time<.35)){
      // Mechanical relay and a split-tone starting horn. Pitch jumps at green.
      const hz=count?440:880
      // Let the race bus fade in before the first beat, without delaying green.
      const start=t+(count && this.count===4?.083:0)
      this.foreground(start,count?.30:.37,count?.24:.34)
      s.burst(out,start,2080,1.7,.072,.31,-.19)
      s.note(out,start+.011,s.glass,hz,count?.48:.53,count?.335:.236)
      s.note(out,start+.012,'sine',hz*.5,count?.32:.41,count?.26:.217)
      if(count)s.note(out,start+.027,'sine',hz*2,.38,.19,.16)
      else s.note(out,start+.066,s.glass,1318.5,.43,.155,.19)
    }
    this.count=count
    if (!this.second && r.items?.enabled) for (const e of r.items.events) if(this.events.take(e,r.items))this.item(t,e)
    if (!this.second) this.weapons.follow(t,this.items ?? out)
    // Advance against the audio clock. A late frame never replays a backlog.
    const rack=r.items?.player
    if(rack?.trail && t>=this.nextChain && k>.05){
      s.hits.play(out,t,'rail',.12*k,0,1.2+.14*Math.sin(t*21))
      this.nextChain=t+.19-.12*k
    }
    if(rack?.sog && rack.wake>=0 && t>=this.nextWake){
      const pitch=180+240*rack.sog
      s.burst(out,t,pitch,5,.21,.18+.14*rack.sog,0,.044)
      this.nextWake=t+.117
    }
    // A peg fills just once. Seed from the rack on entry so rebuilding
    // the race bus never rings a bell that is already hanging there.
    const bell=r.bell
    if (bell && bell.mask!==this.bells) {
      this.bells=bell.mask
      if (bell.result==='caught' && bell.resultAge<.2 && bell.side) {
        // A single brass strike with two short, inharmonic partials.
        // The cog rings lower than the arrow, even on mono speakers.
        const hz=bell.side<0?830.61:1244.51, pan=bell.side*.21
        s.note(out,t,'sine',hz,.42,.167,pan,.004)
        s.note(out,t,'sine',hz*2.38,.21,.068,pan,.002)
        s.note(out,t,'sine',hz*3.71,.094,.032,pan,.002)
      }
    }
    const landed=!!r.padHop?.flash
    if(landed && !this.padChime) {
      this.foreground(t,.4,.22)
      s.note(out,t+.012,s.glass,784,.17,.20,-.13,.004)
      s.note(out,t+.084,s.glass,1318.51,.24,.24,.13,.004)
    }
    this.padChime=landed
    const laps=r.lapTimes?.length ?? 0
    if (laps>this.lap && laps<r.track.laps) {
      this.foreground(t,.34,.48)
      // A short repeated brass call, separate from the cog and drift bell.
      for (const at of [0,.095,.255]) {
        s.note(out,t+at,s.reed,at>.2?523.25:392,at>.2?.55:.213,.282,-.13)
        s.note(out,t+at,'sine',at>.2?659.25:493.88,at>.2?.52:.197,.26,.13)
      }
    }
    this.lap=laps

    this.boostCut=Math.max(0,this.boostCut-dt)
    // A diesel's pressure controller owns both its gear cut and shift.
    if(!this.diesel && this.gear!==r.gear && p.speed>5 && dt<.18) {
      const up=r.gear>this.gear
      this.boostCut=up?.097:.063
      this.transmission(t)
      const pitch=this.motor.pipe
      // A short selector clack on top of the actual torque interruption.
      // On downshift the returning sleeve catches on the opposite side.
      // Rain masks this short transient, especially a returning selector.
      // Lift its attack only, without raising the steady tyre or wind bed.
      const downshift=this.sport || this.boxer ? 1.42 : 1.69
      const spray=this.wet?(up?1.15:downshift):1
      // Spray overlaps the high-revving fours' rising click and the
      // boxers' lower return. Compensate only the affected attack (<2.3 dB).
      const trim=!this.wet ? 1 : up ? (!this.sport && this.motor.rate>1.05 ? 1.30 : 1)
        : this.boxer ? 1.15 : 1
      const dog=(this.sport?.49:this.boxer?.46:.436)*Math.sqrt(spray)*trim
      s.hits.play(out,t,'lever',dog,up?.21:-.21,(up?.94:.79)*pitch)
      s.burst(out,t,1190*detune()*pitch,.93,.092,.312*trim,.25)
      s.note(out,t+.012,'triangle',(up?343:426)*pitch,.128,(up?.208:.296)*trim,.08,.003,(up?134:578)*pitch,.062)
      s.burst(out,t+.037,3250*pitch,1.05,.115,(up?.316:.409)*spray*trim,-.2)
      s.note(out,t+.024,'triangle',1870*pitch,.093,(up?.167:.201)*spray*trim,-.18,.003,1240*pitch,.037)
    }
    this.gear=r.gear
    this.cut=Math.min(1,this.boostCut/.041)

    // A handbrake tap in flight must not play a second takeoff or landing.
    const lifted=jump || r.hop>0
    if(jump) this.hop='masked'
    if(lifted && this.hop==='ground') {
      this.hop='drift'
      // A rising spring followed by air moving across the open wheel wells.
      // Keep this quick enough to clear the tyre slap on landing.
      this.foreground(t,.31,.16)
      s.hits.play(out,t,'lever',.37,-.1,1.22)
      s.burst(out,t+.011,1310,.92,.218,.59,-.12,.015)
      s.note(out,t+.007,s.reed,138,.201,.34,.1,.009,331,.095)
      s.note(out,t+.029,'sine',310,.175,.265,.08,.013,605,.097)
      s.note(out,t+.046,'triangle',817,.224,.474,.05,.021,1570,.142)
      s.burst(out,t+.036,2920,1.47,.213,.75,.19,.025)
    }
    if(!lifted && this.hop==='drift') {
      // Stagger rubber contact and suspension compression across the axle.
      this.foreground(t,.345,.17)
      s.note(out,t,'sine',158,.202,.352,0,.004,56)
      s.hits.play(out,t,'tyre',.51,-.15,.86)
      s.hits.play(out,t+.024,'tyre',.34,.22,1.03)
      s.hits.play(out,t+.049,'lever',.49,.15,.76)
      s.burst(out,t+.023,this.wet?2460:this.loose?1750:905,1.15,.22,.69,.14,.011)
      s.burst(out,t+.037,3430,.8,.141,.54,-.19,.006)
      // Rear tyres touch a fraction after the front even on the runway.
      s.burst(out,t+.086,this.loose?1560:1110,1.85,.164,.45,-.12,.009)
      s.note(out,t+.046,'triangle',416,.195,.241,.1,.007,169,.085)
    }
    if(!lifted) this.hop='ground'
    if(slide!==this.wasDrifting && p.speed>5) {
      const level=slide?.38:.19,pan=clamp((p.steer||0)*-.53)
      s.burst(out,t,this.loose?970:1470,this.loose?1.05:4.7,slide?.27:.19,level,pan,.015)
      s.burst(out,t+.023,this.winter?2870:3150,1.42,.29,level*.65,-pan,.027)
    }
    this.wasDrifting=slide
    if(r.driftTier>this.tier) {
      const tone=[0,659.25,880,1174.66][r.driftTier]
      // The tyre band rises with charge. Lift the bell's upper partial
      // through it so the second and third stages stay distinct in a slide.
      this.driftCue(t,this.loose?.445:.365,.216)
      this.tyreDipUntil=t+.218
      // Tyre squeal on the runway occupies the fundamental of the
      // first two bells. Give these tones a longer, brighter decay.
      const runway=!this.loose && r.driftTier<3
      const ring=(runway?[0,.426,.321]:[0,.318,.293,.352])[r.driftTier]
      s.note(out,t,s.glass,tone,r.driftTier===3?.74:runway?.62:.54,ring,-.12,.012)
      s.note(out,t,s.glass,tone*1.5,r.driftTier===3?.64:runway?.495:.388,r.driftTier===3?.244:runway?.261:.202,.12,.019)
      s.hits.play(out,t+.016,'cog',.31,.16,tone/910)
      s.burst(out,t,3500,2.2,.17,.184)
    }
    this.tier=r.driftTier||0
    const catchGas=r.driftExit?.stage==='catch'
    if(catchGas && !this.catching) s.hits.play(out,t,'lever',.19,0,1.43)
    this.catching=catchGas
    if(r.miniTurbo<=0)this.launched=false
    if(r.miniTurbo>0&&!this.launched&&!driftOnHold(r)) {
      this.launched=true
      this.driftCue(t,.371,.29)
      this.tyreDipUntil=t+.25
      // The cylinders already make the exhaust crack when torque returns.
      const tier=r.miniTurboTier||1
      s.hits.play(out,t+.021,'lever',.41,.38,1.17)
      s.burst(out,t+.039,1190,.8,.44,.47+.09*tier,.21,.021)
      s.burst(out,t+.047,3150,.96,.39,.519,-.26,.03)
      s.note(out,t+.025,s.reed,370,.4,.205+tier*.047,.25,.037,370+tier*247,.132)
    }
    const state=r.items?.player
    // A held button can span many separate assisted throttle cuts. The
    // valve opens once, on actual power delivery. Airflow still follows
    // the engine. Replays without input samples use the short hold alone.
    if(this.hold.update(r,dt))this.waiting(t)
    const active=p.boost && !this.launched && !state?.pad && !state?.turbo
    const requested=r.boostRequested
    if(!requested) this.spent=false
    if(requested && this.nitro && !active && (!r.nitro || p.speed<3)) this.spent=true
    if (active) this.releaseAt=t+.22
    if (requested===false || this.spent) this.releaseAt=-1
    this.flowing=t<this.releaseAt
    const nitro=requested===undefined ? this.flowing : requested && !this.spent && (active || this.nitro)
    if(nitro!==this.nitro){
      if(nitro) {
        this.foreground(t,this.diesel?.303:.357,.24)
        this.tyreDipUntil=Math.max(this.tyreDipUntil,t+.22)
        // The tractor's compressor and firing pulses fill the low end.
        // Keep the click at the same level and lift only the valve hiss.
        this.nitrous(t)
      } else if(!this.diesel) s.burst(out,t,3390,1.19,.39,.22,.3,.027)
    }
    this.nitro=nitro
    // One swish of the leading stems, then much quieter brush at wheel
    // height. Hysteresis prevents a recurring thump along the verge.
    if(!this.inGrass && r.grass>.24 && k>.05 && !lifted) {
      this.inGrass=true
      const side=.62*Math.sign(p.lateral)
      const brush=.76+.24*k
      s.burst(out,t,this.winter?1680:2610,.65,.28,.56*brush,side,.014)
      s.burst(out,t+.047,this.winter?2250:4650,.92,.32,.34*brush,-side*.48,.046)
      s.hits.play(out,t+.014,'hay',.24*brush,side,.84)
    } else if(r.grass<.095)this.inGrass=false
    if(r.grass>.12 && k>.05 && !lifted && t>=this.nextGrass){
      const pan=.67*Math.sign(p.lateral)
      this.nextGrass=t+.06+.12*(1-k)+.055*Math.random()
      s.burst(out,t,this.winter?2450:3260,.85,.21,(.12+.16*k)*r.grass,pan,.015)
      s.burst(out,t+.03,665,.62,.17,.24*r.grass,pan,.021)
    }
    if(this.loose && !lifted && !this.inGrass && k>.2 && t>this.nextStone && t>=this.foregroundUntil) {
      this.nextStone=t+(.055+Math.random()*.241)/(k+.38+(slide?.55:0))
      const pan=(Math.random()>.5?.78:-.78)
      if(this.winter||this.wet) s.burst(out,t,this.winter?1170:4280,.85,.173,k*.154,pan,.016)
      else {
        s.burst(out,t,3190*detune(),1.38,.044,.135*k,pan)
        s.note(out,t,'sine',1440+1310*Math.random(),.053,.033*k,pan,.001)
      }
    }
    if (r.impact-this.impact>.055 && t-this.collisionAt>.14){
      this.collisionAt=t
      // Let the surface speak through the driveline, while glancing
      // touches stay light. Repeated fence scrapes cannot mute a warning.
      const force=Math.sqrt(r.impact)
      this.foreground(t,1-.46*Math.min(1,force),.143)
      // A real crash pushes the music back in proportion. Glancing touches don't.
      if(force>.3) s.duckMusic(t,5*Math.min(1,force),.1,.5)
      this.contact(t,r.impactKind??'car',force,.81*clamp(r.impactSide??0))
    }
    this.impact=r.impact
  }
}
