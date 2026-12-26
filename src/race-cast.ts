import { cars } from './cars'
import { drivers, type DriverId } from './driver-roster'
import { localGridSize } from './grid-size'
import { hornSignatures, pattern, type Signature } from './horn-signature'
import type { Car, Racer } from './types'

// Who starts, and in what. A person owns his machine, the mark on it, his horn
// and his habits (rival-minds.ts), and is the same on the grid, on the map, in
// the order and in the results, race after race.

type Ride = Car['id']
export interface Mark { readonly body: string, readonly second: string }
export interface Part {
  readonly ride: Ride
  // Two colours that tell him from every other red machine: his paint and the
  // second colour at the rear. The edge of his plate, his dot and his ring.
  readonly mark: Mark
  readonly horn: Signature
}

const part = (ride: Ride, body: string, second: string, horn: Signature): Part => ({ ride, mark: { body, second }, horn })
// Two horns that are alike in rhythm differ in how deep they are.
export const parts: Readonly<Record<DriverId, Part>> = {
  aron: part('cx30', '#ac0922', '#ff6a3d', pattern('cx30', .15, .15, .15, .5)),
  // His own CX-30 is a second red one beside Aron's, so he races the old Legacy.
  joi: part('legacy01', '#cd192e', '#ffc94a', { ...pattern('legacy01', .5, .15, .15), pitch: .94 }),
  siggi: part('volvo', '#267553', '#f7f7f0', { ...hornSignatures.siggi, pitch: .86 }),
  betty: part('rover', '#22604f', '#f3e3b6', { ...pattern('rover', .15, .15), pitch: 1.33 }),
  gudni: part('massey', '#d72027', '#b9b3a4', pattern('massey', .5, .5)),
  mundi: part('massey-rod', '#ec2224', '#1b1c1f', { ...pattern('massey-rod', .15, .15, .5), pitch: 1.19 }),
  gummi: part('massey-rally', '#bc1923', '#ffd52e', pattern('massey-rally', .15, .5)),
  brodir: part('legacy03', '#127459', '#f3c754', pattern('legacy03', .5, .15, .5)),
  halli: part('corolla', '#f02522', '#ffffff', { ...pattern('corolla', .15, .5, .15), pitch: 1.12 }),
  sigurvins: part('lancer', '#efc8b2', '#e44534', pattern('lancer', .15, .15, .5, .15, .15)),
  halla: part('cx3', '#858e98', '#33e2ed', { ...hornSignatures.halla, pitch: 1.26 }),
  oskar: part('massey-super', '#aa0c21', '#cfd6dc', { ...hornSignatures.oskar, blasts: [.8], pitch: .7 }),
  kristjan: part('motorbike', '#cd192e', '#1a2027', hornSignatures.kristjanG),
  // Aron's mother leaves the CX-30 to him and takes the biggest tractor.
  eyrun: part('massey-max', '#e91815', '#f4f4ee', hornSignatures.eyrun),
  logi: part('lancer', '#efc8b2', '#e44534', hornSignatures.logi),
}

// Every course belongs to somebody, and he never misses a race on it.
export const homes: Readonly<Record<string, DriverId>> = {
  brekka: 'joi', astun: 'gummi', saebol: 'siggi', 'saebol-1': 'gudni', 'saebol-3': 'mundi', hraun: 'halli', hals: 'kristjan',
  vonarland: 'sigurvins', alfadalur: 'halla', villingadalur: 'oskar', airport: 'brodir',
}
// Two who cannot leave each other alone. One pair starts in every race.
export const quarrels: readonly (readonly [DriverId, DriverId])[] = [['gudni', 'mundi'], ['gummi', 'brodir'], ['siggi', 'halla'], ['logi', 'eyrun']]
// The best at sliding stand in front on Pro, where the first slots are the drift specialists'.
const sliders: readonly DriverId[] = ['sigurvins', 'logi', 'brodir', 'gummi']

// The races of this session. The same course does not always meet the same
// eleven, and whoever stayed at home comes to the next two.
export interface Turn { n: number, rests: DriverId[][] }
export const castTurn: Turn = { n: 0, rests: [] }
/** The turn that follows a race with these people. */
export const turnAfter = (crew: readonly DriverId[], { n, rests }: Turn = castTurn): Turn =>
  ({ n: n + 1, rests: [drivers.map(d => d.id).filter(id => !crew.includes(id)), ...rests].slice(0, 2) })
/** A new race has started with these people. A retry is not a new race. */
export function castDone(crew: readonly DriverId[]) { Object.assign(castTurn, turnAfter(crew)) }

export interface Casting {
  // The people on the sofa and what they drive, first seat first.
  readonly humans: readonly DriverId[]
  readonly rides: readonly Car[]
  // The courses of the race, or of the Cup.
  readonly tracks: readonly string[]
  // Slots at the front that belong to the drift specialists of Pro.
  readonly specialists?: number
  // Whose turn it is, when it is not that of the race that starts now.
  readonly turn?: Turn
}

// Whoever finds his machine under somebody on the sofa takes one that nobody
// owns: Aron the puffin, the others the yellow truck first.
function borrowers(humans: readonly DriverId[], rides: readonly Ride[]) {
  const spare = new Set<Ride>(['toggi', 'lundi', ...humans.map(id => parts[id].ride)].filter(id => !rides.includes(id as Ride)) as Ride[])
  const swaps = new Map<DriverId, Ride>()
  for (const { id } of drivers) {
    if (humans.includes(id) || !rides.includes(parts[id].ride) || id === 'logi' && !humans.includes('sigurvins')) continue
    const ride = id === 'aron' && spare.has('lundi') ? 'lundi' : [...spare][0]
    spare.delete(ride)
    swaps.set(id, ride)
  }
  return swaps
}
const carOf = (id: Ride) => cars.find(c => c.id === id)!

/** The people at the wheel here. A seat without a name is Aron's, the one beside him his grandfather's. */
export function onSofa(first?: DriverId, second?: DriverId | null): DriverId[] {
  const one = first ?? 'aron'
  return second === undefined ? [one] : [one, second ?? (one === 'joi' ? 'aron' : 'joi')]
}

/** The machines of the others in grid order. Who sits in which is crewOf's answer. */
export function castGrid({ humans, rides, tracks, specialists = 0, turn: whose = castTurn }: Casting): Car[] {
  const { n: turn, rests } = whose, size = localGridSize - rides.length
  let state = (Math.imul(turn + 1, 2654435761) ^ tracks.reduce((n, id) => Math.imul(n, 31) + id.length * 7 + id.charCodeAt(id.length - 1), 624)) >>> 0
  const roll = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296 }
  for (let i = 0; i < 4; i++) roll()
  const home = tracks.map(id => homes[id]).filter(id => id)
  // Two musketeers share one Lancer, so only one of them starts.
  const borrowed = rides.map(c => c.id), swaps = borrowers(humans, borrowed)
  const guitar = !humans.includes('sigurvins') && (humans.includes('logi') || borrowed.includes('lancer') || home.includes('sigurvins') || turn % 2 === 0)
  const people = drivers.map(d => d.id).filter(id => !humans.includes(id) && id !== (guitar ? 'logi' : 'sigurvins'))
  const pairs = quarrels.filter(pair => pair.every(id => people.includes(id)))
  const sure = new Set<DriverId>([...home, 'aron', 'joi', ...pairs[turn % pairs.length] ?? []])
  // Who stays at home: nobody the race needs, and nobody twice within three races.
  const tired = (id: DriverId) => sure.has(id) ? 9 : rests[0]?.includes(id) ? 2 : rests[1]?.includes(id) ? 1 : 0
  const draw = new Map(people.map(id => [id, tired(id) + roll()]))
  const field = people.toSorted((a, b) => draw.get(b)! - draw.get(a)!).slice(0, size)
  for (let i = field.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [field[i], field[j]] = [field[j], field[i]] }
  // The Lancer on an odd seat is Mummi's, on an even one Logi's: that is how a
  // grid that was saved as machines knows them apart.
  const fits = (slot: number) => humans.includes('logi') || humans.includes('sigurvins') || (slot + rides.length) % 2 === Number(guitar)
  for (let slot = 0; slot < specialists; slot++) {
    const best = sliders.find(id => field.indexOf(id) >= slot && (parts[id].ride !== 'lancer' || fits(slot)))
    if (best) { field.splice(field.indexOf(best), 1); field.splice(slot, 0, best) }
  }
  const grid = field.map(id => swaps.get(id) ?? parts[id].ride)
  const at = grid.indexOf('lancer')
  if (at >= 0 && !fits(at)) {
    const to = at + 1 < grid.length ? at + 1 : at - 1
    ;[grid[at], grid[to]] = [grid[to], grid[at]]
  }
  return grid.map(carOf)
}

/** Who drives what on a grid, seat by seat, the people on the sofa first. Reads nothing but the machines, so a saved Cup knows its people. */
export function crewOf(field: readonly Pick<Car, 'id'>[], humans: readonly DriverId[]): DriverId[] {
  const free = new Set(drivers.map(d => d.id).filter(id => !humans.includes(id))), swaps = borrowers(humans, field.slice(0, humans.length).map(c => c.id))
  const crew: (DriverId | undefined)[] = field.map(({ id }, seat) => {
    if (seat < humans.length) return humans[seat]
    const owners = [...free].filter(who => (swaps.get(who) ?? parts[who].ride) === id)
    const own = owners.length > 1 ? seat % 2 ? 'sigurvins' : 'logi' : owners[0]
    if (own) free.delete(own)
    return own
  })
  // An older grid may hold a machine twice, or one without an owner: whoever is left takes it.
  const left = [...free]
  return crew.map((id, seat) => id ?? left.shift() ?? drivers[seat % drivers.length].id)
}

/** The name on somebody's plate and in the results. */
export const nameOf = (id: DriverId) => drivers.find(d => d.id === id)!.name
/** What everybody calls him: short enough for the running order. */
export const callOf = (id: DriverId) => id === 'sigurvins' ? 'Sigurvins' : id === 'oskar' ? 'Óskar' : id === 'joi' || id === 'aron' ? nameOf(id) : nameOf(id).split(' ')[0]
/** Seat by seat, the names of everybody on a grid. The neighbours of the story bring their own. */
export const namesOf = (field: readonly Pick<Racer, 'car'>[], crew: readonly DriverId[]) => field.map(({ car }, seat) =>
  'storyPlate' in car && typeof car.storyPlate === 'string' ? car.storyPlate : crew[seat] ? nameOf(crew[seat]) : '')
/** The colours of a machine: those of the person it belongs to, or its own. */
export function markOf(car: Pick<Car, 'id'>): Mark {
  const owner = drivers.find(d => parts[d.id].ride === car.id)
  if (owner) return parts[owner.id].mark
  const { paint, accent } = carOf(car.id)
  return { body: paint, second: accent }
}
