import { carPicture, type Dress } from './car-shots'
import { moving, runFilm, stopFilm, type Moving } from './course-films'
import { placeMetal, trophyShot, trophyTurn, type Metal } from './cup-shots'
import { EASE_OUT, POP } from './flow'
import type { MenuCue } from './menu-sound'
import type { Car } from './types'
import './award-show.css'

// The end of a race as a show. The whole field stands on one board in the
// order it had before; then points are counted, everyone climbs or falls to
// the new place, and the metal lands beside the number. The real, final page
// is there from the first moment: the climb only plays over it, and a press
// goes on to the next race at any time.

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
  /** The place before this race. */
  from: number
  /** The second colour of the machine, along the edge of the row. */
  mark?: string
}

export function awardBoard(rows: readonly AwardRow[], label: string) {
  return `<div class="standings award-board" role="group" aria-label="${label}" data-size="${rows.length}">${rows.map((row, i) => {
    const { seat, car, name, model, dress, player, badge = '', time, points, from, mark } = row
    return `<div class="${player === undefined ? '' : 'me'}" data-seat="${seat}"${player === undefined ? '' : ` data-player="${player}"`} data-from="${from}"${mark ? ` style="--mark:${mark}"` : ''}><b>${i + 1}</b>${carPicture(car, dress)}
      <span><em>${name}</em> ${model}${badge}</span> ${points ? `<small>+${points.earned}</small><strong data-total="${points.total}" data-earned="${points.earned}">${points.total} ${points.unit}</strong>` : `<strong>${time ?? ''}</strong>`}</div>`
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

/** The order before a round: by the points that were there, then as they stand now. */
export function placesBefore(rows: readonly { seat: number, points: number, earned: number }[], players = 1) {
  const before = rows.map(row => row.points - row.earned)
  if (before.every(points => !points)) return gridPlaces(rows.map(row => row.seat), players)
  const order = rows.map((_, i) => i).sort((a, b) => before[b] - before[a] || a - b)
  return rows.map((_, i) => order.indexOf(i) + 1)
}
/** At the start the people sit in the last row, everyone else in the order of the seats. */
export function gridPlaces(seats: readonly number[], players = 1) {
  const order = [...seats].sort((a, b) => Number(a < players) - Number(b < players) || a - b)
  return seats.map(seat => order.indexOf(seat) + 1)
}

export interface AwardVoice { cue(name: MenuCue, value?: number, delaySeconds?: number): void, step(): void, thump?(strong: number): void }
const climbAt = 620, slow = (t: number) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2

/** How long the climb takes: longer the further the people move. */
export const climbTime = (steps: number) => 520 + Math.min(11, steps) * 95

/** Play the show over the finished page. Returns its end, which leaves the page as it was written. */
export function runAwards(root: HTMLElement, voice: AwardVoice, motion = true): () => void {
  const board = root.querySelector<HTMLElement>('.award-board'), films = [...root.querySelectorAll<HTMLElement>('.award-cup .film,.next-card .film')]
  const all: Animation[] = [], timers: number[] = []
  let frame = 0, ended = false
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms))
  if (motion) for (const film of films) if (film.dataset.film) later(film.closest('.award-cup') ? 80 : 900, () => runFilm(film))
  const rows = board ? [...board.children] as HTMLElement[] : []
  const from = rows.map(row => Number(row.dataset.from)), mine = rows.findIndex(row => row.classList.contains('me'))
  const totals = rows.map(row => row.querySelector<HTMLElement>('[data-total]')), written = totals.map(el => el?.textContent ?? '')
  const places = rows.map(row => row.querySelector('b')!), steps = Math.max(0, ...rows.map((row, i) => row.classList.contains('me') ? Math.abs(from[i] - i - 1) : 0))
  const settle = () => {
    rows.forEach((row, i) => { row.style.removeProperty('transform'); places[i].textContent = String(i + 1); if (totals[i]) totals[i]!.textContent = written[i] })
    board?.removeAttribute('data-climbing')
  }
  const land = () => {
    settle()
    const metal = root.querySelector<HTMLElement>('.award-cup')
    voice.cue(metal ? 'slam' : 'land')
    voice.thump?.(metal ? .8 : .35)
    for (const row of board?.querySelectorAll<HTMLElement>('.me') ?? []) all.push(row.animate([{ scale: '1.045' }, { scale: '1' }], { duration: 260, easing: POP }))
    for (const cup of root.querySelectorAll('.award-cup')) all.push(cup.animate([{ transform: 'translateY(-9vh) scale(1.25) rotate(-7deg)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: POP }))
  }
  if (motion && rows.length && rows.every((_, i) => from[i] > 0)) {
    board!.dataset.climbing = ''
    const place = (e: number) => {
      const now = from.map((f, i) => f + (i + 1 - f) * e), order = now.map((_, i) => i).sort((a, b) => now[a] - now[b])
      rows.forEach((row, i) => { row.style.transform = `translateY(${((now[i] - i - 1) * 100).toFixed(2)}%)` })
      order.forEach((row, at) => { const text = String(at + 1); if (places[row].textContent !== text) places[row].textContent = text })
      totals.forEach((el, i) => { if (el) { const total = Number(el.dataset.total), text = written[i].replace(/^\d+/, String(Math.round(total - Number(el.dataset.earned) * (1 - e)))); if (el.textContent !== text) el.textContent = text } })
      return order.indexOf(mine)
    }
    let at = place(0)
    // The cup waits until the place is won.
    for (const cup of root.querySelectorAll('.award-cup')) all.push(cup.animate([{ opacity: 0 }, { opacity: 0 }], { duration: climbAt + climbTime(steps) + 40, fill: 'backwards' }))
    rows.forEach((row, i) => all.push(row.animate([{ translate: '7vw 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 280, delay: 90 + from[i] * 24, easing: EASE_OUT, fill: 'backwards' })))
    voice.cue('deal', .8, .1)
    const start = performance.now() + climbAt, length = climbTime(steps)
    const tick = (time: number) => {
      if (ended) return
      const t = Math.max(0, Math.min(1, (time - start) / length))
      if (t > 0) { const next = place(slow(t)); if (next !== at) { at = next; voice.step() } }
      if (t < 1) frame = requestAnimationFrame(tick); else land()
    }
    frame = requestAnimationFrame(tick)
  }
  return () => {
    if (ended) return
    ended = true
    cancelAnimationFrame(frame)
    timers.forEach(clearTimeout)
    for (const animation of all) animation.finish()
    settle()
    films.forEach(stopFilm)
  }
}
