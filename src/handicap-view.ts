import { ChevronLeft, ChevronRight, Star, Wind } from 'lucide'
import { handicapLabel, handicapName, handicapSteps, type Handicap } from './handicap'
import { tr } from './i18n'
import { svg } from './stat-card'

// The Tailwind control and its badge. Strings, like the stat card, so every
// screen and the tests share them without a DOM. One star fills per step:
// a four-year-old counts stars, a grown-up reads the number.
const stars = handicapSteps.length - 1
const starsOf = (step: Handicap) => handicapSteps.indexOf(step)
const spoken = (step: Handicap, player: string) =>
  [player, handicapName(), handicapLabel(step), starsOf(step) + ' / ' + stars].filter(Boolean).join(' · ')

export function handicapControl(act: string, step: Handicap, player = '', look = '') {
  const lit = starsOf(step)
  const row = Array.from({ length: stars }, (_, i) =>
    '<span class="wind-star' + (i < lit ? ' on' : '') + '">' + svg(Star) + '</span>').join('')
  return '<button type="button" data-act="' + act + '" class="wind-control' + (look ? ' ' + look : '') + '" data-cycle="true" data-wind="' + step +
    '" data-player-name="' + player + '" aria-label="' + spoken(step, player) + '">' +
    '<i data-delta="-1" aria-hidden="true">' + svg(ChevronLeft) + '</i>' +
    '<span class="wind-body" aria-hidden="true"><span class="wind-name">' + svg(Wind) + '<b>' + handicapName() + '</b>' +
    '<em>' + handicapLabel(step) + '</em></span><span class="wind-stars">' + row + '</span></span>' +
    '<i data-delta="1" aria-hidden="true">' + svg(ChevronRight) + '</i></button>'
}

// The mark beside a boosted driver in the room, the results and the menu.
export function handicapBadge(step: Handicap = 0) {
  if (!step) return ''
  return '<span class="wind-badge" data-wind="' + step + '" role="img" aria-label="' + handicapName() + ' ' + handicapLabel(step) + '">' +
    svg(Wind) + '<b aria-hidden="true">' + handicapLabel(step) + '</b></span>'
}

// Said once under a boosted result, so a missing record is no surprise.
export const handicapNote = () => '<p class="wind-note">' + svg(Wind) + '<span>' +
  tr('No records or ghosts are saved with a tailwind.', 'Með meðbyr vistast hvorki met né draugar.') + '</span></p>'

// Change a mounted control and the stat card beside it without rebuilding
// them, so the new star pops and the bars grow from where they stood.
export function paintHandicap(root: ParentNode, act: string, step: Handicap, card?: Element | null) {
  const button = root.querySelector<HTMLElement>('[data-act="' + act + '"]')
  if (button) {
    const lit = starsOf(step), before = starsOf(Number(button.dataset.wind) as Handicap)
    button.dataset.wind = String(step)
    button.setAttribute('aria-label', spoken(step, button.dataset.playerName ?? ''))
    button.querySelector('em')!.textContent = handicapLabel(step)
    button.querySelectorAll('.wind-star').forEach((star, i) => {
      star.classList.toggle('on', i < lit)
      star.classList.toggle('pop', i < lit && i >= before)
    })
  }
  paintGust(card, step)
}
export function paintGust(card: Element | null | undefined, step: Handicap) {
  if (!(card instanceof HTMLElement)) return
  card.dataset.wind = String(step)
  card.style.setProperty('--wind', String(step / 100))
}
