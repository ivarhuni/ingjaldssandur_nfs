import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { KubbMatch, kubbTeams } from './kubb-match'
import { KubbWorld } from './kubb-world'
import { gusts } from './meadow-gusts'
import type { Drive } from './types'
import { VisitClock } from './visit-clock'
import { VisitKey, VisitPlate } from './visit-glass'

export { readKubb } from './kubb-match'
export const kubbTitle=()=>tr('Kubb Cup','Kubbmótið')
export const kubbReward=()=>tr('Wooden crown','Trékórónan')

const crown='<svg aria-hidden="true" viewBox="0 0 40 32"><path fill="currentColor" d="M3 7l9 8 8-13 8 13 9-8-4 17H7zM7 26h26v4H7z"/><path d="m20 11 3 5-3 4-3-4z" fill="#192434"/></svg>'

// Only the rival captain speaks: before the first match and after each.
export function line(m:KubbMatch) {
  if(m.phase==='intro')return tr('Jói and Aron, knock down our four blocks. Then it’s the king’s turn!',
    'Jói og Aron, fellið kubbana okkar fjóra. Svo er það kóngurinn!')
  if(m.phase!=='outro')return ''
  if(m.complete)return tr('You did it, Aron Máni! Can you fit that crown on Grandpa’s head?',
    'Þið unnuð, Aron Máni! Ætli kórónan passi á afa?')
  return m.round===0?
    tr('You got us! Gummi’s been practising all summer.', 'Þið unnuð okkur! Gummi hefur æft sig í allt sumar.'):
    tr('Off to the final, you two! Guðni is waiting.', 'Þið eruð komnir í úrslit! Guðni bíður eftir ykkur.')
}

// The glass: which game it is, three crowns to win, the captain while she
// speaks, and the one key.
export class Scoreboard {
  private readonly root=document.createElement('section')
  private readonly heading
  private readonly matches
  private readonly plate
  private readonly key
  private thrown?:KubbMatch['shot']
  private previous=''

  constructor(ctx:FieldContext) {
    const root=this.root
    root.className='kubb-hud'
    root.innerHTML=`<header class="visit-strip">${crown}<b data-title></b><span data-matches role="img"></span></header>`
    this.heading=root.querySelector<HTMLElement>('[data-title]')!
    this.matches=root.querySelector<HTMLElement>('[data-matches]')!
    this.plate=new VisitPlate(root)
    this.key=new VisitKey(root,ctx)
    ctx.hud.appendChild(root)
  }
  /** mine: the players threw this one themselves. silent: the film still flies. */
  update(m:KubbMatch,dt=0,mine=false,silent=false) {
    const act=!!m.shot?.home && m.shot!==this.thrown && mine
    this.thrown=m.shot
    this.key.frame(m.ready?dt:0,m.phase==='drive' && m.home,act,act)
    const won=m.round+Number(m.result==='win'), words=silent?'':line(m), token=[won,words].join('|')
    if(token===this.previous)return
    this.previous=token
    this.root.dataset.phase=m.phase
    this.heading.textContent=kubbTitle()
    this.matches.innerHTML=kubbTeams.map((_,i)=>'<i class="'+(i<won?'won':'')+'">'+crown+'</i>').join('')
    this.matches.setAttribute('aria-label',won+' / '+kubbTeams.length)
    if(words)this.plate.show(m.team.captain,words)
    else this.plate.hide()
  }
  dispose(){this.root.remove()}
}

export class Kubb implements FieldMode {
  readonly match:KubbMatch
  private readonly world
  private readonly hud
  private readonly clock=new VisitClock(4.4)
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
    // Stage disposes the entire field, including the family and all pieces.
  }
}
