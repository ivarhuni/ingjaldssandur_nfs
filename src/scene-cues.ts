import type { Car } from './types'

// The sounds a scene can ask for. Data only: src/scene-sound.ts plays them and
// src/scene-foley.ts, src/scene-score.ts and src/ghost-voice.ts make them.
export type SceneCueName =
  // The frame itself: the bars closing, and the silence before a reveal
  'felt'|'hush'|
  // Stings for langspil, low brass, drum and bottle. lurk, plan and chase hold
  // until the cue ends. jingle and pluck take their notes from the cue
  'call'|'title'|'clue'|'lurk'|'plan'|'chase'|'button'|'solved'|
  'ident'|'jingle'|'strum'|'pluck'|'drum'|
  // Three notes in the wind, the same three at the finish line, and the pipes
  'ghost'|'ghost-home'|'pipe-long'|'pipe-middle'|'pipe-short'|
  // Feet and hands
  'boots'|'boots-grass'|'boots-snow'|'boots-timber'|'jacket'|'paper'|'rope'|'cloth'|'sheet'|'chalk'|'keys'|
  'switch'|'shutter'|'torch'|'spoon'|'pour'|'plip'|'glint'|'file'|
  // Doors and machines
  'door'|'tin-door'|'hatch'|'barn-door'|'seat'|'ratchet'|'thunk'|'creak'|'windows'|'chirp'|'slide'|'rotor'|
  'start'|'start-twice'|'launch'|'bark'|
  // The lights
  'pop'|'pops'|'winddown'|'buzz'|'hum'|'tick'|
  // What moves in the valley
  'thump'|'clatter'|'crunch'|'bell'|'bleat'|'cheer'|
  // The air of a place, held until the cue ends
  'wind'|'gust'|'surf'|'snowfall'|'meadow'|'steam'|
  // The radio
  'hiss'|'key'|
  // People without a voice speak with the horn of their machine
  `horn-${HornWho}`|'horn-tractor'|'horn'|'beep'|
  // The horn of everybody who races, as it sounds from his own machine
  `call-${import('./driver-roster').DriverId}`|
  // Two in the whole film, both in chapter 7: take 1 in the car, take 2 outside
  'reed'

export type SceneRoom = 'valley'|'yard'|'barn'|'hall'|'cabin'|'tunnel'
export interface SceneCue {
  /** Scene seconds. */
  at:number
  cue:SceneCueName
  /** World position. Without one it plays in the middle. */
  pos?:readonly [number,number,number]
  gain?:number
  /** A held sound ends here. */
  until?:number
  /** Pitch of an engine or a boot, 1 as built. Jói walks at .75, Aron at 1.3. */
  pitch?:number
  /** Which of the takes. A foley sound that comes back gets the next one by itself. */
  take?:number
  /** MIDI notes for a jingle, a strum or a pluck. */
  notes?:readonly number[]
  /** Whose engine starts, barks or leaves. */
  car?:Car['id']
  /** Where it sounds, when that is not where the rest of the scene is. */
  room?:SceneRoom
}
export type BedName = 'neon'|'spring'|'night'|'plan'
/** The bed is one piece of music; a scene moves its level and its wall. */
export interface BedStep {
  t:number
  /** 0 to 1. */
  level:number
  /** Low-pass in Hz: 320 is a song behind a wall. */
  wall:number
  /** Seconds to get there. */
  lag:number
}
export interface SceneBed { name:BedName, steps:readonly BedStep[] }

// Six people have no recorded voice. Each says everything with the same
// blasts, so a child knows who is coming before the headlights show.
export type HornWho = import('./cutscene').MuteId
export { blastGap, hornSignatures, type Signature } from './horn-signature'
