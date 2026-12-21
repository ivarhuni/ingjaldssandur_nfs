import { driverPortrait } from './driver-art'
import { rivalDriver } from './kappalisti'
import type { StoryControls } from './story-controls'
import type { Hud } from './hud'
import type { Race } from './race'
import { tr } from './i18n'

// Keep the same turn, backup, item and brake advice as an assisted race.
// The player's amber car moves toward the flag as it passes the field.
// Each lap leaves one more flag up. The speed dial keeps its needle.
const flag=`<svg viewBox="0 0 30 30" aria-hidden="true" fill="currentColor">
  <path d="M4 28V3H26V19H7V28Z"/>
  <path fill="#092032" d="M7 5H13V11H7ZM19 5H25V11H19ZM13 11H19V17H13Z"/></svg>`

export function raceRow(race:Race) {
  return `<div class="chalk-laps" aria-label="${tr('Laps','Hringir')}">
    ${flag.repeat(race.track.laps)}</div>
    <div class="chalk-grid" aria-label="${tr('Position','Sæti')}">
    ${race.racers.map(()=>'<i></i>').join('')}</div>`
}

export function rivalHud(container:HTMLElement,race:Race,hud:Pick<Hud,'update'|'dispose'>,crew:Pick<StoryControls,'driver'>) {
  const root=container.querySelector<HTMLElement>('.race-hud')!
  root.classList.add('rival-hud')
  const standing=root.querySelector<HTMLElement>('.hud-standing')!
  if(!root.classList.contains('hud-descent')) {
    const row=document.createElement('div')
    row.className='chalk-race'
    row.innerHTML=raceRow(race)
    standing.append(row)
  }
  const lights=document.createElement('span')
  lights.className='start-lights'
  lights.innerHTML='<i></i><i></i><i></i>'
  root.querySelector('.hud-count')!.append(lights)
  const flags=standing.querySelectorAll('.chalk-laps svg')
  const marks=standing.querySelectorAll('.chalk-grid i')
  const badge=root.querySelector('.hud-driver')
  let lastLap=-1,place=-1,lamps=-1,driver=crew.driver
  function point(r:Race) {
    // A pause can put the helper behind the wheel. Retain the enamel
    // on the nameplate and the current race's car, pace and item state.
    if(badge && driver!==crew.driver) {
      driver=crew.driver
      badge.querySelector('svg')!.outerHTML=driverPortrait(driver)
      badge.querySelector('span')!.textContent=rivalDriver(driver).name
    }
    if(flags.length && lastLap!==r.lap) {
      lastLap=r.lap
      flags.forEach((el,i)=>el.classList.toggle('up',i<lastLap))
    }
    if(marks.length && place!==r.position) {
      place=r.position
      marks.forEach((el,i)=>el.classList.toggle('mine',i===place-1))
    }
    if(lamps===0)return
    const count=Math.max(0,Math.ceil(r.countdown))
    if(count!==lamps) {
      lamps=count
      ;[...lights.children].forEach((el,i)=>el.classList.toggle('lit',i<4-count))
    }
  }
  point(race)
  return {update(r:Race) {hud.update(r);point(r)},dispose:()=>hud.dispose()}
}
