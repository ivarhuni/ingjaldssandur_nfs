import type { PerspectiveCamera } from 'three'
import { CameraTrauma } from './camera-trauma'
import { impacts, type Impact } from './impact-events'

// The Saga on the shared impact bus (research/gfx-decision.md W2). A story
// event (a break, a landing, a bale's thunk, a splash) is one impacts.emit:
// impacts.sound plays it through playImpact, the field lens shakes and the
// chapter's pad pulse rises, all from that one call. Presentation only: the
// chapter never reads an event back.

/**
 * The lens of every field draw. Stage.drawField updates and applies it after
 * the lens is aimed, and prepareField resets it. Only a field mode that
 * opens a feed puts events into it, so a mode with its own shake (the online
 * circuit, the arena's juice) or none at all is drawn exactly as before.
 */
export class FieldLens {
  readonly trauma = new CameraTrauma(3)
  private readonly at = { x: 0, y: 0, z: 0 }
  private feeds = 0

  /** A field mode's events reach the lens until the returned close is called. */
  open() {
    this.feeds++
    let open = true
    return () => {
      if (!open) return
      open = false
      // The last feed closing leaves the lens at rest for the next field.
      if (!--this.feeds) this.reset()
    }
  }

  hear(e: Readonly<Impact>) {
    if (this.feeds) this.trauma.hear(e, 0, this.at)
  }

  /** Call after lookAt and before the projection update. Motion off is exactly no trauma. */
  frame(cam: PerspectiveCamera, dt: number, motion: boolean) {
    const { trauma } = this
    trauma.update(dt, motion)
    cam.fov += trauma.fov
    trauma.apply(cam)
    const p = cam.position
    this.at.x = p.x
    this.at.y = p.y
    this.at.z = p.z
    // A fed field places the ear, so a story event pans and fades by distance.
    if (this.feeds) {
      const { x, y, z, w } = cam.quaternion
      impacts.listen(p.x, p.y, p.z, 1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w))
    }
  }

  reset() {
    this.trauma.reset()
  }
}
export const fieldLens = new FieldLens()

/** What a chapter's vehicle can tell: StoryChassis adds airborne and surface. */
export type StoryBody = {
  readonly x: number
  readonly z: number
  readonly speed: number
  readonly airborne?: boolean
  readonly surface?: string
  /** Re-placed this update (a reset or a return to the marker): no landing, no splash. */
  readonly recovered?: boolean
}
export type StoryEvent = Partial<Impact> & Pick<Impact, 'kind' | 'intensity'>

const clamp = (v: number) => Math.max(0, Math.min(1, v))
let current: StoryImpacts | undefined

/**
 * One per chapter run: gates the chapter's events (none before the first
 * live step, in the prime frame or in a frame without time), detects
 * landings and splashes on the vehicle, and turns every event it hears into
 * the field lens's shake and the pad's bump.
 */
export class StoryImpacts {
  /** The strongest event felt in the driver's seat this update, 0..1. StoryFeedback reads it as a bump. */
  impact = 0
  private live = false
  private primed = false
  private airborne = false
  private wet = false
  private air = 0
  private x = 0
  private y = 0
  private z = 0
  private readonly close: () => void
  private readonly stop: () => void

  constructor(private readonly lens = fieldLens) {
    this.close = lens.open()
    this.stop = impacts.subscribe(e => this.hear(e))
    current = this
  }

  /** Once per chapter update, after the vehicle moved. `y` is the ground under it. */
  step(dt: number, body: StoryBody, y: number) {
    this.impact = 0
    this.live = dt > 0 && this.primed
    this.primed = true
    this.x = body.x
    this.y = y
    this.z = body.z
    const airborne = body.airborne === true, wet = body.surface === 'water'
    // A re-placed vehicle takes its new state as it is, like the prime frame.
    if (body.recovered) this.air = 0
    else if (this.live) {
      if (airborne) this.air += dt
      // The landing rule of impact-events' LandingOnset, on the body's own flag.
      else if (this.airborne && this.air >= .25) this.emit({ kind: 'landing', cause: 'landing', seat: 0, intensity: clamp(.2 + .5 * this.air) })
      // A splash has its own sound. It is at most a medium hit for the lens and
      // the pad, so driving into water never feels like hitting a rock.
      if (wet && !this.wet && Math.abs(body.speed) > 1.5) this.emit({ kind: 'landing', cause: 'water', seat: 0, intensity: Math.min(.5, Math.abs(body.speed) / 12) })
    }
    if (!airborne) this.air = 0
    this.airborne = airborne
    this.wet = wet
  }

  /** Emit at the vehicle unless the event names its own place. False when the chapter is not live. */
  emit(e: StoryEvent) {
    if (!this.live) return false
    impacts.emit({ x: this.x, y: this.y, z: this.z, ...e })
    return true
  }

  dispose() {
    this.stop()
    this.close()
    this.live = false
    if (current === this) current = undefined
  }

  private hear(e: Readonly<Impact>) {
    this.lens.hear(e)
    // The pad feels its own seat's events whole and a world event by distance.
    if (e.seat > 0) return
    const dx = e.x - this.x, dz = e.z - this.z
    const reach = e.seat === 0 ? 1 : Math.max(0, 1 - Math.sqrt(dx * dx + dz * dz) / 30) ** 2
    const felt = e.intensity * reach
    if (felt >= .05) this.impact = Math.max(this.impact, clamp(.12 + .88 * felt))
  }
}

/** For an event site without the chapter in hand: emits through the open chapter's gate. */
export function storyImpact(dt: number, e: StoryEvent) {
  return dt > 0 && current !== undefined && current.emit(e)
}
