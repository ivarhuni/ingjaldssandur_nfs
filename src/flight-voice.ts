import type { HeliCue } from './flight-heli-cues'

// The cue director (spec heli 9): which line the flight's voice should be
// saying now. Pure: no three.js and no audio. It is stepped with the flight
// and exposes a sticky index into its cue table, which src/flight.ts hands to
// the story voice as the host index. The voice plays an index's clip once and
// leaves a clip whose id is already current alone, so a line is said once per
// index change.
//
// Rules: every step is told once; one voice at a time (a line never cuts one
// with more than 0.4 s left, except the counts that answer a pull). Nobody
// cheers and nobody nags: whoever has touched nothing for 12 s hears the
// step's own line once more, and no line is heard a third time.

// The flight state the director reads: FlightPlay's public fields.
export type VoiceView={
  phase:'intro'|'drive'|'outro'|'done',lineIndex:number,target:number,
  goal:{action:string},goals:readonly {action:string}[],progress:number,canAct:boolean,queued:boolean,
  pull:number,awaiting:boolean,since:number,stay:number,height:number,outroTime:number,
}
type Pending={row:number,at:number,target:number}
export type SpokenLine={row:number,cue:HeliCue,age:number,length:number}

const cutGrace=.4,staleAfter=8,remindAfter=12,most=2

export class FlightVoice {
  index=-1
  private time=0
  private started=-Infinity
  private length=0
  private readonly queue:Pending[]=[]
  private previous?:VoiceView
  // Seconds the pedal has been let go with no prompt up.
  private idle=0
  private asked=-1
  private airborne=false
  private outro=false
  private replay=false
  // A line said again by repeat() whose clip is the current one: the index
  // reads -1 for one step so the voice lets go, then the line starts afresh.
  private deferred=-1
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
  // The instruction for where the flight is: a job's prompt line where the
  // key does something, or the line that opened the leg it is on.
  instruction(view:VoiceView) {
    const near=view.canAct || view.queued || view.awaiting || view.progress>0
    const prompt=near?this.find(c=>c.when.on==='prompt' && c.when.at===view.target):-1
    if(prompt>=0)return prompt
    return this.find(c=>!!c.legs && view.target>=c.legs[0] && view.target<=c.legs[1])
  }

  step(dt:number,view:VoiceView,throttle:number) {
    const passed=Math.max(0,dt)
    this.time+=passed
    const before=this.previous
    this.previous={...view}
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
    this.events(view,before,throttle,passed)
    if(this.deferred<0)this.pump(view)
  }

  private events(view:VoiceView,before:VoiceView|undefined,throttle:number,dt:number) {
    const {target}=view,{cues}=this
    const row=(test:(cue:HeliCue)=>boolean)=>this.find(test)
    // The pedal let go away from any job. After a while the step is told once more.
    const asking=view.canAct || view.awaiting || view.progress>0 || view.stay>0 || view.queued
    const still=throttle<=.05 && !asking?this.idle+dt:0
    if(still>=remindAfter && this.idle<remindAfter) {
      const again=this.instruction(view)
      if(again>=0 && this.said.filter(([,said])=>said===again).length<most)this.replay=true
    }
    this.idle=still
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
      this.request(row(c=>c.when.on==='passed' && c.when.at===passed),target)
      this.request(row(c=>c.when.on==='target' && c.when.at===view.target),target)
      this.asked=-1
    }
    // A job: its instruction as soon as it is asked for (or tapped early).
    const job=view.canAct || view.queued || view.progress>0
    const prompt=row(c=>c.when.on==='prompt' && c.when.at===view.target)
    if(job && prompt>=0 && this.asked!==view.target) {
      this.asked=view.target
      this.request(prompt,target)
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
  }

  private pump(view:VoiceView) {
    const {cues}=this
    // Drop what has gone stale: a job's line once that job has started or
    // passed, anything else after 8 s.
    for(let i=this.queue.length-1;i>=0;i--) {
      const p=this.queue[i],kind=cues[p.row].kind
      const stale=kind==='prompt'?p.target!==view.target:this.time-p.at>staleAfter
      if(stale)this.queue.splice(i,1)
    }
    // Counts answer a pull at once.
    const count=this.queue.findIndex(p=>cues[p.row].kind==='count')
    if(count>=0) {
      const [p]=this.queue.splice(count,1)
      if(p.row!==this.index || this.remaining()<=0)this.start(p.row)
      return
    }
    if(this.remaining()>cutGrace)return
    for(const p of this.queue) {
      const pause=cues[p.row].pause??0
      if(pause && this.time-(this.started+this.length)<pause)continue
      this.queue.splice(this.queue.indexOf(p),1)
      // The same clip twice in a row would not be heard again: skip it.
      if(p.row!==this.index)this.start(p.row)
      return
    }
  }
}
