import { tr } from './i18n'
import { rallyOpeningGates, wheelRange, type StoryPlay } from './story-play'

export function wheelCue(story:StoryPlay) {
  return story.wheelCaught?'pinned':story.wheelReady?'catch':undefined
}

// The paper cutout on the key cap matches the catch and each toy wheel.
const tyre=`
  <circle r="29" fill="#101927" stroke="#fff4d4" stroke-width="4"/>
  <circle r="24" fill="none" stroke="#526074" stroke-width="5" stroke-dasharray="5 4"/>
  <circle r="18" fill="#192736" stroke="#ffb119" stroke-width="5"/>
  <path d="M0-16V16M-14-8 14 8M-14 8 14-8" stroke="#effdff" stroke-width="5"/>
  <circle r="8" fill="#ffb119" stroke="#733312" stroke-width="2"/><circle r="3" fill="#fff4d4"/>`
const check=`<circle r="19" fill="#56f4eb"/><path d="m-11 0 8 8L11-8" fill="none" stroke="#061529" stroke-width="6"/>`

export function wheelBadge(pinned:boolean) {
  const label=pinned?tr('Wheel caught','Hjól gripið'):tr('Catch the wheel','Gríptu hjólið')
  return `<svg role="img" aria-label="${label}" viewBox="-32 -32 64 64">${tyre}${pinned?check:''}</svg>`
}

const curl=`<path d="M32 65C81 72 99 44 79 41S71 88 147 56l38-24-6 16 13 1-41 20C64 105 39 31 79 31S101 86 32 75Z"
  fill="#ffb119" stroke="#172339" stroke-width="3"/><path d="M32 69Q65 73 79 59M103 72Q130 74 178 45"
  fill="none" stroke="#fff8d9" stroke-width="4" stroke-dasharray="8 5"/>`
const tails=`<path d="M18 47 5 77l16-7 7 10 5-26 7 26 6-10 15 6-14-30Z"
  fill="#56f4eb" stroke="#102037" stroke-width="3"/>`

// A folded, top-down CX-30. Grey cardboard wheels keep every car rolling.
// The fifth catch snaps to the round roof rack.
const hubs=[[26,70],[101,70],[26,16],[101,16],[58,43]]
const card=`<circle r="29" fill="#89909a" stroke="#fff4d4" stroke-width="4"/>
  <circle r="19" fill="#c2c5c6" stroke="#505864" stroke-width="4" stroke-dasharray="7 3"/>`
function toy(count:number,bank:boolean) {
  const wheels=hubs.map(([x,y],i)=>{
    if(i===4 && count<5)return ''
    const flight=bank && i===count-1?`class="wheel-fit" style="--dx:${32-x}px;--dy:${33-y}px"`:''
    return `<g transform="translate(${x} ${y})"><g ${flight}><g transform="scale(.51)">${i<count?tyre:card}</g></g></g>`
  })
  return `<g class="wheel-toy" stroke-linejoin="round">
    <path fill="#ae162a" stroke="#fff6df" stroke-width="4" d="M4 24 16 15H98L119 22 125 33V54L118 65 96 71H15L4 62Z"/>
    <path fill="#f33d37" d="M10 23 105 22 119 30 119 56 105 63H10Z"/>
    <path fill="#ffb119" d="M4 34H119V40H4ZM4 44H119V48H4Z"/>
    <path fill="#a8f4fd" stroke="#162c42" stroke-width="4" d="M20 26 32 22H79L93 30V56L80 64H32L20 59Z"/>
    <path fill="#83162a" d="M33 22H79L73 29V57L79 64H33L40 57V29Z"/>
    <path fill="#ee4035" d="M39 28H74V58H39Z"/>
    <path fill="#fff4d4" d="m40 28 10 1-10 9ZM76 33l14-3-14 16ZM113 27l10 6v5l-10-1ZM113 59l10-6v-5l-10 1Z"/>
    <path stroke="#112135" stroke-width="4" d="M121 39v8M10 30v26"/>
    ${wheels.join('')}</g>`
}

export class WheelHud {
  private count?:number
  private rolling?:HTMLElement

  constructor(private readonly root:HTMLElement,private readonly motion:boolean) {
    if(motion) {
      root.dataset.motion=''
      // Hiding telemetry on pause cancels CSS animations. A settled badge
      // or a banked tyre must not fly in again on the return to the road.
      const settle=(event:AnimationEvent)=>{(event.target as SVGElement).style.animation='none'}
      root.addEventListener('animationend',settle)
      root.addEventListener('animationcancel',settle)
    }
  }

  update(story:StoryPlay) {
    const {root,count}=this
    const state=wheelCue(story)??(story.phase==='outro'?'finish':story.wheelGate || story.step===1?'toy':'')
    if(root.hidden===!!state)root.hidden=!state
    if(!state)return
    if(state!==root.dataset.state || story.wheels!==count) {
      const bank=count!==undefined && story.wheels>count
      this.count=story.wheels
      root.dataset.state=state
      const art=state==='catch'?`${curl}<g transform="translate(32 33)"><g class="wheel-roll">${tyre}</g></g>`:
        state==='pinned'?`<g class="wheel-pin">${tails}<g transform="translate(32 33)">${tyre}${check}</g></g>`:
          toy(story.wheels,bank)
      const label=state==='toy'||state==='finish'?
        `role="img" aria-label="${tr('Kolla’s toy car','Leikfangabíll Kollu')} · ${story.wheels}/5"`:'aria-hidden="true"'
      root.innerHTML=`<svg viewBox="0 0 128 86" ${label}>${art}</svg>`
      this.rolling=state==='catch' && this.motion && story.target>rallyOpeningGates?
        root.querySelector<HTMLElement>('.wheel-roll')!:undefined
    }
    // Distance freezes with the car. The first catch and the last 25 m
    // rest against the compass, with the full approach available for a tap.
    if(this.rolling) {
      const t=Math.max(0,(story.distance-25)/(wheelRange-25))
      this.rolling.style.transform=`translate(${114*t}px,${11*Math.sin(t*Math.PI)}px) rotate(${300*t}deg)`
    }
  }
}
