import * as T from 'three'
import { lampField } from './lamp-field'
import type { Race } from './race'
import { makeTrackFrame } from './tracks'
import { mastAt, masts, startLamps } from './show/start-line'
import type { Track, Vehicle } from './types'

// What glows along the course throws its light on the road, the grass and the
// cars: the prizes, the pads, a shield. Nothing here moves or draws anything.
// Each call only tells the map of lamps (lamp-field.ts) what shines in this
// frame, so a paused picture and a Retry are right by themselves. Fire of
// every kind does the same where it is drawn.

/** Blue helps to defend, red to attack: the colours of the prizes on the road. */
export const prizeColour = (lane: number) => lane < 0 ? 0x1cbeff : lane > 0 ? 0xff4438 : 0xffac18
const frame = makeTrackFrame()
const ahead = 110, astern = 30
/** The lamps of the start on the cars that wait under them: a breath of it, or the whole road turns red, amber and green. */
const signals = [0xff2a1a, 0xffa21a, 0x2cff7a] as const
function startGlow(track: Track, countdown: number, time: number) {
  const { lit, colour } = startLamps(countdown, time)
  if (!lit || time > 4) return
  const { out } = mastAt(track), power = .13 * lit * (1 - T.MathUtils.smoothstep(time, .8, 4))
  for (const station of masts) {
    const { position: { x, y, z }, right } = track.at(station, frame)
    for (const side of [-1, 1]) lampField.add(x + right.x * side * out, y + 2.5, z + right.z * side * out, 10, signals[colour], power)
  }
}

export function raceGlows({ track, items, player, countdown, time }: Race, cars: readonly Vehicle[]) {
  startGlow(track, countdown, time)
  if (!items?.enabled) return
  for (const gate of items.gates) {
    if (gate.kind === 'mud' || gate.cooldown > 0) continue
    if (T.MathUtils.euclideanModulo(gate.distance - player.distance + astern, track.length) > ahead + astern) continue
    const { position: { x, y, z }, right } = track.at(gate.distance, frame), pad = gate.kind === 'pad'
    lampField.add(x + right.x * gate.lateral, y + (pad ? .3 : 1.1), z + right.z * gate.lateral, pad ? 6 : 5, pad ? 0x35d8ff : prizeColour(gate.lateral), pad ? .8 : 1.5)
  }
  for (const [i, state] of items.states.entries()) if (state.shield && cars[i]?.root.visible) {
    const { x, y, z } = cars[i].root.position
    lampField.add(x, y + .8, z, 5.5, 0x4fd8ff, 1.1)
  }
}
