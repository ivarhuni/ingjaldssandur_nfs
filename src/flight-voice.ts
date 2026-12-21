import type { HeliCue } from './flight-heli-cues'

// The cue director (spec heli 9): which line the flight's voice should be
// saying now. Pure: no three.js and no audio. It is stepped with the flight
// and exposes a sticky index into its cue table, which src/flight.ts hands to
// the story voice as the host index. The voice plays an index's clip once and
// leaves a clip whose id is already current alone, so a line is said once per
// index change.
//
// Rules: every step is told, then nudged at 5 s, told again at 9 s and done
// for the child at 12 s; one voice at a time (a line never cuts one with more
// than 0.4 s left, except the counts that answer taps); instructions queue
// ahead of cheers; a cheer, nudge or flavour line that cannot start within
// 1.5 s is dropped; cheers rotate and keep 8 s apart; pedal nudges alternate
// and keep 10 s apart; after 10 s of quiet the next gate always cheers.

// The flight state the director reads: FlightPlay's public fields.
export type VoiceView={
  phase:'intro'|'drive'|'outro'|'done',lineIndex:number,departed:number,target:number,
  goal:{action:string},goals:readonly {action:string}[],progress:number,canAct:boolean,queued:boolean,
  wait:number,auto:boolean,pull:number,awaiting:boolean,since:number,stay:number,height:number,outroTime:number,
}
type Pending={row:number,at:number,target:number}
export type SpokenLine={row:number,cue:HeliCue,age:number,length:number}

const cutGrace=.4,dropAfter=1.5,staleAfter=8,cheerGap=8,nudgeGap=10,quiet=10,idleAfter=3
const optional=new Set(['cheer','nudge','flavour'])

export class FlightVoice {
  index=-1
  private time=0
  private started=-Infinity
  private length=0
  private readonly queue:Pending[]=[]
  private previous?:VoiceView & {throttle:number}
  private lastCheer=-Infinity
  private lastNudge=-Infinity
  private nudges=0
  private cheers=0
  private idle=0
  // Seconds the pedal has been idle with no prompt up (the HUD's prompt returns at 3).
  get idleFor() {return this.idle}
  private asked=-1
  private ladder=0
  private airborne=false
  private outro=false
  private replay=false
  // A line said again by repeat() whose clip is the current one: the index
  // reads -1 for one step so the voice lets go, then the line starts afresh.
  private deferred=-1
  // When the director last pressed for the child (P3): the job that press
  // starts is introduced by heli-auto ("together ... now!"), not by a count.
  private autoAt=-Infinity
  // Every line started, for tests and the lane notes: [time, row].
  readonly said:[number,number][]=[]

  constructor(readonly cues:readonly HeliCue[],private readonly seconds:(id:string)=>number|undefined) {}

  get line():SpokenLine|undefined {
    if(this.index<0)return
    const age=this.time-this.started
    return age<this.length?{row:this.index,cue:this.cues[this.index],age,length:this.length}:undefined
  }
  private remaining() {return this.index<0?0:this.started+this.length-this.time}

  // Retry, a resume or a long pause: say the current step again.
  repeat() {this.replay=true}

  private find(test:(cue:HeliCue)=>boolean) {return this.cues.findIndex(test)}
  private request(row:number,target:number) {
    if(row<0 || this.queue.some(p=>p.row===row))return
    this.queue.push({row,at:this.time,target})
  }
  private start(row:number) {
    const cue=this.cues[row]
    this.index=row
    this.started=this.time
    this.length=this.seconds(cue.id)??cue.max
    this.said.push([this.time,row])
  }
  // The instruction for where the flight is: a job's prompt line, or the
  // line that opened the leg of rings it is on.
  instruction(view:VoiceView) {
    const prompt=this.find(c=>c.when.on==='prompt' && c.when.at===view.target)
    if(prompt>=0)return prompt
    return this.find(c=>!!c.legs && view.target>=c.legs[0] && view.target<=c.legs[1])
  }

  step(dt:number,view:VoiceView,throttle:number) {
    this.time+=Math.max(0,dt)
    const before=this.previous
    this.previous={...view,throttle}
    if(view.phase==='done')return
    if(view.phase==='intro') {
      const row=this.find(c=>c.when.on==='intro' && c.when.line===view.lineIndex)
      if(row>=0 && row!==this.index)this.start(row)
      return
    }
    if(view.phase==='outro') {
      const row=this.find(c=>c.when.on==='outro')
      const when=this.cues[row]?.when
      if(!this.outro && when?.on==='outro' && view.outroTime>=when.after) {
        this.outro=true
        this.queue.length=0
        this.start(row)
      }
      return
    }
    const held=this.deferred
    this.deferred=-1
    if(held>=0)this.request(held,view.target)
    this.events(view,before,throttle)
    if(this.deferred<0)this.pump(view)
  }

  private events(view:VoiceView,before:VoiceView|undefined,throttle:number) {
    const {target}=view,{cues}=this
    const row=(test:(cue:HeliCue)=>boolean)=>this.find(test)
    if(this.replay) {
      this.replay=false
      const again=this.instruction(view)
      if(again>=0) {
        this.queue.length=0
        if(again===this.index) {this.index=-1;this.deferred=again}
        else this.request(again,target)
      }
    }
    if(!before || before.phase!=='drive') {
      // The flight has just begun: from the intro, the line carries on.
      if(view.target===0)return
    }
    if(!this.airborne && view.target===0 && view.height>.3) {
      this.airborne=true
      this.request(row(c=>c.when.on==='liftoff'),target)
    }
    if(view.target>0)this.airborne=true
    const moved=!!before && before.target!==view.target
    if(moved) {
      const passed=before.target
      const done=view.goals[passed]?.action
      const own=row(c=>c.when.on==='passed' && c.when.at===passed)
      if(own>=0)this.request(own,target)
      else if(done==='ring')this.cheer(view)
      const leg=row(c=>c.when.on==='target' && c.when.at===view.target)
      if(leg>=0)this.request(leg,target)
      this.asked=-1
      this.ladder=0
    }
    // A job: its instruction as soon as it is asked for (or tapped early),
    // then the ladder while the prompt waits.
    const job=view.canAct || view.queued || view.progress>0
    const prompt=row(c=>c.when.on==='prompt' && c.when.at===view.target)
    if(job && prompt>=0 && this.asked!==view.target) {
      this.asked=view.target
      this.ladder=0
      this.request(prompt,target)
    }
    if(view.canAct && prompt>=0) {
      if(this.ladder<1 && view.wait>=5) {this.ladder=1;this.request(row(c=>c.when.on==='press'),target)}
      if(this.ladder<2 && view.wait>=9) {this.ladder=2;this.request(prompt,target)}
    }
    if(view.auto && !before?.auto) {
      this.autoAt=this.time
      this.request(row(c=>c.when.on==='auto'),target)
    }
    if(before && view.pull>before.pull && view.target===before.target)
      this.request(row(c=>c.when.on==='pull' && c.when.n===view.pull && c.when.job===view.goal.action),target)
    if(before && view.progress>0 && !before.progress)
      this.request(row(c=>c.when.on==='begin' && c.when.at===view.target),target)
    for(const [i,cue] of cues.entries()) {
      const when=cue.when
      if(when.on==='progress' && when.at===view.target && view.progress>=when.from && (before?.progress??0)<when.from)
        this.request(i,target)
      if(when.on==='since' && view.target===when.at+1 && view.since>=when.after && (before?.since??0)<when.after && !moved)
        this.request(i,target)
    }
    // The pedal let go away from any job: a friendly reminder.
    const asking=view.canAct || view.awaiting || view.progress>0 || view.stay>0 || view.queued
    this.idle=throttle<=.05 && !asking?this.idle+(this.time-(this.lastTime??this.time)):0
    this.lastTime=this.time
    if(this.idle>=idleAfter && this.time-this.lastNudge>=nudgeGap) {
      const nudges=cues.flatMap((c,i)=>c.when.on==='idle'?[i]:[])
      if(nudges.length) {
        this.lastNudge=this.time
        this.request(nudges[this.nudges++%nudges.length],target)
      }
    }
  }
  private lastTime?:number

  private cheer(view:VoiceView) {
    const forced=this.time-Math.max(this.started+this.length,-1e9)>=quiet && !view.canAct
    const waiting=this.queue.some(p=>!optional.has(this.cues[p.row].kind))
    if(!forced && (waiting || this.time-this.lastCheer<cheerGap))return
    const cheers=this.cues.flatMap((c,i)=>c.when.on==='gate'?[i]:[])
    if(!cheers.length)return
    this.lastCheer=this.time
    this.request(cheers[this.cheers++%cheers.length],view.target)
  }

  private pump(view:VoiceView) {
    const {cues}=this
    // Drop what has gone stale: optional lines after 1.5 s, a job's lines once
    // that job has started or passed, anything else after 8 s.
    for(let i=this.queue.length-1;i>=0;i--) {
      const p=this.queue[i],kind=cues[p.row].kind,age=this.time-p.at
      const stale=optional.has(kind)?age>dropAfter:
        kind==='prompt'?p.target!==view.target || view.progress>0 && cues[p.row].when.on!=='prompt':
        kind==='auto'?p.target!==view.target:age>staleAfter
      if(stale)this.queue.splice(i,1)
    }
    // Counts answer the tap at once; the director's own press has its line.
    for(let i=this.queue.length-1;i>=0;i--)
      if(cues[this.queue[i].row].kind==='count' && this.queue[i].at-this.autoAt<.1)this.queue.splice(i,1)
    const count=this.queue.findIndex(p=>cues[p.row].kind==='count')
    if(count>=0) {
      const [p]=this.queue.splice(count,1)
      if(p.row!==this.index || this.remaining()<=0)this.start(p.row)
      return
    }
    if(this.remaining()>cutGrace)return
    const order=[...this.queue.keys()].sort((a,b)=>{
      const rank=(i:number)=>optional.has(cues[this.queue[i].row].kind)?1:0
      return rank(a)-rank(b) || a-b
    })
    for(const i of order) {
      const p=this.queue[i]
      const pause=cues[p.row].pause??0
      if(pause && this.time-(this.started+this.length)<pause)continue
      this.queue.splice(i,1)
      // The same clip twice in a row would not be heard again: skip it.
      if(p.row===this.index)continue
      this.start(p.row)
      return
    }
  }
}
