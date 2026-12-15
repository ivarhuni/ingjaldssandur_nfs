import type { Drive } from './types'
import type { StorySpeaker } from './story-book'

export const kubbTeams = [
  {farm:'Hraun', captain:'gauja', color:0xf34624},
  {farm:'Ástún', captain:'gummi', color:0xb347e6},
  {farm:'Sæból', captain:'gudni', color:0xf97017},
] as const satisfies readonly {farm:string,captain:StorySpeaker,color:number}[]

// Family rules. Four kubbs leave an open lane either side of the king.
// Fallen blocks stay down. Each team throws twice before changing ends.
export const lanes=[-2.16,-.84,.84,2.16]
export const king=lanes.length
export const throwsPerTurn=2
export const baseline=3.65
export const blockWidth=.36
export const batonRadius=.085
export const kubbKey='sandur.kubb.v1'
type StoragePort=Pick<Storage,'getItem'|'setItem'>
type KubbSave={round:number,score:number,best:number}
type KubbPhase='intro'|'drive'|'outro'|'done'
type Controls=Pick<Drive,'steer'|'throttle'|'item'>
export type Throw = {
  home:boolean, lane:number, x:number, z:number, fromX:number, fromZ:number,
  time:number, age:number, hit:boolean
}

const pending=new WeakMap<StoragePort,KubbSave>()
function browserStore():StoragePort|undefined {
  try {return window.localStorage} catch {return undefined}
}
const basePoints=100*king+300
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
  result?:'win'|'loss'
  elapsed=0
  private time=0
  private rivalThrows=0
  private misses=0
  private attempts=0
  private steer=0
  private item=false
  private pedal=false

  constructor(resume:boolean,private store=browserStore()) {
    const saved=readKubb(store)
    this.best=saved.best
    if(resume) {
      this.round=saved.round
      this.score=saved.score
    }
  }
  get team(){return kubbTeams[this.round]}
  get targets(){return this.home?this.rivals:this.brekka}
  get complete(){return this.result==='win' && this.round===kubbTeams.length-1}
  get ready(){return this.phase==='drive' && this.home && !this.shot}
  get targetX(){return lanes[this.lane]??0}
  get targetZ(){return this.lane===king?0:this.home?-baseline:baseline}
  get tolerance(){return blockWidth/2+batonRadius+(this.lane===king?.05:0)}
  get offset() {
    if(this.shot)return this.shot.x-this.targetX
    // Progressively longer clear windows after a miss. Keep the opening
    // shot of a turn square so a child can just tap along with the cue.
    const drift=this.lane===king?.39:.4
    const ease=Math.max(.45,1-this.misses*.14-this.attempts*.22)
    return drift*ease*Math.sin(this.time*(1.65+this.round*.32))
  }
  get onTarget(){return Math.abs(this.offset)<=this.tolerance}
  private save(round:number) {
    if(!this.store)return
    const save={round,score:round?this.score:0,best:this.best}
    try {
      this.store.setItem(kubbKey,JSON.stringify(save))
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
    if(this.result==='win') {this.round++;this.attempts=0}
    if(this.result==='loss')this.attempts++
    this.result=undefined
    this.phase='drive'
    this.brekka.fill(true)
    this.rivals.fill(true)
    this.rivalThrows=this.misses=0
    this.home=true
    this.left=throwsPerTurn
    this.aim()
    this.save(this.round)
  }
  private throw(offset:number) {
    const {targetX,targetZ,lane,home}=this
    this.shot={home,lane,x:targetX+offset,z:targetZ,fromX:targetX*.78,fromZ:home?4.13:-4.13,
      time:lane===king?.62:.82,age:0,hit:Math.abs(offset)<=this.tolerance}
  }
  private finishThrow(shot:Throw) {
    if(shot.hit && shot.lane===king) {
      this.result=shot.home?'win':'loss'
      this.phase='outro'
      if(shot.home) {
        this.score+=basePoints+Math.max(0,50-10*this.misses)
        if(this.complete)this.best=Math.max(this.best,this.score)
        this.save(this.complete?0:this.round+1)
      }
      return
    }
    if(--this.left===0) {
      this.home=!this.home
      this.left=throwsPerTurn
    }
    this.aim()
  }
  update(dt:number,input:Controls) {
    this.elapsed+=dt
    const pedal=input.throttle>.32, item=!!input.item
    const press=(pedal&&!this.pedal)||(item&&!this.item)
    this.item=item
    this.pedal=pedal
    const steer=Math.abs(input.steer)>.52?Math.sign(input.steer):0
    const move=steer!==this.steer?steer:0
    this.steer=steer
    if(this.phase!=='drive')return
    if(this.shot) {
      const shot=this.shot, age=shot.age
      shot.age+=dt
      if(age<shot.time && shot.age>=shot.time) {
        if(shot.hit && shot.lane!==king)this.targets[shot.lane]=false
        if(shot.home && !shot.hit)this.misses++
      }
      if(shot.age>=shot.time+.62)this.finishThrow(shot)
      return
    }

    if(this.home) {
      if(move && this.lane!==king) {
        do {this.lane=(this.lane+move+lanes.length)%lanes.length} while(!this.targets[this.lane])
        this.time=0
      }
      if(press)this.throw(this.offset)
    } else if(this.time>.48) {
      // Neighbours have distinct rhythms. Each can win if given enough
      // turns, and each gives a new player a chance to catch up.
      const n=++this.rivalThrows
      const miss=(this.round===0?n%2===1:this.round===1?n%3===2:n%5===3) ||
        (this.attempts>0 && n%3===0)
      this.throw((n%2?1:-1)*(miss?.47:.09))
    }
    this.time+=dt
  }
}
