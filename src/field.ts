import type { Group, Vector3 } from 'three'
import type { Car, Drive, Track, Tune, VehicleModel } from './types'
import type { SkyLight } from './sky'

export type Trick = 0 | 1 | 2

export interface FieldContext {
  root: Group
  hud: HTMLElement
  track: Track
  light: SkyLight
  winter: boolean
  motion?: boolean
  itemHeld?(): boolean
  lan?: import("./lan").LanRace
  hint?(action:"item"|"boost"|"reset"|"brake"|"handbrake"|"throttle"|"shiftUp"|"shiftDown"): string
  chime?(frequencyHz:number):void
  driverHero?():"aron"|"joi"
  trick?(kind:Trick | 'out', level:number, pan:number):void
  grid?(countdown:number): void
  engine?(dt:number,race:import('./race').Race): void
  motor?(dt:number,speed:number,throttle:number,sliding:boolean,impact:number,boost:boolean,
         car?:Car,tune?:Tune): void
  car: Car
  tune(car:Car): Tune
  prepareVehicle?(vehicle:VehicleModel): void
  ground(x:number,z:number): number
  draw(eye:Vector3,target:Vector3,fov:number,dt:number,driver?:VehicleModel,speed?:number): void
  end(summary:string, score?:number): void
}
export interface FieldMode {
  update(dt:number, input:Drive): void
  dispose(): void
}
