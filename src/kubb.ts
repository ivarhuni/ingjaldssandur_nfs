import type { FieldContext, FieldMode } from './field'
import { GlassPlate, GlassStrip, PairKey } from './glass'
import { farewell } from './closing'
import { tr } from './i18n'
import { KubbMatch, kubbTeams } from './kubb-match'
import { KubbWorld } from './kubb-world'
import { gusts } from './meadow-gusts'
import { atlasPicture } from './story-atlas'
import type { Drive } from './types'
import { VisitClock } from './visit-clock'

export { readKubb } from './kubb-match'
export const kubbTitle=()=>tr('Kubb Cup','Kubbmótið')
export const kubbReward=()=>tr('Wooden crown','Trékórónan')

const crown='<svg aria-hidden="true" viewBox="0 0 40 32"><path fill="currentColor" d="M3 7l9 8 8-13 8 13 9-8-4 17H7zM7 26h26v4H7z"/><path d="m20 11 3 5-3 4-3-4z" fill="#192434"/></svg>'

export const crowned=()=>tr('You won! Does the crown fit Grandpa?','Þið unnuð! Passar kórónan á afa?')
// Only the rival captain speaks: before the first match and after each. The last word goes on over the leap.
export function line(m:KubbMatch) {
  if(m.phase==='intro')return tr('Jói and Aron, knock down our four blocks. Then it’s the king’s turn!',
    'Jói og Aron, fellið kubbana okkar fjóra. Svo er það kóngurinn!')
  if(m.phase!=='outro')return ''
  if(m.complete)return ''
  return m.round===0?
    tr('You beat us! Gummi is up next.', 'Þið unnuð okkur! Nú er það Gummi.'):
    tr('You’re in the final! Guðni is waiting.', 'Þið eruð í úrslitum! Guðni bíður.')
}

// The glass: which game it is, three crowns to win, the captain while she
// speaks, and the one key.
export class Scoreboard {
  private readonly root=document.createElement('section')
  private readonly strip
  private readonly plate
  private readonly key
  private thrown?:KubbMatch['shot']

  constructor(ctx:FieldContext) {
    const root=this.root
    root.className='kubb-hud'
    this.strip=new GlassStrip(root,{picture:atlasPicture('kubb'),title:kubbTitle(),marks:kubbTeams.map(()=>crown)})
    this.plate=new GlassPlate(root)
    this.key=new PairKey(root,ctx)
    ctx.hud.appendChild(root)
  }
  /** mine: the players threw this one themselves. silent: the film still flies. */
  update(m:KubbMatch,dt=0,mine=false,silent=false) {
    const act=!!m.shot?.home && m.shot!==this.thrown && mine
    this.thrown=m.shot
    this.key.frame(m.ready?dt:0,m.phase==='drive' && m.home,act,act)
    if(this.root.dataset.phase!==m.phase)this.root.dataset.phase=m.phase
    this.strip.steps(m.round+Number(m.result==='win'))
    // Her welcome is heard to its end when they begin to throw.
    this.plate.frame(dt)
    const words=silent?'':line(m)
    if(words)this.plate.tell(m.team.captain,words,{clip:'host-kubb-'+(m.phase==='outro'?'outro-':'')+(m.round+1)})
    else this.plate.quiet()
  }
  dispose(){this.root.remove()}
}

export class Kubb implements FieldMode {
  readonly match:KubbMatch
  private readonly world
  private readonly hud
  // Between two matches the captain has her two seconds; then the blocks stand up again.
  private readonly clock=new VisitClock(2.4)
  private ended=false
  constructor(private readonly ctx:FieldContext,resume:boolean,_confirm?:()=>string) {
    this.match=new KubbMatch(resume)
    this.world=new KubbWorld(ctx,this.match)
    this.hud=new Scoreboard(ctx)
    this.draw(0)
  }
  get phase(){return this.match.phase}
  advance() {
    if(this.ended||this.ctx.kit?.playing===false)return
    this.match.advance()
    if(this.phase==='done') {
      this.ended=true
      const {match,world,ctx:{kit}}=this, words=kubbReward()+' · '+tr('Three wins for Brekka','Þrír sigrar hjá Brekku')
      const from=world.leave()
      // The celebration takes the two of them over where they stand.
      if(kit?.party) {
        kit.still=true
        kit.win({summary:words,score:match.score,from})
      } else this.ctx.end(words,match.score)
    } else this.hud.update(this.match,0,true)
  }
  update(dt:number,input:Drive) {
    if(this.ended)return
    const {match}=this, {kit}=this.ctx
    let mine=false
    // While the lens is on its way nothing is said and nothing is thrown.
    const away=kit?.playing===false || match.phase!=='drive' && !!kit?.cuts.busy
    if(away)match.rest()
    else {
      if(this.clock.due(match.phase,dt,input)) {
        this.advance()
        if(this.phase==='done')return
      }
      match.update(dt,input,this.ctx.pedals?.())
      if(match.crowned&&!kit?.saved) {
        // The king has just gone down. That is seen until the stick lies still, and no longer.
        this.clock.ending=.1
        kit?.won(match.score)
        farewell(kit,{id:'host-kubb-outro-3',line:{speaker:match.team.captain,text:crowned()}})
      }
      mine=input.throttle>.32||!!input.item||!!this.ctx.pedals?.()?.some(Boolean)
    }
    this.draw(dt,mine,away)
  }
  private draw(dt:number,mine=false,away=false) {
    this.world.update(this.match,dt)
    this.hud.update(this.match,dt,mine,away && this.phase==='intro')
  }
  dispose() {
    this.ended=true
    gusts.uniforms.silvering.value=1
    this.hud.dispose()
    this.world.dispose()
    // Stage disposes the entire field, including the family and all pieces.
  }
}
