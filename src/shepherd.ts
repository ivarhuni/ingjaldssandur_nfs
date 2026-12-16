import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { flockSize, ShepherdPlay } from './shepherd-play'
import { shepherdPanel } from './shepherd-panel'
import { shepherdWorld } from './shepherd-world'
import type { Drive } from './types'
import './shepherd.css'

export class Shepherd implements FieldMode {
  readonly play
  private readonly draw
  private readonly hud
  private disposed=false
  get phase(){return this.play.phase}

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string) {
    this.play=new ShepherdPlay(resume)
    this.draw=shepherdWorld(ctx,this.play)
    this.hud=shepherdPanel(ctx,this.play,()=>this.advance(),confirm)
    this.draw(0)
    this.hud.update()
  }
  advance() {
    if(this.disposed||this.phase==='done')return
    this.play.advance()
    if(this.play.phase==='done') {
      this.ctx.end(tr('All nine sheep are safe in the pen.','Allar níu kindurnar komnar í réttina.'),flockSize)
    } else this.hud.update()
  }
  update(dt:number,input:Drive) {
    if(this.disposed||this.phase==='done')return
    const {play,ctx}=this
    const {safe,round,found,pulse}=play
    play.update(dt,input)
    if(play.round!==round)ctx.trick?.(2,1,0)
    else if(play.safe!==safe)ctx.chime?.(660+play.safe*44)
    else if(play.pulse>pulse)ctx.chime?.(880)
    else if(!found&&play.found)ctx.chime?.(554)
    this.draw(dt)
    this.hud.update()
  }
  dispose() {
    this.disposed=true
    this.hud.dispose()
    // Stage retires the complete field and its shared resources.
  }
}
