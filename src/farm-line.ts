import { farmsModelled } from './farm-stand'
import { stand } from './farm-things'
import { farmWires } from './farm-wires'
import { powerPole } from './farm-props'
import type { Frame } from './farm-kit'
import type { Track } from './types'

// The line that brings the light: from the sea up to Hraun, past every farm.
// It stops short of the road and starts again on the other side.
const stops = [
  [66.0561, -23.7032], [66.0525, -23.7020], [66.0480, -23.7000], [66.0455, -23.6980],
  [66.0415, -23.6988], [66.0385, -23.6950], [66.0352, -23.6860], [66.0325, -23.6853], [66.0278, -23.6851],
] as const
const step = 50

export interface Ground {
  at(x: number, z: number, yaw: number): Frame
  /** Is this pole seen from the road, and does it stand on free ground? */
  pole(p: Frame): boolean
  /** May a wire hang here? */
  wire(p: Frame): boolean
  taken(p: Frame): void
}

/** The poles of the line in order, in the plane of a track. */
export function linePlaces(track: Pick<Track, 'lat' | 'lon'>) {
  const points = stops.map(([lat, lon]) => [(lon - track.lon) * 45400, (track.lat - lat) * 111500] as const)
  const out: { x: number, z: number, yaw: number }[] = []
  let rest = 0
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], length = Math.hypot(bx - ax, bz - az)
    for (; rest < length; rest += step) out.push({ x: ax + (bx - ax) * rest / length, z: az + (bz - az) * rest / length, yaw: Math.atan2(bx - ax, bz - az) })
    rest -= length
  }
  return out
}

export function valleyLine(track: Track, ground: Ground) {
  if (!farmsModelled()) return 0
  let run: Frame[] = [], count = 0
  function close() {
    // Two poles are no line.
    if (run.length > 2) {
      for (const p of run) { powerPole(p); ground.taken(p) }
      count += run.length
      for (let i = 0; i + 1 < run.length; i += 4) {
        const part = run.slice(i, i + 5)
        part[0].kit.add(farmWires(part.slice(1).map((p, k) => [part[k], p])))
      }
    }
    run = []
  }
  for (const { x, z, yaw } of linePlaces(track)) {
    const p = ground.at(x, z, yaw)
    if (!ground.pole(p)) { close(); continue }
    const last = run.at(-1)
    if (last && [.2, .4, .6, .8].some(t => !ground.wire(ground.at(last.origin.x + (x - last.origin.x) * t, last.origin.z + (z - last.origin.z) * t, yaw)))) close()
    run.push(p)
  }
  close()
  return count
}

/** Cairns on the uphill side, where travellers looked for the next one in the snow. */
export function cairns(length: number, every: number, roadside: (distance: number, offset: number) => Frame, clear: (p: Frame, radius: number) => boolean) {
  if (!farmsModelled()) return
  for (let i = 0, d = every * .6; d < length; d += every, i++) {
    const out = 30 + 9 * Math.sin(i * 2.7), sides = [-1, 1].map(s => roadside(d, s * out)).sort((a, b) => b.origin.y - a.origin.y)
    const p = sides[0]
    if (p.origin.y > sides[1].origin.y + 2 && clear(p, 1.5)) stand('cairn ' + i, { p, id: 'cairn', size: .9 + .25 * Math.abs(Math.sin(i * 4.1)) })
  }
}
