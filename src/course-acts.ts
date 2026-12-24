import type { Track } from './types'

// The same road, another story each lap. What happens on the road itself, and
// where, for every raced course. Fixed by the lap and never by dice, so everyone
// in a network game sees the same and nobody's best lap was luckier than another.
//
// wall   the wall of bales, across a row that pushes: a present to drive through
// flock  thirty sheep and a dog cross
// giant  the giant bale tips off its wagon and rolls ahead of the leaders, into the wall
// barn   the barn over a fork whose doors stood shut
// hook   a tractor holds out a ring and pulls whoever takes it
// tide   the sea has gone out (Sæból only)

export type Act = 'wall' | 'flock' | 'giant' | 'barn' | 'hook' | 'tide'

/** Metres of the lap. The wall stands a little before its row, so its push comes out of the straw. */
export interface Place { readonly wall: number, readonly flock: number, readonly giant: number }

// Chosen from the rows of every course: road that is nearly straight for the
// last eighty metres, so that the wall is seen whole, open grass on both sides
// for what flies, and room before the next set piece.
const places: Readonly<Record<string, Place>> = {
  brekka: { wall: 1794, flock: 1660, giant: 1450 },
  astun: { wall: 2077, flock: 1360, giant: 1880 },
  saebol: { wall: 2937, flock: 1700, giant: 2640 },
  hraun: { wall: 362, flock: 2470, giant: 60 },
  vonarland: { wall: 2365, flock: 1940, giant: 2170 },
  'saebol-1': { wall: 925, flock: 1080, giant: 745 },
  alfadalur: { wall: 2085, flock: 1610, giant: 1885 },
  'saebol-3': { wall: 2042, flock: 1350, giant: 1845 },
  villingadalur: { wall: 1799, flock: 1330, giant: 1600 },
  hals: { wall: 2350, flock: 1650, giant: 2150 },
  airport: { wall: 2158, flock: 1720, giant: 1590 },
}
export const placesOn = (track: Pick<Track, 'id'>): Place | undefined => places[track.id]

/** The first lap opens, the last one closes. In a race of two laps the flock joins the first. */
export const acts = (lap: number, laps: number): readonly Act[] =>
  lap >= laps ? ['wall', 'giant', 'barn', 'hook'] : lap === laps - 1 ? ['wall', 'flock'] : ['wall']

/** The lap a car is on, 1 on the grid. */
export const lapOf = (distance: number, length: number) => Math.max(1, Math.floor(distance / length) + 1)
