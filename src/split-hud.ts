import { powerIcon, type Slot } from './hud-item-art'
import { driftPercent } from './hud-powers'
import { tr } from './i18n'
import { clock } from './profile'
import type { Race } from './race'
import { itemName } from './race-items'
import './split-hud.css'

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

function seat(number:1|2) {
  const root=document.createElement('section')
  root.className='split-hud-seat'
  root.setAttribute('aria-label',tr('Player ','Leikmaður ')+number)
  root.innerHTML=`
    <div class="split-hud-standing">
      <strong aria-hidden="true">P${number}</strong>
      <div>${tr('Position','Sæti')}<div><b data-place></b><span>/</span><small data-grid></small></div></div>
      <div>${tr('Lap','Hringur')}<div><b data-lap></b><span>/</span><small data-laps></small></div></div>
    </div>
    <div class="split-hud-draw" data-draw>
      <div><b data-prize></b><div data-ready>${tr('Use','Nota')} <kbd data-key></kbd></div></div>
      <span data-icon></span>
    </div>
    <div class="split-hud-instruments">
      <div>${gauge('nitro',tr('Nitro','Nitró'))}${gauge('drift',tr('Drift','Skrið'))}</div>
      <div class="split-hud-speed"><b data-speed></b> km/h</div>
    </div>
    <div class="split-hud-start" data-start><b data-count></b><span data-device></span></div>
    <div class="split-hud-arrival" data-arrival role="status" hidden>
      <b>${tr('Finished','Í marki')}</b><strong data-time></strong>
      <span data-wait>${tr('Waiting for Player ','Bíðum eftir leikmanni ')}${3-number}</span>
    </div>`
  const find=(name:string)=>root.querySelector<HTMLElement>('[data-'+name+']')!
  const place=find('place'), grid=find('grid'), lap=find('lap'), laps=find('laps')
  const speed=find('speed'), nitro=find('nitro'), drift=find('drift')
  const draw=find('draw'), prize=find('prize'), ready=find('ready'), key=find('key'), icon=find('icon')
  const start=find('start'), count=find('count'), device=find('device')
  const arrival=find('arrival'), time=find('time'), wait=find('wait')
  let shown:Slot|undefined
  function update(race:Race, other:Race, controller:string, hint:string) {
    write(place,String(race.position))
    write(grid,String(race.racers.length))
    write(lap,String(race.lap))
    write(laps,String(race.track.laps))
    const finished=race.player.finished
    hide(arrival,finished===null)
    if (finished!==null) {
      write(time,clock(finished))
      hide(wait,other.player.finished!==null)
      return
    }
    hide(start,race.countdown<=0 && race.time>=.56)
    if (!start.hidden) {
      write(count,race.countdown>0?String(Math.ceil(race.countdown)):tr('Go!','Áfram!'))
      write(device,controller)
    }
    write(speed,String(Math.round(race.player.speed*3.6)))
    level(nitro,Math.round(race.nitro*100))
    level(drift,driftPercent(race))
    nitro.classList.toggle('is-active',race.player.boost)
    drift.classList.toggle('is-active',race.miniTurbo>0 || !!race.driftExit || race.driftTier>0)

    // Both races expose their own local driver as items.player. Never
    // reveal the outcome while that driver's cog is still turning.
    const state=race.items.player
    const slot=state.rolling>0?'rolling':state.held ?? 'cog'
    if (shown!==slot) {
      shown=slot
      draw.dataset.slot=slot
      ready.hidden=slot==='cog' || slot==='rolling'
      icon.innerHTML=powerIcon(slot==='rolling'?'cog':slot)
      write(prize,slot==='cog'?tr('No item','Enginn hlutur'):
        slot==='rolling'?tr('Drawing…','Dregið…'):itemName(slot))
    }
    write(key,hint)
  }
  return {root,update}
}

export class SplitHud {
  private readonly first=seat(1)
  private readonly second=seat(2)
  private readonly root=document.createElement('div')

  constructor(host:HTMLElement) {
    this.root.className='split-hud'
    this.root.append(this.first.root,this.second.root)
    host.append(this.root)
  }

  update(a:Race,b:Race,devices:readonly [string,string],hints:readonly [string,string]) {
    this.first.update(a,b,devices[0],hints[0])
    this.second.update(b,a,devices[1],hints[1])
  }

  dispose() { this.root.remove() }
}
