import { StyleHud } from './hud-style'
import { tr } from './i18n'
import { driftAction, driftSparks } from './hud-drift-art'
import { heatFlames, impactIcon, lanes, powerIcon, prizeCard, prizeFrame, prizeReel, revealStrip, showReel, stampRays, usedMark, type Slot } from './hud-item-art'
import { laneOfPocket, pickupOf, PocketRow } from './hud-pockets'
import { revealTime } from './item-reveal'
import { hitNotices } from './item-core'
import type { Camera } from 'three'
import { hasTallCab } from './cars'
import { driftOnHold, turboSeconds } from './circuit-drift'
import type { HopCue } from './pad-hop'
import { tagsHops } from './hop-beat'
import type { Race } from './race'
import type { TrackFrame } from './types'
import { activeFraction, shotItem } from './item-behaviours'
import type { Pocket } from './item-rack'
import { AnswerSign, answerTo } from './hud-answer'
import { canAimBack, closestThreat, defensive, latestSave, legacyTier, recentGuard, itemHint, itemName, itemTime, type ItemEvent, type ItemKind, type ItemShot, type ItemState, type RaceItems } from './race-items'

export { powerIcon } from './hud-item-art'

// The rear modifier has a remappable label and a separate live pressed state.
export type DriveHint = (action:'item'|'itemBack'|'itemNext'|'aimingBack'|'handbrake'|'throttle'|'boost')=>string
type Meter = HopCue | 'hold' | 'charging' | 'steering' | 'accelerate' | 'recover' | 'release' | 'straighten' | 'banked' | 'boost' | 'catch'
type Effect = 'warning' | 'block' | 'assist' | 'hit' | 'slip' | 'mud' | 'grass' | 'turbo' | 'pad' | 'shield' | 'magnet'

const laneIcon='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#5de8ee" d="M4 42l20-14 20 14V31L24 17 4 31zm0-19L24 9l20 14V12L24 0 4 12z"/></svg>'
const radar='<svg class="hud-threat-wave" viewBox="0 0 68 26" aria-hidden="true"><path d="M9 3C21 18 47 18 59 3M3 9C18 28 50 28 65 9" fill="none" stroke="currentColor" stroke-width="4.5"/></svg>'
const bearing='<i class="hud-threat-bearing"><svg viewBox="0 0 28 20"><path d="M1 13L14 2L27 13V19L14 11L1 19Z" fill="#fff6a9" stroke="#812300" stroke-width="2"/></svg></i>'
const dodge='<svg class="hud-dodge" viewBox="0 0 62 28"><rect x="1" y="1" width="60" height="26" rx="12" fill="#021429" stroke="#7defff" stroke-width="2"/><path d="M47 14H16M25 6L15 14L25 22" stroke="white" stroke-width="5" fill="none" stroke-linejoin="round"/></svg>'
const recovery='<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#241945" stroke="#50426e" stroke-width="5"/><circle class="hud-immunity-time" cx="20" cy="20" r="16" fill="none" stroke="#ffdd78" stroke-width="5" pathLength="100" transform="rotate(-90 20 20)"/><path d="M14 11H26V15L21 20L26 25V29H14V25L19 20L14 15Z" fill="#fff3d1"/></svg>'
const timers=['turbo','pad','magnet','shield'] as const

function prizeWindow(slot:Slot, strip:readonly ItemKind[], traded?:ItemKind, stamped=false, legacyDeck=false, level=1) {
  if(slot==='cog')return lanes
  const previous=traded ? `<span class="hud-trade-old">${powerIcon(traded,legacyDeck)}
    <svg class="hud-trade-arrows" viewBox="0 0 28 30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4">
      <path d="M2 9h22l-7-7m9 19H4l7 7"/>
    </svg></span>` : ''
  return prizeFrame + (stamped ? stampRays : '') +
    `<span class="hud-prize">${slot==='rolling' ? prizeReel(strip,legacyDeck) : prizeCard(slot,level,legacyDeck)}</span>` + previous
}

// The reel for the front pocket's own pickup, ending on the drawn prize. A
// later pickup may already be rolling in the pocket behind it.
export function pickupReel(items:Pick<RaceItems,'events'|'playerIndex'|'availableKinds'|'player'>) {
  const held=items.player.held
  return held ? revealStrip(pickupOf(items,items.player.rack[0]),items.availableKinds,held) : []
}

// The reveal's place on its 1.5 s timeline, from the shared rolling timer.
// A slam shortens the timer, so the strip jumps straight to its settle.
export const revealElapsed = (state:Pick<ItemState,'rolling'>) => revealTime-state.rolling
// The tier tell starts in the last 0.4 s of the reel.
export function revealTier(state:Pick<ItemState,'rolling'|'held'>) {
  return state.held && state.rolling>0 && state.rolling<=.4 ? legacyTier(state.held) : ''
}

// A queued press may spend the prize on the same tick it is revealed.
// Confirm it from the local use event, never from a disappearance or a trade.
export function recentUse({events,playerIndex}:Pick<RaceItems,'events'|'playerIndex'>) {
  for(let i=events.length-1;i>=0;i--) {
    const event=events[i]
    if(event.age>=.54)return
    if(event.racer!==playerIndex)continue
    if(event.kind==='pickup')return
    if(event.kind==='use')return event.item ?? undefined
  }
}

// A magnet can collect a different lane to the one the driver occupies.
export function latestPickup(items:Pick<RaceItems,'events'|'playerIndex'>) {
  for(let i=items.events.length-1;i>=0;i--) {
    const event=items.events[i]
    if(event.kind==='pickup' && event.racer===items.playerIndex)return event
  }
}

// The smashed cog's place on screen, as fractions of the view, or nothing
// when it lies behind the camera or off screen.
export function cogPoint({track}:Pick<Race,'track'>, event:Pick<ItemEvent,'distance'|'lateral'>, camera:Camera, frame?:TrackFrame) {
  const at=track.at(event.distance,frame)
  const {position,right}=at
  position.addScaledVector(right,event.lateral)
  position.y+=1
  position.project(camera)
  if(position.z>1 || position.z< -1 || Math.abs(position.x)>1 || Math.abs(position.y)>1)return
  return {x:.5+.5*position.x, y:.5-.5*position.y}
}

export function pickupLane(items:Pick<RaceItems,'events'|'playerIndex'>) {
  const event=latestPickup(items)
  return !event ? '' : event.lateral<0 ? 'support' : event.lateral>0 ? 'attack' : 'mixed'
}

export function laneHint() {
  return `<b>${tr('Help','Hjálp')}</b> · <b>${tr('Mix','Blanda')}</b> · <b>${tr('Attack','Sókn')}</b>`
}

// The first row teaches the pickup symbol while the cogs are in view.
// Later rows need no permanent empty box. Keep the prize hidden during the draw.
export function powerSlot(race:Pick<Race,'items'|'player'>):Slot|undefined {
  const {items,player}=race
  if(!items.competitive) return
  const state=items.player
  if(state.rolling>0) return 'rolling'
  if(state.held) return state.held
  const ahead=(items.gates[0]?.distance ?? Infinity)-player.distance
  if(ahead>0 && ahead<130) return 'cog'
}

// The position board confirms a save without using an action slot.
export function recentSave({events,playerIndex}:Pick<RaceItems,'events'|'playerIndex'>) {
  return (latestSave(events,playerIndex)?.age ?? Infinity)<.72
}

const sprout='<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#052521"/><path fill="#9dffbc" d="M18 33V24C7 24 5 16 5 10Q16 10 20 18Q23 9 35 9Q34 24 22 24V33Z"/></svg>'
const messages: Record<Effect, [string,string]> = {
  assist:['Rescued!','Þú slappst!'],
  warning:['Change lanes!', 'Skiptu um akrein!'], block:['Blocked', 'Varið'], hit:['Hit!', 'Högg!'],
  slip:['Oil slick', 'Olía'], mud:['Mud', 'Drulla'], grass:['Tall grass', 'Hátt gras'],
  turbo:['Turbo', 'Túrbó'], pad:['Boost lane', 'Hraðabraut'],
  shield:['Protected', 'Í skjóli'], magnet:['Magnet', 'Segull'],
}
// A spin or flip is named for as long as its pose runs, Motion on or off.
// A hop-spin or a whirl is a flip drawn upright, so it is named for what the player sees.
export function reactionNotice(state:Pick<ItemState,'reaction'>):'flip'|'spin'|undefined {
  const pose=state.reaction?.pose, kind=pose==='hopSpin' || pose==='whirl' ? 'spin' : state.reaction?.kind
  return kind==='flip' || kind==='spin' ? kind : undefined
}
// The attacker sees "Hitti!" under the slot for 1.5 s after a clean hit.
export const hitConfirmTime=1.5
export function latestOwnHit({events,playerIndex}:Pick<RaceItems,'events'|'playerIndex'>) {
  for(let i=events.length-1;i>=0;i--){
    const e=events[i]
    if(e.kind==='hit' && e.owner===playerIndex && e.racer!==playerIndex)return e
  }
}
const dizzy='<svg viewBox="0 0 120 40" aria-hidden="true"><g fill="#ffe36b" stroke="#5a2a00" stroke-width="2.5" stroke-linejoin="round">'+
  [12,60,108].map(x=>`<path d="M${x} 6l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z"/>`).join('')+'</g></svg>'

export function powerEffect(state:ItemState, grass:number, blocked:boolean, deflected=false):Effect|undefined {
  if (blocked) return 'block'
  if (state.warning>0 && !state.shield && !state.immune) return 'warning'
  if (state.hit>0 || reactionNotice(state)) return 'hit'
  if (deflected) return 'assist'
  if (state.slip>0) return 'slip'
  if (state.slow>0) return 'mud'
  if (grass>.35) return 'grass'
  if (state.turbo>0) return 'turbo'
  if (state.pad>0) return 'pad'
  if (state.shield>0) return 'shield'
  if (state.magnet>0) return 'magnet'
}

// Both the main readout and concurrent clocks follow the awarded duration.
// A passing boost on Pro can outlast the normal turbo.
export function powerFraction(effect:Effect, state:ItemState, turboDuration:number) {
  if(effect==='block' || effect==='grass' || effect==='assist')return 1
  const timer=effect==='mud'?'slow':effect
  const seconds=timer==='turbo' ? turboDuration : itemTime[timer]
  return Math.min(1,Math.max(0,state[timer]/seconds))
}

// Point at the nearest threat to this racer, even in a non-host seat.
export function incomingThreat({items,player,track}:Pick<Race,'items'|'player'|'track'>) {
  return closestThreat(items.shots,items.playerIndex,player.distance,track.length)
}

// Track lateral coordinates increase to the right.
export function incomingSide(shot:ItemShot|undefined, lateral:number) {
  if(!shot)return 0
  const dx=shot.lateral-lateral
  return Math.abs(dx)<.75 ? 0 : Math.sign(dx)
}

// A parcel warns about where it will land, even while flying forward.
export function incomingFromFront(shot:Pick<ItemShot,'kind'|'speed'>) {
  return shot.kind==='parcel' || shot.speed<=0
}

export function incomingLabel(kind:ItemKind, side:number, block:boolean, steer=0, fromFront=kind==='oil' || kind==='parcel', legacyDeck=false) {
  const source=fromFront ? tr('ahead','fram undan') : tr('behind','fyrir aftan')
  const direction=side<0 ? tr(' on the left',' vinstra megin') : side>0 ? tr(' on the right',' hægra megin') : ''
  const action=block?tr('. Block now!','. Verðu þig!') : steer<0 ? tr('. Steer left!','. Beygðu til vinstri!') :
    steer>0 ? tr('. Steer right!','. Beygðu til hægri!') : '!'
  return itemName(kind,legacyDeck)+' '+source+direction+action
}

// Suggest a single sidestep only with a clear line. Never direct a child
// towards the verge, against a bend, across traffic or into another hazard.
export function dodgeSide(race:Pick<Race,'items'|'player'|'track'|'racers'|'recoveryFits'>,
    threat:ItemShot, bend:number) {
  const {items,player,track,racers}=race
  if(threat.kind==='tyre' && Math.abs(threat.sideSpeed)>.1)return 0
  const side=incomingSide(threat,player.lateral)
  const steer=side ? -side : Math.abs(player.lateral)>1 ? -Math.sign(player.lateral) : 0
  if(!steer || steer*bend<0 || player.sideSpeed*steer< -1)return 0
  const destination=player.lateral+steer*2.65
  if(Math.abs(destination)+player.halfWidth+.5>track.width*.5 || !race.recoveryFits(destination))return 0
  for(const shot of items.shots)if(shot!==threat && shot.target===items.playerIndex)return 0
  for(const rival of racers) {
    if(rival===player || rival.finished!==null)continue
    const d=rival.distance-player.distance
    const gap=Math.abs(d-Math.round(d/track.length)*track.length)
    if(gap>rival.halfLength+player.halfLength+4+Math.abs(rival.speed-player.speed)*.6)continue
    if(Math.abs(rival.lateral-destination)<rival.halfWidth+player.halfWidth+1)return 0
  }
  for(const gate of items.gates) {
    if(gate.kind!=='mud')continue
    const d=gate.distance-player.distance
    const gap=d-Math.round(d/track.length)*track.length
    if(gap>=-gate.length && gap<=player.speed+gate.length && Math.abs(gate.lateral-destination)<gate.width/2+player.halfWidth)return 0
  }
  return steer
}

// Keep assisted Rookie to two cues. A charged drift can displace an old
// prize or its target, but never the bend, a threat or the guard response.
export function assistedPrompts(turn:boolean,danger:boolean,block:boolean,item:boolean,drift:boolean,target:boolean,driftReady=false) {
  const showTurn=turn && !(danger && block)
  const focusDrift=drift && driftReady && !danger
  const showItem=item && (!danger || block) && !(showTurn && focusDrift)
  const showTarget=showItem && !danger && !showTurn && target && !focusDrift
  const spare=2-Number(showTurn)-Number(danger)-Number(showItem)-Number(showTarget)
  return {turn:showTurn,item:showItem,target:showTarget,drift:!danger && drift && spare>0,effect:!danger && spare>Number(drift)}
}

type Drift = Pick<Race,'driftTier'|'driftCharge'|'miniTurbo'|'miniTurboTier'|'autoDrift'|'throttle'|'assisted'|'grass'|'assistBraking'>
  & Partial<Pick<Race,'items'|'driftExit'>>

export function driftStage(race:Drift, teach:boolean):Meter|undefined {
  if(race.miniTurbo>0) return driftOnHold(race)?'banked':'boost'
  if(race.driftExit) return race.driftExit.stage
  if(race.driftCharge>0) {
    if(race.grass>.35) return 'recover'
    // Assistance can limit the engine even with the pedal held down.
    if(!race.assisted && race.throttle<=.2) return 'accelerate'
    if(race.driftTier) return race.autoDrift?'straighten':'release'
    return race.autoDrift?'steering':'charging'
  }
  if(teach && !race.assisted) return 'hold'
}

// Once the slide ends, the gauge counts down time. Read the reward from
// the exit window or engine instead of inferring it from a full bar.
export function driftRewardTier(race:Drift, stage:Meter|undefined) {
  return race.driftExit?.tier ?? (stage==='boost' || stage==='banked' ? race.miniTurboTier : race.driftTier)
}

export function driftPrompt(stage:Meter,tier:number) {
  switch(stage) {
    case 'flags': return tr('Blue arrows','Bláar örvar')
    case 'hop': return tr('Tap to hop!','Hoppaðu!')
    case 'landed': return tr('Pad hop!','Pallahopp!')
    case 'banked': return tr('Hold gas for boost','Haltu gjöfinni')+' ×'+tier
    case 'boost': return tr('Mini-turbo','Smátúrbó')+' ×'+tier
    case 'straighten': return tr('Straighten to boost','Réttu úr til að þjóta')
    case 'release': return tr('Release to boost','Slepptu til að þjóta')
    case 'hold': return tr('Hold to drift','Haltu inni í beygju')
    case 'accelerate': return tr('Accelerate','Gefðu í')
    case 'catch': return tr('Gas for boost!','Gefðu í núna!')
    case 'recover': return tr('Steer back','Beygðu inn á braut')
    case 'steering': return tr('Keep turning','Beygðu áfram')
    case 'charging': return tr('Keep drifting','Haltu skriði')
  }
}

export function driftButton(stage:Meter,binding?:DriveHint) {
  if(stage==='hold' || stage==='charging' || stage==='release' || stage==='hop')
    return binding?.('handbrake') ?? tr('Space','Bil')
  if(stage==='catch' || stage==='accelerate' || stage==='banked')
    return binding ? binding('throttle') || tr('Gas','Gjöf') : 'W'
  return ''
}

export function driftPercent(race:Drift) {
  if(race.driftExit)return Math.ceil(100*race.driftExit.fill)
  const fraction=race.miniTurbo>0 ? race.miniTurbo/(turboSeconds[race.miniTurboTier]||1) : race.driftCharge
  // Keep a sliver visible to the last instant of thrust and avoid showing
  // a full rail before the third spark has actually been earned.
  const percent=race.miniTurbo>0 ? Math.ceil(100*fraction) : Math.floor(100*fraction)
  return Math.min(100,Math.max(0,percent))
}

// When automatic use is ready but has no useful target, keep a sliver of
// the ring until the simulation spends or trades the item.
export function autoUsePercent(seconds:number) {
  return seconds>0 ? Math.max(8,Math.ceil(100*seconds/itemTime.autoUse)) : 0
}

// Only a sideways left Joy-Con reports face buttons as directions. A lit
// button cluster avoids reading "Left" as an instruction to steer left.
const faces:Readonly<Record<string,number>>={Left:1,Vinstri:1,Right:2,Hægri:2,Top:3,Efri:3,Bottom:4,Neðri:4}
export function setButton(el:HTMLElement, value:string) {
  if (el.dataset.binding===value) return
  el.dataset.binding=value
  el.hidden=!value
  const face=faces[value]
  el.classList.toggle('is-face',!!face)
  el.classList.toggle('is-wide',value.length>6)
  if(face) {
    el.setAttribute('aria-label',tr(value+' button',value+' takki'))
    el.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true">'+
      [[7,16],[25,16],[16,7],[16,25]].map(([x,y],i)=>i+1===face ?
        `<circle cx="${x}" cy="${y}" r="6.5" stroke="white" stroke-width="1"/>` :
        `<circle cx="${x}" cy="${y}" r="2.9" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".7"/>`).join('')+
      '</svg>'
  } else {
    el.removeAttribute('aria-label')
    el.textContent=value
  }
}

export class PowerHud {
  private readonly answer:AnswerSign
  private starKey?:HTMLElement
  private readonly rack=document.createElement('div')
  private readonly threat=document.createElement('div')
  private readonly alert=document.createElement('div')
  private readonly turn:HTMLElement
  private readonly target=document.createElement('div')
  private frame?:TrackFrame
  private readonly slot=document.createElement('div')
  private readonly controls=document.createElement('div')
  private readonly emblem:HTMLElement
  private readonly name:HTMLElement
  private readonly hint:HTMLElement
  private readonly itemKey:HTMLElement
  private readonly rear:HTMLElement
  private readonly rearKey:HTMLElement
  private readonly rangeLabel:HTMLElement
  private readonly autoUse:HTMLElement
  private readonly effect:HTMLElement
  private readonly effects:HTMLElement
  private readonly extras: {kind:typeof timers[number],node:HTMLElement,filled:number}[]
  // Shots left in a multi-shot item, and an item still running after use.
  private readonly charges=document.createElement('b')
  private shownCharges=0
  private readonly lasting={node:document.createElement('span'),kind:null as ItemKind|null,filled:0}
  private readonly meter:HTMLElement
  private readonly prompt:HTMLElement
  private readonly level:HTMLElement
  private readonly driftKey:HTMLElement
  private readonly gauge:HTMLElement
  private readonly styleHud:StyleHud
  private readonly pockets:PocketRow
  private lastSlot?:Slot
  private lastLevel=1
  private lastFront?:Pocket
  private lastUsed?:ItemKind
  private lastEffect?:Effect
  private lastMeter?:Meter
  private canBlock=false
  private fromFront=false
  private aimingBack=false
  private rangeState:'ready'|'held'|'active'|'immune'|undefined
  private queued=false
  private protectedTime=-1
  private hazard?:ItemKind
  private autoSeconds=0
  private autoPercent=0
  private side=0
  private evade=0
  private tier=0
  private filled=-1
  private remaining=-1
  private tipEnd=-1
  private buttonsAt=-1
  private reel?:HTMLElement|null
  private stampAt=-Infinity
  private lastDrawTier=''
  private readonly glow=document.createElement('div')
  private readonly confirm=document.createElement('div')
  private readonly stars=document.createElement('div')
  private confirmId=-1
  private confirmAt=-Infinity
  private notice?:'flip'|'spin'
  private heat=0
  private threatHeat=0

  constructor(private readonly parent:HTMLElement, private readonly motion:boolean, private binding?:DriveHint, private simple=false) {
    parent.classList.toggle('hud-assisted-rookie',simple)
    this.turn=parent.querySelector('.hud-turn')!
    this.alert.className='hud-threat-alert'
    this.alert.setAttribute('role','alert')
    this.alert.setAttribute('aria-atomic','true')
    this.rack.className='hud-power-rack'
    this.threat.className='hud-threat'
    this.threat.setAttribute('aria-hidden','true')
    this.threat.hidden=true
    this.target.className='hud-target'
    this.target.setAttribute('aria-hidden','true')
    this.target.innerHTML=powerIcon('shield')
    this.target.hidden=true
    this.slot.className='hud-power-slot'
    this.slot.hidden=true
    this.slot.setAttribute('role','status')
    this.slot.setAttribute('aria-atomic','true')
    this.slot.innerHTML=`<span class="hud-power-emblem"></span>
      <div class="hud-power-input"><kbd hidden></kbd>${usedMark}<small aria-live="off" hidden></small></div>
      <div class="hud-power-rear" role="group" aria-label="${tr('Hold to aim behind','Haltu inni til að miða aftur fyrir')}" hidden>
        <kbd></kbd><b aria-hidden="true">${tr('Back','Aftur')}</b>
      </div>
      <div class="hud-power-label"><strong></strong><small></small><span hidden></span></div>`
    this.controls.className='hud-power-controls'
    this.controls.innerHTML=`<div class="hud-effects"><div class="hud-effect" role="status" hidden></div></div>
      <div class="hud-drift hud-drift-cues" role="status" aria-atomic="true" hidden>
        <div class="hud-drift-cue"><kbd hidden></kbd>${driftAction}
          <div class="hud-drift-readout"><span></span><span class="hud-drift-level"></span>${driftSparks}</div>
        </div>
        <div class="hud-drift-track" aria-hidden="true"><i></i></div>
      </div>`
    this.emblem=this.slot.querySelector('span')!
    this.name=this.slot.querySelector('strong')!
    this.hint=this.slot.querySelector('.hud-power-label small')!
    this.itemKey=this.slot.querySelector('kbd')!
    this.rear=this.slot.querySelector('.hud-power-rear')!
    this.rearKey=this.rear.querySelector('kbd')!
    this.rangeLabel=this.slot.querySelector('.hud-power-label span')!
    this.autoUse=this.slot.querySelector('.hud-power-input small')!
    this.effect=this.controls.querySelector('.hud-effect')!
    this.effects=this.controls.querySelector('.hud-effects')!
    this.extras=timers.map(kind=>{
      const node=document.createElement('span')
      node.className='hud-active-power'
      node.hidden=true
      node.dataset.effect=kind
      node.setAttribute('role','img')
      node.setAttribute('aria-label',tr(...messages[kind]))
      node.innerHTML=kind==='pad'?laneIcon:powerIcon(kind)
      this.effects.insertBefore(node,this.effect)
      return {kind,node,filled:0}
    })
    this.charges.className='hud-power-charges'
    this.charges.hidden=true
    this.slot.append(this.charges)
    this.slot.insertAdjacentHTML('beforeend',heatFlames)
    this.lasting.node.className='hud-active-power'
    this.lasting.node.hidden=true
    this.lasting.node.setAttribute('role','img')
    this.effects.insertBefore(this.lasting.node,this.effect)
    this.meter=this.controls.querySelector('.hud-drift')!
    this.prompt=this.meter.querySelector('span')!
    this.level=this.meter.querySelector('.hud-drift-level')!
    this.driftKey=this.meter.querySelector('kbd')!
    this.gauge=this.meter.querySelector('i')!
    if(motion) {
      this.slot.classList.add('with-motion')
      this.threat.classList.add('with-motion')
    }
    this.pockets=new PocketRow(motion,setButton)
    this.answer=new AnswerSign(motion,setButton)
    this.rack.append(this.slot,this.pockets.root,this.answer.root)
    // A jackpot stamp glows faintly round the screen edge for 0.25 s.
    this.glow.className='hud-reveal-glow'
    this.glow.setAttribute('aria-hidden','true')
    this.glow.hidden=true
    this.confirm.className='hud-hit-confirm'
    this.confirm.setAttribute('role','status')
    this.confirm.hidden=true
    this.styleHud=new StyleHud(this.rack,this.rack,parent)
    this.rack.append(this.confirm)
    // Bumper view stays level; Motion off draws no pose. Both show stars.
    this.stars.className='hud-dizzy'
    this.stars.innerHTML=dizzy
    this.stars.hidden=true
    parent.querySelector('.hud-notices')!.prepend(this.rack)
    parent.append(this.controls,this.threat,this.target,this.alert,this.glow,this.stars)
  }

  update(race:Race, turn:boolean, camera?:Camera, bumper=false, bend=0) {
    const {items,player,time}=race
    const active=items.enabled && time>=.56 && player.finished===null
    const state=items.player
    const legacy=items.legacyDeck
    const slot=active ? powerSlot(race) : undefined
    const used=active && items.competitive && !slot ? recentUse(items) : undefined
    const refresh=time+1e-6>=this.buttonsAt
    if(refresh)this.buttonsAt=time+1/30
    const queued=slot==='rolling' && items.itemQueued
    const reversible=!!slot && slot!=='rolling' && slot!=='cog' && canAimBack(slot,legacy)
    const aimingBack=reversible && this.binding?.('aimingBack')==='1'
    // The forward forecast never describes the line behind the car.
    const attack=reversible && !aimingBack
    const target=attack ? items.targetRacer : -1
    const guarded=attack && target<0 ? items.guardedRacer : -1
    const ready=target>=0
    const protectedState=guarded>=0 ? items.states[guarded] : undefined
    const rangeState=ready ? 'ready' : !protectedState ? undefined :
      protectedState.immune>0 ? 'immune' : protectedState.shield>0 ? 'active' : 'held'
    if(rangeState!==this.rangeState) {
      this.rangeState=rangeState
      this.emblem.classList.toggle('in-range',ready)
      this.slot.classList.toggle('rival-guard',guarded>=0)
      this.rangeLabel.classList.toggle('is-guarded',guarded>=0)
      this.rangeLabel.hidden=!rangeState
      this.rangeLabel.textContent=ready ? tr('In range','Innan seilingar') :
        rangeState==='immune' ? tr('Rival immune','Keppinautur óhultur') :
        rangeState==='active' ? tr('Rival shielded','Keppinautur í skjóli') :
        rangeState==='held' ? tr('Rival can block','Keppinautur með vörn') : ''
      this.target.dataset.protection=rangeState ?? ''
      if(guarded>=0) this.target.innerHTML=rangeState==='immune' ? recovery : powerIcon('shield')
      this.protectedTime=-1
    }
    const level=state.rack[0]?.level ?? 1
    const front=state.rack[0]
    // A reel that moves up behind a spent one is a new strip.
    const changedSlot=slot!==this.lastSlot || used!==this.lastUsed || level!==this.lastLevel ||
      slot==='rolling' && front!==this.lastFront
    // A match lands on the window that already owned the prize.
    const fused=front===this.lastFront && level>this.lastLevel
    this.lastFront=front
    if(changedSlot || refresh && slot)this.updateKey(slot,reversible)
    // The stamp: the reel stops on the prize, or a queued press spends it
    // on that same tick. It lasts as long as the name slam.
    const stamped=changedSlot && (fused || this.lastSlot==='rolling') && slot!=='cog' && slot!=='rolling' && (!!slot || !!used)
    if(stamped) {
      this.stampAt=time
      const tier=level===3?'jackpot':level===2?'rare':legacyTier((slot || used)!)
      this.slot.dataset.stamp=tier
      if(this.motion && tier==='jackpot') {
        this.glow.hidden=false
        this.glow.classList.remove('is-lit')
        void this.glow.offsetWidth
        this.glow.classList.add('is-lit')
      }
    } else if(this.slot.dataset.stamp!==undefined && (time-this.stampAt>=.9 || time<this.stampAt || (changedSlot && slot==='rolling'))) {
      delete this.slot.dataset.stamp
      this.glow.hidden=true
    }
    // The rim keeps the colour of the cog this very prize came from.
    const lane=!slot || slot==='cog' ? '' : front && front.event>=0 ? laneOfPocket(front) :
      changedSlot && this.lastSlot!=='rolling' ? pickupLane(items) : this.slot.dataset.lane
    if(lane!==this.slot.dataset.lane)this.slot.dataset.lane=lane
    if(changedSlot) {
      // A reel that moved up from the pocket behind was smashed long ago.
      const smash=slot==='rolling' && this.lastSlot!=='rolling' && revealElapsed(state)<.1 && !!camera && this.motion
      this.lastSlot=slot
      this.lastLevel=level
      this.slot.dataset.level=String(level)
      this.lastUsed=used
      this.slot.dataset.item=slot ?? ''
      this.slot.classList.toggle('is-spent',!!used)
      const traded=slot==='rolling' ? pickupOf(items,front)?.traded : undefined
      this.slot.classList.toggle('is-trading',!!traded)
      if(used) {
        this.emblem.innerHTML=prizeWindow(used,[],undefined,stamped)
        this.name.textContent=itemName(used,legacy)
        this.hint.textContent=tr('Item used','Hlutur notaður')
      } else if(slot) {
        this.emblem.innerHTML=prizeWindow(slot,slot==='rolling' ? pickupReel(items) : [],traded,stamped,legacy,level)
        if(traded) {
          this.name.textContent=tr('Item trade','Skipt um hlut')
          this.hint.textContent=itemName(traded,legacy)
        } else if(slot==='cog') {
          this.name.textContent=tr('Pick a lane','Veldu akrein')
          this.hint.innerHTML=laneHint()
        } else {
          this.name.textContent=slot==='rolling' ? tr('What will you get?','Hvað færðu?') : itemName(slot,legacy)
          if(!reversible)this.hint.textContent=slot==='rolling' ? '' : itemHint(slot,legacy)
        }
      }
      if(smash)this.sparks(race,camera!)
    }
    this.reel=slot==='rolling' ? (changedSlot ? this.emblem.querySelector<HTMLElement>('.hud-reel') : this.reel) : undefined
    if(slot==='rolling')showReel(this.reel,revealElapsed(state),this.motion)
    const drawTier=slot==='rolling' ? revealTier(state) : ''
    if(drawTier!==this.lastDrawTier) {
      this.lastDrawTier=drawTier
      if(drawTier)this.slot.dataset.tier=drawTier
      else delete this.slot.dataset.tier
    }
    if(changedSlot || aimingBack!==this.aimingBack) {
      this.aimingBack=aimingBack
      this.slot.classList.toggle('is-rear',aimingBack)
      if(reversible)this.hint.textContent=aimingBack ? tr('Aiming behind','Miðað aftur fyrir') : itemHint(slot,legacy)
    }
    if(queued!==this.queued) {
      this.queued=queued
      this.slot.classList.toggle('is-queued',queued)
      if(queued)this.hint.textContent=tr('Queued','Í biðröð')
    }
    const remaining=slot && slot!=='rolling' && slot!=='cog' ? items.autoUseIn : 0
    const autoSeconds=remaining>0 && remaining<=.01 ? -1 : Math.ceil(remaining)
    const autoPercent=autoUsePercent(remaining)
    if(autoPercent!==this.autoPercent) {
      if(!this.autoPercent || !autoPercent)this.emblem.classList.toggle('is-timed',autoPercent>0)
      this.autoPercent=autoPercent
      this.emblem.style.setProperty('--clock',String(autoPercent))
    }
    if(autoSeconds!==this.autoSeconds){
      this.autoSeconds=autoSeconds
      this.autoUse.hidden=!autoSeconds
      this.autoUse.textContent=autoSeconds<0 ? tr('Waiting for an opening','Bíð færis') :
        autoSeconds ? tr('Auto in ','Sjálfvirkt eftir ')+autoSeconds+' s' : ''
    }

    this.styleHud.update(items,time,active)
    // The flames say how big this shot would be if it left now.
    const heat=active && slot && slot!=='cog' ? items.heatOf() : 0
    if(heat!==this.heat) {
      this.heat=heat
      if(heat)this.slot.dataset.heat=String(heat)
      else delete this.slot.dataset.heat
    }

    const blocked=active && recentGuard(items.events,items.playerIndex)
    const saved=active && this.simple && recentSave(items)
    const effect=active ? powerEffect(state,race.grass,blocked,saved) : undefined
    const canBlock=effect==='warning' && !!slot && slot!=='cog' && slot!=='rolling' && defensive(slot,legacy) && !this.itemKey.hidden
    const threat=effect==='warning' ? incomingThreat(race) : undefined
    const hazard=effect==='warning' ? (threat ? shotItem(threat.kind) : undefined) ?? this.hazard ?? 'bale' : undefined
    const rival=ready?target:guarded
    // A tap on the strip can also begin a slide. Confirm the hop until
    // the slide actually earns a spark and the exit cue takes priority.
    const readyDrift=!!(race.driftTier || race.miniTurbo || race.driftExit)
    const hop=!hazard && !readyDrift && tagsHops(race) ? race.padHop?.cue : undefined
    const showItem=!!slot || (!!used && !hazard && !blocked && !saved && !state.hit)
    const freshPrize=slot==='rolling' || slot==='cog' || !!used || remaining>itemTime.autoUse-.55
    // The calm glass of Rookie (hud-race.css) shows neither the bend, the slide
    // nor the thing that comes. What it never shows takes no place from the prize.
    const {classList}=this.parent, quiet=classList.contains('hud-calm') && !classList.contains('rival-hud')
    const prompts=this.simple ? assistedPrompts(!quiet && !this.turn.hidden,!!hazard,canBlock,showItem,
      !quiet && !!(race.driftCharge || readyDrift || hop),rival>=0 && !readyDrift && hop!=='hop' && hop!=='landed',
      !freshPrize && readyDrift) : undefined
    if(prompts) {
      this.turn.classList.toggle('is-muted',!prompts.turn)
      this.effects.classList.toggle('is-muted',!prompts.effect)
    }
    const showSlot=prompts?.item ?? showItem
    if(this.slot.hidden===showSlot)this.slot.hidden=!showSlot
    // Assisted Rookie keeps its two cues: the pockets belong to the slot,
    // and the game picks the item, so no second key is ever shown.
    this.pockets.update(items,time,showSlot && slot!=='cog',this.simple ? '' : this.binding?.('itemNext') ?? 'F',
      this.emblem.querySelector<HTMLElement>('.hud-prize'),this.rack,this.keysEnd)
    // Keep the incoming cue legible when an attack opportunity coincides
    // with a hazard. The item itself still shows its range brackets.
    const aimed=rival>=0 && !hazard && (!prompts || prompts.target) && !!camera && this.placeTarget(race,rival,camera,bumper)
    if(aimed)this.target.classList.toggle('is-guarded',guarded>=0)
    if(aimed && rangeState==='immune') {
      const amount=Math.round(100*items.immunityFraction)
      if(amount!==this.protectedTime) {
        this.protectedTime=amount
        this.target.style.setProperty('--immunity',String(amount))
      }
    }
    if(this.target.hidden===aimed)this.target.hidden=!aimed
    // Dropped parcels and backward throws approach the driver from ahead.
    const fromFront=threat ? incomingFromFront(threat) : !!hazard && this.fromFront
    const notice=effect==='hit' ? reactionNotice(state) : undefined
    const changed=effect!==this.lastEffect || canBlock!==this.canBlock || hazard!==this.hazard || fromFront!==this.fromFront ||
      notice!==this.notice
    if(changed) {
      const onBoard=effect==='warning' || effect==='assist'
      if(onBoard) this.rack.parentElement!.append(this.effect)
      else if(this.lastEffect==='warning' || this.lastEffect==='assist')this.effects.append(this.effect)
      this.lastEffect=effect
      this.notice=notice
      this.hazard=hazard
      this.fromFront=fromFront
      this.canBlock=canBlock
      this.slot.classList.toggle('can-block',canBlock)
      this.rack.classList.toggle('has-danger',!!hazard && race.difficulty==='rookie')
      this.controls.classList.toggle('has-danger',!!hazard && race.difficulty==='rookie')
      this.threat.hidden=!hazard
      this.effect.setAttribute('aria-hidden',String(!!hazard))
      if(!hazard)this.alert.textContent=''
      this.effect.hidden=!effect
      this.effect.dataset.effect=effect ?? ''
      if(effect){
        this.effect.textContent=canBlock ? tr('Block now!','Verðu þig!') : notice ? hitNotices[notice]() : tr(...messages[effect])
        if(effect==='assist')this.effect.insertAdjacentHTML('afterbegin',sprout)
        if(effect==='hit')this.effect.insertAdjacentHTML('afterbegin',impactIcon)
        if(effect==='block')this.effect.insertAdjacentHTML('afterbegin',powerIcon('shield'))
        if(effect==='slip')this.effect.insertAdjacentHTML('afterbegin',powerIcon('oil'))
        if(effect==='pad')this.effect.insertAdjacentHTML('afterbegin',laneIcon)
        if(effect==='turbo' || effect==='shield' || effect==='magnet')this.effect.insertAdjacentHTML('afterbegin',powerIcon(effect,legacy))
      }
      if(hazard){
        this.threat.classList.toggle('from-front',fromFront)
        this.effect.insertAdjacentHTML('afterbegin',powerIcon(hazard,legacy))
        this.threat.innerHTML=powerIcon(hazard,legacy)+radar+bearing+(this.simple?dodge:'')+heatFlames
      }
    }
    // The driver it comes at sees the same flames.
    const incoming=threat?.heat ?? 0
    if(incoming!==this.threatHeat) {
      this.threatHeat=incoming
      if(incoming)this.threat.dataset.heat=String(incoming)
      else delete this.threat.dataset.heat
    }
    if(hazard){
      const side=incomingSide(threat,player.lateral)
      const evade=threat && !canBlock ? dodgeSide(race,threat,bend) : 0
      if(changed || side!==this.side || evade!==this.evade) {
        this.side=side
        this.evade=evade
        this.threat.dataset.side=String(side)
        this.threat.dataset.evade=String(evade)
        this.alert.textContent=incomingLabel(hazard,side,canBlock,evade,fromFront,legacy)
      }
      this.placeWarning(race,bumper?undefined:camera)
    }
    this.answer.show(answerTo(!!hazard,canBlock,this.evade,quiet),canBlock ? this.binding?.('item') ?? 'V' : '')
    // A retry restarts the race clock and the event ids.
    if(time<this.confirmAt){this.confirmId=-1;this.confirmAt=-Infinity}
    const hit=active ? latestOwnHit(items) : undefined
    if(hit && hit.id>this.confirmId) {
      this.confirmId=hit.id
      this.confirmAt=time
      this.confirm.textContent=hitNotices.direct()
    }
    const confirming=active && time>=this.confirmAt && time-this.confirmAt<hitConfirmTime
    if(this.confirm.hidden===confirming)this.confirm.hidden=!confirming
    const dizzied=active && !!reactionNotice(state) && (bumper || !this.motion)
    if(this.stars.hidden===dizzied)this.stars.hidden=!dizzied
    if(effect) {
      const percent=Math.round(100*powerFraction(effect,state,items.turboDuration))
      if(percent!==this.remaining) {
        this.remaining=percent
        this.effect.style.setProperty('--remaining',String(percent/100))
      }
      if(effect==='warning')this.threat.style.setProperty('--clock',percent+'%')
    }
    // Preserve active benefits while the priority message warns about mud,
    // grass or impacts. Each icon drains on its own clock.
    for(const bar of this.extras){
      const kind=bar.kind
      const filled=!this.simple && active && effect!==kind && state[kind]>0 ?
        Math.ceil(100*powerFraction(kind,state,items.turboDuration)) : 0
      if(filled===bar.filled)continue
      if(!filled || !bar.filled)bar.node.hidden=!filled
      bar.filled=filled
      if(filled)bar.node.style.setProperty('--remaining',String(filled/100))
    }
    const charges=slot && slot!=='rolling' && slot!=='cog' && state.charges>1 ? state.charges : 0
    if(charges!==this.shownCharges) {
      this.shownCharges=charges
      this.charges.hidden=!charges
      this.charges.textContent='●'.repeat(charges)
      this.charges.setAttribute('aria-label',charges ? tr('Shots left','Skot eftir')+' '+charges : '')
    }
    const lasting=!this.simple && active ? state.active : null
    if(lasting!==this.lasting.kind) {
      this.lasting.kind=lasting
      this.lasting.node.innerHTML=lasting ? powerIcon(lasting,legacy) : ''
      this.lasting.node.setAttribute('aria-label',lasting ? itemName(lasting,legacy) : '')
    }
    const lastingFilled=lasting ? Math.ceil(100*activeFraction(lasting,state,legacy)) : 0
    if(lastingFilled!==this.lasting.filled) {
      if(!lastingFilled || !this.lasting.filled)this.lasting.node.hidden=!lastingFilled
      this.lasting.filled=lastingFilled
      if(lastingFilled)this.lasting.node.style.setProperty('--remaining',String(lastingFilled/100))
    }

    // Teach the drift once, entering a bend. Suppress the hint under braking.
    if(active && this.tipEnd<0 && turn && player.speed>10) this.tipEnd=time+3
    // The tap cue ends an overlapping tutorial. Never ask for a hold mid-hop.
    if(hop==='hop' && this.tipEnd>0)this.tipEnd=0
    const meter=active && (!prompts || prompts.drift) ? hop ?? driftStage(race,turn && time<this.tipEnd) : undefined
    // The rider can wear a small key beside an existing turn and parcel.
    // Hide it during more urgent calls without displacing any instructions.
    if(active && race.cometCue && !meter && !hop && !hazard && !state.hit && !aimed && !freshPrize) {
      if(!this.starKey) {
        this.starKey=document.createElement('kbd')
        this.starKey.className='hud-star-lift'
        this.controls.parentElement!.append(this.starKey)
      }
      setButton(this.starKey,this.binding?.('boost') ?? '')
    } else if(this.starKey && !this.starKey.hidden)setButton(this.starKey,'')
    if(meter && !hop && meter!=='hold')this.tipEnd=0
    const tier=driftRewardTier(race,meter)
    if(meter!==this.lastMeter || this.tier!==tier) {
      this.lastMeter=meter
      this.tier=tier
      this.meter.hidden=!meter
      if(meter) {
        this.meter.dataset.stage=meter
        this.meter.dataset.tier=String(tier)
        this.prompt.textContent=driftPrompt(meter,tier)
        this.level.textContent=race.driftTier || meter==='catch' ? tr('Boost level ','Túrbóstig ')+tier : ''
        this.updateDriftKey(meter)
      }
    } else if(refresh && meter)this.updateDriftKey(meter)
    if(meter==='steering')this.meter.classList.toggle('to-left',player.steer<0)
    if(meter && !hop && meter!=='hold') {
      this.meter.classList.toggle('is-counting',!!race.driftExit)
      const filled=driftPercent(race)
      if(filled!==this.filled) {
        this.filled=filled
        this.gauge.style.transform='scaleX('+filled/100+')'
      }
    }
  }

  // Where the front window's own keys end, in the rack's pixels.
  private readonly keysEnd=()=>{
    const last=!this.rear.hidden ? this.rear : !this.itemKey.hidden ? this.itemKey.parentElement! : this.emblem
    return last.offsetLeft+last.offsetWidth
  }

  // Project the forecast rival's rear body and outboard edge. Reuse the
  // same scratch frame as the warning, which has priority on a busy road.
  // Eight sparks fly from the smashed cog into the window in 0.22 s.
  private sparks(race:Race,camera:Camera) {
    const event=pickupOf(race.items,race.items.player.rack[0])
    const point=event && cogPoint(race,event,camera,this.frame)
    if(!point)return
    const box=this.parent.getBoundingClientRect(), window=this.emblem.getBoundingClientRect()
    if(!box.width || !window.width)return
    const dx=box.left+box.width*point.x-(window.left+window.width/2)
    const dy=box.top+box.height*point.y-(window.top+window.height/2)
    const burst=document.createElement('span')
    burst.className='hud-sparks'
    burst.setAttribute('aria-hidden','true')
    burst.style.setProperty('--from-x',dx.toFixed(0)+'px')
    burst.style.setProperty('--from-y',dy.toFixed(0)+'px')
    burst.innerHTML=Array.from({length:8},(_,i)=>`<i style="--spark:${i}"></i>`).join('')
    this.emblem.append(burst)
  }

  private placeTarget({track,racers,player}:Race,index:number,camera:Camera,bumper:boolean) {
    const rival=racers[index]
    // Up close the driver's roof can hide the lower half of a rival.
    // Mark just the top corners so the cue never frames the player's boot.
    const close=!bumper && rival.distance-player.distance<17 &&
      Math.abs(rival.lateral-player.lateral)<rival.halfWidth+player.halfWidth+1
    const frame=this.frame=track.at(rival.distance-rival.halfLength*.7,this.frame)
    const {position,right}=frame
    position.addScaledVector(right,rival.lateral)
    const roof=hasTallCab(rival.car)?2.72:rival.car.id==='rover'?2.04:1.56
    position.y+=close ? roof : roof*.5
    right.multiplyScalar(rival.halfWidth+.25).add(position)
    position.project(camera)
    if(position.z>1 || position.z< -1 || Math.abs(position.x)>.92 || position.y>.6 || position.y<-.36)return false
    right.project(camera)
    this.target.classList.toggle('is-close',close)
    this.target.style.left=(50+50*position.x).toFixed(2)+'%'
    this.target.style.top=(50-50*position.y).toFixed(2)+'%'
    this.target.style.width='clamp(32px,'+(100*Math.abs(right.x-position.x)).toFixed(2)+'vw,20vmin)'
    return true
  }

  // Tall layouts keep the signal above the car. Wide ones leave room
  // beside the bumper. Bumper view itself uses a fixed anchor.
  private placeWarning({track,player}:Race,camera?:Camera) {
    let x=50,y=84
    if(camera) {
      const rear=this.frame=track.at(player.distance-player.halfLength,this.frame)
      rear.position.addScaledVector(rear.right,player.lateral).project(camera)
      x=Math.min(57,Math.max(43,50+50*rear.position.x))
      y=Math.min(88,Math.max(86,57-50*rear.position.y))
    }
    if(this.side<0)x=Math.min(50,x)
    if(this.side>0)x=Math.max(50,x)
    this.threat.style.setProperty('--contact-left',x.toFixed(1)+'%')
    this.threat.style.setProperty('--contact-top',y.toFixed(1)+'%')
  }

  private updateKey(slot:Slot|undefined, reversible:boolean) {
    setButton(this.itemKey,slot && slot!=='cog' ? this.binding?.('item') ?? 'V':'')
    const modifier=reversible && !this.itemKey.hidden ? this.binding?.('itemBack') ?? 'B' : ''
    if(this.rear.hidden===!!modifier)this.rear.hidden=!modifier
    setButton(this.rearKey,modifier)
  }

  private updateDriftKey(meter:Meter) {
    setButton(this.driftKey,driftButton(meter,this.binding))
    if(meter==='hold' && this.meter.hidden!==this.driftKey.hidden)this.meter.hidden=this.driftKey.hidden
  }
}
