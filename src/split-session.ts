import type { Soundtrack } from './audio'
import type { DriverPair } from './finish-pair'
import type { Handicap } from './handicap'
import type { Race } from './race'
import { Motion } from './replay'
import type { RaceTape } from './show/tape'
import type { SplitControls, SplitDrive } from './split-controls'
import { SplitHud, type SeatHints } from './split-hud'
import type { SplitChoice } from './split-layout'
import { RivalCalls } from './rival-calls'
import { SplitRace } from './split-race'
import type { Stage } from './stage'
import type { Drive, Tune } from './types'

// Sample the devices once per frame. Remember a quick tap even on a 144 Hz
// display, but never repeat it across the multiple physics ticks of a slow frame.
export class SplitClock {
  private remainder=0
  private pending?:[SplitDrive,SplitDrive]
  private readonly held=[false,false]

  get handbrakes():readonly boolean[] {return this.held}

  clear() {
    this.pending=undefined
    this.remainder=0
    this.held.fill(false)
  }

  // A completed tap gets one tick. A real hold always uses the live level.
  private sample(i:number,drive:SplitDrive):Drive {
    if(drive.handbrakeTap) {
      drive.handbrakeTap=false
      // Consecutive true ticks would extend the old slide instead of hopping.
      if(!this.held[i] && !drive.handbrake && !drive.reset)drive={...drive,handbrake:true}
    }
    this.held[i]=drive.handbrake
    return drive
  }

  advance(dt:number,drives:[SplitDrive,SplitDrive],tick:(a:Drive,b:Drive)=>void) {
    const period=1/120
    for(const i of [0,1] as const) {
      const last=this.pending?.[i]
      const now=drives[i]
      if(last?.reset) now.reset=true
      if(last?.handbrakeTap) now.handbrakeTap=true
      if(last?.item) {now.item=true;now.itemBack=last.itemBack}
      if(last?.itemNext) now.itemNext=true
    }
    this.remainder+=dt
    this.pending=drives
    while(this.remainder>=period) {
      tick(this.sample(0,drives[0]),this.sample(1,drives[1]))
      this.remainder-=period
      this.pending=undefined
      for(const drive of drives) {
        drive.item=drive.itemBack=drive.reset=false
        if(drive.itemNext) drive.itemNext=false
      }
    }
    return this.remainder/period
  }
}

export class SplitSession {
  /** What both seats press, tick by tick, for the replay. */
  tape?:RaceTape
  private readonly timer=new SplitClock()
  private readonly grid:SplitRace
  private readonly top:Motion
  private readonly bottom:Motion
  private readonly hud:SplitHud
  private readonly calls:readonly RivalCalls[]
  private hints:readonly [SeatHints,SeatHints]
  /** Ticks on the tape as the first of the two came home. */
  private home?:number

  constructor(host:HTMLElement,readonly controls:SplitControls,first:Race,tune:Tune,drivers:DriverPair,handicap:Handicap=0,layout:SplitChoice='side') {
    this.grid=new SplitRace(first,tune,drivers[1].id,handicap)
    this.top=new Motion(first,true)
    this.bottom=new Motion(this.second,true)
    this.hud=new SplitHud(host,drivers,undefined,layout)
    this.calls=first.difficulty==='rookie' ? [] : [new RivalCalls(host,0,true),new RivalCalls(host,1,true)]
    this.hints=this.bindings()
  }

  get second() {return this.grid.second}
  /** Both are home, or whoever is not has long put the pad away. */
  get over() {return this.grid.done}
  private get together() {return this.grid.first.player.finished!==null && this.second.player.finished!==null}
  /** A layout chosen from the pause menu. The stage takes it too (Stage.setSplitLayout). */
  setLayout(layout:SplitChoice) {this.hud.setLayout(layout)}
  private bindings() {
    const devices=this.controls.devices
    const seat=(i:0|1):SeatHints=>({
      controller:devices[i], use:this.controls.binding(i,'item'),
      brakeKey:this.controls.binding(i,'handbrake'), rearKey:this.controls.binding(i,'itemBack'),
      boostKey:this.controls.binding(i,'boost'), switchKey:this.controls.binding(i,'itemNext'), goKey:this.controls.binding(i,'throttle'), aiming:false,
    })
    return [seat(0),seat(1)] as const
  }
  resume() {
    // Only a hold the cars already saw can continue through pause.
    this.controls.resume(this.timer.handbrakes)
    this.timer.clear()
    this.hints=this.bindings()
  }

  /** One tick for both seats. */
  readonly tick=(a:Drive,b:Drive=a)=>{
    if(this.grid.done)return
    this.top.beforeTick()
    this.bottom.beforeTick()
    this.grid.step(1/120,a,b)
    this.tape?.record(a,b)
    if(this.home===undefined && (this.grid.first.player.finished ?? this.second.player.finished)!==null)this.home=this.tape?.ticks
    // Nobody came after the first: the film of the race ends as he crosses the line.
    if(this.home && this.grid.done && !this.together)this.tape?.trim(this.home)
  }

  frame(dt:number,stage:Stage,audio:Soundtrack) {
    if(this.controls.disconnected) {
      this.timer.clear()
      return false
    }
    const {first,second}=this.grid
    const alpha=this.timer.advance(dt,this.controls.read(),this.tick)
    stage.drawSplit(this.top.view(alpha),this.bottom.view(alpha),dt)
    const [top,bottom]=this.hints
    top.aiming=this.controls.aimingBack(0)
    bottom.aiming=this.controls.aimingBack(1)
    this.hud.update(first,second,top,bottom,stage.splitFrame,this.grid.waiting)
    for(const call of this.calls) call.update(first,stage.moving,stage.splitFrame?.choice)
    // Keep the two seats and their shared item cursor stable through both finishes.
    audio.update(dt,first,true,undefined,second)
    return this.grid.done
  }

  dispose() {this.hud.dispose();for(const call of this.calls)call.dispose()}
}
