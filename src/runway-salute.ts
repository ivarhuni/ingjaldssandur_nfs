import * as T from 'three'
import { featureAnchor } from './course-cards'
import type { RunwayFormation } from './runway-formation'

// One forward pass on each approach to the strip. The biplane points
// along its local +X and its starboard wing is +Z. The airshow mast
// sits 25 m above the runway; the plane leaves view at `leave`.
const mast = featureAnchor('airport.airshow', 'airshow.mast')
const leave = featureAnchor('airport.airshow', 'airshow.leave')
const start = featureAnchor('airport.airshow', 'formation.start')
const end = featureAnchor('airport.airshow', 'formation.end')
export class RunwaySalute {
  readonly sweep = new T.Vector2()
  private previous = -Infinity
  private phase = 0
  private side = 0
  private exit = 0
  private lastDistance = 0

  constructor(private readonly plane:T.Group, private readonly length:number) {}

  reset() {
    this.previous = -Infinity
    this.sweep.set(0,0)
    this.plane.visible = true
  }

  fly(t:number, distance:number, formation:RunwayFormation) {
    // Wrap on the far side of the valley so flying through the timing
    // line on lap two doesn't reset the plane in front of the driver.
    const d = distance>this.length-900 ? distance-this.length : distance
    const dt = t-this.previous
    this.previous = t
    if (!Number.isFinite(dt) || dt<0 || this.lastDistance-d>this.length*.5) {
      this.phase = d
      this.side = this.exit = 0
    } else {
      // No hovering over a stopped car. The runway pass tracks the
      // pack at racing speed, then continues on its own if we stop.
      this.phase = Math.max(d,this.phase+dt*12)
    }
    this.lastDistance = d

    const station = this.phase
    const plane = this.plane
    plane.visible = station<leave
    this.sweep.set(0,0)
    if (!plane.visible) return

    // Both approaches begin wings-level. Ease towards the side the
    // driver has held, settling before the final sweep into the pad.
    if (!this.exit) {
      this.side = T.MathUtils.smoothstep(d,start,start+78)*T.MathUtils.clamp((formation.right-formation.left)/36,-1,1)
      // If the driver parked to watch, don't reverse the turn in
      // mid-air when they finally cross the end of the approach.
      if (station>=end) this.exit = (d>=end && formation.salute) || (this.side<0 ? -1 : 1)
    }
    const exit = this.exit
    const salute = d>=end && formation.salute===exit ? exit : 0
    const travel = .47*Math.max(0,station-end)
    const turn = Math.min(Math.PI/2,travel/31)
    const along = end+71+.47*Math.min(0,station-end)+31*Math.sin(turn)
    const across = 11*this.side+exit*(31*(1-Math.cos(turn))+travel-31*turn)
    const climb = Math.max(0,travel-8)
    // Descend from a clear patch of sky, above the launch chevrons.
    const glide = 18*(1-T.MathUtils.smoothstep(station,end-113,end+49))
    plane.position.set(across,-11+glide+.15*climb,mast-along)

    const bank = .20*T.MathUtils.smoothstep(travel,0,20)
    let dip = 0
    if (salute && travel<32) {
      // Lower the chosen wing once. An ivory glint races out to its
      // tip and down the ribbons, finished before the gold launch pad.
      dip = .34*T.MathUtils.smoothstep(travel,0,7)*(1-T.MathUtils.smoothstep(travel,10,22))
      this.sweep.set(salute,travel)
    }
    const pitch = .045*T.MathUtils.smoothstep(travel,8,20)-.10*Math.sin(Math.PI*T.MathUtils.clamp((station-(end-113))/162,0,1))
    plane.rotation.set(exit*(bank+dip),Math.PI/2-exit*turn,pitch,'YXZ')
  }
}
