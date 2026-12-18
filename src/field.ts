import type { Group, Vector3 } from 'three'
import type { Car, Drive, Track, Tune, VehicleModel } from './types'
import type { SkyLight } from './sky'

export type Trick = 0 | 1 | 2
/** Kassaveisla sounds: a crate breaking, a stack toppling, a tyre or a solid hit. */
export type TownSound = 'break' | 'topple' | 'tyre' | 'solid'

export interface FieldContext {
  root: Group
  hud: HTMLElement
  track: Track
  light: SkyLight
  winter: boolean
  motion?: boolean
  itemHeld?(): boolean
  lan?: import("./lan").LanRace
  /** The key for an action; seat names one seat's key in a pair (StoryControls.label). */
  hint?(action:"item"|"boost"|"reset"|"brake"|"handbrake"|"throttle"|"shiftUp"|"shiftDown", seat?:'driver'|'helper'): string
  chime?(frequencyHz:number):void
  horn?(voice:import('./story-horn').HornVoice):void
  driverHero?():"aron"|"joi"
  /** The profile driver's id, for portrait art on the player's own vehicle. */
  portrait?: string
  trick?(kind:Trick | 'out', level:number, pan:number):void
  townSound?(kind:TownSound, level:number, pan:number):void
  /** One layered impact on the shared bus (Soundtrack.playImpact). */
  impact?(kind:import('./impact-kit').ImpactKind, intensity:number, position:{pan:number, distance:number},
    mix?:import('./impact-kit').ImpactMix):void
  grid?(countdown:number): void
  engine?(dt:number,race:import('./race').Race): void
  motor?(dt:number,speed:number,throttle:number,sliding:boolean,impact:number,boost:boolean,
         car?:Car,tune?:Tune): void
  car: Car
  tune(car:Car): Tune
  prepareVehicle?(vehicle:VehicleModel): void
  ground(x:number,z:number): number
  draw(eye:Vector3,target:Vector3,fov:number,dt:number,driver?:VehicleModel,speed?:number): void
  /** seats: a local pair's result, one row per seat, the better placed first. */
  end(summary:string, score?:number, seats?:readonly FieldSeatResult[]): void
}
/** One seat's row on a local pair's result screen (Karmageddon K13). */
export type FieldSeatResult = {seat:number, colour:string, trophy:boolean, finish:string, did:string, points:string}
export interface FieldMode {
  update(dt:number, input:Drive): void
  dispose(): void
}
