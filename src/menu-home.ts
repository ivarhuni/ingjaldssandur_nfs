import { courseMoment, modeFilm, moving } from './course-films'
import { tr } from './i18n'
import { menuPicture } from './menu-pictures'
import { card as jol } from './missions/jol/card'
import { storyMode } from './story-book'
import { newestLight, type Hung } from './valley-photo'

// Home (decision 3.3, 3.4 and 8.1): the adventures of Aron and Afi, then Vorblóms
// Bikarinn, as two picture cards with a filmed window each, then five pictured rows. Every control
// carries a data-home id; the focus ring of 8.1 works on those ids.
export const homeTier = ['race', 'roam', 'garage', 'events', 'settings'] as const
export type HomeRow = typeof homeTier[number]
/** What stands between the two cards: the drive home for Christmas from 1 to 26 December, nothing on any other day. */
export const seasonFirst = (day = new Date()): 'jol' | undefined => day.getMonth() === 11 && day.getDate() <= 26 ? 'jol' : undefined
// The day is read each time Home is drawn. The focus and the direction keys follow what was drawn then.
let drawn = seasonFirst()
/** Where the focus begins: the adventures come first, on every day of the year. */
export const homeStart = () => 'story'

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

const attr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

// Each card has a window into its mode: the great pieces of the courses one after another, and the farm road at sunset.
const cupWindow = moving({...courseMoment('brekka')!, films: ['brekka', 'saebol', 'hraun', 'vonarland', 'alfadalur'].map(id => id + '-piece')}, 'hero-live')
const farmRoad = moving(modeFilm('story'), 'hero-live')
// From the first lever on it is the photograph of the last light that came on (src/valley-photo.ts).
const photograph = ({url, view}: Hung) => `<img src="${url}" style="object-view-box:${view}" alt="" decoding="async" draggable="false">`
function storyWindow() {
  const picture = newestLight(late => {
    const live = document.querySelector('.hero-story>.hero-live')
    live?.removeAttribute('data-film')
    if (live) live.innerHTML = photograph(late)
  })
  return picture ? `<span class="film hero-live">${photograph(picture)}</span>` : farmRoad
}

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
  events: tr('More modes', 'Fleiri leikir'),
  settings: tr('Settings', 'Stillingar'),
})

// The cup card's accessible name carries its progress in words (decision 4.1).
export function cupLabel(f: HomeFacts) {
  return f.cupName + ' · ' + (f.assist ? tr('Assisted circuits won', 'Sigrar með aðstoð') : tr('Circuits won', 'Unnar brautir'))
    + ' ' + f.wins + ' / ' + f.circuits
    + (f.saved ? ' · ' + tr('Continue round ', 'Halda áfram í umferð ') + f.saved.round + ' / 3 · ' + f.saved.track : '')
}
export const storyLabel = (f: HomeFacts) => storyMode() + ' · ' + tr('Stickers', 'Límmiðar') + ' ' + f.stickers + ' / ' + f.chapters

function card(name: 'cup' | 'story', title: string, label: string, progress: string, line: string, live: string) {
  return `<button data-act="${name}" data-home="${name}" class="action hero hero-${name}" aria-label="${attr(label)}">
    ${menuPicture(name, true)}<b class="hero-name" data-share="label-${name}">${title}</b>${progress}${line}${live}</button>`
}

// One wide card: the evening itself, one press away. Its picture is the last one of the drive.
const homeAtLast = `<span class="film hero-live" aria-hidden="true"><img src="${new URL('./art/jol.webp', import.meta.url).href}" alt="" decoding="async" draggable="false"></span>`
const season = () => drawn ? `<button data-act="mission-${jol.id}" data-home="${drawn}" class="action hero hero-first" aria-label="${attr(jol.title())}">
    <span aria-hidden="true" class="menu-picture"><svg viewBox="0 0 72 72">${jol.picture?.() ?? ''}</svg></span><b class="hero-name">${jol.title()}</b><small class="hero-line">${jol.line()}</small>${homeAtLast}</button>` : ''

export function homeMenu(f: HomeFacts, day?: Date): string {
  drawn = seasonFirst(day)
  const labels = rowLabel()
  const assist = f.assist ? `<small class="assist-label">${tr('Assist', 'Aðstoð')}</small>` : ''
  const cupLine = f.saved
    ? `<em class="hero-chip">${tr('Continue', 'Halda áfram')} · ${f.saved.round}/3 · ${f.saved.track}</em>`
    : `<small class="hero-line">${tr('3 tracks · ' + f.laps + ' laps', '3 brautir · ' + f.laps + ' hringir')}</small>`
  const storyLine = `<small class="hero-line">${tr('The whole valley to play in', 'Allur dalurinn er leikvöllur')}</small>`
  const rows = homeTier.map(name =>
    `<button data-act="${name}" data-home="${name}" class="action tier">${menuPicture(name, true)}<span>${labels[name]}</span><i>${f.chevron ?? ''}</i></button>`)
  return `<nav class="menu home-menu" data-slab aria-label="${tr('Main menu', 'Aðalvalmynd')}">
    ${card('story', storyMode().replace('&', '&amp;'), storyLabel(f), `<span class="hero-progress">${pips(f.stickers, f.chapters, sticker)}</span>`, storyLine, storyWindow())}
    ${season()}
    ${card('cup', f.cupName, cupLabel(f), `<span class="hero-progress">${pips(f.wins, f.circuits, () => trophy)}${assist}</span>`, cupLine, cupWindow)}
    ${rows.join('')}
  </nav>`
}

// The focus ring of decision 8.1, on the data-home ids. Up and Down go round
// language, the two cards, the five rows and the driver; Left and Right move
// along the header and the footer and stop at their ends. Left or Right on a
// card or a row moves nothing (the car winks instead).
export const homeRing = (): readonly string[] => ['language', 'story', ...drawn ? [drawn] : [], 'cup', ...homeTier, 'driver']
const header = ['language', 'mute']
const footer = ['driver', 'track', 'vehicle']
export const homeIds = (): readonly string[] => [...homeRing(), 'mute', 'track', 'vehicle']
export function homeMove(from: string, action: 'up' | 'down' | 'left' | 'right'): string {
  if (action === 'left' || action === 'right') {
    const row = header.includes(from) ? header : footer.includes(from) ? footer : undefined
    if (!row) return homeIds().includes(from) ? from : homeStart()
    return row[Math.max(0, Math.min(row.length - 1, row.indexOf(from) + (action === 'right' ? 1 : -1)))]
  }
  if (from === 'mute') return action === 'down' ? homeStart() : 'driver'
  if (from === 'track' || from === 'vehicle') return action === 'up' ? 'settings' : 'language'
  const ring = homeRing(), at = ring.indexOf(from)
  if (at < 0) return homeStart()
  return ring[(at + (action === 'down' ? 1 : ring.length - 1)) % ring.length]
}
