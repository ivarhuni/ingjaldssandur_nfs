import { finishPair, type DriverPair } from './finish-pair'
import { heatFlames, powerIcon, prizeCard, prizeReel, revealStrip, showReel, type Slot } from './hud-item-art'
import { StyleHud } from './hud-style'
import { pickupOf, splitPockets } from './hud-pockets'
import { driftAction } from './hud-drift-art'
import { dodgeSide, driftPercent, driftPrompt, driftRewardTier, driftStage, incomingFromFront,
  incomingLabel, incomingSide, incomingThreat, powerEffect, revealElapsed, revealTier, setButton } from './hud-powers'
import { tr } from './i18n'
import { lapNote, lapNotes } from './lap-note'
import { clock } from './profile'
import type { Race } from './race'
import type { Pocket } from './item-rack'
import { activeFraction, shotItem } from './item-behaviours'
import { canAimBack, defensive, itemName, legacyTier, type ItemKind } from './race-items'
import './hud-drift.css'
import { courseOutline } from './course-map'
import type { SplitChoice, SplitFrame } from './split-layout'
import { localGridSize } from './race'
import { makeTrackFrame } from './tracks'
import './split-hud.css'
import './hud-heat.css'

export interface SeatHints {
  controller:string
  use:string
  brakeKey:string
  rearKey:string
  boostKey:string
  switchKey?:string
  aiming:boolean
}

const bound=(key:string)=>!!key && key!=='—'

function write(node:HTMLElement, value:string) {
  if (node.textContent!==value) node.textContent=value
}

function hide(node:HTMLElement, hidden:boolean) {
  if (node.hidden!==hidden) node.hidden=hidden
}

function gauge(id:string, label:string) {
  return `<div class="split-hud-gauge" data-${id} role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100">
    <span>${label}</span><i><b></b></i>
  </div>`
}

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
      <strong aria-hidden="true">P${number}</strong>
      <div>${tr('Position','Sæti')}<div><b data-place></b><span>/</span><small data-grid></small></div></div>
      <div>${tr('Lap','Hringur')}<div><b data-lap></b><span>/</span><small data-laps></small></div></div>
      <i class="split-hud-pips" data-pips aria-hidden="true"></i>
    </div>
    <div class="split-hud-draw" data-draw>
      <div><b data-prize></b><div data-ready role="group" hidden>
        <span data-rear hidden><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15 4H9a4 4 0 0 0-4 4v7m-4-4 4 5 5-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg><kbd data-rear-key></kbd></span>
        <span data-verb></span><kbd data-key></kbd>
      </div></div>
      <div class="split-hud-rack" data-rack><span data-icon></span>${heatFlames}
        <span class="split-hud-pockets" data-pockets hidden><i data-pocket-1></i><i data-pocket-2></i><kbd class="split-hud-switch" data-switch-key hidden></kbd></span></div>
    </div>
    <div class="split-hud-warning" data-warning role="status" hidden>
      <span data-hazard></span>${heatFlames}
      <b aria-hidden="true">!</b>
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 27 25 7M9 7h16v16" fill="none" stroke="currentColor" stroke-width="6"/></svg>
      <kbd data-guard-key hidden></kbd>
    </div>
    <div class="split-hud-instruments hud-drift-cues" data-instruments>
      <div class="split-hud-gauges">
        ${gauge('nitro',tr('Nitro','Nitró'))}${gauge('drift',tr('Drift','Skrið'))}
        <kbd data-comet hidden></kbd>
        <div data-pad role="group" hidden><span data-pad-label></span><kbd data-handbrake></kbd></div>
      </div>
      <div class="split-hud-speed"><b data-speed></b><span>${driftAction}km/h</span></div>
    </div>
    <div class="split-hud-start" data-start><b data-count></b><span data-device></span></div>
    ${lapNote(false)}
    <div class="split-hud-arrival" data-arrival role="status" hidden>
      ${finishPair(drivers)}
      <b>${tr('Finished','Í marki')}</b><strong data-time></strong>
      <span data-wait>${tr('Waiting for Player ','Bíðum eftir leikmanni ')}${3-number}</span>
    </div>`
  const find=(name:string)=>root.querySelector<HTMLElement>('[data-'+name+']')!
  const place=find('place'), grid=find('grid'), lap=find('lap'), laps=find('laps'), pips=find('pips')
  let pipKey=''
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
  const showPockets=splitPockets([find('pocket-1'),find('pocket-2')],motion)
  const warning=find('warning'), hazard=find('hazard'), guardKey=find('guard-key')
  const start=find('start'), count=find('count'), device=find('device')
  const arrival=find('arrival'), time=find('time'), wait=find('wait')
  const partner=find('face-'+(2-number))
  const note=lapNotes(root,false)
  let lastProgress=-1, gap=0
  let shown:Slot|undefined, shownPocket:Pocket|undefined, shownLevel=1
  // An item still running after use, shown in the empty draw.
  let shownActive:ItemKind|null=null
  let reel:HTMLElement|null=null, stampAt=-Infinity, lastDrawTier=''
  let lastStage:ReturnType<typeof driftStage>, lastTier=0
  let lastAim=false, lastRear=false, lastHazard:Slot|undefined
  function update(race:Race, other:Race, {controller,use,brakeKey,rearKey,boostKey,switchKey,aiming}:SeatHints) {
    write(place,String(race.position))
    write(grid,String(race.racers.length))
    write(lap,String(race.lap))
    write(laps,String(race.track.laps))
    // Laps as pips for a child who cannot read numbers yet: done, this one, to come.
    const lapKey=race.lap+'/'+race.track.laps
    if(lapKey!==pipKey) {
      pipKey=lapKey
      pips.innerHTML=Array.from({length:Math.min(9,race.track.laps)},(_,i)=>
        i<race.lap-1 ? '<u data-done></u>' : i===race.lap-1 ? '<u data-now></u>' : '<u></u>').join('')
    }
    note(race)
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
      hide(wait,other.player.finished!==null)
      // Show the remaining drive from the first crossing. This fills the
      // ring even when only the last few metres separate the two players.
      if (other.player.finished===null) {
        const remaining=other.track.length*other.track.laps-other.player.distance
        if (lastProgress<0) {
          gap=Math.max(remaining,1)
          partner.dataset.racing=''
        }
        const percent=Math.min(99,Math.max(0,Math.floor(100*(1-remaining/gap))))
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
    hide(start,race.countdown<=0 && race.time>=.56)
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
    const cue=race.countdown>0 || !bound(brakeKey) ? undefined : race.padHop?.cue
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
    hide(pockets,race.items.pockets<2)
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
    const charges=slot!=='cog' && slot!=='rolling' && state.charges>1 ? '×'+state.charges : ''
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
      const aim=aimingBack?tr('Aiming behind','Miðað aftur'):tr('Hold to aim behind','Haltu inni til að miða aftur')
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
    const response=block?'block':evade<0?'left':evade>0?'right':'alert'
    if(warning.dataset.response!==response)warning.dataset.response=response
    const glyph=block?'shield':shot ? shotItem(shot.kind) : undefined
    if(lastHazard!==glyph) {
      lastHazard=glyph
      hazard.innerHTML=glyph ? powerIcon(glyph,legacy) : ''
    }
    hide(hazard,!glyph)
    hide(guardKey,!block)
    if(block)write(guardKey,use)
    const label=shot ? incomingLabel(shotItem(shot.kind),incomingSide(shot,player.lateral),block,evade,incomingFromFront(shot),legacy) :
      block ? tr('Block now!','Verstu núna!') : tr('Watch out!','Passaðu þig!')
    const alert=block ? label+' · '+use : label
    if(warning.getAttribute('aria-label')!==alert)warning.setAttribute('aria-label',alert)
  }
  return {root,update}
}

// One shared map on the seam, as Mario Kart's split screen: the outline, the
// two seats as large arrows in their colours, rivals as small dots.
function sharedMap() {
  const root=document.createElement('div')
  root.className='split-map'
  root.setAttribute('aria-hidden','true')
  return root
}
const arrow='<path d="M0-13L9 10L0 5.5L-9 10Z" stroke="#031223" stroke-width="4.5"/><path d="M0-13L9 10L0 5.5L-9 10Z" stroke="white" stroke-width="1.5"/>'

export class SplitHud {
  private readonly first:ReturnType<typeof seat>
  private readonly second:ReturnType<typeof seat>
  private readonly root=document.createElement('div')
  private map?:HTMLElement
  private divider?:HTMLElement
  private mapped?:{map:(x:number,z:number)=>string, seats:[HTMLElement,HTMLElement], rivals:HTMLElement, last:string[], rivalTime:number}
  private readonly mapFrame=makeTrackFrame()
  private written=new Map<string,number>()
  private merged=false

  constructor(host:HTMLElement,drivers:DriverPair,motion=!reducedMotion(),private layout:SplitChoice='side') {
    this.first=seat(1,drivers,motion)
    this.second=seat(2,drivers,motion)
    this.root.className='split-hud'
    this.root.classList.toggle('with-motion',motion)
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
      const course=courseOutline(a.track,[150,82],[90,48])
      this.map.innerHTML=`<svg viewBox="0 0 180 96" fill="none" stroke-linejoin="round" stroke-linecap="round">
        <path d="${course.path}" stroke="#031223" stroke-width="9" stroke-opacity=".8"/>
        <path d="${course.path}" stroke="#d9ecf7" stroke-width="4"/>
        <path data-rivals stroke="#ff7044" stroke-width="7"/>
        <g data-seat-2 fill="#ffca47">${arrow}</g><g data-seat-1 fill="#6bf8ff">${arrow}</g>
      </svg>`
      const find=(name:string)=>this.map!.querySelector<HTMLElement>('[data-'+name+']')!
      this.mapped={map:course.map,seats:[find('seat-1'),find('seat-2')],rivals:find('rivals'),last:['',''],rivalTime:-1}
    }
    const mapped=this.mapped
    const {track,time}=a
    a.racers.slice(0,2).forEach((r,i)=>{
      const {position,forward,right}=track.at(r.distance,this.mapFrame)
      const yaw=(Math.atan2(forward.x,-forward.z)+r.yaw)*180/Math.PI
      const transform='translate('+mapped.map(position.x+right.x*r.lateral,position.z+right.z*r.lateral)+')rotate('+yaw.toFixed(1)+')'
      if(transform!==mapped.last[i]) {
        mapped.last[i]=transform
        mapped.seats[i].setAttribute('transform',transform)
      }
    })
    // Rivals as one path of round dots, twenty times a second.
    if(time>=mapped.rivalTime && time-mapped.rivalTime<.05) return
    mapped.rivalTime=time
    let dots=''
    for(const r of a.racers.slice(2,localGridSize)) {
      if(r.finished!==null && time-r.finished>3) continue
      const {position,right}=track.at(r.distance,this.mapFrame)
      dots+='M'+mapped.map(position.x+right.x*r.lateral,position.z+right.z*r.lateral)+'h0'
    }
    mapped.rivals.setAttribute('d',dots)
  }

  update(a:Race,b:Race,first:SeatHints,second:SeatHints,frame?:SplitFrame) {
    this.first.update(a,b,first)
    this.second.update(b,a,second)
    if(this.layout==='stack') return
    if(frame && this.layout==='dynamic') this.frame(frame)
    this.drawMap(a)
  }

  dispose() { this.root.remove() }
}
