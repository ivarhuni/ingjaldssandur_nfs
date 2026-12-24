import { carPicture, type Dress } from './car-shots'
import { hasTallCab } from './cars'
import { courseAir, moving, runFilm, tipFilm, tips, warmFilm, type Tip } from './course-films'
import { driverPortrait } from './driver-art'
import { EASE_IN } from './flow'
import type { SkyLight } from './sky'
import type { Car } from './types'
import './course-films.css'
import './loading-show.css'

// The way from a menu to a road is part of the show: the course from the air
// while its line runs out from the flag, the driver and the machine rolling
// in, and one trick of the race as a moving picture. Everything that moves is
// a film or a transform, so it goes on while the course is being built.

export interface ShowSeat extends Dress { driver?:string, name?:string, car:Car }
export interface Show {
  title:string
  /** The course from the air. Without one the painted valley stays behind the machine. */
  course?:string, light:SkyLight, winter?:boolean
  laps?:number
  seats:readonly ShowSeat[]
  /** The button of the trick, on the device in use. */
  key?(tip:Tip):string
  /** A second try of the same race: no curtain, straight back in. */
  again?:boolean
  /** Said to a screen reader. */
  spoken?:string
}

const text=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!))
const flag='<svg viewBox="0 0 22 24"><path d="M3 1.6V23" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M4 2.4Q9 .4 12.6 2.6T21 2.6V13.4Q16.4 15.2 12.6 13.2T4 13.4Z" fill="#fff"/><path fill="#0a1626" d="M4 2.4Q6.2 1.4 8.3 1.5V7L4 7.9ZM12.6 2.6Q14.8 3.8 17 3.7V9Q14.8 9 12.6 7.9ZM8.3 7Q10.4 6.9 12.6 7.9V13.2Q10.4 12.1 8.3 12.2ZM17 9Q19 9 21 8V13.4Q19 14.2 17 14.1Z"/></svg>'

let turn=0
/** The tricks take turns, so three races teach all three. */
export const nextTip=()=>tips[turn++%tips.length]

export function loadingShow({title,course,light,winter,laps,seats,key,again,spoken}:Show) {
  const air=course ? courseAir(course,light,winter) : undefined
  const tip=again || !air ? undefined : nextTip(), cap=tip && key?.(tip)
  return `<section class="show${again?' again':''}${air?'':' no-air'}" data-seats="${seats.length}" role="status" aria-label="${text(spoken??title)}">
    ${air?moving(air,'show-air'):''}<div class="show-shade"></div>
    <div class="show-name" style="--n:${Math.max(4,title.length)}"><h2>${text(title)}</h2>${laps?`<div class="show-laps">${flag.repeat(laps)}</div>`:''}</div>
    <div class="show-grid">${seats.map((seat,i)=>`<figure data-seat="${i}"${hasTallCab(seat.car)||seat.car.id==='rover'?' data-tall':''}>
      ${seat.driver?`<span class="show-face">${driverPortrait(seat.driver)}</span>`:''}
      <i class="show-floor"></i>${carPicture(seat.car,seat,'show-car')}
      ${seat.name?`<figcaption>${text(seat.name)}</figcaption>`:''}</figure>`).join('')}</div>
    ${tip?`<div class="show-tip" data-tip="${tip}">${moving(tipFilm(tip))}${cap?`<kbd class="${cap.length>2?'is-wide':''}">${text(cap)}</kbd>`:''}</div>`:''}
  </section>`
}

/** The film for a race that may start soon. */
export function warmShow(course:string,light:SkyLight,winter:boolean) {
  warmFilm(courseAir(course,light,winter)?.films[0])
}

/** Every second of it is here, and it is moving. */
export const whole=(film:Pick<HTMLVideoElement,'duration'|'buffered'|'currentTime'>)=>
  film.currentTime>0 && film.buffered.length>0 && film.buffered.end(film.buffered.length-1)>=film.duration-.12

const pads=()=>[...navigator.getGamepads?.()??[]].some(pad=>pad?.buttons.some(b=>b.pressed))
let opened=0, skipped=false
const wait=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms))

/** Start the films of a loading screen that was just drawn. Resolves when it is on the glass and the building may begin. */
export async function openShow(ui:HTMLElement, motion=true) {
  const show=ui.querySelector<HTMLElement>('.show')
  opened=performance.now()
  skipped=!show || !motion || show.classList.contains('again')
  const paint=()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
  if(!show || skipped) return paint()
  const film=runFilm(show.querySelector<HTMLElement>('.show-air'),false)
  const trick=runFilm(show.querySelector<HTMLElement>('.show-tip .film'))
  // The build holds the page for a while. A film reads its file on that same
  // thread and then plays on without it, so the whole of it comes first.
  const until=performance.now()+650, films=[film,trick].filter(video=>!!video)
  do await wait(16); while(performance.now()<until && !films.every(whole))
  return paint()
}

/** How long the show stands even when the course is ready at once. Any press ends it. */
export const least=2100
export async function showSeen() {
  if(skipped) return
  let held=pads()
  const press=()=>{skipped=true}
  addEventListener('keydown',press,{once:true})
  addEventListener('pointerdown',press,{once:true})
  while(!skipped && performance.now()-opened<least) {
    await wait(16)
    const now=pads()
    if(now && !held) skipped=true
    held=now
  }
  removeEventListener('keydown',press)
  removeEventListener('pointerdown',press)
}

/** The race is ready under it: the camera dives through the picture and the race is there. */
export function leaveShow(ui:HTMLElement, motion=true) {
  const show=ui.querySelector<HTMLElement>('.show')
  if(!show || !motion || document.hidden) return
  const ghost=document.createElement('div')
  ghost.className='show-ghost'
  ghost.setAttribute('aria-hidden','true')
  ghost.append(show)
  document.documentElement.append(ghost)
  const quick={duration:190,easing:EASE_IN,fill:'forwards'} as const
  for(const part of show.querySelectorAll('.show-name,.show-tip')) part.animate({translate:['0 0',part.matches('.show-tip')?'6vw 0':'-6vw 0'],opacity:[1,0]},quick)
  // It drives on out of the picture, nose first.
  show.querySelector('.show-grid')?.animate({translate:['0 0','-62vw 3vh']},{duration:400,easing:EASE_IN,fill:'forwards'})
  const out=ghost.animate({opacity:[1,1,0],offset:[0,.25,1]},{duration:460,easing:'ease-in',fill:'forwards'})
  show.querySelector('.show-air')?.animate({scale:['1','1.32']},{duration:460,easing:EASE_IN,fill:'forwards'})
  void out.finished.finally(()=>{
    for(const video of ghost.querySelectorAll('video')) video.pause()
    ghost.remove()
  }).catch(()=>{})
}
