import type { Soundtrack } from './audio'
import type { Race } from './race'
import { Motion } from './replay'
import type { SplitControls } from './split-controls'
import { SplitHud } from './split-hud'
import { SplitRace } from './split-race'
import type { Stage } from './stage'
import type { Drive, Tune } from './types'

// Sample the devices once per frame. Remember a quick tap even on a 144 Hz
// display, but never repeat it across the multiple physics ticks of a slow frame.
export class SplitClock {
  private remainder=0
  private pending?:[Drive,Drive]

  clear() {
    this.pending=undefined
    this.remainder=0
  }

  advance(dt:number,drives:[Drive,Drive],tick:(a:Drive,b:Drive)=>void) {
    const period=1/120
    for(const i of [0,1] as const) {
      const last=this.pending?.[i]
      const now=drives[i]
      if(last?.reset) now.reset=true
      if(last?.item) {now.item=true;now.itemBack=last.itemBack}
    }
    this.remainder+=dt
    this.pending=drives
    while(this.remainder>=period) {
      tick(...drives)
      this.remainder-=period
      this.pending=undefined
      for(const drive of drives) drive.item=drive.itemBack=drive.reset=false
    }
    return this.remainder/period
  }
}

export class SplitSession {
  private readonly timer=new SplitClock()
  private readonly grid:SplitRace
  private readonly top:Motion
  private readonly bottom:Motion
  private readonly hud:SplitHud
  private devices:readonly [string,string]
  private keys:readonly [string,string]

  constructor(host:HTMLElement,readonly controls:SplitControls,first:Race,tune:Tune) {
    this.grid=new SplitRace(first,tune)
    this.top=new Motion(first,true)
    this.bottom=new Motion(this.second,true)
    this.hud=new SplitHud(host)
    this.devices=controls.devices
    this.keys=this.itemKeys()
  }

  get second() {return this.grid.second}
  private itemKeys() { return [this.controls.binding(0,'item'),this.controls.binding(1,'item')] as const }
  resume() {
    this.timer.clear()
    this.controls.resume()
    this.devices=this.controls.devices
    this.keys=this.itemKeys()
  }

  private tick=(a:Drive,b:Drive)=>{
    if(this.grid.done)return
    this.top.beforeTick()
    this.bottom.beforeTick()
    this.grid.step(1/120,a,b)
  }

  frame(dt:number,stage:Stage,audio:Soundtrack) {
    const alpha=this.timer.advance(dt,this.controls.read(),this.tick)
    const {first,second}=this.grid
    stage.drawSplit(this.top.view(alpha),this.bottom.view(alpha),dt)
    this.hud.update(first,second,this.devices,this.keys)
    // One shared engine mix. Follow the remaining driver after P1 finishes.
    audio.update(dt,first.player.finished===null?first:second)
    return this.grid.done
  }

  dispose() {this.hud.dispose()}
}
