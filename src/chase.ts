import { MathUtils } from 'three'
import type { SceneState } from './replay'
import type { TrackFrame } from './types'

const { clamp, smoothstep, smootherstep } = MathUtils
const follow = (from:number, to:number, rate:number, dt:number) =>
  from + (to-from) * -Math.expm1(-dt*rate)
// An item boost (Túrbó, Alda, Þotuhreyfill, a pass reward) pulls the lens
// and lifts the speed streaks as a nitro bottle does. Solo and split races
// draw Motion's view, which carries the seat's itemBoost. A LAN playback
// view or a finished race hands over its items, which name the seat on
// camera. A replay sample has neither.
type ItemBoost = {items?:{player?:{turbo:number}}}
const boosting = (state:SceneState) =>
  state.player.boost || !!state.itemBoost || ((state as ItemBoost).items?.player?.turbo ?? 0) > 0

// The camera responds to what the tyres do during the chase. Two
// different time constants give a short pull on boost and a soft return.
// The rig's position remains relative to the current car, never to a point
// left on the other side of a recovery or the end of the previous lap.
export class Chase {
  private thrust = 0
  private rate = 0
  private settled = 0
  private roll = 0
  private slip = 0
  private pitch = 0
  private velocity?: number
  private pace?: number
  private crest = 0
  private drive = 0
  back = 0
  height = 0
  zoom = 0
  bank = 0
  side = 0
  exposure = 0

  /** The settled boost, 0..1: the slow part of the boost response. */
  get boost() { return this.settled }

  reset() {
    this.thrust = this.rate = this.settled = this.roll = this.slip = 0
    this.velocity = this.pace = undefined
    this.pitch = this.crest = this.drive = 0
    this.back = this.height = this.zoom = this.bank = this.side = this.exposure = 0
  }

  update(state: SceneState, frame: TrackFrame, ahead: TrackFrame, dt:number,
         enabled:boolean, tractor:boolean, wide:boolean, bumper:boolean) {
    if (!enabled) {
      this.reset()
      return
    }
    if (dt <= 0) return
    const r = state.player
    const v = r.speed
    const running = state.countdown <= 0
    // Ignore spikes in acceleration from a collision. The impact already
    // has its own camera response. Keep the normal motion below that level.
    const load = clamp((v-(this.velocity ?? v))/(dt*16),-1,1)
    this.velocity = v
    this.drive = follow(this.drive, running ? smootherstep(v,3,50) : 0,5,dt)
    // Closed-form critically damped travel. The lens starts opening with
    // zero velocity, and a quick second tap carries its previous velocity.
    const omega = 22, decay = Math.exp(-omega*dt)
    const boost = Number(boosting(state))
    const error = this.thrust - boost
    const step = (this.rate + omega*error) * dt
    this.thrust = boost + (error + step)*decay
    this.rate = (this.rate - omega*step)*decay
    this.settled = follow(this.settled, boost, 3.9, dt)
    this.pitch = follow(this.pitch, load * smoothstep(v,1,14), 6.8, dt)
    this.roll = follow(this.roll, r.steer, 4.3, dt)
    this.slip = follow(this.slip, Math.tanh((r.yaw - Math.atan2(r.sideSpeed,Math.max(6,v))) * 3.4), 6.7, dt)
    const falling = smoothstep(frame.forward.y - ahead.forward.y,.012,.12)
    this.crest = follow(this.crest, falling, 8, dt)

    const pulse = this.thrust - this.settled
    // A strike can cut tens of metres per second in one tick. Absorb
    // that step in the lens, leaving boost, shake and the shutter live.
    const target = Math.min(1, v / 65)
    const speed = this.pace = follow(this.pace ?? target, target, 20, dt)
    // Crossing from one slide to the other used to reverse the vertical
    // velocity instantly at zero slip. Round the bottom of the arc.
    const lift = this.slip * this.slip * (2 - Math.abs(this.slip))
    const weight = wide ? .38 : 1
    // At speed bring the lens closer to the surface to amplify parallax.
    // Briefly pull back under power. On the far side of a crest retain
    // extra height so that the road remains visible over the roof.
    this.back = weight * (-(tractor ? 1.14 : .77) * this.drive + .52*pulse + .14*this.pitch)
    this.height = weight * (-(tractor ? .89 : .59) * this.drive - .12*this.pitch +
        speed * (.54*this.crest + .39*lift))
    this.side = weight * this.slip * (tractor ? .8 : .64)
    this.bank = speed * (this.roll*.021 + this.slip*.016) * (bumper ? .55 : 1)
    this.zoom = speed*4.3 + this.settled*5.1 + pulse*8.5
    // Shutter time is independent of frame rate. The near field ramps up
    // gradually, including when crossing the threshold in either direction.
    this.exposure = smoothstep(v,18,43) * (.0055 + .0042*this.thrust + .0015*Math.max(0,pulse))
  }
}
