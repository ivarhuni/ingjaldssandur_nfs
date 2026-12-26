import { tr } from './i18n'
import { keyName, type Action, type Inputs } from './input'
import type { Places } from './shore/seating'
import { idle, LocalSeats } from './story-controls'
import type { Drive } from './types'

type Player=0|1
export type SplitDrive=Drive & {handbrakeTap?:boolean}

// Same physical seats as a family adventure, but each driver owns a car,
// an item edge and the direction they were aiming when they pressed it.
export class SplitControls extends LocalSeats {
  private readonly keyboardAim:(boolean|undefined)[]=[]
  private readonly padAim=[false,false]
  private readonly waitHandbrake=[false,false]
  // When each seat's rear aim went down.

  constructor(input:Inputs, places?:Places) {
    super(input,true,places)
    this.left.KeyB='itemBack'
    this.right.KeyN='itemBack'
    this.left.KeyF='itemNext'
    this.right.Comma='itemNext'
    this.keys.onPress=code=>{
      // Both fingers can already be up by the next frame. Keep the first
      // chord even if the same driver presses the item twice in this frame.
      for(const i of [0,1] as const) {
        const station=this.seats[i]
        if(typeof station!=='string')continue
        if(this.table(station)[code]==='item')this.keyboardAim[i]??=this.aimingBack(i)
      }
    }
    this.resume()
  }

  override resume(held:readonly boolean[]=[]) {
    const keyboard=this.seated ? -1 : this.seats.indexOf('keyboard')
    // Resolve the old assignments against this poll, before reassigning seats.
    const holding=this.seats.map((s,i)=>this.previous[i].handbrake
      ? typeof s==='string' ? s : this.pad(s)
      : undefined)
    super.resume()
    // A pad may reconnect on a new slot. Choosing Resume with that pad
    // must not exchange cars with the surviving keyboard driver.
    if(keyboard!==-1 && this.seats[1-keyboard]==='keyboard') {
      this.seats.reverse()
      this.places?.hold(this.seats)
      this.prime()
    }
    this.keys.drivers=this.seats.flatMap(s=>typeof s==='string'?[]:[s.key])
    this.keyboardAim.length=0
    for(const i of [0,1] as const) {
      const pad=this.pad(this.seats[i])
      this.padAim[i]=!!pad && this.input.padValue(pad,'itemBack')>=.55
      // Preserve the release threshold of an already held analog binding.
      if(pad && holding[i]===pad && this.input.padValue(pad,'handbrake')>=.35)
        this.previous[i].handbrake=true
      // Continue a live slide only for the seat that already simulated it.
      // A queued press, new controller or retry must first release the button.
      const continuing=held[i] && !this.waitHandbrake[i] && holding[i]===(pad??this.seats[i])
      this.waitHandbrake[i]=this.previous[i].handbrake && !continuing
    }
  }

  override get disconnected() {
    if(!super.disconnected)return false
    // An identical replacement can reuse the missing controller's slot.
    for(const [i,s] of this.seats.entries()) {
      if(typeof s!=='string' && !this.pad(s)) {
        this.waitHandbrake[i]=true
        this.padAim[i]=false
      }
    }
    return true
  }

  get devices():readonly [string,string] {
    return [this.device(this.seats[0]),this.device(this.seats[1])]
  }

  // Live aim for the next throw. An earlier press keeps its captured direction.
  aimingBack(i:Player):boolean {
    const station=this.seats[i]
    if(typeof station!=='string')return this.padAim[i]
    const table=this.table(station)
    for(const code in table) {
      if(table[code]==='itemBack' && this.keys.down(code))return true
    }
    return false
  }

  private driver(i:Player):SplitDrive {
    const station=this.seats[i]
    const held=this.previous[i].handbrake
    const drive:SplitDrive=this.player(i,false)
    const pad=this.pad(station)
    // A key can be released and tapped again before the first poll after
    // resume. Only a fresh keydown or a sampled pad rise can start a hop.
    if(typeof station==='string') {
      const table=this.table(station)
      for(const code of this.keys.taps) {
        if(table[code]==='handbrake')drive.handbrakeTap=true
      }
    } else if(!held && drive.handbrake)drive.handbrakeTap=true
    if(this.waitHandbrake[i]) {
      this.waitHandbrake[i]=drive.handbrake && !drive.handbrakeTap
      if(this.waitHandbrake[i])drive.handbrake=false
    }
    if(pad)this.padAim[i]=this.input.padValue(pad,'itemBack')>=(this.padAim[i] ? .35 : .55)
    if(drive.item && (pad?this.padAim[i]:this.keyboardAim[i]))drive.itemBack=true
    if(!this.switches(station))drive.itemAuto=true
    return drive
  }

  read():[SplitDrive,SplitDrive] {
    // Drain the ordinary input queue once without merging its edges into
    // either seat. A missing driver freezes both until explicit resume.
    this.input.drive()
    const pair:[SplitDrive,SplitDrive]=this.disconnected
      ? [idle(),idle()] : [this.driver(0),this.driver(1)]
    this.keys.taps.clear()
    this.keyboardAim.length=0
    return pair
  }

  binding(player:Player,action:Action):string {
    const seat=this.seats[player]
    if(typeof seat!=='string') {
      const pad=this.pad(seat)
      return pad && this.input.bindingLabel('controller',action,true,pad) || '—'
    }
    const table=this.table(seat)
    const code=Object.keys(table).find(k=>table[k]===action)
    return code?keyName(code):'—'
  }

  hint(player:Player):string {
    const seat=this.seats[player]
    const pad=this.pad(seat)
    if(!pad && typeof seat!=='string')return this.device(seat)
    const key=(action:Action)=>this.binding(player,action)
    const steer=pad?key('steer').replace(/ X$/,''):key('left')+'/'+key('right')
    return [
      key('throttle')+'/'+key('brake'),steer,
      tr('Drift','Skrið')+' '+key('handbrake'),
      tr('Boost','Nitró')+' '+key('boost'),
      tr('Item','Hlutur')+' '+key('item'),
      tr('Rear','Aftur')+' '+key('itemBack')+'+'+key('item'),
      this.switches(seat) ? tr('Switch','Skipta')+' '+key('itemNext') : '',
      tr('Recover','Á braut')+' '+key('reset'),
    ].filter(Boolean).join(' · ')
  }
}
