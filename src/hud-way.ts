import type { DriveHint } from './hud-powers'
import type { Race } from './race'

// Two road signs for a driver who is stuck, large and without a word: turn
// round when the machine faces the wrong way, and give it gas when it has
// stood still for a while. Both go as soon as the car does the right thing.

export type Sign='turn'|'gas'
export const signAfter={turn:.7,gas:2.6} as const

/** Which sign this driver needs, watched over time. */
export function roadSense() {
  let wrong=0, still=0, last=-1, before=-Infinity
  return ({player,time,countdown}:Pick<Race,'player'|'time'|'countdown'>):Sign|undefined=>{
    const dt=time>last ? Math.min(.1,time-last) : 0
    if(time<last || countdown>0)wrong=still=0
    // Facing back along the road, or rolling back down it.
    const back=Math.cos(player.yaw)<-.17 || dt>0 && player.distance<before-.4*dt
    last=time
    before=player.distance
    if(countdown>0 || player.finished!==null)return
    wrong=back ? wrong+dt : 0
    still=!back && player.speed<.6 && time>1 ? still+dt : 0
    return wrong>=signAfter.turn ? 'turn' : still>=signAfter.gas ? 'gas' : undefined
  }
}

const faces:Record<Sign,string>={
  turn:'<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="#fff"/><circle cx="50" cy="50" r="42" fill="#d5270c"/><path d="M33 76V45A17 17 0 0 1 67 45V56" fill="none" stroke="#fff" stroke-width="13"/><path d="M50 53H84L67 77Z" fill="#fff"/></svg>',
  gas:'<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="#fff"/><circle cx="50" cy="50" r="42" fill="#0d9d5c"/><path d="M50 18L79 50H62V80H38V50H21Z" fill="#fff"/></svg>',
}

export class WaySign {
  readonly root=document.createElement('div')
  private readonly sense=roadSense()
  private readonly key=document.createElement('kbd')
  private sign?:Sign

  constructor(private readonly binding:DriveHint|undefined, private readonly setKey:(node:HTMLElement,key:string)=>void) {
    this.root.className='hud-way'
    this.root.hidden=true
    this.root.setAttribute('role','status')
  }

  /** `keyed`: the sign of the grid still shows him which key it is. */
  update(race:Race, keyed=false) {
    const seen=this.sense(race), sign=keyed && seen==='gas' ? undefined : seen
    if(sign===this.sign)return
    this.sign=sign
    this.root.hidden=!sign
    if(!sign)return
    this.root.dataset.sign=sign
    this.root.innerHTML=faces[sign]
    if(sign==='gas') {
      this.setKey(this.key,this.binding?.('throttle') ?? '')
      this.root.append(this.key)
    }
  }
}
