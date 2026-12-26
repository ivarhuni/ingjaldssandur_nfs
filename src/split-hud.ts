import { driverPortrait } from './driver-art'
import { finishPair, type DriverPair } from './finish-pair'
import { EASE_OUT } from './flow'
import { heatFlames, powerIcon, prizeCard, prizeFrame, prizeReel, revealStrip, showReel, type Slot } from './hud-item-art'
import { RoundMap } from './hud-map'
import { crown, HeldPlace, ordinal, slamFrames, slamRest } from './hud-place'
import { keepShots } from './item-shots'
import { dashOf, parkedLight } from './machine-shots'
import { keyCoach } from './key-coach'
import { StyleHud } from './hud-style'
import { laneOfPocket, pickupOf, splitPockets } from './hud-pockets'
import { driftAction, driftSparks } from './hud-drift-art'
import { dodgeSide, driftPercent, driftPrompt, driftRewardTier, driftStage, incomingFromFront,
  incomingLabel, incomingSide, incomingThreat, powerEffect, revealElapsed, revealTier, setButton } from './hud-powers'
import { AnswerSign } from './hud-answer'
import { tr } from './i18n'
import { goKey, goSign } from './kit-sign'
import { lapNote, lapNotes } from './lap-note'
import { medal } from './show/medal'
import { clock } from './profile'
import type { Race } from './race'
import type { Pocket } from './item-rack'
import { activeFraction, shotItem } from './item-behaviours'
import { canAimBack, defensive, itemName, legacyTier, type ItemKind } from './race-items'
import './hud-drift.css'
import type { SplitChoice, SplitFrame } from './split-layout'
import './hud.css'
import './hud-race.css'
import './hud-item.css'
import './split-hud.css'
import { TrickHud } from './trick-hud'
import { hopBeat, tagsHops } from './hop-beat'
import './hud-answer.css'
import './hud-heat.css'

export interface SeatHints {
  controller:string
  use:string
  brakeKey:string
  rearKey:string
  boostKey:string
  switchKey?:string
  aiming:boolean
  /** The key that makes this car go. */
  goKey?:string
}

const bound=(key:string)=>!!key && key!=='—'

function write(node:HTMLElement, value:string) {
  if (node.textContent!==value) node.textContent=value
}

function hide(node:HTMLElement, hidden:boolean) {
  if (node.hidden!==hidden) node.hidden=hidden
}

// A ring of light round the speed: nitro outside, the slide inside it.
const ring=(id:string, label:string)=>
  `<div class="split-hud-ring" data-${id} role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100"></div>`

function level(node:HTMLElement, value:number) {
  const amount=String(value)
  if (node.getAttribute('aria-valuenow')===amount) return
  node.setAttribute('aria-valuenow',amount)
  node.style.setProperty('--fill',String(value/100))
}

const reducedMotion=()=>typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function seat(number:1|2,drivers:DriverPair,motion:boolean) {
  const root=document.createElement('section')
  root.className='split-hud-seat'
  root.dataset.seat=String(number)
  root.setAttribute('aria-label',tr('Player ','Leikmaður ')+number)
  root.innerHTML=`
    <div class="split-hud-standing">
      <span class="split-hud-face" aria-hidden="true">${driverPortrait(drivers[number-1].id)}</span>
      <div class="split-hud-place"><span class="hud-numeral" data-numeral><b data-place></b></span><span class="hud-ordinal" data-ordinal></span><span class="hud-of">/<small data-grid></small></span>${crown}</div>
      <div class="hud-assistive">${tr('Lap','Hringur')} <b data-lap></b><span>/</span><small data-laps></small></div>
      <i class="split-hud-pips" data-pips aria-hidden="true"></i>
    </div>
    <div class="split-hud-draw" data-draw>
      <div class="split-hud-rack" data-rack><span class="split-hud-window">${prizeFrame}<span data-icon></span></span>${heatFlames}
        <span class="split-hud-pockets" data-pockets hidden><i data-pocket-1></i><i data-pocket-2></i><kbd class="split-hud-switch" data-switch-key hidden></kbd></span></div>
      <b class="hud-assistive" data-prize></b><div data-ready role="group" hidden>
        <kbd data-key></kbd><span class="hud-assistive" data-verb></span>
        <span data-rear hidden><kbd data-rear-key></kbd><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15 4H9a4 4 0 0 0-4 4v7m-4-4 4 5 5-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg></span>
      </div>
    </div>
    <div class="split-hud-warning" data-warning role="status" hidden>
      <span data-hazard></span>${heatFlames}
      <b aria-hidden="true">!</b>
    </div>
    <div class="split-hud-instruments hud-drift-cues" data-instruments>
      <div class="split-hud-cue">${driftAction}${driftSparks}</div>
      <div data-pad role="group" hidden><span data-pad-label></span><kbd data-handbrake></kbd></div>
      <div class="split-hud-dial">${ring('nitro',tr('Nitro','Nitró'))}${ring('drift',tr('Drift','Skrið'))}
        <b data-speed></b><small aria-hidden="true">km/h</small><kbd data-comet hidden></kbd></div>
    </div>
    <div class="split-hud-start" data-start><b data-count></b><span class="hud-assistive" data-device></span></div>
    ${goSign}
    ${lapNote(false)}
    <div class="split-hud-arrival" data-arrival role="status" hidden>
      <span data-medal></span><b class="hud-assistive">${tr('Finished','Í marki')}</b><strong data-time></strong>
      ${finishPair(drivers)}
      <span class="hud-assistive" data-wait>${tr('Waiting for Player ','Bíðum eftir leikmanni ')}${3-number}</span>
    </div>`
  const find=(name:string)=>root.querySelector<HTMLElement>('[data-'+name+']')!
  const place=find('place'), grid=find('grid'), lap=find('lap'), laps=find('laps'), pips=find('pips')
  const numeral=find('numeral'), suffix=find('ordinal')
  const held=new HeldPlace()
  let pipKey='', placed=0, slammed=-Infinity
  const speed=find('speed'), nitro=find('nitro'), drift=find('drift')
  const comet=find('comet'), nitroLabel=nitro.getAttribute('aria-label')!
  const instruments=find('instruments'), driftLabel=drift.getAttribute('aria-label')!
  const pad=find('pad'), padLabel=find('pad-label'), handbrake=find('handbrake')
  const draw=find('draw'), prize=find('prize'), ready=find('ready'), key=find('key'), icon=find('icon')
  const rear=find('rear'), modifier=find('rear-key'), verb=find('verb')
  const pockets=find('pockets'), switcher=find('switch-key'), rack=find('rack')
  // Flames on the front prize, or over the danger mark: one a step of heat.
  const burn=(node:HTMLElement, heat:number)=>{
    const lit=heat ? String(heat) : undefined
    if(node.dataset.heat===lit)return
    if(lit)node.dataset.heat=lit
    else delete node.dataset.heat
  }
  const styleHud=new StyleHud(root,rack)
  let trick:TrickHud|undefined, trickButton=''
  const showPockets=splitPockets([find('pocket-1'),find('pocket-2')],motion)
  const warning=find('warning'), hazard=find('hazard'), answer=new AnswerSign(motion,setButton)
  warning.append(answer.root)
  const start=find('start'), count=find('count'), device=find('device')
  const arrival=find('arrival'), time=find('time'), wait=find('wait'), won=find('medal')
  const partner=find('face-'+(2-number))
  const note=lapNotes(root,false)
  let lastProgress=-1, gap=0
  let shown:Slot|undefined, shownPocket:Pocket|undefined, shownLevel=1
  // An item still running after use, shown in the empty draw.
  let shownActive:ItemKind|null=null
  let reel:HTMLElement|null=null, stampAt=-Infinity, lastDrawTier=''
  let lastStage:ReturnType<typeof driftStage>, lastTier=0
  let lastAim=false, lastRear=false, lastHazard:Slot|undefined
  const teach=keyCoach(number===1 ? 0 : 1), go=goKey(root,setButton)
  let taught:boolean|undefined, dash=''
  function update(race:Race, other:Race, {controller,use,brakeKey,rearKey,boostKey,switchKey,aiming,goKey:pedal}:SeatHints, waiting=1) {
    if(!placed)root.classList.toggle('hud-calm',race.difficulty==='rookie')
    const now=held.read(race.position,race.time,race.time<.56 || race.player.finished!==null), need=teach(race), seen=dashOf(number-1)
    if(need!==taught)draw.dataset.keys=(taught=need) ? 'shown' : 'known'
    if(seen!==dash)root.dataset.dash=dash=seen
    if(now!==placed) {
      const gained=now<placed, lead=now===1
      if(placed && motion && race.time>=.56 && (race.time-slammed>=slamRest || race.time<slammed)) {
        slammed=race.time
        const [frames,duration]=slamFrames(gained,gained && lead)
        numeral.animate?.(frames,{duration,easing:EASE_OUT})
      }
      placed=now
      write(place,String(now))
      write(suffix,ordinal(now))
      numeral.dataset.figure=String(now)
      root.dataset.place=now<4 ? String(now) : ''
    }
    write(grid,String(race.racers.length))
    write(lap,String(race.lap))
    write(laps,String(race.track.laps))
    // Laps as pips for a child who cannot read numbers yet: done, this one, to come.
    const lapKey=race.lap+'/'+race.track.laps
    if(lapKey!==pipKey) {
      pipKey=lapKey
      pips.innerHTML=Array.from({length:Math.min(9,race.track.laps)},(_,i)=>
        i<race.lap-1 ? '<u data-done></u>' : i===race.lap-1 ? '<u data-now></u>' : '<u></u>').join('')
      if(race.lap===race.track.laps)pips.dataset.final=''
      else delete pips.dataset.final
    }
    note(race)
    const beat=race.tricks ?? (bound(brakeKey) ? hopBeat(race) : undefined)
    if(beat) {
      trickButton=brakeKey
      trick??=new TrickHud(root,()=>trickButton,setButton)
      trick.update(beat,!!race.tricks && !race.assisted && race.difficulty!=='rookie')
    }
    const finished=race.player.finished
    styleHud.update(race.items,race.time,finished===null && race.countdown<=0)
    hide(arrival,finished===null)
    if (finished!==null) {
      hide(warning,true)
      hide(ready,true)
      if(!comet.hidden) {
        setButton(comet,'')
        nitro.setAttribute('aria-label',nitroLabel)
      }
      write(time,clock(finished))
      if(won.dataset.won!==String(race.position))won.innerHTML=medal(race.position)
      won.dataset.won=String(race.position)
      hide(wait,other.player.finished!==null)
      // Show the remaining drive from the first crossing. This fills the
      // ring even when only the last few metres separate the two players.
      if (other.player.finished===null) {
        const remaining=other.track.length*other.track.laps-other.player.distance
        if (lastProgress<0) {
          gap=Math.max(remaining,1)
          partner.dataset.racing=''
        }
        // With nobody at the other pad it runs down instead, and then the race is over.
        const percent=waiting<.95 ? Math.floor(100*waiting) : Math.min(99,Math.max(0,Math.floor(100*(1-remaining/gap))))
        if(percent!==lastProgress) {
          partner.style.setProperty('--progress',percent+'%')
          lastProgress=percent
        }
      } else if(lastProgress>=0) {
        delete partner.dataset.racing
        lastProgress=-1
      }
      return
    }
    hide(start,race.countdown>=3 || race.countdown<=0 && race.time>=.56)
    go(race,()=>bound(pedal ?? '') ? pedal! : '')
    if (!start.hidden) {
      write(count,race.countdown>0?String(Math.ceil(race.countdown)):tr('Go!','Áfram!'))
      write(device,controller)
    }
    write(speed,String(Math.round(race.player.speed*3.6)))
    level(nitro,Math.round(race.nitro*100))
    // The engine reports the bottle and a slide burst through one flag.
    nitro.classList.toggle('is-active',race.player.boost && !race.miniTurbo)

    // Leave the speed and both meters in place. Each driver gets their
    // own action above km/h, even when the other is waiting at the finish.
    const state=race.items.player
    const legacy=race.items.legacyDeck
    const sliding=race.countdown>0 ? undefined : driftStage(race,false)
    // The tap can also start a slide. Confirm the landing until a real
    // spark is earned. Never ask for another tap during a slide or threat.
    const warned=race.countdown<=0 && powerEffect(state,race.grass,false)==='warning'
    const cue=race.countdown>0 || !bound(brakeKey) || !tagsHops(race) ? undefined : race.padHop?.cue
    const hop=cue && (!sliding || (cue==='landed' && !race.driftTier && !race.driftExit && !race.miniTurbo))
      && !warned && !state.hit ? cue : undefined
    const stage=hop ?? sliding
    const tier=stage ? driftRewardTier(race,stage) : 0
    level(drift,stage ? driftPercent(race) : 0)
    // Corner assistance can cut the engine even while the player holds gas.
    // Keep the timer visible and light only the rail providing thrust.
    instruments.classList.toggle('is-burst',stage==='boost' && race.player.boost)
    if(stage!==lastStage || tier!==lastTier || (hop==='hop' && handbrake.textContent!==brakeKey)) {
      lastStage=stage
      lastTier=tier
      if(stage) instruments.dataset.stage=stage
      else delete instruments.dataset.stage
      instruments.dataset.tier=String(tier)
      hide(pad,!hop)
      if(hop) {
        const tap=hop==='hop'
        pad.setAttribute('aria-label',driftPrompt(hop,tier)+(tap ? ' · '+brakeKey : ''))
        write(padLabel,tap ? tr('Tap!','Ýttu!') : driftPrompt(hop,tier))
        hide(handbrake,!tap)
        if(tap)write(handbrake,brakeKey)
      }
      drift.setAttribute('aria-label',sliding ? driftLabel+' · '+driftPrompt(sliding,tier) : driftLabel)
    }
    if(stage==='steering') instruments.classList.toggle('to-left',race.player.steer<0)

    // Both races expose their own local driver as items.player. Never
    // reveal the outcome while that driver's cog is still turning.
    const slot=state.rolling>0?'rolling':state.held ?? 'cog'
    const front=state.rack[0]
    const stig=front?.level ?? 1
    if (shown!==slot || front!==shownPocket || stig!==shownLevel) {
      shownPocket=front
      shownLevel=stig
      draw.dataset.level=String(stig)
      draw.dataset.lane=front ? laneOfPocket(front) : ''
      // The same reel as the single-player slot, at this panel's icon size.
      if(shown==='rolling' && slot!=='cog' && slot!=='rolling') {
        stampAt=race.time
        draw.dataset.stamp=legacyTier(slot as Exclude<Slot,'cog'|'rolling'>)
      }
      shown=slot
      draw.dataset.slot=slot
      icon.innerHTML=slot==='rolling' && state.held ?
        prizeReel(revealStrip(pickupOf(race.items,front),race.items.availableKinds,state.held),legacy) :
        slot==='cog' ? powerIcon(slot,legacy) : prizeCard(slot,stig,legacy)
      reel=slot==='rolling' ? icon.querySelector<HTMLElement>('.hud-reel') : null
      write(prize,slot==='cog'?tr('No item','Enginn hlutur'):
        slot==='rolling'?tr('Drawing…','Dregið…'):itemName(slot,legacy))
      shownActive=null
      delete draw.dataset.active
    }
    burn(rack,race.countdown>0 ? 0 : race.items.heatOf())
    // A beginner sees the spare prizes he has, and only where he picks among them himself.
    hide(pockets,race.items.pockets<2 || race.difficulty==='rookie' && (race.assisted || state.rack.length<2))
    showPockets(race.items)
    // The switch key waits for a second prize to switch to.
    const turns=race.countdown<=0 && bound(switchKey ?? '') && state.rack.filter(pocket=>!pocket.rolling).length>1
    hide(switcher,!turns)
    if(turns)write(switcher,switchKey!)
    const lasting=slot==='cog' ? state.active : null
    if(lasting!==shownActive) {
      shownActive=lasting
      if(lasting)draw.dataset.active=lasting
      else delete draw.dataset.active
      icon.innerHTML=powerIcon(lasting ?? slot,legacy)
      write(prize,lasting ? itemName(lasting,legacy) : tr('No item','Enginn hlutur'))
    }
    if(lasting)draw.style.setProperty('--remaining',String(activeFraction(lasting,state,legacy)))
    const charges=slot!=='cog' && slot!=='rolling' && state.charges>1 ? '●'.repeat(state.charges) : ''
    if((icon.dataset.charges ?? '')!==charges) {
      if(charges)icon.dataset.charges=charges
      else delete icon.dataset.charges
    }
    if(slot==='rolling')showReel(reel,revealElapsed(state),motion)
    const drawTier=slot==='rolling' ? revealTier(state) : ''
    if(drawTier!==lastDrawTier) {
      lastDrawTier=drawTier
      if(drawTier)draw.dataset.tier=drawTier
      else delete draw.dataset.tier
    }
    if(draw.dataset.stamp!==undefined && (race.time-stampAt>=.9 || race.time<stampAt || slot==='rolling'))delete draw.dataset.stamp
    const usable=slot!=='cog' && slot!=='rolling' && !race.items.itemQueued && bound(use) && race.countdown<=0
    const reversible=usable && canAimBack(slot,legacy) && bound(rearKey)
    const aimingBack=reversible && aiming
    // Let the passenger itself show the tail growing. The only new
    // information the driver needs is their own button on the exit.
    if(race.starLift) {
      const button=race.countdown<=0 && !stage && !warned && !state.hit && !state.rolling &&
        !aimingBack && bound(boostKey) && race.cometCue ? boostKey : ''
      if(comet.dataset.binding!==button) {
        setButton(comet,button)
        nitro.setAttribute('aria-label',button ? nitroLabel+' · '+button : nitroLabel)
      }
    }
    hide(ready,!usable)
    hide(rear,!reversible)
    // Show the chord in press order. The live aim is independent of an
    // already-queued throw, which keeps its original direction.
    if(lastAim!==aimingBack || lastRear!==reversible || key.textContent!==use || modifier.textContent!==rearKey) {
      lastAim=aimingBack
      lastRear=reversible
      draw.classList.toggle('is-aiming',aimingBack)
      write(verb,aimingBack?tr('Rear','Aftur'):tr('Use','Nota'))
      write(key,use)
      write(modifier,rearKey)
      const aim=aimingBack?tr('Aiming behind','Miðað aftur fyrir'):tr('Hold to aim behind','Haltu inni til að miða aftur fyrir')
      ready.setAttribute('aria-label',(reversible ? aim+' · '+rearKey+' · ' : '')+tr('Use','Nota')+' · '+use)
    }

    hide(warning,!warned)
    if(!warned)return
    const block=usable && defensive(slot,legacy)
    const shot=incomingThreat(race)
    burn(warning,shot?.heat ?? 0)
    const player=race.player
    // The two drivers share a bell at every difficulty. Give the targeted
    // driver a visual response even if they disabled steering assistance.
    const evade=shot && !block ? dodgeSide(race,shot,race.dodgeBend) : 0
    answer.show(block?'block':Math.sign(evade) as -1|0|1,use)
    const response=block?'block':evade<0?'left':evade>0?'right':'alert'
    if(warning.dataset.response!==response)warning.dataset.response=response
    const glyph=shot ? shotItem(shot.kind) : undefined
    if(lastHazard!==glyph) {
      lastHazard=glyph
      hazard.innerHTML=glyph ? powerIcon(glyph,legacy) : ''
    }
    hide(hazard,!glyph)
    const label=shot ? incomingLabel(shotItem(shot.kind),incomingSide(shot,player.lateral),block,evade,incomingFromFront(shot),legacy) :
      block ? tr('Block now!','Verðu þig!') : tr('Watch out!','Passaðu þig!')
    const alert=block ? label+' · '+use : label
    if(warning.getAttribute('aria-label')!==alert)warning.setAttribute('aria-label',alert)
  }
  return {root,update}
}

// One shared map on the seam, as Mario Kart's split screen: both drivers'
// machines large in their own ring of colour, the rivals small.
function sharedMap() {
  const root=document.createElement('div')
  root.className='split-map'
  root.setAttribute('aria-hidden','true')
  return root
}

export class SplitHud {
  private readonly first:ReturnType<typeof seat>
  private readonly second:ReturnType<typeof seat>
  private readonly root=document.createElement('div')
  private map?:HTMLElement
  private divider?:HTMLElement
  private mapped?:RoundMap
  private written=new Map<string,number>()
  private merged=false

  constructor(host:HTMLElement,drivers:DriverPair,motion=!reducedMotion(),private layout:SplitChoice='side') {
    this.first=seat(1,drivers,motion)
    this.second=seat(2,drivers,motion)
    this.root.className='split-hud'
    this.root.classList.toggle('with-motion',motion)
    const light=parkedLight()
    if(light)this.root.dataset.light=light.light
    keepShots()
    this.root.append(this.first.root,this.second.root)
    this.arrange()
    host.append(this.root)
  }

  /** The layout chosen from the pause menu: columns or rows, map and divider. */
  setLayout(layout:SplitChoice) {
    if(layout===this.layout) return
    this.layout=layout
    this.arrange()
  }

  private arrange() {
    const columns=this.layout!=='stack'
    this.root.dataset.layout=this.layout
    this.written.clear()
    if(!columns) {
      this.mapped?.dispose()
      this.map?.remove()
      this.divider?.remove()
      this.map=this.divider=this.mapped=undefined
      this.setMerged(false)
      return
    }
    if(!this.divider) {
      this.divider=document.createElement('div')
      this.divider.className='split-divider'
      this.divider.setAttribute('aria-hidden','true')
      this.divider.innerHTML='<i></i>'
      this.root.append(this.divider)
    }
    if(!this.map) {
      this.map=sharedMap()
      this.root.append(this.map)
    }
    // Side by side stands still; dynamic writes these per frame.
    if(this.layout==='side') {
      this.property('--split-angle',0,v=>v+'deg')
      this.property('--split-open',1,String)
    }
    this.setMerged(false)
  }

  private setMerged(merged:boolean) {
    if(merged===this.merged) return
    this.merged=merged
    if(merged) this.root.dataset.merged=''
    else delete this.root.dataset.merged
  }

  // Custom properties change only when the value moves visibly.
  private property(name:string,value:number,format:(v:number)=>string,step=0) {
    const last=this.written.get(name)
    if(last!==undefined && Math.abs(last-value)<step) return
    this.written.set(name,value)
    this.root.style.setProperty(name,format(value))
  }

  private frame(frame:SplitFrame) {
    // CSS rotates clockwise with y down: the divider's CSS angle is -angle.
    const angle=Math.round(-frame.angle*100)/100+0
    this.property('--split-angle',angle,v=>v+'deg',.1)
    this.property('--split-open',Math.round(frame.w*100)/100,String,.01)
    frame.anchors.forEach(({x,y},i)=>{
      this.property('--cx-'+(i+1),Math.round(x*10)/10,v=>v+'%',.1)
      this.property('--cy-'+(i+1),Math.round(y*10)/10,v=>v+'%',.1)
    })
    this.setMerged(frame.state==='merged' && frame.w===0)
  }

  private drawMap(a:Race) {
    if(!this.map) return
    if(!this.mapped) {
      this.mapped=new RoundMap(a.track,a.racers,parkedLight() ?? {light:'day',winter:false},2)
      this.map.append(this.mapped.root)
    }
    this.mapped.update(a)
    // Two cars with the course on their own dash need no third map.
    const charted=dashOf(0)==='map' && dashOf(1)==='map'
    if(this.map.hidden!==charted)this.map.hidden=charted
  }

  update(a:Race,b:Race,first:SeatHints,second:SeatHints,frame?:SplitFrame,waiting=1) {
    this.first.update(a,b,first,waiting)
    this.second.update(b,a,second,waiting)
    if(this.layout==='stack') return
    if(frame && this.layout==='dynamic') this.frame(frame)
    this.drawMap(a)
  }

  dispose() {
    this.mapped?.dispose()
    this.root.remove()
  }
}
