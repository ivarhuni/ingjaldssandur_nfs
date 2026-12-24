import { tr } from './i18n'

// The round instrument at the driver's right hand: the speed as one huge
// number, the nitro as the outer ring of light and the engine as a fine ring
// of segments inside it. The digits stand in fixed columns on a layer of
// their own, and the rings step, so a frame repaints next to nothing.

const middle=130
/** Degrees from the top, clockwise. The gap at the foot holds the gear. */
export const ringSweep=134
const point=(turn:number,radius:number)=>{
  const angle=turn*Math.PI/180
  return (middle+radius*Math.sin(angle)).toFixed(2)+' '+(middle-radius*Math.cos(angle)).toFixed(2)
}
const arc=(radius:number,from:number,to:number)=>
  'M'+point(from,radius)+'A'+radius+' '+radius+' 0 '+Number(to-from>180)+' 1 '+point(to,radius)
export const redline=7200
const segments=36, hot=6400/redline
const across=(share:number)=>-ringSweep+2*ringSweep*share

const bolt='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="hud-bolt" d="M14.500 1.500L4 13.500H10.500L8.500 22.500L20 9.500H13Z" fill="currentColor"/><path class="hud-hold" d="M5 4H10V20H5ZM14 4H19V20H14Z" fill="currentColor"/></svg>'
const pedal='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6H17Q19 6 19.300 8L20.500 17Q20.800 20 18 20H6Q3.200 20 3.500 17L4.700 8Q5 6 7 6Z" fill="currentColor"/><path d="M8.500 9.500L8 16.500M12 9.500V16.500M15.500 9.500L16 16.500" stroke="var(--hud-ink)" stroke-width="1.900" stroke-linecap="round"/></svg>'

export const dial=(assisted:boolean)=>`<div class="hud-dial">
  <i class="hud-dial-light" aria-hidden="true"></i>
  <svg class="hud-rings" viewBox="0 0 260 260" fill="none">
    <path d="${arc(114,-ringSweep,ringSweep)}" stroke="#a7d8ea" stroke-opacity=".17" stroke-width="17"/>
    <path data-bottle role="meter" aria-label="${tr('Nitrous','Nitró')}" aria-valuemin="0" aria-valuemax="100"
      d="${arc(114,-ringSweep,ringSweep)}" pathLength="120" stroke-dasharray="0 120" stroke-width="17"/>
    <path data-earned stroke="#fff" stroke-width="17"/>
    <path d="${[.25,.5,.75].map(share=>'M'+point(across(share),105)+'L'+point(across(share),123)).join('')}" stroke="var(--hud-ink)" stroke-width="3"/>
    <g class="hud-rpm" stroke-width="7">
      <path d="${arc(95,-ringSweep,across(hot))}" stroke="#d6ecf7" stroke-opacity=".2"/>
      <path d="${arc(95,across(hot),ringSweep)}" stroke="var(--hud-hot)" stroke-opacity=".5"/>
      <path data-revs d="${arc(95,-ringSweep,ringSweep)}" pathLength="${segments}" stroke-dasharray="0 ${segments}"/>
      <path d="${Array.from({length:segments-1},(_,i)=>'M'+point(across((i+1)/segments),90)+'L'+point(across((i+1)/segments),100)).join('')}"
        stroke="var(--hud-ink)" stroke-width="2.4"/>
    </g>
  </svg>
  <span class="hud-speed" data-speed><b></b><b></b><b></b></span>
  <span class="hud-unit" aria-hidden="true">km/h</span>
  <span class="hud-gear hud-plate"><b data-gear></b><small data-mode></small></span>
  <span class="hud-fuel">${bolt}<span class="hud-boost" data-boost></span></span>
  ${assisted ? `<span class="hud-pedal" data-assist role="img" aria-label="${tr('Assist','Hjálp')}">${pedal}</span>` : ''}
</div>`

export class Dial {
  private readonly digits:HTMLElement[]
  private readonly bottle:Element
  private readonly revs:Element
  private readonly earned:Element
  private shown=''
  private charge=-1
  private lit=-1

  constructor(root:ParentNode) {
    this.digits=Array.from(root.querySelectorAll<HTMLElement>('[data-speed] b'))
    this.bottle=root.querySelector('[data-bottle]')!
    this.revs=root.querySelector('[data-revs]')!
    this.earned=root.querySelector('[data-earned]')!
  }

  speed(kmh:number) {
    const value=String(Math.max(0,Math.round(kmh)))
    if(value===this.shown)return
    this.shown=value
    // One and two figures stand in the middle, three fill the width.
    this.digits.forEach((digit,i)=>{
      const figure=value[i] ?? ''
      if(digit.textContent!==figure)digit.textContent=figure
    })
  }

  engine(rpm:number) {
    const lit=Math.min(segments,Math.max(0,Math.round(segments*rpm/redline)))
    if(lit!==this.lit)this.revs.setAttribute('stroke-dasharray',(this.lit=lit)+' '+segments)
  }

  nitro(share:number) {
    const charge=Math.round(120*share)
    if(charge===this.charge)return
    this.charge=charge
    this.bottle.setAttribute('stroke-dasharray',charge+' 120')
    this.bottle.setAttribute('aria-valuenow',String(Math.round(share*100)))
  }

  /** The stretch of the ring a slide has just filled. */
  gain(from:number, to:number) {
    this.earned.setAttribute('d',arc(114,across(from),across(Math.max(to,from+.004))))
  }
}
