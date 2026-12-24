import { driftOnHold } from './circuit-drift'
import type { Race } from './race'
import { Induction } from './induction'
import { NitroWait } from './nitro-wait'
import { NitroBurn } from './nitro-burn'
import { NitroSound } from './nitro-sound'
import { BumpSound } from './bump-sound'
import type { Impacts, Material } from './material-audio'
import type { engineSpec } from './audio'
import { styleTag } from './item-style'
import { amp } from './item-core'
import { itemTime, legacyTier, type ItemEvent } from './race-items'
import type { ImpactKind } from './impact-kit'
import type { DriveBank, DriveClip } from './drive-bank'
import type { StripBank } from './strip-bank'
import type { ValleyClip } from './valley-strips'
import type { ItemBank } from './item-sound-bank'
import { ItemSounds } from './item-sounds'

type ImpactCall = (time:number,kind:ImpactKind,intensity:number,pan:number)=>void

// Short sounds are scheduled on the same bus as the engine. They inherit
// pause, photo mode, mute and the player's effects slider.
type FoleyStudio = {
  // The item game's strips. A test rig has neither and hears the older cues.
  ctx?: BaseAudioContext
  noise?: AudioBuffer
  mix?: import('./mix-director').MixDirector
  items?: ItemBank
  // The machine's own strips: bottle, bursts, gears, hops and pads.
  drive?: Pick<DriveBank,'play'|'hold'>
  // The bar at the gate, the horn at green, the laps.
  valley?: Pick<StripBank<ValleyClip>,'play'>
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
  // Everything that pushes with fire: a bottle, a slide that pays out, an item.
  private readonly burn = new NitroBurn()
  private readonly fire: NitroSound
  // Door on door, and what the other driver has to say about it.
  private readonly bumps: BumpSound
  private spent = false
  private releaseAt = -1
  flowing = false
  private lap = 0
  private boostCut = 0
  private readonly diesel:boolean
  private readonly boxer:boolean
  private readonly sport:boolean
  private foregroundUntil = -1
  // When the last cog was struck: the second one of a pair joins it.
  private picked = -1
  private tyreDipUntil = -1
  // The room's return, when the race has one (src/world-sound.ts).
  room?: AudioParam
  get softenTyresUntil() { return this.tyreDipUntil }
  private underlay = 1
  cut = 0
  // The twelve weapons and the pockets.
  private readonly weapons:ItemSounds
  get bottleOpen() { return this.nitro }

  constructor(private s:FoleyStudio, private out:AudioNode, private race:Race,
              private loose:boolean, private wet:boolean, private winter:boolean, private bed: AudioParam,
              private motor:ReturnType<typeof engineSpec>, private layered?:ImpactCall, private second = false, onCourse = true) {
    // Field vehicles use a synthetic Race already at zero. It never had a starting grid.
    if (!onCourse) this.count = 0
    this.gear=race.gear
    // Only the tractors have a separate pressure controller. Toggi's slow
    // six still needs the ordinary shift, cut and bottle release.
    this.diesel=Induction.fits(race.player.car)
    this.boxer=race.player.car.id.startsWith('legacy')
    this.sport=!this.diesel && motor.rasp>1.35
    this.fire=new NitroSound(s,out,race.player.car.id)
    this.bumps=new BumpSound(s,out)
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
  stop(t:number) {this.weapons.stop(t); this.fire.end(t)}

  private machine(t:number,clip:DriveClip,gain=1,pan=0,rate=1) {this.s.drive?.play(this.out,t,clip,gain,pan,rate)}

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
  }

  // A metal latch, sixty milliseconds of breath, and then the blow itself:
  // the engine and the song step back, and the flame takes the room they leave.
  private nitrous(t:number) {
    const {s,out}=this
    s.hits.play(out,t,'lever',.48,-.16,1.35)
    this.machine(t,'ignite',1,0,this.diesel?.9:1)
    s.duckMusic(t,4.5,.16,.55)
  }

  private contact(t:number,kind:'fence'|'car'|'steel'|'bale'|'tyre'|'oil',level:number,pan:number,crash=true,out=this.out) {
    const {s}=this
    if (kind==='oil') {
      s.burst(out,t,3860,.6,.49,.54*level,pan,.04)
      // The rear contact patch skates outwards after the first splash.
      s.burst(out,t+.165,2340,.8,.43,.43*level,-pan*.58,.042)
      s.note(out,t+.149,'sine',137,.2,.219*level,-pan*.6,.012,66)
      return
    }
    const soft=kind==='bale'||kind==='tyre'
    const material={bale:'hay',tyre:'tyre',steel:'rail',fence:'timber',car:'panel'} as const
    // Above a glancing touch, a layered crash carries the weight: sub, body,
    // loose parts that slide away and what rolls back from the slopes.
    // Item hits keep their own cue: the item kit owns their weight (playImpact).
    // Level is already the square root of the collision energy. A second
    // square root made routine rubbing sound like a full-speed impact, so the
    // weight comes in slowly and is all there at a genuinely heavy hit.
    if(crash && this.layered) {
      if(level>.28) this.layered(t,'crash',.12+.88*((level-.28)/.72)**1.8,pan)
      this.touch(t,material[kind],kind,level,pan,out)
      return
    }
    s.hits.play(out,t,material[kind],.57*level,pan)
    s.note(out,t,'sine',soft?103:174,.2,(kind==='fence'?.435:.39)*level,pan*.44,.003,soft?48:61)
    s.burst(out,t,soft?312:488,.57,.24,.86*level,pan)
    if(kind==='bale'){
      for (let i=0;i<5;i++) s.burst(out,t+i*.04,1100+i*430,1.2,.26,.19*level,
        clamp(pan+Math.sin(i*2)*.47),.014)
    } else if(kind==='tyre'){
      for(let i=0;i<3;i++) s.note(out,t+.055+i*.112,'sine',316,.2,level*(.16-.042*i),pan,.003,82)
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
      // A rail is struck and falls silent, as a panel does. Nothing rings on.
      const rail=kind==='steel'
      // On hard car hits the door skin springs back after the initial thud.
      // Keep the crackle off the first peak, so the sub can speak underneath.
      const fold = rail ? 0 : Math.max(0, (level - .7) / .3)
      if(!rail) s.hits.play(out,t+.086+.06*fold,'panel',.38*level+.98*fold,-pan*.45,.72)
      for(let i=0;i<4;i++) s.note(out,t+i*.005,'sine',detune()*[219,373,816,1277][i],
        .21,level*(.12-i*.019),pan,.002)
      s.burst(out,t+.016,2980,.8,rail?.4:.29,.43*level,pan)
      s.burst(out,t+.09+.05*fold,1430,1.4,.17+.07*fold,.27*level+.68*fold,-pan*.3)
    }
  }

  // The material itself, close to the ear: struck, struck again along the car,
  // and springing back on the other side. Real strikes only, never a tone.
  private touch(t:number,material:Material,kind:string,level:number,pan:number,out:AudioNode) {
    const {hits}=this.s, hit=(at:number,gain:number,side:number,rate:number,what=material)=>hits.play(out,t+at,what,gain*level,clamp(side),rate*detune())
    hit(0,.66,pan,1)
    if(kind==='fence') {
      hit(.029,.42,pan*.6,1.18)
      hit(.079,.34,pan*.2,.86)
      hit(.151,.3,-pan*.2,1.32)
      if(level>.5) hit(.31,.24,-pan*.5,.74)
    } else if(kind==='steel') {
      hit(.041,.4,pan*.7,1.09)
      hit(.13,.22,pan*.3,.92)
    } else if(kind==='car') {
      // On hard hits the door skin springs back after the thud.
      const fold=Math.max(0,(level-.7)/.3)
      hit(.086+.06*fold,.38+.9*fold,-pan*.45,.72)
      if(level>.4) hit(.19,.2,pan*.8,1.35,'lever')
    } else {
      hit(.14,.32,-pan*.7,1.19)
      hit(.3,.16,pan*.5,.9)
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
    // A shot on its way is shown, never rung.
    if(kind==='warning' || this.weapons.event(t,event,out))return
    const mine=!!target
    const listener=ear.race.player
    const pan=clamp((event.lateral-listener.lateral)/6)
    const distance=Math.abs(event.distance-listener.distance)
    const contact=kind==='hit' || kind==='block'
    const returned=contact && !mine && !!owner
    if(!mine && !contact) return
    if(kind==='style'){
      if(event.heat){this.hotLaunch(t,event.heat,pan,1);return}
      if(event.tags===styleTag.catch){
        s.note(out,t,'sine',120,.09,.5,pan,.002,66)
        s.burst(out,t,2000,1.2,.09,.46,pan)
        s.hits.play(out,t+.15,'lever',.39,pan,1.14)
      }else if(event.tags===styleTag.fumble){
        s.hits.play(out,t,'timber',.3,pan,.7)
      }else if(event.tags===styleTag.fuse){
        for(let i=0;i<(event.level ?? 2);i++){
          const at=t+i*.07
          s.hits.play(out,at,'rail',.23,pan,.93+i*.14)
        }
      }else if(event.tags===styleTag.draft){
        s.note(out,t,'sine',160,.12,.37,pan,.002,80)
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
      s.note(out,t+.03,'triangle',587,.09,.11*soft,-.08,.003)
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
      s.note(out,t+.027,s.glass,587.33,.269,ping,side,.005)
      s.note(out,t+.095,s.glass,block?440:784,.291,ping,side,.005)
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
      else if (kind==='pickup') this.itemDip(t,.48,.33)
      else if (kind==='use' && item==='bale') this.itemDip(t,spray?.34:.4,.49)
      else this.itemDip(t,spray && ear.race.drifting?.35:.43,.33)
    }
    if(flames)this.hotLaunch(t,flames,pan,level)
    if(kind==='pickup' && t-this.picked<.05){
      // The second prize of a double cog arrives on the same strike: one more
      // soft tooth.
      s.hits.play(out,t+.09,'lever',.22*accent,.2,1.1)
    } else if(kind==='pickup'){
      // One soft sound for a prize: two struck notes, a fourth apart.
      this.picked=t
      s.hits.play(out,t,'lever',.34,.25)
      s.note(out,t+.012,'triangle',587.33,.22,.26*accent,-.12,.004)
      s.note(out,t+.09,'triangle',784,.3,.26*accent,.12,.004)
    } else if(kind==='reveal'){
      // The stamp: a soft thump, then a ka-chunk. The prize has rung already. A buffered use can
      // fire on the same frame, so keep it short and clear of the launch.
      const tier=item ? legacyTier(item) : 'common'
      const lift=tier==='common' ? 1 : 1.25
      s.hits.play(out,t,'cog',.31*accent*lift,-.18,.75)
      s.note(out,t,'sine',150,.2,0.8*lift,0,.004,42)
      s.burst(out,t,900,.7,.12,.4*lift,0)
      s.hits.play(out,t+.15,'lever',.33,0,.72)
      s.hits.play(out,t+.205,'cog',.24,0,.55)
    } else if(kind==='pad') {
      // Each painted rib clicks higher and further across the car, and the
      // last one throws it forward.
      for(let i=0;i<4;i++) s.hits.play(out,t+.05*i,'lever',.3-.02*i,-.64+.43*i,.75+i*.11)
      s.drive?.play(out,t,'pad',Math.sqrt(accent))
      s.duckMusic(t,3,.12,.4)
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
      s.burst(out,t,2080,1.1,.26,.31*cue,pan)
      s.note(out,t+.012,s.glass,587.33,.28,.286*cue,pan-.08,.005)
      s.note(out,t+.092,s.glass,784,.295,.277*cue,pan+.08,.005)
    } else if(kind==='block'||item==='shield'){
      const block=kind==='block'
      s.burst(out,t,3140,1.3,.38,.363*level,pan)
      for(let i=0;i<2;i++)s.note(out,t+i*.07,s.glass,(block?[587.33,440]:[440,587.33])[i],
        .3,.229*level,clamp(pan+i*.32-.16))
    } else if(item==='magnet'){
      // Four accelerating contacts, and the magnetic lock.
      for (const [at,hz,side] of [[0,324,-.78],[.116,514,.61],[.201,814,-.35],[.253,1292,.17]]) {
        s.hits.play(out,t+at,'cog',.298,side,.47+hz/1470)
      }
      s.hits.play(out,t+.314,'lever',.26,0,.81)
      s.burst(out,t,2100,.6,.43,.25,0,.16)
    } else if(item==='turbo') {
      s.hits.play(out,t,'exhaust',.45,-.22,.78)
      s.note(out,t,'sine',122,.2,.32,-.22,.006,50)
      s.burst(out,t+.064,2160,.81,.85,.53,.23,.142)
    } else if(item==='oil'){
      // Large, slow glugs interleaved with much smaller drops.
      for(const [at,hz,amt] of [[0,640,.21],[.076,378,.22],[.125,835,.11],[.204,295,.24],[.33,241,.27],[.412,567,.098]]){
        s.burst(out,t+at,hz,2,.12,amt*1.9,pan,.012)
      }
    } else if(item==='tyre'){
      for(const [at,hz,amt] of [[0,820,.22],[.173,672,.176],[.286,551,.145]]){
        s.hits.play(out,t+at,'tyre',amt*2.36,pan,.82+at)
        s.burst(out,t+at+.04,hz,1.4,.141,amt*1.72,pan)
      }
    } else {
      s.hits.play(out,t,'lever',.36*loud,-.2,.82*lift)
      s.hits.play(out,t+.028,'hay',(spray?.481:.35)*loud,.22,1.62*lift)
      s.burst(out,t,630*lift,.64,.51,.53*loud,pan,.031)
      s.note(out,t,s.reed,98*lift,.34,(spray?.397:.315)*loud,pan,.006)
      s.burst(out,t+.046,2130*lift,.78,.38,(spray?.675:.489)*loud,-.18,.018)
    }
  }

  // A thump by the number of flames, then a whoosh in four overlapping bands of
  // noise. No note: the hit itself is what he hears.
  private hotLaunch(t:number,flames:number,pan:number,level:number) {
    const {s,out}=this, gain=(.46+.1*flames)*level
    s.note(out,t,'sine',55+15*(3-flames),.16,.2+.06*flames,pan,.002)
    ;[1500,1100,760,500].forEach((hz,i)=>
      s.burst(out,t+.02+.045*i,hz,.8,.11+.03*i,(.5+.1*i)*gain,pan*(1-i/4),.02))
  }

  update(t:number,dt:number,jump=false) {
    const {s,out,race:r}=this
    const p=r.player, k=Math.min(1, Math.abs(p.speed)/52)
    const slide=!!r.drifting
    const count=Math.ceil(r.countdown)
    if(!this.second && count<this.count && (count>0 || r.time<.35)){
      // Somebody strikes the iron bar at the gate, a little higher each time, and
      // at green the big horn blows over the engines.
      // Let the race bus fade in before the first beat, without delaying green.
      const start=t+(count && this.count===4?.083:0)
      this.foreground(start,count?.30:.37,count?.24:.34)
      s.valley?.play(out,start,count?'count':'go',1,0,count?1+.06*(3-count):1)
      if(!count)s.duckMusic(t,3,.5,.7)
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
    const landed=!!r.padHop?.flash
    if(landed && !this.padChime) {
      this.foreground(t,.4,.22)
      s.note(out,t+.012,s.glass,587.33,.17,.17,-.13,.004)
      s.note(out,t+.084,s.glass,784,.24,.17,.13,.004)
    }
    this.padChime=landed
    const laps=r.lapTimes?.length ?? 0
    if (laps>this.lap && laps<r.track.laps) {
      this.foreground(t,.34,.48)
      // The hammer on the bar as the car goes under the gate. On the last lap
      // somebody swings the brass bell beside the line.
      s.valley?.play(out,t,laps===r.track.laps-1?'bell':'lap')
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
      s.burst(out,t+.037,3250*pitch,1.05,.115,(up?.23:.3)*spray*trim,-.2)
      // The dogs, and the driveline taking up its slack. Harder at full song.
      this.machine(t,this.sport ? 'shiftDog' : up ? 'shiftUp' : 'shiftDown',(.7+.3*r.throttle)*Math.sqrt(spray)*trim,up?.1:-.1,.85+.15*pitch)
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
      this.machine(t,'hop')
    }
    if(!lifted && this.hop==='drift') {
      // Stagger rubber contact and suspension compression across the axle.
      this.foreground(t,.345,.17)
      this.machine(t,'slap',this.loose||this.wet?1:.86)
      s.hits.play(out,t,'tyre',.51,-.15,.86)
      s.hits.play(out,t+.024,'tyre',.34,.22,1.03)
      s.hits.play(out,t+.049,'lever',.49,.15,.76)
      s.burst(out,t+.023,this.wet?2460:this.loose?1750:905,1.15,.22,.5,.14,.011)
    }
    if(!lifted) this.hop='ground'
    if(slide!==this.wasDrifting && p.speed>5) {
      const level=slide?.38:.19,pan=clamp((p.steer||0)*-.53)
      s.burst(out,t,this.loose?970:1100,1.05,slide?.27:.19,level,pan,.015)
      s.burst(out,t+.023,this.winter?2870:3150,1.42,.29,level*.65,-pan,.027)
    }
    this.wasDrifting=slide
    if(r.driftTier>this.tier) {
      // Give the knock room in the noise of the slide. A later stage is heavier, not higher.
      this.driftCue(t,this.loose?.445:.365,.216)
      this.tyreDipUntil=t+.218
      this.machine(t,(['spark1','spark2','spark3'] as const)[r.driftTier-1],this.loose?1.7:2)
      s.hits.play(out,t+.016,'lever',.31,.16,.9)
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
      this.machine(t,(['launch1','launch2','launch3'] as const)[tier-1])
      s.duckMusic(t,1.5+tier,.1,.45)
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
        this.foreground(t,this.diesel?.303:.34,.2,.004)
        this.tyreDipUntil=Math.max(this.tyreDipUntil,t+.22)
        // The tractor's compressor and firing pulses fill the low end.
        // Keep the click at the same level and lift only the valve hiss.
        this.nitrous(t)
      }
    }
    this.nitro=nitro
    this.bumps.update(t,dt,r)
    // The bottle burns hardest; behind a pad or a burst out of a slide the flame is smaller.
    const push=this.flowing ? 1 : r.miniTurbo>0 ? .5+.1*(r.miniTurboTier||1) : .7
    this.fire.update(t,this.burn.update(dt,p.boost && p.finished===null,(r.perfect ?? 0)>0),this.burn,push*(.7+.3*Math.min(1,p.speed/40)))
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
    // Off in the heath each wheel has its own meadow (src/ground-sound.ts).
    if(r.grass>.12 && k>.05 && !lifted && (p.heath ?? 0)<.35 && t>=this.nextGrass){
      const pan=.67*Math.sign(p.lateral)
      this.nextGrass=t+.06+.12*(1-k)+.055*Math.random()
      s.burst(out,t,this.winter?2450:3260,.85,.21,(.12+.16*k)*r.grass,pan,.015)
      s.burst(out,t+.03,665,.62,.17,.24*r.grass,pan,.021)
    }
    if(this.loose && !lifted && !this.inGrass && k>.2 && t>this.nextStone && t>=this.foregroundUntil) {
      this.nextStone=t+(.16+Math.random()*.6)/(k+.38+(slide?.55:0))
      const pan=(Math.random()>.5?.78:-.78)
      // A stone under the floor is a dull tick of noise. It has no pitch: four
      // pitched ones a second chirped through every drive on gravel.
      if(this.winter||this.wet) s.burst(out,t,this.winter?1170:2600,.85,.173,k*.12,pan,.016)
      else s.burst(out,t,1500*detune(),.9,.05,.12*k,pan)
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
