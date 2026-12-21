import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { flightTitle, type FlightGoal } from './flight-routes'
import { tr } from './i18n'
import { atlasPicture } from './story-atlas'
import { storyCast, type StoryLine } from './story-book'
import { storyPortrait } from './story-portraits'
import { assistive, heightPips, lightRow, nearPips, pacePips, thingRow } from './hud-things'
import { handset } from './handset'
import { heliCaption, heliSticker } from './flight-heli-cues'
import type { SpokenLine } from './flight-voice'

const art=(body:string)=>`<svg viewBox="0 0 64 64" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`
const chevrons=art('<path d="M14 13 33 32 14 51M34 13 53 32 34 51" stroke="currentColor" stroke-width="8"/>')
const crate=`<path d="M14 29H50V55H14Z" fill="#ffc229" stroke="#92541f" stroke-width="3"/>
  <path d="M18 34 46 50M18 50 46 34" stroke="#c07124" stroke-width="4"/>
  <path d="M21 30V54M43 30V54" stroke="#fff9dd" stroke-width="5"/>
  <path d="M15 30H49" stroke="#ffe99c" stroke-width="4"/>`
const runway=`<path fill="#395671" stroke="#f6f5db" stroke-width="3" d="M24 32H40L58 58H6Z"/>
  <path stroke="#f6f5db" stroke-width="4" d="M32 38V40M32 48V52"/>
  <path stroke="#ffc131" stroke-width="5" d="M9 42V43M55 42V43M17 30V31M47 30V31"/>`

// Match each in-world marker. The direction of the rope arrow distinguishes
// picking up a crate from setting it down, even without reading the caption.
export function flightSymbol(action:FlightGoal['action']) {
  switch(action) {
    case 'lift':case 'deliver':
      return art(`<path d="M32 2V10M21 29 32 13 43 29" stroke="#d3eaf6" stroke-width="3"/>
        ${crate}<g transform="${action==='lift'?'translate(5 7)':'translate(21 24) rotate(180)'}">
          <path d="M8 15V0M1 7 8 0 15 7" stroke="#ffd22b" stroke-width="5"/>
        </g>`)
    case 'mail':return art(`<g transform="rotate(-9 32 32)">
      <path fill="#fff5d8" stroke="#ffbf35" stroke-width="3" d="M6 15H58V51H6Z"/>
      <path d="M7 50 31 29 57 50" stroke="#d79e57" stroke-width="3"/>
      <path fill="#fff" stroke="#eaa454" stroke-width="3" d="M6 15 32 37 58 15Z"/>
      <circle cx="32" cy="35" r="8" fill="#ed3540"/><path d="M29 33 32 36 36 32" stroke="white" stroke-width="2.5"/>
    </g>`)
    case 'ring':return art(`<path d="M12 48A26 26 0 0 1 52 16M52 17A26 26 0 0 1 12 49" stroke="#55ffed" stroke-width="5"/>
      <path d="M19 37 32 24 45 37M19 48 32 35 45 48" stroke="white" stroke-width="5"/>`)
    case 'search':return art(`<path fill="#ffda48" d="M12 21 28 10 58 39 32 57Z"/>
      <path fill="#fff6ba" d="M20 20 26 15 53 43 42 49Z"/>
      <path fill="#b4c9d5" d="M5 10Q11 3 22 7L31 13 13 27 5 20Z"/>
      <path stroke="#fff" stroke-width="4" d="M12 27 31 13M55 30 59 29M29 55 29 60"/>`)
    case 'gust':return art(`<path stroke="#55ffed" stroke-width="5" d="M7 23H32C50 23 46 2 32 10M13 45H32C46 45 44 61 32 56"/>
      <path stroke="#fff" stroke-width="5" d="M5 34H48C64 34 60 15 49 21"/>`)
    case 'streamer':return art(`<path d="M6 21Q18 8 31 19T58 18" stroke="#ff68ac" stroke-width="7"/>
      <path d="M6 34Q18 21 31 32T58 31" stroke="#ffd22b" stroke-width="7"/>
      <path d="M6 47Q18 34 31 45T58 44" stroke="#55ffed" stroke-width="7"/>`)
    case 'takeoff':return art(runway+'<path stroke="#55ffed" stroke-width="6" d="M32 29V5M21 16 32 5 43 16"/>')
    case 'approach':case 'land':
      return art(runway+'<path stroke="#f6f5db" stroke-width="6" d="M32 5V26M21 15 32 26 43 15"/>')
    // The pad at Brekka: a painted H on a green disc, and down onto it.
    case 'touchdown':return art(`<ellipse cx="32" cy="47" rx="28" ry="14" fill="#2f8f4e" stroke="#f6f5db" stroke-width="3"/>
      <path stroke="#f6f5db" stroke-width="5" d="M22 40V54M42 40V54M22 47H42"/>
      <path stroke="#ffd22b" stroke-width="6" d="M32 3V25M21 14 32 25 43 14"/>`)
  }
}

const medal=art(`<path fill="#ffd22b" d="M32 2 41 22 63 25 47 40 51 61 32 51 13 61 17 40 1 25 23 22Z"/>
  <path fill="#fff9ce" d="M32 11 34 28 10 29 25 26Z"/>`)
const bolt=art('<path d="M35 5H55L39 27H52L19 60 26 36H11Z" fill="currentColor"/>')
const tap=art(`<path stroke="#593419" stroke-width="8" d="M20 30V18M11 23 6 17M32 17 36 10M20 9V3"/>
  <path fill="#fff9ec" stroke="#10243a" stroke-width="3.5" d="M25 55 7 42Q3 32 14 34L20 39V21Q24 12 29 21V33Q33 26 38 31Q45 27 49 35Q58 34 55 46L51 57Z"/>
  <path stroke="#10243a" stroke-width="3" d="M38 32V40M48 35V42"/><path fill="#e84131" stroke="#10243a" stroke-width="3" d="M24 54H53V62H24Z"/>`)

// The artificial horizon moves opposite the aircraft. Keep the yellow wings
// fixed in the bezel, leaving the chase camera's real horizon steady.
const horizon=art(`<defs><clipPath id="flight-glass"><circle cx="32" cy="32" r="27"/></clipPath></defs>
  <circle cx="32" cy="32" r="30" stroke="#f1f8ff" stroke-width="2" fill="#061c31"/>
  <g clip-path="url(#flight-glass)">
    <g data-horizon>
      <path fill="#178cd8" d="M-25-25H89V32H-25Z"/>
      <path fill="#98633a" d="M-25 32H89V95H-25Z"/>
      <path stroke="white" stroke-width="1.6" d="M-25 32H89M25 21H39M28 16H36M25 43H39M28 48H36"/>
    </g>
    <path stroke="#0d2036" stroke-width="5.4" d="M6 32H22L27 36H37L42 32H58"/>
    <path stroke="#ffd22b" stroke-width="2.7" d="M6 32H22L27 36H37L42 32H58"/>
    <circle cx="32" cy="31" r="2.2" fill="#ffd22b" stroke="#142333" stroke-width="1.5"/>
    <path stroke="white" stroke-width="2" d="M13 13 16 16M22 8 24 12M42 8 40 12M51 13 48 16"/>
    <path fill="white" d="M28 5H36L32 11Z"/>
  </g>`)

export function horizonTransform(pitch:number,bank:number) {
  const roll=Math.round(-bank*180/Math.PI)
  const rise=Math.round(Math.max(-23,Math.min(23,pitch*43)))
  return 'rotate('+roll+' 32 32) translate(0 '+rise+')'
}

// The two height keys, each with its arrow (a slash could be a key), or
// one stick drawn as up-and-down.
export function liftKeys(up:string,down:string) {
  if(up.endsWith('↑') && down===up.slice(0,-1)+'↓')return up.slice(0,-1)+'↕'
  return (up.endsWith('↑')?up:up+' ↑')+'  '+(down.endsWith('↓')?down:down+' ↓')
}


// Þyrlubjörgun's pictures (spec heli 12): the three parts of the rescue,
// the prompt that shows the real key with a hand, and the reward sticker.
const tyre=art(`<circle cx="32" cy="32" r="27" fill="#1d2430"/>
  ${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30} 32 32)" d="M28 4h8l-2 7h-4Z" fill="#3b4656"/>`).join('')}
  <circle cx="32" cy="32" r="16" fill="#d72027" stroke="#fff3d9" stroke-width="3"/><circle cx="32" cy="32" r="5" fill="#fff3d9"/>`)
const lamb=art(`<path d="M9 22q-6 4 2 9M55 22q6 4-2 9" stroke="#1d2430" stroke-width="7"/>
  <circle cx="32" cy="34" r="20" fill="#fffdf6"/><circle cx="20" cy="18" r="8" fill="#fffdf6"/><circle cx="32" cy="14" r="8" fill="#fffdf6"/>
  <circle cx="44" cy="18" r="8" fill="#fffdf6"/><ellipse cx="32" cy="38" rx="12" ry="14" fill="#f4d9c6"/>
  <circle cx="27" cy="34" r="2.6" fill="#1d2430"/><circle cx="37" cy="34" r="2.6" fill="#1d2430"/>
  <path d="M29 45q3 3 6 0" stroke="#1d2430" stroke-width="2.4"/>`)
const pad=art(`<ellipse cx="32" cy="40" rx="28" ry="17" fill="#2f8f4e" stroke="#f6f5db" stroke-width="3"/>
  <path stroke="#f6f5db" stroke-width="6" d="M21 30V50M43 30V50M21 40H43"/>`)
const unknown=art('<path d="M22 22q0-12 11-12t11 10q0 7-8 10-4 2-4 8M32 50v1" stroke="#ffd22b" stroke-width="8"/>')
const star=art('<path fill="#ffd22b" stroke="#7a4b00" stroke-width="2.5" d="M32 4 40 23 61 25 45 39 50 60 32 49 14 60 19 39 3 25 24 23Z"/>')
const pedal=art(`<rect x="14" y="10" width="36" height="46" rx="8" fill="#55ffed" stroke="#10243a" stroke-width="4"/>
  <path d="M22 22H42M22 32H42M22 42H42" stroke="#10243a" stroke-width="4"/>`)
const sticker=`<svg viewBox="0 0 160 160" aria-hidden="true" focusable="false">
  <circle cx="80" cy="80" r="74" fill="#fff3d9" stroke="#ffd22b" stroke-width="9"/>
  <circle cx="80" cy="80" r="62" fill="#9fdcf5"/>
  <path d="M28 70h104" stroke="#1d2430" stroke-width="5" stroke-linecap="round"/>
  <path d="M80 70v8" stroke="#1d2430" stroke-width="5"/>
  <path d="M48 96q0-20 26-20h22q20 0 22 16l18 2v8l-20 2q-4 10-22 10H66q-18 0-18-18Z" fill="#e91d2f"/>
  <path d="M52 96q2-14 22-14h8v16H52Z" fill="#cfeefc" stroke="#13285a" stroke-width="2.5"/>
  <path d="M50 104h70" stroke="#fff3d9" stroke-width="5"/>
  <path d="M62 116v6M98 116v6M54 124h54" stroke="#1d2430" stroke-width="4" stroke-linecap="round"/>
  <path d="M84 114v14" stroke="#1d2430" stroke-width="2.5"/>
  <circle cx="84" cy="138" r="11" fill="#1d2430"/><circle cx="84" cy="138" r="5" fill="#d72027"/>
  <g transform="translate(108 18) scale(.62)">${lamb.replace('<svg ','<svg width="64" height="64" ')}</g>
</svg>`

type CueState=Pick<FlightPlay,'canAct'|'progress'|'queued'> & {goal:Pick<FlightGoal,'action'>,awaiting?:boolean}
export function flightCue(play:CueState) {
  if(play.goal.action==='land')return 'land'
  // The winch waits for its next counted pull.
  if(play.awaiting)return 'press'
  if(play.progress>0)return 'busy'
  if(play.queued)return 'armed'
  return play.canAct?'press':'fly'
}

function write(node:HTMLElement,value:string) {
  if(node.textContent!==value)node.textContent=value
}

// voice: the heli's cue director. While one of its lines plays in flight,
// the radio card (portrait, walkie-talkie, caption) shows for the clip's length.
export function flightPanel(ctx:FieldContext,play:FlightPlay,confirm:()=>string,advance:()=>void,voice?:{readonly line?:SpokenLine,readonly idleFor?:number}) {
  const root=document.createElement('div')
  root.className='story-hud flight-hud'+(ctx.motion===false?'':' flight-motion')
  root.dataset.kind=play.id
  const heli=play.id==='heli'
  root.innerHTML=`
    <div class="flight-task" role="status" aria-atomic="true">
      <div class="flight-badge">${atlasPicture(play.id)}</div>
      <div><small>${flightTitle(play.id)}</small><b></b>
        <div class="flight-jobs" role="progressbar" aria-label="${tr('Tasks completed','Verkefnum lokið')}" aria-valuemax="${play.total}"></div>
      </div>
    </div>
    <div class="story-compass">
      <span data-pointer role="img">${art('<path d="M32 5 57 54 32 41 7 54Z" fill="white" stroke="#0b243c" stroke-width="6"/>')}</span>
      <span data-near aria-hidden="true">${thingRow(0,5,'')}</span>
      <b data-distance class="${assistive}"></b>
    </div>
    <div class="flight-score" role="group" aria-label="${tr('Score','Stig')}">${medal}<b class="${assistive}"></b><span></span></div>
    <div class="story-voice">
      <div data-face></div>
      <div class="story-words" role="status" aria-atomic="true">
        <b data-name></b><span data-role></span><p data-words></p>
      </div>
      <button data-act="flight-advance"><kbd></kbd><span></span>${chevrons}</button>
    </div>
    <div class="flight-dials">
      ${horizon}
      <div class="flight-readings">
        <div>${tr('Height','Hæð')} <em data-high aria-hidden="true">${thingRow(0,5,'')}</em><small class="${assistive}"><b data-height></b> m</small></div>
        <div>${tr('Speed','Hraði')} <em data-pace aria-hidden="true">${thingRow(0,5,'')}</em><small class="${assistive}"><b data-speed></b> km/h</small></div>
      </div>
    </div>
    <div class="story-instruments">
      <div class="story-command" role="status" aria-atomic="true"><kbd></kbd><b></b>${tap}<i></i></div>
      <div class="flight-keys">
        <span data-reset></span><span data-lift></span><span data-boost-key></span>${bolt}<i><em></em></i>
      </div>
    </div>`+(heli?`
    <div class="flight-slots" aria-hidden="true">
      <span data-slot="wheel">${tyre}<i>${star}</i></span>
      <span data-slot="lamb"><b>${lamb}</b><em>${unknown}</em><i>${star}</i></span>
      <span data-slot="pad">${pad}<i>${star}</i></span>
    </div>
    <div class="flight-prompt" aria-hidden="true">
      <span data-picture></span><kbd></kbd><span class="flight-hand">${tap}</span>
      <span data-pips><i></i><i></i><i></i></span>
    </div>
    <div class="flight-reward" aria-hidden="true">
      <div class="flight-sticker">${sticker}</div>
      <div class="flight-stars"><i>${star}</i><i>${star}</i><i>${star}</i></div>
      <b>${heliSticker()}</b>
      <span class="flight-reward-slot"></span>
    </div>`:'')
  const pick=(selector:string)=>root.querySelector<HTMLElement>(selector)!
  const ui={
    badge:pick('.flight-badge'),place:pick('.flight-task small'),task:pick('.flight-task b'),jobs:pick('.flight-jobs'),
    arrow:pick('[data-pointer]'),distance:pick('[data-distance]'),near:pick('[data-near]'),high:pick('[data-high]'),pace:pick('[data-pace]'),
    score:pick('.flight-score b'),award:pick('.flight-score span'),sky:pick('[data-horizon]'),
    face:pick('[data-face]'),name:pick('[data-name]'),role:pick('[data-role]'),dialogue:pick('[data-words]'),
    confirm:pick('button kbd'),next:pick('button span'),key:pick('.story-command kbd'),
    action:pick('.story-command b'),fill:pick('.story-command i'),speed:pick('[data-speed]'),
    height:pick('[data-height]'),reset:pick('[data-reset]'),lift:pick('[data-lift]'),boost:pick('[data-boost-key]'),charge:pick('.flight-keys em'),
  }
  pick('button').onclick=advance
  ctx.hud.appendChild(root)
  let line:StoryLine|undefined, lastTarget=-1, lastJobs=-1, angle=Infinity
  let lastFill=-1,lastCharge=-1,lastSky='',near=-1,high=-1,pace=-1,spoken=-1
  // The rescue's slots fill at the two drops and the landing; the lamb's
  // slot shows a question mark until Árelía's call. The prompt pictures the
  // job with the player's own key (the helper's in two-player) and a hand.
  const drops=play.goals.flatMap((g,i)=>g.action==='deliver'?[i]:[])
  let slots='',prompted='',since=0,lastTime=performance.now()
  const prompt=(job:string,picture:string)=>{
    if(job===prompted)return
    prompted=job
    root.dataset.prompt=job==='fly'?'hold':job==='auto'?'auto':job?'press':'none'
    pick('.flight-prompt [data-picture]').innerHTML=picture
  }
  function rescue() {
    const done=[play.target>drops[0],play.target>drops[1],play.phase==='outro'||play.landed&&play.phase!=='drive']
    const called=play.target>drops[0]+1||play.target===drops[0]+1&&play.since>=2.5
    const state=done.map(Number).join('')+(called?'c':'')
    if(state!==slots) {
      slots=state
      root.querySelectorAll<HTMLElement>('[data-slot]').forEach((slot,i)=>slot.toggleAttribute('data-done',done[i]))
      root.toggleAttribute('data-called',called)
    }
    const reward=play.phase==='outro'&&play.outroTime>=4
    if(root.hasAttribute('data-reward')!==reward)root.toggleAttribute('data-reward',reward)
    if(play.phase==='outro'){prompt('','');return}
    // The intro shows the pedal held; in flight the job's picture while a tap
    // is wanted, and the hand pressing for him when the game does it (auto).
    const cue=play.phase==='intro'?'fly':flightCue(play)
    const job=cue==='press'?play.goal.action:cue==='fly'?'fly':
      play.auto&&play.progress<.3?'auto':''
    const now=performance.now()
    since=job===prompted?since+Math.min(.1,(now-lastTime)/1000):0
    lastTime=now
    if((voice?.idleFor??0)>=3)since=0
    prompt(job,job==='fly'?pedal:job?flightSymbol(play.goal.action):'')
    write(pick('.flight-prompt kbd'),job==='fly'?ctx.hint?.('throttle')??'W':ctx.hint?.('item')??'V')
    const swell=job!=='fly'&&!!job&&play.wait>=5
    if(root.hasAttribute('data-swell')!==swell)root.toggleAttribute('data-swell',swell)
    const corner=play.phase==='drive'&&job==='fly'&&since>6
    if(root.hasAttribute('data-corner')!==corner)root.toggleAttribute('data-corner',corner)
    const pips=play.goal.action==='lift'?play.progress>0||play.awaiting?play.pull:0:-1
    if(root.dataset.pips!==String(pips))root.dataset.pips=String(pips)
  }
  return {
    update() {
      const {phase}=play
      if(root.dataset.phase!==phase) {
        root.dataset.phase=phase
        root.removeAttribute('data-radio')
        spoken=-1
        if(phase==='outro') {
          ui.badge.innerHTML=atlasPicture(play.id)
          write(ui.place,flightTitle(play.id))
        }
      }
      if(phase==='done')return
      if(heli)rescue()
      if(phase!=='drive') {
        if(line!==play.line) {
          line=play.line
          const who=storyCast[line.speaker]
          ui.face.innerHTML=storyPortrait(line.speaker)
          ui.name.textContent=who.name
          ui.role.textContent=who.role
          ui.dialogue.textContent=line.text
        }
        write(ui.confirm,confirm())
        write(ui.next,play.lineIndex+1<play.lineCount?tr('Next','Áfram'):
          phase==='intro'?tr('Take off!','Á loft!'):tr('Finish','Ljúka'))
        return
      }
      const said=voice?.line,row=said?said.row:-1
      if(spoken!==row) {
        spoken=row
        line=undefined
        root.toggleAttribute('data-radio',!!said)
        if(said) {
          const {cue}=said,who=storyCast[cue.speaker]
          ui.face.innerHTML=storyPortrait(cue.speaker)+handset(cue.radio)
          ui.name.textContent=who.name
          ui.role.textContent=who.role
          ui.dialogue.textContent=heliCaption(cue)
        }
      }
      const {goal}=play
      if(lastTarget!==play.target) {
        lastTarget=play.target
        root.dataset.job=goal.action
        ui.badge.innerHTML=flightSymbol(goal.action)
        write(ui.task,play.label)
        write(ui.place,goal.place)
      }
      if(lastJobs!==play.jobs) {
        lastJobs=play.jobs
        ui.jobs.setAttribute('aria-valuenow',String(play.jobs))
        ui.jobs.innerHTML=Array.from({length:play.total},(_,i)=>
          '<i'+(i<play.jobs?' class="lit"':'')+'></i>').join('')+
          '<span class="'+assistive+'">'+play.jobs+' / '+play.total+'</span>'
      }
      const cue=flightCue(play)
      if(root.dataset.command!==cue)root.dataset.command=cue
      const hover=play.inRange && play.interact
      if(root.hasAttribute('data-hover')!==hover)root.toggleAttribute('data-hover',hover)
      if(root.hasAttribute('data-signal')!==(play.signal>0))root.toggleAttribute('data-signal',play.signal>0)
      const degrees=Math.round(play.bearing*180/Math.PI)
      if(angle!==degrees) {
        angle=degrees
        ui.arrow.style.transform='rotate('+degrees+'deg)'
        ui.arrow.setAttribute('aria-label',Math.abs(degrees)>155?tr('Turn around','Snúðu við'):
          degrees>15?tr('Right','Til hægri'):degrees< -15?tr('Left','Til vinstri'):tr('Ahead','Beint áfram'))
      }
      write(ui.distance,Math.max(0,Math.round(play.distance))+' m')
      near=lightRow(ui.near,nearPips(play.distance),near)
      write(ui.score,String(play.score))
      write(ui.award,play.spark>0?(play.precise?tr('Bullseye!','Beint í gegn!'):'✓'):'')
      if(root.hasAttribute('data-spark')!==(play.spark>0))root.toggleAttribute('data-spark',play.spark>0)
      const sky=horizonTransform(play.pitch,play.bank)
      if(lastSky!==sky) {ui.sky.setAttribute('transform',sky);lastSky=sky}
      write(ui.height,String(Math.max(0,Math.round(play.height))))
      write(ui.speed,String(Math.round(Math.abs(play.speed)*3.6)))
      high=lightRow(ui.high,heightPips(play.height),high)
      pace=lightRow(ui.pace,pacePips(play.speed,45),pace)
      write(ui.reset,(ctx.hint?.('reset')??'R')+tr('  Horn','  Flauta'))
      write(ui.lift,liftKeys(ctx.hint?.('shiftUp')??'E',ctx.hint?.('shiftDown')??'Q')+tr('  Height','  Hæð'))
      // A hand on the height: the pilot's own, not guidance's (P12).
      const hand=play.hand>0
      if(root.hasAttribute('data-hand')!==hand)root.toggleAttribute('data-hand',hand)
      write(ui.boost,(ctx.hint?.('boost')??'Shift')+tr('  Boost','  Nitró'))
      write(ui.key,cue==='busy'||cue==='land'?'✓':cue==='press'?ctx.hint?.('item')??'V':ctx.hint?.('throttle')??'W')
      write(ui.action,cue==='land'?tr('Landing automatically','Sjálfvirk lending'):
        cue==='busy'?tr('Got it!','Komið!'):cue==='press'?tr('Tap once','Ýttu einu sinni'):
        cue==='armed'?tr('Ready! Hold to fly','Tilbúið! Haltu inni'):tr('Hold to fly','Haltu inni til að fljúga'))
      const fill=Math.round(play.progress*100)
      if(lastFill!==fill) {lastFill=fill;ui.fill.style.transform='scaleX('+fill/100+')'}
      const charge=Math.round(play.boost*100)
      if(lastCharge!==charge) {lastCharge=charge;ui.charge.style.transform='scaleX('+charge/100+')'}
    },
    dispose() {root.remove()},
  }
}
