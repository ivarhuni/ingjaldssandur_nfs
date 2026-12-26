import { tr } from './i18n'
import { keyName, type Action, type Inputs, type MenuHand } from './input'
import type { SplitDrive } from './split-controls'
import type { Places } from './shore/seating'
import type { Drive } from './types'

// Up to four people on one sofa: the two halves of a keyboard and every pad.
// Nobody picks a seat in a menu. Left and right on a device look along the
// cars; whoever presses the gas first sits in the first free seat; Back on the
// same device gets up again. Once the round is on, the seats are shut and each
// device drives its own car.

type Pad = Inputs['devices'][number]
type Half = 'wasd'|'arrows'|'keyboard'
type Station = Half|Pick<Pad,'key'|'slot'>
type Keys = Readonly<Record<string,Action>>

export const mostSeats = 4

// The same keys as in a round for two. The key that puts a car back on its
// wheels gets a person up from the sofa while the seats are open.
const both = {
  wasd:{KeyW:'throttle',KeyS:'brake',KeyA:'left',KeyD:'right',KeyV:'item',ShiftLeft:'boost',KeyZ:'boost',KeyR:'reset',
    Space:'handbrake',KeyB:'itemBack',KeyF:'itemNext'},
  arrows:{ArrowUp:'throttle',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right',Enter:'item',NumpadEnter:'item',
    ShiftRight:'boost',Backspace:'reset',KeyM:'handbrake',KeyN:'itemBack',Comma:'itemNext'},
} as const satisfies Record<string,Keys>
// Whoever has the keyboard to themselves drives with either half.
const halves:Record<Half,Keys> = {...both,keyboard:{...both.wasd,...both.arrows}}
const press = .45, release = .25
const analog = ['steer','throttle','brake','clutch'] as const
const held = ['boost','handbrake'] as const
const edges = ['item','reset','itemNext'] as const
type Edge = typeof edges[number]
/** What of a device was down in the last read: a press is a rise. */
type Down = {gas:boolean,back:boolean,side:number}
type Held = typeof held[number]

const still = ():SplitDrive=>({steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
  reset:false,item:false,shiftUp:false,shiftDown:false})
const isHalf = (s:Station):s is Half=>typeof s==='string'
const same = (a:Station, b:Station)=>isHalf(a)||isHalf(b) ? a===b : a.key===b.key && a.slot===b.slot

/** One person: the device in their hands and what it did in the last frame. */
class Seat {
  readonly was:Record<Edge|Held|'itemBack',boolean>={item:false,reset:false,itemNext:false,boost:false,handbrake:false,itemBack:false}
  /** Buttons that came in held, from a menu or a pause: they count after a release. */
  readonly wait:Record<Held,boolean>={boost:false,handbrake:false}
  /** A quick chord on the keyboard: which way it aimed when the item key went down. */
  aim:boolean|undefined
  /** The pad is gone and nothing could take its place: the game drives until it is back. */
  lost=false
  /** A half of the keyboard stands in for a pad that went. */
  borrowed=false
  /** The half that this one sat down with. Beside pads the other half is theirs too, and only this one is named. */
  own?:'wasd'|'arrows'
  readonly drive=still()
  constructor(public station:Station) { this.sit(station) }
  sit(station:Station) {
    this.station=station
    if(station!=='keyboard')this.own=station==='wasd'||station==='arrows'?station:undefined
  }
  /** What is said of the keys in this seat's hands. */
  get half() { return isHalf(this.station) ? this.own ?? this.station : undefined }
}

export class SeatsMany {
  /** Each seat's drive this frame; undefined for an empty one. The array is reused. */
  readonly drives:(SplitDrive|undefined)[]=Array.from({length:mostSeats},()=>undefined)
  /** Who sat down and who got up in the last read. */
  readonly sat:number[]=[]
  readonly rose:number[]=[]
  /** Who has not sat down and pressed left or right in the last read. */
  readonly looks:{id:string,step:-1|1}[]=[]
  private readonly seats:(Seat|undefined)[]=Array.from({length:mostSeats},()=>undefined)
  private readonly keys:ReturnType<Inputs['watchKeys']>
  private readonly down=new Map<string,Down>()
  private shut=false

  /** places: who sat down in the menu. They sit here from the start, each with what they had there. */
  constructor(private readonly input:Inputs, private readonly places?:Places) {
    this.keys=input.watchKeys(code=>!!(halves.wasd[code]||halves.arrows[code]))
    this.keys.onPress=code=>{
      for(const seat of this.seats) if(seat && isHalf(seat.station) && halves[seat.station][code]==='item')
        seat.aim??=this.aimsBack(seat)
    }
    // A trigger still held from the menu does not sit down by itself.
    for(const pad of this.pads()) this.touch(pad)
    places?.stations(mostSeats)?.forEach((station,i)=>{
      if(!station) return
      this.prime(this.seats[i]=new Seat(station))
      this.sent.push(i)
    })
  }
  /** Who came from the menu and has not been told of yet. */
  private readonly sent:number[]=[]
  /** People still sit down and get up. */
  get open() { return !this.shut }

  taken(i:number) { return !!this.seats[i] }
  /** The device in this seat, as `looks` names it. */
  device(i:number) {
    const station=this.seats[i]?.station
    return !station ? '' : isHalf(station) ? station : station.key+station.slot
  }
  /** Whose hand this is, when the menu asks (Inputs.hands). */
  seatOf(hand:MenuHand) {
    const at=this.seats.findIndex(s=>!!s && (s.station==='keyboard' ? !hand.pad : isHalf(s.station) ? s.station===hand.id : !!hand.pad && same(s.station,hand.pad)))
    return at<0 ? undefined : at
  }
  get count() {
    let n=0
    for(const s of this.seats) if(s) n++
    return n
  }
  /** Everybody who has sat down holds the gas. */
  get together() {
    let any=false
    for(const s of this.seats) if(s) {
      if(s.drive.throttle<press) return false
      any=true
    }
    return any
  }

  /** The round is on: nobody sits down or gets up from here. */
  close() {
    this.shut=true
    this.places?.hold(this.seats.map(s=>s?.station))
    this.drivers()
  }
  private drivers() {
    this.keys.drivers=this.seats.flatMap(s=>s && !isHalf(s.station) ? [s.station.key] : [])
  }

  /** A pad in play has gone: the round waits. On the way in its seat just empties. */
  get disconnected() {
    return this.shut && this.seats.some(s=>!!s && !s.lost && !this.present(s.station))
  }

  /** One name per seat up to the last one taken, for the pause page. */
  get devices():readonly string[] {
    let last=0
    this.seats.forEach((s,i)=>{if(s) last=i+1})
    return this.seats.slice(0,last).map(s=>!s ? '—' : s.half==='wasd' ? 'WASD' : s.half==='arrows' ? '←↑↓→' :
      s.station==='keyboard' ? tr('Keyboard','Lyklaborð') :
      this.pad(s.station)?.label ?? tr('Disconnected','Aftengt'))
  }

  /** Once a frame. */
  read():readonly (SplitDrive|undefined)[] {
    // Drain the ordinary queue: no seat hears what another one pressed.
    this.input.drive()
    this.sat.length=this.rose.length=this.looks.length=0
    this.sat.push(...this.sent.splice(0).filter(i=>this.seats[i]))
    if(!this.shut) this.admit()
    const waiting=this.disconnected
    for(let i=0;i<mostSeats;i++) {
      const seat=this.seats[i]
      if(seat && (seat.lost||seat.borrowed)) {
        // A pad may come back under a new number. Whoever plays on the keyboard meanwhile keeps the car until its gas is pressed.
        const back=(seat.lost ? this.pad(seat.station) : undefined) ??
          this.pads().find(p=>this.free(p) && (seat.lost || this.input.padValue(p,'throttle')>=press))
        if(back) {
          seat.station={key:back.key,slot:back.slot}
          seat.lost=seat.borrowed=false
          if(this.shut) this.drivers()
          this.prime(seat)
        }
      }
      this.drives[i]=!seat||seat.lost ? undefined : this.sample(seat,waiting)
    }
    this.keys.taps.clear()
    return this.drives
  }

  /** After a pause: a lost pad gives its car to a free pad or a free half of the keyboard. */
  resume() {
    // Once the round is on the table of the menu knows who has what.
    const kept=this.shut ? this.places?.stations(mostSeats) : undefined
    if(kept) this.seats.forEach((seat,i)=>{
      const station=kept[i]
      if(!seat || !station) return
      seat.sit(station)
      seat.lost=seat.borrowed=false
    })
    else for(const seat of this.seats) if(seat && !this.present(seat.station)) {
      const pad=this.pads().find(p=>this.free(p)), half=(['wasd','arrows'] as const).find(h=>this.free(h))
      if(pad) seat.station={key:pad.key,slot:pad.slot}
      else if(half) seat.station=half
      seat.borrowed=!pad && !!half
      seat.lost=!pad && !half
    }
    if(this.shut) this.drivers()
    this.keys.taps.clear()
    for(const seat of this.seats) if(seat) this.prime(seat)
    for(const pad of this.pads()) this.touch(pad)
  }

  binding(i:number,action:Action):string {
    const station=this.seats[i]?.station
    if(!station) return '—'
    if(!isHalf(station)) {
      const pad=this.pad(station)
      return pad && this.input.bindingLabel('controller',action,true,pad) || '—'
    }
    const table=halves[this.seats[i]!.half!], code=Object.keys(table).find(k=>table[k]===action)
    return code ? keyName(code) : '—'
  }

  hint(i:number):string {
    const station=this.seats[i]?.station
    if(!station) return ''
    const key=(action:Action)=>this.binding(i,action)
    const steer=isHalf(station) ? key('left')+'/'+key('right') : key('steer').replace(/ X$/,'')
    return [key('throttle')+'/'+key('brake'),steer,tr('Boost','Nitró')+' '+key('boost'),tr('Item','Hlutur')+' '+key('item')].join(' · ')
  }

  dispose() { this.keys.dispose() }

  private pads() { return this.input.devices.filter(d=>d.standard) }
  private pad(station:Station) {
    return isHalf(station) ? undefined : this.input.devices.find(d=>d.standard && d.key===station.key && d.slot===station.slot)
  }
  private free(station:Station) {
    return !this.seats.some(s=>s && (same(s.station,station) || isHalf(station) && s.station==='keyboard'))
  }
  private present(station:Station) { return isHalf(station) || !!this.pad(station) }
  private touch(pad:Pad) {
    this.down.set(pad.key+pad.slot,{gas:this.input.padValue(pad,'throttle')>=release,back:this.input.padValue(pad,'back')>=release,
      side:Math.abs(this.sideways(pad))>=release ? Math.sign(this.sideways(pad)) : 0})
  }
  /** Left and right on a pad: the stick that steers, or the cross. */
  private sideways(pad:Pad) {
    const stick=this.input.padValue(pad,'steer')
    return Math.abs(stick)>=release ? stick : this.input.padValue(pad,'right')-this.input.padValue(pad,'left')
  }

  private admit() {
    // A pad that is switched off gets up.
    for(let i=0;i<mostSeats;i++) {
      const seat=this.seats[i]
      if(seat && !this.present(seat.station)) this.leave(i)
    }
    for(const half of ['wasd','arrows'] as const) {
      let gas=0,back=0,side=0
      for(const code in halves[half]) {
        const action=halves[half][code]
        if(!this.keys.down(code) && !this.keys.taps.has(code)) continue
        if(action==='throttle') gas=1
        else if(action==='reset') back=1
        else if(action==='left') side--
        else if(action==='right') side++
      }
      this.hand(half,half,gas,back,side)
    }
    for(const pad of this.input.devices) if(pad.standard) {
      const id=pad.key+pad.slot
      if(!this.down.has(id)) this.touch(pad)
      this.hand(pad,id,this.input.padValue(pad,'throttle'),this.input.padValue(pad,'back'),this.sideways(pad))
    }
  }
  private hand(station:Station,id:string,gas:number,back:number,steer:number) {
    let was=this.down.get(id)
    if(!was) this.down.set(id,was={gas:false,back:false,side:0})
    const side=Math.abs(steer)>=(was.side ? release : press) ? Math.sign(steer) as -1|0|1 : 0, turned=side!==was.side
    was.side=side
    const presses=!was.gas && gas>=press, turns=!was.back && back>=press
    was.gas=gas>=(was.gas ? release : press)
    was.back=back>=(was.back ? release : press)
    const at=this.seats.findIndex(s=>s && (same(s.station,station) || isHalf(station) && s.station==='keyboard'))
    if(at>=0) {if(turns) this.leave(at);return}
    if(side && turned) this.looks.push({id,step:side})
    if(!presses) return
    const free=this.seats.findIndex(s=>!s)
    if(free<0) return
    const seat=this.seats[free]=new Seat(isHalf(station) ? station : {key:station.key,slot:station.slot})
    this.prime(seat)
    this.sat.push(free)
    this.shake(seat.station)
  }
  private leave(i:number) {
    this.seats[i]=undefined
    this.rose.push(i)
  }

  /** The pad in this person's hands answers: 80 ms, only that one. */
  private shake(station:Station) {
    const pad=this.pad(station)
    if(!pad || !this.input.config.rumble) return
    const native=typeof window==='undefined' ? undefined : window.sandur?.rumble
    try {
      if(pad.nativeIndex!==undefined && pad.rumble && native) native(pad.nativeIndex,{low:.45,high:.6,ms:80})
      else void pad.gamepad?.vibrationActuator?.playEffect?.('dual-rumble',{duration:80,strongMagnitude:.45,weakMagnitude:.6}).catch(()=>{})
    } catch {/* a pad without motors */}
  }

  private aimsBack(seat:Seat) {
    if(!isHalf(seat.station)) return seat.was.itemBack
    const table=halves[seat.station]
    for(const code in table) if(table[code]==='itemBack' && this.keys.down(code)) return true
    return false
  }
  private prime(seat:Seat) {
    seat.aim=undefined
    this.sample(seat,false)
    for(const a of held) seat.wait[a]=seat.was[a]
    for(const a of edges) seat.drive[a]=false
  }

  private sample(seat:Seat,waiting:boolean):SplitDrive {
    const {drive,was,station}=seat, pad=this.pad(station)
    drive.steer=drive.throttle=drive.brake=drive.clutch=0
    drive.boost=drive.handbrake=drive.reset=drive.item=drive.itemBack=drive.itemNext=drive.itemHold=drive.handbrakeTap=false
    drive.itemAuto=false
    if(waiting) return drive
    if(isHalf(station)) {
      const table=halves[station]
      for(const code in table) {
        const action=table[code], down=this.keys.down(code), tap=this.keys.taps.has(code)
        if(action==='left') drive.steer-=Number(down)
        else if(action==='right') drive.steer+=Number(down)
        // With the whole keyboard either half will do, and the one that is up takes nothing from the other.
        else if(action==='throttle'||action==='brake') drive[action]=Math.max(drive[action],Number(down))
        else if(action==='boost'||action==='handbrake') drive[action]=!!drive[action]||down
        else if(action==='item'||action==='reset'||action==='itemNext') drive[action]=!!drive[action]||tap
        if(action==='item'&&down) drive.itemHold=true
        if(action==='handbrake'&&tap) drive.handbrakeTap=true
      }
      for(const a of held) was[a]=!!drive[a]
      if(drive.item && (seat.aim??this.aimsBack(seat))) drive.itemBack=true
      seat.aim=undefined
    } else if(pad) {
      for(const a of analog) drive[a]=this.input.padValue(pad,a)
      for(const a of held) {
        const before=was[a]
        was[a]=drive[a]=this.input.padValue(pad,a)>=(before ? .35 : .55)
        if(a==='handbrake'&&was[a]&&!before) drive.handbrakeTap=true
      }
      was.itemBack=this.input.padValue(pad,'itemBack')>=(was.itemBack ? .35 : .55)
      for(const a of edges) {
        const before=was[a], on=was[a]=this.input.padValue(pad,a)>=(before ? .35 : .55)
        drive[a]=on&&!before
        if(a==='item'&&on) drive.itemHold=true
      }
      if(drive.item && was.itemBack) drive.itemBack=true
      if(!this.input.canSwitch(pad)) drive.itemAuto=true
    }
    for(const a of held) if(seat.wait[a]) {
      seat.wait[a]=!!drive[a]
      drive[a]=false
    }
    return drive
  }
}

/**
 * The tick of a car that is taken and the three knocks before the round: wood,
 * short, one pitch each. It plays on the bus every mission shares (soundKit).
 */
export class SofaSound {
  constructor(private readonly ctx:BaseAudioContext,private readonly out:AudioNode) {}
  private strike(type:OscillatorType,hz:number,long:number,loud:number) {
    const {ctx}=this, t=ctx.currentTime, o=ctx.createOscillator(), g=ctx.createGain()
    o.type=type
    o.frequency.value=hz
    g.gain.setValueAtTime(0,t)
    g.gain.linearRampToValueAtTime(loud,t+.003)
    g.gain.exponentialRampToValueAtTime(.0001,t+long)
    o.connect(g).connect(this.out)
    o.start(t);o.stop(t+long+.02)
  }
  tick() { this.strike('triangle',610,.05,.3);this.strike('sine',1540,.022,.12) }
  knock() { this.strike('triangle',176,.13,.42);this.strike('sine',88,.15,.4) }
  dispose() {}
}
