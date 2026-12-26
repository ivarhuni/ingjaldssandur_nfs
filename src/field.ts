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
  hint?(action:"item"|"boost"|"reset"|"brake"|"handbrake"|"throttle"|"steer"|"shiftUp"|"shiftDown", seat?:'driver'|'helper'): string
  /** One soft struck note, now or so many seconds from now. */
  chime?(frequencyHz:number, after?:number):void
  horn?(voice:import('./story-horn').HornVoice):void
  driverHero?():"aron"|"joi"
  /** The profile driver's id, for portrait art on the player's own vehicle. */
  portrait?: string
  trick?(kind:Trick | 'out', level:number, pan:number):void
  /** Somebody stands under a roof: 0 in the open, 1 in the middle of a closed house. Wind and rain are heard as far away as that. */
  roof?(over:number):void
  /** The lens has gone under water, or is out of it again: the world sounds like it. */
  submerge?(on:boolean):void
  townSound?(kind:TownSound, level:number, pan:number):void
  /** One of the item game's sounds (Soundtrack.itemCue). False while it cannot play. */
  itemCue?(cue:import('./item-sounds').ItemCue):boolean
  /** One layered impact on the shared bus (Soundtrack.playImpact). */
  impact?(kind:import('./impact-kit').ImpactKind, intensity:number, position:{pan:number, distance:number, material?:import('./impact-kit').ImpactMaterial},
    mix?:import('./impact-kit').ImpactMix):void
  grid?(countdown:number): void
  engine?(dt:number,race:import('./race').Race): void
  motor?(dt:number,speed:number,throttle:number,sliding:boolean,impact:number,boost:boolean,
         car?:Car,tune?:Tune,at?:import('./field-session').FieldPlace): void
  /** Leave the vehicle behind while the rest of the valley keeps playing. */
  parkMotor?():void
  /** What each of two players does with their own hands, when both have a job of their own. Undefined for one player. */
  seats?(): {readonly driver:Drive, readonly helper:Drive} | undefined
  /** Fog lies in the low ground, as in a race at dawn (High). Once, in the mission's constructor. */
  mist?(): void
  /** No grass grows through this mesh; the fourth number of its vertex colours says how bare the ground is. In the mission's constructor. */
  bare?(earth: import('three').Mesh): void
  /** Both seats' pedals for a job the pair shares. Undefined for one player. */
  pedals?(): readonly boolean[] | undefined
  /** The neon lever's own sounds on the effects bus. */
  neonCue?(cue:import('./neon-sound').NeonCue, place:import('./neon-save').NeonPlace): void
  /** The road crew's machine sound kit on the road bus, while it can sound. */
  works?(): import('./roadworks-sound').RoadworksSound | undefined
  /** What the second of two people does with the arrows: for a job of their own beside the driver's. */
  second?(): Pick<Drive,'steer'|'throttle'|'brake'> | undefined
  /** Sun (0) or shower (1) in a mission whose light is 'rain', over so many seconds; none: at once, behind the loading card. */
  weather?(shower:number, seconds?:number): void
  /** How many times brighter the picture is developed than its light has it; 1 as it was. For a sky that clears while people play. */
  expose?(k:number): void
  /** The sounds of the kitchen in the barn, while they can sound. */
  kitchen?(): import('./bakery-sound').BakerySound | undefined
  /** Things a mission has put on the meadow in its constructor: no grass grows through them. */
  stand?(things:readonly import('three').Object3D[]): void
  /** A building of the farms that is left out of the valley, for the mission brings it itself (farm-parcels.ts). */
  brings?: string
  /** The bales of the farms within r of a place lie there no longer, until what it gives back is called. */
  clearBales?(x:number, z:number, r:number): ()=>void
  /** What a mission drives over the meadow, once a frame: it lays the grass down and leaves tracks. The nose is at -z. */
  tread?(things:readonly import('./meadow').GrassCar[], dt:number): void
  /** Feet of animals on the meadow: one patch of it is laid over along dx, dz (meadow-tracks.ts). */
  press?(x:number, z:number, dx:number, dz:number, half:number, power?:number): void
  /** A mission's own sound kit on the road bus, made once while it can sound and thrown away with the visit. */
  soundKit?<K extends {dispose():void}>(name:string,make:(ctx:BaseAudioContext,out:AudioNode)=>K):K|undefined
  /** For so many seconds nothing else is heard: the breath before something great lands. */
  breath?(seconds:number):void
  /** Two on the halves of one keyboard: whose half has W. Undefined for one player, and with a pad. */
  wasd?():'driver'|'helper'|undefined
  /** Both heroes' pedals, 0 to 1, driving or not: a film answers each of them. */
  heroPedals?(): {aron:number, joi:number}
  /** Single effects on the road share the scene shelf without taking its voice. */
  sceneCue?(name:import('./scene-cues').SceneCueName|import('./kid-voices').KidCue,at?:import('./scene-sound').CueAt):import('./scene-sound').HeldCue|undefined
  prepareCue?(name:import('./scene-cues').SceneCueName|import('./kid-voices').KidCue,at?:import('./scene-sound').CueAt):void
  /** This visit is the next step of the story, and not one from the map or played again. */
  onTrail?:boolean
  /** Opener selected for this visit, in the world or just played on the trail. Absent on retry or replay. */
  sagaOpening?:string
  /** Final car pose of the film just cut to this drive, before its set retired. */
  sagaHandoff?:{x:number,z:number,yaw:number,speed:number}
  /** Continue an excursion on a fresh circuit. Build the new grid on this
      context's replacement root before its first draw. */
  nextCircuit?(track:Track,light:SkyLight,winter?:boolean):void
  /** A film's own sound and voice, while sound can play (Soundtrack.playScene). */
  film?(cues:readonly import('./scene-cues').SceneCue[], bed:import('./scene-cues').SceneBed|undefined, seconds:number, room?:import('./scene-cues').SceneRoom):
    import('./cutscene-player').SceneAudio | undefined
  car: Car
  tune(car:Car): Tune
  prepareVehicle?(vehicle:VehicleModel): void
  ground(x:number,z:number): number
  /** The lens of the picture on the screen, as it stood in the last frame. */
  lens?(): import('three').PerspectiveCamera
  draw(eye:Vector3,target:Vector3,fov:number,dt:number,driver?:VehicleModel,speed?:number): void
  /** seats: a local pair's result, one row per seat, the better placed first. */
  end(summary:string, score?:number, seats?:readonly FieldSeatResult[]): void
  prepareCraft?(root:import('three').Group): ((x:number,z:number)=>void)|void
  /** No grass over the instances of this mesh, from now on: ground that people dig up (src/earth-site.ts). */
  dugUp?(node:import('three').InstancedMesh): void
  flightCue?(name:string): void
  /** Plays a line of src/story-voices by its id, after the ones already waiting: over the handset, unless radio is false. */
  /** wait below 0: it is said within that many seconds, or not at all: a count that comes late counts nothing. */
  say?(cue:string, radio?:boolean, wait?:number): void
  /** Calls TF-LÓA (src/rescue-call.ts). Put the vehicle where it should come back to first. False when nobody can come. */
  rescue?(call:import('./rescue-call').RescueCall): boolean
  /** She has the car, and the players wait for the road. */
  rescuing?(): boolean
  /** Her rotor on the road bus, while it can sound (src/rescue-sound.ts). */
  rescueRotor?(): import('./rescue-sound').RescueRotor | undefined
  /** The frame round the mission: films, changes of scene, the host, helping signs, the win. Ask with missionKit(ctx). */
  kit?: import('./mission-kit').MissionKit
}
/** One seat's row on a local pair's result screen (Karmageddon K13). */
export type FieldSeatResult = {seat:number, colour:string, trophy:boolean, finish:string, did:string, points:string}
export interface FieldMode {
  update(dt:number, input:Drive): void
  dispose(): void
  /** What there is to do now, in words: for whoever reads on the pause page. Without it, the errand of the whole mission (pauseErrand). */
  readonly errand?: string
}
