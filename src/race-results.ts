import { raceOrder, type CupStanding } from './cup'
import { tr } from './i18n'
import { clock } from './profile'
import type { Racer } from './types'

type Adjust = (action:string, label:string, value:string) => string
type Row = { seat:number, model:string, result:string, badge?:string }

export function placeName(place:number) {
  const ending = place >= 11 && place <= 13 ? 'th' : (['th','st','nd','rd'][place % 10] ?? 'th')
  return tr(place+ending+' place', place+'. sæti')
}

export function raceNumber(seat:number) {
  return '#'+String(seat+1).padStart(2,'0')
}

// `mark` is the player's Tailwind badge, or nothing.
export function quickStandings(racers:readonly Racer[], adjust:Adjust, mark='') {
  const rows = raceOrder(racers).map(({racer,seat})=>({
    seat, model:racer.car.model, badge:seat===0 ? mark : '',
    result:`<strong>${racer.finished===null ? tr('Racing','Í keppni') : clock(racer.finished)}</strong>`,
  }))
  return board(rows, tr('Race results','Úrslit'), adjust)
}

export function cupStandings(order:readonly CupStanding[], championBadge:string, adjust:Adjust, mark='') {
  const rows = order.map(({seat,car,earned,points})=>({
    seat, model:car.model, badge:seat===1 ? championBadge : seat===0 ? mark : '',
    result:`<small>+${earned}</small><strong>${points} ${tr('pts','stig')}</strong>`,
  }))
  return board(rows, tr('Cup standings','Staðan í bikarnum'), adjust)
}

// Lead with the winner and three positions around the player. The regular
// menu arrows page through the entire field without moving focus or scrolling
// the primary action off the screen. Four-seat checkpoints need no pager.
function board(entries:Row[], title:string, adjust:Adjust) {
  const total = entries.length
  const mine = entries.findIndex(row=>row.seat===0)
  const rows = entries.map(({seat,model,result,badge},i)=>{
    const name = seat===0 ? tr('You','Þú') : raceNumber(seat)
    return `<div class="${seat===0?'me':''}" data-seat="${seat}"><b>${i+1}</b>
      <span><em>${name}</em> ${model}${badge??''}</span> ${result}</div>`
  })
  if (total<=4) return `<div class="standings">${rows.join('')}</div>`
  const start = Math.max(1,Math.min(total-3,mine-1))
  const nearby = rows[0]+rows.slice(start,start+3).join('')
  const label = tr('You','Þú')+' · '+(mine+1)+'/'+total
  const pages = [{label, html:nearby}]
  for (let i=start===1 ? 4 : 0; i<total; i+=4) {
    pages.push({ label:`${i+1}–${Math.min(i+4,total)} / ${total}`, html:rows.slice(i,i+4).join('') })
  }
  return `<section class="race-board" data-page="0">
    ${adjust('standings-page',title,`<span aria-live="polite">${label}</span>`)}
    <div class="standings">${nearby}</div>
    ${pages.map(page=>`<template data-label="${page.label}">${page.html}</template>`).join('')}
  </section>`
}

export function changeStandings(ui:HTMLElement, delta:number) {
  const board = ui.querySelector<HTMLElement>('.race-board')
  if (!board) return
  const pages = board.querySelectorAll<HTMLTemplateElement>('template')
  const index = (Number(board.dataset.page)+delta+pages.length)%pages.length
  board.dataset.page = String(index)
  board.querySelector('.standings')!.replaceChildren(pages[index].content.cloneNode(true))
  board.querySelector('[aria-live]')!.textContent = pages[index].dataset.label!
}
