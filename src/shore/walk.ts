import { upId, type Page } from './page'

/** The rows of a page that the marker stands on. */
const open = (page:Page) => page.groups.flatMap(g => g.rows.filter(r => !r.idle))

/** The row a page opens on: the one asked for, or the first that can be pressed. A page without any has the way back. */
export function firstOf(page:Page, asked?:string) {
  const rows = open(page)
  return (page.up && (asked === upId || !rows.length) ? upId : undefined) ?? (rows.find(r => r.id === asked) ?? rows[0])?.id
}

/** The next row up or down. The list is a ring: up from the first row is the last. The way back above it is no part of the ring. */
export function walk(page:Page, from:string|undefined, d:1|-1) {
  const rows = open(page), at = rows.findIndex(r => r.id === from)
  return at < 0 ? rows.at(d < 0 ? -1 : 0)?.id : rows[(at + d + rows.length) % rows.length].id
}
/** Under the last row stands what belongs to the whole list. */
export const isLast = (page:Page, id:string|undefined) => id !== undefined && open(page).at(-1)?.id === id
