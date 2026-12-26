import { driverPortrait } from './driver-art'
import { tr } from './i18n'
import { ladder, rungs, type Ladder, type Rung } from './kappalisti'
import { boardArt, boardTitle, chalk, motorSketch, rivalName } from './kappalisti-board'
import { rivalCourse } from './rival-run'

const flag=`<svg aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="3">
  <path d="M5 34V5q6-4 13-1t13-1v18q-6 4-13 1t-13 1"/>
  <path fill="currentColor" stroke="none" d="M6 5l8-1v9l8 1V5h8v8l-8 1v9l-8-1v-9H6Z"/></svg>`
export const ladderEntry=()=>`<button class="sh-door" data-act="ladder" aria-label="${boardTitle()}">${flag}</button>`
const banner=(n:Rung)=>{
  const colour=chalk[n]
  const faces=ladder[n].drivers.map(id=>driverPortrait(id)).join('')
  return `<div class="rival-poster" style="--chalk:${colour}" aria-hidden="true">
    <div class="rival-portraits">${faces||whiteCar}</div>
    <div class="rival-name"><strong>${rivalName(n)}</strong></div>
    <div class="rival-track">${flag}${rivalCourse(n)}</div></div>`
}
const whiteCar=`<svg viewBox="0 0 180 110" fill="none" stroke-linejoin="round" stroke-linecap="round">
  <g transform="translate(22 19)">${motorSketch(1)}</g></svg>`

export function ladderScreen(marks:Ladder,selected:Rung,earned?:Rung) {
  return `<section class="slate-room">
    <div class="slate-spot">${banner(selected)}</div>
    <nav class="slate" aria-label="${boardTitle()}">
    ${boardArt(marks,earned)}
    ${rungs.map(n=>{
      const status=marks[n]==='gold'?tr('Gold star','Gullstjarna'):marks[n]?tr('Finished','Lokið'):tr('Race','Keppa')
      return `<button data-act="rival-${n}" data-rung="${n}" aria-label="${rivalName(n)} · ${rivalCourse(n)} · ${status}"
        style="top:${(15+(n-1)*97)/8.4}%">
        <svg aria-hidden="true" viewBox="0 0 700 97" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <path d="M6 50 24 37v26Z" fill="white"/>
          <path d="M22 6Q303 2 677 7L685 90 21 91 15 10Z" stroke="#fffde5" stroke-width="4"/>
          <path d="M25 87 675 86" stroke="#f6734d" stroke-width="6"/>
        </svg>
      </button>`
    }).join('')}</nav></section>`
}

export function mountLadder(root:HTMLElement) {
  const spot=root.querySelector('.slate-spot')!
  root.querySelector('.slate')!.addEventListener('focusin',event=>{
    const n=Number((event.target as HTMLElement).dataset.rung) as Rung
    if(rungs.includes(n))spot.innerHTML=banner(n)
  })
}
