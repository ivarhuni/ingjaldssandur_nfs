// The Spitfire as a flight craft: the airframe, the two heroes seated in
// tandem by measurement, and the pose the flight scene calls every frame.
import * as T from 'three'
import { aviator, type Pilot } from './flight-craft-detail'
import { detail, spitfireAirframe, type SpitfireParts } from './spitfire-airframe'
import { letteringMask, nicknameScript, paintedAtlas, vertexPaint, type Livery } from './spitfire-livery'
import { atlasTextures, enamel } from './spitfire-material'
import { spitfireSpec as S, airframeScale, levelLift } from './spitfire-spec'
import { SpitfireRig, type FlightState } from './spitfire-rig'
import { SpitfireEffects } from './spitfire-effects'

export type AirframeChoice = 'spitfire' | 'bush'

/** The Spitfire, unless a development build asks for the old plane with ?airframe=bush. */
export function defaultAirframe(): AirframeChoice {
  if (!import.meta.env?.DEV || typeof location === 'undefined') return 'spitfire'
  return new URLSearchParams(location.search).get('airframe') === 'bush' ? 'bush' : 'spitfire'
}

/** Head centres in the airframe's level frame, pilot in front. */
export const headCentres = {
  front: new T.Vector3(...S.crew.front_head_centre).setY(S.crew.front_head_centre[1] + levelLift),
  rear: new T.Vector3(...S.crew.rear_head_centre).setY(S.crew.rear_head_centre[1] + levelLift),
}

type Seat = {seat: T.Group, neck: T.Group, offset: T.Vector3}

/** Seats a figure at true size inside the scaled airframe. Its head box,
 *  measured at the rest pose, is what lands on the seat's head centre. */
function seated(deck: T.Group, child: boolean, material: T.Material): Seat {
  const {seat, neck} = aviator(deck, child, material)
  seat.scale.setScalar(S.crew.seat_group_scale / airframeScale)
  neck.rotation.set(0, Math.PI, 0)
  deck.updateWorldMatrix(true, true)
  const box = new T.Box3().setFromObject(neck, true)
  const centre = deck.worldToLocal(box.getCenter(new T.Vector3()))
  return {seat, neck, offset: centre.sub(seat.position)}
}

export class Spitfire {
  readonly parts: SpitfireParts
  readonly crew: [adult: Seat, child: Seat]
  readonly rig: SpitfireRig
  readonly effects: SpitfireEffects
  private pilot: Pilot = 'aron'
  private time = 0
  constructor(readonly root: T.Group, readonly plate: string, readonly livery: Livery = 'dday') {
    this.parts = spitfireAirframe(root)
    this.paint()
    const deck = new T.Group()
    deck.name = 'Flight deck'
    this.parts.airframe.add(deck)
    const material = new T.MeshStandardMaterial({vertexColors: true, roughness: .62})
    material.userData.castShadow = false
    this.crew = [seated(deck, false, material), seated(deck, true, material)]
    this.seat('aron')
    this.rig = new SpitfireRig(this.parts, root, () => {
      const [adult, child] = this.crew, front = this.pilot === 'aron' ? child : adult
      return [{neck: adult.neck, front: front === adult}, {neck: child.neck, front: front === child}]
    })
    this.effects = new SpitfireEffects(this.parts, this.parts.tier === 'low' ? S.finisher.burst.particles_low : S.finisher.burst.particles_high)
  }
  finish() {}
  /** The livery: a painted atlas at High and Medium, vertex colours at Low. */
  private paint() {
    const {tier, painted, airframe} = this.parts, old = this.parts.paint
    const mask = letteringMask(this.plate), script = nicknameScript()
    let material: T.MeshPhysicalMaterial
    if (!detail[tier].atlas) {
      const colours = vertexPaint(painted, this.livery, mask, script)
      const all = new Float32Array(colours.reduce((n, c) => n + c.length, 0))
      colours.reduce((at, c) => { all.set(c, at); return at + c.length }, 0)
      const skin = airframe.getObjectByName('Airframe skin') as T.Mesh
      skin.geometry.setAttribute('color', new T.BufferAttribute(all, 3))
      material = enamel()
    } else material = enamel(atlasTextures(paintedAtlas(painted, detail[tier].atlas, this.livery, this.plate, tier, mask, script)))
    airframe.traverse(o => { if (o instanceof T.Mesh && o.material === old) o.material = material })
    old.dispose()
    this.parts.paint = material
  }
  /** The hero who flies sits in front; the other sits behind. */
  seat(pilot: Pilot) {
    this.pilot = pilot
    const [adult, child] = this.crew
    const front = pilot === 'aron' ? child : adult, rear = front === adult ? child : adult
    front.seat.position.copy(headCentres.front).sub(front.offset)
    rear.seat.position.copy(headCentres.rear).sub(rear.offset)
  }
  pose(time: number, speed: number, airborne: number, pilot: Pilot, state?: FlightState) {
    this.pilot = pilot
    this.seat(pilot)
    this.rig.update(time, speed, airborne, state)
    const dt = Math.max(0, Math.min(.12, time - this.time))
    this.time = time
    this.effects.update(dt, this.rig, state?.boost ?? 0)
    // The cues go to the flight scene, which hands them to the Merlin.
    return this.rig.cues.splice(0)
  }
}
