import * as T from 'three'
import { cars } from './cars'
import { pipesOf, type Pipes } from './exhaust'
import { Flames } from './flames'
import { GlowLights } from './glow-lights'
import { NitroShow, type NitroState } from './nitro-show'
import type { SkyLight } from './sky'
import { Sparks } from './sparks'
import type { Car, VehicleModel } from './types'

// The fire of a nitro bottle where nobody races: the open valley, every chapter
// of the story, Karmageddon. Whatever drives there has pipes, and the pipes know
// when the bottle is open, so no game has to tell. High only. One of these for a
// visit, made and drawn once behind its loading card.

interface Seen { model:VehicleModel, pipes:readonly Pipes[], at:T.Vector3, was:boolean }

export class FieldNitro {
  readonly root = new T.Group()
  private readonly clock = {value:0}
  private readonly flames = new Flames(64, 'Field flames', 'flames', this.clock)
  private readonly glow = new GlowLights()
  private readonly sparks = new Sparks(2048, 'Field sparks', 'tyre sparks', this.clock)
  private readonly show:NitroShow
  private seen:Seen[] = []
  private known = -1
  private readonly state:NitroState = {boosting:false, speed:0, lifted:false}

  constructor(light:SkyLight, winter:boolean, density:number, private readonly vehicles:readonly VehicleModel[]) {
    this.root.name = 'Field nitro'
    this.glow.night = light === 'aurora'
    this.show = new NitroShow(this.flames, this.sparks, this.glow, undefined, 8, density)
    this.show.against(light, winter)
    this.root.add(this.show.root, this.flames.mesh, this.glow.mesh, this.sparks.mesh)
  }

  // Games bring their machines whenever they like. The lists are made when one comes, never in between.
  private look() {
    const {vehicles} = this
    this.known = vehicles.length
    this.seen = vehicles.map(model => ({model, pipes:pipesOf(model.root), at:model.root.position.clone(), was:false})).filter(s => s.pipes.length)
    this.show.bind(this.seen.map(({model:{root}}) => {
      const id:Car['id'] = cars.find(c => c.make + ' ' + c.model === root.name)?.id ?? 'cx30'
      return {root, id, halfWidth:id === 'motorbike' ? .42 : id.startsWith('massey') ? 1.05 : .95, halfLength:id === 'motorbike' ? 1.05 : id.startsWith('massey') ? 1.9 : 2.2}
    }))
  }

  /** Once a frame, before the first lens. */
  step(dt:number) {
    if (this.vehicles.length !== this.known) this.look()
    if (!(dt > 0)) return
    this.clock.value += dt
    const {state, seen} = this
    for (let i = 0; i < seen.length; i++) {
      const {model:{root}, pipes, at} = seen[i], p = root.position
      const speed = Math.hypot(p.x - at.x, p.z - at.z) / dt, climb = (p.y - at.y) / dt
      at.copy(p)
      state.boosting = pipes[0].flow.x > .3 && pipes[0].flow.w > 0
      state.speed = speed < 160 ? speed : 0
      state.lifted = Math.abs(climb) > 5 + .22 * speed
      root.updateWorldMatrix(true, false)
      this.show.step(i, Math.min(.05, dt), this.clock.value, state, 1)
    }
  }

  /** What one lens sees. */
  draw(eye:T.Vector3, seat:0|1 = 0, warm = false) {
    this.flames.begin(seat)
    this.glow.begin(seat)
    this.show.draw(this.clock.value, eye, mine)
    this.flames.end(warm)
    this.glow.end(warm)
    this.show.end(warm)
    this.sparks.flush(warm)
  }
}
const mine = (car:number) => car === 0
