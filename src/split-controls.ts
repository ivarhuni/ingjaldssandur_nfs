import { tr } from './i18n'
import { keyName, type Action, type Inputs } from './input'
import { idle, LocalSeats } from './story-controls'
import type { Drive } from './types'

type Player=0|1

// Same physical seats as a family adventure, but each driver owns a car,
// an item edge and the direction they were aiming when they pressed it.
export class SplitControls extends LocalSeats {
  private readonly keyboardAim:(boolean|undefined)[]=[]
  private readonly padAim=[false,false]

  constructor(input:Inputs) {
    super(input,true)
    this.left.KeyB='itemBack'
    this.right.KeyN='itemBack'
    this.keys.onPress=code=>{
      // Both fingers can already be up by the next frame. Keep the first
      // chord even if the same driver presses the item twice in this frame.
      for(const [i,station] of this.seats.entries()) {
        if(typeof station!=='string')continue
        const table=this.table(station)
        if(table[code]==='item')this.keyboardAim[i]??=Object.keys(table).some(k=>
          table[k]==='itemBack' && this.keys.down(k))
      }
    }
    this.resume()
  }

  override resume() {
    const keyboard=this.seats.indexOf('keyboard')
    super.resume()
    // A pad may reconnect on a new slot. Choosing Resume with that pad
    // must not exchange cars with the surviving keyboard driver.
    if(keyboard!==-1 && this.seats[1-keyboard]==='keyboard') {
      this.seats.reverse()
      this.prime()
    }
    this.keys.drivers=this.seats.flatMap(s=>typeof s==='string'?[]:[s.key])
    this.keyboardAim.length=0
    for(const i of [0,1] as const) {
      const pad=this.pad(this.seats[i])
      this.padAim[i]=!!pad && this.input.padValue(pad,'itemBack')>=.55
    }
  }

  get devices():readonly [string,string] {
    return [this.device(this.seats[0]),this.device(this.seats[1])]
  }

  private driver(i:Player):Drive {
    const drive=this.player(i,false)
    const pad=this.pad(this.seats[i])
    if(pad)this.padAim[i]=this.input.padValue(pad,'itemBack')>=(this.padAim[i] ? .35 : .55)
    if(drive.item && (pad?this.padAim[i]:this.keyboardAim[i]))drive.itemBack=true
    return drive
  }

  read():[Drive,Drive] {
    // Drain the ordinary input queue once without merging its edges into
    // either seat. A missing driver freezes both until explicit resume.
    this.input.drive()
    const pair:[Drive,Drive]=this.disconnected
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
      tr('Recover','Á braut')+' '+key('reset'),
    ].join(' · ')
  }
}
