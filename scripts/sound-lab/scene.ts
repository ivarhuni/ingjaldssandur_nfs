// Sounds built from Web Audio nodes are rendered in the headless shell, on an
// OfflineAudioContext that stops 60 times a second so the game code can run on
// the real audio clock. Each sound lane adds scripts/sound-lab/scenes/<lane>.ts
// with `export const scenes`. The folder is read at build time. Import game
// code as '../../../src/...': --base then swaps the whole src tree underneath.
import { cars, makeTune } from '../../src/cars'
import { Race } from '../../src/race'
import { road624 } from '../../src/road-624'
import { racingTracks, tracks } from '../../src/tracks'
import type { Car } from '../../src/types'
import type { Expect } from './subjects'

export interface Scene {
  seconds: number
  // Compare both sides of the master in a scene playing the complete mix.
  meterLimiter?: boolean
  // The sound again with other random numbers, each on a fresh context. With
  // strip the takes follow one another on one context instead, as in a game:
  // play() runs once and take i starts at i * seconds.
  takes?: number
  strip?: boolean
  expect?: Expect
  // The recording follows surfaceCycle(). Says whether this ground squeals.
  surface?: {squeals: boolean}
  play(kit: Kit): void | Promise<void>
}
export type Scenes = Readonly<Record<string, Scene>>
// One kernel as the audio thread runs it, 128 samples a call, for `cpu`.
export type Kernels = Readonly<Record<string, (rate: number) => (left: Float32Array, right: Float32Array) => void>>

// Private fields of the game classes are read here, so the types stay loose.
// biome-ignore lint: the lab looks inside
export type Loose = any

export interface Kit {
  ctx: AudioContext
  rate: number
  take: number
  // Calls step 60 times a second while the sound is made. t is ctx.currentTime.
  run(step: (t: number, frame: number) => void | Promise<void>): void
  // The shipping mixer. Waits for the worklets and the impact bake.
  game(options?: {master?: number; music?: number; sfx?: number; scene?: string; worklet?: boolean}): Promise<Loose>
  // Only this node is heard, at the effects fader's level.
  solo(game: Loose, node: AudioNode): void
}
// What a new player has: src/profile.ts. Music is off unless a scene wants it.
export const freshFaders = {master: .7, music: 0, sfx: .85}

export interface DriveOptions {
  car?: Car['id']; course?: string; rivals?: boolean
  rain?: boolean; winter?: boolean; worklet?: boolean; onCourse?: boolean
  // engine: the player's own. ground: tyres, stones, skid and wind. rivals: the
  // other cars. cues: gears, nitro, drift and hits. mix: everything.
  stem?: 'mix' | 'engine' | 'ground' | 'rivals' | 'cues'
  festival?: boolean
  prime?: boolean
  update?: boolean
}
export function makeRace({car = 'cx30', course = 'brekka', rivals = true, festival}: DriveOptions): Loose {
  const track = course === '624' ? road624 : (festival ? racingTracks : tracks).find(t => t.id === course)!
  const ride = cars.find(c => c.id === car)!
  const race: Loose = new Race(track, ride, makeTune(ride), false, 'club', rivals ? 0 : 1)
  race.countdown = 0
  race.time = 1
  return race
}

// Drives the production mixer from scripted telemetry. frame sets the race's
// fields for time t; the mixer is updated after it.
export async function drive(kit: Kit, options: DriveOptions, frame: (race: Loose, t: number, game: Loose) => void) {
  const game = await kit.game({scene: options.prime ? 'menu' : 'race', worklet: options.worklet})
  if (options.rain || options.winter) game.weather(!!options.rain, !!options.winter)
  const race = makeRace(options)
  // Match main.ts's loading card. On the earlier release prepareRace baked
  // the samples, and only the first update built the engine graph.
  if (options.prime) {
    game.prepareRace(race)
    game.primeRace?.(race)
    game.mode('race')
  }
  kit.run((t, i) => {
    frame(race, t, game)
    game.update(1 / 60, race, options.onCourse ?? true)
    if (i) return
    const road = game.road
    if (options.stem === 'engine') kit.solo(game, road.physical)
    if (options.stem === 'rivals') kit.solo(game, road.rivalLevel)
    if (options.stem === 'ground') for (const node of [road.physical, road.waveLevel, road.air, road.hiss, road.rivalLevel, road.landscape?.bus, game.world?.ambience.bus, game.world?.space.out]) node?.disconnect()
    if (options.stem === 'cues') {
      const out = game.studio.bus(game.studio.roadLevel)
      road.cues.out = out
      kit.solo(game, out)
    }
  })
  return {game, race}
}
