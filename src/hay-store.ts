import type { Frame } from './farm-kit'
import { rowNear } from './hay-rows'
import type { Track } from './types'

// Where a farmer leaves his bales: end to end along a fence, or side by side
// like logs with a second layer in the hollows of the first, close to a road
// that the tractor can reach. One farmer has one colour of film a year.

export type Roll = Frame & {
  /** Dry hay without film. */ straw?: boolean
  /** One farmer buys one colour a year. */ film?: 'white' | 'green' | 'black'
  /** Lies on other bales: no grass and no mud at its foot. */ raised?: boolean
}

/** Metres between two bales that touch, along the row and side by side, and from one to the next above it (toy-bale.ts has their size). */
const nose = 1.24, flank = 1.36, above = 1.33

const films = ['white', 'white', 'white', 'green', 'white', 'white', 'black', 'white'] as const
/** The colour of a farmer's film, from any whole number that belongs to the farm. */
export const filmOf = (n: number) => films[(n % films.length + films.length) % films.length]

type Rules = {
  /** Is there room for a bale here? */ clear: (p: Frame) => boolean
  /** How uneven the ground may be below one, in metres across it. */ level?: number
  film?: Roll['film'], straw?: boolean
}

function lay(p: Roll, { film, straw }: Rules, raised = false) {
  p.film = film
  p.straw = straw
  p.raised = raised
  // The flat strip touches the ground along the axis of the roll.
  if (!raised) p.shade(2.1, 2.2, .84, 'oval')
  p.kit.bales.push(p)
  return p
}

function even(p: Frame, limit: number) {
  const { height } = p.kit, { x, y, z } = p.origin
  return Math.max(...[[-.9, 0], [.9, 0], [0, -.9], [0, .9]].map(([a, b]) => Math.abs(height(x + a, z + b) - y))) < limit
}

/** The longest unbroken part of a row where every bale has room. */
function run(row: Frame[], { clear, level = .22 }: Rules) {
  let best: Frame[] = [], now: Frame[] = []
  for (const p of row) {
    const last = now.at(-1)
    if (!clear(p) || !even(p, level) || last && Math.abs(last.origin.y - p.origin.y) > .3) now = []
    else now.push(p)
    if (now.length > best.length) best = [...now]
  }
  return best
}

/** A row along local z, end to end. Returns the places it took. */
export function baleRow(p: Frame, count: number, rules: Rules) {
  const row = run(Array.from({ length: count }, (_, i) => p.ground(.10 * Math.sin(i * 2.4), (i - (count - 1) / 2) * nose, .05 * Math.sin(i * 5.1))), rules)
  return row.length < 2 ? [] : row.map(q => lay(q, rules))
}

/** Logs side by side along local z, their ends towards local x, and more on top of them. */
export function balePile(p: Frame, count: number, tiers: number, rules: Rules) {
  const foot = run(Array.from({ length: count }, (_, i) => p.ground(.09 * Math.sin(i * 3.7), (i - (count - 1) / 2) * flank, Math.PI / 2 + .04 * Math.sin(i * 7.3))), rules)
  if (foot.length < 3) return baleRow(p, count, rules)
  foot.forEach(q => lay(q, rules))
  let below = foot
  for (let tier = 1; tier < tiers && below.length > 1; tier++) {
    below = below.slice(1).map((q, i) => {
      const a = below[i].origin, b = q.origin, top = q.at(0, 0, 0, .05 * Math.sin(i * 4.1 + tier))
      const gap = Math.hypot(a.x - b.x, a.z - b.z) / 2
      top.origin.set((a.x + b.x) / 2, (a.y + b.y) / 2 + Math.sqrt(Math.max(.1, above ** 2 - gap * gap)), (a.z + b.z) / 2)
      return lay(top, rules, true)
    })
  }
  return foot
}

/** Dry bales where the baler left them, on the rows of the fields beside a course. frameAt gives the ground at a place in the course's own metres. */
export function fieldBales(track: Track, frameAt: (x: number, z: number, yaw: number) => Frame, clear: (p: Frame) => boolean, most = 34) {
  const east = (-23.7049 - track.lon) * 45400, south = (track.lat - 66.0572) * 111500, seen = new Set<string>(), found: Roll[] = [], every = 27
  for (let d = 0; d < track.length && found.length < most; d += 9) {
    const { position, right } = track.at(d)
    for (const off of [-62, -54, -46, -38, -30, -22, -15, 15, 22, 30, 38, 46, 54, 62]) {
      const row = rowNear(position.x + right.x * off - east, position.z + right.z * off - south)
      if (!row) continue
      const step = Math.floor(row.along / every), key = [row.field, row.row, step].join()
      if (seen.has(key)) continue
      seen.add(key)
      const lot = Math.sin(row.field * 7.1 + row.row * 12.7 + step * 4.3) * 43758.5453, chance = lot - Math.floor(lot)
      if (chance > .52) continue
      const run = (step + .3 + .8 * chance) * every - row.along, x = row.x + Math.cos(row.way) * run, z = row.z + Math.sin(row.way) * run
      if (!rowNear(x, z)) continue
      const p = frameAt(x + east, z + south, -row.way + .12 * (chance - .25)), rules = { clear, straw: true }
      if (!clear(p) || !even(p, .30) || found.length >= most) continue
      found.push(lay(p, rules))
    }
  }
  return found
}
