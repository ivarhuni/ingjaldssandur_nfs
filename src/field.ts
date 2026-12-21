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
  /** One of the item game's sounds (Soundtrack.itemCue). False while it cannot play. */
  itemCue?(cue:import('./item-sounds').ItemCue):boolean
  /** One layered impact on the shared bus (Soundtrack.playImpact). */
  impact?(kind:import('./impact-kit').ImpactKind, intensity:number, position:{pan:number, distance:number},
    mix?:import('./impact-kit').ImpactMix):void
  grid?(countdown:number): void
  engine?(dt:number,race:import('./race').Race): void
  motor?(dt:number,speed:number,throttle:number,sliding:boolean,impact:number,boost:boolean,
         car?:Car,tune?:Tune,at?:import('./field-session').FieldPlace): void
  /** Both seats' pedals for a job the pair shares. Undefined for one player. */
  pedals?(): readonly boolean[] | undefined
  /** The neon lever's own sounds on the effects bus. */
  neonCue?(cue:import('./neon-sound').NeonCue, place:import('./neon-save').NeonPlace): void
  /** The road crew's machine sound kit on the road bus, while it can sound. */
  works?(): import('./roadworks-sound').RoadworksSound | undefined
  /** Both heroes' pedals, 0 to 1, driving or not: a film answers each of them. */
  heroPedals?(): {aron:number, joi:number}
  /** Single effects on the road share the scene shelf without taking its voice. */
  sceneCue?(name:import('./scene-cues').SceneCueName,at?:import('./scene-sound').CueAt):import('./scene-sound').HeldCue|undefined
  prepareCue?(name:import('./scene-cues').SceneCueName,at?:import('./scene-sound').CueAt):void
  /** Keep the last two lines for the finale when driving the tenth chapter. */
  holdRally?:boolean
  /** Opener selected for this visit, in the world or just played on the trail. Absent on retry or replay. */
  sagaOpening?:string
  /** Final car pose of the film just cut to this drive, before its set retired. */
  sagaHandoff?:{x:number,z:number,yaw:number,speed:number}
  /** Continue an excursion on a fresh circuit. Build the new grid on this
      context's replacement root before its first draw. */
  nextCircuit?(track:Track,light:SkyLight):void
  /** A film's own sound and voice, while sound can play (Soundtrack.playScene). */
  film?(cues:readonly import('./scene-cues').SceneCue[], bed:import('./scene-cues').SceneBed|undefined, seconds:number, room?:import('./scene-cues').SceneRoom):
    import('./cutscene-player').SceneAudio | undefined
  car: Car
  tune(car:Car): Tune
  prepareVehicle?(vehicle:VehicleModel): void
  ground(x:number,z:number): number
  draw(eye:Vector3,target:Vector3,fov:number,dt:number,driver?:VehicleModel,speed?:number): void
  /** seats: a local pair's result, one row per seat, the better placed first. */
  end(summary:string, score?:number, seats?:readonly FieldSeatResult[]): void
  prepareCraft?(root:import('three').Group): ((x:number,z:number)=>void)|void
  flightCue?(name:string): void
}
/** One seat's row on a local pair's result screen (Karmageddon K13). */
export type FieldSeatResult = {seat:number, colour:string, trophy:boolean, finish:string, did:string, points:string}
export interface FieldMode {
  update(dt:number, input:Drive): void
  dispose(): void
}
