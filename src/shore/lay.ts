import type { Page } from './page'

// Where everything on a page stands, in units: one unit is one pixel when the game is 1920 x 1080. Nothing is measured here.
// Every row has its place from the start and keeps it: the row in hand grows where it is and pushes nobody.

export type Kind = 'settings'|'pause'|'graphics'|'controls'|'playlist'|'question'|'text'
export type Place = {y:number, h:number}
/** Heights that only the drawn words know. */
export type Words = {say:number, notes:number, guide:number, text:number}
export type Lay = {rows:ReadonlyMap<string, Place>, groupNotes:ReadonlyMap<string, number>, notes:number, guide:number, say:number
  /** Where the list begins, and how much of it there is below the line where it must stop. */
  top:number, over:number
  /** The line it must stop at. */
  floor:number}

export const kindOf = (page:Page):Kind => page.text ? 'text' : page.asks || page.id === 'controls-edit' || page.id === 'controls-listen' ? 'question'
  : page.id === 'pause' || page.id === 'field-pause' ? 'pause' : page.id === 'graphics' || page.id === 'controls' || page.id === 'playlist' ? page.id : 'settings'

/** How much larger the row in hand is. */
export const growth:Readonly<Record<Kind, number>> = {settings:1.42, pause:1.42, question:1.42, text:1, graphics:1.22, controls:1.12, playlist:1.28}
/** Where the values stand. */
export const column = {name:96, value:356, key:424} as const
/** A list ends here at the latest: the line with the keys is under it. */
const lowest = 1016

const start:Readonly<Record<Kind, number>> = {settings:200, pause:276, question:420, text:196, graphics:172, controls:160, playlist:206}
/** The air before a group, and the height of its rows. */
function measure(kind:Kind, page:Page, group:string, row:string, many:number):Place {
  switch (kind) {
    case 'pause': return {y:group === 'leave' ? 0 : 10, h:group === 'go' ? 60 : group === 'set' ? 58 : 51}
    case 'graphics': return {y:0, h:111}
    case 'question': return {y:0, h:page.asks ? 60 : 56}
    case 'playlist': return {y:14, h:group === 'add' ? 56 : 52}
    // Sixteen keys, or twenty-two buttons: what does not fit is taken from the air between the rows.
    case 'controls': return many < 20 ? {y:12, h:row === 'io-tab' ? 46 : row === 'io-defaults' ? 40 : 34} : {y:8, h:row === 'io-tab' ? 46 : row === 'io-defaults' ? 36 : 28.5}
  }
  return {y:14, h:50}
}

/** short: how many units the window lacks in height, for one that is lower than the letters can be small. */
export function lay(page:Page, words:Words, short = 0):Lay {
  const floor = lowest - short, kind = kindOf(page), groups = page.groups.filter(g => g.rows.length), many = groups.reduce((n, g) => n + g.rows.length, 0)
  const say = kind === 'pause' ? 236 : 200, rows = new Map<string, Place>(), groupNotes = new Map<string, number>()
  let y = words.say ? Math.max(start[kind], say + words.say + (kind === 'pause' ? 16 : 40)) : start[kind]
  const top = y
  groups.forEach((group, i) => {
    // On the page of the songs the line under a group needs its own place.
    if (i) y += kind === 'playlist' && groups[i - 1].note ? 62 : measure(kind, page, group.id, '', many).y
    for (const {id} of group.rows) {
      const {h} = measure(kind, page, group.id, id, many)
      rows.set(id, {y, h})
      y += h
    }
    if (group.note) groupNotes.set(group.id, y + (kind === 'playlist' ? 4 : 0))
  })
  const notes = y + (kind === 'graphics' ? 2 : 22), end = kind === 'text' ? top + words.text : words.notes ? notes + words.notes : y
  return {rows, groupNotes, notes, say, top, floor, over:Math.max(0, end - floor), guide:Math.max(end + 14, Math.min(816, floor - words.guide))}
}
