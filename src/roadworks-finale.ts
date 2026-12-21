import type { EventKind, Hint } from './roadworks-play'

// "Vegurinn er opinn!": about 25 seconds, always in the drive phase so
// the pedal and the horn stay live. F0 the last bump and a wave of ticks,
// F1 the roller breaks the tape, F2 Bettý crosses and the machines answer
// the horn, F3 the crane to Brekka and the rainbow, F4 the stickers.
export type FinaleBeat='F0'|'F1'|'F2'|'F3'|'F4'|'card'
export type FinaleInput={throttle:number,kvitta?:boolean}
export type FinaleEvent={kind:EventKind,value?:number,hint?:Hint,strong?:boolean}

export const tapeAt=6402, stopAt=6406
// The front of the drum, from the roller's centre.
export const drumFront=1.9
const beats={F0:1.2,F2:10,F2Quiet:8.5,F3:5,F4:3}
const rowSize=5

export class RoadworksFinale {
  beat:FinaleBeat='F0'
  t=0
  beatTime=0
  speed=0
  snapped=false
  answered=0
  all=false
  stickers=0
  ended=false
  honks=0
  readonly events:FinaleEvent[]=[]
  private hit=.12
  private slow=0
  private quiet=0
  private prompted=false
  private auto=0
  private idle=0

  constructor(public station:number,resumed=false) {
    if(resumed) {
      this.hit=0
      this.go('F1')
      this.t=beats.F0
    }
  }

  get timeScale(){return this.hit>0?.04:this.slow>0?.35:1}
  get wants():'pedal'|'horn'|'none' {
    return this.beat==='F1'?'pedal':this.beat==='F2'||this.beat==='F3'?'horn':'none'
  }

  private go(beat:FinaleBeat) {
    this.beat=beat
    this.beatTime=0
    if(beat==='F2'){this.emit('rover');this.idle=0}
    if(beat==='F3')this.emit('crane')
  }
  private emit(kind:EventKind,extra:Omit<FinaleEvent,'kind'>={}){this.events.push({kind,...extra})}

  // Confirm skips from the horn party on, and only ever ends once.
  advance() {
    if(this.beat==='F2'||this.beat==='F3')this.go('F4')
  }

  private answer() {
    if(this.answered<rowSize)this.emit('answer',{value:this.answered++})
    else {this.all=true;this.emit('all-answer')}
  }

  update(real:number,input:FinaleInput) {
    if(this.ended)return
    this.hit=Math.max(0,this.hit-real)
    this.slow=Math.max(0,this.slow-real)
    const dt=real*this.timeScale
    this.t+=real
    this.beatTime+=real
    // The horn is answered from the moment the roller stops.
    if(input.kvitta&&(this.beat==='F2'||this.beat==='F3')) {
      this.honks++
      this.idle=0
      this.answer()
    }
    switch(this.beat) {
      case 'F0':
        if(this.beatTime>=beats.F0)this.go('F1')
        return
      case 'F1': {
        const pedal=input.throttle>.1?Math.min(1,input.throttle):0
        this.quiet=pedal>0?0:this.quiet+real
        const want=Math.max(2.6*pedal,this.quiet>=4?3:0)
        const remaining=Math.max(0,stopAt-this.station)
        const top=Math.min(want,Math.sqrt(2*6.5*remaining))
        this.speed+=Math.max(-6.5*dt,Math.min(3.7*dt,top-this.speed))
        this.station=Math.min(stopAt,this.station+this.speed*dt)
        if(!this.snapped&&this.station+drumFront>=tapeAt) {
          this.snapped=true
          this.slow=.8
          this.emit('snap')
        }
        if(this.station>=stopAt-.02){this.station=stopAt;this.speed=0;this.go('F2')}
        return
      }
      case 'F2':
        if(!this.honks) {
          this.idle+=real
          if(this.idle>=2.5&&!this.prompted){this.prompted=true;this.emit('honk-prompt')}
        }
        // With no press for five seconds the machines run the roll-call.
        if(!this.honks&&this.beatTime>=5) {
          this.auto+=real
          if(this.auto>=.6){this.auto=0;if(!this.all)this.answer()}
        }
        if(this.beatTime>=beats.F2||!this.honks&&this.beatTime>=beats.F2Quiet)this.go('F3')
        return
      case 'F3':
        if(this.beatTime>=beats.F3)this.go('F4')
        return
      case 'F4':
        while(this.stickers<6&&this.beatTime>=.2+this.stickers*.3)this.emit('sticker',{value:this.stickers++})
        if(this.beatTime>=beats.F4) {
          while(this.stickers<6)this.emit('sticker',{value:this.stickers++})
          this.beat='card'
          this.ended=true
          this.emit('card')
          this.emit('end')
        }
        return
    }
  }
}
