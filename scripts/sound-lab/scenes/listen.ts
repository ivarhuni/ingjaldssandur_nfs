// Matched takes on the current mixer and on 8a896a8. The original game had
// no ghost. For that pair only, play the same melody on its story chime.
import { scenes as items } from './items'
import { makeTune } from '../../../src/cars'
import { drive, makeRace, type DriveOptions, type Scene } from '../scene'

const turn = (car: DriveOptions['car'], mode: 'idle'|'launch'|'tunnel'): Scene => ({
  seconds: 5,
  play: async kit => {
    const {game} = await drive(kit, {car, rivals:false}, (race, t, game) => {
      const idle = mode === 'idle', tunnel = mode === 'tunnel'
      const ramp = Math.max(0, t - .55), up = Math.floor(ramp / 1.45)
      race.time = 3 + t
      race.gear = idle ? 1 : tunnel ? 4 : up + 1
      race.rpm = idle ? 900 : tunnel ? 4200 : (up ? 3650 : 900) + ramp % 1.45 * (up ? 2150 : 3980)
      race.throttle = idle ? 0 : tunnel ? .66 : t < .55 ? .15 : 1
      race.player.speed = idle ? 0 : tunnel ? 28 : 49 * (1 - Math.exp(-ramp / 2.7))
      race.player.distance += race.player.speed / 60
      if (tunnel) game.world?.room(t > 1 && t < 3.4 ? 'tunnel' : undefined)
    })
    if (mode === 'tunnel') await game.world?.space.prepare(['valley','tunnel'])
  },
})

export const scenes: Record<string,Scene> = {
  'listen-idle': turn('cx30','idle'),
  'listen-launch': turn('cx30','launch'),
  'listen-boxer': turn('legacy01','launch'),
  'listen-massey': turn('massey','launch'),
  'listen-tunnel': turn('lancer','tunnel'),
  'listen-bazooka': items['weapon-bazooka'],
  'listen-ghost': {seconds: 5, play: async kit => {
    const game = await kit.game()
    game.prepareCue?.('ghost')
    kit.run((_, i) => {
      if (game.sceneCue) {
        if (i === 20) game.sceneCue('ghost')
      } else {
        if (i === 20) game.chime(294)
        if (i === 62) game.chime(440)
        if (i === 128) game.chime(415)
      }
    })
  }},
  // Only the second seat accelerates at first, then the first takes over.
  // The recording exposes which side of the stereo image each seat occupies.
  'listen-split': {seconds: 7, play: async kit => {
    const game = await kit.game(), a = makeRace({rivals:true, festival:true})
    a.time = 0
    const b = a.addLocalDriver(makeTune(a.racers[1].car))
    game.primeRace?.(a,b)
    for (let i = 2; i < a.racers.length; i++) a.racers[i].distance = 500
    a.countdown = b.countdown = 0
    kit.run(t => {
      for (const r of [a,b]) {
        const loud = r === b ? t > .5 && t < 3 : t > 3.5 && t < 6
        r.time = t + 1
        r.rpm = loud ? 5600 : 900
        r.throttle = loud ? 1 : 0
        r.player.speed = loud ? 16 : 0
      }
      game.update(1/60, a, true, undefined, b)
    })
  }},
}
