import type { ItemKind, ItemState } from './race-items'
import type { ReactionMark } from './reaction-pose'

// What one seat carries: up to three pockets, the first of them the front
// one that a press fires, and the items still running after use. RaceItems
// owns the rules; this module only keeps the two lists and their views.

export interface Pocket {
  kind:ItemKind
  // Stig: two equal items fused make II, three make III.
  level:1|2|3
  // Shots left in a multi-shot item, else 0.
  charges:number
  // 1: a caught item, which fires one flame hotter.
  hot:0|1
  // Reel seconds left.
  rolling:number
  // The cog lane it came from: -1 help, 0 mix, 1 attack.
  lane:-1|0|1
  // Stable host event id, so a guest can follow a turning pocket.
  event:number
  // Bot-only hold limits, never sent to another machine.
  drawnAt?:number
  wait:number
}

// One item still running after use. Each kind runs at most once.
export interface Running {
  kind:ItemKind
  left:number
  heat:0|1|2|3
  level:1|2|3
  // Extra stops on a fused guard and the second pulse of a triple Hvellur.
  stops?:number
  pulse?:boolean
}

export const makePocket=(kind:ItemKind):Pocket=>
  ({kind,level:1,charges:0,hot:0,rolling:0,lane:0,event:-1,wait:0})

// held, rolling and charges are the front pocket; active and activeLeft the
// newest running item. They read and write the lists, so a HUD, a scene or a
// lesson that knows one item needs no change. Clearing held spends the front
// pocket: the next one slides forward.
export class SeatItems implements ItemState {
  readonly rack:Pocket[]=[]
  readonly actives:Running[]=[]
  // Holds what is written while the list behind it is empty.
  private readonly spare={rolling:0,charges:0,left:0}
  fumble=0
  trail=false
  sog=0; sogReady=0; wake=-1
  shield=0; magnet=0; turbo=0; pad=0; slow=0; slip=0
  hit=0; immune=0; warning=0
  reaction:ReactionMark|null=null
  react=0

  get held():ItemKind|null {return this.rack.length ? this.rack[0].kind : null}
  set held(kind:ItemKind|null) {
    if(!kind)this.rack.shift()
    else if(this.rack.length)this.rack[0].kind=kind
    else {
      const pocket=makePocket(kind)
      this.rack.push(pocket)
      pocket.charges=this.spare.charges
      pocket.rolling=this.spare.rolling
      this.spare.charges=this.spare.rolling=0
    }
  }
  get rolling() {return (this.rack.length ? this.rack[0] : this.spare).rolling}
  set rolling(seconds:number) {(this.rack.length ? this.rack[0] : this.spare).rolling=seconds}
  get charges() {return (this.rack.length ? this.rack[0] : this.spare).charges}
  set charges(count:number) {(this.rack.length ? this.rack[0] : this.spare).charges=count}

  get active():ItemKind|null {return this.actives.length ? this.actives[0].kind : null}
  set active(kind:ItemKind|null) {
    if(!kind)this.actives.length=0
    else if(this.actives.length)this.actives[0].kind=kind
    else {
      this.actives.push({kind,left:this.spare.left,heat:0,level:1})
      this.spare.left=0
    }
  }
  get activeLeft() {return (this.actives.length ? this.actives[0] : this.spare).left}
  set activeLeft(seconds:number) {(this.actives.length ? this.actives[0] : this.spare).left=seconds}
}
