import type { Ear } from './ear'

// What distance, air, a hill and the back of the head do to a sound. All pure
// but for Placed, which keeps a handful of nodes pointed at one place.

export const near = 6 // metres: closer than this is as loud as it gets
export const behindDb = -4
export const hill = {hz: 1200, db: -7} as const
export const otherRoomHz = 900
const open = 19000

// -6 dB for each doubling beyond the first six metres.
export const loudAt = (metres: number) => near / Math.max(near, metres)
// Air takes the top first: the gain of a high shelf at 5 kHz.
export const airDb = (metres: number) => Math.max(-30, -.1 * metres)

// The ground hides a sound when it stands above the line between the two at any
// of four points. Half a metre of slack keeps a car's own verge from counting.
export function hidden(height: (x: number, z: number) => number, ax: number, ay: number, az: number,
                       bx: number, by: number, bz: number) {
  for (let i = 1; i <= 4; i++) {
    const u = i / 5
    if (height(ax + (bx - ax) * u, az + (bz - az) * u) > ay + (by - ay) * u + .5) return true
  }
  return false
}

// ahead: 1 straight in front, -1 right behind.
export interface Heard { gain: number; pan: number; shelfDb: number; metres: number; ahead: number }
// The same place as both ears get it.
export function hear(ear: Ear, x: number, y: number, z: number, out: Heard = {gain: 0, pan: 0, shelfDb: 0, metres: 0, ahead: 1}) {
  const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z
  const flat = Math.hypot(dx, dz), side = dx * ear.rightX + dz * ear.rightZ
  // Forward is right turned a quarter to the left: (rightZ, -rightX).
  const ahead = dx * ear.rightZ - dz * ear.rightX
  out.metres = Math.hypot(flat, dy)
  out.gain = loudAt(out.metres)
  // Straight above or on top of the listener there is no side to speak of.
  out.pan = .88 * side / Math.max(flat, 3)
  out.ahead = flat > 1 ? ahead / flat : 1
  const back = Math.max(0, Math.min(1, -out.ahead * 1.4))
  out.shelfDb = airDb(out.metres) + back * behindDb
  return out
}

export type Cover = 'open' | 'hill' | 'room'
const heard: Heard = {gain: 0, pan: 0, shelfDb: 0, metres: 0, ahead: 1}

// One sound at one place. input takes the dry sound.
export class Placed {
  readonly input: BiquadFilterNode
  private readonly shelf: BiquadFilterNode
  private readonly level: GainNode
  private readonly side: StereoPannerNode
  metres = 0
  // beacon: made to be found. It carries further, and turning towards it makes
  // it louder and brighter than the plain laws would.
  constructor(ctx: BaseAudioContext, out: AudioNode, public x: number, public y: number, public z: number, private readonly gain = 1,
              private readonly beacon = false) {
    this.input = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: open, Q: .5})
    this.shelf = new BiquadFilterNode(ctx, {type: 'highshelf', frequency: 5000, gain: 0})
    this.level = new GainNode(ctx, {gain: 0})
    this.side = new StereoPannerNode(ctx)
    this.input.connect(this.shelf).connect(this.level).connect(this.side).connect(out)
  }

  aim(ear: Ear, cover: Cover, t: number, lag = .06) {
    hear(ear, this.x, this.y, this.z, heard)
    this.metres = heard.metres
    const faced = this.beacon ? .5 + .5 * heard.ahead : 0
    if (this.beacon) heard.shelfDb = .35 * airDb(heard.metres) - 14 * (1 - faced)
    const level = this.gain * (this.beacon ? heard.gain ** .62 * (.42 + .58 * faced ** 1.5) : heard.gain) * (cover === 'open' ? 1 : 10 ** (hill.db / 20))
    const hz = cover === 'open' ? open : cover === 'hill' ? hill.hz : otherRoomHz
    if (lag) {
      this.level.gain.setTargetAtTime(level, t, lag)
      this.side.pan.setTargetAtTime(heard.pan, t, lag)
      this.shelf.gain.setTargetAtTime(heard.shelfDb, t, lag)
      this.input.frequency.setTargetAtTime(hz, t, .07)
    } else {
      this.level.gain.setValueAtTime(level, t)
      this.side.pan.setValueAtTime(heard.pan, t)
      this.shelf.gain.setValueAtTime(heard.shelfDb, t)
      this.input.frequency.setValueAtTime(hz, t)
    }
  }

  // The room hears it too.
  also(room: AudioNode) { this.side.connect(room) }
  // It stops in a moment, as a bird does when something comes too close.
  hush(t: number) {
    this.level.gain.cancelScheduledValues(t)
    this.level.gain.setTargetAtTime(0, t, .03)
  }
  leave() { this.side.disconnect() }
}
