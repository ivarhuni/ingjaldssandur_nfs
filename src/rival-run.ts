import { makeTune } from './cars'
import { cupName, raceOrder, rank } from './cup'
import { worldLight } from './cutscene'
import { driftVenues } from './drift-run'
import { ladder, rivalCar, storyGrid, type Ladder, type Rung } from './kappalisti'
import { LapGhost } from './lap-ghost'
import { descentTarget, localGridSize, Race } from './race'
import { road624 } from './road-624'
import type { StoryHero } from './story-controls'
import { racingTracks } from './tracks'

export const fjaran=driftVenues.find(v=>v.track.id==='saebol')!
const circuit=(n:Rung,round=0)=>racingTracks.find(t=>t.id===ladder[n].tracks[round])!
export const rivalCourse=(n:Rung)=>n===1?road624.title:n===2?cupName:n===5?fjaran.name:circuit(n).title

// A local story duel has the normal race rules. Its Cup has the same points
// and countback but never competes with the resumable family Cup for a save.
export class RivalRun {
  readonly car=rivalCar('aron')
  readonly tune=makeTune(this.car)
  readonly grid
  private readonly orders:number[][]=[]
  constructor(readonly rung:Rung,marks?:Ladder) {
    this.grid=storyGrid(rung,marks)
  }
  get round(){return this.orders.length}
  get track(){
    if(this.rung===1)return road624
    if(this.rung===5)return fjaran.track
    const t=circuit(this.rung,this.round)
    return this.rung===8?{...t,laps:2}:t
  }
  /** Metres one sees in the fog of the pass. Kristján's lamp is seen before he is. */
  get fog() {return this.rung===4?165:undefined}
  get sky() {return worldLight({light:ladder[this.rung].light[this.round],winter:this.rung===3})}

  race(hero:StoryHero) {
    if(this.rung===5)throw new RangeError('The beach uses Drift')
    const race=new Race(this.track,this.car,this.tune,false,'rookie',0,true,
      this.rung===1?undefined:this.grid,undefined,false,localGridSize,hero)
    // A gift from the farm or beach. The ordinary draw, auto-fire and
    // cooldown rules take over as soon as the first item leaves the pocket.
    if(this.rung===7)race.items.player.held='balebomb'
    if(this.rung===6)race.items.player.held='wave'
    return race
  }
  // Only score when the human has crossed the line. A retry of round two
  // keeps the results of round one. Unfinished bots rank by road distance.
  crossed(race:Race):'next'|'tick'|'gold' {
    if(race.player.finished===null || race.track.id!==this.track.id)throw new RangeError('No finish on this course')
    if(this.rung===1)return race.player.finished<=descentTarget(race.difficulty)?'gold':'tick'
    const order=raceOrder(race.racers).map(({seat})=>seat)
    if(this.rung!==2)return order[0]===0?'gold':'tick'
    if(this.round<2) {
      this.orders.push(order)
      return 'next'
    }
    return rank([this.car,...this.grid],[...this.orders,order])[0].player?'gold':'tick'
  }
}

// A pace car on the board's Road 624 replay. Record a real pedal-only line
// with the existing assist, then scale its clock to the Rookie stage target.
// The final chapter supplies its own run and the bridge greeting.
let reference:LapGhost|undefined
export function chalkGhost() {
  if(reference)return reference
  const car=rivalCar('aron')
  const trial=new Race(road624,car,makeTune(car),false,'rookie',0,true)
  const drive={throttle:1,brake:0,steer:0,clutch:0,handbrake:false,boost:false,shiftUp:false,shiftDown:false,reset:false}
  const rows=[]
  for(let i=0;i<120*600 && trial.player.finished===null;i++) {
    trial.step(1/120,drive)
    if(trial.time>0 && (i%12===0 || trial.player.finished!==null))rows.push({p:{...trial.player},t:trial.time})
  }
  if(!trial.player.finished)return
  const ghost=new LapGhost(road624), rate=descentTarget('rookie')/trial.player.finished
  for(const {p,t} of rows)ghost.recordFrame(p,t*rate,p.distance,p.finished!==null)
  return reference=ghost
}
