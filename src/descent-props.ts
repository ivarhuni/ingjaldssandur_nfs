import { approach, bridge, descentLength, descentWidth, runout } from './descent'
import type { Track } from './types'

// Stationing follows the stage roadbook in production/road-624.md. These
// temporary identifiers sit upstream of the junctions and leave each lane open.
export const descentSites = [
  { distance: 4410, side: -1, name: 'Háls', symbol: 'ridge' },
  { distance: 5884, side: 1, name: 'Brekka', symbol: 'roof' },
  { distance: 6202, side: -1, name: 'Hraun', symbol: 'roof' },
  { distance: 7002, side: -1, name: 'Álfadalur', symbol: 'ridge' },
  { distance: 7276, side: -1, name: 'Samkomuhúsið', symbol: 'roof' },
  { distance: 7858, side: -1, name: 'Ástún', symbol: 'roof' },
  { distance: 8010, side: 1, name: 'Flugvöllur', symbol: 'airfield' },
] as const

// Put a short run of chevrons outside each of the sharper bends. On the
// Hraun turn the mouth of the lane is in the gap between the first two.
export const descentTurns = [
  { side: -1, stations: [1388, 1416, 1440, 1470] },
  { side: 1, stations: [1573, 1592, 1611, 1634, 1656] },
  { side: 1, stations: [2870, 2902, 2935] },
  { side: -1, stations: [3560, 3594, 3625, 3643, 3661, 3686] },
  { side: 1, stations: [3845, 3856, 3867, 3878, 3888] },
  { side: -1, stations: [4087, 4107] },
  { side: -1, stations: [4508, 4529] },
  { side: -1, stations: [6220, 6245, 6256] },
]

// Three sets of distance boards warn of the first sharp turns and the
// exceptionally tight second left. Keep upright snow poles out of the sightline.
export const brakingZones = [[1380, -1], [3550, -1], [3845, 1]] as const
export const brakingDistances = [150, 100, 50] as const

// The 2015 inventory stops recording snow poles near stage km 4.73.
// The lower route stays open except for short race markers at sharper
// bends and on approach to Áin. See production/road-624.md.
export function descentPosts(track: Track) {
  const posts: { distance: number, snow: boolean, offset: number }[] = []
  for (let d = -approach + 14; d < descentLength + runout - 4;) {
    const snow = d < 4730
    const curve = Math.abs(track.at(d).curvature)
    const gap = curve > .012 ? 18 : curve > .005 ? 28 : snow ? 42 : 57
    if ((snow || curve > .003) && Math.abs(d) > 36 && Math.abs(descentLength - d) > 42
        && Math.abs(bridge - d) > 62
        && ![5907,6233,7025,7301,7883].some(turn => Math.abs(turn - d) < 12)
        && !brakingZones.some(([end]) => brakingDistances.some(gap => Math.abs(end - gap - d) < 5))
        && !descentSites.some(site => Math.abs(site.distance - d) < 6)
        && !descentTurns.some(turn => turn.stations.some(s => Math.abs(s - d) < 5))) {
      posts.push({ distance: d, snow, offset: descentWidth(d) / 2 + .85 })
    }
    d += gap
  }
  // Closely spaced pairs show the shape of the bridge approaches, even
  // at night when the river is hard to distinguish from the dark gravel.
  for (const side of [-1, 1]) {
    for (const gap of [24, 38, 54]) {
      const distance = bridge + side * gap
      posts.push({ distance, snow: false, offset: descentWidth(distance) / 2 + .55 })
    }
  }
  return posts
}
