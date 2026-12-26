import { stand } from './farm-things'
import { bale, milkTable, postBox } from './farm-props'
import { farmsModelled } from './farm-stand'
import { keptHut } from './kept-hut'
import type { Frame } from './farm-kit'

// What the family at Brekka leaves about. House frame: the valley road is
// at +z, the yard and the barns at +x. Everything keeps to the walls, the garden and
// the grass, so a car has the same ground as before.
const degree = Math.PI / 180
const spots = { churns: { x: 14.6, z: 15.6, yaw: 4 }, postbox: { x: 12.6, z: 16.6, yaw: 2 } } as const

/** `free` says whether a place is clear of the road and of water. */
export function brekkaThings(home: Frame, free: (p: Frame, radius: number) => boolean) {
  const { winter, light } = home.kit
  const put = (at: Frame, id: string, x: number, z: number, yaw = 0, more: Partial<Parameters<typeof stand>[1]> = {}) => {
    const p = at.ground(x, z, yaw * degree)
    return free(p, .4) && stand('Brekka yard', { p, id, lean: true, ...more })
  }
  // The old silo east of the barns, and on it the hut from the mission once it is built.
  keptHut(home, free)
  if (!farmsModelled()) {
    // Low has no models of what lies about. What one sees from the road, and what a story opens on, is built by hand.
    for (const [build, { x, z, yaw }] of [[milkTable, spots.churns], [postBox, spots.postbox]] as const) {
      const p = home.ground(x, z, yaw * degree)
      if (free(p, .4)) build(p)
    }
    return false
  }
  // The hay barn stands at an angle to the house.
  const barn = home.at(26.17, 0, -6.06, 5.8 * degree)
  if (!put(barn, 'tank', -4.32, -6.6, 90, { lean: false })) return false
  put(barn, 'sacks', -4.05, -2.6, 90)
  put(barn, 'tyres', -3.66, 1.2, -90)
  put(barn, 'tools', -3.27, 4.1, -90, { lean: false })
  put(barn, 'barrel', -3.74, 17.1, 0, { lean: false })
  put(home, 'trailer', 15.4, -15.2, 104)
  put(home, 'driftwood', 9.4, -13.6, 84)
  put(home, 'rake', -12.4, -17.5, 40)
  put(home, 'kennel', 4.3, -5.35, 90)
  put(home, 'barrow', 5.7, 6.1, 205)
  for (const [id, { x, z, yaw }] of Object.entries(spots)) put(home, id, x, z, yaw, { lean: false })
  if (!winter) {
    put(home, 'toy', .9, 8.7, 14)
    put(home, 'bicycle', 6.25, -2.75, 118)
    put(home, 'ball', 5.6, 2.3, 40)
    // Nobody hangs out clothes in the rain.
    put(home, 'washing', -8.4, 1.6, 90, { lean: false, groups: light === 'rain' ? [] : ['clothes'] })
  }
  // Silage for the winter, three high against the long wall.
  const row = [0, 1, 2, 3, 4].map(k => barn.ground(-4.2, -16.9 + 1.47 * k, (90 + 3 * Math.sin(k * 5)) * degree))
  const floor = Math.max(...row.map(p => p.origin.y)) - .06
  for (const [level, n] of [[0, 5], [1, 4], [2, winter ? 0 : 2]]) for (let k = 0; k < n; k++) {
    const p = level ? barn.at(-4.2 + .04 * Math.sin(k * 3 + level), 0, -16.9 + 1.47 * (k + level * .5), (90 + 4 * Math.sin(k * 7 + level)) * degree) : row[k]
    p.origin.y = floor + level * 1.19
    if (level) p.kit.bales.push(p)
    else bale(p)
  }
  return true
}
