import type { PieceSpec } from './set-piece'
import { coursePieces } from './set-piece-director'
import type { RoomId } from './space'
import type { Track } from './types'

// Where on a lap the rooms are. The course cards own the stations, so a tunnel
// that moves takes its sound along. Only the costume decides what it sounds like.

type Water = 'curtain' | 'wave'
interface Sounding { room?: RoomId; water?: Water; hoops?: (span: number) => number[] }

const every = (count: number, span: number) => Array.from({length: count}, (_, i) => span * i / (count - 1))
// The arches stand where src/piece-dress-art.ts puts them.
const costumes: Readonly<Record<string, Sounding>> = {
  'elf-hill': {room: 'tunnel'},
  'troll-tunnel': {room: 'tunnel'},
  'cod-tunnel': {room: 'tunnel'},
  'waterfall': {room: 'tunnel', water: 'curtain'},
  'wave-tunnel': {room: 'tunnel', water: 'wave'},
  'wool-tunnel': {room: 'barn'},
  'hay-wagon': {room: 'barn'},
  'hay-barn': {room: 'barn'},
  'balloon-arches': {hoops: span => every(30, span)},
  'pinwheel-tunnel': {hoops: span => every(6, span)},
  'northern-lights-tunnel': {hoops: span => every(20, span)},
  'landing-lights': {hoops: span => every(12, span * .8 - 16)},
  'smoke-rings': {hoops: span => every(7, span)},
  // Nine flocks, one after the other, close over the car like hoops do.
  'tern-run': {hoops: span => Array.from({length: 9}, (_, i) => (i + .5) * (span - 42) / 9)},
  'tern-gates': {hoops: span => Array.from({length: 8}, (_, i) => i * span / 8)},
}
export const zoneCostumes = Object.keys(costumes)

export interface Zone { id: string; costume: string; start: number; end: number; room?: RoomId; water?: Water; hoops: readonly number[] }
export interface Spot { zone?: Zone; room: RoomId; shelter: number; curtain: number }

export function zoneOf(piece: PieceSpec): Zone | undefined {
  const sounding = piece.kind === 'dress' && piece.costume && Object.hasOwn(costumes, piece.costume) ? costumes[piece.costume] : undefined
  if (!sounding) return
  const {id, start, span} = piece
  return {id, costume: piece.costume!, start, end: start + span, room: sounding.room, water: sounding.water,
    hoops: (sounding.hoops?.(span) ?? []).map(s => start + s)}
}

const known = new WeakMap<Track['at'], readonly Zone[]>()
export function zonesOf(track: Track): readonly Zone[] {
  let zones = known.get(track.at)
  if (!zones) known.set(track.at, zones = coursePieces(track).map(zoneOf).filter(z => !!z))
  return zones
}

// The hill takes the wind before the car is inside.
export const lee = 12
// White water this deep hangs over both mouths of the falls.
export const curtain = 4

// What a car hears at a station: its room, how far it is out of the weather (0
// to 1) and how much falling water is on it (0 to 1).
export function spotAt(zones: readonly Zone[], length: number, distance: number, out: Spot = {room: 'valley', shelter: 0, curtain: 0}) {
  out.zone = undefined
  out.room = 'valley'
  out.shelter = out.curtain = 0
  const d = ((distance % length) + length) % length
  for (const zone of zones) {
    if (!zone.room) {
      if (d >= zone.start && d <= zone.end) out.zone = zone
      continue
    }
    const before = zone.start - d, after = d - zone.end
    const outside = Math.max(before, after)
    if (outside > 60) continue
    if (outside <= 0) {
      out.zone = zone
      out.room = zone.room
    }
    out.shelter = Math.max(out.shelter, Math.min(1, 1 - outside / lee))
    if (zone.water === 'curtain') {
      const mouth = Math.min(Math.abs(before), Math.abs(after))
      out.curtain = Math.max(out.curtain, 1 / (1 + (mouth / curtain) ** 2))
    }
  }
  out.shelter = Math.max(0, out.shelter)
  return out
}
