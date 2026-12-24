import type { AirField } from './air-field'
import type { GlowLights } from './glow-lights'
import type { SmokeThreads } from './smoke-thread'

// What the race on the screen has in the air. A blast, a broken fence or a
// rocket is drawn by whoever knows about it, but its dust, its stones and its
// light go into the same few bodies as everybody else's. Each of them signs in
// here when it is made, and whoever finds nobody goes without: Medium, Low and
// the places that have no road.
export const aloft: { air?: AirField, glow?: GlowLights, threads?: SmokeThreads } = {}
