import { carPicture, type Dress } from './car-shots'
import { moving, runFilm, stopFilm, type Moving } from './course-films'
import { placeMetal, trophyShot, trophyTurn, type Metal } from './cup-shots'
import { POP } from './flow'
import type { MenuCue } from './menu-sound'
import type { Car } from './types'
import './award-show.css'

// The end of a race as a show. The whole field stands on one board, every row
// comes up where it belongs, and the metal lands beside the number. The real,
// final page is there from the first moment: a press goes on to the next race
// at any time.

/** The turning cup for the winner, a still in silver or bronze, nothing after that. */
export function awardCup(metal: Metal | undefined) {
  if (!metal) return ''
  const shot: Moving = metal === 'gold' ? trophyTurn : { films: [], still: trophyShot(metal), tone: '' }
  return `<span class="award-cup" data-metal="${metal}" aria-hidden="true">${moving(shot)}</span>`
}
export const placeCup = (place: number) => awardCup(placeMetal(place))

export interface AwardRow {
  seat: number
  car: Car
  /** Who is at the wheel, for the people at the pads. */
  name: string
  model: string
  /** The driver's own paint and plate. */
  dress?: Dress
  /** Which pad: 0 or 1. Everyone else has none. */
  player?: number
  badge?: string
  /** The time, or what the round gave. */
  time?: string
  points?: { total: number, earned: number, unit: string }
  /** The second colour of the machine, along the edge of the row. */
  mark?: string
}

export function awardBoard(rows: readonly AwardRow[], label: string) {
  return `<div class="standings award-board" role="group" aria-label="${label}" data-size="${rows.length}">${rows.map((row, i) => {
    const { seat, car, name, model, dress, player, badge = '', time, points, mark } = row
    return `<div class="${player === undefined ? '' : 'me'}" data-seat="${seat}"${player === undefined ? '' : ` data-player="${player}"`}${mark ? ` style="--mark:${mark}"` : ''}><b>${i + 1}</b>${carPicture(car, dress)}
      <span><em>${name}</em> ${model}${badge}</span> ${points ? `<small>+${points.earned}</small><strong>${points.total} ${points.unit}</strong>` : `<strong>${time ?? ''}</strong>`}</div>`
  }).join('')}</div>`
}

/** The next race as a picture of itself: one press and it begins. */
export function nextCard(action: string, label: string, name: string, shot: Moving | undefined, arrow: string) {
  return `<button data-act="${action}" class="action next-card">${shot ? moving(shot) : ''}<span>${label}<small>${name}</small></span><i>${arrow}</i></button>`
}

/** The end of a game that is no race: its picture, what it gave, and once more. */
export function playShow(sticker: string, title: string, score: string, pair: boolean, menu: string) {
  return `<section class="overlay awards play-results"><div class="award-lead"><header class="award-title">${sticker ? `<span class="award-cup award-sticker" aria-hidden="true">${sticker}</span>` : ''}
    <h2>${title}</h2>${pair ? '<ol class="arena-results"></ol>' : `<div class="time">${score}</div>`}<p class="award-line field-summary"${pair ? ' hidden' : ''}></p></header><nav class="menu">${menu}</nav></div></section>`
}

/** The courses of a cup, each with the place it gave. */
export function awardLegs(legs: readonly { name: string, still?: string, place?: number }[]) {
  const at = legs.filter(leg => leg.place).length - 1
  return `<ol class="award-legs" aria-hidden="true">${legs.map(({ still, place }, i) =>
    `<li class="${i === at ? 'now' : place ? 'done' : ''}">${still ? `<img src="${still}" alt="" draggable="false">` : ''}${place ? `<b data-place="${place}">${place}</b>` : ''}</li>`).join('')}</ol>`
}

export interface AwardVoice { cue(name: MenuCue, value?: number, delaySeconds?: number): void, thump?(strong: number): void }
/** Milliseconds until the last row of the board is up. Then the metal lands. */
export const dealt = 600

/** Play the show over the finished page. Returns its end, which leaves the page as it was written. */
export function runAwards(root: HTMLElement, voice: AwardVoice, motion = true): () => void {
  const films = [...root.querySelectorAll<HTMLElement>('.award-cup .film,.next-card .film')], rows = [...root.querySelectorAll<HTMLElement>('.award-board>div')]
  const cups = [...root.querySelectorAll<HTMLElement>('.award-cup')], all: Animation[] = [], timers: number[] = []
  let ended = false
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms))
  if (motion) {
    // The cup lands, stands there for a second, and turns.
    for (const film of films) if (film.dataset.film) {
      if (film.closest('.award-cup')) later(rows.length ? dealt + 400 : 80, () => runFilm(film, true, 1200))
      else later(900, () => runFilm(film))
    }
    if (rows.length) {
      rows.forEach((row, i) => all.push(row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 60 + 340 * i / rows.length, fill: 'backwards' })))
      for (const row of rows) if (row.classList.contains('me')) all.push(row.animate([{ scale: '1.045' }, { scale: '1' }], { duration: 260, delay: dealt, easing: POP }))
      for (const cup of cups) all.push(cup.animate([{ transform: 'translateY(-9vh) scale(1.25) rotate(-7deg)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: dealt, easing: POP, fill: 'backwards' }))
      voice.cue('deal', .8, .1)
      later(dealt, () => {
        voice.cue(cups.length ? 'slam' : 'land')
        voice.thump?.(cups.length ? .8 : .35)
      })
    }
  }
  return () => {
    if (ended) return
    ended = true
    timers.forEach(clearTimeout)
    for (const animation of all) animation.finish()
    films.forEach(stopFilm)
  }
}
