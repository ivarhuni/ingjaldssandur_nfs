import { tr } from './i18n'
import { actionLabel, keyName, type Action, type Inputs } from './input'
import type { Drive } from './types'

export type StoryHero = 'aron'|'joi'
type Pad = Inputs['devices'][number]
type Station = 'wasd'|'arrows'|'keyboard'|Pick<Pad,'key'|'slot'>
type Keys = Record<string,Action>
export type StoryInput = Drive & {helper?:boolean,releasePedal?:boolean,pointAtPedal?:boolean}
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

  protected constructor(protected readonly input:Inputs, readonly coop:boolean) {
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
    this.prime()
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
    } else {
      const table=this.table(station)
      let left=false, right=false
      for(const [key,a] of Object.entries(table)) {
        const tap=a==='item'||a==='reset'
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
    return {...state, boost:state.boost && !this.waitBoost[index],
      item:!confirmed && !!state.item && (keyboard || !previous.item),
      reset:state.reset && (keyboard || !previous.reset)}
  }

  dispose() { this.keys.dispose() }
}

export class StoryControls extends LocalSeats {
  private driving:0|1=0
  private freshPedal=false
  private readonly pageKeys=[0,1].map(()=>({down:true,pedal:false,item:false}))

  constructor(input:Inputs, readonly hero:StoryHero, coop:boolean) {
    super(input,coop)
    this.keys.onThrottle=pad=>{this.freshPedal=coop || pad<.25}
    this.resume()
  }

  override resume() {
    this.freshPedal=false
    for(const key of this.pageKeys) {key.down=true;key.pedal=key.item=false}
    super.resume()
  }

  get driver() { return this.driving===0 ? this.hero : other(this.hero) }
  get helper() { return other(this.driver) }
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

  label(action:keyof Drive) {
    if(!this.coop) {
      const profile=this.input.device==='Keyboard' ? 'keyboard' :
        this.input.devices.some(d=>d.standard && d.label===this.input.device) ? 'controller' : 'wheel'
      return this.input.bindingLabel(profile,action,true).split(' / ')[0] || actionLabel[action]
    }
    const station=this.seats[action==='item' || action==='boost' ? 1-this.driving : this.driving]
    if(typeof station!=='string') {
      return this.input.bindingLabel('controller',action,true,this.pad(station)) || actionLabel[action]
    }
    if(station==='keyboard')return this.input.bindingLabel('keyboard',action,true).split(' / ')[0] || actionLabel[action]
    if(action==='steer')return station==='wasd' ? 'A / D' : '← / →'
    const table=station==='wasd'?wasd:arrows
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

  frame(merged:Drive, driving:boolean, confirmed=false,playing=false):StoryFrame {
    if(!this.coop) {
      const drive=this.page(0,confirmed ? {...merged,item:false} : merged,playing)
      this.keys.taps.clear()
      return {drive,helper:drive}
    }
    if(this.disconnected)return {drive:idle(),helper:idle()}
    // Device discovery during dialogue must never take a child's keys away.
    // A new pad can join at the next explicit pause/resume boundary.
    const driver=this.page(this.driving,this.player(this.driving,confirmed),playing)
    const helper=this.page(1-this.driving,this.player(1-this.driving,confirmed),playing)
    this.keys.taps.clear()
    if(playing) {
      const steer=Math.abs(driver.steer)>=Math.abs(helper.steer)?driver.steer:helper.steer
      // The two pictured controls are the helper's tool and the driver's
      // pedal. A held keyboard tool has no new edge. A pad retains its
      // hysteresis in previous, so a half-press can't flicker the prompt.
      const index=1-this.driving,station=this.seats[index]
      const pointAtPedal=!this.pageKeys[index].item && (typeof station==='string'
        ? this.holdingItem(station) : !!this.previous[index].item)
      const pedal=this.pageKeys[this.driving]
      return {drive:{...idle(),helper:true,steer,item:driver.item||helper.item,
        throttle:Math.max(driver.throttle,helper.throttle),pointAtPedal,
        releasePedal:pointAtPedal && pedal.down && !pedal.pedal},helper}
    }
    const drive={...(driving ? driver : idle()),helper:true,
      item:helper.item, boost:driving && helper.boost}
    return {drive,helper}
  }
}
