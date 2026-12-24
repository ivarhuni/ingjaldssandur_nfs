import { courseAir, courseMoment, modeFilm, moving, runFilm, stopFilm, type Moving } from './course-films'
import { menuPicture } from './menu-pictures'
import './mode-window.css'

// The large window beside the list of modes. It shows the one with the focus as
// it is played, and that mode's sticker sits on its corner.
const three = (...ids: string[]): Moving => ({...courseAir(ids[0])!, films: ids.flatMap(id => courseAir(id)!.films)})
const shows: Record<string, () => Moving> = {
  arena: () => modeFilm('arena'),
  drift: () => modeFilm('drift'),
  training: () => courseAir('training')!,
  tour: () => courseAir('saebol')!,
  map: () => three('hals', 'astun', 'saebol-3'),
  pass: () => courseMoment('brekka')!,
  trial: () => modeFilm('trial'),
  lan: () => courseMoment('hraun')!,
}
export const modesShown = Object.keys(shows)

export function modeWindow(active: string) {
  return `<div class="mode-window" aria-hidden="true">${modesShown.map(mode =>
    `<div class="mode-pane${mode === active ? ' on' : ''}" data-mode="${mode}">${moving(shows[mode]())}${menuPicture(mode)}</div>`).join('')}</div>`
}

/** The window follows the focus. Returns its end. */
export function followModes(root: HTMLElement, motion = true) {
  const panes = [...root.querySelectorAll<HTMLElement>('.mode-pane')]
  let now = panes.find(pane => pane.classList.contains('on')), wait = 0
  const film = (pane?: HTMLElement) => pane?.querySelector<HTMLElement>('.film')
  const run = () => {
    clearTimeout(wait)
    // Whoever hurries past does not start a film.
    if (motion) wait = window.setTimeout(() => { if (root.isConnected) runFilm(film(now)) }, 160)
  }
  const follow = (e: Event) => {
    const mode = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act
    const next = panes.find(pane => pane.dataset.mode === mode)
    if (!next || next === now) return
    stopFilm(film(now))
    now?.classList.remove('on')
    now = next
    now.classList.add('on')
    run()
  }
  root.addEventListener('focusin', follow)
  run()
  return () => {
    clearTimeout(wait)
    root.removeEventListener('focusin', follow)
    stopFilm(film(now))
  }
}
