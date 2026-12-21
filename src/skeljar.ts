import type { DriftRun } from './drift-run'
import type { FieldContext } from './field'
import { tr } from './i18n'
import { goldStar } from './kappalisti-board'

const shell=`<svg viewBox="0 0 56 53" aria-hidden="true" stroke-linejoin="round">
  <path class="fan" d="M10 43 12 36Q-1 29 4 19Q3 13 11 12Q11 6 19 7Q27-1 36 6Q44 5 45 12Q53 12 53 20Q58 28 44 36L47 43 35 44Q28 54 21 44Z"
    stroke="currentColor" stroke-width="3"/>
  <path class="ribs" d="M27 43 11 17M27 42 20 10M29 42 35 10M30 43 44 17M17 39Q29 34 39 39" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
</svg>`

// A pearl for a clean gate. The whole shell lights up for a sideways pass.
export function shells(gates:readonly unknown[]) {
  return `<div class="shell-tray">${gates.map(()=>shell).join('')}</div>`
}

export function shellHud(ctx:FieldContext,run:DriftRun) {
  const root=document.createElement('div')
  root.className='rival-shells'
  root.innerHTML=`${shells(run.gates)}
    <svg class="shell-arrow" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M4 17H26V7L45 24 26 41V31H4Z" fill="currentColor" stroke="#0c2133" stroke-width="4" stroke-linejoin="round"/>
    </svg>
    <div class="shell-goal"><i></i><svg viewBox="0 0 80 80" aria-hidden="true">${goldStar}</svg></div>
    <div class="drift-instruction">${tr('Slide between the flags','Renndu þér milli fánanna')}</div>`
  const row=root.querySelectorAll('.shell-tray svg')
  const arrow=root.querySelector<SVGSVGElement>('.shell-arrow')!
  const bar=root.querySelector<HTMLElement>('.shell-goal i')!
  const hint=root.querySelector<HTMLElement>('.drift-instruction')!
  ctx.hud.append(root)
  let seen=-1,turn=-1
  function update() {
    if(seen!==run.next) {
      seen=run.next
      row.forEach((el,i)=>el.setAttribute('class',i===seen?'next':run.gates[i].result))
      const passed=run.gates[seen-1]?.result
      if(passed==='linked'||passed==='passed')ctx.chime?.(passed==='linked'?880:660)
    }
    const gate=run.gates[run.next], dx=gate?gate.side-run.lateral:0
    const degrees=Math.abs(dx)<1.9?-90:dx<0?-180:0
    if(turn!==degrees) {
      arrow.style.transform='rotate('+degrees+'deg)'
      turn=degrees
    }
    hint.hidden=run.elapsed>3
    const fill=Math.min(1,run.score/run.venue.target)
    bar.style.transform='scaleX('+fill.toFixed(3)+')'
    root.classList.toggle('won',fill===1)
  }
  return {update,remove:()=>root.remove()}
}
