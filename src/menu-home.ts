import { tr } from './i18n'
import { menuPicture } from './menu-pictures'

// Home (decision 3.3, 3.4 and 8.1): Vorblóms Bikarinn and Saga as two picture
// cards with a running window each, then five pictured rows. Every control
// carries a data-home id; the focus ring of 8.1 works on those ids.
export const homeTier = ['race', 'roam', 'garage', 'events', 'settings'] as const
export type HomeRow = typeof homeTier[number]

export interface HomeFacts {
  cupName: string
  /** Circuits won and how many there are: one trophy for each. */
  wins: number
  circuits: number
  /** Laps per cup round (cupLaps). */
  laps: number
  /** A cup that was left part-way. */
  saved?: {round: number, track: string}
  /** Story chapters finished: one sticker for each. */
  stickers: number
  chapters: number
  /** Corner assist is on: the trophies count assisted wins and say so. */
  assist: boolean
  /** The chevron that ends each row (markup; the cards have none). */
  chevron?: string
}

const ink = '#06192e'
const attr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

// The cup window: three little cars race to a chequered flag.
const racer = (paint: string) => `<svg viewBox="0 0 66 30" stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
  <path fill="${paint}" d="M3 21 5 13 19 11 27 3h17l10 9 8 2 1 7Z"/>
  <path fill="#bff1f8" stroke-width="2" d="M29 6h7v6H23ZM40 6h3l6 6H40Z"/>
  <path stroke="#fff" stroke-width="2.5" d="M57 16h4"/>
  <g class="spin"><circle cx="16" cy="22" r="6.2" fill="${ink}"/><path stroke="#dbe9f1" stroke-width="2.4" d="M16 18.6v6.8"/></g>
  <g class="spin"><circle cx="49" cy="22" r="6.2" fill="${ink}"/><path stroke="#dbe9f1" stroke-width="2.4" d="M49 18.6v6.8"/></g>
</svg>`
const flag = `<svg viewBox="0 0 30 40" stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
  <path d="M5 38V4"/><g class="flutter"><path fill="#fff" d="M5 4h22l-3 16H5Z"/>
  <path fill="${ink}" stroke="none" d="M6 5h7v5H6Zm14 0h6l-1 5h-5Zm-7 5h7v5h-7ZM6 15h7v4H6Zm14 0h4l-1 4h-3Z"/></g>
</svg>`
// The story window: the red Massey leads three sheep home to Brekka. Every
// Massey keeps its steel uprights, cross rail and cab roof.
const tractor = `<svg viewBox="0 0 74 52" stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
  <path fill="#d73526" d="M5 33V22h27l4 9h30v10H10Z"/>
  <path fill="#8fe3ea" d="M10 22V8h20l3 14Z"/><path fill="#ff4732" d="M6 4h29v5H6Z"/><path fill="none" d="M20 8v14"/>
  <path d="M55 31V16" stroke-width="4"/>
  <g class="spin"><circle cx="19" cy="37" r="12.5" fill="${ink}"/><circle cx="19" cy="37" r="5" fill="#f2c94b" stroke="none"/><path stroke="#f2c94b" stroke-width="2.4" d="M19 28v18"/></g>
  <g class="spin"><circle cx="58" cy="42" r="7.5" fill="${ink}"/><circle cx="58" cy="42" r="3" fill="#f2c94b" stroke="none"/></g>
</svg>`
const sheep = `<svg viewBox="0 0 30 24" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M9 17v5M19 17v5"/><ellipse cx="13" cy="12" rx="10.5" ry="7.5" fill="#fffbdd"/><ellipse cx="23.5" cy="9.5" rx="4.5" ry="5.5" fill="#152f3d"/>
</svg>`
// Brekka: white walls, green hipped roof, no chimney.
const brekka = `<svg viewBox="0 0 60 34" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round">
  <path fill="#f6f7f1" d="M8 16h44v16H8Z"/><path fill="#2f9a57" d="M3 17 13 5h34l10 12Z"/>
  <path fill="#ffd866" stroke-width="2" d="M14 21h6v6h-6ZM27 21h6v6h-6ZM40 21h6v6h-6Z"/>
</svg>`
const lane = (name: string, art: string) => `<span class="lane ${name}"><b>${art}</b></span>`
const cupWindow = `<span class="hero-live" aria-hidden="true"><span class="hills"></span><span class="post">${flag}</span>
  ${lane('third', racer('#ffc42e'))}${lane('second', racer('#42daf0'))}${lane('first', racer('#d3142c'))}</span>`
const storyWindow = `<span class="hero-live" aria-hidden="true"><span class="hills"></span><span class="farm">${brekka}</span>
  ${lane('flock a', sheep)}${lane('flock b', sheep)}${lane('flock c', sheep)}${lane('massey', tractor)}</span>`

// Progress as things: a trophy for every circuit, a sticker for every chapter.
const trophy = '<svg viewBox="0 0 12 12"><path d="M3 1h6v1h2q0 4-3 4.4L7.2 8v1.5H9V11H3V9.5h1.8V8L4 6.4Q1 6 1 2h2Z"/></svg>'
const stickerColours = ['#ffce36', '#5de8ee', '#ff7a2e', '#7fd36a', '#ff6fae', '#b38cff']
const sticker = (i: number) => `<svg viewBox="0 0 12 12" style="--got:${stickerColours[i % stickerColours.length]}"><path d="M6 .8 7.6 4.1l3.6.5-2.6 2.5.6 3.6L6 9l-3.2 1.7.6-3.6L.8 4.6l3.6-.5Z"/></svg>`
const pips = (got: number, total: number, art: (i: number) => string) =>
  `<span class="hero-pips" aria-hidden="true">${Array.from({length: total}, (_, i) => `<i${i < got ? ' class="got"' : ''}>${art(i)}</i>`).join('')}</span>`

const rowLabel = (): Record<HomeRow, string> => ({
  race: tr('Quick race', 'Hraðkeppni'),
  roam: tr('Free Roam', 'Frjáls akstur'),
  garage: tr('Garage', 'Hlaða'),
  events: tr('More modes', 'Fleiri leikleiðir'),
  settings: tr('Settings', 'Stillingar'),
})

// The cup card's accessible name carries its progress in words (decision 4.1).
export function cupLabel(f: HomeFacts) {
  return f.cupName + ' · ' + (f.assist ? tr('Assisted circuits won', 'Sigrar með aðstoð') : tr('Circuits won', 'Unnar brautir'))
    + ' ' + f.wins + ' / ' + f.circuits
    + (f.saved ? ' · ' + tr('Continue round ', 'Halda áfram í umferð ') + f.saved.round + ' / 3 · ' + f.saved.track : '')
}
export const storyLabel = (f: HomeFacts) => tr('Story', 'Saga') + ' · ' + tr('Stickers', 'Límmiðar') + ' ' + f.stickers + ' / ' + f.chapters

function card(name: 'cup' | 'story', title: string, label: string, progress: string, line: string, live: string) {
  return `<button data-act="${name}" data-home="${name}" class="action hero hero-${name}" aria-label="${attr(label)}">
    ${menuPicture(name, true)}<b class="hero-name" data-share="label-${name}">${title}</b>${progress}${line}${live}</button>`
}

export function homeMenu(f: HomeFacts): string {
  const labels = rowLabel()
  const assist = f.assist ? `<small class="assist-label">${tr('Assist', 'Aðstoð')}</small>` : ''
  const cupLine = f.saved
    ? `<em class="hero-chip">${tr('Continue', 'Halda áfram')} · ${f.saved.round}/3 · ${f.saved.track}</em>`
    : `<small class="hero-line">${tr('3 tracks · ' + f.laps + ' laps', '3 brautir · ' + f.laps + ' hringir')}</small>`
  const storyLine = `<small class="hero-line">${tr('Aron and Jói Afi', 'Aron og Jói Afi')}</small>`
  const rows = homeTier.map(name =>
    `<button data-act="${name}" data-home="${name}" class="action tier">${menuPicture(name, true)}<span>${labels[name]}</span><i>${f.chevron ?? ''}</i></button>`)
  return `<nav class="menu home-menu" data-slab aria-label="${tr('Main menu', 'Aðalvalmynd')}">
    ${card('cup', f.cupName, cupLabel(f), `<span class="hero-progress">${pips(f.wins, f.circuits, () => trophy)}${assist}</span>`, cupLine, cupWindow)}
    ${card('story', tr('Story', 'Saga'), storyLabel(f), `<span class="hero-progress">${pips(f.stickers, f.chapters, sticker)}</span>`, storyLine, storyWindow)}
    ${rows.join('')}
  </nav>`
}

// The windows run at full speed on the focused card and at half speed otherwise.
export function paceWindows(root: ParentNode, focused: Element | null) {
  for (const live of root.querySelectorAll<HTMLElement>('.hero-live')) {
    const rate = live.parentElement === focused ? 1 : .5
    for (const anim of live.getAnimations({subtree: true})) if (anim.playbackRate !== rate) anim.updatePlaybackRate(rate)
  }
}

// The focus ring of decision 8.1, on the data-home ids. Up and Down go round
// language, the two cards, the five rows and the driver; Left and Right move
// along the header and the footer and stop at their ends. Left or Right on a
// card or a row moves nothing (the car winks instead).
export const homeRing = ['language', 'cup', 'story', ...homeTier, 'driver'] as const
const header = ['language', 'mute']
const footer = ['driver', 'track', 'vehicle']
export const homeIds: readonly string[] = [...homeRing, 'mute', 'track', 'vehicle']
export function homeMove(from: string, action: 'up' | 'down' | 'left' | 'right'): string {
  if (action === 'left' || action === 'right') {
    const row = header.includes(from) ? header : footer.includes(from) ? footer : undefined
    if (!row) return homeIds.includes(from) ? from : 'cup'
    return row[Math.max(0, Math.min(row.length - 1, row.indexOf(from) + (action === 'right' ? 1 : -1)))]
  }
  if (from === 'mute') return action === 'down' ? 'cup' : 'driver'
  if (from === 'track' || from === 'vehicle') return action === 'up' ? 'settings' : 'language'
  const ring = homeRing as readonly string[]
  const at = ring.indexOf(from)
  if (at < 0) return 'cup'
  return ring[(at + (action === 'down' ? 1 : ring.length - 1)) % ring.length]
}
