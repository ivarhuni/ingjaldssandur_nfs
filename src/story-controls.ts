import { tr } from './i18n'
import { actionLabel, keyName, type Action, type Inputs, type MenuHand } from './input'
import type { Places } from './shore/seating'
import type { Drive, DriveControl } from './types'

export type StoryHero = 'aron'|'joi'
type Pad = Inputs['devices'][number]
type Station = 'wasd'|'arrows'|'keyboard'|Pick<Pad,'key'|'slot'>
type Keys = Record<string,Action>
// Kvitta takes the recover slot inside the Saga: it answers the radio or
// sounds the horn. No seat ever sends reset; only the pause menu does.
// go is a fresh pedal press from either seat: a pedal held since before
// the conversation began must be released first. lift is an aircraft's
// height in [-1,1] from the driving seat (decision P12): up on the stick
// or the seat's up key means up, and 0 lets guidance hold the height.
export type StoryInput = Drive & {helper?:boolean,releasePedal?:boolean,pointAtPedal?:boolean,kvitta?:boolean,go?:boolean,lift?:number}
type StoryFrame = {drive:StoryInput, helper:Drive}

// Keep both hands on the same half of the keyboard after trading jobs.
// With a pad beside the keyboard the keyboard gets its normal bindings.
const wasd:Keys = {
  KeyW:'throttle', KeyS:'brake', KeyA:'left', KeyD:'right',
  KeyV:'item', ShiftLeft:'boost', KeyZ:'boost', KeyR:'reset', Space:'handbrake',
}
const arrows:Keys = {
  ArrowUp:'throttle', ArrowDown:'brake', ArrowLeft:'left', ArrowRight:'right',
  Enter:'item', NumpadEnter:'item', ShiftRight:'boost', Backspace:'reset', KeyM:'handbrake',
}
const other = (hero:StoryHero):StoryHero => hero==='aron' ? 'joi' : 'aron'
export const idle = ():Drive=>({
  steer:0, throttle:0, brake:0, clutch:0, boost:false, handbrake:false,
  reset:false, item:false, shiftUp:false, shiftDown:false,
})
const same = (pad:Pad, station:Station)=>typeof station!=='string' &&
  station.key===pad.key && station.slot===pad.slot

// Both local modes hold on to the same physical endpoints until an explicit
// resume. Story can swap the roles, while a race uses both independent drives.
export abstract class LocalSeats {
  protected seats:[Station,Station]=['wasd','arrows']
  protected readonly keys:ReturnType<Inputs['watchKeys']>
  protected readonly previous=[idle(),idle()]
  private readonly waitBoost=[false,false]

  protected readonly left:Keys={...wasd}
  protected readonly right:Keys={...arrows}

  /** places: the seat table of the menu. Once it knows two people nobody is seated anew here. */
  protected constructor(protected readonly input:Inputs, readonly coop:boolean, protected readonly places?:Places) {
    this.keys=input.watchKeys(code=>coop && this.seats[0]==='wasd' && !!(this.left[code] || this.right[code]))
  }

  get disconnected() {
    return this.coop && this.seats.some(s=>typeof s!=='string' && !this.pad(s))
  }

  protected pad(station:Station) {
    return this.input.devices.find(d=>d.standard && same(d,station))
  }

  protected table(station:'wasd'|'arrows'|'keyboard') {
    return station==='wasd'?this.left:station==='arrows'?this.right:this.input.config.keyboard
  }

  // Reserve surviving controllers first. A missing controller must pause
  // play before the player explicitly resumes with a keyboard or a new pad.
  resume() {
    if(!this.coop)return
    const [one,two]=this.places?.stations(2) ?? []
    if(one && two) this.seats=[one,two]
    else {
      this.pick()
      this.places?.hold(this.seats)
    }
    this.prime()
  }
  /** The seats are the menu's, and nobody is moved. */
  protected get seated() { return !!this.places?.stations(2) }

  private pick() {
    const pads=this.input.devices.filter(d=>d.standard).sort((a,b)=>a.index-b.index)
    const [first,second]=this.seats.map(s=>this.pad(s))
    const chosen=this.input.confirmedPad
    const lead=chosen && pads.find(d=>d.slot===chosen.slot && d.key===chosen.key)
    if(!pads.length) this.seats=['wasd','arrows']
    else if(pads.length===1) {
      const pad=pads[0]
      this.seats=first || (!second && (lead===pad || this.input.device===pad.label))
        ? [pad,'keyboard'] : ['keyboard',pad]
    } else {
      const p1=first ?? (lead!==second?lead:undefined) ?? pads.find(d=>d!==second)!
      this.seats=[p1,second ?? pads.find(d=>d!==p1)!]
    }
  }

  /** Whose hand this is, when the menu asks (Inputs.hands). One of two pads that is no seat's is nobody's. */
  seatOf(hand:MenuHand):0|1|undefined {
    if(!this.coop)return
    for(const i of [0,1] as const) {
      const station=this.seats[i]
      if(station==='keyboard' ? !hand.pad : typeof station==='string' ? station===hand.id
        : hand.pad?.key===station.key && hand.pad.slot===station.slot)return i
    }
  }

  protected device(station:Station) {
    const keyboard=tr('Keyboard','Lyklaborð')
    if(!this.coop)return this.input.device==='Keyboard' ? keyboard : this.input.device
    if(station==='wasd')return 'WASD'
    if(station==='arrows')return '←↑↓→'
    if(station==='keyboard')return keyboard
    return this.pad(station)?.label ?? tr('Disconnected','Aftengt')
  }

  private sample(station:Station, previous:Drive) {
    const sample=idle()
    if(typeof station!=='string') {
      const pad=this.pad(station)
      if(!pad)return sample
      for(const a of ['steer','throttle','brake','clutch'] as const) sample[a]=this.input.padValue(pad,a)
      for(const a of ['item','reset','boost','handbrake'] as const)
        sample[a]=this.input.padValue(pad,a)>=(previous[a] ? .35 : .55)
      if(sample.item)sample.itemHold=true
      if(this.input.padValue(pad,'itemNext')>=(previous.itemNext ? .35 : .55))sample.itemNext=true
    } else {
      const table=this.table(station)
      let left=false, right=false
      for(const [key,a] of Object.entries(table)) {
        if(a==='item' && this.keys.down(key))sample.itemHold=true
        const tap=a==='item'||a==='reset'||a==='itemNext'
        if(!(tap ? this.keys.taps.has(key) : this.keys.down(key)))continue
        if(a==='left')left=true
        else if(a==='right')right=true
        else if(a==='throttle'||a==='brake'||a==='clutch')sample[a]=1
        else if(a==='boost'||a==='handbrake'||tap)sample[a]=true
      }
      sample.steer=Number(right)-Number(left)
    }
    return sample
  }

  // A held selection, item or reset must not fire on admission or handover.
  protected prime() {
    this.keys.taps.clear()
    for(const [i,station] of this.seats.entries()) {
      const state=this.sample(station,idle())
      this.previous[i]=state
      this.waitBoost[i]=state.boost
    }
  }

  protected player(index:number, confirmed:boolean):Drive {
    const station=this.seats[index], previous=this.previous[index]
    const state=this.sample(station,previous)
    this.previous[index]=state
    this.waitBoost[index]=state.boost && (confirmed || this.waitBoost[index])
    // Keyboard taps are already rising edges. A second fast tap while the
    // other player is holding the same button must still count.
    const keyboard=typeof station==='string'
    const drive:Drive={...state, boost:state.boost && !this.waitBoost[index],
      item:!confirmed && !!state.item && (keyboard || !previous.item),
      reset:state.reset && (keyboard || !previous.reset)}
    if(drive.itemNext && (confirmed || !keyboard && previous.itemNext))delete drive.itemNext
    return drive
  }

  // Whether this seat has a switch button of its own.
  protected switches(station:Station) {
    if(typeof station!=='string') {
      const pad=this.pad(station)
      return !!pad && this.input.canSwitch(pad)
    }
    const table=this.table(station)
    for(const code in table)if(table[code]==='itemNext')return true
    return false
  }

  dispose() { this.keys.dispose() }
}

/** A seat holding a pedal carried in from before a page, P1 being seat 0. */
export type CarriedPedal = {seat:'driver'|'helper', player:'P1'|'P2'}
const noPedals:readonly CarriedPedal[]=Object.freeze([])

export class StoryControls extends LocalSeats {
  private driving:0|1=0
  private freshPedal=false
  private pedalArmed=false
  private readonly pageKeys=[0,1].map(()=>({down:true,pedal:false,item:false}))

  constructor(input:Inputs, readonly hero:StoryHero, coop:boolean, places?:Places) {
    super(input,coop,places)
    this.left.KeyB='itemBack'
    this.right.KeyN='itemBack'
    // Each shared-keyboard seat gets two height keys beside its own hand.
    // They are read while held and never send a shift edge.
    Object.assign(this.left,{KeyE:'shiftUp',KeyQ:'shiftDown'})
    Object.assign(this.right,{Quote:'shiftUp',Slash:'shiftDown'})
    // A Cup race in the Saga: the pockets' keys, as in split screen.
    Object.assign(this.left,{KeyB:'itemBack',KeyF:'itemNext'})
    Object.assign(this.right,{KeyN:'itemBack',Comma:'itemNext'})
    this.keys.onThrottle=pad=>{this.freshPedal=coop || pad<.25}
    this.resume()
  }

  override resume() {
    this.freshPedal=this.pedalArmed=false
    for(const key of this.pageKeys) {key.down=true;key.pedal=key.item=false}
    super.resume()
  }

  // Each hero's own pedal, also while nobody drives: a film answers both.
  // Alone, the other hero has no pedal.
  private alone=0
  get heroPedals():Record<StoryHero,number> {
    const [first,second]=this.coop?this.disconnected?[0,0]:this.previous.map(d=>d.throttle):[this.alone,0]
    return this.hero==='aron'?{aron:first,joi:second}:{aron:second,joi:first}
  }

  /** Each seat's pedal this frame, the driver's first, like the keys a page
      shows for them. Alone, the one pedal is the drive's. */
  get pedals():readonly boolean[]|undefined {
    return this.coop?[this.driving,1-this.driving].map(i=>this.previous[i].throttle>=.45):undefined
  }
  /** The helper's stick or arrows this frame, for a job that is theirs alone. */
  get second():Drive|undefined { return this.coop?this.previous[1-this.driving]:undefined }
  /** The seat with the left half of one keyboard, when the two of them share it. */
  get wasd():'driver'|'helper'|undefined { return !this.coop||this.seats[0]!=='wasd'?undefined:this.driving===0?'driver':'helper' }
  get driver() { return this.driving===0 ? this.hero : other(this.hero) }
  get helper() { return other(this.driver) }
  // The seats whose page pedal was held in from before the page; seat 0
  // is P1. Allocates only while a pedal is carried.
  private carriedPedals():readonly CarriedPedal[] {
    const [one,two]=this.pageKeys
    if(!(one.down && !one.pedal) && !(two.down && !two.pedal))return noPedals
    return ([0,1] as const).filter(i=>this.pageKeys[i].down && !this.pageKeys[i].pedal)
      .map(i=>({seat:i===this.driving?'driver':'helper',player:i?'P2':'P1'}))
  }
  get driverDevice() { return this.device(this.seats[this.driving]) }
  // The pad in each seat, for pulses that belong to one player.
  get seatPads() {
    if(!this.coop)return
    const pad=(station:Station)=>typeof station==='string'?undefined:this.pad(station)
    return {driver:pad(this.seats[this.driving]),helper:pad(this.seats[1-this.driving])}
  }
  get helperDevice() { return this.coop ? this.device(this.seats[1-this.driving]) : '' }
  // The photo shutter fires on an edge, but a carried hold still blocks posing.
  get itemHeld() {
    if(!this.coop)return this.input.drivingHeld('item')
    const index=1-this.driving,station=this.seats[index]
    return typeof station==='string'?this.holdingItem(station):!!this.previous[index].item
  }
  swap() {
    if(!this.coop)return
    this.driving=this.driving===0?1:0
    this.prime()
  }

  // In a pair each seat has its own keys. Without a seat, the tools (item,
  // boost) name the helper's and every other action the driver's.
  // The two shift actions name the height axis (P12): a pad's stick, or
  // the keys a keyboard seat holds for it.
  label(action:DriveControl,seat?:'driver'|'helper') {
    const stick=action==='shiftUp'||action==='shiftDown' ?
      tr('Stick ','Pinni ')+(action==='shiftUp'?'↑':'↓') : undefined
    if(!this.coop) {
      const pad=this.input.device==='Keyboard' ? undefined : this.input.devices.find(d=>d.standard && d.label===this.input.device)
      const profile=this.input.device==='Keyboard' ? 'keyboard' : pad ? 'controller' : 'wheel'
      if(stick && pad && this.input.liftsByStick(pad))return stick
      return this.input.bindingLabel(stick ? 'keyboard' : profile,action,true).split(' / ')[0] || actionLabel[action]
    }
    const helps=seat ? seat==='helper' : action==='item' || action==='boost'
    const station=this.seats[helps ? 1-this.driving : this.driving]
    if(typeof station!=='string') {
      // A wheel's seat cannot lift: guidance keeps the height.
      if(stick)return this.pad(station) && this.input.liftsByStick(this.pad(station)!) ? stick : tr('Auto ','Sjálfkrafa ')+stick.slice(-1)
      return this.input.bindingLabel('controller',action,true,this.pad(station)) || actionLabel[action]
    }
    if(station==='keyboard') {
      // No single key steers: name the two that do, as for the halves of the keyboard.
      const key=(a:Action)=>this.input.bindingLabel('keyboard',a,true).split(' / ')[0]
      return action==='steer' ? key('left')+' / '+key('right') : key(action) || actionLabel[action]
    }
    if(action==='steer')return station==='wasd' ? 'A / D' : '← / →'
    const table=this.table(station)
    const code=Object.keys(table).find(code=>table[code]===action)
    return code ? keyName(code) : actionLabel[action]
  }

  // The normal item is a rising edge. Only extend a fresh press into a
  // hold inside an illustrated page. Keep the two seats independent so a
  // parent holding W on approach cannot play for a child or block Enter.
  private holdingItem(station:Station) {
    if(typeof station!=='string') {
      const pad=this.pad(station)
      return !!pad && this.input.padValue(pad,'item')>=.35
    }
    if(!this.coop)return this.input.drivingHeld('item')
    const table=this.table(station)
    return Object.keys(table).some(code=>table[code]==='item' && this.keys.down(code))
  }

  // One seat's height axis: its pad's stick or its two keys.
  private lift(index:number) {
    const station=this.seats[index]
    if(typeof station!=='string') {
      const pad=this.pad(station)
      return pad ? this.input.lift(pad) : 0
    }
    if(station==='keyboard')return this.input.lift('keyboard')
    const table=this.table(station)
    let value=0
    for(const [code,a] of Object.entries(table)) {
      if((a==='shiftUp'||a==='shiftDown') && this.keys.down(code))value+=a==='shiftUp'?1:-1
    }
    return Math.max(-1,Math.min(1,value))
  }

  private page(index:number,source:Drive,playing:boolean) {
    const state=this.pageKeys[index]
    const station=this.coop?this.seats[index]:'keyboard'
    const down=source.throttle>=(state.down ? .25 : .45)
    // On a shared keyboard each seat has its own pedal. For a full
    // keyboard, only re-arm between frames if the entire seat let go.
    const quickTap=playing && typeof station==='string' && this.keys.taps.size>0 &&
      [...this.keys.taps].some(code=>this.table(station)[code]==='throttle')
    const tap=down && (!state.down || quickTap && (station!=='keyboard' || this.freshPedal))
    if(station==='keyboard')this.freshPedal=false
    state.down=down
    state.pedal=playing && down && (tap || state.pedal)
    state.item=playing && (!!source.item || state.item && this.holdingItem(station))
    if(!playing)return source
    return {...source,item:!!source.item||tap||(!down && quickTap),throttle:Number(state.item||state.pedal),
      releasePedal:!this.coop && down && !state.pedal}
  }

  // Two people in one race car: the driver steers, either pedal goes, and
  // either seat fires, aims behind and switches, so the helper can look after
  // the pockets. Read once per simulation tick; a press lasts one.
  raceDrive():Drive {
    const merged=this.input.drive()
    if(!this.coop)return merged
    if(this.disconnected)return idle()
    const seats=[this.driving,1-this.driving], [driver,helper]=seats.map(i=>this.player(i,false))
    const drive:Drive={...driver,throttle:Math.max(driver.throttle,helper.throttle),
      boost:driver.boost||helper.boost,item:!!(driver.item||helper.item)}
    const shooter=driver.item ? 0 : 1
    if(drive.item && this.aims(seats[shooter]))drive.itemBack=true
    if(helper.itemNext)drive.itemNext=true
    if(helper.itemHold)drive.itemHold=true
    if(!seats.some(i=>this.switches(this.seats[i])))drive.itemAuto=true
    this.keys.taps.clear()
    return drive
  }

  private aims(index:number) {
    const station=this.seats[index]
    if(typeof station!=='string') {
      const pad=this.pad(station)
      return !!pad && this.input.padValue(pad,'itemBack')>=.55
    }
    const table=this.table(station)
    return Object.keys(table).some(code=>table[code]==='itemBack' && this.keys.down(code))
  }

  /** What each of the two did in this frame, before their hands are put together. */
  get hands() {return this.coop&&!this.disconnected?this.own:undefined}
  private own?:{readonly driver:Drive, readonly helper:Drive}

  frame(merged:Drive, driving:boolean, confirmed=false,playing=false):StoryFrame {
    const {drive,helper}=this.seatFrame(merged,driving,confirmed,playing)
    this.alone=merged.throttle
    const pedal=!this.coop?merged.throttle:this.disconnected?0:
      Math.max(this.previous[0].throttle,this.previous[1].throttle)
    const go=this.pedalArmed && pedal>=.45
    if(pedal<.25)this.pedalArmed=true
    else if(go)this.pedalArmed=false
    return {drive:{...drive,kvitta:!!drive.kvitta,reset:false,go},helper:{...helper,reset:false}}
  }

  private seatFrame(merged:Drive, driving:boolean, confirmed:boolean,playing:boolean):StoryFrame {
    if(!this.coop) {
      const lift=driving && !playing ? this.input.lift() : 0
      // Alone, the frame is the merged drive plus Kvitta, and a height only
      // while a hand is on it.
      const drive={...this.page(0,confirmed ? {...merged,item:false} : merged,playing),kvitta:merged.reset,
        ...(lift ? {lift} : {})}
      this.keys.taps.clear()
      return {drive,helper:drive}
    }
    if(this.disconnected)return {drive:idle(),helper:idle()}
    // Device discovery during dialogue must never take a child's keys away.
    // A new pad can join at the next explicit pause/resume boundary.
    const driver=this.page(this.driving,this.player(this.driving,confirmed),playing)
    const helper=this.page(1-this.driving,this.player(1-this.driving,confirmed),playing)
    this.keys.taps.clear()
    this.own={driver,helper}
    if(playing) {
      const steer=Math.abs(driver.steer)>=Math.abs(helper.steer)?driver.steer:helper.steer
      // The two pictured controls are the helper's tool and the driver's
      // pedal. A held keyboard tool has no new edge. A pad retains its
      // hysteresis in previous, so a half-press can't flicker the prompt.
      const index=1-this.driving,station=this.seats[index]
      const pointAtPedal=!this.pageKeys[index].item && (typeof station==='string'
        ? this.holdingItem(station) : !!this.previous[index].item)
      const pedal=this.pageKeys[this.driving]
      // carriedPedal: the seats whose pedal, held in from before the page,
      // plays nothing until it is let go (the Christmas stop's release cue).
      const drive:StoryInput & {carriedPedal:readonly CarriedPedal[]}={...idle(),helper:true,steer,item:driver.item||helper.item,
        kvitta:driver.reset||helper.reset,throttle:Math.max(driver.throttle,helper.throttle),pointAtPedal,
        releasePedal:pointAtPedal && pedal.down && !pedal.pedal,carriedPedal:this.carriedPedals()}
      return {drive,helper}
    }
    // Either seat's pedal drives: Aron can hold go while the grown-up in
    // the driving seat steers and brakes.
    // Height belongs to the hand on the driving stick, like the wheel.
    const drive={...(driving ? driver : idle()),helper:true,
      throttle:driving?Math.max(driver.throttle,helper.throttle):0,
      item:helper.item, boost:driving && helper.boost, kvitta:driver.reset||helper.reset,
      lift:driving ? this.lift(this.driving) : 0}
    return {drive,helper}
  }
}
