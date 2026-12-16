import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { king, KubbMatch, kubbTeams, throwsPerTurn } from './kubb-match'
import { KubbWorld } from './kubb-world'
import { storyCast } from './story-book'
import { storyPortrait } from './story-portraits'
import type { Drive } from './types'
import { assistive } from './hud-things'

export { readKubb } from './kubb-match'
export const kubbTitle=()=>tr('Kubb Cup','Kubbmótið')
export const kubbReward=()=>tr('Wooden crown','Trékórónan')

const crown='<svg aria-hidden="true" viewBox="0 0 40 32"><path fill="currentColor" d="M3 7l9 8 8-13 8 13 9-8-4 17H7zM7 26h26v4H7z"/><path d="m20 11 3 5-3 4-3-4z" fill="#192434"/></svg>'

function line(m:KubbMatch) {
  if(m.phase==='intro')return tr('Jói and Aron, knock down our four blocks. Then it’s the king’s turn!',
    'Jói og Aron, fellið kubbana okkar fjóra. Svo er það kóngurinn!')
  if(m.complete)return tr('You did it, Aron Máni! Can you fit that crown on Grandpa’s head?',
    'Þið unnuð, Aron Máni! Ætli kórónan passi á afa?')
  if(m.result==='loss')return tr('That king needs a nap! Shall we play again?', 'Kóngurinn þarf víst að leggja sig! Spilum við aftur?')
  if(m.result==='win')return m.round===0?
    tr('You got us! Gummi’s been practising all summer.', 'Þið unnuð okkur! Gummi hefur æft sig í allt sumar.'):
    tr('Off to the final, you two! Guðni is waiting.', 'Þið eruð komnir í úrslit! Guðni bíður eftir ykkur.')
  const hit=m.shot && m.shot.age>=m.shot.time
  if(hit && m.home && m.shot?.hit)return tr('Down it goes!', 'Þarna fór hann!')
  if(hit && m.home)return tr('So close!', 'Hársbreidd frá!')
  if(!m.home)return tr('Our turn!', 'Nú eigum við að gera!')
  if(m.lane===king)return tr('Now the king!', 'Nú er það kóngurinn!')
  return tr('Throw on blue', 'Kastaðu á bláu')
}

function standing(row:boolean[]) {
  return row.map(up=>'<i'+(up?'':' class="down"')+'></i>').join('')
}

function action(m:KubbMatch) {
  if(m.phase==='intro')return tr('Play','Spila')
  if(m.complete)return tr('Take the crown','Sækja kórónuna')
  if(m.result==='loss')return tr('Rematch','Spila aftur')
  if(m.result==='win')return tr('Next match', 'Næsti leikur')
  return tr('Throw','Kasta')
}

// Keep the team's blocks visible even when a helper controls all the throws.
// Only the rival captain speaks. Aron and Jói react on the lawn.
export class Scoreboard {
  private readonly root=document.createElement('section')
  private readonly heading
  private readonly row
  private readonly away
  private readonly round
  private readonly matches
  private readonly trophy
  private readonly button
  private readonly keys
  private readonly verb
  private readonly name
  private readonly message
  private readonly face
  private readonly captain
  private readonly remaining
  private readonly aim
  private readonly assist
  private previous=''
  private opponent=-1
  private player=''
  private aligned=false

  constructor(private readonly ctx:FieldContext,advance:()=>void,private readonly confirm:()=>string) {
    const root=this.root
    root.className='kubb-hud'
    root.innerHTML=`
      <header><small>Samkomuhúsið</small><h2>${kubbTitle()}</h2><span data-trophy>${crown}<b class="${assistive}"></b></span></header>
      <div class="kubb-board">
        <div class="kubb-home"><span></span><div><b>Brekka</b><div data-row></div></div></div>
        <div class="kubb-round"><small>${tr('Match','Leikur')}</small><span data-matches aria-hidden="true"></span><b class="${assistive}"></b></div>
        <div class="kubb-away"><span></span><div><b></b><div data-row></div></div></div>
      </div>
      <div class="kubb-play">
        <div class="kubb-chat">
          <span data-face></span>
          <div role="status" aria-atomic="true"><b data-name></b><p data-message></p></div>
        </div>
        <div class="kubb-aim">
          <div class="kubb-gauge"><i></i></div>
          <div class="kubb-hint">
            <span data-assist></span>
            <span data-left></span>
          </div>
        </div>
        <button type="button" data-act="kubb-advance"><kbd></kbd><b></b></button>
      </div>`
    const el=(s:string)=>root.querySelector<HTMLElement>(s)!
    this.heading=el('h2')
    this.row=el('.kubb-home [data-row]')
    this.away=el('.kubb-away [data-row]')
    this.round=el('.kubb-round b')
    this.matches=el('[data-matches]')
    this.trophy=el('[data-trophy]')
    this.button=root.querySelector('button')!
    this.keys=el('kbd')
    this.verb=el('button b')
    this.name=el('[data-name]')
    this.message=el('[data-message]')
    this.face=el('[data-face]')
    this.captain=el('.kubb-home span')
    this.remaining=el('[data-left]')
    this.aim=el('.kubb-gauge i')
    this.assist=el('[data-assist]')
    this.button.addEventListener('click',advance)
    ctx.hud.appendChild(root)
  }
  update(m:KubbMatch) {
    const driving=m.phase==='drive'
    const hero=this.ctx.driverHero?.()??'aron'
    if(hero!==this.player) {
      this.player=hero
      this.captain.innerHTML=storyPortrait(hero)
    }
    if(m.ready && m.onTarget && !this.aligned)this.ctx.chime?.(659)
    this.aligned=m.ready && m.onTarget
    const label=driving?Array.from(new Set([this.ctx.hint?.('throttle')??'W',this.ctx.hint?.('item')??'V'])).join(' / '):this.confirm()
    const message=line(m)
    const token=[m.phase,m.round,m.left,m.home,m.ready,m.lane,m.result,message,label,m.best].join('|')
    const {root}=this
    if(m.ready) {
      this.aim.style.left=(50+105*m.offset)+'%'
      root.style.setProperty('--zone',210*m.tolerance+'%')
      root.dataset.ready=m.onTarget?'yes':'no'
    }
    if(token===this.previous)return
    this.previous=token
    const team=m.team
    const won=m.result==='win'
    root.dataset.phase=m.phase
    root.dataset.turn=m.home?'home':'away'
    root.dataset.throw=String(m.ready)
    this.button.disabled=driving&&!m.ready
    this.keys.textContent=label
    this.verb.textContent=action(m)
    this.heading.textContent=m.complete?kubbReward():kubbTitle()
    this.round.textContent=(m.round+1)+' / '+kubbTeams.length
    // Three matches as three crowns: won ones gold, this one raised.
    this.matches.innerHTML=kubbTeams.map((_,i)=>'<i class="'+(i<m.round?'past':i===m.round?'now':'')+'">'+crown+'</i>').join('')
    this.trophy.hidden=!m.best
    this.trophy.querySelector('b')!.textContent=tr('Best','Met')+' '+m.best
    this.message.textContent=message
    this.name.textContent=driving?(m.home?tr('Your turn','Þið eigið leik'):team.farm):storyCast[team.captain].name
    if(this.opponent!==m.round) {
      this.opponent=m.round
      this.face.innerHTML=storyPortrait(team.captain)
      root.querySelector('.kubb-away span')!.innerHTML=storyPortrait(team.captain)
      root.querySelector('.kubb-away b')!.textContent=team.farm
      root.style.setProperty('--rival','#'+team.color.toString(16).padStart(6,'0'))
    }
    for(const [blocks,row,farm] of [[m.brekka,this.row,'Brekka'],[m.rivals,this.away,team.farm]] as const) {
      row.innerHTML=standing(blocks)
      row.setAttribute('role','img')
      row.setAttribute('aria-label',farm+' · '+tr('Blocks standing','Kubbar uppi')+' '+blocks.filter(Boolean).length)
    }
    this.assist.textContent=m.lane===king?tr('King','Kóngur'):tr('← →  Pick a block','← →  Velja kubb')
    // One baton per throw this turn; thrown ones fade.
    const thrown=throwsPerTurn-m.left
    this.remaining.innerHTML='<span aria-hidden="true">'+tr('Throw','Kast')+'</span><em aria-hidden="true">'+
      Array.from({length:throwsPerTurn},(_,i)=>'<i class="'+(i<thrown?'past':i===thrown?'now':'')+'"></i>').join('')+
      '</em><small class="'+assistive+'">'+tr('Throw','Kast')+' '+(thrown+1)+' / '+throwsPerTurn+'</small>'
    this.trophy.classList.toggle('earned',won && m.complete)
  }
  dispose(){this.root.remove()}
}

export class Kubb implements FieldMode {
  readonly match:KubbMatch
  private readonly world
  private readonly hud
  private ended=false
  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string) {
    this.match=new KubbMatch(resume)
    this.world=new KubbWorld(ctx)
    this.hud=new Scoreboard(ctx,()=>this.advance(),confirm)
    this.draw(0)
  }
  get phase(){return this.match.phase}
  advance() {
    if(this.ended)return
    this.match.advance()
    if(this.phase==='done') {
      this.ended=true
      const points=this.match.score
      this.ctx.end(kubbReward()+' · '+tr('Three wins for Brekka','Þrír sigrar hjá Brekku'),points)
    } else this.hud.update(this.match)
  }
  update(dt:number,input:Drive) {
    if(this.ended)return
    this.match.update(dt,input)
    this.draw(dt)
  }
  private draw(dt:number) {
    this.world.update(this.match,dt)
    this.hud.update(this.match)
  }
  dispose() {
    this.ended=true
    this.hud.dispose()
    // Stage disposes the entire field, including the family and all pieces.
  }
}
