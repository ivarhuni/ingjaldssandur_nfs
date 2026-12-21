// The player's engine and the cars around it, as the game plays them.
import { ArenaMotors } from '../../../src/arena-audio'
import { ArenaDriver } from '../../../src/arena-sim'
import { cars, makeTune } from '../../../src/cars'
import { fieldMotor } from '../../../src/field-session'
import { tracks } from '../../../src/tracks'
import { EngineCore, EnginePack, packVoices } from '../../../src/engine-core-worklet.js'
import { engineSpecs, engineVoices, type EngineSpec } from '../../../src/engine-specs'
import { drive, type DriveOptions, type Kernels, type Loose, type Scene } from '../scene'
import { trip } from './today'

const own = (options: DriveOptions): Scene => ({seconds: 10, play: async kit => { await drive(kit, {...options, stem: 'engine', rivals: false}, trip) }})
const others = (seconds: number, frame: (race: Loose, t: number) => void, options: DriveOptions = {}, expect?: Scene['expect']): Scene =>
  ({seconds, expect, play: async kit => { await drive(kit, {...options, stem: 'rivals'}, frame) }})

// Cars in the order of the grid: i is 0 for the first rival.
const rivals = (race: Loose, each: (other: Loose, i: number) => void) =>
  race.racers.filter((other: Loose) => other !== race.player).forEach(each)
const roll = (race: Loose, speed: number) => {
  race.player.speed = speed
  race.player.distance += speed / 60
  race.rpm = 4000; race.gear = 4
}
// Only the first rival is near. It moves at a speed of its own.
const alone = (car: string, closing: number, side: number): Scene['play'] => async kit => {
  await drive(kit, {stem: 'rivals'}, (race, t) => {
    roll(race, 20)
    rivals(race, (other, i) => {
      if (!i && t === 0) other.car = {...other.car, id: car}
      other.speed = i ? 20 : 20 + closing
      other.distance = race.player.distance + (i ? 900 + i * 20 : closing * (t - 2.5))
      other.lateral = race.player.lateral + (i ? 0 : side)
    })
  })
}

const follow = (ahead: number) => (race: Loose, t: number) => {
  roll(race, 30)
  rivals(race, (other, i) => { other.speed = 30 + 3.4 * t; other.distance = race.player.distance + (i ? 900 + i * 20 : ahead); other.lateral = race.player.lateral + 2.5 })
}

export const scenes: Readonly<Record<string, Scene>> = {
  // The arena adapter feeds the real field motor. Play only the rival
  // channel. Across the view from right to left, a crowd, then ring-outs.
  'listen-arena': {seconds: 7, expect: {truePeak: -1, momentary: [-40, -8]}, play: async kit => {
    const game = await kit.game(), field = cars.slice(0, 9).map((car, slot) => new ArenaDriver(car, slot))
    const ears = new ArenaMotors(field, 0, false), centre = {x:12, z:-24}
    const motor = fieldMotor(game, tracks.find(t => t.id === 'brekka')!, cars[0], makeTune(cars[0]))
    motor.prepare(field.slice(1).map(d => d.car))
    kit.solo(game, game.road.rivalLevel)
    kit.run(t => {
      for (let i=1; i<field.length; i++) {
        const d = field[i]
        d.x = 18 * (2-t)
        d.z = -4 - 2*i
        d.vx = -18
        d.outUntil = t > 5 || (i > 1 && t < 3.75) ? 8 : 0
      }
      motor(1 / 60, 0, 0, false, 0, false, undefined, undefined, ears.frame(centre, 0))
    })
  }},
  'engine-cx30': own({}), 'engine-lancer': own({car: 'lancer'}), 'engine-legacy01': own({car: 'legacy01'}),
  'engine-massey-max': own({car: 'massey-max'}), 'engine-motorbike': own({car: 'motorbike'}),
  'engine-corolla-loops': own({car: 'corolla', worklet: false}),
  // On the bumper: less exhaust, more intake and block.
  'engine-cx30-bumper': {seconds: 10, play: async kit => {
    await drive(kit, {stem: 'engine', rivals: false}, (race, t, game) => { game.bumper = true; trip(race, t) })
  }},
  // A hit at 3 s in fifth gear.
  'engine-cx30-hit': {seconds: 6, play: async kit => {
    await drive(kit, {stem: 'engine', rivals: false}, (race, t) => {
      trip(race, 7)
      const state = race.items.player
      state.reaction = t > 3 && t < 3.9 ? {kind: 'spin', pose: 'spin', soft: false} : null
      state.react = Math.max(0, t - 3)
    })
  }},
  // One car passes 2.5 m to the side, 30 m/s faster.
  'pack-pass-30': {seconds: 5, expect: {doppler: {speed: 30}}, play: alone('corolla', 30, 2.5)},
  'pack-pass-lundi': {seconds: 5, play: alone('lundi', 22, -2)},
  // A car works hard ahead, at the levels of the mix plan.
  'pack-ahead-8': others(3, follow(8), {}, {momentary: [-27, -23]}),
  'pack-ahead-30': others(3, follow(30), {}, {momentary: [-37.5, -32.5]}),
  // The child passes a tractor.
  'pack-overtake': {seconds: 5, play: alone('massey', -18, 2.2)},
  'pack-grid': others(5, (race, t) => {
    race.countdown = Math.max(0, 3 - t)
    race.time = Math.max(0, t - 3)
    const v = Math.max(0, t - 3) * 9
    race.player.speed = v; race.player.distance += v / 60
    rivals(race, (other, i) => { other.speed = v * (1 + .02 * i); other.distance += other.speed / 60 })
  }),
  'pack-field': others(10, (race, t) => {
    roll(race, 34)
    rivals(race, (other, i) => {
      other.distance = race.player.distance + (i - 2) * 9 + 14 * Math.sin(t * .5 + i)
      other.speed = 34 + 7 * Math.cos(t * .5 + i)
      other.lateral = i % 2 ? 2.4 : -2.4
    })
  }),
}

const controls = Float32Array.from({length: packVoices * 6}, (_, i) => [0, 5200, 1, 10, 3, 0][i % 6] + (i % 6 ? 0 : i / 6 * 3))
export const kernels: Kernels = {
  ...Object.fromEntries(engineVoices.map(id => ['next-' + id, (rate: number) => {
    const unit = new EngineCore(rate, engineSpecs[id])
    return (left: Float32Array, right: Float32Array) => unit.render(left, right, 4500, 1, 0, 0)
  }])),
  'next-pack': rate => {
    const pack = new EnginePack(rate, engineVoices.map((id): EngineSpec => engineSpecs[id])), send = new Float32Array(128)
    let t = 0
    return (left, right) => {
      t += left.length / rate
      for (let i = 0; i < packVoices; i++) controls[i * 6 + 3] = 20 * Math.sin(t + i)
      pack.render(left, right, send, controls)
    }
  },
}
