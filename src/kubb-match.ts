import { write } from './party/album'
import type { Drive } from './types'
import type { StorySpeaker } from './story-book'

export const kubbTeams = [
  {farm:'Hraun', captain:'gauja', color:0xf34624},
  {farm:'Ástún', captain:'gummi', color:0xb347e6},
  {farm:'Sæból', captain:'gudni', color:0xf97017},
] as const satisfies readonly {farm:string,captain:StorySpeaker,color:number}[]

// Family rules. Four kubbs leave an open lane either side of the king.
// Fallen blocks stay down. Each team throws twice before changing ends.
// The game chooses the block, the leftmost that stands, and nobody loses.
export const lanes=[-2.16,-.84,.84,2.16]
export const king=lanes.length
export const throwsPerTurn=2
export const baseline=3.65
export const blockWidth=.36
export const batonRadius=.085
/** Where the hand that throws holds the stick, on our side. */
export const hand={x:-.6,y:.95,z:4.58} as const
/** And theirs. Their captain stands between two blocks, so that his boots and the grass round them are seen. */
export const theirHand={x:1.43,y:.95,z:-4.78} as const
/** Seconds of looking after a stick has come down, never twice the same: a held key must not knock in a beat. */
export const looks=[1.25,.95,1.55,1.1,1.4] as const
/** Seconds the fallen blocks take to stand up again before the next match. */
export const rising=.6
export const kubbKey='sandur.kubb.v1'
type StoragePort=Pick<Storage,'getItem'|'setItem'>
type KubbSave={round:number,score:number,best:number}
type KubbPhase='intro'|'drive'|'outro'|'done'
type Controls=Pick<Drive,'throttle'|'item'>&Partial<Pick<Drive,'steer'>>
export type Throw = {
  home:boolean, lane:number, x:number, z:number, fromX:number, fromZ:number,
  time:number, age:number, hit:boolean,
  /** Seconds from the landing until the next stick is there. */
  look:number
}

const pending=new WeakMap<StoragePort,KubbSave>()
function browserStore():StoragePort|undefined {
  try {return window.localStorage} catch {return undefined}
}
export const basePoints=100*king+300
const maxPoints=basePoints+50
function validScore(value:unknown,wins:number):value is number {
  return typeof value==='number' && Number.isInteger(value) && value%10===0 &&
    value>=wins*basePoints && value<=wins*maxPoints
}

export function readKubb(store=browserStore()):KubbSave {
  const data={round:0,score:0,best:0}
  if(!store)return data
  try {
    const save=pending.get(store) ?? JSON.parse(store.getItem(kubbKey)??'{}')
    if(Number.isInteger(save.round) && save.round>=0 && save.round<kubbTeams.length &&
      validScore(save.score,save.round)) {
      data.round=save.round
      data.score=save.score
    }
    if(validScore(save.best,kubbTeams.length))data.best=save.best
  } catch { /* A broken or unavailable save never prevents a game. */ }
  return data
}

export class KubbMatch {
  phase:KubbPhase='intro'
  round=0
  score=0
  best=0
  home=true
  left=throwsPerTurn
  lane=0
  readonly brekka:boolean[]=lanes.map(()=>true)
  readonly rivals:boolean[]=lanes.map(()=>true)
  shot?:Throw
  result?:'win'
  elapsed=0
  private time=0
  private rivalThrows=0
  private thrown=0
  private misses=0
  private inRow=0
  private item=false
  private pedal=false
  private pedals:readonly boolean[]=[]

  constructor(resume:boolean,private store=browserStore()) {
    const saved=readKubb(store)
    this.best=saved.best
    if(resume) {
      this.round=saved.round
      this.score=saved.score
    // Begun anew is begun anew, also for whoever leaves in the introduction.
    } else if(saved.round)this.save(0)
  }
  get team(){return kubbTeams[this.round]}
  get targets(){return this.home?this.rivals:this.brekka}
  get complete(){return this.result==='win' && this.round===kubbTeams.length-1}
  /** The last king lies: the Cup is theirs, though the lens still looks at him. */
  crowned=false
  get ready(){return this.phase==='drive' && this.home && !this.shot && this.time>=0}
  /** The blocks are up again and a stick is there to throw. */
  get armed(){return this.time>=-.3}
  get targetX(){return lanes[this.lane]??0}
  get targetZ(){return this.lane===king?0:this.home?-baseline:baseline}
  get tolerance(){return blockWidth/2+batonRadius+(this.lane===king?.05:0)}
  get offset() {
    if(this.shot)return this.shot.x-this.targetX
    // After two misses in a row the arc stands still until the block falls.
    if(this.inRow>=2)return 0
    // Longer clear windows after a miss. The opening shot of a turn is
    // square, so a child can just tap along.
    const drift=this.lane===king?.39:.4
    const ease=Math.max(.45,1-this.misses*.14)
    return drift*ease*Math.sin(Math.max(0,this.time)*(1.65+this.round*.32))
  }
  get onTarget(){return Math.abs(this.offset)<=this.tolerance}
  private save(round:number) {
    if(!this.store)return
    const save={round,score:round?this.score:0,best:this.best}
    try {
      write(this.store,kubbKey,JSON.stringify(save))
      pending.delete(this.store)
    } catch {pending.set(this.store,save)}
  }
  private aim() {
    this.time=0
    this.shot=undefined
    this.lane=this.targets.indexOf(true)
    if(this.lane===-1)this.lane=king
  }
  advance() {
    if(this.phase==='outro' && this.complete) {
      this.phase='done'
      return
    }
    if(this.phase==='drive') {
      if(this.ready)this.throw(this.offset)
      return
    }
    if(this.phase==='done')return
    const again=this.result==='win'
    if(again)this.round++
    this.result=undefined
    this.phase='drive'
    this.brekka.fill(true)
    this.rivals.fill(true)
    this.rivalThrows=this.misses=this.inRow=0
    this.home=true
    this.left=throwsPerTurn
    this.aim()
    if(again)this.time=-rising
    this.save(this.round)
  }
  private throw(offset:number) {
    const {targetX,targetZ,lane,home}=this
    this.shot={home,lane,x:targetX+offset,z:targetZ,fromX:(home?hand:theirHand).x,fromZ:(home?hand:theirHand).z,
      time:lane===king?.62:.82,age:0,hit:Math.abs(offset)<=this.tolerance,look:lane===king && this.round===kubbTeams.length-1?1:looks[this.thrown++%looks.length]}
  }
  /** The king falls. It is written down while he does, not when the lens has seen enough of him. */
  private fell() {
    this.crowned=this.round===kubbTeams.length-1
    this.score+=basePoints+Math.max(0,50-10*this.misses)
    if(this.crowned)this.best=Math.max(this.best,this.score)
    this.save(this.crowned?0:this.round+1)
  }
  private finishThrow(shot:Throw) {
    if(shot.hit && shot.lane===king) {
      this.result='win'
      this.phase='outro'
      return
    }
    if(--this.left===0) {
      this.home=!this.home
      this.left=throwsPerTurn
    }
    this.aim()
  }
  /** A film has the lens. A key that goes down meanwhile is not a throw when it is over. */
  rest() {
    this.pedal=this.item=true
    this.pedals=[true,true]
  }
  /** pedals: each seat's own, when two play. */
  update(dt:number,input:Controls,pedals?:readonly boolean[]) {
    this.elapsed+=dt
    const pedal=input.throttle>.32, item=!!input.item
    const press=(pedal&&!this.pedal)||(item&&!this.item)||!!pedals?.some((down,i)=>down&&!this.pedals[i])
    this.item=item
    this.pedal=pedal
    if(pedals)this.pedals=[...pedals]
    if(this.phase!=='drive')return
    if(this.shot) {
      const shot=this.shot, age=shot.age
      shot.age+=dt
      if(age<shot.time && shot.age>=shot.time) {
        if(shot.hit && shot.lane!==king)this.targets[shot.lane]=false
        else if(shot.hit)this.fell()
        if(shot.home) {
          if(shot.hit)this.inRow=0
          else {this.misses++;this.inRow++}
        }
      }
      if(shot.age>=shot.time+shot.look)this.finishThrow(shot)
      return
    }

    if(this.home) {
      if(this.ready) {
        // A held pedal lets go when the arc is on the block, and so does
        // the game when nobody has thrown for twenty seconds.
        if(press || this.onTarget && (pedal ? this.time>=.8 : this.time>=20))this.throw(this.offset)
      }
    } else if(this.time>.48) {
      // Neighbours have distinct rhythms and knock blocks over, but the
      // king never falls to them: nobody loses.
      const n=++this.rivalThrows
      const miss=this.lane===king ||
        (this.round===0?n%2===1:this.round===1?n%3===2:n%5===3)
      this.throw((n%2?1:-1)*(miss?.47:.09))
    }
    this.time+=dt
  }
}
