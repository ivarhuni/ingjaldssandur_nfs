import { EASE_IN, EASE_OUT } from './flow'
import { isIcelandic } from './i18n'
import type { Race } from './race'

// The place in the race, as large as a start number on a door, and the laps
// as flags to fill. A gained place slams in from above while chevrons run up
// through it. A lost one drops out from under. The lead brings a crown.

/** What follows the figure: a dot in Icelandic, the usual letters in English. */
export function ordinal(place:number) {
  if(isIcelandic())return '.'
  const last=place%10, teen=place%100>10 && place%100<14
  return teen ? 'th' : last===1 ? 'st' : last===2 ? 'nd' : last===3 ? 'rd' : 'th'
}

const chevron=(y:number)=>`<path d="M4 ${y+20}L30 ${y}L56 ${y+20}V${y+33}L30 ${y+13}L4 ${y+33}Z"/>`
export const crown='<svg class="hud-crown" viewBox="0 0 64 44" aria-hidden="true"><path d="M6 38L2 10L19 22L32 3L45 22L62 10L58 38Z" fill="#ffc62e" stroke="#4a2400" stroke-width="3" stroke-linejoin="round"/><path d="M8 38L4.500 13L19 25L32 7V38Z" fill="#ffe88d"/><path d="M8 33H56V38H8Z" fill="#e8860b"/><circle cx="32" cy="27" r="4" fill="#ff4c25" stroke="#4a2400" stroke-width="1.500"/></svg>'

/** kind: a field of rivals, a turn-taking duel (the figure is the driver's number) or one car alone. */
export type Field='race'|'turn'|'solo'
export const fieldOf=(race:Pick<Race,'turn'|'racers'>):Field=>race.turn ? 'turn' : race.racers.length>1 ? 'race' : 'solo'

export const placeBoard=(race:Race)=>{
  const turn=fieldOf(race)==='turn'
  return `<div class="hud-place"${turn ? ` data-driver="${race.turn}"` : ''}>
          <i class="hud-burst" aria-hidden="true"></i><i class="hud-place-was" aria-hidden="true"></i>
          <span class="hud-numeral"><b data-position></b></span><span class="hud-ordinal"></span><span class="hud-of">/${turn ? 2 : race.racers.length}</span>
          <svg class="hud-shift" viewBox="0 0 60 92" aria-hidden="true" fill="currentColor">${[0,28,56].map(chevron).join('')}</svg>${crown}
        </div>
        <div class="hud-laps" aria-hidden="true">${Array.from({length:Math.min(9,race.track.laps)},()=>'<i><u></u></i>').join('')}</div>
        <div class="hud-assistive"><b data-lap></b><span>/</span>${race.track.laps}</div>`
}

/** How long a new place must hold before it is shown: at once on an open road, longer while a pack trades places. */
export const placeHold=.8, placeQuick=.2, placeCalm=4
export class HeldPlace {
  private shown=0
  private last=0
  private since=0
  private hold=placeQuick
  /** `sure`: on the grid and over the line the place is what it is. */
  read(place:number, time:number, sure:boolean) {
    if(!this.shown || sure || time<this.since) {
      this.shown=this.last=place
      this.since=time-placeCalm
      return place
    }
    if(place!==this.last) {
      this.hold=time-this.since>placeCalm ? placeQuick : placeHold
      this.last=place
      this.since=time
    }
    if(time-this.since>=this.hold)this.shown=place
    return this.shown
  }
}

/** At most one slam in this many seconds of racing: a pack that trades places never becomes a flicker. */
export const slamRest=.35

/** The figure's own part of a slam: from above and large for a gain, from below for a loss. */
export function slamFrames(gained:boolean, lead:boolean):[Keyframe[],number] {
  if(!gained)return [[{opacity:0,transform:'translateY(42%) scale(.7)'},{opacity:1,transform:'translate(-3%,0)',offset:.4},
    {opacity:1,transform:'translate(2.4%,0)',offset:.6},{opacity:1,transform:'translate(-1.2%,0)',offset:.8},{opacity:1,transform:'none'}],440]
  return lead ? [[
    {opacity:0,transform:'translate(30%,12%) scale(4) rotate(-6deg)'},
    {opacity:1,transform:'translate(5%,4%) scale(2.15) rotate(-2deg)',offset:.22},
    {opacity:1,transform:'translate(5%,4%) scale(2.25) rotate(-2deg)',offset:.62},
    {opacity:1,transform:'none'}],1400] : [[
    {opacity:0,transform:'translate(8%,-6%) scale(2.6)'},
    {opacity:1,transform:'translate(0,2%) scale(1.42)',offset:.26},
    {opacity:1,transform:'scale(1.48)',offset:.55},
    {opacity:1,transform:'none'}],620]
}

export class PlaceBoard {
  private readonly board:HTMLElement
  private readonly numeral:HTMLElement
  private readonly figure:HTMLElement
  private readonly suffix:HTMLElement
  private readonly was:HTMLElement
  private readonly shift:HTMLElement
  private readonly burst:HTMLElement
  private readonly crown:HTMLElement
  private readonly laps:HTMLElement
  private readonly pips:HTMLElement[]
  private readonly lapText:HTMLElement
  private readonly held=new HeldPlace()
  private place=0
  private slammed=-Infinity
  private lap=0
  private filled=-1
  private running:Animation[]=[]

  constructor(root:ParentNode, private readonly motion:boolean) {
    const find=(selector:string)=>root.querySelector<HTMLElement>(selector)!
    this.board=find('.hud-place')
    this.numeral=find('.hud-numeral')
    this.figure=find('[data-position]')
    this.suffix=find('.hud-ordinal')
    this.was=find('.hud-place-was')
    this.shift=find('.hud-shift')
    this.burst=find('.hud-burst')
    this.crown=find('.hud-crown')
    this.laps=find('.hud-laps')
    this.pips=Array.from(root.querySelectorAll<HTMLElement>('.hud-laps u'))
    this.lapText=find('[data-lap]')
  }

  update(race:Race) {
    const {turn,time,player,track}=race
    const place=turn || this.held.read(race.position,time,time<.56 || player.finished!==null)
    if(place!==this.place)this.change(place,time,!turn && this.place>0 && time>=.56)
    const lap=race.lap
    if(lap!==this.lap) {
      this.lap=lap
      this.filled=-1
      this.lapText.textContent=String(lap)
      this.laps.toggleAttribute('data-final',lap===track.laps && track.laps>1)
      this.pips.forEach((pip,i)=>{
        pip.parentElement!.toggleAttribute('data-now',i===lap-1)
        pip.style.transform=i<lap-1 ? 'none' : 'scaleX(0)'
      })
    }
    const share=player.finished!==null ? 1 : Math.max(0,Math.min(1,player.distance/track.length-(lap-1)))
    const filled=Math.round(share*50)/50
    const pip=this.pips[lap-1]
    if(filled!==this.filled && pip)pip.style.transform='scaleX('+(this.filled=filled)+')'
  }

  private change(place:number, time:number, live:boolean) {
    const gained=place<this.place, before=this.figure.textContent ?? ''
    this.place=place
    const text=String(place)
    this.figure.textContent=text
    // The dark edge under the figure is a copy of it (src/hud-race.css).
    this.numeral.dataset.figure=text
    this.board.toggleAttribute('data-wide',text.length>1)
    if(this.board.dataset.driver===undefined) {
      this.suffix.textContent=ordinal(place)
      this.board.dataset.medal=place<=3 ? String(place) : ''
    }
    if(!live || !this.motion || time-this.slammed<slamRest && time>=this.slammed)return
    this.slammed=time
    this.was.dataset.figure=before
    this.slam(gained,place)
  }

  // Web Animations on transform and opacity only: nothing is laid out while it plays.
  private slam(gained:boolean, place:number) {
    if(!this.numeral.animate)return
    for(const old of this.running)old.cancel()
    const lead=gained && place===1, play=(node:Element,frames:Keyframe[],duration:number,easing=EASE_OUT,delay=0)=>
      this.running.push(node.animate(frames,{duration,easing,delay,fill:'backwards'}))
    this.running=[]
    this.shift.dataset.way=gained ? 'up' : 'down'
    if(gained) {
      play(this.was,[{opacity:.85,transform:'none'},{opacity:0,transform:'translateY(62%) scale(.72)'}],240,EASE_IN)
      play(this.numeral,...slamFrames(true,lead))
      play(this.shift,[{opacity:0,transform:'translateY(70%)'},{opacity:1,transform:'translateY(8%)',offset:.35},{opacity:0,transform:'translateY(-75%)'}],lead ? 900 : 620)
      if(lead) {
        play(this.burst,[{opacity:0,transform:'scale(.3) rotate(0)'},{opacity:1,transform:'scale(1.25) rotate(24deg)',offset:.25},{opacity:0,transform:'scale(1.75) rotate(74deg)'}],1500)
        play(this.crown,[{opacity:0,transform:'translateY(-190%) rotate(-28deg) scale(1.7)'},{opacity:1,transform:'translateY(12%) rotate(4deg)',offset:.5},{opacity:1,transform:'none'}],620,EASE_OUT,620)
      }
    } else {
      play(this.was,[{opacity:.8,transform:'none'},{opacity:0,transform:'translateY(-46%) scale(.86)'}],260,EASE_IN)
      play(this.numeral,...slamFrames(false,false))
      play(this.shift,[{opacity:0,transform:'translateY(-60%)'},{opacity:.95,transform:'none',offset:.35},{opacity:0,transform:'translateY(60%)'}],560)
    }
  }
}
