import { brandBadge } from './brand-badge'
import { driverPortrait } from './driver-art'
import { driverById, type DriverCard } from './drivers'
import type { Handicap } from './handicap'
import { handicapControl } from './handicap-view'
import { tr } from './i18n'
import { menuPicture } from './menu-pictures'
import { validPlate } from './plates'
import { statCard } from './stat-card'
import type { Car } from './types'
import { seatHalfName, type SplitChoice } from './split-layout'
import { splitLayoutPicture } from './split-layout-art'
import './stat-card.css'
import './split-setup.css'

// Keep a single focus stop per choice. Pointer users can also pick a direction.
const arrow=(delta?:-1|1)=>`<i${delta?` data-delta="${delta}"`:''} aria-hidden="true">
  <svg viewBox="0 0 20 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <path d="M6 4l8 8-8 8"/>
  </svg></i>`

function seat(n:1|2,card:DriverCard,car:Car,step:Handicap,layout:SplitChoice) {
  const driver=driverById(card.id)
  const plate=validPlate(card.plate) && card.plate!==driver.name ? card.plate : ''
  const player=tr('Player ','Leikmaður ')+n
  const half=seatHalfName(layout,n)
  const change=n===1?tr('Choose driver','Velja ökumann'):tr('Change driver','Skipta um ökumann')
  const vehicle=tr('Change vehicle','Skipta um farartæki')
  return `<section class="split-seat" data-player="${n}" aria-label="${player} · ${half}">
    <button data-act="split-driver${n}" class="split-driver${n===2?' adjust':''}"${n===2?' data-cycle="true"':''}
      aria-label="${player} · ${change} · ${driver.name}${plate?' · '+plate:''}">
      <span class="split-portrait" data-face="${driver.id}">${driverPortrait(driver.id)}
        <b>P${n}</b><span class="split-half" data-layout="${layout}">${half}</span>
        ${statCard(driver.id,step).replace('class="stat-card"','class="stat-card meters"')}
      </span>
      <span class="split-name">
        ${n===2?arrow(-1):''}
        <span>${driver.name}${plate?`<small>${plate}</small>`:''}</span>
        ${n===2?arrow(1):`<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round">
          <path d="M3 16 16 3q1-1 2 0l3 3q1 1 0 2L8 21l-6 1Z M14 5l5 5"/></svg></i>`}
      </span>
    </button>
    ${handicapControl('split-wind'+n,step,player)}
    <button data-act="split-car${n}" class="adjust split-car" data-cycle="true"
      aria-label="${player} · ${vehicle} · ${car.make} ${car.model} · ${car.year}">
      ${arrow(-1)}
      <span>${brandBadge(car)}<span><small>${car.make} · ${car.year}</small>${car.model}</span></span>
      ${arrow(1)}
    </button>
  </section>`
}

// The layout row (row, the menu's own adjust control) sits under the seats,
// so a parent sees how the screen will split before every race.
export function splitSetup(first:DriverCard,car:Car,second:DriverCard,other:Car,
  layout:SplitChoice='side',row='',handicaps:readonly [Handicap,Handicap]=[0,0],road=''):string {
  const layoutRow=row ? `<div class="split-layout-row">${splitLayoutPicture(layout)}${row}</div>` : ''
  return `<section class="split-setup" aria-label="${tr('Drivers and vehicles','Ökumenn og farartæki')}">
    ${seat(1,first,car,handicaps[0],layout)}
    ${seat(2,second,other,handicaps[1],layout)}
    <div class="split-launch">
      <div class="split-devices">
        ${menuPicture('pass')}
        <p>${tr('Two controllers or one and a keyboard. P1 confirms.','Tvær fjarstýringar eða ein og lyklaborð. P1 staðfestir.')}</p>
        <p>${tr('Shared keyboard','Sameiginlegt lyklaborð')} <b>P1</b> <kbd>WASD</kbd> <b>P2</b> <kbd aria-label="${tr('Arrow keys','Örvatakkar')}">← ↑ ↓ →</kbd></p>
      </div>
      ${road?`<div class="split-options">${layoutRow}${road}</div>`:layoutRow}
      <button class="action primary" data-act="split-go">${menuPicture('race')}
        <span>${tr('Start race','Hefja keppni')}</span>${arrow()}
      </button>
    </div>
  </section>`
}
